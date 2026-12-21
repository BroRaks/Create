// kubejs/startup_scripts/RpgLevel_Shared_v1.js
// ⚔️ RRPG RPG 레벨 시스템 — 서버/클라 공용 정의 (v1 · 2026-12-21)
//
//   · 몬스터 레벨은 스폰된 구역이 정한다 (초원 Lv.1~4 · 숲 Lv.5~9 ·
//     어두운 숲 Lv.10~14 · 늪지 Lv.15~20). Remnants: RPG Mobs 의 차원 밴드
//     레벨링은 RRPG 차원에서도 끄고(0/0), 레벨·이름표·경험치는 전부 이 시스템이 맡는다.
//   · 플레이어 RPG 경험치는 마인크래프트 경험치(인챈트용)와 완전히 분리되며,
//     RRPG 차원(kubejs:rrpg)에서 몬스터를 잡을 때만 쌓인다. 생활 월드 사냥은 0.
//   · 레벨업마다 스탯 포인트 3점 — 능력치 탭에서 힘·체력·민첩·행운에 자유 분배.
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
  var POINTS_PER_LEVEL = 3
  // 스탯 초기화권 — 우클릭으로 투자한 스탯 4종을 모두 0으로 되돌리고 포인트를 돌려준다.
  var STAT_RESET_ITEM = 'kubejs:stat_reset_ticket'
  // KubejsRPG gear_curve.json 의 tail 데이터는 Lv.25 까지다 — 그 위는 Lv.25 값으로 평탄하게 둔다(폭주 방지).
  var CURVE_MAX_LEVEL = 25

  var CH = {
    STATE: 'rpg:state',     // 서버 → 클라 { level, exp, need, points, str, vit, agi, luk, inRrpg }
    REQUEST: 'rpg:request', // 클라 → 서버 { act: 'sync'|'alloc'|'reset', stat }
    MOBS: 'rpg:mobs'        // 서버 → 클라 { list: '엔티티ID:레벨,엔티티ID:레벨' } 이름표용
  }

  // ── 구역 레벨 구간 (RRPG_World_Shared ZONES 와 같은 값) ──────────
  var ZONE_LEVELS = {
    1: { min: 1, max: 4 },
    2: { min: 5, max: 9 },
    3: { min: 10, max: 14 },
    4: { min: 15, max: 20 }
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
  // 다음 레벨까지 필요 경험치: Lv.1→2 = 80 · Lv.9→10 = 576 · Lv.19→20 = 1,916
  function expNeed(level) {
    var lv = Math.max(1, Math.floor(Number(level) || 1))
    if (lv >= MAX_LEVEL) return 0
    var n = lv - 1
    return 80 + n * 30 + n * n * 4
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
    var diff = Math.floor(Number(mobLevel) || 1) - Math.floor(Number(playerLevel) || 1)
    if (diff > 0) return 1 + Math.min(0.5, diff * 0.1)
    if (diff < 0) return Math.max(0.1, 1 + diff * 0.15)
    return 1
  }
  function mobExp(playerLevel, mobLevel, kind) {
    var v = mobExpBase(mobLevel) * kindMult(kind) * levelDiffMult(playerLevel, mobLevel)
    return Math.max(1, Math.round(v))
  }

  // ── 스탯 정의 ───────────────────────────────────────────────────
  // 힘: 공격력 +0.4/점 · 체력: 최대 체력 +2/점 · 민첩: 공격 속도 +0.8%/점 · 행운: 행운 +1/점
  var STATS = [
    { id: 'str', label: '힘', desc: '공격력 +0.4' },
    { id: 'vit', label: '체력', desc: '최대 체력 +2' },
    { id: 'agi', label: '민첩', desc: '공격 속도 +0.8%' },
    { id: 'luk', label: '행운', desc: '행운 +1' }
  ]
  function statById(id) {
    for (var i = 0; i < STATS.length; i++) {
      if (STATS[i].id === String(id || '')) return STATS[i]
    }
    return null
  }
  // 소프트캡 — 투자는 자유(올인 가능)하되 실효값만 줄어든다.
  //   C = 10 + 레벨. 원본 0~C 는 100%, C~2C 는 50%, 2C 초과는 25%.
  //   예) Lv.20(C=30) 원본 57 → 실효 43.5 · Lv.100(C=110) 원본 297 → 실효 184.25.
  function softCap(level) {
    return 10 + Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)))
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
  function totalPoints(level) {
    return Math.max(0, (Math.floor(Number(level) || 1) - 1) * POINTS_PER_LEVEL)
  }

  // ── KubejsRPG 성장 곡선 이식 (config/gear_curve.json · mob_attrs.generated.json · mob_hp_floor.json) ──
  //   KubejsRPG 는 Lv.200 · 수백 단위 수치라 그대로 쓰면 우리 초원 몹(체력 24 안팎 · 공격 2~3)과
  //   맞지 않는다. 그래서 곡선 모양만 Lv.1 기준으로 정규화해 우리 스케일에 옮겼다.
  //   · mobCurve(L)  = KubejsRPG 잡몹 실효 체력 곡선 → 체력 배수 = 1 + 0.35 × (정규화 − 1)
  //                    Lv.1 1.00 · Lv.4 1.03 · Lv.10 1.30 · Lv.15 1.73 · Lv.20 2.33
  //   · mobAttack(L) = KubejsRPG 잡몹 공격 곡선 → 공격 배수 = 1 + 0.5 × (√정규화 − 1)
  //                    Lv.1 1.00 · Lv.4 1.10 · Lv.10 1.75 · Lv.15 2.36 · Lv.20 3.00
  //   · armorTotal(L)= 20 + 0.5L (KubejsRPG 방어구 세트 합) → 레벨당 방어 +0.05 (Lv.20 +0.95)
  //   · weapon(L)    = 40 + 6L (KubejsRPG weapon linear) → 직업 무기 보너스 × 0.4 × (정규화 − 1) 만큼 레벨 보정
  //                    Lv.5 +0.6 · Lv.10 +1.4 · Lv.20 +3.0 · Lv.100 +15.5 (전사 검 +3 기준)
  //                    Lv.100 이 최대 레벨이므로 clamp 도 MAX_LEVEL(100) 로 맞춘다.
  //   · 곡선 tail 이 Lv.25 에서 끝나므로 kjsNormHp/kjsNormAtk 는 Lv.25 이상 평탄하다
  //     (실제 구역 몹은 최고 Lv.20(늪지) — Lv.100 에서도 NaN·폭주 없이 Lv.25 값 안에 머문다).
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
    'born_in_chaos_v1:baby_skeleton': 1.0, 'born_in_chaos_v1:baby_spider': 1.0, 'born_in_chaos_v1:corpse_fly': 1.0,
    'born_in_chaos_v1:mr_pumpkin': 1.0, 'born_in_chaos_v1:decrepit_skeleton': 1.0, 'born_in_chaos_v1:dread_hound': 1.0,
    'born_in_chaos_v1:dread_hound_not_despawn': 1.0, 'born_in_chaos_v1:firelight': 1.0, 'born_in_chaos_v1:firelight_not_despawn': 1.0,
    'born_in_chaos_v1:siamese_skeletonsleft': 1.0, 'born_in_chaos_v1:siamese_skeletonsright': 1.0,
    'born_in_chaos_v1:spirit_guide_assistant': 1.0, 'born_in_chaos_v1:spiritof_chaos': 1.0,
    'deeperdarker:sculk_snapper': 1.0, 'deeperdarker:sludge': 1.0, 'cataclysm:lionfish': 1.0, 'cataclysm:urchinkin': 1.0,
    'cataclysm:endermaptera': 1.0, 'cataclysm:symbiocto': 1.0, 'mowziesmobs:foliaath': 1.0, 'mowziesmobs:umvuthana': 1.0,
    'mowziesmobs:umvuthana_raptor': 1.0, 'mowziesmobs:umvuthana_crane': 1.0, 'block_factorys_bosses:crossbow_pirate': 1.0, 'cnb:sporeling': 1.0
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
  // 몹 레벨 보정 — 우리 스케일로 정규화한 KubejsRPG 곡선
  function mobScale(level) {
    var L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)))
    var hpMul = 1 + 0.35 * (kjsNormHp(L) - 1)
    var atkMul = 1 + 0.5 * (Math.sqrt(kjsNormAtk(L)) - 1)
    var armorAdd = Math.round((L - 1) * 0.05 * 100) / 100
    return { hpMul: Math.round(hpMul * 1000) / 1000, atkMul: Math.round(atkMul * 1000) / 1000, armorAdd: armorAdd }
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
    STAT_RESET_ITEM: STAT_RESET_ITEM,
    totalPoints: totalPoints,
    softCap: softCap,
    effectiveStat: effectiveStat,
    KJS_CURVE: KJS_CURVE,
    MOB_HP_FLOOR: MOB_HP_FLOOR,
    kjsNormHp: kjsNormHp,
    kjsNormAtk: kjsNormAtk,
    mobScale: mobScale,
    mobHpFloorMul: mobHpFloorMul,
    weaponCurveBonus: weaponCurveBonus,
    cli: cli
  }
})()

// ── 스탯 초기화권 아이템 등록 (kubejs:stat_reset_ticket) ────────────
//   우클릭하면 투자한 스탯 4종을 모두 0으로 되돌리고 포인트를 돌려준다.
//   투자한 스탯이 없으면 안내만 하고 소모하지 않는다 (RpgLevel_Server_v1.js).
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
        var ticketTip = '우클릭으로 투자한 스탯을 모두 초기화하고\n' +
          '스탯 포인트를 돌려받습니다.\n' +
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
