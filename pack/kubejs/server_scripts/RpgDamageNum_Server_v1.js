// kubejs/server_scripts/RpgDamageNum_Server_v1.js
// 💥 RRPG 플로팅 데미지 숫자 — 피해량 수집 · 분류 · 전송 (v5 스킬=일반과 같은 흰색 표시 · 2026-12-31)
//   필요: startup_scripts/RpgSkill_Shared_v1.js (스킬 목록 · 차원 ID)
//   받는 곳: client_scripts/RpgDamageNum_Client_v1.js (NetworkEvents.dataReceived 'raks:dmg_num')
//   이전: RpgDamagePop_Server_v1.js(2026-12-22 · 글씨 팝업, 'rpg:dmg_pop')를 픽셀 숫자로 대체
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 플레이어가 적(LivingEntity, 플레이어 제외)에게 입힌
//     실제 최종 피해량을 KubeJS EntityEvents.afterHurt(= NeoForge LivingDamageEvent$Post ·
//     방어력·저항·결계 감소가 끝난 getNewDamage) 로 읽는다.
//   · 2026-12-31 형락님 [4색 규칙] "흰색 일반 · 노랑 백어택 · 보라 치명 · 초록 회복" (+ 파랑 마나회복):
//       k:'n' 일반 공격(흰색) · k:'b' 백어택(노랑/골드 + '!' · 등 뒤 타격) · k:'c' 치명타(보라 + '!')
//       k:'s' 스킬/마법 비치명타·비백어택(클라가 일반과 똑같이 흰색으로 그림 — 2026-12-31 "하늘색 스킬은 그냥 물리랑똑같이 흰색") · k:'g' 체력 회복(초록 '+', LivingHealEvent)
//       k:'p' 본인 피격(빨강 '-', 피해를 받은 본인에게만) · k:'m' 마나 회복(파랑 '+', 본인에게만)
//       패킷 cr:1 = 치명타(스킬 치명타면 s:스킬id 도 함께 — 클라가 1.30배 + 밝은 보라 버스트),
//            ba:1 = 백어택(등 뒤 타격). 우선순위: 치명타(보라) > 백어택(노랑) > 일반/스킬(흰색)
//            (백어택+치명타 동시에는 k:'c' + ba:1 — 보라 치명타 + 버스트로 표시)
//       체력 회복(g)은 2 이상만 · 120ms 합산. 마나 회복(m)은 raks_job_mana 증가를 매 틱 감시해
//       2 이상 · 120ms 합산 (자연 재생 +2/초 도 파랑 '+2' 로 표시 · 직업 변경·첫 관측은 표시 안 함).
//   · 백어택 판정: target 의 수평 시선(yRot) 과 attacker→target 수평 벡터의 내적 > BACK_DOT(0.25 ≈ 등 뒤 ±75°).
//     attacker 좌표가 없거나 수평 거리 0.1블록 미만(수직·동일 좌표)이면 백어택 아님.
//   · 같은 타격이 '일반 / 치명타 / 스킬' 중 무엇인지 가린다.
//       · 스킬: RpgSkill_Server_v1.js 가 스킬을 발동하면 persistentData 의
//               raks_skill_cd_<스킬id> 가 새 시각으로 바뀐다. 피해는 그보다 먼저 같은 틱에
//               들어오므로, 다음 틱에 쿨타임이 새로 시작된 것을 보고 그 플레이어가 그 틱에
//               넣은 피해를 스킬 피해로 분류한다 (스킬 서버 파일을 고치지 않는다).
//       · 치명타: ① 바닐라 낙하 공격 치명타(공중 · 낙하 · 공격 충전 > 0.9)
//                 ② 도적 패시브 치명타 — RpgJob_Server 가 beforeHurt 에서 피해를 ×1.5 로 바꾼다.
//                    LivingDamageEvent$Pre 를 HIGHEST/LOWEST 두 번 들어 전후 비율 ≈ 1.5 를 확인한다.
//                 ③ RpgAccessory_Server 가 굴린 치명타 — S.srv.critMarks 표시(모든 직업·배율).
//   · 숫자 위치 (2026-12-25 형락님 제보 "데미지 뜨는 게 이름표에 가려서 잘 안 보임"):
//     몹 머리 위(키의 0.9배)였던 것을 **몸통~가슴 높이(키의 0.45~0.65배 랜덤)** 로 내리고,
//     수평으로는 타격 지점 중심에서 반지름 0.45~0.95블록 랜덤(방향도 랜덤)으로 흩뿌려
//     이름표·체력바(머리 위)와 겹치지 않고 메이플처럼 팡팡 흩어져 뜨게 한다.
//     피해량·종류·스킬id·대상 엔티티id 를 공격자와 32블록 안 RRPG 플레이어에게만 raks:dmg_num 으로 보낸다.
//   · 생활 월드 · 다른 차원 · 플레이어 대상 피해는 보내지 않는다.
//   · 일반/치명타(스킬 피해 제외)는 RpgSkillFx_Server_v1.js 의 global.RpgSkill.fxSrv.combat 으로
//     넘겨 타격 스파크 · 치명타 십자 섬광 · 화면 가장자리 비네트를 띄운다 (없으면 조용히 건너뜀).
//   · 새 단축키 · 새 아이템 없음. RpgSkill_Server_v1.js · RpgLevel_Server_v1.js 는 건드리지 않는다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!S) {
    console.error('[RPG뎀지숫자] RpgSkill_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG뎀지숫자] '
  var DIM = S.DIM || 'kubejs:rrpg'
  var CH_DMG = 'raks:dmg_num'
  var SIDE_MIN = 0.45         // 수평 랜덤 분산 최소 반지름(블록) — 타격 지점 중심에서
  var SIDE_MAX = 0.95         // 수평 랜덤 분산 최대 반지름(블록) — 좌우로 팡팡 흩어짐
  var BODY_Y_MIN = 0.45       // 몹 키 대비 숫자 높이 최소 배율 — 몸통
  var BODY_Y_MAX = 0.65       // 몹 키 대비 숫자 높이 최대 배율 — 가슴 (머리 위 이름표보다 아래)
  var HP_Y_K = 0.72           // 플레이어 키 대비 회복(+)·본인 피격(-) 숫자 높이 — 가슴~어깨
  var HP_SIDE_MIN = 0.25      // 플레이어 숫자 수평 분산 최소 반지름(블록)
  var HP_SIDE_MAX = 0.75      // 플레이어 숫자 수평 분산 최대 반지름(블록)
  var MIN_HEAL = 2            // 이보다 작은 회복(자연 재생 1 등)은 숫자를 띄우지 않는다
  var HEAL_COALESCE_MS = 120  // 이 안에 다시 회복되면 한 숫자로 합산
  var HEAL_FLUSH_MS = 70      // 회복이 멈추면 이만큼 기다렸다가 보낸다
  var HEAL_MAX_WAIT_MS = 320  // 계속 회복돼도 이만큼 지나면 한 번 보낸다
  var HEAL_CLS = 'net.neoforged.neoforge.event.entity.living.LivingHealEvent'
  var BACK_DOT = 0.25         // 등 뒤 판정 내적 임계값 — target 시선 · (target - attacker) 수평 내적 (cos 75.5° ≈ 등 뒤 ±75°)
  var BACK_MIN_DIST = 0.1     // 이보다 가까우면(수직·동일 좌표) 백어택 판정 불가 — 제외 (블록)
  var K_MANA = 'raks_job_mana'            // 플레이어 마나 (RpgJob/RpgSkill/RpgPotion 공용 persistentData double)
  var K_JOB_CHANGE = 'raks_job_change_at' // 직업 변경 시각(ms) — 변경 직후 최대치 채움은 마나 숫자로 띄우지 않는다
  var MIN_MANA = 2            // 이보다 작은 마나 회복은 숫자를 띄우지 않는다 (자연 재생 1틱 최소 2)
  var MANA_COALESCE_MS = 120  // 이 안에 다시 회복되면 한 숫자로 합산
  var MANA_FLUSH_MS = 70      // 마나 회복이 멈추면 이만큼 기다렸다가 보낸다
  var MANA_MAX_WAIT_MS = 320  // 계속 회복돼도 이만큼 지나면 한 번 보낸다
  var MANA_Y_OFFSET = 0.08    // 체력 회복(+0.72h−0.12)과 살짝 위로 엇갈리게
  var K_JOB = 'raks_job'
  var K_CD_PREFIX = 'raks_skill_cd_'
  var SEND_RADIUS = 32
  var MAX_LEVEL = (R && R.MAX_LEVEL) ? R.MAX_LEVEL : 100

  var PENDING = []        // 이번 틱에 들어온 피해 — 다음 틱에 분류해 보낸다
  var PREV_CD = {}        // uuid|스킬id → 직전에 본 쿨타임 끝 시각(long)
  var CAST_RECENT = {}    // uuid → { id, at } 방금 발동한 스킬
  var PRE_HI = {}         // 대상id|공격자uuid → { v, at } HIGHEST 에서 잡은 beforeHurt 전 피해
  var PRE_HI_N = 0        // PRE_HI 키 개수 — 매 타격 Object.keys() 배열 할당을 피하려고 따로 센다
  var ROGUE_CRIT = {}     // 대상id|공격자uuid → { at } 도적 ×1.5 치명타 표시
  var HEAL_ACC = {}       // uuid → { amount, at, first, x, y, z, e, player } 회복 합산 대기
  var MANA_LAST = {}      // uuid → 직전 틱에 본 raks_job_mana 값
  var MANA_JOB = {}       // uuid → 직전에 본 직업 id (직업 변경이면 기준점만 새로 잡는다)
  var MANA_ACC = {}       // uuid → { amount, at, first, x, y, z, e, player } 마나 회복 합산 대기
  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }

  // ── 공통 도우미 ─────────────────────────────────────────────────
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
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function posOf(e) {
    var x = NaN, y = NaN, z = NaN
    if (!e) return null
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
      try { x = Number(e.getX()); y = Number(e.getY()); z = Number(e.getZ()) } catch (e1) {}
    }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'
    return s === 'warrior' || s === 'rogue' || s === 'archer' || s === 'mage' ? s : ''
  }
  function manaOf(p) {
    if (!p || !p.persistentData) return null
    try {
      if (typeof p.persistentData.contains === 'function' && !p.persistentData.contains(K_MANA)) return null
    } catch (e0) {}
    var v = NaN
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e1) { v = NaN }
    if (!isFinite(v)) return null
    return v
  }
  function jobChangeAtOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getLong(K_JOB_CHANGE)) } catch (e1) {
      try { v = Number(p.persistentData.getDouble(K_JOB_CHANGE)) } catch (e2) { v = 0 }
    }
    return (isFinite(v) && v > 0) ? v : 0
  }
  // target 시선의 수평 yaw(도) — KubeJS 리맵 차이를 피해 순서대로 시도
  function yawOf(e) {
    var v = NaN
    if (!e) return NaN
    try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e0) { v = NaN }
    if (!isFinite(v)) { try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e1) { v = NaN } }
    if (!isFinite(v)) { try { if (e.yRot !== undefined && typeof e.yRot !== 'function') v = Number(e.yRot) } catch (e2) { v = NaN } }
    if (!isFinite(v)) { try { if (e.yaw !== undefined && typeof e.yaw !== 'function') v = Number(e.yaw) } catch (e3) { v = NaN } }
    return isFinite(v) ? v : NaN
  }
  // 백어택 — attacker 가 target 의 등 뒤(±75°)에 있는가?
  //   target 시선 수평 벡터 L = (-sin(yaw), cos(yaw)) (마인크래프트: yaw 0 = +Z)
  //   attacker → target 수평 벡터 D = normalize(targetPos - attackerPos)
  //   dot(L, D) > BACK_DOT 이면 target 이 attacker 반대쪽을 보고 있다 = attacker 가 등 뒤.
  function isBackAttack(attacker, target, tpos) {
    if (!attacker || !target || !tpos) return false
    var apos = posOf(attacker)
    if (!apos) return false
    var yaw = yawOf(target)
    if (!isFinite(yaw)) return false
    var dx = tpos.x - apos.x
    var dz = tpos.z - apos.z
    var len = Math.sqrt(dx * dx + dz * dz)
    if (!(len > BACK_MIN_DIST)) return false   // 수직(위/아래) · 동일 좌표는 판정 불가 → 백어택 아님
    var yr = yaw * Math.PI / 180
    var lx = -Math.sin(yr)
    var lz = Math.cos(yr)
    var dot = (lx * dx + lz * dz) / len
    return dot > BACK_DOT
  }
  function cooldownEndOf(p, skillId) {
    var end = 0
    try { end = Number(p.persistentData.getLong(K_CD_PREFIX + skillId)) } catch (e1) {
      try { end = Number(p.persistentData.getDouble(K_CD_PREFIX + skillId)) } catch (e2) {}
    }
    return isFinite(end) && end > 0 ? end : 0
  }
  // 2027-01-01: 매 틱 × 전 플레이어 도는 쿨타임 스캔용 — 직업별 { 스킬 id, persistentData 키 } 목록은
  //   스킬 표가 정적이라 한 번만 만들고 재사용한다(매 틱·매 스킬 문자열 결합 제거 · 조회 결과는 동일).
  var JOB_CD_CACHE = {}
  function jobCdListOf(job) {
    var cached = JOB_CD_CACHE[job]
    if (cached) return cached
    var all = (typeof S.allForJob === 'function') ? S.allForJob(job) : S.forJob(job)
    var out = []
    var i
    for (i = 0; i < all.length; i++) out.push({ id: all[i].id, key: K_CD_PREFIX + all[i].id })
    JOB_CD_CACHE[job] = out
    return out
  }
  function cooldownEndOfKey(p, cdKey) {
    var end = 0
    try { end = Number(p.persistentData.getLong(cdKey)) } catch (e1) {
      try { end = Number(p.persistentData.getDouble(cdKey)) } catch (e2) {}
    }
    return isFinite(end) && end > 0 ? end : 0
  }

  // ── 데미지 이벤트에서 대상 · 공격자 읽기 ───────────────────────────
  function sourceAttacker(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) { a = null }
    if (!a) { try { a = source.player } catch (e1) { a = null } }
    if (!a) { try { a = source.causingEntity } catch (e2) { a = null } }
    return a || null
  }
  function sourceDirect(source) {
    if (!source) return null
    try { return source.getDirectEntity() || null } catch (e0) { return null }
  }
  function preInfo(event) {
    var target = null, source = null, attacker = null, direct = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e0b) {} }
    try { source = event.getSource() } catch (e1) {}
    if (!source) { try { source = event.source } catch (e1b) {} }
    if (!target || !source) return null
    attacker = sourceAttacker(source)
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return null
    direct = sourceDirect(source)
    return {
      target: target, source: source, attacker: attacker, direct: direct,
      key: entityIdNum(target) + '|' + uuidStr(attacker)
    }
  }
  function preDamageOf(event) {
    var v = NaN
    try { if (typeof event.getNewDamage === 'function') v = Number(event.getNewDamage()) } catch (e0) {}
    if (!isFinite(v)) { try { if (typeof event.getDamage === 'function') v = Number(event.getDamage()) } catch (e1) {} }
    if (!isFinite(v)) { try { v = Number(event.damage) } catch (e2) {} }
    return isFinite(v) ? v : 0
  }

  // ── 바닐라 낙하 공격 치명타 조건 ─────────────────────────────────
  function isVanillaCrit(p) {
    if (!p) return false
    var fall = NaN
    try { fall = Number(p.fallDistance) } catch (e0) { fall = NaN }
    if (!isFinite(fall)) {
      try { if (typeof p.getFallDistance === 'function') fall = Number(p.getFallDistance()) } catch (e1) {}
    }
    if (!(fall > 0)) return false
    var onG = false
    try { if (typeof p.onGround === 'function') onG = !!p.onGround() } catch (e2) { onG = false }
    if (onG) return false
    try { if (typeof p.isInWater === 'function' && p.isInWater()) return false } catch (e3) {}
    try { if (typeof p.isSprinting === 'function' && p.isSprinting()) return false } catch (e4) {}
    try { if (typeof p.isPassenger === 'function' && p.isPassenger()) return false } catch (e5) {}
    try { if (typeof p.onClimbable === 'function' && p.onClimbable()) return false } catch (e6) {}
    try { if (typeof p.isClimbable === 'function' && p.isClimbable()) return false } catch (e7) {}
    var scale = NaN
    try { if (typeof p.getAttackStrengthScale === 'function') scale = Number(p.getAttackStrengthScale(0.5)) } catch (e8) {}
    if (isFinite(scale) && scale <= 0.9) return false
    return true
  }

  // ── LivingDamageEvent$Pre — HIGHEST: beforeHurt 전 피해 / LOWEST: 수정 후 피해 ──
  function onPreHigh(event) {
    var info = preInfo(event)
    if (!info) return
    var v = preDamageOf(event)
    if (!(v > 0)) return
    var now = Date.now()
    if (PRE_HI[info.key] === undefined) PRE_HI_N++
    PRE_HI[info.key] = { v: v, at: now }
    // 오래된 항목 정리 (2027-01-01: 키 개수는 카운터로 — 예전에는 타격마다 Object.keys(PRE_HI) 배열을 새로 만들었다)
    if (PRE_HI_N > 200) {
      var k
      for (k in PRE_HI) {
        if (now - PRE_HI[k].at > 500) {
          delete PRE_HI[k]
          PRE_HI_N--
        }
      }
      if (PRE_HI_N < 0) PRE_HI_N = 0
    }
  }
  function onPreLow(event) {
    var info = preInfo(event)
    if (!info) return
    var hi = PRE_HI[info.key]
    if (!hi) return
    var now = Date.now()
    delete PRE_HI[info.key]
    if (PRE_HI_N > 0) PRE_HI_N--
    if (now - hi.at > 250) return
    var after = preDamageOf(event)
    if (!(hi.v > 0) || !(after > 0)) return
    var ratio = after / hi.v
    // RpgJob_Server 의 도적 치명타 = beforeHurt 에서 피해 ×1.5
    if (ratio < 1.42 || ratio > 1.58) return
    if (info.direct && info.direct !== info.attacker) return   // 투사체 제외(근접만)
    if (entityDimId(info.attacker) !== DIM) return
    if (jobIdOf(info.attacker) !== 'rogue') return
    ROGUE_CRIT[info.key] = { at: now }
  }

  // ── afterHurt (LivingDamageEvent$Post) — 실제 최종 피해 ─────────────
  function onAfterHurt(event) {
    var target = null, source = null, attacker = null, direct = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e0b) {} }
    if (!target) return
    // 2026-12-31: 플레이어가 피해를 받으면 본인에게만 빨간 '-' (k:'p') 숫자를 보낸다
    var targetIsPlayer = isPlayerLike(target)
    if (!targetIsPlayer) { try { if (typeof target.isPlayer === 'function' && target.isPlayer()) targetIsPlayer = true } catch (e1) {} }
    if (targetIsPlayer) { onPlayerHurt(event, target); return }
    try { source = event.getSource() } catch (e2) {}
    if (!source) { try { source = event.source } catch (e2b) {} }
    if (!source) return
    var dmg = NaN
    try { dmg = Number(event.getDamage()) } catch (e3) {}
    if (!isFinite(dmg) || !(dmg > 0.01)) return
    if (entityDimId(target) !== DIM) return
    attacker = sourceAttacker(source)
    if (!attacker || attacker === target || !isPlayerLike(attacker)) return
    if (entityDimId(attacker) !== DIM) return
    var uid = uuidStr(attacker)
    if (!uid) return
    direct = sourceDirect(source)
    var melee = !direct || direct === attacker
    var tpos = posOf(target)
    if (!tpos) return
    var h = 1.8
    try { var bh = Number(target.getBbHeight()); if (isFinite(bh) && bh > 0) h = bh } catch (e5) {}
    var key = entityIdNum(target) + '|' + uid
    var now = Date.now()
    var rc = ROGUE_CRIT[key]
    if (rc) delete ROGUE_CRIT[key]
    var rogueCrit = !!rc && (now - rc.at < 150)
    // 2026-12-24: RpgAccessory 가 치명타를 굴렸을 때 남긴 표시(모든 직업·배율) — 있으면 치명타로 분류한다
    var markedCrit = false
    try {
      if (S.srv && S.srv.critMarks) {
        var cm = S.srv.critMarks[key]
        if (cm) {
          delete S.srv.critMarks[key]
          markedCrit = (now - Number(cm.at)) < 400
        }
      }
    } catch (eCM) {}
    var vanillaCrit = false   // 2026-12-25 모험 차원 점프 크리 제거 — 치명타 표시는 확률 치명타(critMarks)만
    // 2026-12-31 형락님 [4색 규칙] — 등 뒤 타격(백어택) 판정: target 시선 vs attacker→target 수평 내적
    var backAtk = isBackAttack(attacker, target, tpos)
    // 2026-12-25: 이름표(머리 위)와 겹치지 않게 몸통~가슴 높이 + 좌우 랜덤 수평 분산 (0.45~0.95블록 · 방향 랜덤)
    var ang = Math.random() * Math.PI * 2
    var rad = SIDE_MIN + Math.random() * (SIDE_MAX - SIDE_MIN)
    var ox = Math.cos(ang) * rad
    var oz = Math.sin(ang) * rad
    var bodyK = BODY_Y_MIN + Math.random() * (BODY_Y_MAX - BODY_Y_MIN)
    PENDING.push({
      at: now,
      uuid: uid,
      player: attacker,
      targetId: entityIdNum(target),
      x: tpos.x + ox,
      y: tpos.y + h * bodyK,
      z: tpos.z + oz,
      dmg: dmg,
      melee: melee,
      cy: tpos.y + h * 0.55,
      crit: (markedCrit || rogueCrit || vanillaCrit),
      back: backAtk,
      fixedKind: ''
    })
    if (PENDING.length > 240) PENDING.shift()
  }

  // ── 본인 피격(p) — 플레이어가 RRPG 차원에서 피해를 받으면 그 플레이어에게만 빨간 '-' 숫자 ──
  function onPlayerHurt(event, target) {
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var dmg = NaN
    try { dmg = Number(event.getDamage()) } catch (e0) {}
    if (!isFinite(dmg) || !(dmg > 0.01)) return
    var uid = uuidStr(target)
    if (!uid) return
    try { if (typeof target.sendData !== 'function') return } catch (e1) { return }
    var tpos = posOf(target)
    if (!tpos) return
    var h = 1.8
    try { var bh = Number(target.getBbHeight()); if (isFinite(bh) && bh > 1.0 && bh < 4) h = bh } catch (e2) {}
    var ang = Math.random() * Math.PI * 2
    var rad = HP_SIDE_MIN + Math.random() * (HP_SIDE_MAX - HP_SIDE_MIN)
    var now = Date.now()
    PENDING.push({
      at: now,
      uuid: uid,
      player: target,
      targetId: entityIdNum(target),
      x: tpos.x + Math.cos(ang) * rad,
      y: tpos.y + h * HP_Y_K,
      z: tpos.z + Math.sin(ang) * rad,
      dmg: dmg,
      melee: false,
      cy: tpos.y + h * 0.55,
      crit: false,
      back: false,
      fixedKind: 'p'
    })
    if (PENDING.length > 240) PENDING.shift()
  }

  // ── 회복(g) — RRPG 차원 플레이어가 2 이상 회복하면 초록 '+' 숫자 (본인에게만 · 120ms 합산) ──
  function flushHeal(acc, now) {
    if (!acc) return
    if (!(acc.amount >= MIN_HEAL)) return
    var h = 1.8
    try { var bh = Number(acc.player.getBbHeight()); if (isFinite(bh) && bh > 1.0 && bh < 4) h = bh } catch (e0) {}
    PENDING.push({
      at: now,
      uuid: acc.uid,
      player: acc.player,
      targetId: acc.e,
      x: acc.x,
      y: acc.y,
      z: acc.z,
      dmg: acc.amount,
      melee: false,
      cy: acc.y,
      crit: false,
      back: false,
      fixedKind: 'g'
    })
    if (PENDING.length > 240) PENDING.shift()
  }
  function onHeal(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e0b) {} }
    if (!target) return
    try { if (typeof event.isCanceled === 'function' && event.isCanceled()) return } catch (e1) {}
    var amt = NaN
    try { amt = Number(event.getAmount()) } catch (e2) {}
    if (!isFinite(amt) || !(amt >= MIN_HEAL)) return
    var isP = isPlayerLike(target)
    if (!isP) { try { if (typeof target.isPlayer === 'function' && target.isPlayer()) isP = true } catch (e3) {} }
    if (!isP) return
    if (entityDimId(target) !== DIM) return
    var uid = uuidStr(target)
    if (!uid) return
    try { if (typeof target.sendData !== 'function') return } catch (e4) { return }
    var tpos = posOf(target)
    if (!tpos) return
    var now = Date.now()
    var acc = HEAL_ACC[uid]
    if (acc && (now - acc.at) <= HEAL_COALESCE_MS) {
      acc.amount += amt
      acc.at = now
      return
    }
    if (acc) { flushHeal(acc, now); delete HEAL_ACC[uid] }
    var h = 1.8
    try { var bh = Number(target.getBbHeight()); if (isFinite(bh) && bh > 1.0 && bh < 4) h = bh } catch (e5) {}
    var ang = Math.random() * Math.PI * 2
    var rad = HP_SIDE_MIN + Math.random() * (HP_SIDE_MAX - HP_SIDE_MIN)
    HEAL_ACC[uid] = {
      uid: uid, player: target, e: entityIdNum(target), amount: amt, at: now, first: now,
      x: tpos.x + Math.cos(ang) * rad, y: tpos.y + h * HP_Y_K - 0.12, z: tpos.z + Math.sin(ang) * rad
    }
  }

  // ── 마나 회복(m) — raks_job_mana 증가를 매 틱 감시해 파랑 '+' 숫자 (본인에게만 · 120ms 합산) ──
  function flushMana(acc, now) {
    if (!acc) return
    if (!(acc.amount + 1e-6 >= MIN_MANA)) return
    PENDING.push({
      at: now,
      uuid: acc.uid,
      player: acc.player,
      targetId: acc.e,
      x: acc.x,
      y: acc.y,
      z: acc.z,
      dmg: acc.amount,
      melee: false,
      cy: acc.y,
      crit: false,
      back: false,
      fixedKind: 'm'
    })
    if (PENDING.length > 240) PENDING.shift()
  }
  function noteMana(p, uid, jobId, now) {
    var cur = manaOf(p)
    if (cur === null) return
    var rec = MANA_LAST[uid]
    var prevJob = MANA_JOB[uid]
    // 2027-01-01: 매 틱 새 객체를 만들지 않고 기존 기록을 갱신한다 (직전 값은 아래 비교에 그대로 쓴다)
    var prevV = rec ? rec.v : 0
    var prevTick = rec ? rec.tick : 0
    if (rec) {
      rec.v = cur
      rec.tick = tickCount
    } else {
      MANA_LAST[uid] = { v: cur, tick: tickCount }
    }
    MANA_JOB[uid] = jobId
    if (!rec) return                                 // 첫 관측 — 기준점만 잡는다
    if (prevJob !== jobId) return                    // 직업 변경 — 기준점만 새로 잡는다
    if ((tickCount - prevTick) > 60) return          // 차원 이탈·접속 공백 뒤 복귀 — 기준점만 새로 잡는다
    var delta = cur - prevV
    if (!(delta > 0.001)) return                    // 소모·변화 없음
    // 직업 변경 직후 최대치 채움(RpgJob)은 회복 숫자로 띄우지 않는다
    var jc = jobChangeAtOf(p)
    if (jc > 0 && (now - jc) < 3000 && delta > 20) return
    var acc = MANA_ACC[uid]
    if (acc && (now - acc.at) <= MANA_COALESCE_MS) {
      acc.amount += delta
      acc.at = now
      return
    }
    if (acc) { flushMana(acc, now); delete MANA_ACC[uid] }
    var tpos = posOf(p)
    if (!tpos) return
    var h = 1.8
    try { var bh = Number(p.getBbHeight()); if (isFinite(bh) && bh > 1.0 && bh < 4) h = bh } catch (e5) {}
    var ang = Math.random() * Math.PI * 2
    var rad = HP_SIDE_MIN + Math.random() * (HP_SIDE_MAX - HP_SIDE_MIN)
    MANA_ACC[uid] = {
      uid: uid, player: p, e: entityIdNum(p), amount: delta, at: now, first: now,
      x: tpos.x + Math.cos(ang) * rad, y: tpos.y + h * HP_Y_K + MANA_Y_OFFSET, z: tpos.z + Math.sin(ang) * rad
    }
  }

  // ── 서버 틱 — 쿨타임 변화 감지(스킬 분류) · 마나 회복 감지 · 대기 피해 전송 ──────────
  var tickCount = 0
  function runTick(server) {
    var now = Date.now()
    var players = playersOf(server)
    var i, j, p, uid, job, list, sk, key, end, prev, k, q, qpos
    // 1) 쿨타임이 새로 시작된 플레이어 → CAST_RECENT
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p || !isPlayerLike(p)) continue
      uid = uuidStr(p)
      if (!uid) continue
      job = jobIdOf(p)
      list = job ? jobCdListOf(job) : []
      for (j = 0; j < list.length; j++) {
        sk = list[j]
        key = uid + '|' + sk.id
        end = cooldownEndOfKey(p, sk.key)
        prev = PREV_CD[key]
        if (prev === undefined) { PREV_CD[key] = end; continue }
        if (end > prev + 1) CAST_RECENT[uid] = { id: sk.id, at: now }
        PREV_CD[key] = end
      }
      // 마나 회복 감시 — RRPG 차원 플레이어만
      if (entityDimId(p) === DIM) {
        try { noteMana(p, uid, job, now) } catch (eMana) { warnOnce('noteMana', eMana) }
      } else if (MANA_LAST[uid] !== undefined) {
        delete MANA_LAST[uid]
        delete MANA_JOB[uid]
        delete MANA_ACC[uid]
      }
    }
    for (k in CAST_RECENT) {
      if (now - CAST_RECENT[k].at > 500) delete CAST_RECENT[k]
    }
    if (tickCount % 1200 === 0) {
      for (k in PREV_CD) {
        var ownerUid = k.substring(0, k.indexOf('|'))
        var found = false
        for (i = 0; i < players.length; i++) {
          if (uuidStr(players[i]) === ownerUid) { found = true; break }
        }
        if (!found) delete PREV_CD[k]
      }
    }
    // 1.5) 회복 합산 — 잠시 멈추거나 최대 대기 시간이 지나면 PENDING 으로 보낸다
    for (k in HEAL_ACC) {
      var ha = HEAL_ACC[k]
      if (ha && ((now - ha.at) >= HEAL_FLUSH_MS || (now - ha.first) >= HEAL_MAX_WAIT_MS)) {
        flushHeal(ha, now)
        delete HEAL_ACC[k]
      }
    }
    // 1.6) 마나 회복 합산 — 같은 규칙
    for (k in MANA_ACC) {
      var ma = MANA_ACC[k]
      if (ma && ((now - ma.at) >= MANA_FLUSH_MS || (now - ma.first) >= MANA_MAX_WAIT_MS)) {
        flushMana(ma, now)
        delete MANA_ACC[k]
      }
    }
    // 오래된 마나 기준점 정리 (접속 종료한 플레이어 등)
    if (tickCount % 1200 === 0) {
      for (k in MANA_LAST) {
        var mr = MANA_LAST[k]
        if (!mr || (tickCount - Number(mr.tick || 0)) > 2400) { delete MANA_LAST[k]; delete MANA_JOB[k] }
      }
    }
    // 2) 이전 틱에 들어온 피해 분류 · 전송
    if (PENDING.length === 0) return
    var keep = []
    for (i = 0; i < PENDING.length; i++) {
      var e = PENDING[i]
      if (now - e.at < 40) { keep.push(e); continue }
      var cast = CAST_RECENT[e.uuid]
      var isSkill = !e.fixedKind && !!cast && (now - cast.at <= 160) && (e.at >= cast.at - 140)
      // 표시 우선순위: 치명타(보라) > 백어택(노랑) > 일반/스킬(흰색) — k:'s' 는 유지(스킬 치명타 버스트·skillId 분류용)하고 색은 클라가 흰색으로 그린다
      var kind = e.fixedKind ? e.fixedKind : (e.crit ? 'c' : (e.back ? 'b' : (isSkill ? 's' : 'n')))
      var skillId = isSkill ? cast.id : ''
      var critFlag = (e.crit && !e.fixedKind) ? 1 : 0
      var backFlag = (e.back && !e.fixedKind) ? 1 : 0
      // 일반 타격/치명타 이펙트 — RpgSkillFx_Server_v1.js 가 있을 때만 (없으면 조용히 건너뜀)
      //   회복(g)/본인 피격(p) 숫자는 전투 이펙트를 부르지 않는다
      if (!e.fixedKind && !isSkill && e.player && S.fxSrv && typeof S.fxSrv.combat === 'function') {
        try {
          S.fxSrv.combat(e.player, {
            crit: !!e.crit, melee: !!e.melee,
            x: e.x, y: e.cy, z: e.z
          })
        } catch (eFx) { warnOnce('fxCombat', eFx) }
      } else if (!e.fixedKind && isSkill && e.crit && e.player && S.fxSrv && typeof S.fxSrv.combat === 'function') {
        // 2026-12-24: 스킬 치명타도 문구 대신 치명타 스파크·링·사운드로 구분 (같은 플레이어 260ms 쿨은 RpgSkillFx 가 막는다)
        try {
          S.fxSrv.combat(e.player, { crit: true, melee: false, x: e.x, y: e.cy, z: e.z })
        } catch (eFx2) { warnOnce('fxCombatSkill', eFx2) }
      }
      var d = Math.max(1, Math.round(Number(e.dmg) || 0))
      var selfOnly = (e.fixedKind === 'g' || e.fixedKind === 'p' || e.fixedKind === 'm')
      for (j = 0; j < players.length; j++) {
        q = players[j]
        if (!q || !isPlayerLike(q)) continue
        if (entityDimId(q) !== DIM) continue
        var isAtt = (q === e.player) || (uuidStr(q) === e.uuid)
        if (selfOnly) {
          if (!isAtt) continue   // 회복·본인 피격은 본인에게만
        } else if (!isAtt) {
          qpos = posOf(q)
          if (!qpos) continue
          var dx = qpos.x - e.x, dy = qpos.y - e.y, dz = qpos.z - e.z
          if (dx * dx + dy * dy + dz * dz > SEND_RADIUS * SEND_RADIUS) continue
        }
        try {
          q.sendData(CH_DMG, {
            x: Math.round(e.x * 100) / 100,
            y: Math.round(e.y * 100) / 100,
            z: Math.round(e.z * 100) / 100,
            d: d,
            k: kind,
            s: skillId,
            e: e.targetId,
            cr: critFlag,
            ba: backFlag
          })
        } catch (eSend) { warnOnce('send', eSend) }
      }
    }
    PENDING = keep
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    EntityEvents.afterHurt(function (event) {
      safe('afterHurt', function () { onAfterHurt(event) })
    })
  } catch (eReg1) { console.error(TAG + ' EntityEvents.afterHurt 등록 실패: ' + eReg1) }

  try {
    NativeEvents.onEvent('HIGHEST', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
      safe('preHigh', function () { onPreHigh(event) })
    })
  } catch (eReg2) { console.error(TAG + ' LivingDamageEvent$Pre(HIGHEST) 등록 실패: ' + eReg2) }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
      safe('preLow', function () { onPreLow(event) })
    })
  } catch (eReg3) { console.error(TAG + ' LivingDamageEvent$Pre(LOWEST) 등록 실패: ' + eReg3) }

  // ── 회복(LivingHealEvent · LOWEST) — 다른 처리 뒤 최종 회복량을 읽는다 ──
  try {
    NativeEvents.onEvent('LOWEST', HEAL_CLS, function (event) {
      safe('heal', function () { onHeal(event) })
    })
  } catch (eReg5) { console.error(TAG + ' LivingHealEvent 등록 실패: ' + eReg5) }

  try {
    ServerEvents.tick(function (event) {
      tickCount++
      var server = null
      try { server = event.server } catch (e0) {}
      safe('tick', function () { runTick(server) })
    })
  } catch (eReg4) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg4) }

  console.info(TAG + '서버 v5 준비 완료 (afterHurt 최종 피해 · 일반/백어택/치명타/스킬/회복/피격/마나 7종 분류 · 스킬 비치명은 클라에서 일반과 같은 흰색 · 백어택 내적 ' + BACK_DOT + ' · 마나 ' + MIN_MANA + ' 이상 ' + MANA_COALESCE_MS + 'ms 합산 · 몸통 높이 0.45~0.65h + 수평 0.45~0.95블록 분산 · raks:dmg_num 32블록 RRPG 전송)')
})()
