// kubejs/startup_scripts/RpgDetail_Shared_v1.js
// 📊 「내 정보」 능력치 · 상세 정보 공용 정의 (v1 · 2026-12-30)
//
//   필요: kubejs/startup_scripts/RpgLevel_Shared_v1.js · RpgGearStats_Shared_v1.js
//         RpgJob_Shared_v1.js · RpgBossSpore_Shared_v1.js
//   쓰는 곳: server_scripts/RpgDetail_Server_v1.js (능력치 상세 스냅샷 · rpg:detail)
//           client_scripts/RpgDetail_Client_v1.js (수신 · global.RpgDetail.cli)
//           client_scripts/Menu_Client_v1.js (능력치 · 상세 정보 탭)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 상세 정보 표(출처별 분해: 능력치 | 장비 | 패시브/세트 | 합계)의 행 정의 ROWS
//   · 같은 레벨 대비 5각형 레이더 축 AXES — 공격력 · 치명타 · 마나 · 생명력 · 방어력
//   · 같은 레벨 기준(baseline) — 실제 게임 표(직업 방어구 티어 5/10/15/20 · 직업 기본 무기 ·
//     레벨×2 스탯 포인트를 주 스탯에 균등 분배 · 세트 보너스)로 만든 「같은 레벨 권장 기준」.
//     없는 수치를 지어내지 않고, 실제 서버 계산식(RpgLevel.statEffects · RpgGearStats.weaponAttack ·
//     RpgBossSpore.powerOf/statPower · RpgJob.setBonusOf/weaponCurveBonus)만 그대로 조합한다.
//   · 전투력은 보스 던전 '내 전투력'(RpgBossSpore.powerOf)과 같은 식.
//   · 생존력은 UI 표시용 지표 — 실제 전투 수치(최대 체력 · 방어력 피해 감소 · 넉백 저항 · 마나)를
//     합성한 값이다:  유효체력(=체력 ÷ (1−피해감소))×90 + 방어력×60 + 마나×5 + 넉백저항×500
//   · 치명타 축은 「치명타 기대 배율」 = 1 + 치명타 확률 × (치명타 피해 − 1) — 치명 0%인 직업도 비교 가능.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 전역 새 키는 이 startup 파일의 global.RpgDetail 하나뿐.
global.RpgDetail = (function () {
  'use strict'
  var VERSION = 1
  var CH = 'rpg:detail'            // 서버 → 클라 (능력치 상세 스냅샷)
  var CH_REQ = 'rpg:detail_req'    // 클라 → 서버 { act: 'sync' }

  // ── 상세 정보 표 — 출처별 분해 행 ─────────────────────────────────
  //   id  : 서버 rpg:detail 필드 접두어 ('<id>_a' 능력치 · '_g' 장비 · '_p' 패시브/세트 · '_t' 합계)
  //   unit: 표시 단위 · dec: 소수 자릿수 · grp: 묶음(공격 · 생존 · 기타)
  //   ※ 값은 모두 '표시 단위'로 보낸다 — 퍼센트 행은 서버가 이미 ×100 한 숫자(예: 12.5 = 12.5%).
  var ROWS = [
    { id: 'atk', grp: '공격', label: '공격력', unit: '', dec: 1 },
    { id: 'crit', grp: '공격', label: '치명타 확률', unit: '%', dec: 1 },
    { id: 'critd', grp: '공격', label: '치명타 피해', unit: '%', dec: 1 },
    { id: 'cdr', grp: '공격', label: '쿨타임 감소', unit: '%', dec: 1 },
    { id: 'aspd', grp: '공격', label: '공격 속도', unit: '%', dec: 1 },
    { id: 'hp', grp: '생존', label: '생명력', unit: '', dec: 1 },
    { id: 'def', grp: '생존', label: '방어력', unit: '', dec: 1 },
    { id: 'mana', grp: '기타', label: '마나', unit: '', dec: 0 },
    { id: 'mreg', grp: '기타', label: '마나 회복', unit: '/초', dec: 2 },
    { id: 'move', grp: '기타', label: '이동 속도', unit: '%', dec: 1 },
    { id: 'dodge', grp: '기타', label: '구르기 재충전', unit: '%', dec: 0 }
  ]
  var GROUPS = ['공격', '생존', '기타']

  // ── 같은 레벨 대비 레이더 5축 — 위(0)에서 시계 방향 ──────────────────
  var AXES = [
    { key: 'atk', label: '공격력' },
    { key: 'crit', label: '치명타' },
    { key: 'mana', label: '마나' },
    { key: 'hp', label: '생명력' },
    { key: 'def', label: '방어력' }
  ]
  // 레이더 바깥 고리 = 기준의 150% (100% 고리가 「평균」 오각형)
  var RADAR_MAX_PCT = 150

  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : (Number(defVal) || 0)
  }
  function r1(v) { return Math.round(num(v) * 10) / 10 }
  function r2(v) { return Math.round(num(v) * 100) / 100 }

  function rowById(id) {
    var s = String(id || '')
    for (var i = 0; i < ROWS.length; i++) if (ROWS[i].id === s) return ROWS[i]
    return null
  }

  // ── 실제 게임 공식과 같은 값 (RpgGearStats_Shared 와 같은 식 — 없으면 같은 값을 직접 계산) ──
  function damageReductionOf(def) {
    var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (GS && typeof GS.damageReduction === 'function') {
      try { return Number(GS.damageReduction(def)) || 0 } catch (e0) {}
    }
    var d = num(def)
    if (d < 0) d = 0
    var k = 50   // RpgGearStats.DR_K 와 같은 값 (2027-01-01 def/(def+50))
    if (GS && Number(GS.DR_K) > 0) k = Number(GS.DR_K)
    var dr = d / (d + k)
    if (dr > 0.75) dr = 0.75
    if (dr < 0) dr = 0
    return dr
  }
  function knockbackOf(def) {
    var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (GS && typeof GS.knockbackOf === 'function') {
      try { return Number(GS.knockbackOf(def)) || 0 } catch (e0) {}
    }
    var kb = num(def) * 0.01
    if (kb > 0.5) kb = 0.5
    if (kb < 0) kb = 0
    return kb
  }

  // 치명타 기대 배율 — 1 + 치명타 확률 × (치명타 피해 − 1). 확률·피해 모두 퍼센트 숫자(예: 12.5, 150).
  function critMultOf(critPct, critDmgPct) {
    var c = num(critPct) / 100
    var d = num(critDmgPct) / 100
    if (c < 0) c = 0
    if (d < 1) d = 1
    var m = 1 + c * (d - 1)
    return Math.round(m * 10000) / 10000
  }

  // 전투력 — 보스 던전 '내 전투력'(RpgBossSpore.powerOf + statPower)과 같은 식
  function powerOfStats(jobId, level, atk, def, stats) {
    var BS = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
    var lv = Math.max(0, Math.floor(num(level)))
    var a = num(atk), d = num(def)
    var extra = 0
    if (BS && typeof BS.statPower === 'function') {
      try { extra = Number(BS.statPower(String(jobId || ''), stats || {}, lv)) || 0 } catch (e0) { extra = 0 }
    }
    if (BS && typeof BS.powerOf === 'function') {
      try { return Number(BS.powerOf(a, d, lv, extra)) || 0 } catch (e1) {}
    }
    return Math.max(0, Math.round(a * 280 + d * 90 + lv * 60 + extra))
  }

  // 생존력 — UI 표시용 지표 (실제 전투 수치 합성)
  //   유효체력 = 최대 체력 ÷ (1 − 피해 감소율) · 넉백 저항은 0~0.5 비율
  function survivalOf(hp, def, dr, kb, manaMax) {
    var h = Math.max(0, num(hp))
    var d = Math.max(0, num(def))
    var r = num(dr)
    if (r < 0) r = 0
    if (r > 0.75) r = 0.75
    var k = Math.max(0, num(kb))
    var m = Math.max(0, num(manaMax))
    var ehp = h / (1 - r)
    return Math.max(0, Math.round(ehp * 90 + d * 60 + m * 5 + k * 500))
  }

  // 같은 레벨 대비 % — 기준이 0 이하면 -1(표시 '—')
  function pctOf(cur, base) {
    var b = num(base), c = num(cur)
    if (!(b > 0)) return -1
    return Math.round(c / b * 100)
  }

  // ── 같은 레벨 기준(baseline) ────────────────────────────────────────
  //   현재 플레이어와 '같은 레벨'의 권장 기준 한 벌을 실제 게임 표로 만든다.
  //   · 방어구  : 직업 방어구 티어 중 지금 레벨이 입을 수 있는 가장 높은 세트 (Lv.5/10/15/20/25/30)
  //               직업이 없거나 Lv.5 미만이면 Lv.1 공용 세트(부위별 [1,2,1,1] · 합계 5)
  //   · 무기    : 직업 기본 무기(RRPG 공격력 · 직업 무기 보너스 + 레벨 곡선), 무직은 초보자의 나무검(2.2)
  //               궁수는 직업 무기 보너스가 원거리(투사체) 쪽에 붙는다 — 실서버와 같은 규칙
  //   · 스탯    : 레벨 × 2 포인트를 직업 주 스탯 2개(무직은 4개)에 균등 분배
  //   · 장신구  : 기준에는 없음(0) · 치명타 기본은 직업 패시브(도적 10%)만
  function baseline(level, jobId) {
    var lv = Math.max(0, Math.min(100, Math.floor(num(level))))
    var G = (typeof global !== 'undefined' && global) ? global : {}
    var J = G.RpgJob, RL = G.RpgLevel, GS = G.RpgGearStats
    var job = (J && typeof J.jobById === 'function') ? J.jobById(String(jobId || '')) : null
    var jid = job ? String(job.id) : ''
    var i, k

    // 방어구(티어)
    var armorDef = 0
    var tier = ''
    if (!job || lv < 5) {
      if (lv >= 1) {
        // 2027-01-01 방어 개편 — Lv.1 공용 세트 [1,2,1,1] 합 5 (RpgJob.LV1_COMMON.armor)
        armorDef = 5
        try {
          var c1a = (J && J.LV1_COMMON && J.LV1_COMMON.armor) ? J.LV1_COMMON.armor : null
          if (c1a && c1a.length) {
            var c1s = 0
            for (i = 0; i < c1a.length; i++) c1s += num(c1a[i])
            if (c1s > 0) armorDef = c1s
          }
        } catch (eC1) {}
      }
    } else {
      var arr = job.armor || []
      // 2027-01-01 Lv.25/30 세트 추가 — 레벨 구간별 가장 높은 티어(30 → 25 → 20 → 15 → 10 → 5)
      if (lv >= 30 && job.armor30) { arr = job.armor30; tier = 'lv30' }
      else if (lv >= 25 && job.armor25) { arr = job.armor25; tier = 'lv25' }
      else if (lv >= 20 && job.armor20) { arr = job.armor20; tier = 'lv20' }
      else if (lv >= 15 && job.armor15) { arr = job.armor15; tier = 'lv15' }
      else if (lv >= 10 && job.armor10) { arr = job.armor10; tier = 'lv10' }
      else { arr = job.armor || []; tier = 'lv5' }
      for (i = 0; i < arr.length; i++) armorDef += num(arr[i])
    }

    // 무기
    var weaponAtk = 0, weaponBonus = 0, ranged = 0
    if (job) {
      if (GS && typeof GS.weaponAttack === 'function') {
        try { weaponAtk = num(GS.weaponAttack(job.weapon)) } catch (eW) { weaponAtk = 0 }
      }
      if (lv >= 5) {
        var curve = 0
        if (RL && typeof RL.weaponCurveBonus === 'function') {
          try { curve = num(RL.weaponCurveBonus(lv, job.weaponBonus)) } catch (eC) { curve = 0 }
        }
        var wb = num(job.weaponBonus) + curve
        if (jid === 'archer') ranged = 2.0 + wb
        else weaponBonus = wb
      }
    } else if (GS && typeof GS.weaponAttack === 'function') {
      try { weaponAtk = num(GS.weaponAttack('kubejs:novice_wooden_sword')) } catch (eW2) { weaponAtk = 2.2 }
    }

    // 스탯 균등 분배
    var stats = { str: 0, vit: 0, agi: 0, luk: 0 }
    var pts = lv * 2
    var ids
    if (jid === 'warrior') ids = ['str', 'vit']
    else if (jid === 'rogue') ids = ['agi', 'luk']
    else if (jid === 'archer') ids = ['agi', 'luk']
    else if (jid === 'mage') ids = ['str', 'luk']
    else ids = ['str', 'vit', 'agi', 'luk']
    var each = Math.floor(pts / ids.length)
    for (k = 0; k < ids.length; k++) stats[ids[k]] = each
    var rest = pts - each * ids.length
    if (rest > 0) stats[ids[0]] += rest

    var ef = { atk: 0, hp: 0, def: 0, aspd: 0, crit: 0, critDmg: 0, cdr: 0, cast: 0, manaMax: 0, manaRegen: 0 }
    if (RL && typeof RL.statEffects === 'function') {
      try { ef = RL.statEffects(jid, stats, lv) } catch (eEf) {}
    }
    var sb = { tier: tier, hp: 0, crit: 0, manaRegen: 0, manaMax: 0, critDmg: 0, cdr: 0, armor: 0 }
    if (job && tier && J && typeof J.setBonusOf === 'function') {
      try { sb = J.setBonusOf(jid, tier) || sb } catch (eSb) {}
    }

    var out = {
      level: lv, job: jid, tier: tier, armor: armorDef,
      weaponAtk: r1(weaponAtk), weaponBonus: r1(weaponBonus), ranged: r1(ranged),
      stats: stats, ef: ef,
      atk: 0, crit: 0, critD: 0, critMult: 1, cdr: 0, hp: 0, def: 0, mana: 0, mreg: 0, dodge: 0,
      power: 0, survival: 0
    }
    var baseCrit = (jid === 'rogue') ? 0.10 : 0
    out.atk = num(weaponAtk) + num(weaponBonus) + num(ef.atk)
    out.def = num(armorDef) + num(ef.def) + num(sb.armor)
    out.hp = 20 + num(ef.hp) + (jid === 'warrior' ? 4 : 0) + num(sb.hp)
    out.crit = Math.min(0.75, Math.max(0, baseCrit + num(sb.crit) + num(ef.crit)))
    out.critD = Math.min(3.0, 1.5 + num(ef.critDmg) + num(sb.critDmg))
    out.cdr = Math.min(0.5, Math.max(0, num(ef.cdr) + num(sb.cdr)))
    out.mana = job ? (Math.floor(num(J && J.manaMax ? J.manaMax(lv) : 100 + lv * 2)) + (jid === 'mage' ? 20 : 0) + Math.round(num(ef.manaMax)) + num(sb.manaMax)) : 0
    out.mreg = job ? (2 + num(ef.manaRegen) + num(sb.manaRegen)) : 0
    out.dodge = (jid === 'rogue') ? 0.20 : 0
    out.critMult = critMultOf(out.crit * 100, out.critD * 100)
    out.power = powerOfStats(jid, lv, out.atk, out.def, stats)
    var drB = damageReductionOf(out.def)
    var kbB = knockbackOf(out.def)
    out.survival = survivalOf(out.hp, out.def, drB, kbB, out.mana)
    return out
  }

  // 클라 다리 그릇 — RpgDetail_Client_v1.js 가 채운다 (state · request)
  var cli = {}
  // 서버 다리 그릇 — RpgDetail_Server_v1.js 가 채운다 (build · send)
  var srv = {}

  return {
    VERSION: VERSION,
    CH: CH,
    CH_REQ: CH_REQ,
    ROWS: ROWS,
    GROUPS: GROUPS,
    AXES: AXES,
    RADAR_MAX_PCT: RADAR_MAX_PCT,
    rowById: rowById,
    damageReductionOf: damageReductionOf,
    knockbackOf: knockbackOf,
    critMultOf: critMultOf,
    powerOfStats: powerOfStats,
    survivalOf: survivalOf,
    pctOf: pctOf,
    baseline: baseline,
    cli: cli,
    srv: srv
  }
})()
