// kubejs/server_scripts/RpgSkill_Server_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 10종 서버 (v1 · 2026-12-21)
//   필요: startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         server_scripts/RpgJob_Server_v1.js · RpgLevel_Server_v1.js
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   직업 5종 × 스킬 2개(Lv.1 · Lv.5 해금).
//   2026-12-24 — 스킬은 오직 플레이어가 스킬 탭(SkillTab_Server · SkillTab_Client)에서 지정한
//   슬롯 단축키를 눌렀을 때만 발동한다 (castByKey → tryCast).
//   평타(좌클릭)·우클릭·웅크리기·구르기·방패 막기·적 등 뒤 공격 같은 조건 자동 발동은 전부 제거했다.
//   — 평타는 순수 평타(일반 타격 피해 + 일반 스윙 연출)만, 스킬 쿨타임·마나는 지정 키로 발동할 때만 쓴다.
//   — AttackEntityEvent · RightClickItem/Block · LivingShieldBlockEvent · 구르기 신호(rpg:skill) 발동 경로 없음.
//   기본 등록 단축키는 없다(options.txt · KeyMapping 무관).
//   법사(mage) 원소술사(지팡이) 스킬 5종은 스킬 키로 "선택(프라이밍)"만 하고 우클릭 캐스팅 완료(RpgMageCast_Server)가
//   castDirect → tryCast 로 발동한다(스킬 키로 시작하는 흐름 — 그대로 유지).
//
// ── 수치 (KubejsRPG skill_res_coef.json 이식) ────────────────────
//   피해/회복 = (공격력 × p/70 + 스탯 보정) × 스킬 계수 + 소모 마나 × 마나 몫
//   p: 전사 72 · 도적 76 · 궁수 60 · 법사 63 · 도사 70 (KubejsRPG 그대로)
//   스탯 보정·계수·쿨타임·사거리는 config/class_std_spec.json 과 rpg_skill_desc.js 의
//   저레벨 비율을 참고해 우리 초원 몹(체력 24 안팎 · 공격 2~3)에 맞춰 정했다.
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg) 안에서만 발동한다. 생활 월드에서는 아무 일도 없다.
//   · 전사·도적·궁수는 마나 없이 쿨타임만. 법사·도사는 RpgJob_Server 의 마나 키
//     (raks_job_mana)를 함께 쓰고, 부족하면 발동하지 않고 필요/현재 마나를 보여 준다.
//   · 쿨타임은 플레이어 persistentData(raks_skill_cd_<id>, long ms)에 남는다.
//   · 저장 키·채널·기존 RpgJob/RpgLevel 동작은 바꾸지 않는다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
(() => {
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!J || !R || !S) {
    console.error('[RPG스킬] RpgJob_Shared_v1.js / RpgLevel_Shared_v1.js / RpgSkill_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG스킬]'
  var DIM = S.DIM
  var K_JOB = 'raks_job'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var K_CD_PREFIX = 'raks_skill_cd_'
  var STAT_KEYS = ['raks_rpg_str', 'raks_rpg_vit', 'raks_rpg_agi', 'raks_rpg_luk']

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function num0(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var ParticleTypes = loadClass('net.minecraft.core.particles.ParticleTypes')
  var Vec3Cls = loadClass('net.minecraft.world.phys.Vec3')
  var SoundEvents = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSource = loadClass('net.minecraft.sounds.SoundSource')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
  // 2026-12-30 회피(구르기·스텝) 무적 프레임 — 낙하·세계 밖·kill 피해 제외 판정용
  var DamageTypeTagsCls = loadClass('net.minecraft.tags.DamageTypeTags')
  var DamageTypesCls = loadClass('net.minecraft.world.damagesource.DamageTypes')

  // ── 속도 설정 — KubeJS 2101 은 3-double setDeltaMovement 에 @RemapForJS("setMotion") 이 붙어 JS 에 안 보인다.
  //    실기 "Can't find method ... 3-double 오버로드" 오류 재현 → Vec3 인자로만 호출한다.
  function setVelocity(e, vx, vy, vz) {
    if (!e) return false
    var x = num0(vx, 0), y = num0(vy, 0), z = num0(vz, 0)
    if (Vec3Cls) {
      try {
        if (typeof e.setDeltaMovement === 'function') { e.setDeltaMovement(new Vec3Cls(x, y, z)); return true }
      } catch (e0) {}
    }
    try { if (typeof e.setMotion === 'function') { e.setMotion(x, y, z); return true } } catch (e1) {}
    return false
  }

  // ── 공통 도우미 (기존 스크립트와 같은 방식) ─────────────────────────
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
    return ''
  }
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }
  function tell(p, text) {
    try { p.tell(String(text)) } catch (e) {}
  }
  function inRrpg(p) {
    return !!p && entityDimId(p) === DIM
  }
  // 같은 차원 RRPG 인지 — 적 판정에도 사용
  function isRrpgEntity(e) {
    return !!e && entityDimId(e) === DIM
  }

  // ── 플레이어 상태 ────────────────────────────────────────────────
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'   // 옛 도사 저장값 → 법사 (RpgJob_Server 가 실제 저장도 마이그레이션)
    return J.jobById(s) ? s : ''
  }
  function levelOf(p) {
    // 2026-12-25 Lv.0 시작 — 저장값이 없으면 Lv.0
    var lv = 0
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e) {}
    if (!(lv >= 0)) lv = 0
    if (lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
    return lv
  }
  function statOf(p, idx) {
    var v = 0
    try { v = Number(p.persistentData.getInt(STAT_KEYS[idx])) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function manaOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function setMana(p, v) {
    try { p.persistentData.putDouble(K_MANA, Math.max(0, Number(v) || 0)) } catch (e) {}
  }
  function cooldownLeft(p, skill) {
    var end = 0
    try { end = Number(p.persistentData.getLong(K_CD_PREFIX + skill.id)) } catch (e1) {
      try { end = Number(p.persistentData.getDouble(K_CD_PREFIX + skill.id)) } catch (e2) {}
    }
    if (!isFinite(end)) return 0
    var left = end - Date.now()
    return left > 0 ? left : 0
  }
  function setCooldown(p, skill) {
    try { p.persistentData.putLong(K_CD_PREFIX + skill.id, Date.now() + skill.cooldownMs) } catch (e) {}
  }

  // ── 스킬 투자(SP) 조회 · 초기화 — 2026-12-24 스킬 초기화권용 ─────────
  //   SP 기반 12트리 스킬 개편이 들어오면 스킬별 투자 레벨을 persistentData int
  //   'raks_skill_lv_<id>'(0~5)에 저장한다. 누적 SP 표식 'raks_skill_sp'도 함께 0으로 되돌린다.
  //   스킬 초기화권(SkillTab_Server_v1.js)은 이 bridge 두 함수만 부른다.
  var K_SKILL_LV_PREFIX = 'raks_skill_lv_'
  var K_SP_TOTAL = 'raks_skill_sp'
  function investedSpOf(p) {
    if (!p) return 0
    var list = (S && typeof S.allSkills === 'function') ? S.allSkills() : ((S && S.SKILLS) ? S.SKILLS : [])
    var sum = 0
    for (var i = 0; i < list.length; i++) {
      try { sum += Math.max(0, Math.floor(Number(p.persistentData.getInt(K_SKILL_LV_PREFIX + list[i].id)) || 0)) } catch (e0) {}
    }
    if (sum < 1) {
      try { sum = Math.max(0, Math.floor(Number(p.persistentData.getInt(K_SP_TOTAL)) || 0)) } catch (e1) {}
    }
    return sum
  }
  function resetSkills(p) {
    var out = { sp: 0, cooldowns: 0 }
    if (!p) return out
    var list = (S && typeof S.allSkills === 'function') ? S.allSkills() : ((S && S.SKILLS) ? S.SKILLS : [])
    for (var i = 0; i < list.length; i++) {
      var id = list[i].id
      try {
        var lv = Math.floor(Number(p.persistentData.getInt(K_SKILL_LV_PREFIX + id)) || 0)
        if (lv > 0) out.sp += lv
        p.persistentData.putInt(K_SKILL_LV_PREFIX + id, 0)
      } catch (e0) {}
      try {
        if (Number(p.persistentData.getLong(K_CD_PREFIX + id)) || 0) out.cooldowns++
        p.persistentData.putLong(K_CD_PREFIX + id, 0)
      } catch (e1) {}
    }
    try {
      var extraSp = Math.floor(Number(p.persistentData.getInt(K_SP_TOTAL)) || 0)
      if (extraSp > 0) out.sp = Math.max(out.sp, extraSp)
      p.persistentData.putInt(K_SP_TOTAL, 0)
    } catch (e2) {}
    try { syncEvadeEfSkill(p) } catch (eSv0) {}
    return out
  }

  // ── SP 투자 레벨 조회 · 원자적 일괄 적용 (2026-12-24 SP 기반 12트리 스킬 개편) ──
  //   스킬 레벨은 persistentData int 'raks_skill_lv_<스킬 id>' 0~5 에 저장한다.
  //   총 SP = level × 2 (2026-12-25 Lv.0 시작 · 레벨당 2) · 이미 투자한 SP(모든 스킬 레벨 합)를 뺀 나머지가 가용 SP다.
  //   스킬을 배우려면 investedLevelOf(p, 스킬 id) >= 1 이어야 한다 (tryCast · checkSkill 이 검사).
  function investedLevelOf(p, skillId) {
    if (!p || !skillId) return 0
    var maxLv = (S && S.MAX_SKILL_LV) ? Number(S.MAX_SKILL_LV) : 5
    try {
      var v = Math.floor(Number(p.persistentData.getInt(K_SKILL_LV_PREFIX + String(skillId))) || 0)
      if (v < 0) v = 0
      if (v > maxLv) v = maxLv
      return v
    } catch (e0) {}
    return 0
  }
  function advIdOf(p) {
    var a = ''
    try { if (p && p.persistentData) a = String(p.persistentData.getString('raks_advancement') || '') } catch (e0) {}
    return a
  }
  // skill_batch 원자 검증 — changes { 스킬 id: 목표 레벨(0~5) } 를 한 번에 검사하고,
  //   하나라도 틀리면 아무것도 쓰지 않는다. 모두 통과하면 그제서야 persistentData 에 쓴다.
  function applySkillBatch(p, changes) {
    if (!p || !changes) return { ok: 0, msg: '잘못된 요청이에요.' }
    var jobId = jobIdOf(p)
    if (!jobId) return { ok: 0, msg: '직업을 먼저 선택해 주세요.' }
    var advId = advIdOf(p)
    var lv = levelOf(p)
    var total = (S && typeof S.spTotalOf === 'function') ? S.spTotalOf(lv) : Math.max(0, lv) * 2
    var maxLv = (S && S.MAX_SKILL_LV) ? Number(S.MAX_SKILL_LV) : 5
    var all = (S && typeof S.allSkills === 'function') ? S.allSkills() : ((S && S.SKILLS) ? S.SKILLS : [])
    var cur = {}
    var investedNow = 0
    var i
    for (i = 0; i < all.length; i++) {
      var cl = investedLevelOf(p, all[i].id)
      cur[all[i].id] = cl
      investedNow += cl
    }
    var ids = []
    var k
    for (k in changes) ids.push(String(k))
    if (ids.length === 0) return { ok: 0, msg: '바뀐 스킬이 없어요.' }
    var next = {}
    for (k in cur) next[k] = cur[k]
    var commonSk = (typeof S.isCommonSkill === 'function') ? S.isCommonSkill : null
    for (i = 0; i < ids.length; i++) {
      var sid = ids[i]
      var sk = (S && typeof S.byId === 'function') ? S.byId(sid) : null
      if (!sk) return { ok: 0, msg: '알 수 없는 스킬이에요: ' + sid }
      var want = Number(changes[sid])
      if (!isFinite(want)) want = -1
      want = Math.floor(want)
      if (want < 0 || want > maxLv) return { ok: 0, msg: String(sk.name || sid) + ' — 스킬 레벨은 0~' + maxLv + '까지만 가능해요.' }
      if (want > 0) {
        var isCommonSk = commonSk ? !!commonSk(sk) : (String(sk.job || '') === '*')
        if (!isCommonSk && String(sk.job || '') !== jobId) return { ok: 0, msg: String(sk.name || sid) + ' — 지금 직업의 스킬이 아니에요.' }
        if (typeof S.treeAccessible === 'function' && !S.treeAccessible(sk, jobId, advId)) return { ok: 0, msg: String(sk.name || sid) + ' — 지금 전직에서는 쓸 수 없는 스킬이에요.' }
        if (lv < (sk.unlock || 1)) return { ok: 0, msg: String(sk.name || sid) + ' — Lv.' + (sk.unlock || 1) + '에 해금돼요.' }
      }
      next[sid] = want
    }
    // 2026-12-30 Lv.1 회피 선택 — 구르기·스텝은 상호 배타(하나만 배운다).
    //   하나를 배우면 다른 하나는 잠김 · 다시 고르려면 스킬 초기화(resetSkills)로 둘 다 비운 뒤 선택.
    var evIds = (S && S.EVADE_IDS) ? S.EVADE_IDS : []
    if (evIds.length >= 2) {
      var eA = String(evIds[0]), eB = String(evIds[1])
      var evMsg = '구르기와 스텝은 한 가지만 배울 수 있어요 — 다른 걸 고르려면 스킬 초기화권으로 스킬을 초기화한 뒤 다시 선택해 주세요.'
      if (next[eA] > 0 && next[eB] > 0) return { ok: 0, msg: evMsg }
      if (cur[eA] > 0 && next[eB] > 0) return { ok: 0, msg: evMsg }
      if (cur[eB] > 0 && next[eA] > 0) return { ok: 0, msg: evMsg }
      if (cur[eA] > 0 && next[eA] < 1) return { ok: 0, msg: '구르기는 스킬 초기화권으로만 다시 고를 수 있어요. (스킬 초기화 후 구르기·스텝 중 다시 선택)' }
      if (cur[eB] > 0 && next[eB] < 1) return { ok: 0, msg: '스텝은 스킬 초기화권으로만 다시 고를 수 있어요. (스킬 초기화 후 구르기·스텝 중 다시 선택)' }
    }
    var nextInvested = 0
    for (k in next) nextInvested += next[k]
    if (nextInvested > total) {
      return { ok: 0, msg: 'SP가 부족해요. (남은 SP ' + Math.max(0, total - investedNow) + ' · 총 SP ' + total + ')' }
    }
    // 검증 통과 — 이제 쓴다
    for (i = 0; i < ids.length; i++) {
      var id2 = ids[i]
      try { p.persistentData.putInt(K_SKILL_LV_PREFIX + id2, next[id2]) } catch (eW0) {}
    }
    try { p.persistentData.putInt(K_SP_TOTAL, nextInvested) } catch (eSp2) {}
    try { syncEvadeEfSkill(p) } catch (eSv1) {}
    return { ok: 1, msg: '스킬 포인트를 적용했어요.', invested: nextInvested, avail: Math.max(0, total - nextInvested), total: total, level: lv }
  }

  // ── 메시지 (스팸 방지) ────────────────────────────────────────────
  var MSG_AT = {}
  function sayThrottle(p, key, text, ms) {
    var uid = uuidStr(p) || playerName(p)
    var k = uid + '|' + key
    var now = Date.now()
    if (MSG_AT[k] && now - MSG_AT[k] < ms) return
    MSG_AT[k] = now
    actionBar(p, text)
  }
  var TELL_AT = {}
  function tellThrottle(p, key, text, ms) {
    var uid = uuidStr(p) || playerName(p)
    var k = uid + '|' + key
    var now = Date.now()
    if (TELL_AT[k] && now - TELL_AT[k] < ms) return
    TELL_AT[k] = now
    tell(p, text)
  }

  // KubeJS 2101.7.2 는 Entity.getYRot()/getXRot() 를 @RemapForJS 로 getYaw()/getPitch() 로 노출한다.
  //   (kubejs jar EntityMixin) → Mojang 이름만 읽으면 yaw/pitch 가 0 으로 떨어져 이펙트가 남쪽 고정.
  function yawDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.yaw; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.yRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function pitchDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getPitch === 'function') v = Number(e.getPitch()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.pitch; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getXRot === 'function') v = Number(e.getXRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.xRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function yawOf(e) { return yawDegOf(e) }
  function pitchOf(e) { return pitchDegOf(e) }
  function lookVec(e) {
    var yaw = yawOf(e) * Math.PI / 180
    var pitch = pitchOf(e) * Math.PI / 180
    var cp = Math.cos(pitch)
    return { x: -Math.sin(yaw) * cp, y: -Math.sin(pitch), z: Math.cos(yaw) * cp }
  }
  function hLookVec(e) {
    var yaw = yawOf(e) * Math.PI / 180
    return { x: -Math.sin(yaw), z: Math.cos(yaw) }
  }
  function posOf(e) {
    var x = NaN, y = NaN, z = NaN
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x)) { try { x = Number(e.getX()); y = Number(e.getY()); z = Number(e.getZ()) } catch (e1) {} }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function eyePos(e) {
    var p = posOf(e)
    if (!p) return null
    var ey = p.y + 1.5
    try { if (typeof e.getEyeY === 'function') { var v = Number(e.getEyeY()); if (isFinite(v)) ey = v } } catch (e0) {}
    return { x: p.x, y: ey, z: p.z }
  }
  function bodyCenter(e) {
    var p = posOf(e)
    if (!p) return null
    var h = 1.8
    try { if (typeof e.getBbHeight === 'function') { var v = Number(e.getBbHeight()); if (isFinite(v) && v > 0) h = v } } catch (e0) {}
    return { x: p.x, y: p.y + h * 0.5, z: p.z }
  }

  // ── 전투 수치 ────────────────────────────────────────────────────
  function attackOf(p) {
    try {
      if (AttributesCls && AttributesCls.ATTACK_DAMAGE) {
        if (typeof p.getAttributeValue === 'function') {
          var v = Number(p.getAttributeValue(AttributesCls.ATTACK_DAMAGE))
          if (isFinite(v) && v > 0) return v
        }
        if (typeof p.getAttributeTotalValue === 'function') {
          var v2 = Number(p.getAttributeTotalValue(AttributesCls.ATTACK_DAMAGE))
          if (isFinite(v2) && v2 > 0) return v2
        }
      }
    } catch (e1) {}
    var effStr = statOf(p, 0)
    try { if (R && typeof R.effectiveStat === 'function') effStr = R.effectiveStat(effStr, levelOf(p)) } catch (eEff) {}
    return 1 + effStr * 0.4
  }
  // 스킬 위력 — (최종 공격력×p/70)×계수 + 마나 몫.
  // 이중 반영 제거: 스탯은 속성 효과로만 들어가고, 여기서 원본 스탯을 또 더하지 않는다.
  function powerOf(p, jobId, skill) {
    var atk = attackOf(p) + S.weaponFixOf(jobId)
    var bonus = 0
    var spent = skill.manaCost > 0 ? skill.manaCost : 0
    var dmg = S.skillPower(jobId, atk, bonus, skill.coef, spent, skill.manaPower)
    // 2026-12-22 법사 스킬 5종 — 지팡이 공격력(무기 atk + 직업 지팡이 보정 + 레벨 곡선)을 한 번 더 명시 합산.
    //   RpgMageCast_Server_v1.js 가 로드돼 있을 때만(RRPG 법사 원소 캐스팅과 같은 단일 출처) 붙는다.
    //   파일이 없으면(예: 기존 스킬 단독 QA) 기존 식 그대로다.
    if (jobId === 'mage' && skill && skill.job === 'mage') {
      var MCast = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
      if (MCast && MCast.srv && typeof MCast.srv.staffSkillBonus === 'function') {
        try { dmg += Number(MCast.srv.staffSkillBonus(p, skill)) || 0 } catch (eStaff) { warnOnce('staff_bonus', eStaff) }
      }
    }
    return dmg
  }
  // 같은 공식으로 다른 계수(예: 그림자 잠행 암습 보너스)만 계산한다 — 법사 지팡이 합산 없음.
  function powerCoefOf(p, jobId, skill, coef) {
    var atk = attackOf(p) + S.weaponFixOf(jobId)
    return S.skillPower(jobId, atk, 0, Number(coef) || 0, 0, 0)
  }
  // 도적 무기 자세(단도/쌍도) — RpgRogueStyle_Shared_v1.js 단일 출처
  function rogueStyleOf(p) {
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.styleOfPlayer === 'function') {
      try { return RS.styleOfPlayer(p) } catch (eR0) {}
    }
    return 'single'
  }
  function resolveRogueSkill(p, skillOrId) {
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.resolveSkillForPlayer === 'function') {
      try {
        var r = RS.resolveSkillForPlayer(p, skillOrId)
        if (r) return r
      } catch (eR1) {}
    }
    if (typeof skillOrId === 'string') return S.byId(skillOrId)
    return skillOrId || null
  }
  // 전사 무기 자세(검방/대검) — RpgWarriorStyle_Shared_v1.js 단일 출처
  function warriorStyleOf(p) {
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.styleOfPlayer === 'function') {
      try { return WS.styleOfPlayer(p) } catch (eW0) {}
    }
    return 'shield'
  }
  function resolveWarriorSkill(p, skillOrId) {
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.resolveSkillForPlayer === 'function') {
      try {
        var r = WS.resolveSkillForPlayer(p, skillOrId)
        if (r) return r
      } catch (eW1) {}
    }
    if (typeof skillOrId === 'string') return S.byId(skillOrId)
    return skillOrId || null
  }
  // 법사 무기 자세(지팡이/마도서) — RpgMageStyle_Shared_v1.js 단일 출처
  function mageStyleOf(p) {
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.styleOfPlayer === 'function') {
      try { return MS.styleOfPlayer(p) } catch (eM0) {}
    }
    return 'staff'
  }
  function resolveMageSkill(p, skillOrId) {
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.resolveSkillForPlayer === 'function') {
      try {
        // null 은 "지금 전직(자세)에서는 쓸 수 없는 스킬" 이라는 뜻이다 — 폴백하지 않는다.
        return MS.resolveSkillForPlayer(p, skillOrId)
      } catch (eM1) {}
    }
    if (typeof skillOrId === 'string') return S.byId(skillOrId)
    return skillOrId || null
  }
  // 궁수 활 자세(단궁/장궁) — RpgArcherStyle_Shared_v1.js 단일 출처
  function archerStyleOf(p) {
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.styleOfPlayer === 'function') {
      try { return AS.styleOfPlayer(p) } catch (eA0) {}
    }
    return 'longbow'
  }
  function resolveArcherSkill(p, skillOrId) {
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.resolveSkillForPlayer === 'function') {
      try {
        var r = AS.resolveSkillForPlayer(p, skillOrId)
        if (r) return r
      } catch (eA1) {}
    }
    if (typeof skillOrId === 'string') return S.byId(skillOrId)
    return skillOrId || null
  }
  // 바닐라 상태이상 — 상위 스킬 서버(RpgSkillTier_Server_v1.js)의 addEffect 를 빌린다(없으면 조용히 false).
  function addEffectFor(target, names, ticks, amp) {
    if (!target) return false
    var T = (S.srv && S.srv.tier) ? S.srv.tier : null
    if (T && typeof T.addEffect === 'function') {
      try { return !!T.addEffect(target, names, ticks, amp) } catch (eEf) {}
    }
    return false
  }
  // 바라보는 방향의 지면 지점 — 지팡이 범위 스킬(낙뢰 폭풍)의 목표 지점
  function mageGroundAim(p, maxRange) {
    var eye = eyePos(p)
    if (!eye) return null
    var d = lookVec(p)
    var lv = viewLevel(p)
    var range = Math.max(1, Number(maxRange) || 9)
    var last = { x: eye.x + d.x * range, y: eye.y + d.y * range, z: eye.z + d.z * range }
    var t, nx, ny, nz
    for (t = 0.5; t <= range + 0.001; t += 0.5) {
      nx = eye.x + d.x * t; ny = eye.y + d.y * t; nz = eye.z + d.z * t
      if (isSolidBlock(lv, nx, ny, nz)) break
      last = { x: nx, y: ny, z: nz }
    }
    var gx = last.x, gy = last.y, gz = last.z
    var k, found = false
    for (k = 0; k < 80; k++) {
      if (isSolidBlock(lv, gx, gy - 0.25, gz)) { found = true; break }
      gy -= 0.25
    }
    if (!found) gy = last.y
    return { x: gx, y: gy, z: gz }
  }

  // ── 대상 찾기 ────────────────────────────────────────────────────
  function isAttackableMob(p, e) {
    if (!e || e === p) return false
    if (isPlayerLike(e)) return false
    try { if (typeof e.isPlayer === 'function' && e.isPlayer()) return false } catch (e0) {}
    try { if (e.player === true) return false } catch (e1) {}
    try { if (e.isSpectator && e.isSpectator()) return false } catch (e2) {}
    try { if (typeof e.isAlive === 'function' && !e.isAlive()) return false } catch (e3) {}
    try { if (typeof e.getHealth !== 'function') return false } catch (e4) {}
    try { var hp = Number(e.getHealth()); if (!(hp > 0)) return false } catch (e5) {}
    try { if (typeof e.isTame === 'function' && e.isTame()) return false } catch (e6) {}
    try { if (typeof e.getOwner === 'function') { var ow = e.getOwner(); if (ow) return false } } catch (e7) {}
    if (!isRrpgEntity(e)) return false
    return true
  }
  function entitiesAround(p) {
    var out = []
    var lv = null
    try { lv = p.level } catch (e0) {}
    if (lv) {
      try { collectInto(lv.getAllEntities(), out) } catch (e1) {}
    }
    if (out.length === 0) {
      try {
        var server = p.server
        var sl = server ? server.getLevel(DIM) : null
        if (sl) collectInto(sl.getAllEntities(), out)
      } catch (e2) {}
    }
    return out
  }
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function hurtTarget(p, e, dmg, knock) {
    var d = Number(dmg) || 0
    if (!(d > 0)) return false
    var hit = false
    // 스킬 피해 표식 — RpgJob.beforeHurt 가 스킬 피해 보너스(법사 4세트 등)를 평타 근접 보너스와 구분하는 데 쓴다.
    var _j = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var _marked = false
    if (_j && _j.srv && typeof _j.srv.beginSkillDamage === 'function') {
      try { _j.srv.beginSkillDamage(); _marked = true } catch (eMark) {}
    }
    try { e.invulnerableTime = 0 } catch (e0) {}
    try {
      var src = p.damageSources().playerAttack(p)
      if (e.hurt(src, d)) hit = true
    } catch (e1) {}
    if (!hit) { try { if (e.hurt(d)) hit = true } catch (e2) {} }
    if (!hit) { try { e.attack(d); hit = true } catch (e3) {} }
    if (_marked) { try { _j.srv.endSkillDamage() } catch (eEnd) {} }
    if (hit && knock > 0) knockAway(p, e, knock)
    return hit
  }
  function knockAway(from, e, strength) {
    try {
      var a = posOf(from), b = posOf(e)
      if (!a || !b) return
      var dx = b.x - a.x, dz = b.z - a.z
      var len = Math.sqrt(dx * dx + dz * dz)
      if (len < 0.01) { dx = hLookVec(from).x; dz = hLookVec(from).z; len = 1 }
      e.knockback(strength, -dx / len, -dz / len)
    } catch (e1) {}
  }
  // ── 연출 (파티클 · 소리) ─────────────────────────────────────────
  function particleOf(name) {
    if (!ParticleTypes) return null
    try {
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  function fxParticle(p, name, x, y, z, count, dx, dy, dz, speed) {
    try {
      var pt = particleOf(name)
      var lv = p.level
      if (!pt || !lv || typeof lv.sendParticles !== 'function') return
      lv.sendParticles(pt, Number(x), Number(y), Number(z), Math.max(1, Math.floor(count)),
        Number(dx) || 0, Number(dy) || 0, Number(dz) || 0, Number(speed) || 0)
    } catch (e) {}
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
  function fxSound(p, name, volume, pitch) {
    try {
      var ev = soundOf(name)
      if (!ev) return
      var src = SoundSource ? SoundSource.PLAYERS : null
      var lv = p.level
      var pos = posOf(p)
      if (lv && pos && typeof lv.playSound === 'function') {
        lv.playSound(null, pos.x, pos.y + 1, pos.z, ev, src, Number(volume) || 1, Number(pitch) || 1)
        return
      }
      if (typeof p.playNotifySound === 'function') p.playNotifySound(ev, src, Number(volume) || 1, Number(pitch) || 1)
    } catch (e) {}
  }
  function fxAt(p, soundName, volume, pitch, x, y, z) {
    try {
      var ev = soundOf(soundName)
      if (!ev) return
      var src = SoundSource ? SoundSource.PLAYERS : null
      var lv = p.level
      if (lv && typeof lv.playSound === 'function') {
        lv.playSound(null, Number(x), Number(y), Number(z), ev, src, Number(volume) || 1, Number(pitch) || 1)
      }
    } catch (e) {}
  }
  // 보강 연출(RpgSkillFx_Server_v1.js) 호출 지점 — 파일이 없으면 조용히 건너뛴다
  function fxEmit(p, skillId, phase, info) {
    try {
      var F = (S && S.fxSrv) ? S.fxSrv : null
      if (F && typeof F.emit === 'function') {
        F.emit(p, skillId, phase, info || {})
        return true
      }
    } catch (eFx) { warnOnce('fx_' + skillId, eFx) }
    return false
  }

  // ── 블록 통과 판정 (그림자 이동 · 화염구) ─────────────────────────
  function isOpenCell(level, x, y, z) {
    if (!level || !BlockPosCls) return true
    try {
      var bp = new BlockPosCls(Math.floor(x), Math.floor(y), Math.floor(z))
      var st = level.getBlockState(bp)
      if (!st) return false
      try { if (st.isAir()) return true } catch (eAir) {}
      var shape = st.getCollisionShape(level, bp)
      if (shape && !shape.isEmpty()) return false
      return true
    } catch (e) { return true }
  }

  // ── 블록 통과 판정 — 단단한 벽/블록에만 막힌다 ────────────────────
  //   풀·꽃·작은 잔디·수련잎·나뭇잎 일부·충돌 상자가 없는 식물은 투과한다.
  //   (관통 사격 · 다중 사격 · 화염구 ray 판정에 사용)
  var PASS_THROUGH_IDS = {
    'minecraft:lily_pad': 1, 'minecraft:short_grass': 1, 'minecraft:tall_grass': 1,
    'minecraft:fern': 1, 'minecraft:large_fern': 1, 'minecraft:dead_bush': 1,
    'minecraft:vine': 1, 'minecraft:glow_lichen': 1, 'minecraft:hanging_roots': 1,
    'minecraft:moss_carpet': 1, 'minecraft:pink_petals': 1, 'minecraft:wildflowers': 1,
    'minecraft:leaf_litter': 1, 'minecraft:bush': 1, 'minecraft:firefly_bush': 1,
    'minecraft:seagrass': 1, 'minecraft:tall_seagrass': 1, 'minecraft:kelp': 1,
    'minecraft:sugar_cane': 1, 'minecraft:wheat': 1, 'minecraft:carrots': 1,
    'minecraft:potatoes': 1, 'minecraft:beetroots': 1, 'minecraft:torchflower': 1,
    'minecraft:pitcher_plant': 1, 'minecraft:nether_wart': 1, 'minecraft:sweet_berry_bush': 1,
    'minecraft:brown_mushroom': 1, 'minecraft:red_mushroom': 1, 'minecraft:crimson_fungus': 1,
    'minecraft:warped_fungus': 1, 'minecraft:crimson_roots': 1, 'minecraft:warped_roots': 1,
    'minecraft:spore_blossom': 1, 'minecraft:big_dripleaf_stem': 1, 'minecraft:cocoa': 1
  }
  var PASS_THROUGH_PARTS = ['_leaves', '_sapling', '_flower', '_tulip', '_petals', '_crop',
    '_roots', '_vines', '_plants', '_grass', '_fern', '_mushroom', '_bud', '_blossom']

  function stateBlockId(st) {
    if (!st) return ''
    var id = ''
    try { id = String(st.id || '') } catch (e0) { id = '' }
    if (id && id !== 'undefined' && id.indexOf(':') > 0) return id.toLowerCase()
    try {
      var b = st.getBlock()
      if (b) {
        try { var sk = String(b.kjs$getKey().location()); if (sk && sk.indexOf(':') > 0) return sk.toLowerCase() } catch (eKey) {}
        try { var sd = String(b.kjs$getId()); if (sd && sd.indexOf(':') > 0) return sd.toLowerCase() } catch (eId) {}
        try { var sb = String(b.id || ''); if (sb && sb.indexOf(':') > 0) return sb.toLowerCase() } catch (eBid) {}
        var s = ''
        try { s = String(b) } catch (e1) { s = '' }
        var m = /[a-z0-9_.-]+:[a-z0-9_.\/-]+/.exec(s)
        if (m) return m[0].toLowerCase()
      }
    } catch (e2) {}
    try {
      var b2 = st.block
      if (b2) {
        var s2 = String(b2.id || b2)
        var m2 = /[a-z0-9_.-]+:[a-z0-9_.\/-]+/.exec(s2)
        if (m2) return m2[0].toLowerCase()
      }
    } catch (e3) {}
    return ''
  }
  function isPassThroughId(id) {
    if (!id) return false
    if (PASS_THROUGH_IDS[id]) return true
    for (var i = 0; i < PASS_THROUGH_PARTS.length; i++) {
      if (id.indexOf(PASS_THROUGH_PARTS[i]) >= 0) return true
    }
    return false
  }
  // 단단한 벽/블록인가 — 공기 · 투과 식물 · 충돌 상자 없는 블록은 false
  function isSolidBlock(level, x, y, z) {
    if (!level || !BlockPosCls) return false
    try {
      var bp = new BlockPosCls(Math.floor(x), Math.floor(y), Math.floor(z))
      var st = level.getBlockState(bp)
      if (!st) return false
      try { if (st.isAir()) return false } catch (eAir) {}
      if (isPassThroughId(stateBlockId(st))) return false
      try {
        var shape = st.getCollisionShape(level, bp)
        if (shape && shape.isEmpty()) return false
      } catch (eShape) {
        return false
      }
      return true
    } catch (e) { return false }
  }
  // 시선(eye)에서 dir 방향으로 range 까지 진행해 처음 만나는 단단한 벽까지의 거리 (없으면 range)
  function rayBlockDistance(level, eye, dir, range) {
    var maxR = Number(range) || 0
    if (!level || !eye || !dir || !(maxR > 0)) return maxR
    var step = 0.25
    var t = 0.3
    while (t <= maxR + 0.001) {
      if (isSolidBlock(level, eye.x + dir.x * t, eye.y + dir.y * t, eye.z + dir.z * t)) {
        var hit = t - step
        return hit > 0 ? hit : 0
      }
      t += step
    }
    return maxR
  }
  function viewLevel(p) {
    var lv = null
    try { lv = p.level } catch (e0) { lv = null }
    if (!lv) { try { lv = p.getLevel() } catch (e1) { lv = null } }
    return lv
  }

  // ── 스킬 효과 ────────────────────────────────────────────────────
  // 전사 · 검방 Lv.1 방패 돌진 — 방패벽 돌진 + 넉백 + 짧은 본인 저항
  function castShieldRush(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var h = hLookVec(p)
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      var along = dx * h.x + dz * h.z
      if (along < -1.0 || along > 5.5) continue
      var perp = Math.abs(dx * h.z - dz * h.x)
      if (perp > 2.2) continue
      if (Math.abs(ep.y - pos.y) > 2.5) continue
      if (hurtTarget(p, e, dmg, skill.knockback)) hits++
    }
    // 전방 돌진 — 서버 속도로 밀어 충돌은 바닐라에 맡긴다
    try {
      if (typeof p.setDeltaMovement === 'function') {
        setVelocity(p, h.x * 1.35, 0.12, h.z * 1.35)
        try { p.hasImpulse = true } catch (eImp) {}
      }
    } catch (eDash) { warnOnce('dash', eDash) }
    // 짧은 본인 저항 보너스 — 방패로 받치는 3초
    var rTicks = num0(skill.resistTicks, 60)
    if (rTicks > 0) addEffectFor(p, ['DAMAGE_RESISTANCE', 'RESISTANCE'], rTicks, num0(skill.resistAmp, 0))
    fxParticle(p, 'SWEEP_ATTACK', pos.x + h.x * 1.5, pos.y + 1.0, pos.z + h.z * 1.5, 6, 0.6, 0.3, 0.6, 0.0)
    fxParticle(p, 'CLOUD', pos.x + h.x * 1.0, pos.y + 0.3, pos.z + h.z * 1.0, 10, 0.5, 0.2, 0.5, 0.05)
    fxParticle(p, 'CRIT', pos.x + h.x * 2.0, pos.y + 1.0, pos.z + h.z * 2.0, 8, 0.6, 0.4, 0.6, 0.2)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.0, 0.9)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.3, 0.8)
    fxEmit(p, 'shield_rush', hits > 0 ? 'hit' : 'cast', { style: 'shield', hits: hits, dir: h })
    return true
  }
  // 전사 · 대검 Lv.1 파쇄 도약 — 전방 짧은 도약 후 내려찍기 충격파 (바닥 균열 + 호박 스파크)
  function castGreatswordLeap(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var h = hLookVec(p)
    var reach = num0(skill.range, 4.5)
    if (!(reach > 1.5)) reach = 4.5
    var cx = pos.x + h.x * reach
    var cz = pos.z + h.z * reach
    var r = num0(skill.radius, 3.0)
    if (!(r > 1.0)) r = 3.0
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - cx, dz = ep.z - cz
      if (dx * dx + dz * dz > r * r) continue
      if (Math.abs(ep.y - pos.y) > 3.5) continue
      if (hurtTarget(p, e, dmg, num0(skill.knockback, 0.5))) {
        hits++
        var lift = num0(skill.airLift, 0.22)
        if (lift > 0) {
          try { if (setVelocity(e, dx * 0.12, lift, dz * 0.12)) { try { e.hasImpulse = true } catch (eI) {} } } catch (eMv) {}
        }
      }
    }
    // 전방 짧은 도약 — 앞으로 살짝 띄워 보낸다
    try {
      if (typeof p.setDeltaMovement === 'function') {
        setVelocity(p, h.x * 1.15, 0.42, h.z * 1.15)
        try { p.hasImpulse = true } catch (eImp2) {}
      }
    } catch (eLeap) { warnOnce('leap', eLeap) }
    fxParticle(p, 'EXPLOSION', cx, pos.y + 0.2, cz, 1, 0, 0, 0, 0)
    fxParticle(p, 'CLOUD', cx, pos.y + 0.3, cz, 10, r * 0.5, 0.15, r * 0.5, 0.05)
    fxParticle(p, 'CRIT', cx, pos.y + 0.6, cz, 10, r * 0.45, 0.3, r * 0.45, 0.18)
    fxSound(p, 'BLOCK_ANVIL_LAND', 1.05, 0.65)
    fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.75, 0.65)
    fxEmit(p, 'shield_rush', hits > 0 ? 'hit' : 'cast', {
      style: 'greatsword', hits: hits, dir: h, x: cx, y: pos.y, z: cz, radius: r, reach: reach
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // 전사 · 검방 Lv.5 수호 회전베기 — 360° 컴팩트 회전 베기 + 주변 적 넉백
  function castWhirlSlash(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var r = num0(skill.radius, 4.0)
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      if (dx * dx + dz * dz > r * r) continue
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      if (hurtTarget(p, e, dmg, num0(skill.knockback, 0.85))) hits++
    }
    fxParticle(p, 'SWEEP_ATTACK', pos.x, pos.y + 1.0, pos.z, 12, 2.2, 0.2, 2.2, 0.05)
    fxParticle(p, 'CRIT', pos.x, pos.y + 0.9, pos.z, 12, 1.8, 0.4, 1.8, 0.15)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.4, 0.7)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 0.8, 0.95)
    fxEmit(p, 'whirl_slash', hits > 0 ? 'hit' : 'cast', { style: 'shield', hits: hits, radius: r })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw1) {}
    return true
  }
  // 전사 · 대검 Lv.5 거인 횡베기 — 전방 넓은 부채꼴(150°) 초거대 1타 강타
  function castGreatswordSweep(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var h = hLookVec(p)
    var range = num0(skill.range, 5.5)
    if (!(range > 1.0)) range = 5.5
    var coneDot = num0(skill.coneDot, 0.2588)
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      var d = Math.sqrt(dx * dx + dz * dz)
      if (d > range) continue
      var dot = d > 0.001 ? (dx * h.x + dz * h.z) / d : 1
      if (dot < coneDot) continue
      if (hurtTarget(p, e, dmg, num0(skill.knockback, 0.6))) hits++
    }
    fxParticle(p, 'SWEEP_ATTACK', pos.x + h.x * 2.2, pos.y + 1.1, pos.z + h.z * 2.2, 10, 1.0, 0.2, 1.0, 0.05)
    fxParticle(p, 'CRIT', pos.x + h.x * 2.0, pos.y + 1.0, pos.z + h.z * 2.0, 12, 0.9, 0.4, 0.9, 0.16)
    fxParticle(p, 'FLAME', pos.x + h.x * 2.0, pos.y + 0.7, pos.z + h.z * 2.0, 10, 0.9, 0.3, 0.9, 0.05)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.5, 0.55)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.0, 0.85)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.85, 0.7)
    fxEmit(p, 'whirl_slash', hits > 0 ? 'hit' : 'cast', {
      style: 'greatsword', hits: hits, radius: range, range: range, coneDeg: num0(skill.coneDeg, 150), dir: h
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  function castShadowStep(p, jobId, skill) {
    var level = null
    try { level = p.level } catch (e0) {}
    var pos = posOf(p)
    if (!pos || !level) return false
    var d = lookVec(p)
    var maxR = skill.range
    var safeX = pos.x, safeY = pos.y, safeZ = pos.z
    var moved = 0
    var step = 0.5
    for (var t = step; t <= maxR + 0.001; t += step) {
      var nx = pos.x + d.x * t
      var ny = pos.y + d.y * t
      var nz = pos.z + d.z * t
      if (!isOpenCell(level, nx, ny, nz) || !isOpenCell(level, nx, ny + 1.0, nz)) break
      safeX = nx; safeY = ny; safeZ = nz
      moved = t
    }
    if (moved < 1.0) {
      sayThrottle(p, 'step_blocked', '§c[스킬] ' + String(skill.name || '그림자 잠행') + ' — 갈 공간이 없어요.', 600)
      return false
    }
    var before = pos
    // tp 명령은 RRPG_Portal_Server 에서 검증한 방식 (차원 고정 · yaw/pitch 유지)
    var name = playerName(p)
    if (!name) return false
    var yaw = yawOf(p), pitch = pitchOf(p)
    var ok = false
    try {
      var server = p.server
      if (server && typeof server.runCommandSilent === 'function') {
        server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' +
          (Math.round(safeX * 100) / 100) + ' ' + (Math.round(safeY * 1000) / 1000) + ' ' +
          (Math.round(safeZ * 100) / 100) + ' ' + (Math.round(yaw * 10) / 10) + ' ' + (Math.round(pitch * 10) / 10))
        ok = true
      }
    } catch (eTp) { warnOnce('shadow_tp', eTp) }
    if (!ok) {
      try {
        if (typeof p.teleportTo === 'function') { p.teleportTo(safeX, safeY, safeZ); ok = true }
      } catch (eTp2) { warnOnce('shadow_tp2', eTp2) }
    }
    if (!ok) return false
    // 그림자 잠행 — 이동 직후 짧은 다음 일격 강화(암습 버프)
    var ambCoef = (skill.ambushCoef !== undefined) ? Number(skill.ambushCoef) : 0.9
    if (ambCoef > 0) {
      var ambBonus = powerCoefOf(p, 'rogue', skill, ambCoef)
      AMBUSH[uuidStr(p)] = {
        until: Date.now() + ((Number(skill.ambushWindowMs) || 5000)),
        bonus: ambBonus, name: String(skill.name || '그림자 잠행')
      }
    }
    fxParticle(p, 'SMOKE', before.x, before.y + 1.0, before.z, 16, 0.4, 0.6, 0.4, 0.02)
    fxParticle(p, 'LARGE_SMOKE', safeX, safeY + 1.0, safeZ, 12, 0.4, 0.6, 0.4, 0.02)
    fxParticle(p, 'PORTAL', safeX, safeY + 1.0, safeZ, 18, 0.5, 0.5, 0.5, 0.3)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.0, 1.2)
    fxEmit(p, 'shadow_step', 'cast', {
      from: before, to: { x: safeX, y: safeY, z: safeZ }, moved: moved, style: 'single', ambush: ambCoef > 0 ? 1 : 0
    })
    return true
  }
  // 그림자 선풍(쌍도) — 짧고 경쾌한 전방 대시 + 경로 1회 스치는 베기 + 나선 보라 잔상
  function castShadowDash(p, jobId, skill) {
    var level = null
    try { level = p.level } catch (e0) {}
    var pos = posOf(p)
    if (!pos || !level) return false
    var h = hLookVec(p)
    var maxR = Number(skill.range) || 4.5
    var safeX = pos.x, safeY = pos.y, safeZ = pos.z
    var moved = 0
    var step = 0.5
    for (var t = step; t <= maxR + 0.001; t += step) {
      var nx = pos.x + h.x * t
      var ny = pos.y
      var nz = pos.z + h.z * t
      if (!isOpenCell(level, nx, ny, nz) || !isOpenCell(level, nx, ny + 1.0, nz)) break
      safeX = nx; safeY = ny; safeZ = nz
      moved = t
    }
    if (moved < 0.5) {
      sayThrottle(p, 'dash_blocked', '§c[스킬] ' + String(skill.name || '그림자 선풍') + ' — 대시할 공간이 없어요.', 600)
      return false
    }
    var before = pos
    // 경로 위 적 1회 베기 — 시작점→끝점 선분까지의 수직 거리로 판정
    var width = Number(skill.dashWidth || skill.radius) || 1.8
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      if (Math.abs(ep.y - pos.y) > 2.5) continue
      var ex = ep.x - pos.x, ez = ep.z - pos.z
      var along = ex * h.x + ez * h.z
      if (along < -0.6 || along > moved + 1.0) continue
      var perp = Math.abs(ex * h.z - ez * h.x)
      if (perp > width + 0.35) continue
      if (hurtTarget(p, e, dmg, Number(skill.knockback) || 0)) hits++
    }
    var name = playerName(p)
    if (!name) return false
    var yaw = yawOf(p), pitch = pitchOf(p)
    var ok = false
    try {
      var server = p.server
      if (server && typeof server.runCommandSilent === 'function') {
        server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' +
          (Math.round(safeX * 100) / 100) + ' ' + (Math.round(safeY * 1000) / 1000) + ' ' +
          (Math.round(safeZ * 100) / 100) + ' ' + (Math.round(yaw * 10) / 10) + ' ' + (Math.round(pitch * 10) / 10))
        ok = true
      }
    } catch (eTp) { warnOnce('shadow_dash_tp', eTp) }
    if (!ok) {
      try { if (typeof p.teleportTo === 'function') { p.teleportTo(safeX, safeY, safeZ); ok = true } } catch (eTp2) { warnOnce('shadow_dash_tp2', eTp2) }
    }
    if (!ok) return false
    fxParticle(p, 'SWEEP_ATTACK', safeX, safeY + 1.0, safeZ, 4, 0.5, 0.2, 0.5, 0.02)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.2, 1.35)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.85, 1.35)
    fxEmit(p, 'shadow_step', hits > 0 ? 'hit' : 'cast', {
      from: before, to: { x: safeX, y: safeY, z: safeZ }, moved: moved, style: 'dual', hits: hits, radius: width, dir: h
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // ── 2026-12-25 도적 1차 4스킬 리워크 (형락님 확정 사양) ────────────────
  //  · 연속 찌르기 : 전방에 2연속으로 찌르기 공격 (RaksFx kind 16 · 보라/청백 교차 2연타 스파이크)
  function castRapidThrust(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var h = hLookVec(p)
    var rng = Number(skill.range) || 4
    var dmg = powerOf(p, jobId, skill)
    var times = Math.max(1, Math.floor(Number(skill.hits) || 2))
    var coneDot = 0.35
    var list = entitiesAround(p)
    var targets = []
    var i, k
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      var d = Math.sqrt(dx * dx + dz * dz)
      if (d > rng + 0.3) continue
      var dot = d > 0.001 ? (dx * h.x + dz * h.z) / d : 1
      if (dot < coneDot) continue
      targets.push({ e: e, d: d })
    }
    if (targets.length > 4) {
      targets.sort(function (a, b) { return a.d - b.d })
      targets = targets.slice(0, 4)
    }
    var hits = 0
    for (k = 0; k < times; k++) {
      for (i = 0; i < targets.length; i++) {
        var tg = targets[i].e
        if (!tg || !isAttackableMob(p, tg)) continue
        var tp = posOf(tg)
        if (!tp) continue
        var tdx = tp.x - pos.x, tdz = tp.z - pos.z
        var td = Math.sqrt(tdx * tdx + tdz * tdz)
        if (td > rng + 0.8) continue
        var tdot = td > 0.001 ? (tdx * h.x + tdz * h.z) / td : 1
        if (tdot < 0.2) continue
        if (hurtTarget(p, tg, dmg, Number(skill.knockback) || 0)) hits++
      }
    }
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.0, 1.45)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.85, 1.3)
    fxEmit(p, 'rapid_thrust', hits > 0 ? 'hit' : 'cast', {
      style: 'single', hits: hits, range: rng, radius: 1.2, dir: h,
      x: pos.x + h.x * rng * 0.5, y: pos.y + 1.1, z: pos.z + h.z * rng * 0.5
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  //  · 암습 : 10칸 내 적 등 뒤로 순간이동 + 다음 공격 +80% 추가 데미지 (RaksFx kind 18 · 그림자 링 + 등 뒤 기둥 + 붉은/보라 표식)
  function castAmbushTeleport(p, jobId, skill, ctx) {
    var pos = posOf(p)
    if (!pos) return false
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !isAttackableMob(p, target)) {
      try { target = keyCastTarget(p, skill) } catch (e1) {}
    }
    if (!target || !isAttackableMob(p, target)) {
      sayThrottle(p, 'need_target_' + skill.id, '§7[스킬] ' + String(skill.name || '암습') + ' — 사거리 안에 대상이 없어요.', 900)
      return false
    }
    var tp = posOf(target)
    var level = viewLevel(p)
    if (!tp || !level) return false
    var before = pos
    // 적이 바라보는 정면의 반대 = 등 뒤 (대상 yaw → 정면 벡터 = (-sin, cos), 등 뒤 = (sin, -cos))
    var tyaw = yawDegOf(target) * Math.PI / 180
    var bx = Math.sin(tyaw), bz = -Math.cos(tyaw)
    var fracs = [1.5, 1.1, 1.9, 0.8, 2.3]
    var ok = false
    var destX = 0, destY = 0, destZ = 0
    var k
    for (k = 0; k < fracs.length; k++) {
      var cx = tp.x + bx * fracs[k]
      var cz = tp.z + bz * fracs[k]
      var cy = tp.y
      if (isSolidBlock(level, cx, cy, cz) || isSolidBlock(level, cx, cy + 1.0, cz)) continue
      var yawTo = Math.atan2(-(tp.x - cx), (tp.z - cz)) * 180 / Math.PI
      var moved = tpTo(p, cx, cy, cz, yawTo, 0)
      if (moved) { ok = true; destX = cx; destY = cy; destZ = cz; break }
    }
    if (!ok) {
      sayThrottle(p, 'ambush_blocked_' + skill.id, '§c[스킬] ' + String(skill.name || '암습') + ' — 등 뒤에 설 공간이 없어요.', 900)
      return false
    }
    // 다음 공격 1회 +80% 추가 데미지 (그림자 잠행 강화와 같은 AMBUSH 버프 재사용)
    var ambCoef = (skill.ambushCoef !== undefined) ? Number(skill.ambushCoef) : 0.8
    var ambBonus = powerCoefOf(p, 'rogue', skill, ambCoef)
    AMBUSH[uuidStr(p)] = {
      until: Date.now() + ((Number(skill.ambushWindowMs) || 5000)),
      bonus: ambBonus, name: String(skill.name || '암습')
    }
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.05, 1.15)
    fxSound(p, 'ENTITY_ENDERPEARL_THROW', 0.85, 1.3)
    fxEmit(p, 'ambush_teleport', 'cast', {
      from: before, to: { x: destX, y: destY, z: destZ }, target: target, bonus: ambBonus, dir: hLookVec(p)
    })
    try {
      p.displayClientMessage(Text.of('§e[스킬] ' + String(skill.name || '암습') + ' — 다음 공격 +' + (Math.round(ambBonus * 10) / 10)), true)
    } catch (eMsg) {}
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // tpTo — 그림자 이동과 같은 명령어 방식으로 플레이어를 옮기고 yaw/pitch 를 맞춘다.
  function tpTo(p, x, y, z, yawDeg, pitchDeg) {
    var name = playerName(p)
    if (!name) return false
    try {
      var server = p.server
      if (server && typeof server.runCommandSilent === 'function') {
        server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' +
          (Math.round(x * 100) / 100) + ' ' + (Math.round(y * 1000) / 1000) + ' ' +
          (Math.round(z * 100) / 100) + ' ' + (Math.round(yawDeg * 10) / 10) + ' ' + (Math.round(pitchDeg * 10) / 10))
        return true
      }
    } catch (eTp) { warnOnce('ambush_tp', eTp) }
    try {
      if (typeof p.teleportTo === 'function') { p.teleportTo(x, y, z); return true }
    } catch (eTp2) { warnOnce('ambush_tp2', eTp2) }
    return false
  }
  //  · 연막 : 연막을 피우고 5초간 은신 상태 진입 · 은신 상태로 적 타격 시 추가 데미지 +30% 후 해제 (RaksFx kind 19)
  function castStealthVeil(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var ticks = Math.max(20, Math.floor(Number(skill.durationTicks) || 100))
    var inv = addEffectFor(p, ['INVISIBILITY'], ticks, 0)
    if (!inv) return false
    var bonus = Number(skill.stealthBonus)
    if (!(bonus > 0)) bonus = 0.30
    STEALTH[uuidStr(p)] = { until: Date.now() + ticks * 50, bonus: bonus, name: String(skill.name || '연막') }
    // 내 주변 적들이 나를 노리던 시선을 끊는다 (보스·포자쟁이는 isValidPrey 의 Invisible 검사로도 놓친다)
    try {
      var list = entitiesAround(p)
      for (var i = 0; i < list.length; i++) {
        var e = list[i]
        if (!e) continue
        try {
          if (typeof e.getTarget === 'function' && e.getTarget() === p) e.setTarget(null)
        } catch (eCl) {}
      }
    } catch (eList) {}
    fxSound(p, 'ENTITY_ILLUSIONER_PREPARE_MIRROR', 0.95, 1.1)
    fxSound(p, 'BLOCK_POWDER_SNOW_BREAK', 0.9, 0.85)
    fxEmit(p, 'stealth_veil', 'cast', {
      style: 'single', x: pos.x, y: pos.y, z: pos.z, radius: Number(skill.radius) || 4, ticks: ticks, bonus: bonus, inv: inv ? 1 : 0
    })
    try {
      p.displayClientMessage(Text.of('§e[스킬] ' + String(skill.name || '연막') + ' — ' + (Math.round(ticks / 20 * 10) / 10) + '초간 은신 (다음 타격 +' + Math.round(bonus * 100) + '%)'), true)
    } catch (eMsg) {}
    return true
  }
  function clearInvisibility(p) {
    try {
      var ME = loadClass('net.minecraft.world.effect.MobEffects')
      if (!ME) return
      var ev = ME.INVISIBILITY
      if (ev === undefined || ev === null) return
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e0) {}
      if (typeof p.removeEffect === 'function') p.removeEffect(ev)
    } catch (e1) {}
  }
  function rayLineHit(p, dir, range, radius, list) {
    var hits = []
    var eye = eyePos(p)
    if (!eye) return hits
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var c = bodyCenter(e)
      if (!c) continue
      var dx = c.x - eye.x, dy = c.y - eye.y, dz = c.z - eye.z
      var t = dx * dir.x + dy * dir.y + dz * dir.z
      if (t < 0.5 || t > range) continue
      var px = dx - dir.x * t, py = dy - dir.y * t, pz = dz - dir.z * t
      var perp = Math.sqrt(px * px + py * py + pz * pz)
      if (perp > radius + 0.35) continue
      hits.push({ ent: e, t: t })
    }
    hits.sort(function (a, b) { return a.t - b.t })
    return hits
  }
  function castPierceShot(p, jobId, skill) {
    var d = lookVec(p)
    var eye = eyePos(p)
    if (!eye) return false
    // 단단한 벽까지만 관통한다 — 풀·꽃·수련잎·나뭇잎은 그대로 투과
    var wallT = rayBlockDistance(viewLevel(p), eye, d, skill.range)
    var list = entitiesAround(p)
    var allHits = rayLineHit(p, d, skill.range, skill.radius, list)
    var hits = []
    var hi
    for (hi = 0; hi < allHits.length; hi++) {
      if (allHits[hi].t <= wallT) hits.push(allHits[hi])
    }
    var dmg = powerOf(p, jobId, skill)
    var i
    for (i = 0; i < hits.length; i++) hurtTarget(p, hits[i].ent, dmg, 0)
    var steps = 12
    var trailLen = wallT < skill.range ? wallT : skill.range
    for (i = 1; i <= steps; i++) {
      var t = trailLen * i / steps
      fxParticle(p, 'END_ROD', eye.x + d.x * t, eye.y + d.y * t, eye.z + d.z * t, 1, 0, 0, 0, 0)
      fxParticle(p, 'CRIT', eye.x + d.x * t, eye.y + d.y * t, eye.z + d.z * t, 1, 0.05, 0.05, 0.05, 0)
    }
    if (hits.length > 0) fxEmit(p, 'pierce_shot', 'hit', { hits: hits.length, wallT: wallT, style: 'longbow', x: eye.x + d.x * trailLen, y: eye.y + d.y * trailLen, z: eye.z + d.z * trailLen })
    else fxEmit(p, 'pierce_shot', 'cast', { hits: 0, wallT: wallT, style: 'longbow' })
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.4, 1.25)
    fxSound(p, 'ITEM_TRIDENT_THROW', 0.7, 1.3)
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // 궁수 · 단궁 속사 연발 — 빠른 2연속 화살 사격 + 경쾌한 민트 바람 스파크
  function castRapidVolley(p, jobId, skill) {
    var d = lookVec(p)
    var eye = eyePos(p)
    if (!eye) return false
    // 단단한 벽까지만 관통 — 풀·꽃·잎은 투과
    var wallT = rayBlockDistance(viewLevel(p), eye, d, skill.range)
    var list = entitiesAround(p)
    var allHits = rayLineHit(p, d, skill.range, skill.radius, list)
    var hits = []
    var hi
    for (hi = 0; hi < allHits.length; hi++) {
      if (allHits[hi].t <= wallT) hits.push(allHits[hi])
    }
    var dmg = powerOf(p, jobId, skill)
    var times = Math.max(1, Math.floor(Number(skill.hits) || 2))
    var totalHits = 0
    var i, k
    for (k = 0; k < times; k++) {
      for (i = 0; i < hits.length; i++) {
        if (hurtTarget(p, hits[i].ent, dmg, 0)) totalHits++
      }
    }
    var trailLen = wallT < skill.range ? wallT : skill.range
    // 2줄의 가는 민트 화살 궤적 — 위·아래 평행
    for (i = 1; i <= 12; i++) {
      var t = trailLen * i / 12
      fxParticle(p, 'END_ROD', eye.x + d.x * t, eye.y + d.y * t + 0.08, eye.z + d.z * t, 1, 0, 0, 0, 0)
      fxParticle(p, 'CRIT', eye.x + d.x * t, eye.y + d.y * t - 0.08, eye.z + d.z * t, 1, 0.04, 0.04, 0.04, 0)
    }
    fxEmit(p, 'pierce_shot', totalHits > 0 ? 'hit' : 'cast', {
      hits: totalHits, targetHits: hits.length, shots: times, style: 'shortbow', wallT: wallT,
      x: eye.x + d.x * trailLen, y: eye.y + d.y * trailLen, z: eye.z + d.z * trailLen
    })
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.35, 1.55)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.25, 1.3)
    try { if (typeof p.swing === 'function') p.swing() } catch (eSwR) {}
    return true
  }
  function castMultiShot(p, jobId, skill) {
    var eye = eyePos(p)
    if (!eye) return false
    var yaw0 = yawOf(p) * Math.PI / 180
    var pitch = pitchOf(p) * Math.PI / 180
    var cp = Math.cos(pitch)
    var list = entitiesAround(p)
    var level = viewLevel(p)
    var dmg = powerOf(p, jobId, skill)
    var rays = skill.rays || 3
    var spread = skill.spreadDeg || 14
    var hitIds = {}
    var dirs = []
    var rayT = []
    var totalHits = 0
    var r
    for (r = 0; r < rays; r++) {
      var off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      var yaw = yaw0 + off
      var dir = { x: -Math.sin(yaw) * cp, y: -Math.sin(pitch), z: Math.cos(yaw) * cp }
      dirs.push(dir)
      // 갈래마다 단단한 벽까지만 날아간다 — 풀·꽃·나뭇잎은 투과
      var wallT = rayBlockDistance(level, eye, dir, skill.range)
      rayT.push(wallT)
      var hits = rayLineHit(p, dir, skill.range, skill.radius, list)
      for (var h = 0; h < hits.length; h++) {
        if (hits[h].t > wallT) continue
        var e = hits[h].ent
        var id = entityIdNum(e)
        if (hitIds[String(id)]) continue
        hitIds[String(id)] = true
        totalHits++
        hurtTarget(p, e, dmg, 0)
      }
    }
    var steps = 7
    var s, t
    for (r = 0; r < dirs.length; r++) {
      var len = rayT[r] < skill.range ? rayT[r] : skill.range
      for (s = 1; s <= steps; s++) {
        t = len * s / steps
        fxParticle(p, 'CRIT', eye.x + dirs[r].x * t, eye.y + dirs[r].y * t, eye.z + dirs[r].z * t, 1, 0, 0, 0, 0)
      }
    }
    fxEmit(p, 'multi_shot', totalHits > 0 ? 'hit' : 'cast', {
      hits: totalHits, rays: rays, spreadDeg: spread, range: skill.range || 12,
      style: String(skill.style || 'shortbow')
    })
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.2, 1.0)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.0, 1.2)
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw2) {}
    return true
  }
  function castFireball(p, jobId, skill) {
    var level = null
    try { level = p.level } catch (e0) {}
    var eye = eyePos(p)
    if (!eye || !level) return false
    var d = lookVec(p)
    var range = skill.range
    var list = entitiesAround(p)
    // ── 마도서 · 화염 탄환 — 직선 위 첫 적 1명에게 꽂히는 빠른 단일 고화력 화염탄 ──
    if (String(skill.style || '') === 'tome') {
      var tWall = rayBlockDistance(level, eye, d, range)
      var tLimit = tWall < range ? tWall : range
      var tHits = rayLineHit(p, d, tLimit, Number(skill.radius) || 0.9, list)
      var tImpact = { x: eye.x + d.x * tLimit, y: eye.y + d.y * tLimit, z: eye.z + d.z * tLimit }
      var tEnt = null
      if (tHits.length > 0) {
        tEnt = tHits[0].ent
        var tc0 = bodyCenter(tEnt)
        if (tc0) tImpact = tc0
      }
      var tDmg = powerOf(p, jobId, skill)
      var tDealt = false
      if (tEnt) tDealt = hurtTarget(p, tEnt, tDmg, Number(skill.knockback) || 0)
      var tdx = tImpact.x - eye.x, tdy = tImpact.y - eye.y, tdz = tImpact.z - eye.z
      var tDist = Math.sqrt(tdx * tdx + tdy * tdy + tdz * tdz)
      var tSeg = Math.max(2, Math.floor(tDist / 0.9))
      var tk
      for (tk = 1; tk < tSeg; tk++) {
        var tf = tk / tSeg
        var tpx = eye.x + tdx * tf, tpy = eye.y + tdy * tf, tpz = eye.z + tdz * tf
        fxParticle(p, 'FLAME', tpx, tpy, tpz, 1, 0.03, 0.03, 0.03, 0.01)
        fxParticle(p, 'SOUL_FIRE_FLAME', tpx, tpy, tpz, 1, 0.03, 0.03, 0.03, 0.01)
        fxParticle(p, 'SMOKE', tpx, tpy, tpz, 1, 0.03, 0.03, 0.03, 0.01)
      }
      fxParticle(p, 'FLASH', tImpact.x, tImpact.y, tImpact.z, 1, 0, 0, 0, 0)
      fxParticle(p, 'FLAME', tImpact.x, tImpact.y, tImpact.z, 6, 0.28, 0.28, 0.28, 0.05)
      fxParticle(p, 'SOUL_FIRE_FLAME', tImpact.x, tImpact.y, tImpact.z, 4, 0.22, 0.22, 0.22, 0.03)
      fxAt(p, 'ENTITY_BLAZE_SHOOT', 1.2, 1.25, tImpact.x, tImpact.y, tImpact.z)
      fxAt(p, 'ENTITY_GENERIC_EXPLODE', 0.65, 1.55, tImpact.x, tImpact.y, tImpact.z)
      fxSound(p, 'ITEM_FIRECHARGE_USE', 0.7, 1.45)
      fxEmit(p, 'fireball', tDealt ? 'hit' : 'cast', {
        style: 'tome', hits: tDealt ? 1 : 0, x: tImpact.x, y: tImpact.y, z: tImpact.z,
        radius: 1.1, dir: { x: d.x, y: d.y, z: d.z }, len: tLimit
      })
      try { if (typeof p.swing === 'function') p.swing() } catch (eSw3T) {}
      return true
    }
    var hitCenter = null
    // 1) 직선 위 가장 가까운 적을 먼저 찾는다
    var hits = rayLineHit(p, d, range, 1.2, list)
    if (hits.length > 0) {
      var c0 = bodyCenter(hits[0].ent)
      if (c0) hitCenter = c0
    }
    // 2) 적이 없으면 벽/사거리 끝까지 날아가 터진다
    if (!hitCenter) {
      var fx = eye.x + d.x * range, fy = eye.y + d.y * range, fz = eye.z + d.z * range
      for (var t = 0.5; t <= range + 0.001; t += 0.25) {
        var nx = eye.x + d.x * t, ny = eye.y + d.y * t, nz = eye.z + d.z * t
        // 단단한 벽/블록에만 막힌다 — 풀·꽃·작은 잔디·수련잎·나뭇잎은 그대로 투과
        if (isSolidBlock(level, nx, ny, nz)) break
        fx = nx; fy = ny; fz = nz
      }
      hitCenter = { x: fx, y: fy, z: fz }
    }
    // 궤적 파티클
    var dx0 = hitCenter.x - eye.x, dy0 = hitCenter.y - eye.y, dz0 = hitCenter.z - eye.z
    var dist = Math.sqrt(dx0 * dx0 + dy0 * dy0 + dz0 * dz0)
    var seg = Math.max(2, Math.floor(dist / 1.2))
    var k
    for (k = 1; k < seg; k++) {
      var f = k / seg
      fxParticle(p, 'FLAME', eye.x + dx0 * f, eye.y + dy0 * f, eye.z + dz0 * f, 1, 0.05, 0.05, 0.05, 0.01)
      fxParticle(p, 'SMOKE', eye.x + dx0 * f, eye.y + dy0 * f, eye.z + dz0 * f, 1, 0.05, 0.05, 0.05, 0.01)
    }
    var r = skill.radius
    var dmg = powerOf(p, jobId, skill)
    var count = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var c = bodyCenter(e)
      if (!c) continue
      var ddx = c.x - hitCenter.x, ddy = c.y - hitCenter.y, ddz = c.z - hitCenter.z
      if (ddx * ddx + ddy * ddy + ddz * ddz > (r + 0.5) * (r + 0.5)) continue
      if (hurtTarget(p, e, dmg, skill.knockback)) count++
      // 불장판 감성 — 맞은 적을 3초 불태운다(바닐라 ignite API 가 있으면)
      try { if (typeof e.setSecondsOnFire === 'function') e.setSecondsOnFire(3) } catch (eBurn0) {}
      try { if (typeof e.igniteForSeconds === 'function') e.igniteForSeconds(3) } catch (eBurn1) {}
    }
    fxParticle(p, 'EXPLOSION', hitCenter.x, hitCenter.y, hitCenter.z, 1, 0, 0, 0, 0)
    fxAt(p, 'ENTITY_GENERIC_EXPLODE', 1.5, 1.1, hitCenter.x, hitCenter.y, hitCenter.z)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.0, 1.0)
    fxEmit(p, 'fireball', count > 0 ? 'hit' : 'cast', { style: 'staff', hits: count, x: hitCenter.x, y: hitCenter.y, z: hitCenter.z, radius: r })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw3) {}
    return true
  }
  function castLightning(p, jobId, skill, ctx) {
    // ── 지팡이 · 낙뢰 폭풍 — 범위 안 다중 주변 적 전격 파동 (대상 필요 없음) ──
    if (String(skill.style || '') !== 'tome') {
      var aim = mageGroundAim(p, Number(skill.range) || 9)
      if (!aim) return false
      var lr = Number(skill.radius) || 4.0
      var lmax = Math.max(1, Math.floor(Number(skill.maxTargets) || 6))
      var llist = entitiesAround(p)
      var lv = viewLevel(p)
      var cands = []
      var li, le, lep, ldx, ldz
      for (li = 0; li < llist.length; li++) {
        le = llist[li]
        if (!isAttackableMob(p, le)) continue
        lep = posOf(le)
        if (!lep) continue
        ldx = lep.x - aim.x; ldz = lep.z - aim.z
        var ld2 = ldx * ldx + ldz * ldz
        if (ld2 > (lr + 0.4) * (lr + 0.4)) continue
        if (Math.abs(lep.y - aim.y) > 4.5) continue
        cands.push({ ent: le, d2: ld2 })
      }
      cands.sort(function (a, b) { return a.d2 - b.d2 })
      var ldmg = powerOf(p, jobId, skill)
      var lhits = 0
      var ltargets = []
      for (li = 0; li < cands.length && li < lmax; li++) {
        le = cands[li].ent
        if (hurtTarget(p, le, ldmg, 0)) lhits++
        var lc = bodyCenter(le)
        if (lc) {
          ltargets.push({ x: lc.x, y: lc.y, z: lc.z })
          fxParticle(p, 'ELECTRIC_SPARK', lc.x, lc.y, lc.z, 8, 0.35, 0.9, 0.35, 0.2)
          fxParticle(p, 'END_ROD', lc.x, lc.y, lc.z, 3, 0.2, 1.0, 0.2, 0.04)
        }
      }
      if (lv) {
        fxAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 1.5, 1.05, aim.x, aim.y + 1, aim.z)
        fxAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.1, 1.2, aim.x, aim.y + 0.5, aim.z)
      }
      fxParticle(p, 'LIGHT', aim.x, aim.y + 1.0, aim.z, 1, 0, 0, 0, 0)
      fxEmit(p, 'lightning', lhits > 0 ? 'hit' : 'cast', {
        style: 'staff', x: aim.x, y: aim.y, z: aim.z, radius: lr, targets: ltargets, hits: lhits
      })
      try { if (typeof p.swing === 'function') p.swing() } catch (eSw4S) {}
      return true
    }
    // ── 마도서 · 연쇄 섬전 — 단일 집중 초고압 번개 일격 ──
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !isAttackableMob(p, target)) return false
    var pp = posOf(p), tp = posOf(target)
    if (pp && tp) {
      var dx = tp.x - pp.x, dy = tp.y - pp.y, dz = tp.z - pp.z
      var maxR = Number(skill.range) || 10
      if (dx * dx + dy * dy + dz * dz > maxR * maxR) return false
    }
    var dmg = powerOf(p, jobId, skill)
    var hit = hurtTarget(p, target, dmg, 0)
    var c = bodyCenter(target)
    if (c) {
      fxParticle(p, 'FLASH', c.x, c.y + 0.6, c.z, 1, 0, 0, 0, 0)
      fxParticle(p, 'LIGHT', c.x, c.y + 1.0, c.z, 1, 0, 0, 0, 0)
      fxAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 1.7, 1.3, c.x, c.y, c.z)
      fxAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.35, 1.3, c.x, c.y, c.z)
    }
    fxEmit(p, 'lightning', hit ? 'hit' : 'cast', {
      style: 'tome', target: target, hits: hit ? 1 : 0,
      x: c ? c.x : tp ? tp.x : 0, y: c ? c.y : tp ? tp.y : 64, z: c ? c.z : tp ? tp.z : 0
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw4) {}
    return true
  }

  // ── 지속 효과 저장소 ────────────────────────────────────────────
  var AMBUSH = {}          // uuid → { until, bonus, name } — 그림자 잠행 · 암습 다음 일격 강화
  var STEALTH = {}         // uuid → { until, bonus, name } — 도적 「연막」 은신 (다음 타격 +30% 후 해제)
  var BARRIER = {}         // uuid → until ms (결계 받는 피해 감소)
  var EVADE_IFRAME = {}    // uuid → until ms (2026-12-30 구르기·스텝 무적 프레임 — 그 동안 받는 피해 취소)
  var HEAL_ZONES = []      // { owner, x,y,z, radius, until, nextTick, perTick, reduce }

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

  function castHealField(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var ticks = Math.max(1, Math.floor(skill.durationTicks / skill.healIntervalTicks))
    var total = powerOf(p, jobId, skill)
    var perTick = total / ticks
    var uid = uuidStr(p)
    var i
    for (i = HEAL_ZONES.length - 1; i >= 0; i--) {
      if (HEAL_ZONES[i].owner === uid) HEAL_ZONES.splice(i, 1)
    }
    HEAL_ZONES.push({
      owner: uid, x: pos.x, y: pos.y, z: pos.z, radius: skill.radius,
      until: Date.now() + skill.durationTicks * 50, nextTick: Date.now(),
      perTick: perTick, ownerName: playerName(p)
    })
    fxParticle(p, 'HEART', pos.x, pos.y + 1.2, pos.z, 14, 2.2, 0.5, 2.2, 0.02)
    fxParticle(p, 'VILLAGER_HAPPY', pos.x, pos.y + 0.6, pos.z, 20, 2.5, 0.3, 2.5, 0.02)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.2, 1.1)
    fxEmit(p, 'heal_field', 'cast', { radius: skill.radius, x: pos.x, y: pos.y, z: pos.z })
    return true
  }
  function castBarrier(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var now = Date.now()
    var until = now + skill.durationTicks * 50
    var uid = uuidStr(p)
    var affect = []
    var all = entitiesAround(p)
    var i
    for (i = 0; i < all.length; i++) {
      var q = all[i]
      if (!q || !isPlayerLike(q)) continue
      if (!inRrpg(q)) continue
      var dx = Number(q.x) - pos.x, dy = Number(q.y) - pos.y, dz = Number(q.z) - pos.z
      if (dx * dx + dy * dy + dz * dz > skill.radius * skill.radius) continue
      var qu = uuidStr(q)
      if (!qu) continue
      if (qu === uid) { affect.push(q); continue }
      var members = partyMemberUuids(p)
      if (members.indexOf(qu) >= 0) affect.push(q)
    }
    if (affect.indexOf(p) < 0) affect.push(p)
    for (i = 0; i < affect.length; i++) {
      var t = affect[i]
      var tu = uuidStr(t)
      if (!tu) continue
      BARRIER[tu] = until
      try { t.displayClientMessage(Text.of('§b[스킬] 결계 — 8초 동안 받는 피해 25% 감소'), true) } catch (eMsg) {}
      var tp = posOf(t)
      if (tp) fxParticle(p, 'ENCHANT', tp.x, tp.y + 1.0, tp.z, 24, 0.6, 1.0, 0.6, 0.3)
    }
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.3, 1.4)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.0, 1.1)
    fxEmit(p, 'barrier', 'cast', { radius: skill.radius, affected: affect.length, x: pos.x, y: pos.y, z: pos.z })
    return true
  }

  // ── 도사 부채 트리 (2026-12-22) — 부적 트리와 같은 1·5슬롯을 바람 딜·CC·밀어내기로 채운다 ──
  // Lv.1 선풍진 — 전방 에메랄드 돌풍 부채꼴 피해 + 넉백 + 바람 잔상
  function castGaleStrike(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var h = hLookVec(p)
    var range = Number(skill.range) || 6
    var coneDeg = Number(skill.coneDeg) || 80
    var halfCos = Math.cos(coneDeg * Math.PI / 360)
    var list = entitiesAround(p)
    var dmg = powerOf(p, jobId, skill)
    var knock = Number(skill.knockback) || 0.9
    var hits = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      var d = Math.sqrt(dx * dx + dz * dz)
      if (d > range) continue
      var dot = d > 0.001 ? (dx * h.x + dz * h.z) / d : 1
      if (dot < halfCos) continue
      if (hurtTarget(p, e, dmg, knock)) hits++
    }
    // 바람 잔상 — 전방 부채꼴을 쓸어 나가는 기본 파티클 (상세 연출은 RpgSkillFx_Server)
    for (i = 1; i <= 6; i++) {
      var t = range * i / 6
      fxParticle(p, 'SWEEP_ATTACK', pos.x + h.x * t, pos.y + 0.9, pos.z + h.z * t, 2, 0.55, 0.3, 0.55, 0.02)
    }
    fxParticle(p, 'CLOUD', pos.x + h.x * 1.4, pos.y + 0.4, pos.z + h.z * 1.4, 8, 0.5, 0.2, 0.5, 0.05)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.3, 1.2)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.9, 1.35)
    fxEmit(p, 'heal_field', hits > 0 ? 'hit' : 'cast', {
      style: 'fan', x: pos.x, y: pos.y, z: pos.z, radius: range, coneDeg: coneDeg, hits: hits, dir: h
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // Lv.5 바람 장막 — 주변 적 둔화 + 밀어내기 + 본인 이동속도 상승
  function castWindVeil(p, jobId, skill) {
    var pos = posOf(p)
    if (!pos) return false
    var r = Number(skill.radius) || 6.5
    var dmg = powerOf(p, jobId, skill)
    var knock = Number(skill.knockback) || 1.1
    var slowTicks = Number(skill.slowTicks) || 60
    var slowAmp = (skill.slowAmp !== undefined) ? Number(skill.slowAmp) : 1
    var list = entitiesAround(p)
    var pushed = 0
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - pos.x, dz = ep.z - pos.z
      if (dx * dx + dz * dz > r * r) continue
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      if (dmg > 0) hurtTarget(p, e, dmg, knock)
      else knockAway(p, e, knock)
      addEffectFor(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], slowTicks, slowAmp)
      pushed++
    }
    // 본인 이동속도 상승 — 8초 이동속도 II(+40%)
    var durTicks = Number(skill.durationTicks) || 160
    var sped = addEffectFor(p, ['MOVEMENT_SPEED', 'SPEED'], durTicks, Number(skill.speedAmp) || 1)
    if (sped) {
      try { p.displayClientMessage(Text.of('§b[스킬] 바람 장막 — ' + Math.round(durTicks / 20) + '초 이동속도 II(+40%)'), true) } catch (eMsg) {}
    }
    fxParticle(p, 'SWEEP_ATTACK', pos.x, pos.y + 1.0, pos.z, 16, 2.4, 0.3, 2.4, 0.05)
    fxParticle(p, 'CLOUD', pos.x, pos.y + 0.5, pos.z, 14, 2.2, 0.25, 2.2, 0.04)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.2, 1.05)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.9, 1.35)
    fxEmit(p, 'barrier', 'cast', {
      style: 'fan', x: pos.x, y: pos.y, z: pos.z, radius: r, affected: pushed, sped: sped ? 1 : 0
    })
    return true
  }

  // ── 2026-12-30 전 직업 Lv.1 회피 — 「구르기」/「스텝」 ────────────────
  //   2027-01-02 형락님(1.5.83 인게임): "구르기가 아직도 스킬로 나간다" · "파티클나오면서" · "텔레포트해"
  //     → "너왜 Epic Fight 에있는 구르기 안쓰고 직접만들어쓰냐?" · "구르면 공허아래로도 떨어진다"
  //   자작 KubeJS 회피(이동·파티클·텔레포트·모션 직접 재생)를 전부 버리고 **Epic Fight 21.18.0 정식
  //   DodgeSkill(epicfight:roll · epicfight:step)** 을 그대로 회피기로 쓴다.
  //     · 왼쪽 Alt(key.epicfight.dodge — CombatAddonKeys 가 left alt 지정) → EF ControlEngine.maybeDodge
  //       → EF DODGE 슬롯 스킬 → CPSkillRequest → 서버 SkillContainer.requestCasting → DodgeSkill.executeOnServer
  //       → EF 자체 애니메이션(playAnimationSynchronized — 추적자+본인) · 모델 yaw · 루트 모션(클라
  //         LocalPlayerPatch → ActionAnimation.move → LivingEntity.move, 충돌 판정 그대로) · EF 자체 회피 무적
  //         (ATTACK_RESULT = DODGEABLE_SOURCE_VALIDATOR). 전부 EF 원본 동작이다 — 서버 tp 없음.
  //     · 이 파일은 ① EF DODGE 슬롯에 플레이어가 고른 스킬(구르기→epicfight:roll · 스텝→epicfight:step ·
  //       미투자→비움)을 맞춰 주고(syncEvadeEfSkill) ② EF 가 회피기를 발동하려는 순간(CAST_SKILL 이벤트 ·
  //       EF 스태미나 차감 전)에 마나·쿨타임을 검사해 통과하면 마나 차감·쿨타임·무적 프레임·Lv.1~5 거리
  //       배율만 얹는다(onEfDodgeCast). 실패하면 이벤트를 취소하고 안내만 한다(쿨·마나 미차감).
  //     · KubeJS 회피 이동·텔레포트·파티클·효과음 코드는 없다 (evadeTeleport · fxEvade 삭제).
  var EVADE_NATIVE_DIST = { evade_roll: 3.52, evade_step: 1.342 }   // EF 애니메이션 원본 수평 루트 모션 거리(칸)
  var DODGE_SCALE_JAVA = null
  try { DODGE_SCALE_JAVA = Java.loadClass('com.raks.mobs.compat.EpicFightDodgeMotion') } catch (eDs0) { DODGE_SCALE_JAVA = null }
  function sendEvadeScale(p, scale, durMs) {
    if (!DODGE_SCALE_JAVA || typeof DODGE_SCALE_JAVA.broadcastScale !== 'function') return false
    try { return !!DODGE_SCALE_JAVA.broadcastScale(p, Number(scale), Math.round(Number(durMs) || 2600)) } catch (eDs1) { return false }
  }
  var EF_EV_SLOTS = null, EF_EV_SKILLS = null, EF_EV_NET = null, EF_EV_PATCH = null
  try { EF_EV_SLOTS = Java.loadClass('yesman.epicfight.skill.SkillSlots') } catch (eEvs0) { EF_EV_SLOTS = null }
  try { EF_EV_SKILLS = Java.loadClass('yesman.epicfight.registry.entries.EpicFightSkills') } catch (eEvs1) { EF_EV_SKILLS = null }
  try { EF_EV_NET = Java.loadClass('yesman.epicfight.network.EpicFightNetworkManager') } catch (eEvs2) { EF_EV_NET = null }
  try { EF_EV_PATCH = Java.loadClass('yesman.epicfight.world.capabilities.EpicFightCapabilities') } catch (eEvs3) { EF_EV_PATCH = null }
  var evadeEfSyncWarned = false
  function wantedEvadeId(p) {
    if (investedLevelOf(p, 'evade_roll') >= 1) return 'evade_roll'
    if (investedLevelOf(p, 'evade_step') >= 1) return 'evade_step'
    return ''
  }
  // EF DODGE 슬롯을 플레이어의 회피 투자에 맞춘다 — 구르기=epicfight:roll · 스텝=epicfight:step · 미투자=비움.
  //   SkillContainer.setSkill(서버) + SPChangeSkill(본인·추적자) 동기화. 실패는 로그 1회만.
  function syncEvadeEfSkill(p) {
    if (!p || !EF_EV_PATCH || !EF_EV_SLOTS || !EF_EV_SKILLS || !EF_EV_NET) return false
    try {
      var patch = null
      try { patch = EF_EV_PATCH.getServerPlayerPatch(p) } catch (eP0) { patch = null }
      if (!patch) return false
      var container = patch.getSkill(EF_EV_SLOTS.DODGE)
      if (!container) return false
      var wantId = wantedEvadeId(p)
      var want = null
      var wantReg = ''
      if (wantId === 'evade_roll') { want = EF_EV_SKILLS.ROLL.get(); wantReg = 'epicfight:roll' }
      else if (wantId === 'evade_step') { want = EF_EV_SKILLS.STEP.get(); wantReg = 'epicfight:step' }
      var curReg = ''
      try { var cur = container.getSkill(); if (cur !== null) curReg = String(cur.getRegistryName()) } catch (eCur) {}
      if (curReg === wantReg) return true
      container.setSkill(want)
      if (want !== null) { try { patch.getPlayerSkills().addLearnedSkill(want) } catch (eLearn) {} }
      try { EF_EV_NET.sendToPlayer(container.createSyncPacketToLocalPlayer(), p) } catch (eSync0) {}
      try { EF_EV_NET.sendToAllPlayerTrackingThisEntity(container.createSyncPacketToRemotePlayer(), p) } catch (eSync1) {}
      return true
    } catch (eSync) {
      if (!evadeEfSyncWarned) { evadeEfSyncWarned = true; console.error(TAG + ' [회피] EF DODGE 슬롯 동기화 실패: ' + eSync) }
      return false
    }
  }
  function evadeEfSyncTick(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      try { syncEvadeEfSkill(players[i]) } catch (eEs) {}
    }
  }
  function evadeBlockCast(ev, p, key, msg, ms) {
    try { ev.setSkillExecutable(false) } catch (eB0) {}
    try { ev.cancel() } catch (eB1) {}
    sayThrottle(p, key, msg, ms || 700)
  }
  // EF 가 회피기(epicfight:roll · epicfight:step)를 발동하려는 순간(서버 · CAST_SKILL · EF 스태미나 차감 전)에
  //   마나·쿨타임·기력을 검사해 통과하면 차감·쿨타임·무적 프레임·Lv.1~5 거리 배율을 얹고, 실패하면 이벤트를 취소한다.
  function onEfDodgeCast(ev) {
    if (!ev) return
    var patch = null
    try { patch = ev.getEntityPatch() } catch (e0) {}
    if (!patch) return
    try { if (patch.isLogicalClient()) return } catch (e1) {}     // 서버 실행만
    var reg = ''
    try { reg = String(ev.getSkillContainer().getSkill().getRegistryName()) } catch (e2) {}
    var baseId = ''
    if (reg === 'epicfight:roll') baseId = 'evade_roll'
    else if (reg === 'epicfight:step') baseId = 'evade_step'
    else return
    var p = null
    try { p = patch.getOriginal() } catch (e3) {}
    if (!p) return
    if (!inRrpg(p)) return                                       // 생활 월드는 RpgEpicMode 가 따로 차단
    if (ev.isCanceled() || !ev.isExecutable()) return            // EF 자체 조건(지상·상태 등) 미충족 → 그냥 실패
    var skill = S.byId(baseId)
    if (!skill) return
    var lv = investedLevelOf(p, baseId)
    if (lv < 1) { evadeBlockCast(ev, p, 'evade_nolearn_' + baseId, '§c[스킬] ' + String(skill.name || '회피') + ' — 스킬 탭에서 SP를 투자해 배워야 해요.', 1200); return }
    var eff = skill
    try { if (typeof S.atLevel === 'function') eff = S.atLevel(skill, lv) || skill } catch (eAt) { eff = skill }
    var rem = cooldownLeft(p, eff)
    if (rem > 0) {
      var sec = Math.ceil(rem / 100) / 10
      evadeBlockCast(ev, p, 'evade_cd_' + baseId, '§e[스킬] ' + String(skill.name || '회피') + ' — 쿨타임 ' + sec.toFixed(1) + '초 남았어요.', 450)
      return
    }
    var cost = Number(eff.manaCost) || 0
    var cur = manaOf(p)
    if (cost > 0 && cur < cost) {
      evadeBlockCast(ev, p, 'evade_mana_' + baseId, '§c[스킬] 마나가 부족해요 — 필요 마나 ' + cost + ' / 현재 마나 ' + Math.floor(cur), 700)
      return
    }
    // EF 자체 기력(STAMINA) 소비(구르기 4 · 스텝 3)가 모자라면 EF 가 발동을 거절하므로 먼저 막는다(마나·쿨 차감 방지)
    var needSt = 0, haveSt = 0
    try { needSt = Number(ev.getSkillContainer().getSkill().getConsumption()) } catch (eSt0) {}
    try { haveSt = Number(patch.getStamina()) } catch (eSt1) {}
    if (needSt > 0 && haveSt < needSt) {
      evadeBlockCast(ev, p, 'evade_stamina_' + baseId, '§c[스킬] ' + String(skill.name || '회피') + ' — 기력이 부족해요.', 700)
      return
    }
    // 통과 — 마나 · 쿨타임 · 무적 프레임 · Lv.1~5 거리 배율(EF 루트 모션 수평 배율)만 얹는다. EF 가 나머지를 전부 한다.
    if (cost > 0) setMana(p, cur - cost)
    setCooldown(p, eff)
    var ifr = Math.max(1, Math.round(num0(eff.iframeTicks, 8) * 50))
    EVADE_IFRAME[uuidStr(p)] = Date.now() + ifr
    var nativeDist = num0(EVADE_NATIVE_DIST[baseId], 3.52)
    var targetDist = num0(eff.evadeDist, nativeDist)
    if (!(targetDist > 0.1)) targetDist = nativeDist
    var scale = Math.max(0.1, Math.min(2.5, targetDist / nativeDist))
    sendEvadeScale(p, scale, 2600)
  }
  try {
    var EFHooksEv = Java.loadClass('yesman.epicfight.api.event.EpicFightEventHooks$Player')
    var EFSubEv = Java.loadClass('yesman.epicfight.api.event.subscription.DefaultEventSubscription')
    var efDodgeSub = new JavaAdapter(EFSubEv, { fire: function (ev) { safe('ef_evade_cast', function () { onEfDodgeCast(ev) }) } })
    EFHooksEv.CAST_SKILL.registerEvent(efDodgeSub, 'raks_rrpg_evade_cast', 10)
    console.info(TAG + ' 회피 훅 등록 완료 — Epic Fight 정식 DodgeSkill(epicfight:roll · epicfight:step) CAST_SKILL 에서 마나·쿨·무적·거리 배율 처리')
  } catch (eEvHook) { console.error(TAG + ' [회피] EF CAST_SKILL 훅 등록 실패: ' + eEvHook) }

  function executeSkill(p, jobId, skill, ctx, now) {
    var base = String(skill.baseId || skill.id || '')
    var style = String(skill.style || '')
    switch (base) {
      case 'evade_roll':
      case 'evade_step':
        // 회피는 Epic Fight 정식 DodgeSkill(왼쪽 Alt)이 직접 실행한다 — 단축키 슬롯 발동 경로는 안내만.
        sayThrottle(p, 'evade_use_efkey', '§e[스킬] ' + String(skill.name || '회피') + ' — 왼쪽 Alt(Epic Fight 회피 키)로 발동해요.', 900)
        return false
      case 'shield_rush':
        if (style === 'greatsword') return castGreatswordLeap(p, jobId, skill)
        return castShieldRush(p, jobId, skill)
      case 'whirl_slash':
        if (style === 'greatsword') return castGreatswordSweep(p, jobId, skill)
        return castWhirlSlash(p, jobId, skill)
      case 'backstab':
        if (style === 'dual') return castCrossSlash(p, jobId, skill, ctx, now)
        return castBackstabMark(p, jobId, skill, ctx, now)
      case 'shadow_step':
        if (style === 'dual') return castShadowDash(p, jobId, skill)
        return castShadowStep(p, jobId, skill)
      // 2026-12-25 도적 1차 4스킬 리워크 — 연속 찌르기 · 암습 · 연막 (그림자 이동은 shadow_step 재사용)
      case 'rapid_thrust':
        return castRapidThrust(p, jobId, skill)
      case 'ambush_teleport':
        return castAmbushTeleport(p, jobId, skill, ctx)
      case 'stealth_veil':
        return castStealthVeil(p, jobId, skill)
      case 'pierce_shot':
        if (style === 'shortbow') return castRapidVolley(p, jobId, skill)
        return castPierceShot(p, jobId, skill)
      case 'multi_shot':
        return castMultiShot(p, jobId, skill)
      case 'fireball':
        return castFireball(p, jobId, skill)
      case 'lightning':
        return castLightning(p, jobId, skill, ctx)
      case 'heal_field':
        if (style === 'fan') return castGaleStrike(p, jobId, skill)
        return castHealField(p, jobId, skill)
      case 'barrier':
        if (style === 'fan') return castWindVeil(p, jobId, skill)
        return castBarrier(p, jobId, skill)
    }
    // 상위 스킬 15종(Lv.10·20·30) + 도적 쌍도 상위 3종 — RpgSkillTier_Server_v1.js 로 위임 (없으면 조용히 false)
    var T = (S.srv && S.srv.tier) ? S.srv.tier : null
    if (T && typeof T.cast === 'function') {
      try { return !!T.cast(p, jobId, skill, ctx || {}, now) } catch (eTier) { warnOnce('tier_' + skill.id, eTier); return false }
    }
    return false
  }
  // 단도 · 암살 일격 — 지정 단축키로 발동하면 고른 대상을 그 자리에서 바로 베어 180% 추가 피해를 넣는다.
  //   2026-12-24: 적 뒤 공격 자동 발동(behind_attack)을 없앴으므로 예약(BACKSTAB) 경로를 지우고
  //   항상 즉시 강타한다(2026-12-23 수정 동작 그대로).
  function backstabStrikeFx(p, target, bonus) {
    var tx = Number(target.x), ty = Number(target.y), tz = Number(target.z)
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    try {
      var tc = bodyCenter(target)
      if (tc) {
        fxParticle(p, 'CRIT', tc.x, tc.y, tc.z, 14, 0.4, 0.5, 0.4, 0.25)
        fxParticle(p, 'DAMAGE_INDICATOR', tc.x, tc.y, tc.z, 4, 0.3, 0.4, 0.3, 0.1)
        tx = tc.x; ty = tc.y; tz = tc.z
      }
    } catch (eTc) {}
    fxAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.1, 0.9, tx, ty, tz)
    fxEmit(p, 'backstab', 'hit', { style: 'single', target: target, bonus: bonus, x: tx, y: ty, z: tz })
  }
  function castBackstabMark(p, jobId, skill, ctx, now) {
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target) return false
    var bonus = powerOf(p, jobId, skill)
    // 지정 키 즉시 발동 — 고른 대상을 바로 베어 추가 피해를 지금 넣는다
    if (!isAttackableMob(p, target)) return false
    if (!(bonus > 0)) return false
    if (!hurtTarget(p, target, bonus, 0)) return false
    backstabStrikeFx(p, target, bonus)
    try { p.displayClientMessage(Text.of('§e[스킬] ' + String(skill.name || '암살 일격') + ' — 추가 피해 +' + (Math.round(bonus * 10) / 10)), true) } catch (eMsg) {}
    return true
  }
  // 쌍도 · 쌍인 교차 — 전방 대상에게 좌/우 2연속 교차 베기 (정면에서도 안정적 연타)
  function castCrossSlash(p, jobId, skill, ctx, now) {
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !isAttackableMob(p, target)) {
      try { if (S.srv && typeof S.srv.keyTargetOf === 'function') target = S.srv.keyTargetOf(p, skill) } catch (e1) {}
    }
    if (!target || !isAttackableMob(p, target)) {
      sayThrottle(p, 'need_target_' + skill.id, '§7[스킬] ' + String(skill.name || '쌍인 교차') + ' — 사거리 안에 대상이 없어요.', 900)
      return false
    }
    var dmg = powerOf(p, jobId, skill)
    var times = Math.max(1, Math.floor(Number(skill.hits) || 2))
    var hits = 0
    var i
    for (i = 0; i < times; i++) {
      if (hurtTarget(p, target, dmg, 0)) hits++
    }
    var tc = bodyCenter(target)
    if (tc) {
      fxEmit(p, 'backstab', 'hit', {
        style: 'dual', target: target, hits: hits, x: tc.x, y: tc.y, z: tc.z, dir: hLookVec(p)
      })
    }
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // 직업별 스킬과 무기 — 도적 단검 · 궁수 활/석궁 · 법사 지팡이 · 도사 부적류(신규 커스텀 49종 포함)는
  //   RpgWeapon_Shared_v1.js 의 직업 무기 분류표가 판별한다. RpgWeapon.restrictionOfPlayer 가
  //   타 직업 전용 무기(신규 무기 포함)와 레벨 부족(reqLevel 미만) 무기를 막고, 자기 직업 무기·
  //   공용 검 6종은 통과시킨다(레벨 제한은 RRPG 차원에서만 — 이 tryCast 도 inRrpg 뒤에 검사).
  //   (기존 동작 유지: 자기 직업이면 공용 기본 검을 들어도 스킬이 나간다 — rpgjobweapon_qa 가드)
  // ── 발동 공통 처리: 해금 → 쿨타임 → 마나 → 효과 ──────────────────
  function tryCast(p, skill, ctx, source) {
    if (!p || !skill) return 'notrigger'
    var jobId = jobIdOf(p)
    // 2026-12-30 구르기·스텝은 전 직업 공통 스킬 — 직업 일치·무기 제한을 묻지 않는다(직업이 있기만 하면 된다)
    var commonSk = (typeof S.isCommonSkill === 'function') ? !!S.isCommonSkill(skill) : false
    if (!jobId) return 'notrigger'
    if (!commonSk && jobId !== skill.job) return 'notrigger'
    if (!inRrpg(p)) return 'notrigger'
    // 2026-12-24 SP 12트리 개편 — 스킬 id 하나가 곧 그 트리의 스킬이다.
    //   예전처럼 무기 자세(검방/대검 등)로 다른 id 로 바꿔 끼우지 않는다 (전직 트리 분리·SP 투자 검사가 id 기준).
    // 직업별·레벨별 무기 제한 — 다른 직업 전용 무기(또는 직업 미선택 시 직업 무기), 또는
    // 플레이어 RPG 레벨이 무기의 reqLevel 미만이면 스킬도 발동하지 않는다(쿨타임·마나·효과 없음)
    // (안내·차단은 RpgWeapon_Server_v1.js 가 같은 공격/우클릭 이벤트에서 맡는다)
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (!commonSk) {
      if (!W || typeof W.jobOfItem !== 'function' || typeof W.stackId !== 'function') return 'blocked'
      var mainId = ''
      try { mainId = W.stackId(p.mainHandItem) } catch (eMain) {}
      if (W.jobOfItem(mainId) !== jobId) {
        sayThrottle(p, 'need_weapon_' + skill.id, '§c[스킬] 자기 직업 무기를 주손에 들어야 해요.', 1000)
        return 'blocked'
      }
      if (typeof W.restrictionOfHand === 'function') {
        var wr = W.restrictionOfHand(p, 'main')
        if (wr) {
          sayThrottle(p, 'weapon_block_' + skill.id, '§c' + String(wr.message || '이 무기로는 스킬을 쓸 수 없어요.'), 1000)
          return 'blocked'
        }
      }
    }
    var lv = levelOf(p)
    if (lv < skill.unlock) {
      sayThrottle(p, 'lock_' + skill.id, '§7[스킬] ' + skill.name + ' — Lv.' + skill.unlock + '에 해금됩니다.', 1500)
      return 'locked'
    }
    // SP 투자(스킬 레벨 1 이상) · 트리 접근 확인 — 레벨만으로 자동 보유하지 않는다
    var invLv = investedLevelOf(p, skill.id)
    if (invLv < 1) {
      sayThrottle(p, 'learn_' + skill.id, '§7[스킬] ' + skill.name + ' — 스킬 탭에서 SP를 투자해 배워야 해요.', 1500)
      return 'locked'
    }
    if (typeof S.treeAccessible === 'function' && !S.treeAccessible(skill, jobId, advIdOf(p))) {
      sayThrottle(p, 'tree_' + skill.id, '§c[스킬] 지금 직업·전직에서는 쓸 수 없는 스킬이에요.', 1200)
      return 'blocked'
    }
    // 스킬 레벨만큼 피해·지속을 키운 사본으로 발동한다 (Lv.1 → Lv.5)
    skill = (typeof S.atLevel === 'function') ? (S.atLevel(skill, invLv) || skill) : skill
    var rem = cooldownLeft(p, skill)
    if (rem > 0) {
      var sec = Math.ceil(rem / 100) / 10
      sayThrottle(p, 'cd_' + skill.id, '§e[스킬] ' + skill.name + ' — 쿨타임 ' + sec.toFixed(1) + '초 남았어요.', 450)
      return 'fail'
    }
    var cost = skill.manaCost || 0
    if (cost > 0) {
      var cur = manaOf(p)
      if (cur < cost) {
        var need = cost, have = Math.floor(cur)
        sayThrottle(p, 'mana_' + skill.id, '§c[스킬] 마나가 부족해요 — 필요 마나 ' + need + ' / 현재 마나 ' + have, 700)
        tellThrottle(p, 'mana_' + skill.id, '§c[스킬] ' + skill.name + ' — 마나가 부족합니다. (필요 마나 ' + need + ' / 현재 마나 ' + have + ')', 1200)
        return 'fail'
      }
    }
    var ok = false
    var now = Date.now()
    // 2026-12-25 — 이번 발동의 원형 스킬 id 를 FX 쪽에 심는다(RpgSkillTierFx 가 Lv.5 16종 전용 3D 이펙트로 라우팅).
    //   tryCast 가 executeSkill 을 동기로 1회 부르는 동안만 유효하고 바로 지운다.
    if (S && S.fxSrv) { try { S.fxSrv.castSid = String(skill.id || '') } catch (eSid0) {} }
    try {
      ok = executeSkill(p, jobId, skill, ctx || {}, now)
    } catch (eCast) {
      warnOnce('cast_' + skill.id, eCast)
      ok = false
    }
    if (S && S.fxSrv) { try { S.fxSrv.castSid = '' } catch (eSid1) {} }
    if (!ok) {
      // 2026-12-23: 발동 실패(예외·대상 없음·효과 미발생)는 절대 무음으로 넘기지 않는다 — 쿨타임·마나는 그대로 유지
      // 2027-01-02: 회피(구르기·스텝)는 executeSkill 이 이미 "왼쪽 Alt(Epic Fight 회피 키)" 안내를 띄운다 — 일반 실패 문구로 덮지 않는다.
      var bfail = String(skill.baseId || skill.id || '')
      if (bfail !== 'evade_roll' && bfail !== 'evade_step') {
        sayThrottle(p, 'castfail_' + skill.id, '§c[스킬] ' + String(skill.name || skill.id) + ' — 발동하지 못했어요.', 900)
      }
      return 'fail'
    }
    // 성공(ok === true)했을 때에만 쿨타임·마나를 차감한다
    setCooldown(p, skill)
    if (cost > 0) setMana(p, Math.max(0, manaOf(p) - cost))
    var suffix = cost > 0 ? (' · 마나 -' + cost) : ''
    var lvTag = (Number(skill.lv) > 1) ? (' Lv.' + Number(skill.lv)) : ''
    actionBar(p, '§6[스킬] ' + skill.name + lvTag + '! §7(쿨 ' + skill.cooldownSec + '초' + suffix + ')')
    return 'ok'
  }
  // ── 지정 단축키 즉시 발동 (스킬 탭 슬롯 · SkillTab_Client → SkillTab_Server → 여기) ──
  //   스킬은 이 경로(플레이어가 지정한 슬롯 단축키)로만 발동한다 — 조건 자동 발동 없음(2026-12-24).
  //   직업 · RRPG 차원 · 해금 레벨 · 쿨타임 · 마나 · 직업/레벨 무기 제한은 tryCast 가 그대로 검사한다.
  //   대상이 필요한 스킬(뒤치기 · 번개)은 사거리 안에서 바라보는 쪽의 가장 가까운 적을 고른다.
  function keyCastTarget(p, skill) {
    var list = entitiesAround(p)
    var pos = posOf(p)
    if (!pos) return null
    var h = hLookVec(p)
    var maxD = (skill.range || 4)
    if (skill.id === 'lightning') maxD = 6
    if (String(skill.baseId || '') === 'backstab') maxD = skill.range || 4
    if (!(maxD > 0)) maxD = 4
    var best = null
    var bestScore = 1e9
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!isAttackableMob(p, e)) continue
      var ep = posOf(e)
      if (!ep) continue
      var dx = ep.x - pos.x, dy = ep.y - pos.y, dz = ep.z - pos.z
      if (Math.abs(dy) > 3.0) continue
      var d2 = dx * dx + dz * dz
      if (d2 > maxD * maxD) continue
      var d = Math.sqrt(d2)
      var facing = d > 0.001 ? (dx * h.x + dz * h.z) / d : 1
      if (facing < -0.25) continue   // 등 뒤의 적은 고르지 않는다
      var score = d - facing * 1.5
      if (score < bestScore) { bestScore = score; best = e }
    }
    return best
  }
  // ── 발동 가능 여부만 검사 (2026-12-22 법사 스킬 선택→우클릭 캐스팅) ─────
  //   tryCast 와 같은 규칙(직업·RRPG·무기 제한·해금·쿨타임·마나)을 실행 없이 확인한다.
  //   실패 사유는 tryCast 와 같은 문구로 짧게 안내한다 — 'ok' | 'notrigger' | 'blocked' | 'locked' | 'cooldown' | 'mana' | 'no_skill'
  function checkSkill(p, skillId) {
    if (!p || !isPlayerLike(p)) return 'notrigger'
    var skill = S.byId(String(skillId === undefined || skillId === null ? '' : skillId))
    if (!skill) return 'no_skill'
    var jobId = jobIdOf(p)
    var commonSk2 = (typeof S.isCommonSkill === 'function') ? !!S.isCommonSkill(skill) : false
    if (!jobId) return 'notrigger'
    if (!commonSk2 && jobId !== skill.job) return 'notrigger'
    if (!inRrpg(p)) return 'notrigger'
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (!commonSk2) {
      if (!W || typeof W.jobOfItem !== 'function' || typeof W.stackId !== 'function') return 'blocked'
      var mainId = ''
      try { mainId = W.stackId(p.mainHandItem) } catch (eMain) {}
      if (W.jobOfItem(mainId) !== jobId) {
        sayThrottle(p, 'need_weapon_' + skill.id, '§c[스킬] 자기 직업 무기를 주손에 들어야 해요.', 1000)
        return 'blocked'
      }
      if (typeof W.restrictionOfHand === 'function') {
        var wr = W.restrictionOfHand(p, 'main')
        if (wr) {
          sayThrottle(p, 'weapon_block_' + skill.id, '§c' + String(wr.message || '이 무기로는 스킬을 쓸 수 없어요.'), 1000)
          return 'blocked'
        }
      }
    }
    var lv = levelOf(p)
    if (lv < skill.unlock) {
      sayThrottle(p, 'lock_' + skill.id, '§7[스킬] ' + skill.name + ' — Lv.' + skill.unlock + '에 해금됩니다.', 1500)
      return 'locked'
    }
    var invLv2 = investedLevelOf(p, skill.id)
    if (invLv2 < 1) {
      sayThrottle(p, 'learn_' + skill.id, '§7[스킬] ' + skill.name + ' — 스킬 탭에서 SP를 투자해 배워야 해요.', 1500)
      return 'locked'
    }
    if (typeof S.treeAccessible === 'function' && !S.treeAccessible(skill, jobId, advIdOf(p))) {
      sayThrottle(p, 'tree_' + skill.id, '§c[스킬] 지금 직업·전직에서는 쓸 수 없는 스킬이에요.', 1200)
      return 'blocked'
    }
    var rem = cooldownLeft(p, skill)
    if (rem > 0) {
      var sec = Math.ceil(rem / 100) / 10
      sayThrottle(p, 'cd_' + skill.id, '§e[스킬] ' + skill.name + ' — 쿨타임 ' + sec.toFixed(1) + '초 남았어요.', 450)
      return 'cooldown'
    }
    var cost = skill.manaCost || 0
    if (cost > 0) {
      var cur = manaOf(p)
      if (cur < cost) {
        var need = cost, have = Math.floor(cur)
        sayThrottle(p, 'mana_' + skill.id, '§c[스킬] 마나가 부족해요 — 필요 마나 ' + need + ' / 현재 마나 ' + have, 700)
        tellThrottle(p, 'mana_' + skill.id, '§c[스킬] ' + skill.name + ' — 마나가 부족합니다. (필요 마나 ' + need + ' / 현재 마나 ' + have + ')', 1200)
        return 'mana'
      }
    }
    return 'ok'
  }
  function skillCooldownLeft(p, skillId) {
    var skill = S.byId(String(skillId || ''))
    if (!skill) return 0
    var rem = Number(cooldownLeft(p, skill))
    return rem > 0 ? rem : 0
  }
  // ── 지정 단축키 발동 (2026-12-22: 법사 스킬은 키를 누르면 "선택"만) ──────
  //   법사(mage) 스킬은 즉시 발동하지 않고 RpgMageCast.srv.prime 으로 선택(프라이밍)만 한다.
  //   그 뒤 우클릭 캐스팅이 끝나면 RpgMageCast 가 S.srv.castDirect 로 실제 발동한다.
  //   타 직업(및 RpgMageCast 가 없는 QA 환경)은 예전처럼 castDirect 로 바로 발동한다.
  function castByKey(p, skillId, keyLabel, evadeDir) {
    if (!p || !isPlayerLike(p)) return 'no_player'
    if (!inRrpg(p)) return 'notrigger'
    var skill = S.byId(String(skillId === undefined || skillId === null ? '' : skillId))
    if (!skill) return 'no_skill'
    var M = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
    if (skill.job === 'mage' && jobIdOf(p) === 'mage') {
      // 2026-12-24 SP 12트리 — 법사 스킬도 id 그대로. 프라이밍(캐스팅) 대상만 prime 으로 넘긴다.
      //   성직자·새 원소술사 스킬은 instant 라 바로 발동한다.
      if (!skill.instant && M && M.srv && typeof M.srv.prime === 'function') {
        return M.srv.prime(p, skill.id, keyLabel)
      }
      return castDirect(p, skill.id, keyLabel, evadeDir)
    }
    return castDirect(p, skillId, keyLabel, evadeDir)
  }
  // 실제로 바로 발동 — 우클릭 캐스팅 완료·타 직업 단축키가 쓴다.
  //   evadeDir(선택): 회피 스킬 입력 방향 'forward'|'backward'|'left'|'right' — 없으면 바라보는 방향(forward).
  function castDirect(p, skillId, keyLabel, evadeDir) {
    if (!p || !isPlayerLike(p)) return 'no_player'
    if (!inRrpg(p)) return 'notrigger'
    var skill = S.byId(String(skillId === undefined || skillId === null ? '' : skillId))
    if (!skill) return 'no_skill'
    // 2026-12-24 SP 12트리 — 무기 자세(검방/대검·단도/쌍도·단궁/장궁·지팡이/마도서)로 스킬 id 를 바꿔 끼우지 않는다.
    //   스킬 id 가 곧 그 스킬이며, 쓸 수 있는지는 tryCast 의 해금·SP 투자·트리 접근 검사가 판단한다.
    var ctx = { source: 'key', evadeDir: String(evadeDir || '') }
    var base = String(skill.baseId || skill.id || '')
    var needTarget = (base === 'backstab') || (base === 'abyss_exec') || (base === 'ambush_teleport') || (base === 'venom_flurry' && String(skill.style || 'single') !== 'dual')
    if (needTarget) {
      var target = keyCastTarget(p, skill)
      if (!target) {
        sayThrottle(p, 'need_target_' + skill.id, '§7[스킬] ' + skill.name + ' — 사거리 안에 대상이 없어요.', 900)
        return 'no_target'
      }
      ctx.target = target
    }
    return tryCast(p, skill, ctx, 'key')
  }
  // SkillTab_Server_v1.js 가 부를 수 있게 공유 객체(S.srv)에 다리를 채운다
  try {
    if (S.srv) {
      S.srv.castByKey = castByKey
      S.srv.castDirect = castDirect
      S.srv.checkSkill = checkSkill
      S.srv.cooldownLeftOf = skillCooldownLeft
      S.srv.keyTargetOf = keyCastTarget
      S.srv.tryCast = tryCast
      S.srv.investedSpOf = investedSpOf
      S.srv.resetSkills = resetSkills
      S.srv.investedLevelOf = investedLevelOf
      S.srv.applySkillBatch = applySkillBatch
      S.srv.spTotalOf = function (level) { return (S && typeof S.spTotalOf === 'function') ? S.spTotalOf(level) : Math.max(0, Math.floor(Number(level) || 0)) * 2 }
      // RpgSkillTier_Server_v1.js(상위 스킬 15종)가 같은 규칙·수치를 그대로 쓰도록 도우미를 연다
      S.srv.util = {
        powerOf: powerOf, powerCoefOf: powerCoefOf, hurtTarget: hurtTarget, knockAway: knockAway,
        isAttackableMob: isAttackableMob, entitiesAround: entitiesAround, entityIdNum: entityIdNum,
        posOf: posOf, bodyCenter: bodyCenter, eyePos: eyePos, lookVec: lookVec, hLookVec: hLookVec,
        yawOf: yawOf, pitchOf: pitchOf, levelOf: levelOf, jobIdOf: jobIdOf,
        manaOf: manaOf, setMana: setMana,
        actionBar: actionBar, sayThrottle: sayThrottle, tellThrottle: tellThrottle,
        fxParticle: fxParticle, fxSound: fxSound, fxAt: fxAt, fxEmit: fxEmit,
        partyMemberUuids: partyMemberUuids,
        rayLineHit: rayLineHit, rayBlockDistance: rayBlockDistance,
        isSolidBlock: isSolidBlock, isOpenCell: isOpenCell, viewLevel: viewLevel,
        inRrpg: inRrpg, isRrpgEntity: isRrpgEntity, entityDimId: entityDimId,
        uuidStr: uuidStr, playerName: playerName, isPlayerLike: isPlayerLike,
        collectInto: collectInto, playersOf: playersOf
      }
    }
  } catch (eSrv) { warnOnce('srv', eSrv) }

  // (2026-12-24) 평타(AttackEntityEvent)·우클릭(RightClickItem/Block)·방패 막기(LivingShieldBlockEvent)
  //   자동 스킬 발동을 제거했다 — 스킬은 스킬 탭에서 지정한 단축키(castByKey → tryCast)로만 발동한다.
  //   평타는 순수 평타(일반 타격 피해 + 일반 스윙 연출)만 낸다.

  // ── 이벤트: 받는 피해 — 회피 무적(구르기·스텝) 취소 · 그림자 잠행 암습 추가 피해 · 결계 감소 ──
  //   낙하 · 세계 밖 · kill(BYPASSES_INVULNERABILITY) 피해는 회피 무적으로 막지 않는다 (옛 회피기 규칙 그대로).
  function isEvadeExcluded(src) {
    if (!src) return true
    try {
      if (DamageTypeTagsCls && DamageTypeTagsCls.IS_FALL && typeof src.is === 'function' && src.is(DamageTypeTagsCls.IS_FALL)) return true
    } catch (e0) {}
    try {
      if (DamageTypeTagsCls && DamageTypeTagsCls.BYPASSES_INVULNERABILITY && typeof src.is === 'function' && src.is(DamageTypeTagsCls.BYPASSES_INVULNERABILITY)) return true
    } catch (e1) {}
    try {
      if (DamageTypesCls && DamageTypesCls.OUT_OF_WORLD && typeof src.is === 'function' && src.is(DamageTypesCls.OUT_OF_WORLD)) return true
    } catch (e2) {}
    var id = ''
    try { if (typeof src.getMsgId === 'function') id = String(src.getMsgId() || '') } catch (e3) {}
    if (!id) {
      try {
        var holder = typeof src.type === 'function' ? src.type() : null
        if (holder) {
          if (typeof holder.location === 'function') id = String(holder.location())
          else if (typeof holder.msgId === 'function') id = String(holder.msgId())
        }
      } catch (e4) {}
    }
    id = id.toLowerCase()
    if (id.indexOf('fall') >= 0) return true
    if (id.indexOf('out_of_world') >= 0) return true
    if (id.indexOf('kill') >= 0) return true
    return false
  }
  function onEvadeIncomingDamage(event) {
    var victim = null
    try { victim = event.getEntity() } catch (e0) {}
    if (!victim) { try { victim = event.entity } catch (e1) {} }
    if (!victim || !isPlayerLike(victim)) return
    if (!inRrpg(victim)) return
    var uid = uuidStr(victim)
    if (!uid) return
    var until = Number(EVADE_IFRAME[uid] || 0)
    if (!(until > 0)) return
    var now = Date.now()
    if (until < now) { delete EVADE_IFRAME[uid]; return }
    var src = null
    try { src = event.getSource() } catch (e2) {}
    if (!src) { try { src = event.source } catch (e3) {} }
    if (isEvadeExcluded(src)) return
    try { event.setCanceled(true) } catch (e4) { try { event.setAmount(0) } catch (e5) {} }
  }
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
    if (!isRrpgEntity(target)) return
    var dmg = damageOf(event)
    if (!(dmg > 0)) return
    var now = Date.now()
    var i
    // 결계 — 결계에 든 플레이어가 받는 피해 감소
    if (isPlayerLike(target)) {
      var tu = uuidStr(target)
      var until = BARRIER[tu] || 0
      if (until > now) {
        setDamage(event, dmg * (1 - 0.25))
        dmg = damageOf(event)
      } else if (until > 0) {
        delete BARRIER[tu]
      }
    }
    // 그림자 잠행 스킬(지정 키 발동)으로 받은 다음 일격 1회에만 암습 추가 피해를 더한다
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    if (!source) return
    var attacker = null
    try { attacker = source.getEntity() } catch (e4) {}
    if (!attacker) { try { attacker = source.player } catch (e5) {} }
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return
    if (!inRrpg(attacker)) return
    var au = uuidStr(attacker)
    // 그림자 잠행 — 다음 일격 1회에 암습 추가 피해를 얹는다
    var amb = AMBUSH[au]
    if (amb) {
      if (amb.until < now) {
        delete AMBUSH[au]
      } else {
        delete AMBUSH[au]
        setDamage(event, dmg + amb.bonus)
        dmg = damageOf(event)
        try {
          attacker.displayClientMessage(Text.of('§e[스킬] ' + String(amb.name || '그림자 잠행') + ' — 암습 강화 +' + (Math.round(amb.bonus * 10) / 10)), true)
        } catch (eAmbMsg) {}
        var ac = bodyCenter(target)
        if (ac) fxParticle(attacker, 'CRIT', ac.x, ac.y, ac.z, 12, 0.35, 0.45, 0.35, 0.22)
        fxEmit(attacker, 'shadow_step', 'ambush', {
          style: 'single', target: target, bonus: amb.bonus,
          x: ac ? ac.x : Number(target.x), y: ac ? ac.y : Number(target.y) + 1, z: ac ? ac.z : Number(target.z)
        })
      }
    }
    // 도적 「연막」 은신 — 은신 상태로 적 타격 시 추가 데미지 +30% 후 은신 해제 (2026-12-25)
    var stl = STEALTH[au]
    if (stl) {
      if (stl.until < now) {
        delete STEALTH[au]
      } else {
        delete STEALTH[au]
        var smult = 1 + Number(stl.bonus || 0.30)
        setDamage(event, dmg * smult)
        dmg = damageOf(event)
        clearInvisibility(attacker)
        try {
          attacker.displayClientMessage(Text.of('§e[스킬] ' + String(stl.name || '연막') + ' — 은신 일격 +' + Math.round(Number(stl.bonus || 0.30) * 100) + '%'), true)
        } catch (eStlMsg) {}
        var sc = bodyCenter(target)
        fxEmit(attacker, 'stealth_veil', 'burst', {
          burst: 1, style: 'single', target: target,
          x: sc ? sc.x : Number(target.x), y: sc ? sc.y : Number(target.y) + 1, z: sc ? sc.z : Number(target.z)
        })
      }
    }
  }

  // ── 1초 틱: 회복진 장판 · 만료 정리 ──────────────────────────────
  var tickCount = 0
  function healZonesTick(server) {
    var now = Date.now()
    var players = playersOf(server)
    var z
    for (z = HEAL_ZONES.length - 1; z >= 0; z--) {
      var zone = HEAL_ZONES[z]
      if (zone.until < now) { HEAL_ZONES.splice(z, 1); continue }
      if (zone.nextTick > now) continue
      zone.nextTick = now + 1000
      var members = []
      var owner = null
      for (var a = 0; a < players.length; a++) {
        var po = players[a]
        if (!po || !isPlayerLike(po)) continue
        if (uuidStr(po) === zone.owner) { owner = po; break }
      }
      if (owner) members = partyMemberUuids(owner)
      var healed = 0
      var q
      for (q = 0; q < players.length; q++) {
        var pl = players[q]
        if (!pl || !isPlayerLike(pl)) continue
        if (!inRrpg(pl)) continue
        var pu = uuidStr(pl)
        if (pu !== zone.owner && members.indexOf(pu) < 0) continue
        var dx = Number(pl.x) - zone.x, dy = Number(pl.y) - zone.y, dz = Number(pl.z) - zone.z
        if (dx * dx + dy * dy + dz * dz > zone.radius * zone.radius) continue
        try {
          var hp = Number(pl.getHealth())
          var maxHp = Number(pl.getMaxHealth())
          if (hp > 0 && hp < maxHp) {
            pl.setHealth(Math.min(maxHp, hp + zone.perTick))
            healed++
            fxParticle(pl, 'HEART', Number(pl.x), Number(pl.y) + 1.2, Number(pl.z), 2, 0.2, 0.2, 0.2, 0.01)
          }
        } catch (eHeal) {}
      }
      if (healed > 0 && owner) fxSound(owner, 'BLOCK_BREWING_STAND_BREW', 0.35, 1.5)
    }
  }
  function cleanupExpired() {
    var now = Date.now()
    var k
    for (k in AMBUSH) { if (AMBUSH[k].until <= now) delete AMBUSH[k] }
    for (k in BARRIER) { if (BARRIER[k] <= now) delete BARRIER[k] }
    for (k in EVADE_IFRAME) { if (EVADE_IFRAME[k] <= now) delete EVADE_IFRAME[k] }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  //   스킬 자동 발동을 위한 이벤트(AttackEntityEvent · RightClickItem/Block · LivingShieldBlockEvent · rpg:skill)는
  //   등록하지 않는다(2026-12-24). 남은 것은 받는 피해 보정(beforeHurt)과 회복진 장판 틱뿐이다.
  try {
    EntityEvents.beforeHurt(function (event) {
      safe('hurt', function () { onBeforeHurt(event) })
    })
  } catch (eReg5) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg5) }

  // 2026-12-30 회피 무적 프레임 — LivingIncomingDamageEvent 를 취소한다(옛 RpgCombatMotion 회피기와 같은 이벤트)
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
        safe('evade_hurt', function () { onEvadeIncomingDamage(event) })
      })
    }
  } catch (eRegEvHurt) { console.error(TAG + ' 회피 무적 이벤트 등록 실패: ' + eRegEvHurt) }

  //   이벤트 등록 마침 — 이 파일은 자동 스킬 발동 이벤트를 하나도 등록하지 않는다.
  //   (구르기 신호 rpg:skill 수신기 · Combat Roll 서버 훅 · AttackEntityEvent · RightClickItem/Block ·
  //    LivingShieldBlockEvent 제거 — 클라 RpgSkill_Client_v1.js 의 구르기 신호 송신도 함께 제거했다)

  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 20 !== 0) return
      safe('tick', function () {
        cleanupExpired()
        var server = null
        try { server = event.server } catch (e0) {}
        if (server) { healZonesTick(server); evadeEfSyncTick(server) }
      })
    })
  } catch (eReg8) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg8) }

  console.info(TAG + ' 로드 완료 — SP 기반 12트리 128스킬(전직 전 4직업 트리 64 · 전직 후 8전직 트리 64 · 티어당 4개 · 스킬당 최대 5레벨) · 레벨업당 1 SP · RRPG 전용 · 스킬 탭에서 찍은 스킬을 단축키로만 발동')
})()
