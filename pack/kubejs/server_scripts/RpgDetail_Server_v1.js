// kubejs/server_scripts/RpgDetail_Server_v1.js
// 📊 「내 정보」 능력치 상세 스냅샷 — 서버 (v1 · 2026-12-30)
//
//   필요: kubejs/startup_scripts/RpgDetail_Shared_v1.js (global.RpgDetail · ROWS · AXES · CH)
//         RpgLevel_Server · RpgGearStats_Server · RpgJob_Server · RpgAccessory_Server (런타임 다리 .srv)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 「상세 정보」 탭의 출처별 분해표(능력치 | 장비 | 패시브/세트 | 합계)와 「능력치」 탭의 수치를
//     서버 실제 계산값으로 만들어 rpg:detail 로 보낸다.
//       - 합계는 서버의 실제 값: 공격력·방어력·피해 감소·넉백 저항·원거리 = RpgGearStats 스냅샷(ATTACK_DAMAGE·RRPG 방어력)
//         치명타 확률/피해·쿨타임 감소 = RpgLevel 상태(rpg:state 와 같은 값) · 생명력 = 실제 최대 체력(MAX_HEALTH)
//         마나·마나 회복 = RpgJob 의 실제 최대 마나·틱 회복식(onTick)과 같은 식
//       - 능력치(스탯) 몫 = RpgLevel.statEffects(job, stats, level)
//       - 패시브/세트 몫 = 직업 무기 보너스(RpgLevel.weaponCurveBonus 포함) · 직업 치명 기본 + 세트 치명(RpgJob.srv.critBaseOf)
//                           전사 패시브 체력(+4 · 부적 +2) · 방어구 세트 효과(RpgJob.srv.setBonusOf — 2세트/4세트) · 기본 치명타 피해 150%
//                           직업 기본 마나(RpgJob.manaMax) · 법사 지팡이 최대 마나 +20 · 기본 마나 회복 2/초(부적 +50%)
//                           도적 구르기 재충전(RpgJob.srv.dodgeRechargeBonus)
//       - 장비 몫 = 합계 − 능력치 몫 − 패시브/세트 몫 (기본값 + 무기·방어구·장신구·기타)
//   · 클라가 rpg:detail_req { act:'sync' } 를 보내면 즉시, 그 밖에는 1초(20틱)마다 바뀐 플레이어만 다시 보낸다.
//   · 생활 월드(비 RRPG)에서는 능력치가 붙지 않으므로 inRrpg=0 · 수치 0 으로 보낸다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var RD = (typeof global !== 'undefined' && global) ? global.RpgDetail : null
  if (!RD) {
    console.error('[능력치상세] kubejs/startup_scripts/RpgDetail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[능력치상세] '
  var CH = RD.CH
  var CH_REQ = RD.CH_REQ
  var TICK_EVERY = 20

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn, defVal) {
    try { return fn() } catch (e) { warnOnce(label, e); return defVal }
  }
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : (Number(defVal) || 0)
  }
  function r1(v) { return Math.round(num(v) * 10) / 10 }
  function r2(v) { return Math.round(num(v) * 100) / 100 }
  function r0(v) { return Math.round(num(v)) }

  function playersOf(server) {
    var out = []
    if (!server) return out
    try { var a = server.players; if (a) { for (var i = 0; i < a.length; i++) out.push(a[i]) } } catch (e1) {}
    return out
  }

  // 모든 rpg:detail 필드 이름 (서명 · 변경 감지용)
  var FIELDS = [
    'inRrpg', 'level', 'job', 'adv', 'title', 'nick',
    'atk', 'ranged', 'critC', 'critD', 'cdr', 'aspd', 'hp', 'def', 'dr', 'kb',
    'mana', 'manaMax', 'mreg', 'move', 'dodge', 'critMult'
  ]
  var ROW_IDS = ['atk', 'crit', 'critd', 'cdr', 'aspd', 'hp', 'def', 'mana', 'mreg', 'move', 'dodge']
  var PART_SUF = ['_a', '_g', '_p', '_t']
  var i, j
  for (i = 0; i < ROW_IDS.length; i++) {
    for (j = 0; j < PART_SUF.length; j++) FIELDS.push(ROW_IDS[i] + PART_SUF[j])
  }

  function zeroPayload(out) {
    for (var k = 0; k < FIELDS.length; k++) {
      var f = FIELDS[k]
      if (f === 'inRrpg' || f === 'level' || f === 'job' || f === 'adv' || f === 'title' || f === 'nick') continue
      out[f] = 0
    }
    out.critMult = 1
    return out
  }

  // ── 능력치 상세 스냅샷 만들기 ──────────────────────────────────────
  function buildDetail(p) {
    if (!p) return null
    var G = (typeof global !== 'undefined' && global) ? global : {}
    var RL = G.RpgLevel, GS = G.RpgGearStats, J = G.RpgJob, A = G.RpgAccessory
    var st = null
    safe('state', function () {
      if (RL && RL.srv && typeof RL.srv.state === 'function') st = RL.srv.state(p)
    }, null)
    if (!st) return null

    var lv = Math.max(0, Math.floor(num(st.level)))
    var jobId = String(st.job || '')
    var job = null
    safe('job', function () {
      if (J && typeof J.jobById === 'function') job = J.jobById(jobId)
    }, null)
    if (job) jobId = String(job.id)
    var inRpg = !!st.inRrpg

    var title = '없음'
    var nick = ''
    safe('title', function () { title = String(p.persistentData.getString('profile_title') || '없음') }, '없음')
    safe('nick', function () { nick = String(p.persistentData.getString('profile_nick') || '') }, '')
    if (!nick) safe('nickname', function () { nick = String(p.getName().getString()) }, '')
    if (!title) title = '없음'

    var out = {
      inRrpg: inRpg ? 1 : 0, level: lv, job: jobId, adv: String(st.adv || ''),
      title: title, nick: nick
    }
    if (!inRpg) return zeroPayload(out)

    var stats = {
      str: Math.max(0, num(st.str)), vit: Math.max(0, num(st.vit)),
      agi: Math.max(0, num(st.agi)), luk: Math.max(0, num(st.luk))
    }
    var zeroEf = { atk: 0, hp: 0, def: 0, aspd: 0, crit: 0, critDmg: 0, cdr: 0, cast: 0, manaMax: 0, manaRegen: 0 }
    var ef = zeroEf
    safe('effects', function () {
      if (RL && typeof RL.statEffects === 'function') {
        var e = RL.statEffects(jobId, stats, lv)
        if (e) ef = e
      }
    }, zeroEf)

    // 서버 스냅샷 — 공격력(ATTACK_DAMAGE 총합) · 방어력 · 피해 감소 · 넉백 저항 · 원거리
    var snap = null
    safe('gear_refresh', function () {
      if (GS && GS.srv && typeof GS.srv.refresh === 'function') GS.srv.refresh(p, false)
    }, null)
    safe('gear_snap', function () {
      if (GS && GS.srv && typeof GS.srv.snapshot === 'function') snap = GS.srv.snapshot(p)
    }, null)

    // 장신구 합계 (Curios) — 장비 몫에 들어간다
    var acc = { atk: 0, hp: 0, speed: 0, manaRegen: 0, cdr: 0, crit: 0 }
    var accIds = []
    safe('acc_totals', function () {
      if (A && A.srv && typeof A.srv.totalsOf === 'function') {
        var tt = A.srv.totalsOf(p)
        if (tt) {
          acc.atk = num(tt.atk); acc.hp = num(tt.hp); acc.speed = num(tt.speed)
          acc.manaRegen = num(tt.manaRegen); acc.cdr = num(tt.cdr); acc.crit = num(tt.crit)
        }
      }
      if (A && A.srv && typeof A.srv.equippedIdsOf === 'function') {
        var ids = A.srv.equippedIdsOf(p)
        if (ids && ids.length) for (var ai = 0; ai < ids.length; ai++) accIds.push(String(ids[ai]))
      }
    }, null)

    // 직업 부적 착용 — 전사 체력 +2 · 마나 회복 +50% (도적 치명 +3% 는 critBaseOf 에 포함)
    var charmOk = false
    if (job && job.gear && job.gear.length > 5) {
      var charmId = String(job.gear[5] || '')
      if (charmId) {
        for (var ci = 0; ci < accIds.length; ci++) {
          if (accIds[ci] === charmId) { charmOk = true; break }
        }
      }
    }

    var sb = { tier: '', parts: [], hp: 0, crit: 0, manaRegen: 0, manaMax: 0, critDmg: 0, cdr: 0, armor: 0, moveSpeed: 0, attackSpeed: 0, damageReduction: 0, rangedDmg: 0, meleeDmg: 0, backDmg: 0, skillDmg: 0 }
    safe('setbonus', function () {
      if (J && J.srv && typeof J.srv.setBonusOf === 'function') {
        var s2 = J.srv.setBonusOf(p)
        if (s2) {
          sb.hp = num(s2.hp); sb.crit = num(s2.crit); sb.manaRegen = num(s2.manaRegen)
          sb.manaMax = num(s2.manaMax); sb.critDmg = num(s2.critDmg); sb.cdr = num(s2.cdr); sb.armor = num(s2.armor)
          sb.moveSpeed = num(s2.moveSpeed); sb.attackSpeed = num(s2.attackSpeed); sb.damageReduction = num(s2.damageReduction)
          sb.rangedDmg = num(s2.rangedDmg); sb.meleeDmg = num(s2.meleeDmg); sb.backDmg = num(s2.backDmg); sb.skillDmg = num(s2.skillDmg)
          sb.tier = String(s2.tier || '')
          if (s2.parts && s2.parts.length) for (var spi = 0; spi < s2.parts.length; spi++) sb.parts.push(String(s2.parts[spi]))
        }
      }
    }, null)
    var critBase = 0
    safe('critbase', function () {
      if (J && J.srv && typeof J.srv.critBaseOf === 'function') critBase = num(J.srv.critBaseOf(p))
    }, 0)
    var dodge = 0
    safe('dodge', function () {
      if (J && J.srv && typeof J.srv.dodgeRechargeBonus === 'function') dodge = num(J.srv.dodgeRechargeBonus(p))
    }, 0)

    // ── 합계 (서버 실제 값) ─────────────────────────────────────────
    var atk = snap ? num(snap.atk) : 0
    var def = snap ? num(snap.def) : 0
    var dr = snap ? num(snap.dr) : RD.damageReductionOf(def)
    var kb = snap ? num(snap.kb) : RD.knockbackOf(def)
    var ranged = snap ? num(snap.ranged) : 0
    var critC = num(st.critChance)
    var critD = num(st.critDmg, 1.5)
    var cdr = num(st.cdr)
    var aspd = num(ef.aspd)
    var maxHp = 0
    safe('maxhp', function () { maxHp = num(p.getMaxHealth(), 20) }, 0)
    if (!(maxHp > 0)) maxHp = 20

    var usesMana = false
    safe('usesmana', function () { usesMana = !!(J && typeof J.usesMana === 'function' && J.usesMana(jobId)) }, false)
    var baseMana = 0
    safe('basemana', function () { if (J && typeof J.manaMax === 'function') baseMana = Math.floor(num(J.manaMax(lv))) }, 0)
    var weaponId = snap ? String(snap.item || '') : ''
    var weaponOk = !!(job && weaponId && weaponId === String(job.weapon || ''))

    // ── 출처 몫 ────────────────────────────────────────────────────
    // 공격력: 능력치(힘/지능·민첩) + 패시브(직업 무기 보너스 · 궁수는 원거리 몫이라 근접 공격력에 없음) + 장비(나머지)
    var atkAb = num(ef.atk)
    var atkPass = 0
    if (job && weaponOk && jobId !== 'archer') {
      var curve = 0
      safe('curve', function () {
        if (RL && typeof RL.weaponCurveBonus === 'function') curve = num(RL.weaponCurveBonus(lv, job.weaponBonus))
      }, 0)
      atkPass = num(job.weaponBonus) + curve
    }
    var atkGear = atk - atkAb - atkPass
    if (atkGear < 0) atkGear = 0

    // 치명타 확률: 능력치(행운 등) + 패시브(직업 기본 + 세트) + 장비(장신구 · 나머지)
    var critAb = num(ef.crit)
    var critPass = critBase
    var critGear = critC - critAb - critPass
    if (critGear < 0) critGear = 0

    // 치명타 피해: 능력치(행운) + 패시브(기본 150% + 방어구 세트 치명타 데미지) + 장비(나머지)
    var critdAb = num(ef.critDmg)
    var critdPass = 1.5 + num(sb.critDmg)
    var critdGear = critD - critdPass - critdAb
    if (critdGear < 0) critdGear = 0

    // 쿨타임 감소: 능력치(지능 등) + 패시브(방어구 세트 스킬 쿨타임 감소) + 장비(장신구)
    var cdrAb = num(ef.cdr)
    var cdrPass = num(sb.cdr)
    var cdrGear = cdr - cdrAb - cdrPass
    if (cdrGear < 0) cdrGear = 0

    // 공격 속도: 민첩 스탯 + 방어구 세트 공격속도(궁수 4세트)
    var aspdAb = aspd
    var aspdPass = num(sb.attackSpeed)
    var aspdTot = aspdAb + aspdPass

    // 생명력: 능력치(체력) + 패시브(전사 +4 · 부적 +2 · 세트 체력) + 장비(기본 20 + 장신구 등 나머지)
    var hpAb = num(ef.hp)
    var hpPass = num(sb.hp) + (jobId === 'warrior' ? (4 + (charmOk ? 2 : 0)) : 0)
    var hpGear = maxHp - hpAb - hpPass

    // 방어력: 능력치(전사 체력의 방어 몫) + 장비(방어구 · 나머지)
    var defAb = num(ef.def)
    var defGear = def - defAb

    // 마나: 능력치(법사 지능) + 패시브(직업 기본 마나 + 법사 지팡이 +20 + 방어구 세트 최대 마나) + 장비(나머지)
    var manaAb = Math.round(num(ef.manaMax))
    var manaPass = usesMana ? (baseMana + (jobId === 'mage' && weaponOk ? 20 : 0) + num(sb.manaMax)) : 0
    var manaMax = usesMana ? (manaPass + manaAb) : 0
    var manaCur = usesMana ? Math.max(0, Math.floor(num(st.mana))) : 0
    if (manaCur > manaMax) manaCur = manaMax
    var manaGear = manaMax - manaPass - manaAb

    // 마나 회복/초: RpgJob onTick 식 — 기본 2(부적 +50%) + 능력치 + 장신구 + 세트
    var mregAb = num(ef.manaRegen)
    var mregGear = acc.manaRegen
    var mregPass = usesMana ? (2 * (charmOk ? 1.5 : 1) + num(sb.manaRegen)) : 0
    var mreg = usesMana ? (mregPass + mregAb + mregGear) : 0

    // 이동 속도: 방어구 세트 이동속도(도적 2세트) + 장신구 이동 속도(비율) — MOVEMENT_SPEED 모디파이어와 같은 값
    var movePass = num(sb.moveSpeed)
    var moveGear = acc.speed
    var move = movePass + moveGear

    // 구르기 재충전: 도적 패시브(+20%) — RpgJob.srv.dodgeRechargeBonus
    var dodgePass = dodge
    var dodgeTot = dodgePass

    out.inRrpg = 1
    out.atk = r1(atk)
    out.ranged = r1(ranged)
    out.critC = r2(critC * 100)
    out.critD = r1(critD * 100)
    out.cdr = r2(cdr * 100)
    out.aspd = r2(aspdTot * 100)
    out.hp = r1(maxHp)
    out.def = r1(def)
    var drTot = dr + num(sb.damageReduction)
    if (drTot > 0.75) drTot = 0.75
    out.dr = r2(drTot * 100)
    out.kb = r2(kb * 100)
    out.mana = manaCur
    out.manaMax = manaMax
    out.mreg = r2(mreg)
    out.move = r2(move * 100)
    out.dodge = r0(dodgeTot * 100)
    out.critMult = RD.critMultOf(out.critC, out.critD)

    out.atk_a = r1(atkAb); out.atk_g = r1(atkGear); out.atk_p = r1(atkPass); out.atk_t = r1(atk)
    out.crit_a = r2(critAb * 100); out.crit_g = r2(critGear * 100); out.crit_p = r2(critPass * 100); out.crit_t = r2(critC * 100)
    out.critd_a = r1(critdAb * 100); out.critd_g = r1(critdGear * 100); out.critd_p = r1(critdPass * 100); out.critd_t = r1(critD * 100)
    out.cdr_a = r2(cdrAb * 100); out.cdr_g = r2(cdrGear * 100); out.cdr_p = r2(cdrPass * 100); out.cdr_t = r2(cdr * 100)
    out.aspd_a = r2(aspdAb * 100); out.aspd_g = 0; out.aspd_p = r2(aspdPass * 100); out.aspd_t = r2(aspdTot * 100)
    out.hp_a = r1(hpAb); out.hp_g = r1(hpGear); out.hp_p = r1(hpPass); out.hp_t = r1(maxHp)
    out.def_a = r1(defAb); out.def_g = r1(defGear); out.def_p = 0; out.def_t = r1(def)
    out.mana_a = r0(manaAb); out.mana_g = r0(manaGear); out.mana_p = r0(manaPass); out.mana_t = r0(manaMax)
    out.mreg_a = r2(mregAb); out.mreg_g = r2(mregGear); out.mreg_p = r2(mregPass); out.mreg_t = r2(mreg)
    out.move_a = 0; out.move_g = r2(moveGear * 100); out.move_p = r2(movePass * 100); out.move_t = r2(move * 100)
    out.dodge_a = 0; out.dodge_g = 0; out.dodge_p = r0(dodgePass * 100); out.dodge_t = r0(dodgeTot * 100)
    return out
  }

  // ── 보내기 (바뀐 사람만) ────────────────────────────────────────────
  var LAST_SIG = {}
  function sigOf(payload) {
    var s = ''
    for (var k = 0; k < FIELDS.length; k++) s += String(payload[FIELDS[k]]) + '|'
    return s
  }
  function uuidOf(p) {
    var u = ''
    safe('uuid', function () { u = String(p.uuid || '') }, '')
    if (!u) safe('uuid2', function () { u = String(p.getUUID() || '') }, '')
    return u
  }
  function pushDetail(p, force) {
    var pl = buildDetail(p)
    if (!pl) return false
    var uid = uuidOf(p)
    var sig = sigOf(pl)
    if (!force && uid && LAST_SIG[uid] === sig) return false
    try {
      p.sendData(CH, pl)
      if (uid) LAST_SIG[uid] = sig
      return true
    } catch (e) { warnOnce('send', e); return false }
  }

  try {
    NetworkEvents.dataReceived(CH_REQ, function (event) {
      try {
        var p = event.player
        if (p) pushDetail(p, true)
      } catch (eReq) { warnOnce('req', eReq) }
    })
  } catch (eReg) { console.error(TAG + ' rpg:detail_req 등록 실패: ' + eReg) }

  try {
    PlayerEvents.tick(function (event) {
      try {
        var p = event.player
        if (!p) return
        var age = 0
        try { age = Number(p.age) || 0 } catch (eA) {}
        if (age % TICK_EVERY !== 0) return
        pushDetail(p, false)
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegT) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eRegT) }

  // 다른 QA·서버 스크립트가 쓰는 다리 (global.RpgDetail.srv — startup 객체의 속성만 채운다)
  try {
    RD.srv.build = buildDetail
    RD.srv.push = pushDetail
    RD.srv.fields = FIELDS
  } catch (eSrv) {}

  console.info(TAG + ' 로드 완료 — rpg:detail (출처별 분해 · 20틱 변경 감지)')
})()
