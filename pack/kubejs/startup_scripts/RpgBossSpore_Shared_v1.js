// kubejs/startup_scripts/RpgBossSpore_Shared_v1.js
// 🍄 RRPG 4구역 늪지 보스 「균사체 포자 군주」 — 서버/클라 공용 정의 + 보상 아이템 (1.5.36)
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · 늪지(4구역) 동쪽 해안 보스 텔포진 (500, 38) → 외해 「균사체 심장부」 아레나(원형 r24 · 벽/배리어)로 입장.
//   · 보스: raks_mobs:spore_lord (전용 모드 몹 · GeckoLib 3D 「균사체 공포 기사왕」 · Player 전용 타겟 · MAX_HEALTH 16000)
//       HP 16,000(가상 풀 · 실제 엔티티 1024) · 방어 4 · 넉백 저항 0.8 · 철 주괴 회복 차단 · 블록 파괴 0
//       태그 rrpg_boss · rrpg_boss_spore · persistentData raks_rpg_mob_level=20 / zone=4 / kind='boss'
//   · 1페이즈(100→50%): 포자 내려찍기 · 균사 뿌리 휩쓸기 · 독포자 탄막
//     광폭화(50%): 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 → 포자 소환 · 균사 지진 · 광역 포자 폭발
//   · 보상 아이템 4종: kubejs:spore_core · kubejs:mycelia_halberd · kubejs:ring_spore_lord · kubejs:necklace_mycelia
//       (기존 RpgCustomWeapons / RpgAccessory 표에 합류시켜 스탯·직업 제한·장신구 칸이 그대로 인식한다)
//   · 채널: rpg:boss_spore (서버 → 클라: 페이즈·경고·승리·전멸·퇴장 배너/비네트)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0.
global.RpgBossSpore = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'

  // ── 채널 ────────────────────────────────────────────────────────
  var CH = {
    FX: 'rpg:boss_spore'       // 서버 → 클라 { act, title, sub, color, phase, ... }
  }

  // ── 보스 스펙 ───────────────────────────────────────────────────
  var BOSS = {
    id: 'raks_mobs:spore_lord',
    name: '균사체 포자 군주',
    tag: 'rrpg_boss',
    tagBoss: 'rrpg_boss_spore',
    tagAdd: 'rrpg_boss_add',
    level: 20,
    zone: 4,
    kind: 'boss',
    hp: 16000,
    armor: 4,
    knockbackResist: 0.8,
    blockBreak: 0,
    exp: 2640,
    // 바닐라 generic.max_health 속성 상한은 1024 — 실제 엔티티는 1024 로 두고,
    // 실제 체력 풀(bossHp/bossMaxHp = 16,000)은 persistentData(raks_boss_hp/raks_boss_max_hp)에
    // 따로 관리한다. 피격마다 bossHp 를 깎고 실제 HP 는 비율(bossHp/bossMaxHp × realHp)로 동기화.
    realHp: 1024,
    phase2Ratio: 0.5,
    timeLimitTicks: 8 * 60 * 20,     // 제한 시간 8분
    cooldownTicks: 60 * 20,          // 처치·전멸·시간 초과 뒤 60초 리셋
    invulnTicks: 2 * 20,             // 광폭화 포효 2초 무적
    firstKillKey: 'rrpg_boss_spore_first_kill',
    arenaKey: 'rrpg_boss_spore_arena_v2'   // v2 = 반경 24 확장 + 낙사 방지 벽/배리어 (구 v1 아레나는 자동 재생성)
  }

  // ── 늪지 보스 텔포진 (RRPG_World_Shared STARTER.bossPad 와 같은 값) ──
  var PAD = { x: 500, z: 38, r: 4.5, enterTicks: 10 }   // 0.5초 서 있으면 입장

  // ── 아레나 「균사체 심장부」 — 본섬(반경 580) · 안전구역 섬(-1000,540)과 겹치지 않는 외해 ──
  //   2026-12-23 확장: 반경 14 → 24 (지름 49 · 면적 약 2.9배) + 가장자리 낙사 방지 벽/배리어
  var ARENA = {
    x: 1600, z: 40, y: 64,          // 바닥 윗면 y=64 (발 y=65)
    r: 24,                          // 균사체 바닥 반경 24 (지름 49)
    outerR: 25.8,                   // 테두리 포함 외곽 반경
    clearR: 28,                     // forceload 범위
    spawn: { dx: 0, dz: 6 },        // 보스 출현 위치 (중앙 균사 심장 남쪽 앞)
    entry: { dx: 0, dz: 15 },       // 입장 지점 (남쪽 → 중앙을 바라봄)
    exit: { dx: 0, dz: 20, r: 2.0 },// 퇴장 포탈 (밟거나 우클릭 → 텔포진 복귀 · 벽 안쪽)
    heartR: 1.5,                    // 중앙 균사 심장 반경
    mushroomCount: 8,
    mushroomRMin: 19.0,             // 외곽 테두리 거대 버섯 배치 반경 (중앙 동선 비움)
    mushroomRMax: 22.0,
    wallR: 24,                      // 낙사 방지 벽/배리어 링 반경
    wallBand: 0.8,                  // 링 셀 판정 두께 (원주 360° 빈틈 없도록)
    wallBaseY: 1,                   // 아랫단 석재 테두리: AY+1
    wallBarrierFrom: 2,             // 윗단 배리어: AY+2 ~ AY+6
    wallBarrierTo: 6,
    curbR: 1.0,                     // 바깥쪽 2칸 석재 커브 (wallR+0.8 ~ wallR+1.8)
    floorRingA: 16.5,               // 외곽 표식 deepslate_tiles 링 안쪽 반경
    floorRingB: 7.5                 // 중앙 진홍 링 안쪽 반경
  }

  // ── 패턴 정의 ───────────────────────────────────────────────────
  //   cd = 재사용 대기(틱) · telegraph = 예고(틱) · 대미지/반경은 설계 시트 값.
  //   2026-12-24 회피 타이밍: 모든 패턴 예고 30틱(1.5초) 이상 · 지진 파동 간격도 30틱(1.5초) — 즉발/0.5초 미만 없음.
  var PAT = {
    slam: {
      id: 'slam', name: '포자 내려찍기', phase: 1, cdTicks: 140, telegraph: 30,
      radius: 4.0, damage: 9, knockUp: 1.2
    },
    sweep: {
      id: 'sweep', name: '균사 뿌리 휩쓸기', phase: 1, cdTicks: 180, telegraph: 30,
      range: 7.0, halfAngleDeg: 60, damage: 7, knock: 2.2, slowTicks: 40
    },
    barrage: {
      id: 'barrage', name: '독포자 탄막', phase: 1, cdTicks: 220, telegraph: 30,
      waves: 3, waveGap: 10, perWave: 12, spreadStepDeg: 15, waveRotDeg: 15,
      damage: 4, speedPerTick: 11 / 20, range: 11, hitR: 0.9, poisonTicks: 60
    },
    summon: {
      // 2026-12-23 밸런스: 소환 쿨 500 → 760틱(38초, 2페이즈 쿨감 예외) · 동시 유지 상한 4 → 3마리
      id: 'summon', name: '포자 소환', phase: 2, cdTicks: 760, telegraph: 30,
      maxAdds: 3, redSporelings: 2, zombies: 1, addLevel: 18, addHp: 60, addAtk: 5
    },
    quake: {
      // 반경 24 아레나에 맞춰 비례 확장(×1.71): 2.0~3.8 → 3.4~6.4 · 5.2~7.0 → 8.8~11.8 · 8.4~10.2 → 14.2~17.2
      id: 'quake', name: '균사 지진', phase: 2, cdTicks: 280, telegraph: 30, waveGap: 30,
      rings: [[3.4, 6.4], [8.8, 11.8], [14.2, 17.2]], thickness: 3.0,
      damage: 8, slowTicks: 40
    },
    nova: {
      // 전장(반경 24) 전체 위험 · 청록 안전 구역 3곳 r3.0 (링 반경 13.5 → 중심 간 23.4블록 · 안쪽 16.5 < 24)
      id: 'nova', name: '광역 포자 폭발', phase: 2, cdTicks: 600, telegraph: 50,
      safeCount: 3, safeR: 3.0, safeRingR: 13.5, damage: 14, poisonTicks: 100
    }
  }
  // 동시 사용 우선순위 (설계 시트): 광역 폭발 > 지진 > 소환 > 내려찍기 > 휩쓸기 > 탄막
  var PRIORITY_P1 = ['slam', 'sweep', 'barrage']
  var PRIORITY_P2 = ['nova', 'quake', 'summon', 'slam', 'sweep', 'barrage']
  var PHASE2_CD_MULT = 0.9           // 2페이즈 쿨 10% 단축 (회피 리듬 유지 — 과도한 가속 금지)

  // ── 파티클 색 (RGB 0~1) ─────────────────────────────────────────
  var COLORS = {
    p1a: [0.62, 0.36, 0.98],         // 1페이즈 보라
    p1b: [0.86, 0.68, 1.0],
    p2a: [1.0, 0.18, 0.38],          // 2페이즈 진홍
    p2b: [1.0, 0.30, 0.86],          // 네온 마젠타
    safe: [0.20, 0.95, 0.90],        // 청록 안전 구역
    safeEdge: [0.65, 1.0, 0.98]
  }

  // ── 보상 ────────────────────────────────────────────────────────
  var REWARD = {
    guaranteed: [
      { id: 'kubejs:spore_core', min: 1, max: 2 },
      { id: 'kubejs:enhance_stone', min: 8, max: 12 }
    ],
    chance: [
      { id: 'kubejs:magic_crystal', min: 1, max: 2, chance: 0.50 },
      { id: 'kubejs:luck_gem', min: 1, max: 1, chance: 0.30 },
      { id: 'kubejs:protect_stone', min: 1, max: 1, chance: 0.10 },
      { id: 'kubejs:mycelia_halberd', min: 1, max: 1, chance: 0.15 },
      { id: 'kubejs:ring_spore_lord', min: 1, max: 1, chance: 0.12 },
      { id: 'kubejs:necklace_mycelia', min: 1, max: 1, chance: 0.20 }
    ],
    // 첫 처치 확정 보상 (파티 전원 각자) — 균사왕의 도끼창 1 + 포자 코어 2
    firstKill: [
      { id: 'kubejs:mycelia_halberd', min: 1, max: 1 },
      { id: 'kubejs:spore_core', min: 2, max: 2 }
    ]
  }

  // ── 보상 아이템 정의 ────────────────────────────────────────────
  //   weapon  : RpgCustomWeapons 표에 합류 (job warrior · kind sword[도끼창] · rarity epic)
  //   ring/necklace : RpgAccessory 표에 합류 (curios:ring / curios:necklace 칸)
  var ITEMS = {
    core: {
      id: 'kubejs:spore_core', base: 'spore_core', name: '균사체 포자 코어', en: 'Mycelial Spore Core',
      rarity: 'rare', stack: 64,
      tip: '균사체 포자 군주의 몸속에서 떨어진 발광 포자 핵.\n강화석 5개 / 마력 결정 1개로 쓰이는 보스 재료.'
    },
    weapon: {
      id: 'kubejs:mycelia_halberd', base: 'mycelia_halberd', job: 'warrior', kind: 'sword',
      rarity: 'epic', name: '균사왕의 도끼창', en: "Mycelia King's Halberd", element: '균사체',
      atk: 9.2, spd: 1.5, dur: 1900, poisonChance: 0.15, poisonTicks: 80,
      tip: '전사 전용 · ★★★★★ · 균사체\n15% 확률로 독 I 4초 · 균사체 포자 군주가 남긴 전설의 도끼창.'
    },
    ring: {
      id: 'kubejs:ring_spore_lord', base: 'ring_spore_lord', slot: 'ring', tier: 'epic',
      name: '포자군주의 인장', en: "Spore Lord's Signet",
      stats: { atk: 4, crit: 0.04, cdr: 0.04 },
      flavor: '진홍빛 포자 결정이 박힌 균사체 군주의 인장 반지.'
    },
    necklace: {
      id: 'kubejs:necklace_mycelia', base: 'necklace_mycelia', slot: 'necklace', tier: 'rare',
      name: '균사핵 목걸이', en: 'Mycelial Heart Necklace',
      stats: { hp: 24, manaRegen: 2 },
      flavor: '청록빛 균사핵이 맥박처럼 빛나는 목걸이.'
    }
  }

  // ── 도우미 ──────────────────────────────────────────────────────
  function padSpot() {
    var out = { x: PAD.x, z: PAD.z, r: PAD.r }
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER && global.RRPGWorld.STARTER.bossPad) {
        var bp = global.RRPGWorld.STARTER.bossPad
        out.x = Number(bp.x); out.z = Number(bp.z); out.r = Number(bp.r) || PAD.r
      }
    } catch (e) {}
    return out
  }
  function arenaCenter() {
    var y = ARENA.y
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.TOP_Y !== undefined) {
        var ty = Number(global.RRPGWorld.TOP_Y)
        if (isFinite(ty)) y = ty
      }
    } catch (e) {}
    return { x: ARENA.x, z: ARENA.z, y: y, r: ARENA.r }
  }
  function inPad(x, z, extra) {
    var p = padSpot()
    var dx = Number(x) - p.x, dz = Number(z) - p.z
    var rr = p.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inArena(x, z, extra) {
    var c = arenaCenter()
    var dx = Number(x) - c.x, dz = Number(z) - c.z
    var rr = c.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inExit(x, z, extra) {
    var c = arenaCenter()
    var ex = c.x + ARENA.exit.dx, ez = c.z + ARENA.exit.dz
    var dx = Number(x) - ex, dz = Number(z) - ez
    var rr = ARENA.exit.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function itemById(id) {
    var s = String(id || '')
    if (s === ITEMS.core.id) return ITEMS.core
    if (s === ITEMS.weapon.id) return ITEMS.weapon
    if (s === ITEMS.ring.id) return ITEMS.ring
    if (s === ITEMS.necklace.id) return ITEMS.necklace
    return null
  }
  function allItemIds() {
    return [ITEMS.core.id, ITEMS.weapon.id, ITEMS.ring.id, ITEMS.necklace.id]
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH: CH,
    BOSS: BOSS,
    PAD: PAD,
    ARENA: ARENA,
    PAT: PAT,
    PRIORITY_P1: PRIORITY_P1,
    PRIORITY_P2: PRIORITY_P2,
    PHASE2_CD_MULT: PHASE2_CD_MULT,
    COLORS: COLORS,
    REWARD: REWARD,
    ITEMS: ITEMS,
    padSpot: padSpot,
    arenaCenter: arenaCenter,
    inPad: inPad,
    inArena: inArena,
    inExit: inExit,
    itemById: itemById,
    allItemIds: allItemIds
  }
})()

// ── 보상 아이템 4종 등록 + 기존 무기·장신구 표에 합류 ─────────────────
//   StartupEvents.registry 콜백은 모든 startup 스크립트가 로드된 뒤 실행되므로
//   이 시점에는 global.RpgCustomWeapons · global.RpgAccessory 가 이미 만들어져 있다.
;(function () {
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  if (!S) return
  var TAG = '[균사체포자군주] '
  if (typeof StartupEvents === 'undefined' || !StartupEvents || typeof StartupEvents.registry !== 'function') return

  function addUnique(arr, v) {
    if (!arr) return
    if (arr.indexOf(v) < 0) arr.push(v)
  }
  try {
    StartupEvents.registry('item', function (event) {
      var A = (typeof global !== 'undefined' && global) ? global.RpgAccessory : null
      var CW = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
      var ok = 0
      var fails = []
      // 1) 장신구 표 합류 — 반지 · 목걸이
      try {
        if (A && A.ITEMS && A.BY_ID && A.BY_BASE) {
          var accList = [S.ITEMS.ring, S.ITEMS.necklace]
          for (var ai = 0; ai < accList.length; ai++) {
            var acc = accList[ai]
            if (!A.BY_ID[acc.id]) {
              A.ITEMS.push(acc)
              A.BY_ID[acc.id] = acc
              A.BY_BASE[acc.base] = acc
            }
          }
        }
      } catch (eAcc) { fails.push('accessory_table: ' + eAcc) }
      // 2) 커스텀 무기 표 합류 — 균사왕의 도끼창 (전사 전용)
      try {
        if (CW && CW.WEAPONS && CW.BY_ID && CW.BY_BASE) {
          var w = S.ITEMS.weapon
          if (!CW.BY_ID[w.id]) {
            CW.WEAPONS.push(w)
            CW.BY_ID[w.id] = w
            CW.BY_BASE[w.base] = w
          }
        }
      } catch (eW) { fails.push('weapon_table: ' + eW) }

      // 3) 아이템 등록 — kubejs:spore_core (재료)
      try {
        var core = S.ITEMS.core
        var bc = event.create(core.base)
        try { bc.displayName(Text.of(core.name)) } catch (eC1) { try { bc.displayName(core.name) } catch (eC2) {} }
        try { bc.maxStackSize(core.stack) } catch (eC3) {}
        try { bc.rarity(core.rarity) } catch (eC4) {}
        try { bc.tooltip(Text.of(core.tip)) } catch (eC5) { try { bc.tooltip(core.tip) } catch (eC6) {} }
        ok++
      } catch (eCore) { fails.push('spore_core: ' + eCore) }

      // 4) 무기 — 도끼창(sword 빌더 · 공격력 기준 = atk - 3)
      try {
        var wp = S.ITEMS.weapon
        var bw = event.create(wp.base, 'sword')
        try { bw.attackDamageBaseline(Math.round((wp.atk - 3) * 100) / 100) } catch (eW1) {}
        try { bw.speedBaseline(Math.round((wp.spd - 4) * 100) / 100) } catch (eW2) {}
        try { bw.maxDamage(wp.dur) } catch (eW3) {}
        try { bw.displayName(Text.of(wp.name)) } catch (eW4) { try { bw.displayName(wp.name) } catch (eW5) {} }
        try { bw.maxStackSize(1) } catch (eW6) {}
        try { bw.rarity(wp.rarity) } catch (eW7) {}
        try { bw.tooltip(Text.of(wp.tip)) } catch (eW8) { try { bw.tooltip(wp.tip) } catch (eW9) {} }
        ok++
      } catch (eWeapon) { fails.push('mycelia_halberd: ' + eWeapon) }

      // 5) 장신구 2종 — 툴팁은 RpgAccessory.tooltipText 로 만든다(표에 합류된 뒤)
      var accItems = [S.ITEMS.ring, S.ITEMS.necklace]
      for (var k = 0; k < accItems.length; k++) {
        var it = accItems[k]
        try {
          var ba = event.create(it.base)
          try { ba.displayName(Text.of(it.name)) } catch (eA1) { try { ba.displayName(it.name) } catch (eA2) {} }
          try { ba.maxStackSize(1) } catch (eA3) {}
          try { ba.rarity(it.tier) } catch (eA4) {}
          var tip = ''
          try { if (A && typeof A.tooltipText === 'function') tip = String(A.tooltipText(it.id)) } catch (eTip) { tip = '' }
          if (!tip) tip = it.flavor
          try { ba.tooltip(Text.of(tip)) } catch (eA5) { try { ba.tooltip(tip) } catch (eA6) {} }
          ok++
        } catch (eAccItem) { fails.push(it.base + ': ' + eAccItem) }
      }
      console.info(TAG + '보상 아이템 ' + ok + '/4종 등록' +
        (fails.length ? ' / 실패: ' + fails.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + '아이템 등록 이벤트 실패: ' + eReg)
  }
})()
