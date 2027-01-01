// kubejs/startup_scripts/RpgBossSpore_Shared_v1.js
// 🍄 RRPG 4구역 늪지 보스 「균사체 포자 군주」 — 서버/클라 공용 정의 + 보상 아이템 (1.5.36)
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · 늪지(4구역) 동쪽 해안 보스 텔포진 (500, 38) → 외해 「균사체 심장부」 아레나(원형 r24 · 벽/배리어)로 입장.
//   · 보스: raks_mobs:spore_lord (전용 모드 몹 · GeckoLib 3D 「균사체 공포 기사왕」 · Player 전용 타겟 · MAX_HEALTH 16000)
//       HP 16,000(가상 풀 · 실제 엔티티 1024) · RRPG 방어 쉬움 8 / 보통 12 / 어려움 18 (def/(def+50) 13.8/19.4/26.5%) · 넉백 저항 0.8 · 철 주괴 회복 차단 · 블록 파괴 0
//       태그 rrpg_boss · rrpg_boss_spore · persistentData raks_rpg_mob_level=20 / zone=4 / kind='boss'
//   · 1페이즈(100→50%): 포자 내려찍기 · 균사 뿌리 휩쓸기 · 독포자 탄막
//     광폭화(50%): 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 → 포자 소환 · 균사 지진 · 광역 포자 폭발
//   · 보상 아이템 3종: kubejs:spore_core · kubejs:ring_spore_lord · kubejs:necklace_mycelia
//       (장신구 2종은 RpgAccessory 표에 합류시켜 스탯·장신구 칸이 그대로 인식한다)
//   · 2026-12-24 구형 2D 무기 완전 삭제: 보스 보상 무기 kubejs:mycelia_halberd(균사왕의 도끼창)를
//     보상 표·등록에서 제거했다(형락님 지시 — 3D 무기 5종만 유지).
//   · 채널: rpg:boss_spore (서버 → 클라: 페이즈·경고·승리·전멸·퇴장 배너/비네트)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0.
global.RpgBossSpore = (function () {
  var VERSION = 2
  // 2026-12-24 v2: 보스 전용 차원 kubejs:rrpg_boss 신설 · 아레나 r=38 (0,64,0) · 「보스 던전」 입장 UI ·
  //                 난이도 보통/어려움 · 입장료(자체 지갑) · 1파티 독점 락 · 독자 3D 장판/포탈.
  var DIM = 'kubejs:rrpg_boss'      // 보스 전용 차원 (보이드 평지 · 어두운 늪지 보라 안개 · 고정 하늘)
  var PAD_DIM = 'kubejs:rrpg'        // 늪지 보스 입구 포탈이 있는 모험 월드

  // ── 채널 ────────────────────────────────────────────────────────
  var CH = {
    FX: 'rpg:boss_spore',            // 서버 → 클라 { act, title, sub, color, phase, ... }
    UI: 'rpg:boss_dungeon',          // 서버 → 클라 「보스 던전」 UI 상태
    UI_ACT: 'rpg:boss_dungeon_act'   // 클라 → 서버 { act: 'enter'|'close'|'refresh', diff }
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
    armor: 8,                  // 기본값(쉬움) — 실제 적용은 DUNGEON.diffs[diff].armor (2027-01-01)
    knockbackResist: 1.0,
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
    // v4 = 2026-12-24 중앙 균사 심장(마그마 단상) 제거 · 정중앙 스폰 · 난이도별 독립 아레나(easy -800,0 · normal 0,0 · hard +800,0)
    arenaKey: 'rrpg_boss_spore_arena_v4'   // normal 외 난이도는 '_easy' / '_hard' 접미사 키를 따로 쓴다(S.arenaKeyOf(diff))
  }

  // ── 늪지 보스 텔포진 (RRPG_World_Shared STARTER.bossPad 와 같은 값) ──
  var PAD = { x: 500, z: 38, r: 4.5, enterTicks: 10 }   // 0.5초 서 있으면 입장

  // ── 아레나 「균사체 심장부」 — 보스 전용 차원 kubejs:rrpg_boss 의 (0,64,0) ──
  //   2026-12-24 확장: 반경 24(외해 rrpg) → 38 (지름 77 · 넉넉히 구르고 피하는 레이드 광장)
  //   거대 버섯 · 장식 기둥은 전부 최외곽 테두리(r≥35) — 중앙 카메라 시야 비움.
  var ARENA = {
    x: 0, z: 0, y: 64,              // 바닥 윗면 y=64 (발 y=65)
    r: 38,                          // 균사체 바닥 반경 38 (지름 77)
    outerR: 39.8,                   // 테두리 포함 외곽 반경
    clearR: 44,                     // forceload 범위
    spawn: { dx: 0, dz: 0 },        // ★보스 출현 위치 = 아레나 정중앙 (구: 중앙 심장 남쪽 +9 → 2026-12-24 정중앙)
    easyOffsetX: -800,              // 쉬움 아레나 중심 = normal + (-800, 0) — 어려움(+800) · 드래곤(0,80,1600)과 완전 비충돌
    hardOffsetX: 800,               // 어려움 아레나 중심 = normal + (800, 0) — 같은 차원 안에서 시야(32청크)가 절대 닿지 않는다
    entry: { dx: 0, dz: 24 },       // 입장 지점 (남쪽 → 중앙을 바라봄)
    exit: { dx: 0, dz: 31, r: 2.4 },// 퇴장 포탈 (밟거나 우클릭 → 입장했던 자리로 복귀 · 벽 안쪽)
    heartR: 1.5,                    // (구) 중앙 균사 심장 반경 — v4 부터 심장 없음(평평한 바닥)
    mushroomCount: 10,
    mushroomRMin: 35.5,             // 최외곽 테두리 거대 버섯 배치 반경 (r≥35 · 중앙 동선 비움)
    mushroomRMax: 36.6,
    pillarCount: 6,                 // 최외곽 장식 기둥 (r≥35)
    pillarRMin: 35.4,
    pillarRMax: 36.4,
    wallR: 38,                      // 낙사 방지 벽/배리어 링 반경
    wallBand: 0.8,                  // 링 셀 판정 두께 (원주 360° 빈틈 없도록)
    wallBaseY: 1,                   // 아랫단 석재 테두리: AY+1
    wallBarrierFrom: 2,             // 윗단 배리어: AY+2 ~ AY+7
    wallBarrierTo: 7,
    curbR: 1.0,                     // 바깥쪽 2칸 석재 커브 (wallR+0.8 ~ wallR+1.8)
    floorRingA: 26.0,               // 외곽 표식 deepslate_tiles 링 안쪽 반경
    floorRingB: 12.0                // 중앙 진홍 링 안쪽 반경
  }

  // ── 패턴 정의 ───────────────────────────────────────────────────
  //   cd = 재사용 대기(틱) · telegraph = 예고(틱) · 대미지/반경은 설계 시트 값.
  //   2026-12-24 회피 타이밍: 모든 패턴 예고 30틱(1.5초) 이상 · 지진 파동 간격도 30틱(1.5초) — 즉발/0.5초 미만 없음.
  var PAT = {
    slam: {
      id: 'slam', name: '포자 내려찍기', phase: 1, cdTicks: 140, telegraph: 30,
      radius: 5.0, damage: 10, knockUp: 1.2
    },
    sweep: {
      id: 'sweep', name: '균사 뿌리 휩쓸기', phase: 1, cdTicks: 180, telegraph: 30,
      range: 10.5, halfAngleDeg: 60, damage: 8, knock: 2.2, slowTicks: 40
    },
    barrage: {
      id: 'barrage', name: '독포자 탄막', phase: 1, cdTicks: 220, telegraph: 30,
      waves: 3, waveGap: 10, perWave: 14, spreadStepDeg: 360 / 14, waveRotDeg: 360 / 14 / 2,
      damage: 5, speedPerTick: 15 / 20, range: 16, hitR: 1.0, poisonTicks: 60
    },
    summon: {
      // 2026-12-23 밸런스: 소환 쿨 500 → 760틱(38초, 2페이즈 쿨감 예외) · 동시 유지 상한 4 → 3마리
      id: 'summon', name: '포자 소환', phase: 2, cdTicks: 760, telegraph: 30,
      maxAdds: 3, redSporelings: 2, zombies: 1, addLevel: 18, addHp: 60, addAtk: 5
    },
    quake: {
      // 반경 38 아레나에 맞춰 비례 확장(×1.583): 3.4~6.4 → 5.4~10.1 · 8.8~11.8 → 13.9~18.7 · 14.2~17.2 → 22.5~27.2
      id: 'quake', name: '균사 지진', phase: 2, cdTicks: 280, telegraph: 30, waveGap: 30,
      rings: [[5.4, 10.1], [13.9, 18.7], [22.5, 27.2]], thickness: 4.2,
      damage: 9, slowTicks: 40
    },
    nova: {
      // 전장(반경 38) 전체 위험 · 청록 안전 구역 3곳 r3.8 (링 반경 21.4 → 중심 간 37.1블록 · 안쪽 17.6 < 38)
      id: 'nova', name: '광역 포자 폭발', phase: 2, cdTicks: 600, telegraph: 50,
      safeCount: 3, safeR: 3.8, safeRingR: 21.4, damage: 14, poisonTicks: 100
    },
    volley: {
      // 2026-12-24 2페이즈 신규 「연속 포자 포격 (Volley Barrage)」 — 고대비 채워지는 바닥 장판 + 하늘 궤적.
      //   보통: 총 12발 (조준 5 + 광역 7) · 예고 1.6초(조준) / 1.5~1.9초(광역) · 착탄 0.7초(14틱) 전 위치 고정
      //   조준: aimDelayStep 마다 1발씩 발사 → aimTelegraph 동안 타일이 대상 추적 → 착탄 14틱 전 고정
      //   광역: areaDelayStep 마다 1발씩 시차 발사 → 아레나 곳곳에 areaTelegraphMin~Max 사이 시차 착탄
      id: 'volley', name: '연속 포자 포격', phase: 2, cdTicks: 440, telegraph: 32,
      aimedCount: 5, areaCount: 7,
      aimTelegraph: 32, aimLockTicks: 14, aimDelayStep: 4,
      areaTelegraphMin: 30, areaTelegraphMax: 38, areaDelayStep: 3,
      aimRadius: 3.2, areaRadius: 3.6,
      aimDamage: 12, areaDamage: 10, poisonTicks: 40, poisonAmp: 0,
      skyHeight: 16, skyTiltMin: 2.2, skyTiltMax: 4.2
    }
  }
  // 동시 사용 우선순위: 광역 폭발 > 연속 포격 > 지진 > 소환 > 내려찍기 > 휩쓸기 > 탄막
  var PRIORITY_P1 = ['slam', 'sweep', 'barrage']
  var PRIORITY_P2 = ['nova', 'volley', 'quake', 'summon', 'slam', 'sweep', 'barrage']
  var PHASE2_CD_MULT = 0.9           // 2페이즈 쿨 10% 단축 (회피 리듬 유지 — 과도한 가속 금지)

  // ── 어려움 전용 패턴 훅 ─────────────────────────────────────────
  //   hard 전투이고 이 표에 해당 패턴이 있으면 PAT 보다 먼저 쓴다(빠진 키는 PAT 로 폴백).
  //   2026-12-24: 연속 포자 포격 — 어려움은 총 16발(조준 7 + 광역 9) · 예고 1.2~1.6초 · 착탄 간격 더 촘촘.
  var PAT_HARD = {
    volley: {
      id: 'volley', name: '연속 포자 포격', phase: 2, cdTicks: 380, telegraph: 28,
      aimedCount: 7, areaCount: 9,
      aimTelegraph: 28, aimLockTicks: 14, aimDelayStep: 3,
      areaTelegraphMin: 24, areaTelegraphMax: 32, areaDelayStep: 3,
      aimRadius: 3.2, areaRadius: 3.6,
      aimDamage: 12, areaDamage: 10, poisonTicks: 40, poisonAmp: 0,
      skyHeight: 16, skyTiltMin: 2.2, skyTiltMax: 4.2
    }
  }

  // ── 쉬움 전용 패턴 훅 ─────────────────────────────────────────
  //   2026-12-24 3단계 난이도: 쉬움(easy)은 모든 패턴 예고(telegraph · waveGap)를 ×1.30 여유롭게 늘리고,
  //   2페이즈 「연속 포자 포격」은 총 7발(조준 3 + 광역 4) · 예고 ×1.30 · 발사 시차도 더 넉넉하다.
  //   · PAT_EASY 에 직접 적은 패턴(volley)은 그 값 그대로, 나머지 패턴은 EASY_TELEGRAPH_MULT 를 곱한다.
  //   · 초보·솔플이 장판 회피와 패링 손맛을 익히기 위한 난이도.
  var EASY_TELEGRAPH_MULT = 1.3
  var PAT_EASY = {
    volley: {
      id: 'volley', name: '연속 포자 포격', phase: 2, cdTicks: 460, telegraph: 42,
      aimedCount: 3, areaCount: 4,
      aimTelegraph: 42, aimLockTicks: 14, aimDelayStep: 5,
      areaTelegraphMin: 39, areaTelegraphMax: 49, areaDelayStep: 4,
      aimRadius: 3.2, areaRadius: 3.6,
      aimDamage: 12, areaDamage: 10, poisonTicks: 40, poisonAmp: 0,
      skyHeight: 16, skyTiltMin: 2.2, skyTiltMax: 4.2
    }
  }

  // ── 파티클 색 (RGB 0~1) ─────────────────────────────────────────
  var COLORS = {
    p1a: [0.62, 0.36, 0.98],         // 1페이즈 보라 (페이즈 전환 연출)
    p1b: [0.86, 0.68, 1.0],
    p2a: [1.0, 0.18, 0.38],          // 2페이즈 진홍 (페이즈 전환 연출)
    p2b: [1.0, 0.30, 0.86],          // 네온 마젠타
    safe: [0.20, 0.95, 0.90],        // 청록 안전 구역
    safeEdge: [0.65, 1.0, 0.98]
  }

  // ── 고대비 장판 색상 (2026-12-24) ─────────────────────────────
  //   어두운 아레나에서 패턴 종류를 "한눈에" 읽게 하는 색 구분:
  //     melee — 일반/근접 찍기(내려찍기 · 휩쓸기 · 지진 · 소환 · 탄막): 선명한 주황/빨강
  //     aim   — 조준 포격(유저 추적 → 착탄 0.7초 전 고정): 밝은 진홍 + 황금 링(accent)
  //     area  — 광역 포자 장판(광역 포자 폭발 · 연속 포격 광역): 네온 보라/마젠타
  //     safe  — 청록 안전 구역(기존 유지)
  var TELE = {
    melee: 0xFF5A1E, meleeAccent: 0xFFC24A,
    aim: 0xF22D4E, aimAccent: 0xFFE07A,
    area: 0xCC44FF, areaAccent: 0xFF8AF0,
    safe: 0x35F2E6, safeAccent: 0xB8FFFA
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
      { id: 'kubejs:ring_spore_lord', min: 1, max: 1, chance: 0.12 },
      { id: 'kubejs:necklace_mycelia', min: 1, max: 1, chance: 0.20 }
    ],
    // 첫 처치 확정 보상 (파티 전원 각자) — 포자 코어 2 (2026-12-24 구형 2D 무기 삭제로 균사왕의 도끼창 제거)
    firstKill: [
      { id: 'kubejs:spore_core', min: 2, max: 2 }
    ]
  }

  // ── 보상 아이템 정의 ────────────────────────────────────────────
  //   ring/necklace : RpgAccessory 표에 합류 (curios:ring / curios:necklace 칸)
  //   (2026-12-24 구형 2D 무기 삭제 — weapon 항목 mycelia_halberd 제거)
  var ITEMS = {
    core: {
      id: 'kubejs:spore_core', base: 'spore_core', name: '균사체 포자 코어', en: 'Mycelial Spore Core',
      rarity: 'rare', stack: 64,
      tip: '균사체 포자 군주의 몸속에서 떨어진 발광 포자 핵.\n강화석 5개 / 마력 결정 1개로 쓰이는 보스 재료.'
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

  // ── 「보스 던전」 입장 UI · 난이도 · 입장료 · 일일 횟수 ────────────
  //   UI(보스 던전)는 늪지 입구 포탈(500,38) 밟기/우클릭 또는 /RRPG보스 로 열린다.
  //   입장하기 → 좌표 저장 → 입장료 차감(자체 지갑 RaksWallet) → kubejs:rrpg_boss (0,64,0) 아레나.
  var DUNGEON = {
    title: '보스 던전',
    bossName: '균사체 공포 기사왕',
    bossSub: '균사체 심장부',
    bossKey: 'spore_lord',
    levelReq: 20,
    dailyLimit: 2,                   // 하루(Asia/Seoul 날짜) 입장 가능 횟수 — 난이도 합산
    returnDelayTicks: 80,            // 승리 후 복귀까지 4초
    defaultDiff: 'easy',             // 2026-12-24 3단계 난이도 — 명령어·UI 기본값은 「쉬움」
    diffOrder: ['easy', 'normal', 'hard'],
    diffs: {
      // ── 쉬움 — 2026-12-24 신규. 보통의 HP ×0.55(1인 8,800) · 피해 ×0.60 · 예고 ×1.30 여유 · 입장료 무료(0원) · 입장 레벨 15
      easy: {
        id: 'easy', name: '쉬움', en: 'Easy',
        fee: 0, hpMult: 0.55, dmgMult: 0.60, rewardMult: 0.7,
        levelReq: 15, armor: 8,        // RRPG 방어 8 → 13.8% 경감 (def/(def+50))
        minPower: 3500, recPower: 4500,
        hp: 8800, exp: 1980,
        rewards: [
          { id: 'kubejs:spore_core', name: '균사체 포자 코어', min: 1, max: 1, chance: 1.0 },
          { id: 'kubejs:enhance_stone', name: '강화석', min: 5, max: 8, chance: 1.0 },
          { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 1, chance: 0.35 },
          { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.20 },
          { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.05 },
          { id: 'kubejs:ring_spore_lord', name: '포자군주의 인장', min: 1, max: 1, chance: 0.06 },
          { id: 'kubejs:necklace_mycelia', name: '균사핵 목걸이', min: 1, max: 1, chance: 0.10 }
        ]
      },
      normal: {
        levelReq: 20,
        id: 'normal', name: '보통', en: 'Normal',
        fee: 31000, hpMult: 1.0, dmgMult: 1.0, rewardMult: 1.0, armor: 12,   // RRPG 방어 12 → 19.4% 경감
        minPower: 5000, recPower: 6500,
        hp: 16000, exp: 2640,
        rewards: [
          { id: 'kubejs:spore_core', name: '균사체 포자 코어', min: 1, max: 2, chance: 1.0 },
          { id: 'kubejs:enhance_stone', name: '강화석', min: 8, max: 12, chance: 1.0 },
          { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 2, chance: 0.50 },
          { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.30 },
          { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.10 },
          { id: 'kubejs:ring_spore_lord', name: '포자군주의 인장', min: 1, max: 1, chance: 0.12 },
          { id: 'kubejs:necklace_mycelia', name: '균사핵 목걸이', min: 1, max: 1, chance: 0.20 }
        ]
      },
      hard: {
        id: 'hard', name: '어려움', en: 'Hard',
        levelReq: 20, armor: 18,       // RRPG 방어 18 → 26.5% 경감
        fee: 45000, hpMult: 1.75, dmgMult: 1.35, rewardMult: 1.6,
        minPower: 7500, recPower: 9000,
        hp: 28000, exp: 3960,
        rewards: [
          { id: 'kubejs:spore_core', name: '균사체 포자 코어', min: 2, max: 4, chance: 1.0 },
          { id: 'kubejs:enhance_stone', name: '강화석', min: 12, max: 18, chance: 1.0 },
          { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 3, chance: 1.0 },
          { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 2, chance: 0.55 },
          { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.25 },
          { id: 'kubejs:ring_spore_lord', name: '포자군주의 인장', min: 1, max: 1, chance: 0.25 },
          { id: 'kubejs:necklace_mycelia', name: '균사핵 목걸이', min: 1, max: 1, chance: 0.35 }
        ]
      }
    },
    // 전투력 = 공격력 × 280 + 방어력 × 90 + 레벨 × 60 (+ 스탯 보너스) (반올림)
    powerW: { atk: 280, def: 90, lvl: 60 },
    // 스탯 보너스 가중치 (2026-12-24 2차 · 직업별 스탯) — 실효 스탯 효과 1당 전투력
    //   공격력·방어력 스탯 몫은 이미 atk×280 · def×90 에 들어가므로,
    //   여기서는 그 밖의 스탯 효과(체력·공속·치명·쿨감·캐스팅·마나)만 전투력으로 환산한다.
    statW: { hp: 5, aspd: 1000, crit: 1000, critDmg: 500, cdr: 1000, cast: 500, manaMax: 1, manaRegen: 10 }
  }

  // ── 파티원 수별 난이도 스케일링 (2026-12-24) ─────────────────────
  //   형락님: "파티원 1명씩 늘어날때마다 난이도 약간씩 증가좀"
  //   입장 확정(전투 시작) 시점의 실제 입장 파티원 수 n 으로
  //   난이도 기본치(def.hp · def.dmgMult)에 아래 배율을 곱한다. 1명은 ×1.00 이라 기존 솔플 수치 그대로다.
  //   · HP : 1명 1.00 · 2명 1.45 · 3명 1.85 · 4명 2.25 · 5명+ = 1 + (n-1)×0.40 (상한 ×3.00)
  //   · ATK: 1명 1.00 · 2명 1.10 · 3명 1.20 · 4명 1.30 · 5명+ = 1 + (n-1)×0.10 (상한 ×1.60)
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

  // ── 독자 3D 포탈/장판 (raks_mobs 모드 클라 렌더러) ───────────────
  //   텍스처: assets/raks_mobs/textures/fx/*.png
  var FX = {
    MOD_CLASS: 'com.raks.mobs.client.fx.RaksFx',
    TEX_PORTAL: 'raks_mobs:textures/fx/portal_vortex.png',
    TEX_CIRCLE: 'raks_mobs:textures/fx/telegraph_circle.png',
    TEX_RING: 'raks_mobs:textures/fx/telegraph_ring.png',
    TEX_CONE: 'raks_mobs:textures/fx/telegraph_cone.png',
    TEX_LINE: 'raks_mobs:textures/fx/telegraph_line.png',
    TEX_SHOCK: 'raks_mobs:textures/fx/impact_shockwave.png',
    // 늪지 보스 입구 포탈(pad) — 바닥 마법진 반경 · 세로 소용돌이 높이
    padPortal: { r: 2.6, h: 4.4 },
    exitPortal: { r: 2.2, h: 3.8 }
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
  function arenaCenter(diffId) {
    // 보스 전용 차원은 지표 기준 높이를 따로 두지 않는다 — 항상 ARENA.y (64).
    // ★ 난이도별 독립 아레나: easy = (-800,64,0) · normal = (0,64,0) · hard = (+800,64,0) — 같은 차원, 시야가 겹치지 않는다.
    var key = String(diffId || 'normal')
    var off = 0
    if (key === 'hard') off = Number(ARENA.hardOffsetX || 800)
    else if (key === 'easy') off = Number(ARENA.easyOffsetX === undefined ? -800 : ARENA.easyOffsetX)
    return { x: ARENA.x + off, z: ARENA.z, y: ARENA.y, r: ARENA.r, diff: key }
  }
  function arenaKeyOf(diffId) {
    var key = String(diffId || 'normal')
    if (key === 'normal' || !key) return BOSS.arenaKey
    return BOSS.arenaKey + '_' + key
  }
  function diffKeys() { return DUNGEON.diffOrder.slice() }
  function defaultDiff() { return String(DUNGEON.defaultDiff || 'easy') }
  function diffOf(id) {
    var d = DUNGEON.diffs[String(id || '')]
    return d || DUNGEON.diffs.normal
  }
  function diffLevelReq(id) {
    var d = diffOf(id)
    var v = Number(d && d.levelReq)
    return (v > 0) ? v : Number(DUNGEON.levelReq) || 20
  }
  // ── 전투력 (2026-12-24 2차 — 직업별 스탯 반영) ───────────────────
  //   전투력 = 공격력 × 280 + 방어력 × 90 + 레벨 × 60 + 스탯 보너스
  //   · 공격력·방어력에는 장비와 스탯 공격/방어 몫이 이미 얹혀 있다 (스탯 방어력은 RpgGearStats 가 합산)
  //   · 스탯 보너스 = RpgLevel.statEffects 로 나온 체력·공속·치명·쿨감·캐스팅·마나 효과 × statW
  //   · 보스 던전 '내 전투력'(서버 myPowerOf)과 능력치 창(Menu_Client combatPowerOf)이 같은 함수를 쓴다
  function statEffectsFor(jobId, stats, level) {
    var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
    if (R && typeof R.statEffects === 'function') {
      try {
        var s = stats || {}
        return R.statEffects(jobId, s, level)
      } catch (e0) {}
    }
    return { atk: 0, hp: 0, def: 0, aspd: 0, crit: 0, critDmg: 0, cdr: 0, cast: 0, manaMax: 0, manaRegen: 0 }
  }
  // stats: { str, vit, agi, luk } — 직업별 스탯 효과 중 공격력·방어력 밖의 몫을 전투력으로
  function statPower(jobId, stats, level) {
    var e = statEffectsFor(jobId, stats, level)
    var w = DUNGEON.statW
    var v = e.hp * w.hp + e.aspd * w.aspd + e.crit * w.crit + e.critDmg * w.critDmg +
      e.cdr * w.cdr + e.cast * w.cast + e.manaMax * w.manaMax + e.manaRegen * w.manaRegen
    if (!(v > 0)) return 0
    return Math.round(v)
  }
  // 스탯이 올려 주는 공격력 몫 (atk×280 에 이미 포함 — 능력치 창 '스탯' 몫 계산용)
  function atkStat(jobId, stats, level) {
    var e = statEffectsFor(jobId, stats, level)
    return Math.round((Number(e.atk) || 0) * 1000) / 1000
  }
  // 스탯이 올려 주는 방어력 몫 (def×90 에 이미 포함)
  function defStat(jobId, stats, level) {
    var e = statEffectsFor(jobId, stats, level)
    return Math.round((Number(e.def) || 0) * 1000) / 1000
  }
  function powerOf(atk, def, level, statBonus) {
    var w = DUNGEON.powerW
    var v = (Number(atk) || 0) * w.atk + (Number(def) || 0) * w.def + (Number(level) || 0) * w.lvl + (Number(statBonus) || 0)
    return Math.max(0, Math.round(v))
  }
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60)
    var r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }
  function inPad(x, z, extra) {
    var p = padSpot()
    var dx = Number(x) - p.x, dz = Number(z) - p.z
    var rr = p.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inArena(x, z, extra, diffId) {
    var c = arenaCenter(diffId)
    var dx = Number(x) - c.x, dz = Number(z) - c.z
    var rr = c.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function inExit(x, z, extra, diffId) {
    var c = arenaCenter(diffId)
    var ex = c.x + ARENA.exit.dx, ez = c.z + ARENA.exit.dz
    var dx = Number(x) - ex, dz = Number(z) - ez
    var rr = ARENA.exit.r + (Number(extra) || 0)
    return dx * dx + dz * dz <= rr * rr
  }
  function itemById(id) {
    var s = String(id || '')
    if (s === ITEMS.core.id) return ITEMS.core
    if (s === ITEMS.ring.id) return ITEMS.ring
    if (s === ITEMS.necklace.id) return ITEMS.necklace
    return null
  }
  function allItemIds() {
    return [ITEMS.core.id, ITEMS.ring.id, ITEMS.necklace.id]
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH: CH,
    BOSS: BOSS,
    PAD: PAD,
    PAD_DIM: PAD_DIM,
    ARENA: ARENA,
    DUNGEON: DUNGEON,
    FX: FX,
    diffOf: diffOf,
    defaultDiff: defaultDiff,
    diffLevelReq: diffLevelReq,
    PARTY_SCALE: PARTY_SCALE,
    partyHpMult: partyHpMult,
    partyAtkMult: partyAtkMult,
    powerOf: powerOf,
    statPower: statPower,
    atkStat: atkStat,
    defStat: defStat,
    fmtTime: fmtTime,
    PAT: PAT,
    PAT_HARD: PAT_HARD,
    PAT_EASY: PAT_EASY,
    EASY_TELEGRAPH_MULT: EASY_TELEGRAPH_MULT,
    PRIORITY_P1: PRIORITY_P1,
    PRIORITY_P2: PRIORITY_P2,
    PHASE2_CD_MULT: PHASE2_CD_MULT,
    COLORS: COLORS,
    TELE: TELE,
    REWARD: REWARD,
    ITEMS: ITEMS,
    padSpot: padSpot,
    arenaCenter: arenaCenter,
    arenaKeyOf: arenaKeyOf,
    diffKeys: diffKeys,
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
      // 2) (삭제됨) 커스텀 무기 표 합류 — 균사왕의 도끼창은 2026-12-24 구형 2D 무기 완전 삭제로 제거됐다.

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

      // 4) (삭제됨) 무기 — 균사왕의 도끼창(mycelia_halberd)은 2026-12-24 구형 2D 무기 완전 삭제로 등록하지 않는다.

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
      console.info(TAG + '보상 아이템 ' + ok + '/3종 등록' +
        (fails.length ? ' / 실패: ' + fails.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + '아이템 등록 이벤트 실패: ' + eReg)
  }
})()
