// kubejs/startup_scripts/RpgLevel_Shared_v1.js
// ⚔️ RRPG RPG 레벨 시스템 — 서버/클라 공용 정의 (v1 · 2026-12-21)
//
//   · 몬스터 레벨은 스폰된 구역이 정한다 (초원 Lv.1~4 · 숲 Lv.5~9 ·
//     어두운 숲 Lv.10~14 · 늪지 Lv.15~20). Remnants: RPG Mobs 의 차원 밴드
//     레벨링은 RRPG 차원에서도 끄고(0/0), 레벨·이름표·경험치는 전부 이 시스템이 맡는다.
//   · 플레이어 RPG 경험치는 마인크래프트 경험치(인챈트용)와 완전히 분리되며,
//     RRPG 차원(kubejs:rrpg)에서 몬스터를 잡을 때만 쌓인다. 생활 월드 사냥은 0.
//   · Lv.0 시작 — 레벨업마다 스탯 포인트 2점 · 스킬 포인트(SP) 2개 (2026-12-25).
//     스탯은 능력치 탭에서 힘·체력·민첩·행운에 자유 분배. 총 포인트 = 레벨 × 2.
//     스탯 효과는 RRPG 차원에서만 적용되고 생활 월드로 나가면 빠진다.
//   · 이름표는 "Lv.1 갈색 포자쟁이" 형식 + 체력바 (RpgLevel_Client_v1.js 가 그린다).
//
//   채널: rpg:state (서버 → 클라 플레이어 상태) · rpg:request (클라 → 서버 요청) · rpg:mobs (이름표)
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0.
global.RpgLevel = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var MAX_LEVEL = 100
  // 2026-12-25 형락님: "0렙부터 시작으로할꺼라 스킬이랑 스탯포인트줘야해" · "레벨당 2개씩 줄꺼야"
  //   · Lv.0 시작 — 레벨업마다 스탯 포인트 +2 · 스킬 포인트(SP) +2
  //   · 총 포인트 = 레벨 × 2 (Lv.0 = 0 · Lv.1 = 2 · Lv.5 = 10 …) — 이미 쓰던 스탯은 그대로 두고 남은 포인트만 재계산
  var MIN_LEVEL = 0
  var POINTS_PER_LEVEL = 2
  // 스탯 초기화권 — 능력치 창의 [스탯 초기화] 버튼으로만 사용한다(우클릭 사용 없음).
  //   투자한 스탯 4종을 모두 0으로 되돌리고 포인트를 돌려준다.
  var STAT_RESET_ITEM = 'kubejs:stat_reset_ticket'
  // KubejsRPG gear_curve.json 의 tail 데이터는 Lv.25 까지다 — 그 위는 Lv.25 값으로 평탄하게 둔다(폭주 방지).
  var CURVE_MAX_LEVEL = 25

  var CH = {
    STATE: 'rpg:state',     // 서버 → 클라 { level, exp, need, points, str, vit, agi, luk, inRrpg, job, advTickets, critChance, critDmg, cdr, ... }
    REQUEST: 'rpg:request', // 클라 → 서버 { act: 'sync'|'alloc'|'alloc_batch'|'reset'|'stat_reset'|'job_reset'|'adv_reset', stat }
    MOBS: 'rpg:mobs',       // 서버 → 클라 { list: '엔티티ID:레벨,엔티티ID:레벨' } 이름표용
    RESET_RESULT: 'rpg:resetresult' // 서버 → 클라 초기화 결과 { kind: 'stat'|'job'|'adv', ok, msg, clearBindings }
  }

  // ── 구역 레벨 구간 (RRPG_World_Shared ZONES 와 같은 값) ──────────
  var ZONE_LEVELS = {
    1: { min: 1, max: 4 },
    2: { min: 5, max: 9 },
    3: { min: 10, max: 14 },
    4: { min: 15, max: 20 },
    5: { min: 21, max: 25 },
    6: { min: 26, max: 30 },
    7: { min: 31, max: 35 },
    8: { min: 36, max: 40 },
    9: { min: 41, max: 45 },
    10: { min: 46, max: 50 },
    11: { min: 51, max: 55 },
    12: { min: 56, max: 60 }
  }
  function zoneRange(zone) {
    return ZONE_LEVELS[Number(zone)] || null
  }

  // 구역 안 레벨 분포 — 낮은 쪽이 많게 (구간 폭 4: 40/30/20/10 · 폭 5: 32/26/20/13/9 · 폭 6: 28/23/19/14/10/6)
  var DIST = {
    3: [45, 35, 20],
    4: [40, 30, 20, 10],
    5: [32, 26, 20, 13, 9],
    6: [28, 23, 19, 14, 10, 6]
  }
  // roll: 0~1 난수. minOffset: 구간 최저에서 몇 단계 위부터 나올지 (붉은 포자쟁이 = 1 → Lv.2~4)
  function rollZoneLevel(zone, roll, minOffset) {
    var r = zoneRange(zone)
    if (!r) return 0
    var lo = r.min + Math.max(0, Math.floor(Number(minOffset) || 0))
    if (lo > r.max) lo = r.max
    var span = r.max - lo + 1
    var weights = DIST[span]
    var t = Number(roll)
    if (!isFinite(t) || t < 0) t = 0
    if (t >= 1) t = 0.999999
    if (!weights) return lo + Math.floor(t * span)
    var acc = 0
    for (var i = 0; i < weights.length; i++) {
      acc += weights[i] / 100
      if (t < acc) return lo + i
    }
    return r.max
  }

  // ── 플레이어 경험치 곡선 ────────────────────────────────────────
  // 2026-12-24 형락님: "렙업도 지금보다 힘들게" — RPG 답게 상향
  //   기존: 80 + n×30 + n²×4 (n = 레벨−1)  →  2026-12-25 Lv.0 시작으로 n = 레벨
  //   새 배율: 초반(Lv.1~4) ×1.35~1.50 · 중반(Lv.5~19) ×2.50~2.90 (선형 증가)
  //            Lv.20+ 는 ×2.90 에서 레벨당 1.5%씩 완만한 지수 증가(과하게 불가능하지 않게)
  //   예) Lv.1→2 80→108 · Lv.5→6 264→660 · Lv.10→11 674→1,781 · Lv.15→16 1,284→3,577
  //       Lv.20→21 2,094→6,073 · Lv.30→31 4,314→14,519 · Lv.50→51 11,154→50,560
  //   구간 합계: 1→5 ×1.44 · 5→10 ×2.57 · 10→15 ×2.71 · 15→20 ×2.85 · 20→30 ×3.13
  function levelingMult(lv) {
    // 2026-12-25 Lv.0 시작 — 곡선을 한 칸 뒤로 민다 (Lv.0→1 = 예전 Lv.1→2 · Lv.0~3 = 1.35~1.50)
    var n = Math.max(MIN_LEVEL, Math.floor(Number(lv) || 0))
    if (n <= 3) return 1.35 + 0.05 * n                       // Lv.0~3: 1.35 → 1.50
    if (n <= 18) return 2.50 + (n - 4) * (0.40 / 14)         // Lv.4~18: 2.50 → 2.90
    return 2.90 * Math.pow(1.015, n - 19)                    // Lv.19+: 2.90 × 1.015^(n−19)
  }
  function expNeed(level) {
    var lv = Math.max(MIN_LEVEL, Math.floor(Number(level) || 0))
    if (lv >= MAX_LEVEL) return 0
    var n = lv
    var base = 80 + n * 30 + n * n * 4
    return Math.round(base * levelingMult(lv))
  }

  // 몬스터 경험치 기본값: 12 + 몬스터 레벨 × 6 (Lv.1 = 18 · Lv.4 = 36 · Lv.20 = 132)
  function mobExpBase(mobLevel) {
    var lv = Math.max(1, Math.floor(Number(mobLevel) || 1))
    return 12 + lv * 6
  }
  // 종류 배율 — 우호 몹 0.6 · 일반 선공 1 · 보스 20
  var KIND_MULT = { friendly: 0.6, hostile: 1.0, boss: 20.0 }
  function kindMult(kind) {
    var m = KIND_MULT[String(kind || '')]
    return m === undefined ? 1.0 : m
  }
  // 레벨 차이 보정 — 높은 몹 레벨당 +10%(최대 +50%) · 낮은 몹 레벨당 -15%(최소 10%)
  function levelDiffMult(playerLevel, mobLevel) {
    var pl = Math.floor(Number(playerLevel))
    if (!isFinite(pl)) pl = MIN_LEVEL
    var diff = Math.floor(Number(mobLevel) || 1) - pl
    if (diff > 0) return 1 + Math.min(0.5, diff * 0.1)
    if (diff < 0) return Math.max(0.1, 1 + diff * 0.15)
    return 1
  }
  function mobExp(playerLevel, mobLevel, kind) {
    var v = mobExpBase(mobLevel) * kindMult(kind) * levelDiffMult(playerLevel, mobLevel)
    return Math.max(1, Math.round(v))
  }

  // ── 스탯 정의 ───────────────────────────────────────────────────
  //   2026-12-24 2차 리뉴얼 — 직업별 상승량이 다르다. 저장 id 는 그대로 str/vit/agi/luk 이고
  //   법사는 str 칸의 표시 이름만 '지능'이다.
  //   스탯 행 아래 상시 설명은 없애고, 마우스 호버 툴팁에서만 상승 효과를 보여 준다.
  var STATS = [
    { id: 'str', label: '힘' },
    { id: 'vit', label: '체력' },
    { id: 'agi', label: '민첩' },
    { id: 'luk', label: '행운' }
  ]
  function statById(id) {
    for (var i = 0; i < STATS.length; i++) {
      if (STATS[i].id === String(id || '')) return STATS[i]
    }
    return null
  }
  function statLabel(jobId, id) {
    var j = String(jobId || '')
    var s = String(id || '')
    if (s === 'str') return j === 'mage' ? '지능' : '힘'
    if (s === 'vit') return '체력'
    if (s === 'agi') return '민첩'
    if (s === 'luk') return '행운'
    return s
  }

  // ── 직업별 스탯 상승량 (실효 스탯 1포인트당) ────────────────────
  //   atk 공격력 · hp 최대 체력 · def RRPG 방어력 · aspd 공격 속도(비율) · crit 치명타 확률(비율)
  //   critDmg 치명타 피해(비율) · cdr 스킬 쿨타임 감소(비율) · cast 캐스팅 속도(비율)
  //   manaMax 최대 마나 · manaRegen 초당 마나 회복
  //   names: 툴팁에 표시할 이름 재정의 (예: 궁수 민첩 atk → '활 공격력')
  var JOB_STAT = {
    warrior: {
      per: {
        str: { atk: 0.68 },
        vit: { hp: 1.2, def: 0.12 },
        agi: { aspd: 0.010 },
        luk: { crit: 0.004 }
      }
    },
    rogue: {
      per: {
        str: { atk: 0.25 },
        vit: { hp: 0.7 },
        agi: { atk: 0.25, aspd: 0.013, crit: 0.0035 },
        luk: { critDmg: 0.012 }
      }
    },
    archer: {
      per: {
        str: { atk: 0.25 },
        vit: { hp: 0.7 },
        agi: { atk: 0.30, aspd: 0.011 },
        luk: { crit: 0.008, critDmg: 0.010 }
      },
      names: { agi: { atk: '활 공격력' } }
    },
    mage: {
      per: {
        str: { atk: 0.66, manaMax: 3.5, cdr: 0.004 },
        vit: { hp: 0.65 },
        agi: { aspd: 0.012, cast: 0.012 },
        luk: { crit: 0.005, manaRegen: 0.15 }
      },
      names: { str: { atk: '마법·스킬 공격력' } }
    }
  }
  // 직업이 없을 때(무직)의 공통 상승량 — 예전 공통값을 그대로 둔다
  var NOJOB_STAT = {
    per: {
      str: { atk: 0.4 },
      vit: { hp: 2 },
      agi: { aspd: 0.008 },
      luk: { crit: 0.003 }
    }
  }
  var EFFECT_ORDER = ['atk', 'hp', 'def', 'aspd', 'crit', 'critDmg', 'cdr', 'cast', 'manaMax', 'manaRegen']
  var EFFECT_INFO = {
    atk: { label: '공격력', pct: false, suffix: '' },
    hp: { label: '최대 체력', pct: false, suffix: '' },
    def: { label: '방어력', pct: false, suffix: '' },
    aspd: { label: '공격 속도', pct: true, suffix: '' },
    crit: { label: '치명타 확률', pct: true, suffix: '' },
    critDmg: { label: '치명타 피해', pct: true, suffix: '' },
    cdr: { label: '쿨타임 감소', pct: true, suffix: '' },
    cast: { label: '캐스팅 속도', pct: true, suffix: '' },
    manaMax: { label: '최대 마나', pct: false, suffix: '' },
    manaRegen: { label: '마나 회복', pct: false, suffix: '/초' }
  }
  function jobStatOf(jobId) {
    var j = String(jobId || '')
    if (j === 'shaman') j = 'mage'
    return JOB_STAT[j] || NOJOB_STAT
  }
  function r2(v) { return Math.round(Number(v) * 100) / 100 }
  function r3(v) { return Math.round(Number(v) * 1000) / 1000 }
  function r4(v) { return Math.round(Number(v) * 10000) / 10000 }
  function fmtNum(v) {
    var n = Math.round(Number(v) * 1000) / 1000
    var s = String(n)
    return s
  }
  // 스탯 1포인트당 상승 문구 목록 — 예) ['최대 체력 +1.2', '방어력 +0.12']
  function statLines(jobId, statId) {
    var out = []
    var jd = jobStatOf(jobId)
    var per = jd.per ? jd.per[String(statId || '')] : null
    if (!per) return out
    var nm = jd.names ? jd.names[String(statId || '')] : null
    for (var i = 0; i < EFFECT_ORDER.length; i++) {
      var k = EFFECT_ORDER[i]
      var v = per[k]
      if (!v) continue
      var info = EFFECT_INFO[k]
      var label = (nm && nm[k]) ? String(nm[k]) : info.label
      var txt
      if (info.pct) txt = label + ' +' + fmtNum(v * 100) + '%'
      else txt = label + ' +' + fmtNum(v) + (info.suffix || '')
      out.push(txt)
    }
    return out
  }
  // 소프트캡 안내 — 쉬운 말로 (예: '33까지 100% · 34~66은 50% · 67부터 25%')
  function softCapHint(level) {
    var lv = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)))
    var c = softCap(lv)
    return [
      '많이 찍을수록 효율이 조금씩 줄어요',
      'Lv.' + lv + ' 기준 · ' + c + '까지 100%',
      (c + 1) + '~' + (c * 2) + '은 50% · ' + (c * 2 + 1) + '부터 25%'
    ]
  }
  // 실효 스탯 기준 스탯 상승 효과 합계
  function statEffects(jobId, stats, level) {
    var jd = jobStatOf(jobId)
    var s = stats || {}
    var out = { atk: 0, hp: 0, def: 0, aspd: 0, crit: 0, critDmg: 0, cdr: 0, cast: 0, manaMax: 0, manaRegen: 0, eff: {} }
    var ids = ['str', 'vit', 'agi', 'luk']
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i]
      var eff = effectiveStat(s[id], level)
      out.eff[id] = eff
      var per = jd.per ? jd.per[id] : null
      if (!per) continue
      for (var k = 0; k < EFFECT_ORDER.length; k++) {
        var key = EFFECT_ORDER[k]
        if (per[key]) out[key] += eff * per[key]
      }
    }
    out.atk = r3(out.atk)
    out.hp = r3(out.hp)
    out.def = r3(out.def)
    out.manaMax = r3(out.manaMax)
    out.aspd = r4(out.aspd)
    out.crit = r4(out.crit)
    out.critDmg = r4(out.critDmg)
    out.cdr = r4(out.cdr)
    out.cast = r4(out.cast)
    out.manaRegen = r3(out.manaRegen)
    return out
  }
  // 최종 전투 수치 — 스탯 + 장신구/직업 보너스(bonus) 합산
  //   bonus: { crit, cdr, manaRegen, baseCrit, critDmgBonus }
  function combatStats(jobId, stats, level, bonus) {
    var e = statEffects(jobId, stats, level)
    var b = bonus || {}
    var critChance = (Number(b.baseCrit) || 0) + (Number(b.crit) || 0) + e.crit
    if (!(critChance > 0)) critChance = 0
    if (critChance > 0.75) critChance = 0.75
    var critDmg = 1.5 + (Number(b.critDmgBonus) || 0) + e.critDmg
    if (critDmg > 3.0) critDmg = 3.0
    var cdr = (Number(b.cdr) || 0) + e.cdr
    if (!(cdr > 0)) cdr = 0
    if (cdr > 0.5) cdr = 0.5
    var manaRegen = (Number(b.manaRegen) || 0) + e.manaRegen
    if (!(manaRegen > 0)) manaRegen = 0
    return { effects: e, critChance: r4(critChance), critDmg: r4(critDmg), cdr: r4(cdr), manaRegen: r3(manaRegen) }
  }
  function statManaMaxBonus(jobId, stats, level) {
    return Math.round(Number(statEffects(jobId, stats, level).manaMax) || 0)
  }
  // 플레이어 persistentData 에서 직업·레벨·스탯을 읽어 효과를 계산한다 (서버 전용 도우미)
  function pdIntOf(p, key, defVal) {
    try {
      var v = Number(p.persistentData.getInt(key))
      if (isFinite(v)) return Math.floor(v)
    } catch (e0) {}
    return defVal
  }
  function pdStrOf(p, key) {
    try { return String(p.persistentData.getString(key) || '') } catch (e0) { return '' }
  }
  function statsOfPlayer(p) {
    return {
      level: Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, pdIntOf(p, 'raks_rpg_level', MIN_LEVEL))),
      job: pdStrOf(p, 'raks_job'),
      str: Math.max(0, pdIntOf(p, 'raks_rpg_str', 0)),
      vit: Math.max(0, pdIntOf(p, 'raks_rpg_vit', 0)),
      agi: Math.max(0, pdIntOf(p, 'raks_rpg_agi', 0)),
      luk: Math.max(0, pdIntOf(p, 'raks_rpg_luk', 0))
    }
  }
  function statEffectsOfPlayer(p) {
    var so = statsOfPlayer(p)
    return statEffects(so.job, so, so.level)
  }
  // 소프트캡 — 투자는 자유(올인 가능)하되 실효값만 줄어든다.
  //   C = 10 + 레벨. 원본 0~C 는 100%, C~2C 는 50%, 2C 초과는 25%.
  //   예) Lv.20(C=30) 원본 57 → 실효 43.5 · Lv.100(C=110) 원본 297 → 실효 184.25.
  function softCap(level) {
    return 10 + Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)))
  }
  function effectiveStat(raw, level) {
    var v = Math.max(0, Number(raw) || 0)
    var c = softCap(level)
    var eff = Math.min(v, c)
    if (v > c) eff += Math.min(v - c, c) * 0.5
    if (v > c * 2) eff += (v - c * 2) * 0.25
    return Math.round(eff * 100) / 100
  }
  // 레벨에서 얻은 총 포인트 (쓴 포인트를 빼면 남은 포인트)
  //   2026-12-25 Lv.0 시작 · 레벨당 2개 — totalEarned = level × 2 (Lv.0 = 0 · Lv.5 = 10)
  function totalPoints(level) {
    var lv = Math.floor(Number(level))
    if (!isFinite(lv)) lv = MIN_LEVEL
    if (lv < MIN_LEVEL) lv = MIN_LEVEL
    if (lv > MAX_LEVEL) lv = MAX_LEVEL
    return lv * POINTS_PER_LEVEL
  }

  // ── 몹 레벨 스탯 목표 (2026-12-24 전면 재조정) ──────────────────
  //   형락님: "17렙인데 무슨 1렙이가서 쉽게잡을수있어" · "늪지에 만든 몬스터 밸런스로 하면 안된다"
  //   기존 mobScale 은 Lv.20 이 체력 ×2.33 · 공격 ×3.0 뿐이라 raks_mobs 기본 스탯(포자쟁이 24~28HP · 3~4공격)이
  //   늪지 Lv.17 에서도 55HP · 5공격밖에 안 됐다 → Lv.1 이 그냥 잡는 문제.
  //   이제는 구역 레벨에 맞춘 「절대 목표 체력·공격력」을 정하고, 종류별 역할 배율만 곱한다.
  //   2027-01-01 방어 개편(def/(def+50) · Lv.1~20 방어구 · 몹 방어 (L−1)×0.25)에 맞춰 필드 몹 체력·공격을 **선형**으로 재조정:
  //     · 기준(포자쟁이 계열) 체력 = 30 + 4.4 × (L−1) → Lv.1 30 · Lv.5 47.6 · Lv.10 69.6 · Lv.15 91.6 · Lv.20 113.6 · Lv.25 135.6 · Lv.30 157.6
  //       (이전 지수 16 × 1.118^(L−1): Lv.30 406 → 동레벨 평타 10~30방 처치로 지나치게 질겼다. 동레벨 4~8방 처치 목표)
  //     · 기준 공격력                 = 3.4 + 0.13 × (L−1) → Lv.1 3.4 · Lv.5 3.9 · Lv.10 4.6 · Lv.15 5.2 · Lv.20 5.9 · Lv.25 6.5 · Lv.30 7.2
  //       (이전 지수 3.4 × 1.115^(L−1): Lv.20 26.9 → 동레벨 1~4방 컷으로 즉사급. 새 방어구 기준 동레벨 6~8방 컷(전사 11~15방) 목표)
  //     · 종류 역할 배율: 갈색 포자쟁이(약·중립) 체력 0.94 · 공격 0.88
  //                       붉은 포자쟁이(선공)    체력 1.10 · 공격 1.00
  //                       숲 멧돼지(돌진)        체력 1.28 · 공격 1.15
  //                       숲 곰(탱커·중립)       체력 1.50 · 공격 1.25
  //     · 방어력 = (L−1) × 0.25 (2027-01-01 K=50 개편 · Lv.1 0 · Lv.10 2.25 · Lv.20 4.75 · Lv.30 7.25)
