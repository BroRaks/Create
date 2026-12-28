// kubejs/startup_scripts/RpgBossVoid_Shared_v1.js
// 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 — 서버/클라 공용 정의 (2026-12-28)
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · Bosses of Mass Destruction 1.3.3 의 식물 보스 bosses_of_mass_destruction:void_blossom 을
//     RRPG 보스 전용 차원(kubejs:rrpg_boss)의 전용 아레나 「공허의 꽃 동굴」(0,64,-800 · 전투 r32)에 연결한다.
//     아레나(2026-12-28 v2)는 BOMD 원본 void_blossom 동굴(VoidBlossomCavernPieceGenerator)을 약 1.42~1.5배
//     넓혀 이식한 deepslate 타원 공동 — 이끼 바닥·천장, 자수정/백철석/매끄러운현무암 결정 가시, 포자꽃·발광 덩굴.
//   · 원본 BOMD 공격 패턴(가시 솟구침 · 가시 파도 3중 링 · 포자탄 → 포자 지대 · 꽃잎 칼날)은 그대로 두고,
//     RaksFx(raks_mobs 모드)의 고대비 3D 텔레그래프(2중 황금 테두리 + 노랑→주황→빨강 게이지)와
//     굵은 수직 빛기둥(보라 광휘 + 황금 + 백열 코어)을 원본 타이밍에 맞춰 겹쳐 그린다.
//   · 원본의 '회복 패턴'(꽃봉오리 void_blossom 블록 회복 + 전투 외 CappedHeal)은 완전히 제거·차단하고,
//     그 자리에 레퍼런스 영상 스타일의 「공허 연속 포격」 패턴(황금 사각 타일 + 수직 빔 낙하)을 넣는다.
//     · HP 75%: 연속 포격 (조준 2 + 광역 6 = 8발)
//     · HP 50%: 2페이즈 진입 + 연속 포격 (조준 3 + 광역 9 = 12발)
//     · HP 25%: 연속 포격 (조준 5 + 광역 9 = 14발)
//     · 2페이즈 유지 중 17초마다 연속 포격 14발
//   · 난이도: 쉬움(easy) · 보통(normal) · 어려움(hard) · 기본값 「쉬움」 (기존 보스 던전 흐름과 동일)
//   · 채널: rpg:boss_void (서버 → 클라: 페이즈·배너·텔레그래프·포격 HUD·흔들림)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0.
global.RpgBossVoid = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg_boss'        // 보스 전용 차원 (기존 균사체/드래곤 아레나와 같은 차원)
  var PAD_DIM = 'kubejs:rrpg'          // 입구 제단이 있는 모험 월드(시작의 섬 4구역 늪지 · 기존 보스 포탈 옆)

  // ── 채널 ────────────────────────────────────────────────────────
  var CH = {
    FX: 'rpg:boss_void'                // 서버 → 클라
  }

  // ── 보스 스펙 ───────────────────────────────────────────────────
  //   원본 BOMD 기본값: HP 350 · 방어 4 · 공격 12 · 넉백 저항 10 · 경험치 1000
  //   → Lv.20 초반 보스(균사체 포자 군주 16,000 HP · 4구역 늪지 후반 보스)보다 가벼운 첫 Lv.20 관문으로 튜닝.
  //   · 실제 최대 체력은 엔티티 MAX_HEALTH 속성(raks_mobs 가 상한 1,000,000 으로 확장)에 직접 준다.
  //   · 처치 경험치는 RpgLevel(rrpg_boss 태그 · 레벨 20 · kind boss)이 자동 지급 (2,640).
  var BOSS = {
    id: 'bosses_of_mass_destruction:void_blossom',
    name: '공허의 꽃',
    en: 'Void Blossom',
    tag: 'rrpg_boss',
    tagBoss: 'rrpg_boss_void',
    level: 20,
    zone: 0,
    kind: 'boss',
    hp: 9000,
    attack: 12,
    armor: 4,
    knockbackResist: 10.0,
    followRange: 64,
    exp: 2640,
    phase2Ratio: 0.5,
    timeLimitTicks: 6 * 60 * 20,        // 제한 시간 6분
    cooldownTicks: 60 * 20,            // 처치·전멸·시간 초과 뒤 60초 리셋
    firstKillKey: 'rrpg_boss_void_first_kill',
    arenaKey: 'rrpg_boss_void_arena_v2',
    padKey: 'rrpg_boss_void_pad_v1',
    // BOMD 회복 패턴 흔적 정리 대상 블록 (전부 우리가 제거)
    healBlockId: 'bosses_of_mass_destruction:void_blossom',
    vineWallId: 'bosses_of_mass_destruction:vine_wall'
  }

  // ── 아레나 「공허의 꽃 동굴」 — kubejs:rrpg_boss (0,64,-800) · 전투 r32 ──
  //   BOMD 1.3.3 원본(코드 생성 동굴): 가로 r≈25.7 · 바닥~천장 19칸 · deepslate · 자수정/백철석/매끄러운현무암 결정 가시 ·
  //   이끼 바닥/천장 · 포자꽃 · 발광 열매 덩굴. → 약 1.42~1.5배 확장: 공동 최대 r≈38.5 · 천장 27칸 · 바닥 r≈34~36.
  //   기존 균사체 아레나: 쉬움(-800,0) · 보통(0,0) · 어려움(+800,0) r38 · 드래곤(0,80,1600) r72
  //   → 공허의 꽃 (0,64,-800) r32 : 보통 아레나와 800블록 · 쉬움과 1131블록 이격 → 시야 32청크 겹침 0.
  var ARENA = {
    x: 0, z: -800, y: 64,             // 바닥 윗면 y=64 (발 y=65)
    r: 32,                            // 전투 반경 32 (지름 65) — 원본 바닥 r≈22.5 대비 1.42×
    outerR: 38.6,                     // 공동(空洞) 최대 반경 (적도 AY+8) — 원본 25.7 대비 1.5×
    clearR: 48,                       // forceload 반경 (암반 외곽 45 + 여유)
    spawn: { dx: 0, dz: 0 },          // 보스 출현 = 정중앙
    entry: { dx: 0, dz: 20 },         // 입장 지점 (남쪽 → 중앙을 바라봄 · yaw 180)
    exit: { dx: 0, dz: 26, r: 2.4 },  // 퇴장 포탈 (밟거나 우클릭 → 입장했던 자리로 복귀)
    wallR: 32,                        // 낙사 방지 배리어 링 반경 (전투 반경과 동일)
    wallBand: 0.8,
    wallBarrierFrom: 1,               // 배리어: AY+1 ~ AY+10 (점프로 못 넘게)
    wallBarrierTo: 10,
    // BOMD VoidBlossomCavernPieceGenerator 이식 파라미터 — 세로 타원 공동 (중심 AY+cy · 가로 a · 세로 b)
    //   lob* = 원본의 5점 메타볼·노이즈가 만드는 미세한 굴곡을 각도 3중 사인으로 재현 (울퉁불퉁한 동굴 실루엣)
    cav: {
      a: 37.5, b: 20.0, cy: 8.0,
      shell: 5.0, rockR: 42.5, rockB: 25.0, rockPad: 1,
      slabR: 45, slab: 4, topScan: 28,
      lob1: 0.018, lob2: 0.012, lob3: 0.007,
      spikeCount: 12, spikeOffsetRad: 0.2, spikeGapRad: 0.18
    }
  }

  // ── 입구 제단 (시작의 섬 4구역 늪지 · 기존 균사체 보스 포탈 서쪽 13블록 — 내륙 방향) ──
  //   기존 보스 포탈(500,38)에서 서쪽 -13 → (487,38). 서버가 지표를 찾아 그 자리에 자수정·발광석 제단을 만든다.
  var PAD_REL = { dx: -13, dz: 0 }
  var PAD = { x: 487, z: 38, r: 3.2, enterTicks: 10 }

  // ── 파티원 수별 난이도 스케일링 (균사체 보스와 같은 식) ────────────
  //   HP  : 1명 1.00 · 2명 1.45 · 3명 1.85 · 4명 2.25 · 5명+ 1+(n-1)×0.40 (상한 3.00)
  //   ATK : 1명 1.00 · 2명 1.10 · 3명 1.20 · 4명 1.30 · 5명+ 1+(n-1)×0.10 (상한 1.60)
  var PARTY_SCALE = {
    hp: [1.00, 1.45, 1.85, 2.25], hpPerExtra: 0.40, hpMax: 3.00,
    atk: [1.00, 1.10, 1.20, 1.30], atkPerExtra: 0.10, atkMax: 1.60,
    formulaFrom: 5
  }
  function partyMult(arr, perExtra, cap, n) {
    var k = Math.floor(Number(n) || 0)
    if (k < 1) k = 1
    var v = 0
    if (k < PARTY_SCALE.formulaFrom) v = Number(arr[k - 1])
    else v = 1 + (k - 1) * Number(perExtra)
    if (!(v > 0)) v = 1
    var capV = Number(cap)
    if (capV > 0 && v > capV) v = capV
    return Math.round(v * 100) / 100
  }
  function partyHpMult(n) { return partyMult(PARTY_SCALE.hp, PARTY_SCALE.hpPerExtra, PARTY_SCALE.hpMax, n) }
  function partyAtkMult(n) { return partyMult(PARTY_SCALE.atk, PARTY_SCALE.atkPerExtra, PARTY_SCALE.atkMax, n) }

  // ── 연속 포격(회복 패턴 대체) · 원본 공격 예고 설정 ───────────────
  //   telegraphTicks = 타일이 깔리기 시작해 빔이 꽂히기까지의 판정 틱 수
  //   lockTicks = 착탄 직전 위치 고정(추적 중단) 틱
  var BARRAGE = {
    // 1페이즈 75% — 여유 템포 (1.5초 예고)
    p75: {
      id: 'p75', phase: 1, title: '공허 연속 포격',
      aimed: 2, area: 6, telegraphTicks: 30, lockTicks: 10,
      aimStep: 5, areaStep: 3, areaMinTicks: 28, areaMaxTicks: 36,
      aimHalf: 2, areaHalfMin: 1.5, areaHalfMax: 2.5,
      aimDamage: 10, areaDamage: 8
    },
    // 2페이즈 진입(50%) — 12발
    p50: {
      id: 'p50', phase: 2, title: '2페이즈 · 공허 연속 포격',
      aimed: 3, area: 9, telegraphTicks: 28, lockTicks: 10,
      aimStep: 4, areaStep: 3, areaMinTicks: 26, areaMaxTicks: 34,
      aimHalf: 2, areaHalfMin: 1.5, areaHalfMax: 2.5,
      aimDamage: 11, areaDamage: 9
    },
    // 2페이즈 유지 중 주기 포격 — 14발 (레퍼런스 영상: 발사 n/14 · 조준 n/5 · 광역 n/9)
    p2: {
      id: 'p2', phase: 2, title: '공허 연속 포격',
      aimed: 5, area: 9, telegraphTicks: 28, lockTicks: 9,
      aimStep: 3, areaStep: 2, areaMinTicks: 26, areaMaxTicks: 34,
      aimHalf: 2, areaHalfMin: 1.5, areaHalfMax: 2.5,
      aimDamage: 12, areaDamage: 10, cdTicks: 340
    },
    // 2페이즈 25% — 14발 강화
    p25: {
      id: 'p25', phase: 2, title: '2페이즈 · 공허 연속 포격',
      aimed: 5, area: 9, telegraphTicks: 26, lockTicks: 8,
      aimStep: 3, areaStep: 2, areaMinTicks: 24, areaMaxTicks: 32,
      aimHalf: 2, areaHalfMin: 1.5, areaHalfMax: 2.5,
      aimDamage: 12, areaDamage: 10
    }
  }

  // 원본 공격 예고 설정 (BOMD 바이트코드에서 확인한 실제 타이밍)
  //   Spike     : hitbox 1 감지 후 +10/+40/+70 틱 위치 확정 → +20 틱 뒤 착탄 (총 +30/+60/+90)
  //   SpikeWave : hitbox 3/4/5 감지 → 반경 7 / 14 / 21 원형 파동, 약 30틱 뒤 착탄
  //   Spore     : hitbox 6 감지 → 조준 표식 → 포자탄 착탄 지점 반경 7 · 30틱 뒤 폭발
  //   Petal     : hitbox 2 감지 → +18/+42/+65 틱 꽃잎 칼날 11발 직선 밴드 (투사체 도달 ≈ 거리/0.9틱)
  var ORIG = {
    spikeRadius: 3.0, spikeDelayTicks: 20, spikeCount: 3, spikeGap: 30, spikeFirstPlace: 10,
    wave: [
      { id: 3, radius: 7, delayTicks: 30, ringTicks: 1400 },
      { id: 4, radius: 14, delayTicks: 29, ringTicks: 1400 },
      { id: 5, radius: 21, delayTicks: 28, ringTicks: 1400 }
    ],
    sporeRadius: 7.5, sporeFuseTicks: 30,
    petalHalfWidth: 1.5, petalHalfLen: 8.0, petalDelays: [18, 42, 65], petalSpeed: 0.9
  }

  // ── 위험 색 ─────────────────────────────────────────────────────
  var COLORS = {
    gold: 0xFFE9A0,
    goldHi: 0xFFF8D2,
    beamGold: 0xFFD45A,
    violet: 0xB36BFF,
    violetHi: 0xE4C6FF,
    white: 0xFFFFFF,
    phase1: 0xC77DFF,
    phase2: 0xFF4D6D
  }

  // ── 난이도 ──────────────────────────────────────────────────────
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DEFAULT_DIFF = 'easy'
  var DIFFS = {
    easy: {
      id: 'easy', name: '쉬움', en: 'Easy',
      levelReq: 15, hp: 5000, attack: 7.5, dmgMult: 0.60, gold: 7000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 4, max: 6, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 1, chance: 0.30 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.20 }
      ]
    },
    normal: {
      id: 'normal', name: '보통', en: 'Normal',
      levelReq: 20, hp: 9000, attack: 12, dmgMult: 1.00, gold: 12000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 8, max: 12, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 2, chance: 0.45 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.25 },
        { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.08 }
      ]
    },
    hard: {
      id: 'hard', name: '어려움', en: 'Hard',
      levelReq: 20, hp: 15000, attack: 16, dmgMult: 1.35, gold: 20000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 12, max: 16, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 3, chance: 0.80 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.50 },
        { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.18 }
      ]
    }
  }
  // 첫 처치 확정 보상 (파티 전원 각자)
  var FIRST_KILL = [
    { id: 'kubejs:enhance_stone', name: '강화석', min: 5, max: 5 },
    { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 2 }
  ]

  // ── 도우미 ──────────────────────────────────────────────────────
  function padSpot() {
    var out = { x: PAD.x, z: PAD.z, r: PAD.r }
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER && global.RRPGWorld.STARTER.bossPad) {
        var bp = global.RRPGWorld.STARTER.bossPad
        out.x = Number(bp.x) + Number(PAD_REL.dx)
        out.z = Number(bp.z) + Number(PAD_REL.dz)
        out.r = PAD.r
      }
    } catch (e) {}
    return out
  }
  function arenaCenter() {
    return { x: ARENA.x, z: ARENA.z, y: ARENA.y, r: ARENA.r }
  }
  function inPad(x, z, extra) {
    var p = padSpot()
    var dx = Number(x) - p.x, dz = Number(z) - p.z
    var rr = p.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inArena(x, z, extra) {
    var dx = Number(x) - ARENA.x, dz = Number(z) - ARENA.z
    var rr = ARENA.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inExit(x, z, extra) {
    var ex = ARENA.x + ARENA.exit.dx, ez = ARENA.z + ARENA.exit.dz
    var dx = Number(x) - ex, dz = Number(z) - ez
    var rr = ARENA.exit.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function normDiff(id) {
    var k = String(id || DEFAULT_DIFF)
    if (k === '쉬움') k = 'easy'
    else if (k === '보통') k = 'normal'
    else if (k === '어려움') k = 'hard'
    if (!DIFFS[k]) k = DEFAULT_DIFF
    return k
  }
  function diffOf(id) { return DIFFS[normDiff(id)] }
  function defaultDiff() { return DEFAULT_DIFF }
  function diffKeys() { return DIFF_ORDER.slice() }
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60)
    var r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    PAD_DIM: PAD_DIM,
    CH: CH,
    BOSS: BOSS,
    ARENA: ARENA,
    PAD: PAD,
    PAD_REL: PAD_REL,
    PARTY_SCALE: PARTY_SCALE,
    BARRAGE: BARRAGE,
    ORIG: ORIG,
    COLORS: COLORS,
    DIFFS: DIFFS,
    DIFF_ORDER: DIFF_ORDER,
    FIRST_KILL: FIRST_KILL,
    padSpot: padSpot,
    arenaCenter: arenaCenter,
    inPad: inPad,
    inArena: inArena,
    inExit: inExit,
    normDiff: normDiff,
    diffOf: diffOf,
    defaultDiff: defaultDiff,
    diffKeys: diffKeys,
    partyHpMult: partyHpMult,
    partyAtkMult: partyAtkMult,
    fmtTime: fmtTime
  }
})()
