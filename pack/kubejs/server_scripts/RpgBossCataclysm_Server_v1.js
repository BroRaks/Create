// kubejs/server_scripts/RpgBossCataclysm_Server_v1.js
// 🏰 L_Enders Cataclysm 3.33 — 8종 보스 전용 대형 아레나 + /rrpg보스 입장 연동 서버 (2026-12-30)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 형락님 요청: "L_Enders_cataclysm 에 있는 다른보스들도 다 보스 패턴화 시켜서 메인에만 넣어둬"
//     "/rrpg보스 입장 말레딕투스 난이도" · "전용아레나 그거 활용해서 좀더 크게 ㄱㄱ"
//     "장판기나 그런건 다 우리꺼 패턴화" · "전부다 메인처리" · "릴리즈는 하지말고"
//   · 8종 보스마다 kubejs:rrpg_boss 차원에 1,600블록 간격의 전용 대형 아레나(r=60~72)를 최초 입장 때
//     틱 분할 건설(fill 행 분할 + 장식 예산 · 전역 RRPGWorld.buildLock · forceload · barrier 외곽 벽 · FallingBlock 0).
//   · /rrpg보스 입장 <보스이름> [쉬움|보통|어려움] · /rrpg보스 나가기 — RpgBossSpore_Server_v1.js 명령 트리에서
//     global.RpgBossSpore.cataclysm 브리지(이 파일 API)로 연결한다. 새 루트 명령은 만들지 않는다.
//   · 소환은 반드시 /summon cataclysm:<id> … {Tags:["rrpg_boss","rrpg_boss_cataclysm","rrpg_boss_<key>"],PersistenceRequired:1b}
//     COMMAND 방식 — 자연 스폰 차단(rrpg_boss)을 그대로 통과하고, RpgBossPartyScale 이 rrpg_boss 태그로 인원수 스케일을 자동 적용한다.
//   · 난이도 3단계(쉬움/보통/어려움) — HP · ATK · 방어 · 골드 · 보상(강화석·마력 결정·성공률 보석·파괴 방지석·첫 처치) 차등.
//   · 보스바는 rrpg_cataclysm:boss 하나로 통합 — 원작 Cataclysm 보스바는 RpgBossCataclysm_Client_v1.js 가 이름으로 숨긴다.
//   · 효과음은 합성음 없이 Cataclysm 원본 사운드 이벤트(cataclysm:*)만 playsound 로 재생한다(등장·페이즈 등).
//   · 서버측 1:1 장판 이벤트 — 보스의 공격 상태(IAB getAttackState) 또는 라이온피시 애니메이션 인덱스(getAnimations)를
//     매 틱 감시해 실제 장판/광역기 순간에 클라로 패킷 rrpg_boss_cataclysm_fx (채널 rrpg:boss_cataclysm_fx)를 보낸다.
//     패킷에는 정확한 좌표·반경/각도·지속시간·색이 담겨 있어 다음 단계 RaksFx 1:1 타일 렌더러가 그대로 그린다.
//   · 블록 파괴 보호 — pack/config/cataclysm-common.toml 의 8종 ignore_mobgriefing=false + 아래 EntityMobGriefingEvent 훅
//     (우리 아레나의 rrpg_boss_cataclysm 개체만 setCanGrief(false)) → Cataclysm 이 EventHooks.canEntityGrief 를 물을 때 false.
//     폭발(explosion)은 RRPG_Server_v1.js 의 폭발 보호가 이미 rrpg_boss 차원의 블록을 보호한다.
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지(함수 첫머리에 모아 선언) · global 새 키 없음(global.RpgBossSpore.cataclysm 속성만).
(function () {
  'use strict'

  var TAG = '[카타클리즘보스]'
  var DIM = 'kubejs:rrpg_boss'
  var BASE_TAG = 'rrpg_boss'
  var CTAG = 'rrpg_boss_cataclysm'
  var BOSSBAR_ID = 'rrpg_cataclysm:boss'
  var CH_FX = 'rrpg:boss_cataclysm_fx'        // 서버 → 클라 (KubeJS sendData 채널)
  var PKT_ID = 'rrpg_boss_cataclysm_fx'       // 패킷 payload 식별자 (payload.pkt)
  var BOSS_LEVEL = 20
  var DIFF_KEY = 'rrpg_cl_diff'
  var BOSS_PD_KEY = 'rrpg_cl_boss'
  var BUILD_LOCK_OWNER = 'rrpg_boss_cataclysm'
  var FALLBACK_RETURN = { dim: 'kubejs:rrpg', x: -497.5, y: 68, z: 269.5 }
  var KNOWN_DIMS = ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end', 'kubejs:rrpg', 'kubejs:rrpg_boss']
  var DEG = Math.PI / 180
  var BUILD_ROWS_PER_TICK = 8
  var DECO_BLOCKS_PER_TICK = 240
  var PI2 = Math.PI * 2

  // ── 공용 시간/쿨다운 ───────────────────────────────────────────
  var B = {
    timeLimitTicks: 10 * 60 * 20,    // 제한 시간 10분
    cooldownTicks: 60 * 20,          // 종료 뒤 60초 재정비
    returnDelayTicks: 80,            // 승리 후 복귀까지 4초
    emptyEndTicks: 40,               // 아레나에 아무도 없으면 2초 뒤 정리
    buffRefreshTicks: 100            // 레비아탄 수중 호흡 버프 재지급 주기 (5초)
  }

  // ── 3단계 난이도 보상 도우미 ────────────────────────────────────
  //   tier 1(가장 약한 말레딕투스) ~ 8(가장 강한 레비아탄).
  //   기존 강철 기사(7,000/12,000/19,000 · 강화석 5~8/8~12/12~16 · 골드 5,000/9,000/15,000) 이상급으로 배정.
  function rew(tier, level) {
    var t = Math.max(1, Math.floor(Number(tier) || 1))
    var lv = Math.floor(Number(level) || 0)
    var enhMin, enhMax, cryMin, cryMax, cryCh, gemMax, gemCh, proCh
    if (lv === 0) {
      enhMin = 5 + t; enhMax = 8 + 2 * t
      cryMin = 1; cryMax = 1; cryCh = Math.min(0.90, 0.26 + 0.04 * t)
      gemMax = 1; gemCh = Math.min(0.80, 0.12 + 0.03 * t)
      proCh = Math.min(0.50, 0.02 + 0.01 * t)
    } else if (lv === 1) {
      enhMin = 8 + t; enhMax = 12 + 2 * t
      cryMin = 1; cryMax = 2; cryCh = Math.min(0.95, 0.42 + 0.05 * t)
      gemMax = 1; gemCh = Math.min(0.85, 0.22 + 0.03 * t)
      proCh = Math.min(0.60, 0.06 + 0.015 * t)
    } else {
      enhMin = 12 + 2 * t; enhMax = 16 + 3 * t
      cryMin = 2; cryMax = (t >= 5) ? 3 : (2 + (t >= 3 ? 1 : 0))
      cryCh = Math.min(0.98, 0.60 + 0.05 * t)
      gemMax = 2; gemCh = Math.min(0.95, 0.36 + 0.04 * t)
      proCh = Math.min(0.75, 0.12 + 0.02 * t)
    }
    return [
      { id: 'kubejs:enhance_stone', name: '강화석', min: enhMin, max: enhMax, chance: 1.0 },
      { id: 'kubejs:magic_crystal', name: '마력 결정', min: cryMin, max: cryMax, chance: Math.round(cryCh * 100) / 100 },
      { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: gemMax, chance: Math.round(gemCh * 100) / 100 },
      { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: Math.round(proCh * 100) / 100 }
    ]
  }
  function firstKillOf(tier) {
    var t = Math.max(1, Math.floor(Number(tier) || 1))
    return [
      { id: 'kubejs:enhance_stone', name: '강화석', min: 4 + t, max: 4 + t },
      { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 2 + (t >= 5 ? 1 : 0) }
    ]
  }

  // ══════════════════════════════════════════════════════════════
  //  8종 보스 정의 — 아레나 좌표 · 테마 바닥/외곽 · 난이도 · 패턴표
  // ══════════════════════════════════════════════════════════════
  //   floor  : [안쪽 r, 바깥 r, 블록] 동심원 밴드 (r=0 부터 wallR+wallBand 까지 빈틈없이)
  //   outer  : [안쪽 r, 바깥 r, dy1, dy2, 블록] 외곽 구조 (dy = AY 기준 오프셋)
  //   arena  : wallR = 전투 반지름 r · wallBand 1.8 (벽 두께) · wallTop = 단단한 벽 높이 · barrierFrom~barrierTo = 투명 배리어
  //            waterTop > 0 이면 수조(물을 AY+1 ~ AY+waterTop 에 채움) · spawnDy = 보스 출현 높이 오프셋
  //   patterns: 키 = 공격 상태 번호(mode 'state') 또는 getAnimations() 인덱스(mode 'anim')
  //             값 = [{ tick, at, shape, r, inner, w, len, halfDeg, fwd, dur, shake, noTele, phase }]
  //             · tick 0 = 상태 진입 즉시 텔레그래프만(임팩트 없음) / tick N = 상태 진입 시 N*50ms 예고 → N틱째 임팩트
  //             · at: 'self'(보스 발밑) · 'front'(보스 정면 fwd 블록) · 'line'/'cone'(보스 기준 방향) · 'players'(아레나 플레이어 현재 위치)
  //             · 색은 def.palette [주색, 보조색] 을 자동 적용
  var BOSSES = {
    // 1) 말레딕투스 — 서리 감옥 (frosted_prison)
    maledictus: {
      key: 'maledictus', name: '말레딕투스', en: 'Maledictus', mobId: 'cataclysm:maledictus', tag: 'rrpg_boss_maledictus',
      cmdNames: ['말레딕투스'], mode: 'state', bossbarColor: 'blue', palette: [0x6FD3FF, 0xB8ECFF],
      arenaKey: 'rrpg_cl_arena_maledictus_v1', firstKillKey: 'rrpg_boss_cataclysm_maledictus_first_kill',
      summonNbt: '',
      sound: 'cataclysm:maledictus_battle_cry',
      tip: '내려찍기·함성 폭발은 보스 발밑 원형입니다. 공중 강타(유령 미늘창)는 착지 지점이 넓게 퍼집니다.',
      arena: { x: 0, y: 64, z: 4800, r: 60, outerR: 67, clearR: 75, clearH: 34, wallR: 60.0, wallBand: 1.8, wallTop: 3, barrierFrom: 4, barrierTo: 34, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 44 }, center: { dx: 0, dz: 0 }, support: 'minecraft:deepslate', wall: 'minecraft:deepslate_bricks' },
      floor: [
        [0, 4, 'minecraft:blue_ice'], [4, 5.2, 'minecraft:chiseled_deepslate'], [5.2, 16, 'minecraft:deepslate_bricks'],
        [16, 17.2, 'minecraft:packed_ice'], [17.2, 30, 'minecraft:deepslate_bricks'], [30, 31.2, 'minecraft:polished_deepslate'],
        [31.2, 44, 'minecraft:packed_ice'], [44, 45.2, 'minecraft:deepslate_tiles'], [45.2, 58, 'minecraft:deepslate_bricks'],
        [58, 60, 'minecraft:packed_ice'], [60, 61.8, 'minecraft:deepslate_bricks']
      ],
      outer: [[61.8, 67, -1, -1, 'minecraft:packed_ice'], [61.8, 67, 0, 0, 'minecraft:blue_ice']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 8500, atk: 14, armor: 8, gold: 6000, rewards: rew(1, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 14500, atk: 21, armor: 11, gold: 11000, rewards: rew(1, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 22000, atk: 30, armor: 14, gold: 18000, rewards: rew(1, 2) }
      },
      firstKill: firstKillOf(1),
      patterns: {
        1: [{ tick: 25, at: 'self', shape: 'circle', r: 6.2, dur: 900, shake: 0.6 }],
        7: [{ tick: 34, at: 'self', shape: 'circle', r: 7.4, dur: 1100, shake: 0.9, phase: true }],
        9: [{ tick: 4, at: 'self', shape: 'circle', r: 3.6, dur: 600, shake: 0.5 }, { tick: 4, noTele: true, at: 'self', shape: 'ring', inner: 3.6, r: 12, dur: 900, shake: 0.4 }],
        26: [{ tick: 44, at: 'self', shape: 'ring', inner: 2, r: 16.5, dur: 1200, shake: 0.8 }, { tick: 15, at: 'self', shape: 'circle', r: 4.8, dur: 500 }],
        25: [{ tick: 4, at: 'self', shape: 'circle', r: 3.4, dur: 600, shake: 0.5 }, { tick: 4, noTele: true, at: 'self', shape: 'ring', inner: 3.4, r: 11, dur: 900 }],
        29: [{ tick: 17, at: 'self', shape: 'circle', r: 7.6, dur: 800, shake: 0.9 }]
      }
    },

    // 2) 이그니스 — 불타는 투기장 (burning_arena)
    ignis: {
      key: 'ignis', name: '이그니스', en: 'Ignis', mobId: 'cataclysm:ignis', tag: 'rrpg_boss_ignis',
      cmdNames: ['이그니스'], mode: 'anim', bossbarColor: 'red', palette: [0xFF5A1F, 0xFFC24A],
      arenaKey: 'rrpg_cl_arena_ignis_v1', firstKillKey: 'rrpg_boss_cataclysm_ignis_first_kill',
      summonNbt: '',
      sound: 'cataclysm:ignis_ambient',
      tip: '대지울림(지진 파동)은 보스 주변 넓은 원형입니다. 궁극기 불기둥은 보스 정면 직선을 따라 터집니다.',
      arena: { x: 0, y: 64, z: 6400, r: 60, outerR: 67, clearR: 75, clearH: 34, wallR: 60.0, wallBand: 1.8, wallTop: 3, barrierFrom: 4, barrierTo: 34, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 44 }, center: { dx: 0, dz: 0 }, support: 'minecraft:deepslate', wall: 'minecraft:nether_bricks' },
      floor: [
        [0, 3.5, 'minecraft:gilded_blackstone'], [3.5, 5, 'minecraft:polished_blackstone_bricks'], [5, 17, 'minecraft:obsidian'],
        [17, 18.4, 'minecraft:nether_bricks'], [18.4, 29, 'minecraft:polished_blackstone_bricks'], [29, 30.4, 'minecraft:crying_obsidian'],
        [30.4, 31.6, 'minecraft:nether_bricks'], [31.6, 44, 'minecraft:obsidian'], [44, 45.4, 'minecraft:blackstone'],
        [45.4, 58, 'minecraft:nether_bricks'], [58, 60, 'minecraft:obsidian'], [60, 61.8, 'minecraft:nether_bricks']
      ],
      outer: [[61.8, 65.6, -1, -1, 'minecraft:lava'], [61.8, 65.6, 0, 0, 'minecraft:iron_bars'], [65.6, 67, -1, -1, 'minecraft:nether_bricks'], [65.6, 67, 0, 0, 'minecraft:blackstone']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 9500, atk: 15, armor: 9, gold: 6500, rewards: rew(2, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 16000, atk: 22, armor: 12, gold: 12000, rewards: rew(2, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 24000, atk: 32, armor: 15, gold: 20000, rewards: rew(2, 2) }
      },
      firstKill: firstKillOf(2),
      patterns: {
        13: [{ tick: 5, at: 'cone', shape: 'cone', halfDeg: 30, r: 26, dur: 1000 }],
        14: [{ tick: 58, at: 'self', shape: 'circle', r: 11, dur: 1200, shake: 1.0, phase: true }],
        16: [{ tick: 29, at: 'self', shape: 'circle', r: 9, dur: 900, shake: 0.8, phase: true }],
        27: [{ tick: 31, at: 'front', fwd: 4, shape: 'circle', r: 5.6, dur: 700, shake: 0.5 }, { tick: 36, noTele: true, at: 'self', shape: 'ring', inner: 2, r: 14, dur: 900, shake: 0.6 }],
        28: [{ tick: 23, at: 'front', fwd: 2, shape: 'circle', r: 6.2, dur: 700, shake: 0.6 }],
        29: [{ tick: 55, at: 'self', shape: 'circle', r: 8.5, dur: 900, shake: 0.7 }],
        32: [{ tick: 32, at: 'self', shape: 'ring', inner: 0.5, r: 16, dur: 1400, shake: 0.9 }, { tick: 73, noTele: true, at: 'self', shape: 'ring', inner: 0.5, r: 16, dur: 1400, shake: 1.0 }],
        36: [{ tick: 5, at: 'front', fwd: 3.5, shape: 'circle', r: 5.2, dur: 700, shake: 0.6 }],
        38: [{ tick: 5, at: 'front', fwd: 3.5, shape: 'circle', r: 5.2, dur: 700, shake: 0.6 }],
        41: [{ tick: 74, at: 'line', shape: 'line', len: 36, w: 4.5, dur: 1600, shake: 1.1 }, { tick: 74, noTele: true, at: 'self', shape: 'circle', r: 6.6, dur: 1100, shake: 0.8 }]
      }
    },

    // 3) 스킬라 — 아크로폴리스 (acropolis)
    scylla: {
      key: 'scylla', name: '스킬라', en: 'Scylla', mobId: 'cataclysm:scylla', tag: 'rrpg_boss_scylla',
      cmdNames: ['스킬라'], mode: 'state', bossbarColor: 'aqua', palette: [0x8FE8FF, 0xFFF27A],
      arenaKey: 'rrpg_cl_arena_scylla_v1', firstKillKey: 'rrpg_boss_cataclysm_scylla_first_kill',
      summonNbt: ',Act:1b',
      sound: 'cataclysm:scylla_roar',
      tip: '방패 강타는 정면 3~6블록 앞 낙뢰입니다. 벼락 폭풍(넓은 원형)과 뇌전 고리(파동)는 반드시 밖으로 빠지세요.',
      arena: { x: 0, y: 64, z: 8000, r: 60, outerR: 67, clearR: 75, clearH: 34, wallR: 60.0, wallBand: 1.8, wallTop: 3, barrierFrom: 4, barrierTo: 34, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 44 }, center: { dx: 0, dz: 0 }, support: 'minecraft:stone', wall: 'minecraft:quartz_bricks' },
      floor: [
        [0, 4, 'minecraft:chiseled_quartz_block'], [4, 5.2, 'minecraft:sea_lantern'], [5.2, 17, 'minecraft:quartz_block'],
        [17, 18.4, 'minecraft:prismarine_bricks'], [18.4, 31, 'minecraft:smooth_quartz'], [31, 31.8, 'minecraft:copper_block'],
        [31.8, 32.6, 'minecraft:dark_prismarine'], [32.6, 45, 'minecraft:prismarine_bricks'], [45, 46.2, 'minecraft:sea_lantern'],
        [46.2, 58, 'minecraft:quartz_block'], [58, 60, 'minecraft:prismarine_bricks'], [60, 61.8, 'minecraft:quartz_block']
      ],
      outer: [[61.8, 67, -1, -1, 'minecraft:dark_prismarine'], [61.8, 67, 0, 0, 'minecraft:prismarine']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 9000, atk: 15, armor: 8, gold: 6000, rewards: rew(2, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 15500, atk: 22, armor: 11, gold: 11500, rewards: rew(2, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 23000, atk: 31, armor: 14, gold: 19000, rewards: rew(2, 2) }
      },
      firstKill: firstKillOf(2),
      patterns: {
        5: [{ tick: 17, at: 'front', fwd: 3.25, shape: 'circle', r: 5.4, dur: 900, shake: 0.6 }],
        8: [{ tick: 35, at: 'self', shape: 'circle', r: 5.0, dur: 900, shake: 0.7 }],
        10: [{ tick: 27, at: 'cone', shape: 'cone', halfDeg: 20, r: 24, dur: 900 }],
        11: [{ tick: 27, at: 'cone', shape: 'cone', halfDeg: 20, r: 24, dur: 900 }],
        12: [{ tick: 67, at: 'self', shape: 'ring', inner: 2, r: 22, dur: 1800, shake: 0.9 }],
        18: [{ tick: 25, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1000, shake: 0.7 }, { tick: 53, noTele: true, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1000, shake: 0.7 }],
        20: [{ tick: 21, at: 'front', fwd: 6, shape: 'circle', r: 7.0, dur: 900, shake: 0.9 }],
        24: [{ tick: 11, at: 'self', shape: 'ring', inner: 2, r: 18, dur: 1400, shake: 0.8 }],
        25: [{ tick: 21, at: 'front', fwd: 6, shape: 'circle', r: 7.0, dur: 900, shake: 0.9 }],
        27: [{ tick: 11, at: 'front', fwd: 3.25, shape: 'circle', r: 5.0, dur: 800, shake: 0.6 }]
      }
    },

    // 4) 엔더가디언 — 무너진 성채 (ruined_citadel)
    ender_guardian: {
      key: 'ender_guardian', name: '엔더가디언', en: 'Ender Guardian', mobId: 'cataclysm:ender_guardian', tag: 'rrpg_boss_ender_guardian',
      cmdNames: ['엔더가디언'], mode: 'anim', bossbarColor: 'purple', palette: [0xB46BFF, 0xFF5CE1],
      arenaKey: 'rrpg_cl_arena_ender_guardian_v1', firstKillKey: 'rrpg_boss_cataclysm_ender_guardian_first_kill',
      summonNbt: '',
      sound: 'cataclysm:enderguardianattack',
      tip: '발구르기(보이드 룬 고리)는 보스 반경 17블록까지 퍼집니다. 거대 파괴(페이즈)의 붉은 폭발은 더 넓습니다.',
      arena: { x: 0, y: 64, z: 9600, r: 60, outerR: 67, clearR: 75, clearH: 34, wallR: 60.0, wallBand: 1.8, wallTop: 3, barrierFrom: 4, barrierTo: 34, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 44 }, center: { dx: 0, dz: 0 }, support: 'minecraft:end_stone', wall: 'minecraft:purpur_block' },
      floor: [
        [0, 4, 'minecraft:amethyst_block'], [4, 5.2, 'minecraft:obsidian'], [5.2, 17, 'minecraft:end_stone_bricks'],
        [17, 18.4, 'minecraft:purpur_block'], [18.4, 31, 'minecraft:end_stone'], [31, 32, 'minecraft:obsidian'],
        [32, 45, 'minecraft:purpur_block'], [45, 46.4, 'minecraft:end_stone_bricks'], [46.4, 58, 'minecraft:end_stone'],
        [58, 60, 'minecraft:purpur_block'], [60, 61.8, 'minecraft:end_stone_bricks']
      ],
      outer: [[61.8, 67, -1, -1, 'minecraft:obsidian'], [61.8, 67, 0, 0, 'minecraft:end_stone_bricks']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 10000, atk: 16, armor: 9, gold: 7000, rewards: rew(3, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 17000, atk: 23, armor: 12, gold: 12500, rewards: rew(3, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 25500, atk: 33, armor: 15, gold: 20000, rewards: rew(3, 2) }
      },
      firstKill: firstKillOf(3),
      patterns: {
        3: [{ tick: 27, at: 'self', shape: 'circle', r: 7.8, dur: 900, shake: 0.7 }],
        5: [{ tick: 32, at: 'self', shape: 'ring', inner: 1.2, r: 17, dur: 1400, shake: 0.8 }],
        8: [{ tick: 39, at: 'self', shape: 'circle', r: 12, dur: 1400, shake: 1.1, phase: true }],
        9: [{ tick: 32, at: 'self', shape: 'ring', inner: 1.2, r: 17, dur: 1200, shake: 0.9 }, { tick: 53, noTele: true, at: 'self', shape: 'ring', inner: 1.2, r: 17, dur: 1200, shake: 0.9 }, { tick: 74, noTele: true, at: 'self', shape: 'ring', inner: 1.2, r: 17, dur: 1200, shake: 0.9 }],
        10: [{ tick: 84, at: 'self', shape: 'circle', r: 6, dur: 800, shake: 0.7 }],
        12: [{ tick: 38, at: 'self', shape: 'circle', r: 6.4, dur: 800, shake: 0.6 }],
        13: [{ tick: 20, at: 'front', fwd: 3, shape: 'circle', r: 5.4, dur: 600, shake: 0.6 }],
        14: [{ tick: 3, at: 'front', fwd: 3, shape: 'circle', r: 5.4, dur: 600, shake: 0.6 }],
        17: [{ tick: 26, at: 'self', shape: 'ring', inner: 1, r: 10, dur: 900, shake: 0.6 }],
        18: [{ tick: 28, at: 'front', fwd: 5, shape: 'circle', r: 7.2, dur: 800, shake: 0.7 }]
      }
    },

    // 5) 하빈저 — 고대 공장 (ancient_factory)
    harbinger: {
      key: 'harbinger', name: '하빈저', en: 'The Harbinger', mobId: 'cataclysm:the_harbinger', tag: 'rrpg_boss_harbinger',
      cmdNames: ['하빈저'], mode: 'anim', bossbarColor: 'yellow', palette: [0xFFD24A, 0xFF4A3A],
      arenaKey: 'rrpg_cl_arena_harbinger_v1', firstKillKey: 'rrpg_boss_cataclysm_harbinger_first_kill',
      summonNbt: ',Is_Act:1b',
      sound: 'cataclysm:harbinger_prepare',
      tip: '죽음의 레이저와 돌진은 보스 정면 직선입니다. 미사일은 플레이어 발밑에 떨어지니 즉시 이동하세요.',
      arena: { x: 0, y: 64, z: 11200, r: 64, outerR: 71, clearR: 79, clearH: 36, wallR: 64.0, wallBand: 1.8, wallTop: 4, barrierFrom: 5, barrierTo: 36, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 46 }, center: { dx: 0, dz: 0 }, support: 'minecraft:deepslate', wall: 'minecraft:deepslate_bricks' },
      floor: [
        [0, 5, 'minecraft:chiseled_deepslate'], [5, 6.4, 'minecraft:iron_block'], [6.4, 18, 'minecraft:deepslate_tiles'],
        [18, 19.6, 'minecraft:cut_copper'], [19.6, 32, 'minecraft:deepslate_bricks'], [32, 33.4, 'minecraft:iron_block'],
        [33.4, 34.4, 'minecraft:redstone_lamp[lit=true]'], [34.4, 46, 'minecraft:deepslate_tiles'], [46, 47.4, 'minecraft:oxidized_copper'],
        [47.4, 62, 'minecraft:deepslate_bricks'], [62, 64, 'minecraft:iron_block'], [64, 65.8, 'minecraft:deepslate_tiles']
      ],
      outer: [[65.8, 71, -1, -1, 'minecraft:deepslate_tiles'], [65.8, 71, 0, 0, 'minecraft:iron_block']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 11000, atk: 17, armor: 9, gold: 7500, rewards: rew(4, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 18500, atk: 24, armor: 12, gold: 13000, rewards: rew(4, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 27500, atk: 34, armor: 15, gold: 22000, rewards: rew(4, 2) }
      },
      firstKill: firstKillOf(4),
      patterns: {
        1: [{ tick: 33, at: 'line', shape: 'line', len: 56, w: 5, dur: 2200, shake: 0.9 }],
        2: [{ tick: 24, at: 'line', shape: 'line', len: 44, w: 5.5, dur: 1200, shake: 0.7 }],
        4: [{ tick: 20, at: 'players', shape: 'circle', r: 5, dur: 1000 }],
        5: [{ tick: 24, at: 'players', shape: 'circle', r: 4.2, dur: 1000, shake: 0.4 }],
        6: [{ tick: 15, at: 'self', shape: 'circle', r: 6, dur: 600 }],
        7: [{ tick: 24, at: 'players', shape: 'circle', r: 4.2, dur: 800, shake: 0.4 }]
      }
    },

    // 6) 네더라이트몬스트로시티 — 영혼의 대장간 (soul_black_smith)
    netherite_monstrosity: {
      key: 'netherite_monstrosity', name: '네더라이트몬스트로시티', en: 'Netherite Monstrosity', mobId: 'cataclysm:netherite_monstrosity', tag: 'rrpg_boss_netherite_monstrosity',
      cmdNames: ['네더라이트몬스트로시티', '몬스트로시티'], mode: 'state', bossbarColor: 'red', palette: [0xFF7A1F, 0xFFE07A],
      arenaKey: 'rrpg_cl_arena_netherite_monstrosity_v1', firstKillKey: 'rrpg_boss_cataclysm_netherite_monstrosity_first_kill',
      summonNbt: ',is_Awaken:1b',
      sound: 'cataclysm:monstrosityawaken',
      tip: '화염 분출(고리형)은 보스 반경 15블록까지입니다. 용암 폭탄은 발밑 예고 원에서 벗어나세요.',
      arena: { x: 0, y: 64, z: 12800, r: 70, outerR: 77, clearR: 85, clearH: 36, wallR: 70.0, wallBand: 1.8, wallTop: 4, barrierFrom: 5, barrierTo: 36, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 52 }, center: { dx: 0, dz: 0 }, support: 'minecraft:blackstone', wall: 'minecraft:polished_blackstone_bricks' },
      floor: [
        [0, 5, 'minecraft:netherite_block'], [5, 6.4, 'minecraft:gilded_blackstone'], [6.4, 20, 'minecraft:blackstone'],
        [20, 21.6, 'minecraft:nether_bricks'], [21.6, 36, 'minecraft:polished_blackstone_bricks'], [36, 37.4, 'minecraft:nether_bricks'],
        [37.4, 38, 'minecraft:magma_block'], [38, 52, 'minecraft:blackstone'], [52, 53.4, 'minecraft:polished_basalt'],
        [53.4, 68, 'minecraft:nether_bricks'], [68, 70, 'minecraft:basalt'], [70, 71.8, 'minecraft:polished_blackstone_bricks']
      ],
      outer: [[71.8, 75.4, -1, -1, 'minecraft:lava'], [71.8, 75.4, 0, 0, 'minecraft:iron_bars'], [75.4, 77, -1, -1, 'minecraft:nether_bricks'], [75.4, 77, 0, 0, 'minecraft:polished_blackstone_bricks']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 12000, atk: 18, armor: 11, gold: 8000, rewards: rew(5, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 20000, atk: 26, armor: 14, gold: 14000, rewards: rew(5, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 30000, atk: 37, armor: 17, gold: 23000, rewards: rew(5, 2) }
      },
      firstKill: firstKillOf(5),
      patterns: {
        3: [{ tick: 19, at: 'self', shape: 'ring', inner: 1, r: 12, dur: 900, shake: 0.7 }],
        5: [{ tick: 26, at: 'self', shape: 'circle', r: 8.4, dur: 1000, shake: 0.9 }],
        6: [{ tick: 19, at: 'players', shape: 'circle', r: 4.6, dur: 1000, shake: 0.4 }],
        8: [{ tick: 22, at: 'line', shape: 'line', len: 34, w: 5.5, dur: 900, shake: 0.6 }],
        9: [{ tick: 9, at: 'self', shape: 'ring', inner: 1.5, r: 15, dur: 1000, shake: 0.8 }],
        10: [{ tick: 35, at: 'cone', shape: 'cone', halfDeg: 24, r: 22, dur: 1000, shake: 0.6 }]
      }
    },

    // 7) 고대유물 — 저주받은 피라미드 (cursed_pyramid) — 모래 대신 sandstone 계열만 사용(FallingBlock 0)
    ancient_remnant: {
      key: 'ancient_remnant', name: '고대유물', en: 'Ancient Remnant', mobId: 'cataclysm:ancient_remnant', tag: 'rrpg_boss_ancient_remnant',
      cmdNames: ['고대유물'], mode: 'state', bossbarColor: 'yellow', palette: [0xF2C85B, 0xFFF0A8],
      arenaKey: 'rrpg_cl_arena_ancient_remnant_v1', firstKillKey: 'rrpg_boss_cataclysm_ancient_remnant_first_kill',
      summonNbt: ',has_necklace:1b',
      sound: 'cataclysm:remnant_roar',
      tip: '꼬리 내려찍기(반경 10)와 모래 폭풍(보스 주변 넓은 원)이 가장 위험합니다. 돌진은 직선 예고를 보고 피하세요.',
      arena: { x: 0, y: 64, z: 14400, r: 72, outerR: 79, clearR: 87, clearH: 36, wallR: 72.0, wallBand: 1.8, wallTop: 3, barrierFrom: 4, barrierTo: 36, waterTop: 0, spawnDy: 1, entry: { dx: 0, dz: 54 }, center: { dx: 0, dz: 0 }, support: 'minecraft:sandstone', wall: 'minecraft:cut_sandstone' },
      floor: [
        [0, 4.5, 'minecraft:gold_block'], [4.5, 6, 'minecraft:chiseled_sandstone'], [6, 20, 'minecraft:sandstone'],
        [20, 21.6, 'minecraft:cut_sandstone'], [21.6, 36, 'minecraft:smooth_sandstone'], [36, 37.4, 'minecraft:yellow_terracotta'],
        [37.4, 38, 'minecraft:gold_block'], [38, 54, 'minecraft:sandstone'], [54, 55.4, 'minecraft:chiseled_sandstone'],
        [55.4, 70, 'minecraft:smooth_sandstone'], [70, 72, 'minecraft:cut_sandstone'], [72, 73.8, 'minecraft:chiseled_sandstone']
      ],
      outer: [[73.8, 79, -1, -1, 'minecraft:sandstone'], [73.8, 79, 0, 0, 'minecraft:smooth_sandstone']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 13000, atk: 19, armor: 11, gold: 8500, rewards: rew(6, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 22000, atk: 27, armor: 14, gold: 15000, rewards: rew(6, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 32500, atk: 38, armor: 18, gold: 25000, rewards: rew(6, 2) }
      },
      firstKill: firstKillOf(6),
      patterns: {
        4: [{ tick: 31, at: 'front', shape: 'cone', halfDeg: 35, r: 7.6, dur: 900, shake: 0.6 }],
        6: [{ tick: 55, at: 'self', shape: 'circle', r: 18, dur: 2200, shake: 1.0 }],
        7: [{ tick: 35, at: 'self', shape: 'ring', inner: 2, r: 16, dur: 1200, shake: 0.8 }],
        8: [{ tick: 28, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1100, shake: 0.8 }],
        9: [{ tick: 28, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1100, shake: 0.8 }],
        10: [{ tick: 66, at: 'line', shape: 'line', len: 44, w: 6, dur: 1000, shake: 0.7 }],
        13: [{ tick: 28, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1100, shake: 0.8 }],
        14: [{ tick: 28, at: 'self', shape: 'ring', inner: 1, r: 14, dur: 1100, shake: 0.8 }],
        15: [{ tick: 26, at: 'self', shape: 'circle', r: 10.6, dur: 1100, shake: 0.9 }],
        16: [{ tick: 25, at: 'cone', shape: 'cone', halfDeg: 60, r: 9, dur: 900, shake: 0.7 }],
        17: [{ tick: 16, at: 'self', shape: 'ring', inner: 1.5, r: 15, dur: 1200, shake: 0.8 }]
      }
    },

    // 8) 레비아탄 — 침몰한 도시 (sunken_city) — 수심 7블록 수조 아레나 + 입장 시 수중 호흡
    leviathan: {
      key: 'leviathan', name: '레비아탄', en: 'The Leviathan', mobId: 'cataclysm:the_leviathan', tag: 'rrpg_boss_leviathan',
      cmdNames: ['레비아탄'], mode: 'anim', bossbarColor: 'blue', palette: [0x3AE0FF, 0x8C6BFF],
      arenaKey: 'rrpg_cl_arena_leviathan_v1', firstKillKey: 'rrpg_boss_cataclysm_leviathan_first_kill',
      summonNbt: '',
      sound: 'cataclysm:leviathan_roar',
      tip: '물 밖에서는 레비아탄이 불멸입니다 — 물 수조 안에서 싸우세요. 심연 빔·돌진은 정면 직선, 꼬리 휩쓸기는 보스 주변 고리입니다.',
      arena: { x: 0, y: 64, z: 16000, r: 72, outerR: 79, clearR: 87, clearH: 36, wallR: 72.0, wallBand: 1.8, wallTop: 8, barrierFrom: 9, barrierTo: 36, waterTop: 7, spawnDy: 3, entry: { dx: 0, dz: 54 }, center: { dx: 0, dz: 0 }, support: 'minecraft:prismarine', wall: 'minecraft:prismarine_bricks' },
      floor: [
        [0, 5, 'minecraft:sea_lantern'], [5, 6.4, 'minecraft:prismarine_bricks'], [6.4, 20, 'minecraft:prismarine'],
        [20, 21.6, 'minecraft:dark_prismarine'], [21.6, 36, 'minecraft:prismarine_bricks'], [36, 37.2, 'minecraft:brain_coral_block'],
        [37.2, 38, 'minecraft:dark_prismarine'], [38, 52, 'minecraft:prismarine'], [52, 53.4, 'minecraft:horn_coral_block'],
        [53.4, 68, 'minecraft:prismarine_bricks'], [68, 72, 'minecraft:prismarine'], [72, 73.8, 'minecraft:dark_prismarine']
      ],
      outer: [[73.8, 79, -1, -1, 'minecraft:dark_prismarine'], [73.8, 79, 0, 0, 'minecraft:prismarine']],
      diffs: {
        easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 14000, atk: 20, armor: 12, gold: 9000, rewards: rew(7, 0) },
        normal: { id: 'normal', name: '보통', en: 'Normal', hp: 23500, atk: 28, armor: 15, gold: 16000, rewards: rew(7, 1) },
        hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 35000, atk: 40, armor: 18, gold: 26000, rewards: rew(7, 2) }
      },
      firstKill: firstKillOf(7),
      patterns: {
        0: [{ tick: 90, at: 'self', shape: 'ring', inner: 1, r: 24, dur: 1600, shake: 0.9, phase: true }],
        2: [{ tick: 62, at: 'self', shape: 'ring', inner: 2, r: 22, dur: 1600, shake: 1.0 }],
        4: [{ tick: 24, at: 'self', shape: 'ring', inner: 1, r: 13, dur: 1000, shake: 0.7 }, { tick: 62, noTele: true, at: 'self', shape: 'ring', inner: 1, r: 13, dur: 1000, shake: 0.7 }],
        5: [{ tick: 56, at: 'self', shape: 'ring', inner: 2, r: 20, dur: 1500, shake: 0.9 }],
        7: [{ tick: 84, at: 'self', shape: 'ring', inner: 1, r: 26, dur: 2000, shake: 1.1 }],
        8: [{ tick: 54, at: 'line', shape: 'line', len: 40, w: 6, dur: 1200, shake: 0.8 }],
        9: [{ tick: 2, at: 'self', shape: 'circle', r: 9.4, dur: 700, shake: 0.5 }],
        10: [{ tick: 2, at: 'self', shape: 'circle', r: 9.4, dur: 700, shake: 0.5 }],
        11: [{ tick: 2, at: 'self', shape: 'circle', r: 9.4, dur: 700, shake: 0.5 }],
        12: [{ tick: 2, at: 'self', shape: 'circle', r: 9.4, dur: 700, shake: 0.5 }],
        15: [{ tick: 32, at: 'self', shape: 'circle', r: 7.4, dur: 800, shake: 0.5 }],
        16: [{ tick: 20, at: 'self', shape: 'ring', inner: 1, r: 18, dur: 1200, shake: 0.8 }],
        17: [{ tick: 84, at: 'line', shape: 'line', len: 54, w: 5.5, dur: 1600, shake: 0.9 }, { tick: 129, noTele: true, at: 'line', shape: 'line', len: 54, w: 5.5, dur: 1600, shake: 0.9 }, { tick: 174, noTele: true, at: 'line', shape: 'line', len: 54, w: 5.5, dur: 1600, shake: 0.9 }],
        18: [{ tick: 28, at: 'players', shape: 'circle', r: 3.6, dur: 900 }]
      }
    }
  }

  var BOSS_KEYS = ['maledictus', 'ignis', 'scylla', 'ender_guardian', 'harbinger', 'netherite_monstrosity', 'ancient_remnant', 'leviathan']

  // 명령 이름 → 보스 키 (대소문자 무관 없음 — 한글 이름 정확히)
  function bossByCmdName(name) {
    var s = String(name || '')
    for (var i = 0; i < BOSS_KEYS.length; i++) {
      var def = BOSSES[BOSS_KEYS[i]]
      for (var j = 0; j < def.cmdNames.length; j++) {
        if (def.cmdNames[j] === s) return def
      }
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  상태 · 공통 도우미
  // ══════════════════════════════════════════════════════════════
  var BUILD = null                 // 진행 중인 아레나 빌드 { bossKey, z, maxZ, phase, deco, decoIdx, locked, rowsDone, totalRows, diff, ... }
  var PENDING_ENTER = []           // [{ key(player), name, bossKey, diff }]
  var ENTRY_POS = {}               // 플레이어 key → 입장 전 위치
  var RETURN_QUEUE = []            // [{ atTick, keys: [] }]
  var FIGHT = null                 // 진행 중 전투 { key, def, boss, diff, ... }
  var CUR_DIFF = {}                // 보스 키별 마지막 선택 난이도
  var TICK = 0
  var COOLDOWN_UNTIL = 0
  var LAST_END = { reason: '', tick: 0, key: '' }
  var ARENA_STAT = { built: 0, rows: 0, deco: 0, fills: 0 }
  var WARNED = {}
  var READY_DIFF_APPLIED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function fullMsg(key, err) {
    try { console.error(TAG + ' ' + key + ': ' + err) } catch (e) {}
  }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function fmtNum(v) {
    var n = Math.round(Number(v))
    if (!isFinite(n)) return '?'
    var s = String(Math.abs(n))
    var out = ''
    while (s.length > 3) {
      out = ',' + s.substring(s.length - 3) + out
      s = s.substring(0, s.length - 3)
    }
    out = s + out
    return (n < 0 ? '-' : '') + out
  }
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
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (x.inventory) return true } catch (e1) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e2) {}
    return false
  }
  function isMobEntity(ent) {
    if (!ent || !MobClz) return false
    try { return ent instanceof MobClz } catch (e1) { return false }
  }
  function collectInto(src, out) {
    if (!src) return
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
    if (!u) { try { u = p.getUuid() } catch (e3) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e4) { return '' }
  }
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function playerKey(p) { return uuidStr(p) || nameOf(p) }
  function tell(p, text) { try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e) {} }
  function actionBar(p, text) { try { if (p && typeof p.displayClientMessage === 'function') p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
  function hasTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
    return false
  }
  function entityKey(ent) {
    if (!ent) return ''
    try { var id = Number(ent.getId()); if (isFinite(id)) return 'e' + Math.floor(id) } catch (e0) {}
    try { var u = ent.uuid; if (u) return 'u' + String(u) } catch (e1) {}
    return ''
  }
  function entityTypeId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    if (raw && raw.indexOf('.') > 0 && raw.indexOf(':') < 0) raw = ''
    return raw
  }
  function dist2(ax, az, bx, bz) {
    var dx = Number(ax) - Number(bx), dz = Number(az) - Number(bz)
    return dx * dx + dz * dz
  }
  function alive(p) {
    if (!p) return false
    try { if (typeof p.isAlive === 'function') return !!p.isAlive() } catch (e0) {}
    try { return Number(p.getHealth()) > 0 } catch (e1) {}
    return true
  }
  function cmd(server, c) {
    if (!server || typeof server.runCommandSilent !== 'function') return false
    try { server.runCommandSilent(String(c)); return true } catch (e) { return false }
  }
  function allEntitiesOf(level) {
    var out = []
    if (!level) return out
    try { collectInto(level.getAllEntities(), out) } catch (e) {}
    return out
  }
  function randInt(min, max) {
    var lo = Math.floor(Number(min) || 0)
    var hi = Math.floor(Number(max) || lo)
    if (hi <= lo) return lo
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var MobClz = loadClass('net.minecraft.world.entity.Mob')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')

  // ── 속성 도우미 ────────────────────────────────────────────────
  function attrInst(ent, name) {
    if (!ent || !AttributesCls) return null
    try {
      var holder = AttributesCls[name]
      if (!holder) return null
      return ent.getAttribute(holder)
    } catch (e) { return null }
  }
  function setAttrBase(ent, name, value) {
    var inst = attrInst(ent, name)
    if (!inst || typeof inst.setBaseValue !== 'function') return false
    try { inst.setBaseValue(Number(value)); return true } catch (e) { return false }
  }
  function attrBase(ent, name) {
    var inst = attrInst(ent, name)
    if (!inst) return 0
    try { if (typeof inst.getBaseValue === 'function') return Number(inst.getBaseValue()) } catch (e0) {}
    return 0
  }

  // ── 난이도 도우미 ────────────────────────────────────────────
  function normDiff(def, id) {
    var k = String(id || 'easy')
    if (k === '쉬움') k = 'easy'
    else if (k === '보통') k = 'normal'
    else if (k === '어려움') k = 'hard'
    if (!def || !def.diffs[k]) k = 'easy'
    return k
  }
  function diffOf(def, id) { return def.diffs[normDiff(def, id)] }
  function diffNameOf(def, id) { return diffOf(def, id).name }

  // ── 보스 개체 판정 ─────────────────────────────────────────────
  function bossDiffOf(ent, def) {
    if (!ent) return 'normal'
    var s = ''
    try { if (ent.persistentData) s = String(ent.persistentData.getString(DIFF_KEY) || '') } catch (e) {}
    if (def && def.diffs[s]) return s
    if (!def) { for (var i = 0; i < BOSS_KEYS.length; i++) { if (BOSSES[BOSS_KEYS[i]].diffs[s]) return s } }
    return 'normal'
  }
  function bossKeyOf(ent) {
    if (!ent) return ''
    var s = ''
    try { if (ent.persistentData) s = String(ent.persistentData.getString(BOSS_PD_KEY) || '') } catch (e) {}
    if (s && BOSSES[s]) return s
    for (var i = 0; i < BOSS_KEYS.length; i++) {
      if (hasTag(ent, BOSSES[BOSS_KEYS[i]].tag)) return BOSS_KEYS[i]
    }
    return ''
  }
  function isCataclysmBoss(ent) {
    if (!ent) return false
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e0) {}
    if (hasTag(ent, CTAG)) return true
    var k = bossKeyOf(ent)
    if (k) return true
    if (hasTag(ent, BASE_TAG)) {
      var tid = entityTypeId(ent)
      for (var i = 0; i < BOSS_KEYS.length; i++) {
        if (tid === BOSSES[BOSS_KEYS[i]].mobId) return true
      }
    }
    return false
  }

  // 난이도 반영 — 속성 base · persistentData 표식 · 태그 · 이름
  function applyBossData(ent, def, diffId) {
    if (!ent || !def) return false
    var d = diffOf(def, diffId)
    var i
    try {
      ent.persistentData.putInt('raks_rpg_mob_level', BOSS_LEVEL)
      ent.persistentData.putInt('raks_rpg_mob_zone', 0)
      ent.persistentData.putString('raks_rpg_mob_kind', 'boss')
      ent.persistentData.putString(DIFF_KEY, d.id)
      ent.persistentData.putString(BOSS_PD_KEY, def.key)
    } catch (e0) {}
    try { ent.addTag(BASE_TAG) } catch (e1) {}
    try { ent.addTag(CTAG) } catch (e2) {}
    try { ent.addTag(def.tag) } catch (e3) {}
    try { if (typeof ent.setCustomName === 'function') ent.setCustomName(Text.of(def.name)) } catch (e4) {}
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e5) {}
    try { if (typeof ent.setPersistenceRequired === 'function') ent.setPersistenceRequired() } catch (e6) {}
    try { if (typeof ent.setNoAi === 'function') ent.setNoAi(false) } catch (e7) {}
    // 원작 기믹 활성 플래그 — Harbinger(Is_Act) · Netherite Monstrosity(is_Awaken) · Scylla(Act) · Ancient Remnant(has_necklace)
    //   소환 NBT(def.summonNbt)로도 넣지만, 코드에서도 한 번 더 확인한다(메서드가 있는 보스만).
    try { if (typeof ent.getIsAct === 'function' && typeof ent.setIsAct === 'function' && !ent.getIsAct()) ent.setIsAct(true) } catch (eA1) {}
    try { if (typeof ent.getIsAwaken === 'function' && typeof ent.setIsAwaken === 'function' && !ent.getIsAwaken()) ent.setIsAwaken(true) } catch (eA2) {}
    try { if (typeof ent.getAct === 'function' && typeof ent.setAct === 'function' && !ent.getAct()) ent.setAct(true) } catch (eA3) {}
    try { if (typeof ent.getNecklace === 'function' && typeof ent.setNecklace === 'function' && !ent.getNecklace()) ent.setNecklace(true) } catch (eA4) {}
    setAttrBase(ent, 'MAX_HEALTH', d.hp)
    setAttrBase(ent, 'ATTACK_DAMAGE', d.atk)
    // 2027-01-01 RRPG 방어 개편 — RRPG 방어력은 ARMOR_TOUGHNESS(난이도별 · def/(def+50)) · 바닐라 ARMOR 0
    //   구 수치(5~12) × 1.5 반올림 → 8~18 (카타클리즘 8종 서열 유지). 실제 경감은 RpgGearStats_Server 의 Pre(LOWEST) 훅.
    setAttrBase(ent, 'ARMOR', 0)
    setAttrBase(ent, 'ARMOR_TOUGHNESS', d.armor)
    setAttrBase(ent, 'KNOCKBACK_RESISTANCE', 1.0)
    setAttrBase(ent, 'FOLLOW_RANGE', Math.max(64, def.arena.r + 8))
    try { if (typeof ent.setHealth === 'function') ent.setHealth(d.hp) } catch (e8) {}
    return true
  }
  // 보스 스펙 유지 — 파티 스케일 모디파이어(ADD_MULTIPLIED_BASE · ADD_VALUE)는 base 와 별개라 지워지지 않는다.
  function ensureBossStats(ent, def) {
    if (!ent || !def) return
    try {
      var d = diffOf(def, bossDiffOf(ent, def))
      var bHp = attrBase(ent, 'MAX_HEALTH')
      if (Math.abs(bHp - d.hp) > 1) setAttrBase(ent, 'MAX_HEALTH', d.hp)
      var bAtk = attrBase(ent, 'ATTACK_DAMAGE')
      if (Math.abs(bAtk - d.atk) > 0.05) setAttrBase(ent, 'ATTACK_DAMAGE', d.atk)
      var bArm = attrBase(ent, 'ARMOR_TOUGHNESS')
      if (Math.abs(bArm - d.armor) > 0.05) setAttrBase(ent, 'ARMOR_TOUGHNESS', d.armor)
      var bVanArm = attrBase(ent, 'ARMOR')
      if (Math.abs(bVanArm) > 0.05) setAttrBase(ent, 'ARMOR', 0)
      var mx = 0, h = 0
      try { mx = Number(ent.getMaxHealth()) } catch (e0) { mx = 0 }
      try { h = Number(ent.getHealth()) } catch (e1) { h = 0 }
      if (mx > 0 && h > mx) { try { ent.setHealth(mx) } catch (e2) {} }
      try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e3) {}
    } catch (e) { warnOnce('stats', e) }
  }

  // ══════════════════════════════════════════════════════════════
  //  아레나 생성 · 판정 — 보스별 def.arena 공용 빌더
  // ══════════════════════════════════════════════════════════════
  function blockIdAt(level, x, y, z) {
    if (!level) return ''
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut >= 0) id = id.substring(0, cut)
        return id
      }
    } catch (e0) {}
    return ''
  }
  function stripState(id) {
    var s = String(id || '')
    var c = s.indexOf('[')
    return c >= 0 ? s.substring(0, c) : s
  }
  function isAirId(id) {
    return !id || id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air'
  }
  function setBlock(level, x, y, z, id) {
    if (!level) return false
    try {
      if (BlockPosCls) { level.setBlock(new BlockPosCls(x, y, z), id, 3); return true }
    } catch (e0) {}
    try { level.getBlock(x, y, z).set(id); return true } catch (e1) {}
    return false
  }
  function fillCmd(server, A, x1, y1, z1, x2, y2, z2, id) {
    if (!server) return false
    var ax = Math.floor(Math.min(x1, x2)), bx = Math.floor(Math.max(x1, x2))
    var ay = Math.floor(Math.min(y1, y2)), by = Math.floor(Math.max(y1, y2))
    var az = Math.floor(Math.min(z1, z2)), bz = Math.floor(Math.max(z1, z2))
    var c = 'execute in ' + DIM + ' run fill ' + ax + ' ' + ay + ' ' + az + ' ' + bx + ' ' + by + ' ' + bz + ' ' + id
    try { server.runCommandSilent(c); ARENA_STAT.fills++; return true } catch (e) { warnOnce('fill', e); return false }
  }
  function rowMaxX(radius, z) {
    var v = radius * radius - z * z
    if (!(v > 0)) return -1
    var m = Math.ceil(Math.sqrt(v)) - 1
    if (m < 0) return -1
    return m
  }
  function rowMinX(radius, z) {
    var v = radius * radius - z * z
    if (!(v > 0)) return 0
    var m = Math.ceil(Math.sqrt(v))
    if (m < 0) m = 0
    return m
  }
  function bandFill(server, A, z, fromR, toR, y1, y2, id) {
    var xo = rowMaxX(toR, z)
    if (xo < 0) return 0
    var xi = rowMinX(fromR, z)
    if (xi > xo) return 0
    var n = 0
    if (xi <= 0) {
      fillCmd(server, A, A.x - xo, y1, A.z + z, A.x + xo, y2, A.z + z, id)
      n++
    } else {
      fillCmd(server, A, A.x - xo, y1, A.z + z, A.x - xi, y2, A.z + z, id)
      fillCmd(server, A, A.x + xi, y1, A.z + z, A.x + xo, y2, A.z + z, id)
      n += 2
    }
    return n
  }
  // 아레나 한 행(z) 빌드 — 지지층 → 바닥 밴드 → 외곽 구조 → 공간 정리 → (수조 물) → 외벽 → 배리어
  function buildRow(server, def, z) {
    var A = def.arena
    var i, xo
    bandFill(server, A, z, 0, A.outerR, A.y - 2, A.y - 1, A.support)
    for (i = 0; i < def.floor.length; i++) {
      bandFill(server, A, z, def.floor[i][0], def.floor[i][1], A.y, A.y, def.floor[i][2])
    }
    for (i = 0; i < def.outer.length; i++) {
      bandFill(server, A, z, def.outer[i][0], def.outer[i][1], A.y + def.outer[i][2], A.y + def.outer[i][3], def.outer[i][4])
    }
    xo = rowMaxX(A.outerR, z)
    if (xo >= 0) fillCmd(server, A, A.x - xo, A.y + 1, A.z + z, A.x + xo, A.y + A.clearH, A.z + z, 'minecraft:air')
    if (A.waterTop > 0) bandFill(server, A, z, 0, A.wallR, A.y + 1, A.y + A.waterTop, 'minecraft:water')
    bandFill(server, A, z, A.wallR, A.wallR + A.wallBand, A.y + 1, A.y + A.wallTop, A.wall)
    bandFill(server, A, z, A.wallR, A.wallR + A.wallBand, A.y + A.barrierFrom, A.y + A.barrierTo, 'minecraft:barrier')
  }

  // ── 장식 도우미 ────────────────────────────────────────────────
  function pushPillar(out, ax, ay, az, deg, r, dy1, dy2, block) {
    var rad = deg * DEG
    var px = Math.round(ax + Math.cos(rad) * r)
    var pz = Math.round(az + Math.sin(rad) * r)
    for (var y = dy1; y <= dy2; y++) out.push([px, ay + y, pz, block])
  }
  function pushArch(out, ax, ay, az, dz, postH, postBlock, midBlock, beamBlock, hangBlock, chainBlock) {
    var gz = az + dz
    var y, k
    for (y = 1; y <= postH; y++) {
      out.push([ax - 3, ay + y, gz, (y === 1 || y === 6) ? midBlock : postBlock])
      out.push([ax + 3, ay + y, gz, (y === 1 || y === 6) ? midBlock : postBlock])
    }
    for (k = -3; k <= 3; k++) out.push([ax + k, ay + postH + 1, gz, beamBlock])
    if (chainBlock) {
      for (k = -2; k <= 2; k += 2) {
        out.push([ax + k, ay + postH, gz, chainBlock])
        out.push([ax + k, ay + postH - 1, gz, hangBlock])
      }
    } else {
      for (k = -2; k <= 2; k += 2) out.push([ax + k, ay + postH, gz, hangBlock])
    }
  }
  function pushSpokes(out, A, count, offsetDeg, fromR, toR, block, skipList) {
    var i, j, r, px, pz, rad, skip
    for (i = 0; i < count; i++) {
      rad = (offsetDeg + i * (360 / count)) * DEG
      for (r = fromR; r <= toR + 0.001; r += 0.5) {
        skip = false
        for (j = 0; j < skipList.length; j++) {
          if (r > skipList[j][0] && r < skipList[j][1]) { skip = true; break }
        }
        if (skip) continue
        px = Math.round(A.x + Math.cos(rad) * r)
        pz = Math.round(A.z + Math.sin(rad) * r)
        out.push([px, A.y, pz, block])
      }
    }
  }

  // 보스별 장식 목록 [x, y, z, id]
  function buildDecoList(def) {
    var A = def.arena
    var out = []
    var ax = A.x, ay = A.y, az = A.z
    var i, k, ang, gz, y
    var k1 = def.key

    if (k1 === 'maledictus') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 56.5, 1, 2, 'minecraft:deepslate_bricks')
        pushPillar(out, ax, ay, az, ang, 56.5, 3, 5, 'minecraft:packed_ice')
        pushPillar(out, ax, ay, az, ang, 56.5, 6, 6, 'minecraft:blue_ice')
        pushPillar(out, ax, ay, az, ang, 56.5, 7, 7, 'minecraft:chiseled_deepslate')
        pushPillar(out, ax, ay, az, ang, 56.5, 8, 8, 'minecraft:soul_lantern')
      }
      for (i = 0; i < 8; i++) {
        ang = 22.5 + i * 45
        pushPillar(out, ax, ay, az, ang, 46, 1, 2, 'minecraft:packed_ice')
        pushPillar(out, ax, ay, az, ang, 46, 3, 7, 'minecraft:blue_ice')
        pushPillar(out, ax, ay, az, ang, 46, 8, 8, 'minecraft:packed_ice')
        pushPillar(out, ax, ay, az, ang, 46, 9, 9, 'minecraft:soul_lantern')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 63.6, 1, 1, 'minecraft:deepslate_bricks')
        pushPillar(out, ax, ay, az, ang, 63.6, 2, 3, 'minecraft:packed_ice')
        pushPillar(out, ax, ay, az, ang, 63.6, 4, 4, 'minecraft:chiseled_deepslate')
        pushPillar(out, ax, ay, az, ang, 63.6, 5, 5, 'minecraft:soul_lantern')
      }
      for (i = 0; i < 24; i++) pushPillar(out, ax, ay, az, i * 15, 60.9, 3, 3, 'minecraft:chiseled_deepslate')
      for (i = 0; i < 4; i++) {
        ang = 45 + i * 90
        pushPillar(out, ax, ay, az, ang, 50, 1, 2, 'minecraft:deepslate_bricks')
        pushPillar(out, ax, ay, az, ang, 50, 3, 3, 'minecraft:soul_campfire')
      }
      pushSpokes(out, A, 8, 22.5, 9, 58, 'minecraft:packed_ice', [[16, 17.2], [30, 31.2], [44, 45.2], [58, 60]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 10, 'minecraft:deepslate_bricks', 'minecraft:chiseled_deepslate', 'minecraft:blue_ice', 'minecraft:soul_lantern', null)
      return out
    }

    if (k1 === 'ignis') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 56.5, 1, 2, 'minecraft:blackstone')
        pushPillar(out, ax, ay, az, ang, 56.5, 3, 5, 'minecraft:nether_bricks')
        pushPillar(out, ax, ay, az, ang, 56.5, 6, 7, 'minecraft:polished_blackstone_bricks')
        pushPillar(out, ax, ay, az, ang, 56.5, 8, 8, 'minecraft:soul_lantern')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 63.7, -1, 0, 'minecraft:nether_bricks')
        pushPillar(out, ax, ay, az, ang, 63.7, 1, 6, 'minecraft:nether_bricks')
        pushPillar(out, ax, ay, az, ang, 63.7, 7, 7, 'minecraft:chiseled_polished_blackstone')
        pushPillar(out, ax, ay, az, ang, 63.7, 8, 8, 'minecraft:polished_blackstone_bricks')
        pushPillar(out, ax, ay, az, ang, 63.7, 9, 9, 'minecraft:lava_cauldron')
      }
      for (i = 0; i < 4; i++) {
        ang = 45 + i * 90
        pushPillar(out, ax, ay, az, ang, 50, 1, 2, 'minecraft:nether_bricks')
        pushPillar(out, ax, ay, az, ang, 50, 3, 3, 'minecraft:lava_cauldron')
      }
      pushSpokes(out, A, 8, 22.5, 9, 58, 'minecraft:magma_block', [[17, 18.4], [29, 30.4], [44, 45.4], [58, 60]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:polished_blackstone_bricks', 'minecraft:chiseled_polished_blackstone', 'minecraft:gilded_blackstone', 'minecraft:soul_lantern', 'minecraft:chain')
      return out
    }

    if (k1 === 'scylla') {
      for (i = 0; i < 16; i++) {
        ang = 11.25 + i * 22.5
        pushPillar(out, ax, ay, az, ang, 56, 1, 2, 'minecraft:quartz_bricks')
        pushPillar(out, ax, ay, az, ang, 56, 3, 8, 'minecraft:quartz_pillar')
        pushPillar(out, ax, ay, az, ang, 56, 9, 9, 'minecraft:chiseled_quartz_block')
        pushPillar(out, ax, ay, az, ang, 56, 10, 10, 'minecraft:copper_block')
        pushPillar(out, ax, ay, az, ang, 56, 11, 11, 'minecraft:lightning_rod')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 63.4, 1, 2, 'minecraft:dark_prismarine')
        pushPillar(out, ax, ay, az, ang, 63.4, 3, 6, 'minecraft:prismarine_bricks')
        pushPillar(out, ax, ay, az, ang, 63.4, 7, 7, 'minecraft:sea_lantern')
        pushPillar(out, ax, ay, az, ang, 63.4, 8, 8, 'minecraft:quartz_block')
        pushPillar(out, ax, ay, az, ang, 63.4, 9, 9, 'minecraft:lightning_rod')
      }
      for (i = 0; i < 4; i++) {
        ang = 45 + i * 90
        pushPillar(out, ax, ay, az, ang, 50, 1, 2, 'minecraft:prismarine_bricks')
        pushPillar(out, ax, ay, az, ang, 50, 3, 3, 'minecraft:chiseled_quartz_block')
        pushPillar(out, ax, ay, az, ang, 50, 4, 4, 'minecraft:sea_lantern')
      }
      pushSpokes(out, A, 8, 0, 9, 58, 'minecraft:smooth_quartz', [[17, 18.4], [31, 32.6], [45, 46.2], [58, 60]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:quartz_pillar', 'minecraft:chiseled_quartz_block', 'minecraft:oxidized_copper', 'minecraft:sea_lantern', null)
      gz = az + A.entry.dz + 8
      out.push([ax - 3, ay + 12, gz, 'minecraft:lightning_rod'])
      out.push([ax + 3, ay + 12, gz, 'minecraft:lightning_rod'])
      return out
    }

    if (k1 === 'ender_guardian') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 56.5, 1, 2, 'minecraft:obsidian')
        pushPillar(out, ax, ay, az, ang, 56.5, 3, 8, 'minecraft:purpur_pillar')
        pushPillar(out, ax, ay, az, ang, 56.5, 9, 9, 'minecraft:amethyst_block')
        pushPillar(out, ax, ay, az, ang, 56.5, 10, 10, 'minecraft:end_rod')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 63.5, 1, 2, 'minecraft:end_stone_bricks')
        pushPillar(out, ax, ay, az, ang, 63.5, 3, 5, 'minecraft:obsidian')
        pushPillar(out, ax, ay, az, ang, 63.5, 6, 8, 'minecraft:purpur_pillar')
        pushPillar(out, ax, ay, az, ang, 63.5, 9, 9, 'minecraft:end_rod')
      }
      for (i = 0; i < 8; i++) {
        ang = 22.5 + i * 45
        pushPillar(out, ax, ay, az, ang, 46, 1, 2, 'minecraft:amethyst_block')
        pushPillar(out, ax, ay, az, ang, 46, 3, 3, 'minecraft:amethyst_cluster[facing=up]')
      }
      for (i = 0; i < 24; i++) pushPillar(out, ax, ay, az, i * 15, 60.9, 3, 3, 'minecraft:end_stone_bricks')
      pushSpokes(out, A, 8, 22.5, 9, 58, 'minecraft:end_stone_bricks', [[17, 18.4], [31, 32], [45, 46.4], [58, 60]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:purpur_block', 'minecraft:obsidian', 'minecraft:obsidian', 'minecraft:end_rod[facing=down]', null)
      return out
    }

    if (k1 === 'harbinger') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 60, 1, 2, 'minecraft:iron_block')
        pushPillar(out, ax, ay, az, ang, 60, 3, 6, 'minecraft:deepslate_tiles')
        pushPillar(out, ax, ay, az, ang, 60, 7, 7, 'minecraft:cut_copper')
        pushPillar(out, ax, ay, az, ang, 60, 8, 8, 'minecraft:deepslate_bricks')
        pushPillar(out, ax, ay, az, ang, 60, 9, 9, 'minecraft:redstone_lamp[lit=true]')
        pushPillar(out, ax, ay, az, ang, 60, 10, 10, 'minecraft:lightning_rod')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 67.6, 1, 3, 'minecraft:deepslate_tiles')
        pushPillar(out, ax, ay, az, ang, 67.6, 4, 4, 'minecraft:iron_block')
        pushPillar(out, ax, ay, az, ang, 67.6, 5, 6, 'minecraft:oxidized_copper')
        pushPillar(out, ax, ay, az, ang, 67.6, 7, 7, 'minecraft:chiseled_deepslate')
        pushPillar(out, ax, ay, az, ang, 67.6, 8, 8, 'minecraft:redstone_lamp[lit=true]')
      }
      for (i = 0; i < 4; i++) {
        ang = 45 + i * 90
        pushPillar(out, ax, ay, az, ang, 54, 1, 1, 'minecraft:iron_block')
        pushPillar(out, ax, ay, az, ang, 54, 2, 2, 'minecraft:blast_furnace')
      }
      pushSpokes(out, A, 8, 22.5, 9, 62, 'minecraft:deepslate_tiles', [[18, 19.6], [33.4, 34.4], [46, 47.4], [62, 64]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:deepslate_bricks', 'minecraft:iron_block', 'minecraft:iron_block', 'minecraft:redstone_lamp[lit=true]', 'minecraft:chain')
      return out
    }

    if (k1 === 'netherite_monstrosity') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 66.5, 1, 2, 'minecraft:polished_blackstone_bricks')
        pushPillar(out, ax, ay, az, ang, 66.5, 3, 7, 'minecraft:basalt')
        pushPillar(out, ax, ay, az, ang, 66.5, 8, 8, 'minecraft:netherite_block')
        pushPillar(out, ax, ay, az, ang, 66.5, 9, 9, 'minecraft:polished_basalt')
        pushPillar(out, ax, ay, az, ang, 66.5, 10, 10, 'minecraft:chiseled_polished_blackstone')
        pushPillar(out, ax, ay, az, ang, 66.5, 11, 11, 'minecraft:anvil')
      }
      for (i = 0; i < 12; i++) {
        ang = i * 30
        pushPillar(out, ax, ay, az, ang, 73.6, -1, 5, 'minecraft:nether_bricks')
        pushPillar(out, ax, ay, az, ang, 73.6, 6, 6, 'minecraft:polished_blackstone_bricks')
        pushPillar(out, ax, ay, az, ang, 73.6, 7, 7, 'minecraft:gilded_blackstone')
        pushPillar(out, ax, ay, az, ang, 73.6, 8, 8, 'minecraft:lava_cauldron')
      }
      for (i = 0; i < 4; i++) {
        ang = 45 + i * 90
        pushPillar(out, ax, ay, az, ang, 59, 1, 2, 'minecraft:blackstone')
        pushPillar(out, ax, ay, az, ang, 59, 3, 3, 'minecraft:lava_cauldron')
      }
      for (i = 0; i < 24; i++) pushPillar(out, ax, ay, az, i * 15, 70.9, 4, 4, 'minecraft:chiseled_polished_blackstone')
      pushSpokes(out, A, 8, 22.5, 9, 68, 'minecraft:polished_blackstone_bricks', [[20, 21.6], [36, 37.4], [52, 53.4], [68, 70]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:polished_blackstone_bricks', 'minecraft:netherite_block', 'minecraft:netherite_block', 'minecraft:soul_lantern', 'minecraft:chain')
      return out
    }

    if (k1 === 'ancient_remnant') {
      for (i = 0; i < 4; i++) {
        ang = i * 90
        pushPillar(out, ax, ay, az, ang, 66, 1, 3, 'minecraft:chiseled_sandstone')
        pushPillar(out, ax, ay, az, ang, 66, 4, 12, 'minecraft:smooth_sandstone')
        pushPillar(out, ax, ay, az, ang, 66, 13, 13, 'minecraft:chiseled_sandstone')
        pushPillar(out, ax, ay, az, ang, 66, 14, 14, 'minecraft:gold_block')
      }
      for (i = 0; i < 8; i++) {
        ang = 22.5 + i * 45
        pushPillar(out, ax, ay, az, ang, 55, 1, 2, 'minecraft:cut_sandstone')
        pushPillar(out, ax, ay, az, ang, 55, 3, 6, 'minecraft:sandstone')
        pushPillar(out, ax, ay, az, ang, 55, 7, 7, 'minecraft:chiseled_sandstone')
        pushPillar(out, ax, ay, az, ang, 55, 8, 8, 'minecraft:lantern')
      }
      for (i = 0; i < 24; i++) pushPillar(out, ax, ay, az, i * 15, 72.9, 3, 3, 'minecraft:chiseled_sandstone')
      pushSpokes(out, A, 8, 22.5, 9, 70, 'minecraft:cut_sandstone', [[20, 21.6], [36, 38], [54, 55.4], [70, 72]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 11, 'minecraft:sandstone', 'minecraft:chiseled_sandstone', 'minecraft:gold_block', 'minecraft:lantern', null)
      return out
    }

    if (k1 === 'leviathan') {
      for (i = 0; i < 12; i++) {
        ang = 15 + i * 30
        pushPillar(out, ax, ay, az, ang, 66.5, 1, 4, 'minecraft:prismarine_bricks')
        pushPillar(out, ax, ay, az, ang, 66.5, 5, 6, 'minecraft:dark_prismarine')
        pushPillar(out, ax, ay, az, ang, 66.5, 7, 7, 'minecraft:tube_coral_block')
        pushPillar(out, ax, ay, az, ang, 66.5, 8, 9, 'minecraft:sea_lantern')
      }
      for (i = 0; i < 8; i++) {
        ang = 22.5 + i * 45
        pushPillar(out, ax, ay, az, ang, 47, 1, 3, 'minecraft:prismarine')
        pushPillar(out, ax, ay, az, ang, 47, 4, 5, 'minecraft:brain_coral_block')
        pushPillar(out, ax, ay, az, ang, 47, 6, 6, 'minecraft:sea_lantern')
      }
      for (i = 0; i < 24; i++) pushPillar(out, ax, ay, az, i * 15, 72.9, 8, 8, 'minecraft:sea_lantern')
      pushSpokes(out, A, 8, 22.5, 9, 70, 'minecraft:dark_prismarine', [[20, 21.6], [36, 37.2], [52, 53.4], [68, 72]])
      pushArch(out, ax, ay, az, A.entry.dz + 8, 9, 'minecraft:prismarine_bricks', 'minecraft:sea_lantern', 'minecraft:dark_prismarine', 'minecraft:sea_lantern', null)
      return out
    }
    return out
  }
  function placeDeco(server, level, it) {
    if (!it) return
    var id = String(it[3])
    if (id.indexOf('[') >= 0) {
      cmd(server, 'execute in ' + DIM + ' run setblock ' + it[0] + ' ' + it[1] + ' ' + it[2] + ' ' + id)
      return
    }
    setBlock(level, it[0], it[1], it[2], id)
  }

  // 바닥 밴드에서 반지름 radius 에 해당하는 블록
  function bandBlockAt(def, radius) {
    var fl = def.floor
    for (var i = 0; i < fl.length; i++) {
      if (radius >= fl[i][0] && radius < fl[i][1]) return fl[i][2]
    }
    return ''
  }
  // 아레나 판정 — 중앙 바닥 · 공기/물 · 바닥 밴드 2점 · 외벽 · 배리어 · 원 밖 공백
  function isArenaBuilt(level, def) {
    if (!level || !def) return false
    var A = def.arena
    var cx = Math.floor(A.wallR + A.wallBand * 0.5)
    if (stripState(blockIdAt(level, A.x, A.y, A.z)) !== stripState(bandBlockAt(def, 0.5))) return false
    if (A.waterTop > 0) {
      if (blockIdAt(level, A.x, A.y + 1, A.z) !== 'minecraft:water') return false
    } else {
      if (!isAirId(blockIdAt(level, A.x, A.y + 1, A.z))) return false
    }
    var r1 = Math.floor(A.r * 0.5), r2 = Math.floor(A.r * 0.9)
    var ang = 7 * DEG
    var o1x = Math.round(Math.cos(ang) * r1), o1z = Math.round(Math.sin(ang) * r1)
    var o2x = Math.round(Math.cos(ang) * r2), o2z = Math.round(Math.sin(ang) * r2)
    var rad1 = Math.sqrt(o1x * o1x + o1z * o1z), rad2 = Math.sqrt(o2x * o2x + o2z * o2z)
    if (stripState(blockIdAt(level, A.x + o1x, A.y, A.z + o1z)) !== stripState(bandBlockAt(def, rad1))) return false
    if (stripState(blockIdAt(level, A.x + o2x, A.y, A.z + o2z)) !== stripState(bandBlockAt(def, rad2))) return false
    if (blockIdAt(level, A.x + cx, A.y + 1, A.z) !== A.wall) return false
    if (blockIdAt(level, A.x + cx, A.y + A.barrierFrom, A.z) !== 'minecraft:barrier') return false
    if (blockIdAt(level, A.x + cx, A.y + A.barrierTo, A.z) !== 'minecraft:barrier') return false
    var corner = Math.ceil(A.outerR * 0.8)
    if (!isAirId(blockIdAt(level, A.x + corner, A.y, A.z + corner))) return false
    return true
  }
  function arenaMarked(server, def) {
    try { return String(server.persistentData.getString(def.arenaKey) || '') === '1' } catch (e) { return false }
  }
  function arenaReady(server, key) {
    if (!server) return false
    var def = BOSSES[key]
    if (!def) return false
    if (BUILD && BUILD.bossKey === key) return false
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return false
    if (!arenaMarked(server, def)) return false
    return isArenaBuilt(level, def)
  }
  function buildLockObj() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.buildLock) return global.RRPGWorld.buildLock
    } catch (e0) {}
    return null
  }
  function releaseBuildLock(b) {
    var lk = buildLockObj()
    if (!lk || !b || !b.locked) return
    try { if (typeof lk.release === 'function') lk.release(BUILD_LOCK_OWNER, 'cataclysm_arena_done') } catch (e) {}
    b.locked = false
  }
  function startBuildJob(server, key, force, reason, diffId) {
    var def = BOSSES[key]
    if (!def) return null
    if (BUILD) {
      if (force && BUILD.bossKey === key) BUILD.force = true
      return BUILD
    }
    var A = def.arena
    var fl = Math.ceil(A.clearR)
    try { server.runCommandSilent('execute in ' + DIM + ' run forceload add ' + (A.x - fl) + ' ' + (A.z - fl) + ' ' + (A.x + fl) + ' ' + (A.z + fl)) } catch (eFl) { fullMsg('forceload', eFl) }
    var half = Math.ceil(A.outerR)
    BUILD = {
      server: server, bossKey: key, z: -half, maxZ: half, phase: 'rows', force: !!force, reason: String(reason || ''),
      deco: null, decoIdx: 0, decoDone: 0,
      locked: false, startedAt: Date.now(), rowsDone: 0, totalRows: half * 2 + 1,
      diff: normDiff(def, diffId || CUR_DIFF[key] || 'easy')
    }
    return BUILD
  }
  function stepBuild(server) {
    if (!BUILD || !server) return
    var b = BUILD
    var def = BOSSES[b.bossKey]
    if (!def) { BUILD = null; return }
    var lk = buildLockObj()
    if (lk) {
      try {
        if (typeof lk.isPaused === 'function' && lk.isPaused(server)) return
        if (!b.locked) {
          if (typeof lk.busy === 'function' && lk.busy()) return
          var got = true
          if (typeof lk.acquire === 'function') got = !!lk.acquire(BUILD_LOCK_OWNER, 'rrpg_boss_cataclysm_arena')
          if (!got) return
          b.locked = true
        }
      } catch (eLk) { warnOnce('buildLock', eLk) }
    }
    var n = 0
    if (b.phase === 'rows') {
      while (b.z <= b.maxZ && n < BUILD_ROWS_PER_TICK) {
        buildRow(server, def, b.z)
        b.z++
        b.rowsDone++
        n++
      }
      if (b.z > b.maxZ) {
        ARENA_STAT.rows += b.rowsDone
        b.phase = 'deco'
      }
      return
    }
    if (b.phase === 'deco') {
      var level = null
      try { level = server.getLevel(DIM) } catch (eLv) { level = null }
      if (!level) return
      if (!b.deco) b.deco = buildDecoList(def)
      var c = 0
      while (b.decoIdx < b.deco.length && c < DECO_BLOCKS_PER_TICK) {
        placeDeco(server, level, b.deco[b.decoIdx])
        b.decoIdx++
        c++
      }
      if (b.decoIdx >= b.deco.length) {
        b.decoDone = b.deco.length
        ARENA_STAT.deco += b.decoDone
        b.phase = 'done'
        try { server.persistentData.putString(def.arenaKey, '1') } catch (ePk) {}
        ARENA_STAT.built++
        releaseBuildLock(b)
        BUILD = null
        onBuildDone(server, b, def)
      }
    }
  }
  function onBuildDone(server, b, def) {
    var A = def.arena
    try {
      console.info(TAG + ' 아레나 「' + def.name + '」 생성 완료 — ' + DIM + ' (' + A.x + ',' + A.y + ',' + A.z + ') r=' + A.r +
        ' (지름 ' + (A.r * 2) + ') · 외곽 r=' + A.outerR + ' · 장식 ' + b.decoDone + '블록 · 행 ' + b.totalRows +
        ' · ' + (Date.now() - b.startedAt) + 'ms · FallingBlock 0')
    } catch (eL) {}
    var pls = playersOf(server)
    var i, j, q, p
    var left = []
    for (i = 0; i < PENDING_ENTER.length; i++) {
      q = PENDING_ENTER[i]
      if (q.bossKey !== b.bossKey) { left.push(q); continue }
      p = null
      for (j = 0; j < pls.length; j++) { if (playerKey(pls[j]) === q.key) { p = pls[j]; break } }
      if (p) enterArrive(server, p, q.bossKey, q.diff || b.diff)
    }
    PENDING_ENTER = left
    if (PENDING_ENTER.length > 0 && !BUILD) {
      var nk = PENDING_ENTER[0].bossKey
      if (!arenaReady(server, nk)) startBuildJob(server, nk, false, 'queue', PENDING_ENTER[0].diff)
    }
  }
  function queuePendingEnter(p, bossKey, diffId) {
    var k = playerKey(p)
    var def = BOSSES[bossKey]
    for (var i = 0; i < PENDING_ENTER.length; i++) {
      if (PENDING_ENTER[i].key === k && PENDING_ENTER[i].bossKey === bossKey) {
        if (diffId) PENDING_ENTER[i].diff = normDiff(def, diffId)
        return
      }
    }
    PENDING_ENTER.push({ key: k, name: nameOf(p), bossKey: bossKey, diff: normDiff(def, diffId || CUR_DIFF[bossKey] || 'easy') })
  }

  // ══════════════════════════════════════════════════════════════
  //  아레나 · 보스 판정
  // ══════════════════════════════════════════════════════════════
  function inArenaOf(p, key) {
    if (!p) return false
    var def = BOSSES[key]
    if (!def) return false
    if (entityDimId(p) !== DIM) return false
    var A = def.arena
    var dx = Number(p.x) - A.x, dz = Number(p.z) - A.z
    if (!isFinite(dx) || !isFinite(dz)) return false
    var lim = A.r + 8
    return (dx * dx + dz * dz) <= lim * lim
  }
  function arenaKeyAt(p) {
    if (!p || entityDimId(p) !== DIM) return ''
    for (var i = 0; i < BOSS_KEYS.length; i++) {
      if (inArenaOf(p, BOSS_KEYS[i])) return BOSS_KEYS[i]
    }
    return ''
  }
  function inAnyArena(p) { return arenaKeyAt(p) !== '' }
  function inArena(p, key) {
    if (key) return inArenaOf(p, key)
    return inAnyArena(p)
  }
  function arenaBosses(level, def) {
    var out = []
    if (!level || !def) return out
    var all = allEntitiesOf(level)
    var A = def.arena
    var lim = (A.r + 14) * (A.r + 14)
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !isCataclysmBoss(e)) continue
      var k = bossKeyOf(e)
      var sameType = entityTypeId(e) === def.mobId
      if (k !== def.key && !(k === '' && sameType) && !hasTag(e, def.tag)) continue
      var dx = Number(e.x) - A.x, dz = Number(e.z) - A.z
      if (dx * dx + dz * dz <= lim) out.push(e)
    }
    return out
  }
  function nearestBoss(list, x, y, z) {
    var best = null
    var bestD = Infinity
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d < bestD) { bestD = d; best = e }
    }
    return best
  }
  function anyPlayerInArenaOf(server, key) {
    var def = BOSSES[key]
    if (!def) return false
    var pls = playersOf(server)
    for (var i = 0; i < pls.length; i++) { if (inArenaOf(pls[i], key)) return true }
    return false
  }
  function arenaPlayers(server, def, extra) {
    var out = []
    var pls = playersOf(server)
    var A = def.arena
    var lim = A.r + (Number(extra) || 0)
    var lim2 = lim * lim
    for (var i = 0; i < pls.length; i++) {
      var p = pls[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      var dx = Number(p.x) - A.x, dz = Number(p.z) - A.z
      if (!isFinite(dx) || !isFinite(dz)) continue
      if (dx * dx + dz * dz <= lim2) out.push(p)
    }
    return out
  }
  function discardTagged(level, tag) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }
  function discardTaggedNear(level, tag, cx, cz, radius) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    var r2 = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      if (dist2(e.x, e.z, cx, cz) > r2) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }
  // 보스 소환물 정리 — cataclysm:* 개체(보스·룬·폭풍·미사일 등)를 아레나 반경 안에서 제거
  function discardCataclysmNear(level, def, radius) {
    if (!level || !def) return 0
    var all = allEntitiesOf(level)
    var A = def.arena
    var n = 0
    var r2 = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || isPlayerLike(e)) continue
      var tid = entityTypeId(e)
      if (tid.indexOf('cataclysm:') !== 0) continue
      if (dist2(e.x, e.z, A.x, A.z) > r2) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }

  // 보스 출현 — 아레나 중앙에 1마리 (이미 있으면 중복 소환 금지)
  function spawnBossAtCenterIfNone(server, def, diffId) {
    var level = server ? server.getLevel(DIM) : null
    if (!level) return { spawned: false, count: 0, diff: normDiff(def, diffId), boss: null }
    var have = arenaBosses(level, def)
    if (have.length > 0) return { spawned: false, count: have.length, diff: bossDiffOf(have[0], def), boss: have[0] }
    var dd = diffOf(def, diffId || CUR_DIFF[def.key] || 'easy')
    var A = def.arena
    var sx = A.x + A.center.dx + 0.5
    var sy = A.y + (A.spawnDy || 1)
    var sz = A.z + A.center.dz + 0.5
    var nbt = '{Tags:["' + BASE_TAG + '","' + CTAG + '","' + def.tag + '"],PersistenceRequired:1b,CustomNameVisible:0b' + (def.summonNbt || '') + '}'
    cmd(server, 'execute in ' + DIM + ' run summon ' + def.mobId + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt)
    var ent = nearestBoss(arenaBosses(level, def), sx, sy, sz)
    if (!ent) {
      try { console.error(TAG + ' 보스 소환 실패 — summon 후 엔티티를 찾지 못했습니다 (' + def.mobId + ' @ ' + sx + ',' + sy + ',' + sz + ')') } catch (eL) {}
      return { spawned: false, count: 0, diff: dd.id, boss: null }
    }
    applyBossData(ent, def, dd.id)
    return { spawned: true, count: arenaBosses(level, def).length, diff: dd.id, boss: ent }
  }

  // ══════════════════════════════════════════════════════════════
  //  입장 · 퇴장 · 복귀
  // ══════════════════════════════════════════════════════════════
  function entryKeyOf(p) { return uuidStr(p) || nameOf(p) }
  function captureEntryPos(p) {
    if (!p) return false
    var k = entryKeyOf(p)
    if (!k) return false
    var x = Number(p.x), y = Number(p.y), z = Number(p.z)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false
    var yaw = 0, pitch = 0
    try { yaw = Number(p.getYaw()) } catch (e0) { try { yaw = Number(p.getYRot()) } catch (e1) {} }
    try { pitch = Number(p.getPitch()) } catch (e2) { try { pitch = Number(p.getXRot()) } catch (e3) {} }
    if (!isFinite(yaw)) yaw = 0
    if (!isFinite(pitch)) pitch = 0
    ENTRY_POS[k] = { dim: entityDimId(p) || DIM, x: x, y: y, z: z, yaw: yaw, pitch: pitch }
    return true
  }
  function passableId(id) {
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') return true
    return id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' || id === 'minecraft:fern' || id === 'minecraft:large_fern' ||
      id === 'minecraft:vine' || id === 'minecraft:glow_lichen' || id === 'minecraft:moss_carpet' || id === 'minecraft:snow' ||
      id === 'minecraft:dandelion' || id === 'minecraft:poppy' || id === 'minecraft:blue_orchid' || id === 'minecraft:oxeye_daisy' ||
      id === 'minecraft:cornflower' || id === 'minecraft:pink_petals' || id === 'minecraft:red_mushroom' || id === 'minecraft:brown_mushroom' ||
      id === 'minecraft:lily_of_the_valley' || id === 'minecraft:azure_bluet' || id === 'minecraft:allium' || id === 'minecraft:torchflower' ||
      id === 'minecraft:dead_bush' || id.indexOf('_tulip') > 0 || id.indexOf('_flower') > 0
  }
  function spotFree(level, x, y, z) {
    if (!level) return false
    var bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z)
    var a = blockIdAt(level, bx, by, bz)
    var b = blockIdAt(level, bx, by + 1, bz)
    if (a && !passableId(a)) return false
    if (b && !passableId(b)) return false
    return true
  }
  function tpToArena(server, p, def) {
    if (!p || !def) return false
    var A = def.arena
    var ex = A.x + A.entry.dx + 0.5
    var ey = A.y + (A.waterTop > 0 ? 3 : 1)
    var ez = A.z + A.entry.dz + 0.5
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0')
  }
  function tpBack(server, p) {
    if (!p) return false
    var u = entryKeyOf(p)
    var e = ENTRY_POS[u]
    if (e && isFinite(e.x) && isFinite(e.y) && isFinite(e.z)) {
      var tdim = e.dim || DIM
      var lv = null
      try { lv = server ? server.getLevel(tdim) : null } catch (e0) { lv = null }
      if (lv && spotFree(lv, e.x, e.y, e.z)) {
        var okTp = cmd(server, 'execute in ' + tdim + ' run tp ' + nameOf(p) + ' ' + e.x + ' ' + e.y + ' ' + e.z + ' ' + e.yaw + ' ' + e.pitch)
        try { delete ENTRY_POS[u] } catch (e1) {}
        return okTp
      }
    }
    // 폴백 — 시작의 섬 시작 지점 (-497, 68, 269)
    try {
      var fb = FALLBACK_RETURN
      var lvF = server ? server.getLevel(fb.dim) : null
      if (lvF) {
        var r = cmd(server, 'execute in ' + fb.dim + ' run tp ' + nameOf(p) + ' ' + fb.x + ' ' + fb.y + ' ' + fb.z + ' 0 0')
        try { delete ENTRY_POS[u] } catch (e2) {}
        return r
      }
    } catch (eF) {}
    try { delete ENTRY_POS[u] } catch (e3) {}
    return false
  }
  function processReturns(server) {
    if (!RETURN_QUEUE.length) return
    var players = playersOf(server)
    for (var i = RETURN_QUEUE.length - 1; i >= 0; i--) {
      var q = RETURN_QUEUE[i]
      if (TICK < q.atTick) continue
      RETURN_QUEUE.splice(i, 1)
      for (var j = 0; j < q.keys.length; j++) {
        for (var k = 0; k < players.length; k++) {
          var p = players[k]
          if ((uuidStr(p) || nameOf(p)) === q.keys[j] && entityDimId(p) === DIM && alive(p)) {
            tpBack(server, p)
            break
          }
        }
      }
    }
  }
  // 레비아탄 수중 버프 — 입장 시 · 전투 중 5초마다 (물 밖 불멸 대응)
  function giveLeviathanBuffs(server, p) {
    if (!server || !p) return
    var nm = nameOf(p)
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nm + ' minecraft:water_breathing 720 0 true')
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nm + ' minecraft:night_vision 720 0 true')
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nm + ' minecraft:dolphins_grace 720 0 true')
  }
  // ── /rrpg보스 나가기 지원 (RpgBossSpore_Server_v1.js 명령 트리 → S.cataclysm.inArena / leaveFromCommand) ──
  function leaveFromCommand(server, p) {
    if (!server || !p) return false
    if (entityDimId(p) !== DIM) return false
    var k = arenaKeyAt(p)
    if (!k) return false
    var def = BOSSES[k]
    var ok = tpBack(server, p)
    if (!ok) {
      tell(p, '§c[' + def.name + '] 입장했던 자리로 복귀하지 못했습니다.')
      return false
    }
    actionBar(p, '§b[' + def.name + '] §f입장했던 자리로 복귀했습니다.')
    if (FIGHT) refreshParticipants(server)
    return true
  }
  function replyText(ctx, t, p) {
    var s = String(t)
    if (p) { tell(p, s); return }
    try { if (ctx && ctx.source) { ctx.source.sendSuccess(Text.of(s), false); return } } catch (e0) {}
    try { if (ctx && ctx.source) { ctx.source.sendSystemMessage(Text.of(s)); return } } catch (e1) {}
  }
  function enterArrive(server, p, key, diffId) {
    if (!server || !p) return false
    var def = BOSSES[key]
    if (!def) return false
    var dd = diffOf(def, diffId || CUR_DIFF[key] || 'easy')
    tpToArena(server, p, def)
    if (key === 'leviathan') giveLeviathanBuffs(server, p)
    var sp = spawnBossAtCenterIfNone(server, def, dd.id)
    var curDiff = diffOf(def, sp.diff || dd.id)
    tell(p, '§8[' + def.name + '] §f「' + arenaTitle(def) + '」 입구로 이동했습니다. §7(r=' + def.arena.r + ' · 난이도 ' + dd.name + ')')
    if (sp.spawned) {
      startFight(server, def, sp.boss, dd.id)
      tell(p, '§7 · 아레나 중앙에 ' + def.name + '가 깨어났습니다. §f[' + curDiff.name + '] 체력 ' + fmtNum(curDiff.hp) + ' · 공격력 ' + curDiff.atk + ' · 방어 ' + curDiff.armor)
      tell(p, '§7 · ' + def.tip + ' §7· 퇴장: /rrpg보스 나가기')
    } else if (sp.count > 0) {
      if (!FIGHT && sp.boss) startFight(server, def, sp.boss, sp.diff || dd.id)
      tell(p, '§7 · 아레나에 이미 ' + def.name + '가 있습니다. §f(현재 난이도: ' + curDiff.name + ' · 체력 ' + fmtNum(curDiff.hp) + ')')
    } else {
      tell(p, '§c · ' + def.name + ' 소환에 실패했습니다 — 서버 로그를 확인하세요.')
    }
    refreshParticipants(server)
    return true
  }
  function arenaTitle(def) {
    if (def.key === 'maledictus') return '서리 감옥'
    if (def.key === 'ignis') return '불타는 투기장'
    if (def.key === 'scylla') return '아크로폴리스'
    if (def.key === 'ender_guardian') return '무너진 성채'
    if (def.key === 'harbinger') return '고대 공장'
    if (def.key === 'netherite_monstrosity') return '영혼의 대장간'
    if (def.key === 'ancient_remnant') return '저주받은 피라미드'
    if (def.key === 'leviathan') return '침몰한 도시'
    return def.name
  }
  // /rrpg보스 입장 <보스이름> [쉬움|보통|어려움] 공용 경로 (RpgBossSpore 명령 트리 → S.cataclysm.enterFromCommand)
  function enterFromCommand(ctx, server, p, key, diffId) {
    if (!server || !p) return 0
    var def = BOSSES[key]
    if (!def) return 0
    var diff = normDiff(def, diffId || 'easy')
    var dd = diffOf(def, diff)
    // 다른 카타클리즘 아레나 안에 있으면 먼저 나가도록 안내
    var cur = arenaKeyAt(p)
    if (cur && cur !== key) {
      tell(p, '§e[RRPG보스] 이미 「' + BOSSES[cur].name + '」 아레나 안에 있습니다. 먼저 /rrpg보스 나가기 로 나가세요.')
      return 0
    }
    // 다른 보스와 전투 중 (그 아레나에 플레이어가 남아 있으면) 거절
    if (FIGHT && FIGHT.key !== key) {
      if (anyPlayerInArenaOf(server, FIGHT.key)) {
        tell(p, '§e[RRPG보스] 다른 카타클리즘 보스(' + BOSSES[FIGHT.key].name + ') 전투가 진행 중입니다. 끝난 뒤 입장하세요.')
        return 0
      }
      endFight(server, 'leave')
    }
    CUR_DIFF[key] = diff
    COOLDOWN_UNTIL = 0
    if (!inArenaOf(p, key)) captureEntryPos(p)
    if (BUILD && BUILD.bossKey !== key) {
      queuePendingEnter(p, key, diff)
      replyText(ctx, '§a[RRPG보스] 「' + arenaTitle(BOSSES[BUILD.bossKey]) + '」 아레나 생성이 끝나면 「' + arenaTitle(def) + '」 아레나를 만듭니다… (난이도 ' + dd.name + ')', p)
      return 1
    }
    var lv0 = null
    try { lv0 = server.getLevel(DIM) } catch (eLv0) { lv0 = null }
    if (lv0 && arenaReady(server, key)) {
      var have = arenaBosses(lv0, def)
      if (have.length > 0 && bossDiffOf(have[0], def) !== diff && !anyPlayerInArenaOf(server, key)) {
        for (var hi = 0; hi < have.length; hi++) { try { have[hi].discard() } catch (eD0) {} }
        if (FIGHT && FIGHT.key === key) { FIGHT = null; removeBossbar(server) }
      }
      enterArrive(server, p, key, diff)
      replyText(ctx, '§a[RRPG보스] 「' + arenaTitle(def) + '」(' + dd.name + ')로 이동했습니다.', p)
      return 1
    }
    queuePendingEnter(p, key, diff)
    startBuildJob(server, key, false, 'enter', diff)
    stepBuild(server)
    replyText(ctx, '§a[RRPG보스] ' + def.name + ' 아레나 「' + arenaTitle(def) + '」를 생성하는 중입니다… (r=' + def.arena.r + ' · 난이도 ' + dd.name + ' · 약 2초)', p)
    return 1
  }

  // ══════════════════════════════════════════════════════════════
  //  보스바 · 전투 시작 · 패턴 감지 · FX 패킷 · 틱 · 승리 · 정리
  // ══════════════════════════════════════════════════════════════
  function bossbarStart(server, def, hpMax) {
    var hpv = Math.max(1, Math.round(Number(hpMax) || 1))
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
    cmd(server, 'bossbar add ' + BOSSBAR_ID + ' {"text":"' + def.name + '  Lv.' + BOSS_LEVEL + '","color":"white"}')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color ' + def.bossbarColor)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' style notched_10')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + hpv)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hpv)
  }
  function bossbarPlayers(server, names) {
    if (!names || names.length === 0) return
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' players ' + names.join(' '))
  }
  function bossbarUpdate(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var cur = 0, mx = 0
    try { cur = Math.max(0, Math.ceil(Number(boss.getHealth()))) } catch (e0) { cur = 0 }
    try { mx = Math.max(1, Math.round(Number(boss.getMaxHealth()))) } catch (e1) { mx = 0 }
    if (!(mx > 0)) return
    if (mx !== FIGHT.lastBarMax) {
      FIGHT.lastBarMax = mx
      cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + mx)
    }
    if (cur !== FIGHT.lastBarVal) {
      FIGHT.lastBarVal = cur
      cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + cur)
    }
  }
  function removeBossbar(server) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
  }
  function refreshParticipants(server) {
    if (!FIGHT) return []
    var def = FIGHT.def
    var list = arenaPlayers(server, def, 4)
    var map = {}
    var names = []
    var i, p, u
    for (i = 0; i < list.length; i++) {
      p = list[i]
      u = uuidStr(p) || nameOf(p)
      map[u] = p
      names.push(nameOf(p))
    }
    names.sort()
    FIGHT.participants = map
    var key = names.join(',')
    if (key !== FIGHT.barKey) {
      FIGHT.barKey = key
      FIGHT.participantNames = names
      bossbarPlayers(server, names)
    }
    if (list.length === 0) {
      FIGHT.emptyTicks += 5
      if (FIGHT.emptyTicks >= B.emptyEndTicks) endFight(server, FIGHT.deaths > 0 ? 'wipe' : 'leave')
    } else {
      FIGHT.emptyTicks = 0
    }
    return list
  }
  function enforceTarget(boss, def) {
    if (!boss) return
    var A = def.arena
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) { tgt = null }
    var ok = false
    if (tgt && isPlayerLike(tgt) && alive(tgt) && entityDimId(tgt) === DIM && dist2(tgt.x, tgt.z, A.x, A.z) <= (A.r + 2) * (A.r + 2)) ok = true
    if (ok) return
    var best = null, bd = 1e18
    var party = FIGHT ? FIGHT.participants : null
    var k, p, d
    if (party) {
      for (k in party) {
        if (!party.hasOwnProperty(k)) continue
        p = party[k]
        if (!p || !alive(p) || entityDimId(p) !== DIM) continue
        d = dist2(p.x, p.z, boss.x, boss.z)
        if (d < bd) { bd = d; best = p }
      }
    }
    try { boss.setTarget(best) } catch (e1) {}
  }
  // 플레이어에게 원작 Cataclysm 사운드 이벤트 재생 (합성음 0)
  function playCataclysmSound(server, def, name, x, y, z, vol, pitch) {
    if (!server || !name) return
    var v = (vol === undefined) ? 1.0 : Number(vol)
    var pt = (pitch === undefined) ? 1.0 : Number(pitch)
    try { cmd(server, 'execute in ' + DIM + ' run playsound ' + name + ' master @a ' + round2(x) + ' ' + round2(y) + ' ' + round2(z) + ' ' + v + ' ' + pt) } catch (eS) {}
  }
  function startFight(server, def, boss, diffId) {
    if (!server || !boss || !def) return false
    var dk = normDiff(def, diffId || 'easy')
    var dd = diffOf(def, dk)
    applyBossData(boss, def, dd.id)
    var mx = 0
    try { mx = Number(boss.getMaxHealth()) } catch (e0) { mx = dd.hp }
    if (!(mx > 0)) mx = dd.hp
    var A = def.arena
    FIGHT = {
      server: server,
      key: def.key,
      def: def,
      boss: boss,
      entKey: entityKey(boss),
      diff: dd.id,
      diffName: dd.name,
      startTick: TICK,
      deadlineTick: TICK + B.timeLimitTicks,
      hpBase: dd.hp,
      atkBase: dd.atk,
      armorBase: dd.armor,
      deaths: 0,
      emptyTicks: 0,
      barKey: '',
      participantNames: [],
      participants: {},
      lastBarMax: 0,
      lastBarVal: -1,
      lastState: -999,
      stateTick: 0,
      fxSent: 0,
      fxPts: {}
    }
    bossbarStart(server, def, mx)
    refreshParticipants(server)
    bossbarUpdate(server)
    try { console.info(TAG + ' 전투 시작 — ' + def.name + ' [' + dd.name + '] · HP ' + fmtNum(dd.hp) + ' · ATK ' + dd.atk + ' · 방어 ' + dd.armor + ' · ' + DIM + ' (' + A.x + ',' + A.y + ',' + A.z + ')') } catch (eL) {}
    playCataclysmSound(server, def, def.sound, A.x + 0.5, A.y + 2, A.z + 0.5, 1.0, 1.0)
    sendFxArena(server, { pkt: PKT_ID, act: 'enter', boss: def.key, title: def.name, sub: arenaTitle(def), color: def.palette[0] | 0, color2: def.palette[1] | 0 })
    return true
  }

  // ── 패턴 감지: IAB(getAttackState) 또는 라이온피시(getAnimations 인덱스) ──
  function animIndexOf(ent) {
    var cur = null
    try { cur = ent.getAnimation() } catch (e0) { return -1 }
    if (!cur) return -1
    var arr = null
    try { arr = ent.getAnimations() } catch (e1) { return -1 }
    if (!arr) return -1
    for (var i = 0; i < arr.length; i++) {
      var a = arr[i]
      if (a === cur) return i
      try { if (a && cur && typeof a.equals === 'function' && a.equals(cur)) return i } catch (e2) {}
    }
    return -1
  }
  function currentPatternState(ent, def) {
    if (!ent || !def) return -999
    var v = -999
    if (def.mode === 'anim') return animIndexOf(ent)
    try { v = Number(ent.getAttackState()) } catch (e0) { v = -999 }
    if (!isFinite(v)) v = -999
    return Math.floor(v)
  }
  function bossYaw(ent) {
    var y = 0
    try { y = Number(ent.getYRot()) } catch (e0) { try { y = Number(ent.yRot) } catch (e1) { y = 0 } }
    if (!isFinite(y)) y = 0
    return y
  }
  function evPoints(server, f, ev) {
    var def = f.def
    var A = def.arena
    var boss = f.boss
    var out = []
    var bx = Number(boss.x), bz = Number(boss.z)
    if (!isFinite(bx)) bx = A.x + 0.5
    if (!isFinite(bz)) bz = A.z + 0.5
    var yaw = bossYaw(boss)
    var fx = -Math.sin(yaw * DEG), fz = Math.cos(yaw * DEG)
    var dirRad = Math.atan2(fz, fx)
    var py = A.y + 1
    var i, pls, pl
    if (ev.at === 'players') {
      pls = arenaPlayers(server, def, 2)
      for (i = 0; i < pls.length; i++) {
        pl = pls[i]
        out.push({ x: Number(pl.x), y: py, z: Number(pl.z), dirRad: dirRad })
      }
      if (out.length === 0) out.push({ x: bx, y: py, z: bz, dirRad: dirRad })
      return out
    }
    if (ev.at === 'front') {
      var fwd = Number(ev.fwd) || 0
      out.push({ x: bx + fx * fwd, y: py, z: bz + fz * fwd, dirRad: dirRad })
      return out
    }
    out.push({ x: bx, y: py, z: bz, dirRad: dirRad })
    return out
  }
  function fxPayload(def, ev, act, pt, durMs) {
    return {
      pkt: PKT_ID, act: String(act), boss: def.key,
      shape: String(ev.shape || 'circle'),
      x: round2(pt.x), y: round2(pt.y), z: round2(pt.z),
      r: Number(ev.r || 1), inner: Number(ev.inner || 0), w: Number(ev.w || 1), len: Number(ev.len || ev.r || 1),
      halfDeg: Number(ev.halfDeg || 0), dirRad: round2(pt.dirRad || 0),
      durMs: Math.max(1, Math.round(Number(durMs) || 600)), delayMs: 0,
      color: (ev.color === undefined ? def.palette[0] : ev.color) | 0,
      color2: (ev.color2 === undefined ? def.palette[1] : ev.color2) | 0,
      mode: 0,
      warnTicks: Number(ev.warnTicks || 0)
    }
  }
  function sendFxToPlayers(server, def, payload) {
    var pls = arenaPlayers(server, def, 8)
    var sent = 0
    for (var i = 0; i < pls.length; i++) {
      try { if (typeof pls[i].sendData === 'function') { pls[i].sendData(CH_FX, payload); sent++ } } catch (e) { warnOnce('fx', e) }
    }
    return sent
  }
  function sendFxArena(server, payload) {
    if (!FIGHT) return 0
    return sendFxToPlayers(server, FIGHT.def, payload)
  }
  // 상태 진입(tick 0) — 모든 이벤트의 예고 타일을 지금 보낸다 (durMs = 임팩트까지 남은 시간 tick*50)
  function fireTelegraphs(server, f, list) {
    var def = f.def
    var i, j, ev, pts, key, pt
    for (i = 0; i < list.length; i++) {
      ev = list[i]
      if (!ev || ev.noTele) continue
      var tick = Number(ev.tick) || 0
      if (tick <= 0) continue
      pts = evPoints(server, f, ev)
      if (ev.at === 'players') {
        key = 's' + f.lastState + 't' + tick
        f.fxPts[key] = pts
      }
      ev.warnTicks = tick
      for (j = 0; j < pts.length; j++) {
        pt = pts[j]
        sendFxArena(server, fxPayload(def, ev, 'tele', pt, tick * 50))
        f.fxSent++
      }
    }
  }
  // 임팩트 시점 — impact 타일 + 화면 흔들림(+ 페이즈 표시)
  function fireImpacts(server, f, list) {
    var def = f.def
    var i, j, ev, pts, key, pt, p, pls
    for (i = 0; i < list.length; i++) {
      ev = list[i]
      if (!ev) continue
      var tick = Number(ev.tick) || 0
      if (tick !== f.stateTick) continue
      if (ev.at === 'players') {
        key = 's' + f.lastState + 't' + tick
        if (f.fxPts[key]) pts = f.fxPts[key]
        else pts = evPoints(server, f, ev)
      } else {
        pts = evPoints(server, f, ev)
      }
      for (j = 0; j < pts.length; j++) {
        pt = pts[j]
        sendFxArena(server, fxPayload(def, ev, 'impact', pt, Number(ev.dur) || 700))
        f.fxSent++
      }
      var sh = Number(ev.shake) || 0
      if (sh > 0) {
        pls = arenaPlayers(server, def, 8)
        for (j = 0; j < pls.length; j++) {
          p = pls[j]
          try { if (typeof p.sendData === 'function') p.sendData(CH_FX, { pkt: PKT_ID, act: 'shake', boss: def.key, power: sh, ms: 260 }) } catch (eS) {}
        }
      }
      if (ev.phase) {
        sendFxArena(server, { pkt: PKT_ID, act: 'phase', boss: def.key, title: def.name, sub: '페이즈 전환 — 거대한 힘이 터져 나옵니다', color: def.palette[1] | 0, color2: def.palette[0] | 0 })
        playCataclysmSound(server, def, def.sound, f.boss.x, f.boss.y + 2, f.boss.z, 1.2, 0.9)
      }
    }
  }
  function pollPattern(server, f) {
    var def = f.def
    var st = currentPatternState(f.boss, def)
    if (st !== f.lastState) {
      f.lastState = st
      f.stateTick = 0
      var tbl = def.patterns || {}
      var list0 = tbl[st]
      if (list0 && list0.length) fireTelegraphs(server, f, list0)
      return
    }
    f.stateTick++
    var tbl2 = def.patterns || {}
    var list = tbl2[st]
    if (list && list.length) fireImpacts(server, f, list)
  }
  function tickFight(server) {
    if (!FIGHT) return
    var f = FIGHT
    var def = f.def
    var boss = f.boss
    var okBoss = false
    try {
      okBoss = !!boss && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) && Number(boss.getHealth()) > 0
    } catch (e0) { okBoss = false }
    if (!okBoss) { finishVictory(server); return }
    if (TICK - f.startTick >= B.timeLimitTicks) { endFight(server, 'timeout'); return }
    if (TICK % 5 === 0) {
      refreshParticipants(server)
      if (!FIGHT) return
    }
    if (TICK % 10 === 0) {
      ensureBossStats(f.boss, def)
      enforceTarget(f.boss, def)
      bossbarUpdate(server)
    }
    if (def.key === 'leviathan' && TICK % B.buffRefreshTicks === 0) {
      var pls = arenaPlayers(server, def, 2)
      for (var i = 0; i < pls.length; i++) giveLeviathanBuffs(server, pls[i])
    }
    try { pollPattern(server, FIGHT) } catch (eP) { warnOnce('pattern', eP) }
  }

  // ── 보상 ───────────────────────────────────────────────────────
  function rollRewards(def, diffId, isFirst) {
    var out = []
    var dd = diffOf(def, diffId)
    var list = dd.rewards || []
    var i, c, ch
    for (i = 0; i < list.length; i++) {
      c = list[i]
      ch = (c.chance === undefined) ? 1 : Number(c.chance)
      if (ch >= 1 || Math.random() < ch) out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
    }
    if (isFirst) {
      var fk = def.firstKill || []
      for (i = 0; i < fk.length; i++) {
        c = fk[i]
        out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
      }
    }
    return out
  }
  function giveItem(p, id, count) {
    if (!p) return false
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    try { st = Item.of(String(id)) } catch (e0) { st = null }
    if (!st) return false
    try { st.setCount(n) } catch (e1) {}
    var inv = null
    try { inv = p.inventory } catch (e2) {}
    if (!inv) { try { if (typeof p.getInventory === 'function') inv = p.getInventory() } catch (e3) {} }
    if (inv && typeof inv.add === 'function') {
      try { inv.add(st); return true } catch (e4) {}
    }
    try { if (typeof p.give === 'function') { p.give(st); return true } } catch (e5) {}
    return false
  }
  function giveGold(server, p, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (!(n > 0)) return 0
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      var u = uuidStr(p)
      if (W && typeof W.deposit === 'function' && u) {
        var res = W.deposit(server, u, n)
        if (res && res.ok) return Math.max(0, Math.floor(Number(res.added) || 0))
      }
    } catch (e) {}
    return 0
  }
  function rewardText(list) {
    var parts = []
    for (var i = 0; i < list.length; i++) parts.push(list[i].name + ' ×' + list[i].count)
    return parts.join(' · ')
  }
  var BOSS_CLEAR_KEY = 'raks_boss_cleared_spore_lord'
  // 보스 처치 → 전직 해금 (RpgJob 브리지) — 기존 Lv.20 보스(강철 기사) 승리 처리와 같은 패턴
  function markBossCleared(p) {
    if (!p) return false
    var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var flag = (JJ && JJ.BOSS_FLAG_SPORE_LORD) ? String(JJ.BOSS_FLAG_SPORE_LORD) : BOSS_CLEAR_KEY
    if (JJ && JJ.srv && typeof JJ.srv.markBossCleared === 'function') {
      try { if (JJ.srv.markBossCleared(p, 'spore_lord')) return true } catch (e0) { warnOnce('mark_boss_cleared', e0) }
    }
    try {
      if (p.persistentData && typeof p.persistentData.putBoolean === 'function') {
        p.persistentData.putBoolean(flag, true)
        return true
      }
    } catch (e1) { warnOnce('mark_boss_cleared_direct', e1) }
    return false
  }
  function finishVictory(server) {
    if (!FIGHT) return
    var f = FIGHT
    var def = f.def
    var dd = diffOf(def, f.diff)
    var winners = arenaPlayers(server, def, 2)
    var k, q
    if (winners.length === 0) {
      var pmap = f.participants || {}
      for (k in pmap) {
        if (!pmap.hasOwnProperty(k)) continue
        q = pmap[k]
        if (q && alive(q) && entityDimId(q) === DIM) winners.push(q)
      }
    }
    var first = ''
    try { first = String(server.persistentData.getString(def.firstKillKey) || '') } catch (e1) {}
    var isFirst = first !== '1'
    var i, j, p, list, given, gotGold, txt
    for (i = 0; i < winners.length; i++) {
      p = winners[i]
      list = rollRewards(def, f.diff, isFirst)
      given = []
      for (j = 0; j < list.length; j++) {
        if (giveItem(p, list[j].id, list[j].count)) given.push(list[j])
      }
      gotGold = giveGold(server, p, dd.gold)
      txt = rewardText(given)
      markBossCleared(p)
      tell(p, '§d§l══════ ' + def.name + ' 처치 ══════')
      if (isFirst) tell(p, '§6[첫 처치 확정 보상] §f' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      else tell(p, '§f보상: ' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      actionBar(p, '§d[' + def.name + '] §f처치 완료! §7잠시 후 입장했던 자리로 복귀합니다.')
    }
    if (isFirst && winners.length > 0) {
      try { server.persistentData.putString(def.firstKillKey, '1') } catch (e2) {}
    }
    var A = def.arena
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      discardTaggedNear(level, def.tag, A.x, A.z, A.r + 14)
      discardCataclysmNear(level, def, A.r + 16)
    }
    removeBossbar(server)
    var keys = []
    for (var w = 0; w < winners.length; w++) keys.push(uuidStr(winners[w]) || nameOf(winners[w]))
    if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + B.returnDelayTicks, keys: keys })
    sendFxArena(server, { pkt: PKT_ID, act: 'victory', boss: def.key, title: def.name + ' 처치', sub: arenaTitle(def) + ' 정복', color: 0xFFD36A | 0, color2: 0xFFF2B0 | 0 })
    FIGHT = null
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, key: def.key }
    try { console.info(TAG + ' 승리 — ' + def.name + ' · 보상 지급 ' + winners.length + '명 · 첫 처치 ' + isFirst + ' · ' + dd.name) } catch (eL) {}
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    var def = f.def
    var A = def.arena
    sendFxArena(server, { pkt: PKT_ID, act: reason === 'timeout' ? 'timeout' : (reason === 'wipe' ? 'wipe' : 'leave'), boss: def.key, title: def.name, sub: reason === 'timeout' ? '제한 시간 초과' : (reason === 'wipe' ? '전멸' : '전투 종료'), color: 0xFF6B6B | 0 })
    FIGHT = null
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      discardTaggedNear(level, def.tag, A.x, A.z, A.r + 14)
      discardCataclysmNear(level, def, A.r + 16)
    }
    removeBossbar(server)
    var list = server ? arenaPlayers(server, def, 4) : []
    var keys = []
    var i, l
    for (i = 0; i < list.length; i++) keys.push(uuidStr(list[i]) || nameOf(list[i]))
    if (reason === 'timeout') {
      for (l = 0; l < list.length; l++) tell(list[l], '§e[' + def.name + '] 제한 시간 10분을 넘겨 ' + def.name + '가 물러났습니다. 입장했던 자리로 복귀합니다.')
      if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + 10, keys: keys })
    } else if (reason === 'leave') {
      for (l = 0; l < list.length; l++) tell(list[l], '§e[' + def.name + '] 아레나를 떠나 ' + def.name + '가 다시 잠들었습니다.')
    } else if (reason === 'wipe') {
      for (l = 0; l < list.length; l++) tell(list[l], '§c[' + def.name + '] 파티가 전멸했습니다. 아레나가 정리되었습니다.')
    }
    if (reason !== 'timeout_keep') COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: String(reason), tick: TICK, key: def.key }
    try { console.info(TAG + ' 전투 종료 — ' + def.name + ' / ' + reason) } catch (eL) {}
  }
  function cleanupAll(server) {
    if (FIGHT) endFight(server, 'timeout_keep')
    RETURN_QUEUE.length = 0
    PENDING_ENTER = []
    ENTRY_POS = {}
    COOLDOWN_UNTIL = 0
    var level = server ? server.getLevel(DIM) : null
    var n = 0
    if (level) {
      for (var i = 0; i < BOSS_KEYS.length; i++) {
        var def = BOSSES[BOSS_KEYS[i]]
        n += discardTaggedNear(level, def.tag, def.arena.x, def.arena.z, def.arena.r + 14)
      }
    }
    removeBossbar(server)
    return n
  }
  function statusText(server) {
    var out = []
    out.push('§6[카타클리즘 보스 상태]')
    var level = server ? server.getLevel(DIM) : null
    for (var i = 0; i < BOSS_KEYS.length; i++) {
      var def = BOSSES[BOSS_KEYS[i]]
      var A = def.arena
      var have = arenaBosses(level, def)
      out.push('§7' + def.name + ' (' + A.x + ',' + A.y + ',' + A.z + ') r' + A.r + ' ' + (isArenaBuilt(level, def) ? '§a생성됨' : '§c미생성') + ' §7· ' + have.length + '마리')
    }
    if (FIGHT) {
      var hp = 0, mx = 0
      try { hp = Math.ceil(Number(FIGHT.boss.getHealth())) } catch (e0) {}
      try { mx = Math.round(Number(FIGHT.boss.getMaxHealth())) } catch (e1) {}
      out.push('§f전투 중 §7— ' + FIGHT.def.name + ' Lv.' + BOSS_LEVEL + ' §f[' + FIGHT.diffName + '] HP ' + hp + '/' + mx + ' §7· 참가 ' + (FIGHT.participantNames ? FIGHT.participantNames.join(', ') : ''))
    } else {
      out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20)) + '초 남음' : ' · 입장 가능'))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  //  이벤트 등록
  // ══════════════════════════════════════════════════════════════
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = event.server
        FIGHT = null
        if (BUILD) { releaseBuildLock(BUILD); BUILD = null }
        PENDING_ENTER = []
        RETURN_QUEUE.length = 0
        ENTRY_POS = {}
        COOLDOWN_UNTIL = 0
        var level = server ? server.getLevel(DIM) : null
        if (level) {
          var n = 0
          for (var i = 0; i < BOSS_KEYS.length; i++) n += discardTagged(level, BOSSES[BOSS_KEYS[i]].tag)
          if (n > 0) { try { console.info(TAG + ' 재시작 정리 — 남은 카타클리즘 보스 ' + n + '마리 제거') } catch (eL0) {} }
        }
        removeBossbar(server)
      } catch (eL) { warnOnce('loaded', eL) }
    })
  } catch (eRegLoaded) { console.error(TAG + ' ServerEvents.loaded 등록 실패: ' + eRegLoaded) }

  try {
    ServerEvents.tick(function (event) {
      TICK++
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      try {
        if (BUILD) { try { stepBuild(server) } catch (eB) { warnOnce('build_tick', eB); try { releaseBuildLock(BUILD) } catch (eR) {} BUILD = null } }
        processReturns(server)
        if (FIGHT) tickFight(server)
        if (TICK % 200 === 0 && !FIGHT) {
          var lv = server.getLevel(DIM)
          if (lv) {
            for (var i = 0; i < BOSS_KEYS.length; i++) {
              var df = BOSSES[BOSS_KEYS[i]]
              if (arenaMarked(server, df)) discardTaggedNear(lv, df.tag, df.arena.x, df.arena.z, df.arena.r + 14)
            }
          }
        }
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── 보스 사망 · 플레이어 사망(전멸 카운트) ────────────────────
  try {
    EntityEvents.death(function (event) {
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isPlayerLike(ent)) {
          var f0 = FIGHT
          if (f0 && entityDimId(ent) === DIM) {
            var A0 = f0.def.arena
            if (dist2(ent.x, ent.z, A0.x, A0.z) <= (A0.r + 4) * (A0.r + 4)) f0.deaths++
          }
          return
        }
        if (!isCataclysmBoss(ent)) return
        if (entityDimId(ent) !== DIM) return
        if (!FIGHT) return
        var srv = null
        try { srv = FIGHT.server } catch (e2) { srv = null }
        if (ent === FIGHT.boss || entityKey(ent) === FIGHT.entKey) finishVictory(srv || serverOfEnt(ent))
      } catch (eD) { warnOnce('death', eD) }
    })
  } catch (eRegDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eRegDeath) }

  // ── 아레나 내 경험치 구슬(experience_orb) 생성 차단 ─────────────
  try {
    EntityEvents.spawned(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isMobEntity(ent)) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== DIM) return
        if (isPlayerLike(ent)) return
        var tid = ''
        try { tid = String(ent.type) } catch (e4) {}
        if (!tid) { try { tid = String(ent.getType()) } catch (e5) {} }
        if (tid.indexOf('experience_orb') < 0) return
        for (var i = 0; i < BOSS_KEYS.length; i++) {
          var A = BOSSES[BOSS_KEYS[i]].arena
          if (dist2(ent.x, ent.z, A.x, A.z) <= (A.r + 8) * (A.r + 8)) { block = true; break }
        }
      } catch (eS) { warnOnce('spawned', eS) }
      if (block) {
        try { event.entity.discard() } catch (e6) {}
        try { event.getEntity().discard() } catch (e7) {}
        event.cancel()
      }
    })
  } catch (eRegSp) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp) }

  // ── 블록 파괴 보호 — EntityMobGriefingEvent 훅 ─────────────────
  //   cataclysm-common.toml 의 ignore_mobgriefing=false 와 함께 2중 방어:
  //   Cataclysm 보스가 EventHooks.canEntityGrief(level, entity) 를 물을 때 우리 아레나의 카타클리즘 보스만 setCanGrief(false).
  //   → Maledictus/Remnant/Monstrosity/Lewiathan 의 destroyBlock, Harbinger 의 destoryblock2, Ender Guardian BlockBreaking 모두 차단.
  ;(function registerMobGriefingHook() {
    var EventClass = null
    try { EventClass = Java.loadClass('net.neoforged.neoforge.event.entity.EntityMobGriefingEvent') } catch (eC) { EventClass = null }
    if (!EventClass || typeof NativeEvents === 'undefined' || !NativeEvents || !NativeEvents.onEvent) return
    NativeEvents.onEvent(EventClass, function (event) {
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = null }
        if (!ent || !isCataclysmBoss(ent)) return
        if (entityDimId(ent) !== DIM) return
        var k = bossKeyOf(ent)
        if (!k) return
        var A = BOSSES[k].arena
        if (dist2(ent.x, ent.z, A.x, A.z) > (A.r + 16) * (A.r + 16)) return
        event.setCanGrief(false)
      } catch (e) { warnOnce('mobGriefing', e) }
    })
  })()

  function serverOfEnt(ent) {
    if (!ent) return null
    try { var s = ent.server; if (s) return s } catch (e0) {}
    try { var lv = ent.level; if (lv && lv.server) return lv.server } catch (e1) {}
    try { if (FIGHT && FIGHT.server) return FIGHT.server } catch (e2) {}
    return null
  }

  // ── QA · /rrpg보스 연결 다리 (기존 global.RpgBossSpore 객체의 속성만 채운다) ──
  var API = {
    DIM: DIM, BOSSBAR_ID: BOSSBAR_ID, CH_FX: CH_FX, PKT_ID: PKT_ID,
    BOSSES: BOSSES, BOSS_KEYS: BOSS_KEYS,
    bossByCmdName: bossByCmdName,
    arenaOf: function (key) { return BOSSES[key] ? BOSSES[key].arena : null },
    arenaReady: arenaReady,
    isArenaBuilt: isArenaBuilt,
    arenaMarked: arenaMarked,
    buildState: function () { return BUILD },
    stepTick: stepBuild,
    pendingEnter: function () { return PENDING_ENTER },
    inArena: inArena,
    inArenaOf: inArenaOf,
    arenaKeyAt: arenaKeyAt,
    arenaBosses: arenaBosses,
    anyPlayerInArenaOf: anyPlayerInArenaOf,
    enterFromCommand: enterFromCommand,
    enterArrive: enterArrive,
    leaveFromCommand: leaveFromCommand,
    leave: leaveFromCommand,
    tpToArena: tpToArena,
    tpBack: tpBack,
    captureEntryPos: captureEntryPos,
    spawnBossAtCenterIfNone: spawnBossAtCenterIfNone,
    applyBossData: applyBossData,
    ensureBossStats: ensureBossStats,
    startFight: startFight,
    finishVictory: finishVictory,
    endFight: endFight,
    cleanupAll: cleanupAll,
    tickFight: tickFight,
    pollPattern: pollPattern,
    currentPatternState: currentPatternState,
    animIndexOf: animIndexOf,
    refreshParticipants: refreshParticipants,
    state: function () { return FIGHT },
    lastEnd: function () { return LAST_END },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    tickNow: function () { return TICK },
    entryPos: function () { return ENTRY_POS },
    returns: function () { return RETURN_QUEUE },
    arenaStat: function () { return ARENA_STAT },
    bossDiffOf: bossDiffOf,
    bossKeyOf: bossKeyOf,
    isCataclysmBoss: isCataclysmBoss,
    diffOf: diffOf,
    normDiff: normDiff,
    rollRewards: rollRewards,
    statusText: statusText,
    blockIdAt: blockIdAt,
    buildDecoList: buildDecoList,
    giveLeviathanBuffs: giveLeviathanBuffs,
    playCataclysmSound: playCataclysmSound
  }
  try {
    var bridge = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
    if (bridge) bridge.cataclysm = API
  } catch (eBr) { warnOnce('bridge', eBr) }

  console.info(TAG + ' 로드 완료 — Cataclysm 3.33 8종 보스(' + BOSS_KEYS.length + ') · ' + DIM + ' 전용 대형 아레나 r=60~72 · ' +
    '난이도 쉬움/보통/어려움 · /rrpg보스 입장 <말레딕투스|이그니스|스킬라|엔더가디언|하빈저|네더라이트몬스트로시티|고대유물|레비아탄> · /rrpg보스 나가기 · ' +
    'FX 채널 ' + CH_FX + ' (' + PKT_ID + ') · 브리지 S.cataclysm')
})()