//       → RRPG 몹 방어력은 ARMOR_TOUGHNESS 속성에 저장하고 def/(def+50) 곡선으로 경감한다 (RpgLevel_Server · RpgGearStats_Server)
  //     · 레벨 차이 보정(아래 levelDiff*): 몹이 플레이어보다 5레벨+ 높으면 가하는 피해 ↑ · 받는 피해 ↓,
  //       플레이어가 몹보다 5레벨+ 높으면 반대(시원하게 잡힘). 보스(rrpg_boss)는 RpgLevel_Server 가 제외한다.
  //   (기존 KubejsRPG 곡선 KJS_CURVE·mobScale 은 호환용으로 남겨 둔다 — 이제 RpgLevel_Server 는 mobHpTarget/mobAtkTarget 을 쓴다.)
  // 2027-01-01 필드 몹 선형 성장 (구 지수 상수는 호환용으로만 남김)
  var MOB_HP_BASE = 30
  var MOB_HP_PERLV = 4.4
  var MOB_ATK_BASE = 3.4
  var MOB_ATK_PERLV = 0.13
  var MOB_HP_GROW = 1.118        // (구) 지수 성장 — 미사용 호환 상수
  var MOB_ATK_GROW = 1.115       // (구) 지수 성장 — 미사용 호환 상수
  var MOB_ROLES = {
    'raks_mobs:brown_sporeling': { hp: 0.94, atk: 0.88 },
    'raks_mobs:red_sporeling': { hp: 1.10, atk: 1.00 },
    'naturalist:boar': { hp: 1.28, atk: 1.15 },
    'naturalist:bear': { hp: 1.50, atk: 1.25 }
  }
  function mobRoleOf(typeId) {
    var r = MOB_ROLES[String(typeId || '')]
    return r ? r : { hp: 1.0, atk: 1.0 }
  }
  function mobLevelClamped(level) {
    return Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)))
  }
  function mobHpTarget(level, typeId) {
    var L = mobLevelClamped(level)
    var r = mobRoleOf(typeId)
    return Math.max(1, Math.round((MOB_HP_BASE + MOB_HP_PERLV * (L - 1)) * r.hp * 10) / 10)
  }
  function mobAtkTarget(level, typeId) {
    var L = mobLevelClamped(level)
    var r = mobRoleOf(typeId)
    return Math.max(0.5, Math.round((MOB_ATK_BASE + MOB_ATK_PERLV * (L - 1)) * r.atk * 10) / 10)
  }
  // 몹 RRPG 방어력 (2027-01-01 K=50 개편) — def/(def+50) 곡선의 'def' 값.
  //   (L−1) × 0.25 → Lv.1 0 · Lv.10 2.25(4.3%) · Lv.20 4.75(8.7%) · Lv.30 7.25(12.7%)
  //   이름은 기존 호환(레벨 방어 보정)을 위해 mobArmorAdd 를 유지한다. 몹·보스는 RpgLevel_Server 가
  //   ARMOR_TOUGHNESS 속성에 이 값을 넣고 바닐라 ARMOR 는 0으로 막는다 (바닐라 공식은 큰 타격에서 효율이 떨어진다).
  function mobArmorAdd(level) {
    var L = mobLevelClamped(level)
    return Math.round((L - 1) * 0.25 * 100) / 100
  }
  // 몹 → 플레이어 피해 배율 (몹이 5레벨+ 높으면 ↑ 최대 ×1.5, 플레이어가 5레벨+ 높으면 ↓ 최소 ×0.6)
  function levelDiffDamageToPlayer(playerLevel, mobLevel) {
    var d = Math.floor(Number(mobLevel) || 1) - Math.floor(Number(playerLevel) || 1)
    if (d >= 5) return Math.round((1 + Math.min(0.5, (d - 4) * 0.06)) * 1000) / 1000
    if (d <= -5) return Math.round(Math.max(0.6, 1 - (-d - 4) * 0.10) * 1000) / 1000
    return 1
  }
  // 플레이어 → 몹 피해 배율 (몹이 5레벨+ 높으면 ↓ 최소 ×0.55, 플레이어가 5레벨+ 높으면 ↑ 최대 ×1.6)
  function levelDiffDamageToMob(playerLevel, mobLevel) {
    var d = Math.floor(Number(mobLevel) || 1) - Math.floor(Number(playerLevel) || 1)
    if (d >= 5) return Math.round(Math.max(0.55, 1 - (d - 4) * 0.05) * 1000) / 1000
    if (d <= -5) return Math.round((1 + Math.min(0.6, (-d - 4) * 0.08)) * 1000) / 1000
    return 1
  }

  // ── KubejsRPG 성장 곡선 이식 (config/gear_curve.json · mob_attrs.generated.json · mob_hp_floor.json) ──
  //   (2026-12-24 부터 몹 스탯은 위의 mobHpTarget/mobAtkTarget 절대 목표를 쓴다. 아래 곡선·mobScale 은 호환용.)
  //   · mobCurve(L)  = KubejsRPG 잡몹 실효 체력 곡선 → 체력 배수 = 1 + 0.35 × (정규화 − 1)
  //   · mobAttack(L) = KubejsRPG 잡몹 공격 곡선 → 공격 배수 = 1 + 0.5 × (√정규화 − 1)
  //   · armorTotal(L)= 20 + 0.5L (KubejsRPG 방어구 세트 합) — 옛 호환용 주석 (2027-01-01 부터 mobArmorAdd = (L−1)×0.25)
  //   · weapon(L)    = 40 + 6L (KubejsRPG weapon linear) → 직업 무기 보너스 × 0.4 × (정규화 − 1) 만큼 레벨 보정
  //   · mob_hp_floor.json — 기본 체력이 좀비(20)보다 낮은 잡몹은 좀비와 같은 체력으로 올린다(비율 1.0).
  var KJS_CURVE = {
    mobCurve: {
      base: 25.00010279766135, perLevel: 0,
      tail: [
        { from: 0, to: 5, mul: 1.030416 }, { from: 5, to: 10, mul: 1.105633 },
        { from: 10, to: 15, mul: 1.106398 }, { from: 15, to: 20, mul: 1.092388 },
        { from: 20, to: 25, mul: 1.078505 }
      ]
    },
    mobAttack: {
      base: 5.6, perLevel: 0,
      tail: [
        { from: 0, to: 1, mul: 1.037673 }, { from: 1, to: 2, mul: 1.037673 }, { from: 2, to: 3, mul: 1.037673 },
        { from: 3, to: 4, mul: 1.34603809 }, { from: 4, to: 5, mul: 1.30079078 }, { from: 5, to: 6, mul: 1.344672532 },
        { from: 6, to: 7, mul: 1.300549439 }, { from: 7, to: 8, mul: 1.264574987 }, { from: 8, to: 9, mul: 1.235947152 },
        { from: 9, to: 10, mul: 1.21333895 }, { from: 10, to: 11, mul: 1.196045332 }, { from: 11, to: 12, mul: 1.18188254 },
        { from: 12, to: 13, mul: 1.17058864 }, { from: 13, to: 14, mul: 1.161521439 }, { from: 14, to: 15, mul: 1.154189492 },
        { from: 15, to: 16, mul: 1.13344191 }, { from: 16, to: 17, mul: 1.128605272 }, { from: 17, to: 18, mul: 1.124609205 },
        { from: 18, to: 19, mul: 1.121285188 }, { from: 19, to: 20, mul: 1.118502197 }, { from: 20, to: 21, mul: 1.101756807 },
        { from: 21, to: 22, mul: 1.099795686 }, { from: 22, to: 23, mul: 1.09812449 }, { from: 23, to: 24, mul: 1.096692789 },
        { from: 24, to: 25, mul: 1.095460082 }
      ]
    }
  }
  // mob_hp_floor.json — 비율 1.0(좀비와 같은 체력 20)으로 올리는 잡몹 목록
  var MOB_HP_FLOOR = {
    'minecraft:ghast': 1.0, 'minecraft:spider': 1.0, 'minecraft:cave_spider': 1.0, 'minecraft:piglin': 1.0, 'minecraft:bogged': 1.0,
  }
  function curveEval(c, level) {
    var L = Math.max(1, Math.floor(Number(level) || 1))
    if (L > CURVE_MAX_LEVEL) L = CURVE_MAX_LEVEL
    var v = c.base + c.perLevel * L
    for (var i = 0; i < c.tail.length; i++) {
      var s = c.tail[i]
      if (L <= s.from) break
      v *= Math.pow(s.mul, Math.min(L, s.to) - s.from)
    }
    return v
  }
  function kjsNormHp(level) {
    return curveEval(KJS_CURVE.mobCurve, level) / curveEval(KJS_CURVE.mobCurve, 1)
  }
  function kjsNormAtk(level) {
    return curveEval(KJS_CURVE.mobAttack, level) / curveEval(KJS_CURVE.mobAttack, 1)
  }
  // 몹 레벨 보정 (호환용) — 이제 새 절대 목표의 Lv.1 대비 배율을 돌려준다. 서버는 mobHpTarget/mobAtkTarget 을 직접 쓴다.
  function mobScale(level) {
    var L = mobLevelClamped(level)
    var hpMul = (MOB_HP_BASE + MOB_HP_PERLV * (L - 1)) / MOB_HP_BASE
    var atkMul = (MOB_ATK_BASE + MOB_ATK_PERLV * (L - 1)) / MOB_ATK_BASE
    return { hpMul: Math.round(hpMul * 1000) / 1000, atkMul: Math.round(atkMul * 1000) / 1000, armorAdd: mobArmorAdd(L) }
  }
  // 기본 체력이 좀비(20)보다 낮은 잡몹의 체력 바닥 배수 (KubejsRPG mob_hp_floor.json)
  function mobHpFloorMul(typeId, baseMaxHp) {
    var r = MOB_HP_FLOOR[String(typeId || '')]
    if (!r) return 1
    var base = Number(baseMaxHp) || 0
    if (base <= 0) return 1
    var target = 20 * r
    if (base >= target) return 1
    return target / base
  }
  // 무기 레벨 보정 — KubejsRPG weapon 곡선(40 + 6L)을 직업 무기 보너스에 옮긴 값
  function weaponCurveBonus(level, weaponBonus) {
    var L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)))
    var norm = (40 + 6 * L) / 46
    var extra = Math.max(0, norm - 1)
    return Math.round((Number(weaponBonus) || 0) * 0.4 * extra * 10) / 10
  }

  // 클라 쪽 다리 그릇 — RpgLevel_Client_v1.js 가 채운다:
  //   cli.state()              마지막으로 받은 플레이어 상태 (없으면 null)
  //   cli.request(act, stat)   서버에 요청 보내기 (sync/alloc/reset)
  var cli = {}

  return {
    VERSION: VERSION,
    DIM: DIM,
    MAX_LEVEL: MAX_LEVEL,
    MIN_LEVEL: MIN_LEVEL,
    CURVE_MAX_LEVEL: CURVE_MAX_LEVEL,
    POINTS_PER_LEVEL: POINTS_PER_LEVEL,
    CH: CH,
    ZONE_LEVELS: ZONE_LEVELS,
    zoneRange: zoneRange,
    rollZoneLevel: rollZoneLevel,
    expNeed: expNeed,
    mobExpBase: mobExpBase,
    kindMult: kindMult,
    levelDiffMult: levelDiffMult,
    mobExp: mobExp,
    STATS: STATS,
    statById: statById,
    statLabel: statLabel,
    JOB_STAT: JOB_STAT,
    NOJOB_STAT: NOJOB_STAT,
    EFFECT_ORDER: EFFECT_ORDER,
    EFFECT_INFO: EFFECT_INFO,
    jobStatOf: jobStatOf,
    statLines: statLines,
    softCapHint: softCapHint,
    statEffects: statEffects,
    combatStats: combatStats,
    statManaMaxBonus: statManaMaxBonus,
    statsOfPlayer: statsOfPlayer,
    statEffectsOfPlayer: statEffectsOfPlayer,
    STAT_RESET_ITEM: STAT_RESET_ITEM,
    totalPoints: totalPoints,
    softCap: softCap,
    effectiveStat: effectiveStat,
    KJS_CURVE: KJS_CURVE,
    MOB_HP_FLOOR: MOB_HP_FLOOR,
    kjsNormHp: kjsNormHp,
    kjsNormAtk: kjsNormAtk,
    mobScale: mobScale,
    mobHpTarget: mobHpTarget,
    mobAtkTarget: mobAtkTarget,
    MOB_HP_BASE: MOB_HP_BASE,
    MOB_HP_PERLV: MOB_HP_PERLV,
    MOB_ATK_BASE: MOB_ATK_BASE,
    MOB_ATK_PERLV: MOB_ATK_PERLV,
    mobArmorAdd: mobArmorAdd,
    mobDefenseOf: mobArmorAdd,
    mobRoleOf: mobRoleOf,
    MOB_ROLES: MOB_ROLES,
    levelDiffDamageToPlayer: levelDiffDamageToPlayer,
    levelDiffDamageToMob: levelDiffDamageToMob,
    levelingMult: levelingMult,
    mobHpFloorMul: mobHpFloorMul,
    weaponCurveBonus: weaponCurveBonus,
    cli: cli
  }
})()

