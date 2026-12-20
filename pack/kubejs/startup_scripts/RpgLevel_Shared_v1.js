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
  // 힘: 공격력 +0.4/점 · 체력: 최대 체력 +2/점 · 민첩: 이동 +0.4%/점, 공격 속도 +0.8%/점 · 행운: 행운 +1/점
  var STATS = [
    { id: 'str', label: '힘', desc: '공격력 +0.4' },
    { id: 'vit', label: '체력', desc: '최대 체력 +2' },
    { id: 'agi', label: '민첩', desc: '이동 +0.4% · 공격 속도 +0.8%' },
    { id: 'luk', label: '행운', desc: '행운 +1' }
  ]
  function statById(id) {
    for (var i = 0; i < STATS.length; i++) {
      if (STATS[i].id === String(id || '')) return STATS[i]
    }
    return null
  }
  // 한 스탯 몰빵 방지 상한: 10 + 레벨
  function statCap(level) {
    return 10 + Math.max(1, Math.floor(Number(level) || 1))
  }
  // 레벨에서 얻은 총 포인트 (쓴 포인트를 빼면 남은 포인트)
  function totalPoints(level) {
    return Math.max(0, (Math.floor(Number(level) || 1) - 1) * POINTS_PER_LEVEL)
  }

  // 클라 쪽 다리 그릇 — RpgLevel_Client_v1.js 가 채운다:
  //   cli.state()              마지막으로 받은 플레이어 상태 (없으면 null)
  //   cli.request(act, stat)   서버에 요청 보내기 (sync/alloc/reset)
  var cli = {}

  return {
    VERSION: VERSION,
    DIM: DIM,
    MAX_LEVEL: MAX_LEVEL,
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
    statCap: statCap,
    totalPoints: totalPoints,
    cli: cli
  }
})()
