// kubejs/server_scripts/RpgCombatHud_Server_v1.js
// ⚔️ RRPG 전투 HUD — 스킬 2종 쿨타임 · 직업/레벨/마나 서버 동기화 (v1 · 2026-12-22)
//   필요: startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//   받는 곳: client_scripts/RpgHud_Client_v1.js (NetworkEvents.dataReceived 'rpg:hud_cd')
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RpgSkill_Server_v1.js 가 플레이어 persistentData 에 남기는 스킬 쿨타임 키
//       raks_skill_cd_<스킬id> = 끝나는 시각(ms, long)
//     를 그대로 읽어(수정하지 않음), 현재 직업의 스킬 2종(Lv.1 슬롯 · Lv.5 슬롯)의
//     남은 쿨타임 · 총 쿨타임 · 직업 · 레벨 · 마나를 rpg:hud_cd 패킷으로 보낸다.
//   · 접속 · 부활 · 차원 이동 · 직업 변경 · 쿨타임 시작 때 값이 바뀌므로 매 틱 서명을
//     비교해 바뀐 플레이어에게만 보낸다. 쿨타임 남은 시간은 클라이언트가 받은 시각 기준으로
//     스스로 줄여 그린다(서버가 매 틱 보내지 않는다).
//   · RpgSkill_Server_v1.js · RpgLevel_Server_v1.js 는 건드리지 않는다.
//   · 새 단축키 · 새 아이템 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!R || !J || !S) {
    console.error('[RPG전투HUD] RpgJob_Shared_v1.js / RpgLevel_Shared_v1.js / RpgSkill_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG전투HUD] '
  var DIM = S.DIM || 'kubejs:rrpg'
  var CH_CD = 'rpg:hud_cd'
  var K_JOB = 'raks_job'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var K_CD_PREFIX = 'raks_skill_cd_'
  var MAX_LEVEL = Number(R.MAX_LEVEL) || 100

  var LAST_SIG = {}   // uuid → 마지막으로 보낸 상태 서명
  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }

  // ── 공통 도우미 (기존 RRPG 서버 스크립트와 같은 방식) ───────────────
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

  // ── 플레이어 상태 읽기 ───────────────────────────────────────────
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'
    return J.jobById(s) ? s : ''
  }
  function levelOf(p) {
    var lv = 0
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e) {}
    if (!(lv >= 0)) lv = 0
    if (lv > MAX_LEVEL) lv = MAX_LEVEL
    return lv
  }
  function manaOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function cooldownEndOf(p, skill) {
    var end = 0
    try { end = Number(p.persistentData.getLong(K_CD_PREFIX + skill.id)) } catch (e1) {
      try { end = Number(p.persistentData.getDouble(K_CD_PREFIX + skill.id)) } catch (e2) {}
    }
    return isFinite(end) && end > 0 ? end : 0
  }
  function inRrpg(p) {
    return !!p && entityDimId(p) === DIM
  }

  // 도적 자세(단도/쌍도) — RpgRogueStyle_Shared_v1.js 단일 출처
  function rogueStyleOf(p) {
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.styleOfPlayer === 'function') {
      try { return RS.styleOfPlayer(p) } catch (e0) {}
    }
    return 'single'
  }
  // 전사 자세(검방/대검) — RpgWarriorStyle_Shared_v1.js 단일 출처
  function warriorStyleOf(p) {
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.styleOfPlayer === 'function') {
      try { return WS.styleOfPlayer(p) } catch (eW0) {}
    }
    return 'shield'
  }
  // 궁수 자세(단궁/장궁) — RpgArcherStyle_Shared_v1.js 단일 출처
  function archerStyleOf(p) {
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.styleOfPlayer === 'function') {
      try { return AS.styleOfPlayer(p) } catch (eA0) {}
    }
    return 'longbow'
  }
  // 2026-12-24 SP 12트리 — HUD 쿨타임 목록은 'SP 를 투자해 보유한(스킬 레벨 1 이상) 스킬'이다.
  //   클라 HUD 하단 5칸은 SkillTabCore.getSlots() 의 장착 슬롯을 그리고, 쿨타임만 id 로 이 목록에서 읽는다.
  var MAX_HUD_SKILLS = 64
  function investedLvOf(p, skillId) {
    try {
      if (S && S.srv && typeof S.srv.investedLevelOf === 'function') return Math.max(0, Math.floor(Number(S.srv.investedLevelOf(p, skillId)) || 0))
    } catch (e0) {}
    try { return Math.max(0, Math.floor(Number(p.persistentData.getInt('raks_skill_lv_' + skillId)) || 0)) } catch (e1) {}
    return 0
  }
  // 2026-12-31 스킬 레벨 성장 — HUD 쿨타임 총량은 그 스킬의 투자 레벨 값(atLevel)으로 계산한다
  //   (구르기·스텝은 레벨이 오를수록 쿨타임이 짧아진다: 구르기 12→8초 · 스텝 6→4초).
  //   2027-01-01: 이 서버 틱은 매 틱 × 전 플레이어로 돈다 — 스킬 표(정적)와 atLevel 사본(스킬·레벨만으로
  //   결정되는 순수 계산)을 캐시한다. 결과값은 예전과 100% 같다.
  var RAW_LIST_CACHE = {}   // jobId → 직업 트리 스킬 + 전 직업 공통 스킬 (원본 표 순서 그대로)
  var EFF_CACHE = {}        // '스킬id@투자레벨' → S.atLevel(sk, lv) 사본
  function rawSkillListOf(jobId) {
    var cached = RAW_LIST_CACHE[jobId]
    if (cached) return cached
    var all = (typeof S.allForJob === 'function') ? S.allForJob(jobId) : S.forJob(jobId)
    var out = []
    var i
    for (i = 0; i < all.length; i++) out.push(all[i])
    // 2026-12-30 Lv.1 전 직업 공통 회피(구르기·스텝) — 직업 트리 밖 공통 스킬도 보유하면 HUD 쿨타임 목록에 넣는다
    var common = (typeof S.commonSkills === 'function') ? S.commonSkills() : []
    for (i = 0; i < common.length; i++) out.push(common[i])
    RAW_LIST_CACHE[jobId] = out
    return out
  }
  function skillAtInvestedLvOf(p, sk) {
    var lv = investedLvOf(p, sk.id)
    if (lv < 1) return null
    var key = String(sk.id) + '@' + lv
    var hit = EFF_CACHE[key]
    if (hit) return hit
    var eff = sk
    if (typeof S.atLevel === 'function') {
      try { eff = S.atLevel(sk, lv) || sk } catch (e0) { eff = sk }
    }
    EFF_CACHE[key] = eff
    return eff
  }
  function skillListOf(p, jobId) {
    if (!jobId) return []
    var all = rawSkillListOf(jobId)
    var out = []
    var i, eff
    for (i = 0; i < all.length; i++) {
      eff = skillAtInvestedLvOf(p, all[i])
      if (eff) out.push(eff)
    }
    return out
  }
  // 법사 자세(지팡이/마도서) — RpgMageStyle_Shared_v1.js 단일 출처
  function mageStyleOf(p) {
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.styleOfPlayer === 'function') {
      try { return MS.styleOfPlayer(p) } catch (eM0) {}
    }
    return 'staff'
  }

  // ── 패킷 만들기 / 보내기 ─────────────────────────────────────────
  //   2027-01-01: 직업·레벨·차원·마나최대·보유 스킬 목록은 pushPlayer 가 한 번만 읽어 넘긴다.
  //   (예전에는 packetOf 와 sigOf 가 skillListOf·쿨타임 조회를 각각 두 번 했다)
  function packetOf(p, now, jobId, lv, inR, manaMax, list) {
    var mana = 0
    if (inR && jobId && J.usesMana(jobId)) {
      mana = Math.floor(manaOf(p))
      if (mana > manaMax + 20) mana = manaMax + 20
      if (mana < 0) mana = 0
    }
    var out = {
      job: jobId,
      level: lv,
      mana: mana,
      manaMax: manaMax,
      inRrpg: inR ? 1 : 0,
      rogueStyle: (jobId === 'rogue') ? rogueStyleOf(p) : '',
      warriorStyle: (jobId === 'warrior') ? warriorStyleOf(p) : '',
      archerStyle: (jobId === 'archer') ? archerStyleOf(p) : '',
      mageStyle: (jobId === 'mage') ? mageStyleOf(p) : ''
    }
    // 스킬 슬롯 5칸 (Lv.1·5·10·20·30) — s0..s4 · sNrem(남은 ms) · sNcd(총 쿨타임 ms)
    // 스킬 목록 — 보유(투자 Lv.1 이상) 스킬 최대 64개 · sN/sNrem/sNcd/sNlv
    var slotsN = list.length > MAX_HUD_SKILLS ? MAX_HUD_SKILLS : list.length
    if (slotsN < 5) slotsN = 5
    var i, sk, end, rem, total, maxI
    for (i = 0; i < slotsN; i++) {
      out['s' + i] = ''
      out['s' + i + 'rem'] = 0
      out['s' + i + 'cd'] = 0
      out['s' + i + 'lv'] = 0
    }
    maxI = list.length < slotsN ? list.length : slotsN
    for (i = 0; i < maxI; i++) {
      sk = list[i]
      end = cooldownEndOf(p, sk)
      rem = (inR && end > now) ? (end - now) : 0
      total = Math.max(1, Number(sk.cooldownMs) || (Number(sk.cooldownSec) || 1) * 1000)
      out['s' + i] = String(sk.id)
      out['s' + i + 'rem'] = Math.round(rem)
      out['s' + i + 'cd'] = Math.round(total)
      out['s' + i + 'lv'] = investedLvOf(p, sk.id)
    }
    return out
  }
  function sigOf(p, inR, jobId, lv, manaMax, list) {
    // 서명에는 "변할 때만 바뀌는 값"만 넣는다 — 쿨타임 끝 시각(원본 long) · 보유 스킬 목록 · 직업 · 레벨 · 차원.
    // 남은 ms(rem) 를 넣으면 매 틱 달라져서 패킷을 매 틱 보내게 된다.
    var sig = (inR ? 'R' : 'L') + '|' + jobId + '|' + lv + '|' + manaMax
    if (jobId) {
      var i, n = list.length > MAX_HUD_SKILLS ? MAX_HUD_SKILLS : list.length
      sig += '|' + n
      for (i = 0; i < n; i++) sig += '|' + list[i].id + ':' + cooldownEndOf(p, list[i]) + ':' + investedLvOf(p, list[i].id)
    }
    return sig
  }
  function pushPlayer(p, force) {
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p)
    if (!uid) return
    var now = Date.now()
    var jobId = jobIdOf(p)
    var lv = levelOf(p)
    var inR = inRrpg(p)
    var manaMax = 0
    if (inR && jobId && J.usesMana(jobId)) {
      manaMax = Math.floor(J.manaMax(lv))
      try {
        var RLh = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
        if (RLh && typeof RLh.statEffectsOfPlayer === 'function') manaMax += Math.round(Number(RLh.statEffectsOfPlayer(p).manaMax) || 0)
      } catch (eMaxH) {}
    }
    var list = skillListOf(p, jobId)
    var sig = sigOf(p, inR, jobId, lv, manaMax, list)
    if (!force && LAST_SIG[uid] === sig) return
    var pkt = packetOf(p, now, jobId, lv, inR, manaMax, list)
    try {
      p.sendData(CH_CD, pkt)
      LAST_SIG[uid] = sig
    } catch (e) { warnOnce('send', e) }
  }
  function invalidate(p) {
    var uid = uuidStr(p)
    if (uid) delete LAST_SIG[uid]
  }

  // ── 이벤트 ──────────────────────────────────────────────────────
  try {
    ServerEvents.tick(function (event) {
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        var players = playersOf(server)
        for (var i = 0; i < players.length; i++) pushPlayer(players[i], false)
      })
    })
  } catch (eReg1) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg1) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        var p = event.player
        invalidate(p)
        pushPlayer(p, true)
      })
    })
  } catch (eReg2) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () {
        var p = event.player || event.entity
        invalidate(p)
        pushPlayer(p, true)
      })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg3) }

  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout', function () { invalidate(event.player) })
    })
  } catch (eReg4) {}

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', function (event) {
      safe('dim', function () {
        var ent = null
        try { ent = event.getEntity() } catch (e0) {}
        if (!ent) { try { ent = event.entity } catch (e1) {} }
        invalidate(ent)
        pushPlayer(ent, true)
      })
    })
  } catch (eReg5) {}

  console.info(TAG + '서버 v1 준비 완료 (스킬 2종 쿨타임 · 직업·레벨·마나 → rpg:hud_cd · 변경 시에만 전송)')
})()