// ── 스탯 초기화권 아이템 등록 (kubejs:stat_reset_ticket) ────────────
//   능력치 창(스탯 탭)의 [스탯 초기화] 버튼으로만 소모된다(우클릭 사용 없음).
//   투자한 스탯 4종을 모두 0으로 되돌리고 포인트를 돌려준다.
//   투자한 스탯이 없거나 초기화권이 없으면 소모하지 않는다 (RpgLevel_Server_v1.js).
;(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!R) return
  try {
    StartupEvents.registry('item', function (event) {
      try {
        var ticket = event.create('stat_reset_ticket')
        try { ticket.displayName(Text.of('스탯 초기화권')) } catch (eTn1) {
          try { ticket.displayName('스탯 초기화권') } catch (eTn2) {}
        }
        try { ticket.maxStackSize(16) } catch (eTs) {}
        try { ticket.rarity('rare') } catch (eTr) {}
        var ticketTip = '능력치 창의 [스탯 초기화] 버튼으로 사용합니다.\n' +
          '투자한 스탯을 모두 초기화하고 스탯 포인트를 돌려받습니다.\n' +
          '투자한 스탯이 없으면 소모되지 않습니다.'
        try { ticket.tooltip(Text.of(ticketTip)) } catch (eTt1) {
          try { ticket.tooltip(ticketTip) } catch (eTt2) {}
        }
      } catch (eTicket) {
        console.error('[RPG레벨] 스탯 초기화권 아이템 등록 실패: ' + eTicket)
      }
    })
  } catch (eReg) {
    console.error('[RPG레벨] 스탯 초기화권 아이템 등록 실패: ' + eReg)
  }
})()
