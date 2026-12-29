// kubejs/server_scripts/RRPG_MobSpawner_Server_v1.js
// 🧟 RRPG 구역별 플레이어 중심 몹 스폰 + 과밀·렉 자동 정리 (v1 · 2026-12-22)
//
// ── 배경 ────────────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg)은 자연 스폰이 전부 차단되어 있다(RpgModSpawnBlock · InControl).
//   지금까지는 초원(1구역)만 RRPG_MeadowMushroomSpawn_Server_v1.js 가 포자쟁이를
//   플레이어 주변 26~44칸 링에 띄엄띄엄 소환했다(그 파일은 그대로 유지 — 초원 담당).
//   이 파일은 숲(2구역)의 전용 몹만 플레이어 중심으로 소환한다 — 3구역(2026-12-26)·4구역 늪지(2026-12-29 "초원이랑 숲만 내가만든거하고 나머지는 다빼")는 전부 제거.
//   소환하고, 모든 구역(초원 포함)의 방치·과밀 스폰 몹을 주기적으로 정리한다.
//
// ── 플레이어 중심 스폰 ──────────────────────────────────────────
//   · 각 구역에 플레이어가 있을 때만, 그 플레이어 주변 20~42블록 링에서 자리를 골라
//     그 구역 레벨/테마에 맞는 몹 1마리를 소환한다(2초에 1마리 시도).
//   · 구역별 테마 · 바닥 · 몹
//       2구역 숲(Lv.5~9)          — moss_block   · 숲 곰(naturalist:bear 50%) · 숲 멧돼지(naturalist:boar 50%) 만
//                                   2026-12-26 형락님 "숲에 버섯몬스터 나오는거같은데" + "그래" — 갈색·붉은 포자쟁이 스폰 제외.
//                                   이미 2구역 숲에 남아 있는 rrpg_zone_2 태그 포자쟁이는 sweep 이 정리한다.
//                                   (초원 rrpg_meadow_* 태그 · 4구역 늪지 rrpg_zone_4 포자쟁이는 절대 건드리지 않는다)
//       4구역 늪지(Lv.15~20)      — mycelium     · 갈색 포자쟁이(40%) · 붉은 포자쟁이(60%) (균사체 늪지 테마 · 붉은 포자쟁이 우세)
//     ※ 모든 몹은 /summon + rrpg_zone_spawn 태그다. 바닐라 베이스 몹은 CustomName 한글 이름,
//       raks_mobs 전용 모드 몹은 언어 파일 이름(엔티티 이름)을 그대로 쓴다 — 바닐라 흰 이름표 없음.
//       숲 곰 = naturalist:bear (Naturalist 기본은 중립 — 낮에는 반격만, 밤/어둠·새끼 근처에서만 선공)
//       숲 멧돼지 = naturalist:boar (Naturalist 기본은 중립 — 플레이어를 피하고 맞으면 반격, 체력 절반 아래면 도망)
//       → 2026-12-26 형락님: 모험 차원 구역 스폰 곰·멧돼지는 둘 다 선공 (aggroNaturalistZoneMobs · 0.5초마다
//         20블록 안 가장 가까운 플레이어를 분노 대상+타깃으로 지정. 생활 월드 자연 개체는 모드 기본 중립 유지)
//       → 2026-12-26 12:39 형락님 "멧돼지가 선공을 안한다 곰도" — 원인: KubeJS 2101 은 Entity.getUUID() 를
//         JS 이름 getUuid / 속성 uuid 로 바꿔 노출한다(@RemapForJS). best.ent.getUUID() 는 undefined 라
//         호출 순간 TypeError → 아래 try/catch 가 삼켜서 setPersistentAngerTarget·setRemainingPersistentAngerTime·
//         setTarget 세 줄이 한 번도 실행되지 않았다(대상 산출 직후 예외, warnOnce 는 한 번만 기록).
//         → targetUuidOf() 로 속성 uuid → getUuid() 순으로 읽는다. UUID 를 못 구하면 STATS.aggroErr 를 올리고
//            0.5초 뒤 다음 주기에 다시 시도한다.
//         + 곰은 밤에 잠들거나(SleepGoal · canSleep 은 isAngry()==false 일 때만) 먹이를 들어 있으면
//           (BearMeleeAttackGoal.canUse 는 빈 손일 때만 true) 분노 타깃을 줘도 공격 목표가 켜지지 않으므로
//           wakeBearForAggro() 로 잠·앉기·먹기·냄새맡기를 풀고 손에 든 먹이를 비운다(구역 스폰 곰만).
//       → 2026-12-26 형락님: "모든 선공몹은 20블록이야" + "중립도 20블록" — 모험 차원 필드 몹 전부
//         (숲 곰·숲 멧돼지·붉은 포자쟁이·해골 전사·숲의 수호자 + 중립 갈색 포자쟁이)
//         인식/추적 범위(follow_range) 20 고정. 소환 NBT + 0.5초 주기 속성 강제로 기존 개체까지 맞춘다.
//         보스(균사체 포자 군주 64·삼두 흑요석 드래곤 96)는 아레나 전용이라 제외, 생활 월드 무관.
//       → 2026-12-26 형락님 "멧돼지는 도망가다가 갑자기 돌아서서 달려와서 때리는애들도 있게해"
//         → "일부말고 전부로하자" → "절반정도는 또 도망안가고 싸우게" + "언제 유턴해서올지는 랜덤이야":
//         모험 차원 구역 스폰 숲 멧돼지(rrpg_zone_spawn)만 반피 이하(체력 ×2 <= 최대체력)가 되면 개체당 1회 성격 결정 —
//           50% 즉시 항전형  : 도망가지 않고 그대로 싸운다 (rrpg_boar_enraged 태그 즉시 부여)
//           50% 유턴 반격형 : 1.0~4.5초 사이 무작위 지연(개체마다 새로 뽑음) 동안 Naturalist 기본 도주 AI 로 달아났다가
//                             유턴 → rrpg_boar_enraged 태그 → BoarMeleeAttackGoal 정품 돌진·근접 공격
//         반피 이하 판정은 Naturalist Boar.isAggro() 와 같은 경계(체력 > 최대/2 이면 아직 아그로)다.
//         한 번 붙은 rrpg_boar_enraged 태그는 개체 NBT 에 저장되고 떼지 않는다 — 100% 모든 멧돼지가 결국 싸우며 영구 도망은 없다.
//         (이 태그가 있는 개체만 raks_mobs Mixin BoarEnrageMixin 이 Boar.isAggro() 를 true 로 만든다 · 생활 월드 멧돼지는 100% 원래 AI)
//       스탯은 RpgLevel 절대 목표(구역 레벨 × 역할 배율)라 초원 포자쟁이(Lv.1~4)보다 기본적으로 강하다:
//         숲 Lv.5 곰 체력 37.5·공격 6.6 / 멧돼지 32.0·6.0  vs  초원 최고 Lv.4 붉은 포자쟁이 24.6·4.7
//       두 종 모두 rrpg_zone_spawn 태그로 RpgLevel 이 구역 레벨·이름표·스케일·경험치를 붙인다.
//
// ── RRPG 차원 자연 스폰 전역 차단 (2026-12-24 · 여기 한 곳에서) ──────────────
//   · kubejs:rrpg 차원에서는 지정 태그(ALLOW_TAGS)가 붙은 개체·길들인 펫·플레이어만 존재할 수 있다.
//   · ① EntityEvents.checkSpawn — 자연 스폰 사유(NATURAL·CHUNK_GENERATION·STRUCTURE·PATROL·REINFORCEMENT·
//        MOB_SUMMONED·EVENT·BREEDING·CONVERSION·JOCKEY·TRIGGERED·SPAWNER·DISPENSER·TRIAL_SPAWNER)를 취소.
//   · ② EntityEvents.spawned(EntityJoinLevelEvent) — 태그 없는 Mob 이 RRPG 차원에 들어오면 즉시 취소.
//   · ③ sweep(5초마다) — 이미 들어와 있는 태그 없는 잡몹(슬라임·거미·좀비·바닐라 동물 등) 자동 제거.
//     (기존 스포너·초원 포자쟁이·보스·소환수·허수아비는 태그로 허용된다.)
//     몹 레벨·이름표·체력/공격 스케일·경험치는 자체 RPG 레벨 시스템(RpgLevel_Server_v1.js)이
//     spawned 이벤트에서 구역 기준으로 붙인다. 이 스크립트는 소환만 한다.
//   · 밀도 상한
//       구역 전체 상한 — 숲 30 · 늪지 32 (검은숲 스폰 없음) (우리 태그 rrpg_zone_spawn 기준)
//       플레이어 주변 48블록 안 상한 — 구역마다 12마리
//       스폰 간격 — 같은 구역 몹끼리 12블록 이상 (띄엄띄엄)
//   · 안전지대(모험가 광장 반경 30 + 캠프) 안에서는 절대 소환하지 않는다.
//     광장 중심에서 48블록 미만인 자리도 제외한다(안전 반경 30 + 여유 18).
//     안전지대에 들어온 우리 태그 몹은 주기 정리에서 즉시 제거한다.
//   · 도로 위(starterRoadDistance <= 2.5) · 연못/개울/협곡 바닥(y<64) · 잔디/꽃 위가 아닌
//     자리에는 소환하지 않는다. 머리 위 2칸이 비어 있어야 한다.
//   · 시작 섬 생성이 끝나기 전(공용 STARTER_BUILT_KEY 없음 / 생성 진행 중)에는 소환하지 않는다.
//
// ── 과밀 · 렉 자동 정리 (5초마다) ────────────────────────────────
//   · 플레이어가 멀어진 방치된 스폰 몹 — RRPG 차원의 어떤 플레이어에게서든 80블록보다
//     멀어진 우리 태그 몹 + 기존 초원 포자쟁이 태그(rrpg_meadow_*)를 제거한다.
//     (길들인 펫은 건드리지 않는다)
//   · 구역 상한을 넘긴 몹 — 구역별 상한을 넘으면 가장 멀리 있는 몹부터 제거한다.
//   · 안전지대에 들어온 우리 태그 몹 — 즉시 제거.
//   · RRPG 차원에 플레이어가 아무도 없으면 방치된 태그 몹을 전부 정리한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 새 단축키 없음.
(function () {
  'use strict'

  var TAG = '[RRPG몹스포너]'
  var DIM = 'kubejs:rrpg'
  var BOSS_DIM = 'kubejs:rrpg_boss'   // 2026-12-24 보스 전용 차원 — 자연 스폰 100% 차단 · 날씨 맑음 고정
  function isGuardDim(d) { return d === DIM || d === BOSS_DIM }
  // 시작 섬 생성 완료 표식 — 공용 STARTER_BUILT_KEY(현재 rrpg_built_v10)를 우선 읽는다 (버전이 올라가도 자동 일치)
  var BUILT_KEY = 'rrpg_built_v10'
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER_BUILT_KEY) BUILT_KEY = String(global.RRPGWorld.STARTER_BUILT_KEY)
  } catch (eBk0) {}
  var TAG_SPAWN = 'rrpg_zone_spawn'
  var TAG_PREFIX = 'rrpg_zone_'
  var MEADOW_TAGS = { 'rrpg_meadow_mushroom': 1, 'rrpg_meadow_red_sporeling': 1 }
  // RRPG 차원(모험·보스)에 존재할 수 있는 개체 — 2026-12-24 형락님: "내가만든 커스텀몹아니면 모험차원에서 다지워"
  //   허용: raks_mobs:* (자체 몹 5종) · rrpg_dummy 허수아비 · 보스/소환수(rrpg_boss*) 만. 플레이어·비-Mob(아이템·투사체·NPC)는 원래 대상 밖.
  //   바닐라 몹·동물은 태그가 있건 없건 모험/보스 차원에서 전부 제거한다.
  var ALLOW_TAGS = {
    'rrpg_zone_spawn': 1, 'rrpg_zone_1': 1, 'rrpg_zone_2': 1, 'rrpg_zone_3': 1, 'rrpg_zone_4': 1,
    'rrpg_meadow_mushroom': 1, 'rrpg_meadow_red_sporeling': 1,
    'rrpg_boss': 1, 'rrpg_boss_spore': 1, 'rrpg_boss_add': 1, 'rrpg_boss_minion': 1, 'rrpg_boss_void': 1,
    'rrpg_dummy': 1, 'rrpg_dummy_label': 1, 'rrpg_dummy_l0': 1, 'rrpg_dummy_l1': 1, 'rrpg_dummy_l2': 1, 'rrpg_dummy_l3': 1
  }
  var KEEP_BOSS_TAGS = { 'rrpg_boss': 1, 'rrpg_boss_spore': 1, 'rrpg_boss_add': 1, 'rrpg_boss_minion': 1, 'rrpg_boss_void': 1 }
  // ── 성능: 엔티티 타입 문자열 'ns:path' 파싱 — 정규식 제거 · 결과 캐시 ──
  var TYPE_ID_CACHE = {}
  function parseTypeLower(raw) {
    if (!raw) return ''
    var key = String(raw)
    var hit = TYPE_ID_CACHE[key]
    if (hit !== undefined) return hit
    var s = key
    var n = s.length
    var out = ''
    var colon = s.indexOf(':')
    while (colon >= 0) {
      var ls = colon
      while (ls > 0) {
        var lc = s.charCodeAt(ls - 1)
        if ((lc >= 97 && lc <= 122) || (lc >= 65 && lc <= 90) || (lc >= 48 && lc <= 57) || lc === 95 || lc === 46 || lc === 45) ls--
        else break
      }
      var re = colon + 1
      while (re < n) {
        var rc = s.charCodeAt(re)
        if ((rc >= 97 && rc <= 122) || (rc >= 65 && rc <= 90) || (rc >= 48 && rc <= 57) || rc === 95 || rc === 47 || rc === 46 || rc === 45) re++
        else break
      }
      if (ls < colon && re > colon + 1) {
        out = (s.substring(ls, colon) + ':' + s.substring(colon + 1, re)).toLowerCase()
        break
      }
      colon = s.indexOf(':', colon + 1)
    }
    if (n <= 96) TYPE_ID_CACHE[key] = out
    return out
  }
  var VANILLA_CLEAN_INTERVAL_TICKS = 50   // 2.5초마다 잔존 바닐라 몹/동물 조용히 discard (부하 0 수준)
  function entityTypeIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw || raw === 'undefined' || raw === 'null') return ''
    // 정규식 제거 — parseTypeLower 캐시 사용
    return parseTypeLower(raw)
  }
  // 자연 스폰 사유 — RRPG 차원에서 전부 취소 (COMMAND · SPAWN_EGG 만 통과, 그 뒤 spawned 태그 검사로 한 번 더 거른다)
  var NATURAL_SPAWN_TYPES = {
    'NATURAL': 1, 'CHUNK_GENERATION': 1, 'STRUCTURE': 1, 'PATROL': 1, 'REINFORCEMENT': 1,
    'MOB_SUMMONED': 1, 'EVENT': 1, 'BREEDING': 1, 'CONVERSION': 1, 'JOCKEY': 1, 'TRIGGERED': 1,
    'SPAWNER': 1, 'DISPENSER': 1, 'TRIAL_SPAWNER': 1, 'UNKNOWN': 1
  }
  var MobCls = null
  try { MobCls = Java.loadClass('net.minecraft.world.entity.Mob') } catch (eMobCls) { MobCls = null }

  // 안전지대(안전구역 섬 모험가 마을) — RRPG_World_Shared_v1.js STARTER.village / SAFE_R 와 같은 값 (공용 값을 우선 읽는다)
  var SAFE_X = -1000
  var SAFE_Z = 540
  var SAFE_R = 38
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER && global.RRPGWorld.STARTER.village) {
      SAFE_X = Number(global.RRPGWorld.STARTER.village.x)
      SAFE_Z = Number(global.RRPGWorld.STARTER.village.z)
    }
    if (typeof global !== 'undefined' && global && global.RRPGWorld && typeof global.RRPGWorld.SAFE_R === 'number') SAFE_R = Number(global.RRPGWorld.SAFE_R)
  } catch (eSafe0) {}
  // 현재 외해 안전구역(모험가 마을 -1000,540) 주변 여유 반경만 제외 — 본섬 옛 안전구역(-382,330)/(-520,420)은 제외 안 함
  var SPAWN_MIN_SAFE_DIST = 48
  var SPAWN_MIN_SAFE_DIST2 = SPAWN_MIN_SAFE_DIST * SPAWN_MIN_SAFE_DIST

  // 주기 · 정리
  var SPAWN_INTERVAL_TICKS = 40      // 2초마다 1마리 소환 시도
  var SWEEP_INTERVAL_TICKS = 100     // 5초마다 과밀·방치 정리
  var DESPAWN_DIST = 80              // 플레이어와 이 거리보다 멀어진 스폰 몹은 정리
  var DESPAWN_DIST2 = DESPAWN_DIST * DESPAWN_DIST
  var TRIES_PER_ATTEMPT = 32

  // 구역별 설정 — 초원(1구역)은 기존 RRPG_MeadowMushroomSpawn_Server_v1.js 가 담당한다
  // 2026-12-24 형락님: "내가만든 커스텀몹아니면 모험차원에서 다지워" — 2~4구역 몹을 raks_mobs 독자 몹만으로 구성
  //   · 2구역 숲(Lv.5~9)          — 숲 곰(naturalist:bear 50) · 숲 멧돼지(naturalist:boar 50) 만
  //                                   2026-12-26 형락님 "그래" — 버섯 2종(brown/red_sporeling) 제외. 초원·늪지는 그대로.
  //   · 3구역 어두운 숲(검은숲) — 2026-12-26 "검은숲에 나오는 몹 다지우자"로 스폰 전부 제거 (해골 전사·숲의 수호자·숲 곰·숲 멧돼지·갈색/붉은 포자쟁이)
  //       잔존 rrpg_zone_3 태그 몹은 sweep 에서 제거한다. 해골 전사·숲의 수호자 엔티티 자체는 raks_mobs 에 남아 있으나 어디에도 스폰되지 않는다.
  //   · 4구역 늪지(Lv.15~20)      — 2026-12-29 형락님 "늪지에 왜 버섯 나오냐" → "초원이랑 숲만 내가만든거하고 나머지는 다빼"
  //                                  → 자동 스폰 전부 비활성화(ZONES 에서 제거 · 늪지 잔존 rrpg_zone_4 포자쟁이는 sweep 이 제거).
  //   · 2026-12-29 확정 — 자동 스폰은 1구역 초원(RRPG_MeadowMushroomSpawn_Server_v1.js) · 2구역 숲(이 파일 ZONES[2])만.
  //     w = 뽑기 가중치 (합계 대비)
  var ZONES = {
    2: {
      zone: 2, name: '숲', ground: 'minecraft:moss_block',
      cap: 30, nearCap: 12, nearR: 48, ringMin: 20, ringMax: 42, separation: 12,
      mobs: [
        { id: 'naturalist:bear', name: '숲 곰', w: 50 },
        { id: 'naturalist:boar', name: '숲 멧돼지', w: 50 }
      ]
    }
  }
  // 필드 몹 인식/추적 범위 — 선공·중립 전부 20블록 (2026-12-26 형락님: "모든 선공몹은 20블록이야" + "중립도 20블록")
  //   숲 곰·숲 멧돼지(선공화) · 붉은 포자쟁이(선공) · 해골 전사·숲의 수호자(선공, 현재 스폰 없음)
  //   갈색 포자쟁이(맞으면 반격하는 중립, 추적 24→20) · 보스 2종은 아레나 전용이라 제외한다.
  var FIELD_FOLLOW_RANGE = 20
  // 2026-12-27 곰 2배 · 멧돼지 1.5배 — 모험 차원 구역 스폰(rrpg_zone_spawn)만, 생활 월드 자연 스폰은 그대로
  //   · Naturalist 원본 크기 (naturalist-2.0.7 jar — NaturalistEntityTypes: EntityType.Builder.sized 실측)
  //       bear 1.4 × 1.7칸 · boar 0.9 × 0.9칸  (기존에 별도 스케일 없음 = 1.0배 기준)
  //   · 절대값: bear scale 2.0 → 히트박스 2.8 × 3.4칸 · boar 1.5 → 1.35 × 1.35칸
  //   · NeoForge 1.21.1 의 minecraft:generic.scale 속성은 LivingEntity 히트박스(EntityDimensions.scale) ·
  //     눈높이 · 모델 렌더(LivingEntityRenderer.scale→getScale) · 바운딩박스 기반 근접 사거리에 반영된다.
  //   · Naturalist 의 NaturalistMobRenderer 는 scale 을 덮어쓰지 않는다(jar 바이트코드 확인) — 표준 스케일 그대로 반영.
  var NATURALIST_SCALE = { 'naturalist:bear': 2.0, 'naturalist:boar': 1.5 }
  var FIELD_IDS = {
    'naturalist:bear': 1, 'naturalist:boar': 1,
    'raks_mobs:brown_sporeling': 1, 'raks_mobs:red_sporeling': 1,
    'raks_mobs:skeleton_warrior': 1, 'raks_mobs:forest_guardian': 1
  }
  // 가중치 뽑기 — w 없으면 1
  function pickMob(list) {
    if (!list || list.length === 0) return null
    var total = 0, i
    for (i = 0; i < list.length; i++) total += Math.max(1, Number(list[i].w) || 1)
    var r = Math.random() * total
    var acc = 0
    for (i = 0; i < list.length; i++) {
      acc += Math.max(1, Number(list[i].w) || 1)
      if (r < acc) return list[i]
    }
    return list[list.length - 1]
  }

  var tickCount = 0
  var WARNED = {}
  var STATS = { spawned: 0, removedFar: 0, removedCap: 0, removedSafe: 0, removedOld: 0, blockedSpawn: 0, blockedJoin: 0, removedJunk: 0, weatherCleared: 0, aggroSet: 0, aggroErr: 0, boarFight: 0, boarFlee: 0, boarTurn: 0, lastZone: 0, lastMob: '' }

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

  function world() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (e) {}
    return null
  }

  // ── 공통 도우미 (RRPG_MeadowMushroomSpawn_Server_v1.js 와 같은 방식) ──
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
  function removeTag(ent, tag) {
    try { if (typeof ent.removeTag === 'function') ent.removeTag(tag) } catch (e) {}
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (String(x.type) === 'minecraft:player') return true } catch (e2) {}
    return false
  }
  function isMobClass(ent) {
    if (!ent || !MobCls) return false
    try { return ent instanceof MobCls } catch (e) { return false }
  }
  function hasAnyAllowTag(ent) {
    for (var k in ALLOW_TAGS) {
      if (ALLOW_TAGS.hasOwnProperty(k) && hasTag(ent, k)) return true
    }
    return false
  }
  // RRPG 차원에 있어도 되는 개체인가 (2026-12-24 엄격) — 플레이어·비-Mob(아이템/투사체/NPC) · raks_mobs:* · rrpg_dummy · 보스/소환수만
  function isRaksMob(ent) {
    var id = entityTypeIdOf(ent)
    return id.indexOf('raks_mobs:') === 0
  }
  // 2026-12-26 자체 숲 곰·멧돼지(raks_mobs) 제거 → Naturalist 곰·멧돼지로 교체.
  //   모험 차원에서는 우리 스포너 태그(rrpg_zone_spawn)가 붙은 개체만 허용한다(자연 스폰 개체는 차단·정리).
  function isNaturalistZoneMob(ent) {
    var id = entityTypeIdOf(ent)
    if (id !== 'naturalist:bear' && id !== 'naturalist:boar') return false
    return hasTag(ent, TAG_SPAWN)
  }
  function isAllowedRrpgEntity(ent) {
    if (!ent) return true
    if (isPlayerLike(ent)) return true
    if (!isMobClass(ent)) return true
    if (isRaksMob(ent)) return true
    if (isNaturalistZoneMob(ent)) return true
    if (hasTag(ent, 'rrpg_dummy')) return true
    var k
    for (k in KEEP_BOSS_TAGS) { if (KEEP_BOSS_TAGS.hasOwnProperty(k) && hasTag(ent, k)) return true }
    return false
  }
  function spawnTypeOf(event) {
    var t = null
    try { t = event.type } catch (e1) {}
    if (t == null) { try { t = event.getType() } catch (e2) {} }
    if (t == null) return ''
    return String(t).toUpperCase()
  }
  function isAlive(ent) {
    if (!ent) return false
    try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) return false } catch (e1) {}
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e2) {}
    return true
  }
  function isTamed(ent) {
    try { return typeof ent.isTame === 'function' && !!ent.isTame() } catch (e) {}
    return false
  }
  function discardEnt(ent) {
    if (!ent) return false
    try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
    try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
    return false
  }
  function dist2(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz
    return dx * dx + dz * dz
  }

  function inSafeZone(x, z) {
    var W = world()
    if (W && typeof W.inSafeZone === 'function') {
      try { return !!W.inSafeZone(x, z) } catch (e) {}
    }
    return dist2(x, z, SAFE_X, SAFE_Z) <= (SAFE_R + 0.5) * (SAFE_R + 0.5)
  }
  function zoneOf(x, z) {
    var W = world()
    if (W && typeof W.starterZoneOf === 'function') {
      try { return Number(W.starterZoneOf(x, z)) } catch (e) {}
    }
    return -1
  }
  function blockIdAt(level, x, y, z) {
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut > 0) id = id.substring(0, cut)
        if (cut === 0) id = ''
        if (id && id.indexOf(':') > 0) return id
      }
    } catch (e) {}
    return ''
  }
  function isPassable(id) {
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') return true
    return id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' ||
      id === 'minecraft:fern' || id === 'minecraft:large_fern' ||
      id === 'minecraft:moss_carpet' || id === 'minecraft:vine' || id === 'minecraft:glow_lichen' ||
      id === 'minecraft:pink_petals' || id === 'minecraft:wildflowers' || id === 'minecraft:leaf_litter' ||
      id === 'minecraft:dandelion' || id === 'minecraft:poppy' || id === 'minecraft:azure_bluet' ||
      id === 'minecraft:oxeye_daisy' || id === 'minecraft:cornflower' || id === 'minecraft:allium' ||
      id === 'minecraft:blue_orchid' || id === 'minecraft:lily_of_the_valley' ||
      id === 'minecraft:red_tulip' || id === 'minecraft:orange_tulip' ||
      id === 'minecraft:white_tulip' || id === 'minecraft:pink_tulip' ||
      id === 'minecraft:brown_mushroom' || id === 'minecraft:red_mushroom' ||
      id === 'minecraft:crimson_fungus' || id === 'minecraft:warped_fungus' ||
      id === 'minecraft:crimson_roots' || id === 'minecraft:warped_roots' ||
      id === 'minecraft:dead_bush' || id === 'minecraft:snow' || id.indexOf('_flower') > 0
  }

  function islandReady(server) {
    try {
      if (String(server.persistentData.getString(BUILT_KEY) || '') !== '1') return false
    } catch (e) { return false }
    var W = world()
    if (W && W.srv && typeof W.srv.starterProgress === 'function') {
      try {
        var pct = Number(W.srv.starterProgress())
        if (isFinite(pct) && pct > 0 && pct < 100) return false
      } catch (e2) {}
    }
    return true
  }

  // ── 엔티티 수집 ──────────────────────────────────────────────────
  //   우리 태그(rrpg_zone_spawn) / 기존 초원 포자쟁이 태그를 모두 모은다.
  //   반환 항목: { ent, x, z, zone, kind: 'spawn' | 'meadow', tamed }
  function collectTagged(level) {
    var out = []
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e) { warnOnce('entities', e) }
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isAlive(ent)) continue
      var kind = ''
      var zone = 0
      if (hasTag(ent, TAG_SPAWN)) {
        kind = 'spawn'
        for (var z = 2; z <= 4; z++) {
          if (hasTag(ent, TAG_PREFIX + z)) { zone = z; break }
        }
        if (!zone) {
          var ex0 = Number(ent.x), ez0 = Number(ent.z)
          if (isFinite(ex0) && isFinite(ez0)) zone = zoneOf(ex0, ez0)
        }
      } else {
        for (var mk in MEADOW_TAGS) {
          if (MEADOW_TAGS.hasOwnProperty(mk) && hasTag(ent, mk)) { kind = 'meadow'; zone = 1; break }
        }
      }
      if (!kind) continue
      var ex = Number(ent.x), ez = Number(ent.z)
      if (!isFinite(ex) || !isFinite(ez)) continue
      out.push({ ent: ent, x: ex, z: ez, zone: zone, kind: kind, tamed: isTamed(ent) })
    }
    return out
  }

  function rrpgPlayers(server) {
    var out = []
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p) continue
      try { if (typeof p.isFake === 'function' && p.isFake()) continue } catch (e1) {}
      try { if (typeof p.isSpectator === 'function' && p.isSpectator()) continue } catch (e2) {}
      if (entityDimId(p) !== DIM) continue
      var px = Number(p.x), pz = Number(p.z)
      if (!isFinite(px) || !isFinite(pz)) continue
      out.push({ ent: p, x: px, z: pz })
    }
    return out
  }

  function nearestDist2(mob, players) {
    if (!players || players.length === 0) return Infinity
    var best = Infinity
    for (var i = 0; i < players.length; i++) {
      var d = dist2(mob.x, mob.z, players[i].x, players[i].z)
      if (d < best) best = d
    }
    return best
  }

  // 잔존 바닐라 몹/동물 자동 청소 — 모험(kubejs:rrpg)·보스(kubejs:rrpg_boss) 차원 전체
  //   raks_mobs:* · rrpg_dummy · 보스/소환수가 아닌 살아 있는 Mob 은 조용히 discard() (드롭·죽음 소리 없음)
  function purgeUnauthorized(level) {
    if (!level) return 0
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { return 0 }
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isAlive(ent)) continue
      if (!isMobClass(ent)) continue
      if (isAllowedRrpgEntity(ent)) continue
      try {
        if (typeof ent.discard === 'function') { ent.discard(); n++ }
      } catch (eD) {}
    }
    if (n > 0) STATS.removedJunk += n
    return n
  }
  // 두 차원 모두 — 2.5초마다 잔존 바닐라 몹·동물 정리
  function purgeBothDims(server) {
    var dims = [DIM, BOSS_DIM]
    var total = 0, di, lv
    for (di = 0; di < dims.length; di++) {
      lv = null
      try { lv = server.getLevel(dims[di]) } catch (e0) { lv = null }
      if (!lv) continue
      try { total += purgeUnauthorized(lv) } catch (eP) { warnOnce('purgeBoth', eP) }
    }
    return total
  }

  // 2구역 숲에서 제외한 버섯 몬스터(갈색·붉은 포자쟁이) 중 이미 소환돼 남아 있는 개체 판정.
  //   rrpg_zone_spawn + rrpg_zone_2 태그가 붙은 kind==='spawn' && zone===2 개체만 대상이다.
  //   · 초원 포자쟁이는 kind==='meadow'(rrpg_meadow_mushroom · rrpg_meadow_red_sporeling 태그) 라 걸리지 않는다.
  //   · 4구역 늪지 포자쟁이는 zone===4 라 걸리지 않는다.
  function isZone2OldSporeling(m) {
    if (!m || m.kind !== 'spawn' || m.zone !== 2) return false
    var tid = entityTypeIdOf(m.ent)
    return tid === 'raks_mobs:brown_sporeling' || tid === 'raks_mobs:red_sporeling'
  }

  // ── 정리 (5초마다) ───────────────────────────────────────────────
  function sweep(server) {
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return
    var players = rrpgPlayers(server)
    try { purgeUnauthorized(level) } catch (eJunk) { warnOnce('purge', eJunk) }
    var mobs = collectTagged(level)
    var i, m
    // 1) 길들인 개체에 붙은 우리 태그는 떼어 상한·정리에서 뺀다 (펫 보호)
    for (i = mobs.length - 1; i >= 0; i--) {
      m = mobs[i]
      if (!m.tamed) continue
      if (m.kind === 'spawn') removeTag(m.ent, TAG_SPAWN)
      mobs.splice(i, 1)
    }
    // 2) 안전지대 침입 · 80블록 밖 방치 정리 · 검은숲(3구역)·늪지(4구역) 잔존 몹 제거
    //    · 2026-12-26 "검은숲에 나오는 몹 다지우자" → 3구역 제거 · 2026-12-29 "나머지는 다빼" → 4구역(늪지 포자쟁이)도 제거.
    //    · 2구역 숲에서 뺀 포자쟁이(rrpg_zone_2 태그 + raks_mobs:brown_sporeling/red_sporeling)도 여기서 정리한다.
    //      초원(rrpg_meadow_* · kind==='meadow')은 이 판정에 걸리지 않는다(초원·숲만 유지).
    for (i = mobs.length - 1; i >= 0; i--) {
      m = mobs[i]
      if (m.kind === 'spawn' && (m.zone === 3 || m.zone === 4)) {
        discardEnt(m.ent)
        STATS.removedSafe++
        mobs.splice(i, 1)
        continue
      }
      if (isZone2OldSporeling(m)) {
        discardEnt(m.ent)
        STATS.removedOld++
        mobs.splice(i, 1)
        continue
      }
      if (inSafeZone(m.x, m.z)) {
        discardEnt(m.ent)
        STATS.removedSafe++
        mobs.splice(i, 1)
        continue
      }
      var nd = nearestDist2(m, players)
      if (nd > DESPAWN_DIST2) {
        discardEnt(m.ent)
        STATS.removedFar++
        mobs.splice(i, 1)
      }
    }
    // 3) 구역 상한 초과분 — 가장 멀리 있는 몹부터 제거
    for (var z = 2; z <= 4; z++) {
      var cfg = ZONES[z]
      if (!cfg) continue
      var list = []
      for (i = 0; i < mobs.length; i++) {
        if (mobs[i].kind === 'spawn' && mobs[i].zone === z) {
          list.push({ idx: i, mob: mobs[i], d: nearestDist2(mobs[i], players) })
        }
      }
      if (list.length <= cfg.cap) continue
      list.sort(function (a, b) { return b.d - a.d })
      var drop = list.length - cfg.cap
      // 원래 mobs 배열에서 제거할 인덱스 표시
      var dropIdx = {}
      for (i = 0; i < drop; i++) dropIdx[list[i].idx] = true
      var next = []
      for (i = 0; i < mobs.length; i++) {
        if (dropIdx[i]) {
          discardEnt(mobs[i].ent)
          STATS.removedCap++
        } else {
          next.push(mobs[i])
        }
      }
      mobs = next
    }
  }

  // ── 플레이어 중심 소환 ───────────────────────────────────────────
  function spotOk(level, cfg, x, z, mobs) {
    if (zoneOf(x, z) !== cfg.zone) return -1
    if (inSafeZone(x, z)) return -1
    if (dist2(x, z, SAFE_X, SAFE_Z) < SPAWN_MIN_SAFE_DIST2) return -1
    var W = world()
    if (!W || typeof W.starterHeightAt !== 'function') return -1
    if (typeof W.starterRoadDistance === 'function') {
      try { if (Number(W.starterRoadDistance(x, z)) <= 2.5) return -1 } catch (e) {}
    }
    var y = Number(W.starterHeightAt(x, z))
    if (!isFinite(y) || y < 64) return -1
    // 구역 테마 바닥(이끼/회백토/균사체) 위인지 확인
    if (blockIdAt(level, x, y, z) !== cfg.ground) return -1
    // 끼임 방지 (2026-12-26 거목 개편) — 중심 한 칸만 보던 검사를 3×3 발자국으로 넓힌다.
    //   · 중심 열은 머리 위 4칸(y+1~y+4) 전부 통과 가능해야 한다 (큰 몹 키·점프 여유).
    //   · 주변 8칸은 y+1~y+3 에 원목·잎·버섯줄기 같은 단단한 블록이 없어야 한다 —
    //     나무 줄기 바로 옆·낮은 수관 아래에 스폰해 끼여 죽는 자리를 거른다.
    //     (주변 바닥 높이가 달라도 같은 절대 높이로 검사해 경사면 끼임까지 막는다)
    for (var dy = 1; dy <= 4; dy++) {
      if (!isPassable(blockIdAt(level, x, y + dy, z))) return -1
    }
    for (var ox = -1; ox <= 1; ox++) {
      for (var oz = -1; oz <= 1; oz++) {
        if (ox === 0 && oz === 0) continue
        for (var oy = 1; oy <= 3; oy++) {
          var nid = blockIdAt(level, x + ox, y + oy, z + oz)
          if (!nid) return -1
          if (isPassable(nid)) continue
          return -1
        }
      }
    }
    var sep = cfg.separation || 12
    for (var i = 0; i < mobs.length; i++) {
      if (dist2(x, z, mobs[i].x, mobs[i].z) < sep * sep) return -1
    }
    return y
  }

  function summonMob(server, mob, zone, x, y, z) {
    var tagZone = TAG_PREFIX + zone
    var nbt = '{Tags:["' + TAG_SPAWN + '","' + tagZone + '"]'
    if (mob.nbt) nbt += ',' + mob.nbt
    // 필드 몹(선공·중립)은 소환 시점부터 인식/추적 20블록 (기존 개체는 aggro 주기 강제가 맞춘다)
    // 2026-12-27 — 곰·멧돼지는 소환 NBT 속성으로 generic.scale 을 바로 붙인다 (기존 개체는 0.5초 주기 스캔이 맞춘다)
    var attrNbt = []
    if (FIELD_IDS[mob.id]) attrNbt.push('{id:"minecraft:generic.follow_range",base:' + FIELD_FOLLOW_RANGE + 'd}')
    var natScale = NATURALIST_SCALE[mob.id]
    if (natScale) attrNbt.push('{id:"minecraft:generic.scale",base:' + natScale + 'd}')
    if (attrNbt.length > 0) nbt += ',attributes:[' + attrNbt.join(',') + ']'
    // raks_mobs 전용 모드 몹은 CustomName 을 붙이지 않는다(언어 파일 이름 · 바닐라 흰 이름표 0%)
    if (mob.name && String(mob.id).indexOf('raks_mobs:') !== 0) nbt += ',CustomName:\'{"text":"' + mob.name + '"}\''
    nbt += ',CustomNameVisible:0b}'
    try {
      server.runCommandSilent('execute in ' + DIM + ' run summon ' + mob.id + ' ' +
        (x + 0.5) + ' ' + (y + 1) + ' ' + (z + 0.5) + ' ' + nbt)
      return true
    } catch (e) {
      warnOnce('summon', e)
      return false
    }
  }

  function trySpawn(server) {
    if (!islandReady(server)) return
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return
    var players = rrpgPlayers(server)
    if (players.length === 0) return

    var mobs = collectTagged(level)
    // 길들인 개체는 제외
    var active = []
    var i, z
    for (i = 0; i < mobs.length; i++) if (!mobs[i].tamed) active.push(mobs[i])

    // 구역별 전체 수
    var zoneCount = { 2: 0, 3: 0, 4: 0 }
    for (i = 0; i < active.length; i++) {
      if (active[i].kind === 'spawn' && zoneCount[active[i].zone] !== undefined) zoneCount[active[i].zone]++
    }

    // 소환 기준이 될 플레이어 후보 — 해당 구역(2~4)에 있고 안전지대 밖
    var anchors = []
    for (i = 0; i < players.length; i++) {
      var p = players[i]
      var pz = zoneOf(p.x, p.z)
      var cfg = ZONES[pz]
      if (!cfg) continue
      if (inSafeZone(p.x, p.z)) continue
      if (zoneCount[pz] >= cfg.cap) continue
      var near = 0
      for (z = 0; z < active.length; z++) {
        if (active[z].kind !== 'spawn' || active[z].zone !== pz) continue
        if (dist2(p.x, p.z, active[z].x, active[z].z) <= cfg.nearR * cfg.nearR) near++
      }
      if (near >= cfg.nearCap) continue
      anchors.push(p)
    }
    if (anchors.length === 0) return

    var anchor = anchors[Math.floor(Math.random() * anchors.length)]
    var az = zoneOf(anchor.x, anchor.z)
    var acfg = ZONES[az]
    if (!acfg || !acfg.mobs || acfg.mobs.length === 0) return
    var tries = TRIES_PER_ATTEMPT
    for (var t = 0; t < tries; t++) {
      var ang = Math.random() * Math.PI * 2
      var r = acfg.ringMin + Math.random() * (acfg.ringMax - acfg.ringMin)
      var x = Math.floor(anchor.x + Math.cos(ang) * r)
      var zc = Math.floor(anchor.z + Math.sin(ang) * r)
      var y = spotOk(level, acfg, x, zc, active)
      if (y < 0) continue
      var mob = pickMob(acfg.mobs)
      if (!mob) return
      if (!summonMob(server, mob, az, x, y, zc)) return
      STATS.spawned++
      STATS.lastZone = az
      STATS.lastMob = mob.id
      return // 한 번에 1마리만
    }
  }

  // ── RRPG 차원 자연 스폰 전역 차단 (① checkSpawn) ─────────────────
  try {
    EntityEvents.checkSpawn(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        var dim = levelDimId(event.level)
        if (!isGuardDim(dim)) return
        if (isPlayerLike(ent)) return
        if (!isMobClass(ent)) return
        var st = spawnTypeOf(event)
        // 커맨드(/summon)·스폰 알만 통과 — 그 뒤 spawned 이벤트가 허용 목록을 확인한다
        if (st === 'COMMAND' || st === 'SPAWN_EGG') return
        if (isAllowedRrpgEntity(ent)) return
        // 2026-12-24: 모험·보스 차원 전역 자연 스폰 100% 차단 (raks_mobs:* · 허수아비 · 보스/소환수만 허용)
        if (dim === BOSS_DIM) {
          // 보스 전용 차원 — 허용 목록 외 전부 차단
          block = true
        } else {
          block = true
        }
      } catch (eC) { warnOnce('checkSpawn', eC) }
      if (block) { STATS.blockedSpawn++; event.cancel() }
    })
  } catch (eRegCS) { console.error(TAG + ' EntityEvents.checkSpawn 등록 실패: ' + eRegCS) }

  // ── RRPG 차원 자연 스폰 전역 차단 (② EntityJoinLevelEvent) ────────
  try {
    EntityEvents.spawned(function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: Mob 이 아니면(플레이어·낙하 블록·아이템·경험치 구슬·투사체) 차단 대상이 아니므로 즉시 종료
        if (!isMobClass(ent)) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (!isGuardDim(levelDimId(lv))) return
        if (isPlayerLike(ent)) return
        if (isAllowedRrpgEntity(ent)) return
        block = true
      } catch (eS) { warnOnce('spawned_guard', eS) }
      if (block) { STATS.blockedJoin++; event.cancel() }
    })
  } catch (eRegSp) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp) }

  // ── kubejs:rrpg · kubejs:rrpg_boss 날씨 항상 맑음 고정 (생활 월드 오버월드는 건드리지 않음) ──
  function keepRrpgWeatherClear(server) {
    var dims = [DIM, BOSS_DIM]
    var cleared = 0
    var di, lv, bad
    for (di = 0; di < dims.length; di++) {
      lv = null
      try { lv = server.getLevel(dims[di]) } catch (e0) { lv = null }
      if (!lv) continue
      bad = false
      try { if (typeof lv.isRaining === 'function' && lv.isRaining()) bad = true } catch (e1) {}
      try { if (typeof lv.isThundering === 'function' && lv.isThundering()) bad = true } catch (e2) {}
      if (!bad) continue
      try {
        if (typeof lv.setWeatherParameters === 'function') {
          lv.setWeatherParameters(6000, 0, false, false)
          STATS.weatherCleared++
          cleared++
        }
      } catch (e3) { warnOnce('weather', e3) }
    }
    return cleared
  }

  // ── Naturalist 곰·멧돼지 선공 (2026-12-26 형락님: "선공아니면 선공으로 만들고") ──
  //   Naturalist 기본 AI 는 둘 다 NeutralMob 이다.
  //     · 곰   — 낮에는 반격만, 밤/어둠·새끼 근처에서만 선공. 근접 공격 목표는 손에 음식이 없을 때만.
  //     · 멧돼지 — 플레이어를 피하고 맞으면 반격, 체력 절반 아래면 도망(분노 해제).
  //   모험 차원 구역 스폰 개체(rrpg_zone_spawn)만 0.5초마다 20블록 안 가장 가까운 플레이어를
  //   분노 대상(setPersistentAngerTarget) + 타깃(setTarget)으로 지정해 선공 상태로 유지한다.
  //   분노 상태를 같이 걸어야 두 종의 근접 공격 목표(canUse 의 isAggro 검사)가 켜지고,
  //   멧돼지 도망 목표의 분노 해제도 다음 주기에 다시 덮인다.
  //   생활 월드 자연 개체·길들인 개체·새끼·안전지대 안 플레이어는 건드리지 않는다.
  //   같은 스캔에서 필드 몹 전부(FIELD_IDS, 중립 갈색 포자쟁이 포함)의 follow_range 를 20으로 강제한다 —
  //   갈색 포자쟁이(24)·붉은 포자쟁이(기본 32)·해골 전사(32)·숲의 수호자(36)·곰/멧돼지 모드 기본값까지 기존 개체 포함.
  //   · 2026-12-26 12:39 형락님 "멧돼지가 선공을 안한다 곰도": 예전 코드는 best.ent.getUUID() 를 썼는데
  //     KubeJS 2101 은 getUUID 를 getUuid / 속성 uuid 로 리매핑(@RemapForJS)해 이 호출이 TypeError 를 낸다.
  //     예외는 바로 아래 try/catch 가 삼켜서 (warnOnce 한 번만 기록) 분노·타깃 지정이 통째로 실행되지 않았다.
  //     → targetUuidOf() 로 uuid 속성(→ getUuid → getUUID)을 읽는다.
  //   · 곰은 추가로 잠(SleepGoal)·먹이 들고 앉기(BearMeleeAttackGoal 은 빈 손일 때만 true)를 wakeBearForAggro() 로 해제한다.
  //   · 생활 월드 자연 개체는 이 함수 대상이 아니다(level 이 kubejs:rrpg 이고 rrpg_zone_spawn 태그가 있어야 함).
  var AGGRO_RANGE = FIELD_FOLLOW_RANGE
  var AGGRO_INTERVAL_TICKS = 10   // 0.5초마다

  // ── 숲 멧돼지 반피 이하 반격 패턴 (2026-12-26 형락님) ────────────────────────────
  //   "멧돼지는 도망가다가 갑자기 돌아서서 달려와서 때리는애들도 있게해" → "일부말고 전부로하자"
  //   → "절반정도는 또 도망안가고 싸우게" + "언제 유턴해서올지는 랜덤이야"
  //   대상: 모험 차원(kubejs:rrpg) 의 rrpg_zone_spawn 태그 숲 멧돼지(naturalist:boar)만 — 생활 월드 멧돼지는 절대 건드리지 않는다.
  //   Naturalist Boar.isAggro() = getHealth() > getMaxHealth()/2 라서 반피 이하면 도주(BoarAvoidPlayerGoal · 우선순위 3)가 켜지고
  //   근접 공격(BoarMeleeAttackGoal · 우선순위 4)은 isAggro 검사에서 꺼진다 → 아래 스캔(0.5초)에서 반피 진입을 처음 보는 순간
  //   개체 성격을 딱 1회 뽑아 굳힌다:
  //     · BOAR_FIGHT_CHANCE(0.5) 즉시 항전형 — rrpg_boar_enraged 태그를 바로 부여 → 도망 없이 그대로 싸운다.
  //     · 나머지 0.5 유턴 반격형 — BOAR_TURN_MIN_TICKS~BOAR_TURN_MAX_TICKS(20~90틱 = 1.0~4.5초) 사이 무작위 틱만큼 도주 AI 로 달아난 뒤
  //       그 시각에 rrpg_boar_enraged 태그를 붙여 유턴 → BoarMeleeAttackGoal 돌진·근접 공격.
  //   · 도주 중에는 타깃·분노를 채우지 않는다(진짜로 달아나게). 유턴 시점에 그 자리에서 타깃·분노를 즉시 채운다.
  //   · rrpg_boar_enraged 태그는 raks_mobs Mixin(BoarEnrageMixin) 이 Boar.isAggro() 를 true 로 만들어 주는 스위치다.
  //     (도주 목표 꺼짐 + 근접 공격 목표 켜짐 + aiStep 의 stopBeingAngry 차단 · 정품 돌진 모션/사운드 그대로)
  //   · 태그는 NBT 에 저장되고 떼지 않는다 — 100% 모든 멧돼지가 결국 싸우고 영구 도망은 없다.
  //   · 검사가 0.5초(10틱) 주기라 실제 유턴 판정은 0.5초 격자로 이뤄지고, BoarMeleeAttackGoal 의
  //     20틱 canUse 검사 간격 때문에 돌진 시작까지 최대 1초가 더 걸릴 수 있다.
  //   · 성격·마감 시각(boarState)은 JS 메모리 상태라 서버 재시작이나 /reload 뒤에는 한 번 새로 뽑는다(이미 태그가 붙은 개체는 그대로 유지).
  var BOAR_ENRAGE_TAG = 'rrpg_boar_enraged'
  var BOAR_MODE_FIGHT = 1
  var BOAR_MODE_TURN = 2
  var BOAR_FIGHT_CHANCE = 0.5
  var BOAR_TURN_MIN_TICKS = 20    // 1.0초
  var BOAR_TURN_MAX_TICKS = 90    // 4.5초
  var boarState = {}              // String(entity id) → { mode: BOAR_MODE_*, deadline: tickCount, ent: entity }
  function boarKeyOf(ent) {
    try { var id = ent.id; if (id !== undefined && id !== null) return String(id) } catch (eBk0) {}
    return ''
  }
  // Naturalist Boar.isAggro() 와 같은 경계 — 체력 > 최대/2 이면 아직 아그로(반피 위)
  function boarIsLowHealth(ent) {
    try {
      var hp = Number(ent.getHealth())
      var max = Number(ent.getMaxHealth())
      if (!isFinite(hp) || !isFinite(max) || max <= 0) return false
      return !(hp > max / 2)
    } catch (eBlh) { return false }
  }
  function boarHasEnrageTag(ent) { return hasTag(ent, BOAR_ENRAGE_TAG) }
  function boarAddEnrageTag(ent) {
    try { if (typeof ent.addTag === 'function') ent.addTag(BOAR_ENRAGE_TAG) } catch (eBat) { warnOnce('boarTag', eBat) }
  }
  // 반환값 true  = 지금 싸우는 중(아래에서 타깃·분노를 채운다 / 이미 태그가 붙어 있으면 영구 true)
  //        false = 유턴 대기(도주 중) — 이번 주기에는 타깃·분노를 건드리지 않는다
  function updateBoarCounterAttack(ent, key) {
    if (boarHasEnrageTag(ent)) {
      var s0 = key ? boarState[key] : null
      if (!s0 || s0.mode !== BOAR_MODE_FIGHT) {
        if (key) boarState[key] = { mode: BOAR_MODE_FIGHT, deadline: 0, ent: ent }
      } else {
        s0.ent = ent
      }
      return true
    }
    if (!boarIsLowHealth(ent)) return true   // 아직 반피 위 — 지금처럼 선공 유지 (성격은 아직 정하지 않는다)
    var st = key ? boarState[key] : null
    if (!st) {
      // 반피 진입 첫 관측 — 성격 1회 결정
      if (Math.random() < BOAR_FIGHT_CHANCE) {
        boarAddEnrageTag(ent)
        if (key) boarState[key] = { mode: BOAR_MODE_FIGHT, deadline: 0, ent: ent }
        STATS.boarFight++
        return true
      }
      var span = BOAR_TURN_MAX_TICKS - BOAR_TURN_MIN_TICKS + 1
      var delay = BOAR_TURN_MIN_TICKS + Math.floor(Math.random() * span)
      st = { mode: BOAR_MODE_TURN, deadline: tickCount + delay, delay: delay, ent: ent }
      if (key) boarState[key] = st
      STATS.boarFlee++
      return false
    }
    if (st.mode === BOAR_MODE_TURN) {
      st.ent = ent
      if (tickCount < st.deadline) return false   // 아직 도주 중
      boarAddEnrageTag(ent)
      st.mode = BOAR_MODE_FIGHT
      st.deadline = 0
      STATS.boarTurn++
      return true
    }
    return true
  }
  var AttributesCls = null
  try { AttributesCls = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eAttrCls) { AttributesCls = null }
  function enforceFieldFollowRange(ent) {
    if (!ent || !AttributesCls || !AttributesCls.FOLLOW_RANGE) return
    try {
      var inst = ent.getAttribute(AttributesCls.FOLLOW_RANGE)
      if (!inst || typeof inst.setBaseValue !== 'function') return
      var cur = NaN
      try { if (typeof inst.getBaseValue === 'function') cur = Number(inst.getBaseValue()) } catch (eCur) {}
      if (!isFinite(cur) || Math.abs(cur - FIELD_FOLLOW_RANGE) > 0.001) inst.setBaseValue(FIELD_FOLLOW_RANGE)
    } catch (eFollow) { warnOnce('fieldFollowRange', eFollow) }
  }
  // 2026-12-27 곰 2배(2.0) · 멧돼지 1.5배(1.5) — rrpg_zone_spawn 개체만 (생활 월드 자연 스폰은 건드리지 않는다)
  function enforceNaturalistScale(ent, id) {
    var want = NATURALIST_SCALE[id]
    if (!want || !ent || !AttributesCls || !AttributesCls.SCALE) return false
    try {
      var inst = ent.getAttribute(AttributesCls.SCALE)
      if (!inst || typeof inst.setBaseValue !== 'function') return false
      var cur = NaN
      try { if (typeof inst.getBaseValue === 'function') cur = Number(inst.getBaseValue()) } catch (eCur0) {}
      if (!isFinite(cur) || Math.abs(cur - want) > 0.001) { inst.setBaseValue(want); return true }
    } catch (eSc) { warnOnce('naturalistScale', eSc) }
    return false
  }
  function isCreativePlayer(p) {
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e1) {}
    try { if (p.abilities && p.abilities.instabuild) return true } catch (e2) {}
    return false
  }
  // 플레이어 UUID 를 KubeJS 2101 에서 실제로 존재하는 이름으로 읽는다.
  //   · KubeJS Rhino 는 Entity.getUUID() 에 @RemapForJS("getUuid") 를 붙여 JS 이름을 getUuid 로 바꿔 노출한다
  //     (getYRot → getYaw 와 같은 규칙). 따라서 getUUID() 는 undefined 이고 호출하면 TypeError 가 난다.
  //   · 속성 uuid(빈 getter getUuid) → getUuid() → getUUID() 순으로 시도한다.
  function targetUuidOf(p) {
    if (!p) return null
    try { var u0 = p.uuid; if (u0) return u0 } catch (eU0) {}
    try { if (typeof p.getUuid === 'function') { var u1 = p.getUuid(); if (u1) return u1 } } catch (eU1) {}
    try { if (typeof p.getUUID === 'function') { var u2 = p.getUUID(); if (u2) return u2 } } catch (eU2) {}
    return null
  }
  var EquipmentSlotCls = null
  try { EquipmentSlotCls = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eEsCls) { EquipmentSlotCls = null }
  var ItemStackCls = null
  try { ItemStackCls = Java.loadClass('net.minecraft.world.item.ItemStack') } catch (eIsCls) { ItemStackCls = null }
  // 곰 전용 — 밤에 잠들거나(SleepGoal) 먹이를 들어 앉아 있으면 분노 타깃을 줘도 공격이 안 나간다.
  //   · Bear.canSleep() 은 isAngry()==false 일 때만 true — 아래에서 남은 분노 시간을 매 주기 다시 채우므로 재수면은 막힌다.
  //   · Bear$BearMeleeAttackGoal.canUse()/canContinueToUse() 는 getMainHandItem().isEmpty() 일 때만 true — 손에 든 먹이를 비운다.
  //   · Bear.aiStep() 은 손이 비지 않았으면 stopBeingAngry() 를 부르므로 빈손이 분노 유지에도 필요하다.
  //   여기서는 구역 스폰 곰(rrpg_zone_spawn 태그)만 대상이다 — 생활 월드 자연 곰은 건드리지 않는다.
  function wakeBearForAggro(ent) {
    try { if (typeof ent.isSleeping === 'function' && ent.isSleeping() && typeof ent.setSleeping === 'function') ent.setSleeping(false) } catch (eSl) {}
    try { if (typeof ent.isSitting === 'function' && ent.isSitting() && typeof ent.setSitting === 'function') ent.setSitting(false) } catch (eSi) {}
    try { if (typeof ent.isEating === 'function' && ent.isEating() && typeof ent.setEating === 'function') ent.setEating(false) } catch (eEa) {}
    try { if (typeof ent.isSniffing === 'function' && ent.isSniffing() && typeof ent.setSniffing === 'function') ent.setSniffing(false) } catch (eSn) {}
    try {
      if (typeof ent.getMainHandItem === 'function' && EquipmentSlotCls && ItemStackCls) {
        var mh = ent.getMainHandItem()
        if (mh && !mh.isEmpty()) ent.setItemSlot(EquipmentSlotCls.MAINHAND, ItemStackCls.EMPTY)
      }
    } catch (eHeld) {}
  }
  function aggroNaturalistZoneMobs(server) {
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return 0
    var players = rrpgPlayers(server)
    // collectTagged 전체 스캔 대신 타입 ID 먼저 거르는 가벼운 단일 스캔 (0.5초 주기)
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (eEnt) { warnOnce('aggroEntities', eEnt); return 0 }
    var set = 0
    var seenBoars = {}
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isAlive(ent)) continue
      var id = entityTypeIdOf(ent)
      if (!FIELD_IDS[id]) continue
      if (isTamed(ent)) continue
      // 필드 몹 전부(선공·중립) 인식/추적 20블록 강제 (플레이어 유무와 무관, 기존 개체 포함)
      enforceFieldFollowRange(ent)
      // 곰·멧돼지 선공 타깃 지정은 구역 스폰 개체만 (붉은 포자쟁이 등은 자체 선공 AI + follow_range 로 충분)
      if (id !== 'naturalist:bear' && id !== 'naturalist:boar') continue
      if (!hasTag(ent, TAG_SPAWN)) continue
      // 2026-12-27 모험 차원 구역 스폰 곰·멧돼지 크기 강제 (기존 소환 개체 포함 · 소생·리로드 뒤에도 유지)
      enforceNaturalistScale(ent, id)
      var babyNow = false
      try { if (typeof ent.isBaby === 'function' && ent.isBaby()) babyNow = true } catch (eB) {}
      if (babyNow) continue
      // 숲 멧돼지 — 반피 이하 반격 패턴(즉시 항전 50% / 유턴 반격 50% + 랜덤 지연)
      if (id === 'naturalist:boar') {
        var bKey = boarKeyOf(ent)
        if (bKey) seenBoars[bKey] = 1
        var boarAggro = updateBoarCounterAttack(ent, bKey)
        if (!boarAggro) continue   // 유턴 대기(도주 중) — 타깃·분노를 채우지 않는다
      }
      if (players.length === 0) continue
      var mx = Number(ent.x), mz = Number(ent.z)
      if (!isFinite(mx) || !isFinite(mz)) continue
      if (inSafeZone(mx, mz)) continue
      // 가장 가까운 플레이어 (안전지대 안·크리에이티브 제외, 시야가 닿을 때만)
      var best = null
      var bestD2 = AGGRO_RANGE * AGGRO_RANGE
      for (var j = 0; j < players.length; j++) {
        var pl = players[j]
        if (inSafeZone(pl.x, pl.z)) continue
        if (isCreativePlayer(pl.ent)) continue
        var d2 = dist2(mx, mz, pl.x, pl.z)
        if (d2 > bestD2) continue
        try {
          if (typeof ent.hasLineOfSight === 'function' && !ent.hasLineOfSight(pl.ent)) continue
        } catch (eLos) {}
        best = pl
        bestD2 = d2
      }
      if (!best) continue
      var targetUuid = targetUuidOf(best.ent)
      if (!targetUuid) { STATS.aggroErr++; continue }
      try {
        if (id === 'naturalist:bear') wakeBearForAggro(ent)
        if (typeof ent.setPersistentAngerTarget === 'function') {
          ent.setPersistentAngerTarget(targetUuid)
        }
        if (typeof ent.setRemainingPersistentAngerTime === 'function') {
          ent.setRemainingPersistentAngerTime(600)
        }
        if (typeof ent.setTarget === 'function') ent.setTarget(best.ent)
        set++
      } catch (eAggro) { STATS.aggroErr++; warnOnce('aggroNaturalist', eAggro) }
    }
    // 죽거나 사라진 멧돼지의 상태 정리
    for (var pk in boarState) {
      if (!boarState.hasOwnProperty(pk)) continue
      var ps = boarState[pk]
      if (!seenBoars[pk] || !ps || !ps.ent || !isAlive(ps.ent)) delete boarState[pk]
    }
    if (set > 0) STATS.aggroSet += set
    return set
  }

  // ── 틱 ─────────────────────────────────────────────────────────
  try {
    ServerEvents.tick(function (event) {
      tickCount++
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      if (tickCount % AGGRO_INTERVAL_TICKS === 0) {
        try { aggroNaturalistZoneMobs(server) } catch (eAggro) { warnOnce('aggroNaturalist', eAggro) }
      }
      if (tickCount % 20 === 0) {
        try { keepRrpgWeatherClear(server) } catch (eW) { warnOnce('weather', eW) }
      }
      if (tickCount % VANILLA_CLEAN_INTERVAL_TICKS === 0) {
        try { purgeBothDims(server) } catch (eClean) { warnOnce('clean', eClean) }
      }
      if (tickCount % SWEEP_INTERVAL_TICKS === 0) {
        try { sweep(server) } catch (eS) { warnOnce('sweep', eS) }
      }
      if (tickCount % SPAWN_INTERVAL_TICKS === 0) {
        try { trySpawn(server) } catch (eSp) { warnOnce('spawn', eSp) }
      }
    })
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg)
  }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.mobSpawner = {
        ZONES: ZONES,
        TAGS: { spawn: TAG_SPAWN, prefix: TAG_PREFIX, meadow: MEADOW_TAGS },
        LIMITS: { despawnDist: DESPAWN_DIST, spawnEveryTicks: SPAWN_INTERVAL_TICKS, sweepEveryTicks: SWEEP_INTERVAL_TICKS },
        STATS: STATS,
        collectTagged: collectTagged,
        sweep: sweep,
        trySpawn: trySpawn,
        summonMob: summonMob,
        spotOk: spotOk,
        purgeUnauthorized: purgeUnauthorized,
        purgeBothDims: purgeBothDims,
        pickMob: pickMob,
        isAllowedRrpgEntity: isAllowedRrpgEntity,
        keepRrpgWeatherClear: keepRrpgWeatherClear,
        aggroNaturalistZoneMobs: aggroNaturalistZoneMobs,
        NATURALIST_SCALE: NATURALIST_SCALE,
        enforceNaturalistScale: enforceNaturalistScale,
        boarState: boarState,
        updateBoarCounterAttack: updateBoarCounterAttack,
        boarIsLowHealth: boarIsLowHealth,
        BOAR_COUNTER: { tag: BOAR_ENRAGE_TAG, fightChance: BOAR_FIGHT_CHANCE, turnMinTicks: BOAR_TURN_MIN_TICKS, turnMaxTicks: BOAR_TURN_MAX_TICKS, modeFight: BOAR_MODE_FIGHT, modeTurn: BOAR_MODE_TURN }
      }
    }
  } catch (eBridge) {}

  console.info(TAG + ' 로드 완료 — 숲(2: 곰·멧돼지 50:50) · 늪지(4) 몹 스폰 (검은숲 3구역 몹 제거 · 2구역 잔존 포자쟁이 sweep 정리) + RRPG 차원 자연 스폰 전역 차단(checkSpawn·spawned·5초 정리) + 80블록 방치·과밀·안전지대 정리 + 곰·멧돼지 선공(20블록) + 숲 멧돼지 반피 이하 반격(50% 즉시 항전 · 50% 1.0~4.5초 랜덤 지연 후 유턴 돌진 · rrpg_boar_enraged)')
})()
