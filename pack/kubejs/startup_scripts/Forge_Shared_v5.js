// kubejs/startup_scripts/Forge_Shared_v5.js
// ⚒ 모루 강화 & 마법부여대 마력 각인 — 공통 정의 (서버·클라이언트가 같이 씀)
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   kubejs/startup_scripts/Forge_Shared_v5.js     ← 이 파일
//   kubejs/server_scripts/Forge_Server_v8.js       (강화 · 효과 · ForgeCore)
//   kubejs/server_scripts/Engrave_Server_v1.js     (마력 각인 적용/해제)
//   kubejs/client_scripts/Forge_Client_v14.js      (강화 · 분해 · 잠금 창)
//   kubejs/client_scripts/Engrave_Client_v1.js     (마력 각인 창)
//   kubejs/assets/kubejs/...                      ← 재료 아이템 텍스처·모델·한글 이름 · GUI(forge_v15/engrave_v1)
//   (이전 Forge_Shared_v4.js · Forge_Server_v7.js · Forge_Client_v13.js 는 지워 주세요 —
//    같이 있으면 표가 두 번 정의되고 이벤트가 두 번 걸립니다)
//
// ── v6 (2026-12-15) — 강화 비용 대폭 증가 ────────────────────────
//  1) COST_TABLE 골드를 단계마다 약 1.6배씩 커지는 지수 곡선으로 교체
//       +0 1,000원 → +9 67,000원 → +14 705,000원 → +19 7,400,000원 (첫 단계의 7,400배)
//  2) 강화석도 구간마다 증가: +0 1개 → +9 10개 → +14 32개 → +19 100개
//  3) 표시(클라이언트)·차감(서버) 모두 global.ForgeShared.costOf() 하나만 쓰므로 자동 동기화
//
// ── v5 (2026-12-13) — 고강화 비용 묵직하게 ────────────────────────
//  1) COST_TABLE 골드 비용을 '장기 목표'에 맞게 올렸습니다 (이전: +0 100원 ~ +19 35,000원)
//       +0~+4   입문        500 ~ 3,000원      (한 번에 몇 백~몇 천)
//       +5~+9   중반        5,500 ~ 28,000원
//       +10~+14 고강화 진입  45,000 ~ 140,000원
//       +15~+19 최상위      200,000 ~ 500,000원
//     → +10강 이상은 상점에서 가공품을 팔아 모은 돈을 크게 써야 닿는 구간입니다
//  2) 강화석 개수·확률표·각인·보너스는 v4 와 같습니다 (바뀐 것은 골드 비용뿐)
//  3) 서버·클라이언트는 global.ForgeShared.costOf() 만 쓰므로 두 파일은 그대로 호환됩니다
//
// ── v4 (2026-12-13) ──────────────────────────────────────────────
//  1) 강화 재료 5종을 실제 아이템으로 등록 (강화석·파괴 방지석·하락 방지권·성공률 보석·마력 결정)
//  2) 0% 확률 구간은 절대로 나오지 않도록 enhanceRoll 에 하한 가드를 넣었습니다
//     (파괴 0%·하락 0%·성공 0% 구간은 그 결과로 절대 빠지지 않음)
//  3) /강화 관리 지급 에서 쓸 재료 종류표(ADMIN_KINDS)를 여기서 한 번만 정의
//  4) 아이템 등급·설명(툴팁)도 함께 등록
//
// ── 강화 구조 (메이플 스타포스식) ────────────────────────────────
//   비용      : 골드(Numismatics 은행) + 강화석
//   +0~+4     : 실패해도 단계 유지 (파괴 없음)
//   +5~+7     : 실패 시 일정 확률로 -1 (하락)
//   +8~+14    : 하락 + 파괴 확률이 단계마다 커짐
//   +15~+19   : 고강화 구간 (성공 22%~10%, 파괴 10%~18%)
//   최대 +20  : MAX_ENH = 20
//   파괴 방지석: 켜면 파괴 0% (파괴 몫이 '유지'로 바뀜)
//   하락 방지권: 켜면 하락 0% (하락 몫이 '유지'로 바뀜) — +5 부터 하락이 생기는 구간에서만 소모
//   성공률 보석: 켜면 성공 +10%p (유지 확률에서 깎아 옴)
//   단조 미니게임: 달궈진 지점을 5군데 두드리면 성공 +1%p 씩 (최대 +5%p, 유지에서 깎아 옴)
//   → 확률·비용은 전부 이 파일 표에서 나오고, 서버·클라이언트·미리보기가 같은 값을 씁니다.
(() => {
  // ══════════════════════════════════════════════════════════════
  // 0. 기본 상수
  // ══════════════════════════════════════════════════════════════
  var F = {
    VERSION: 8,          // 표 내부 버전 (파일 이름 v5 와 별개로 계속 올려 온 번호)
    MAX_ENH: 20,
    MAX_SEALS: 2,

    // 단조 미니게임 (모루 스테이지에서 달궈진 지점 5군데 두드리기)
    MG_ROUNDS: 5,          // 두드리는 지점 수
    MG_HIT_PTS: 1,         // 한 군데 맞출 때마다 +1%p
    MG_MAX_BONUS: 5,       // 성공 확률에 더할 수 있는 최대치 (%p)
    MG_WINDOW_MIN: 1150,   // 지점이 식기까지 (빠른 쪽, ms)
    MG_WINDOW_MAX: 1250,   // 지점이 식기까지 (느린 쪽, ms)

    // 아이템 custom_data(minecraft:custom_data) 안에 들어가는 키 이름
    KEY_ENH: 'fsys_enh',
    KEY_LOCK: 'fsys_lock',
    KEY_SEAL1: 'fsys_seal1',
    KEY_SEAL2: 'fsys_seal2',
    // OP 관리자 무료 강화 모드 (플레이어 persistentData 에 저장)
    KEY_FREE: 'fsys_admin_free',

    // 커스텀 재료
    ITEM_STONE: 'kubejs:enhance_stone',      // 강화석
    ITEM_PROTECT: 'kubejs:protect_stone',    // 파괴 방지석
    ITEM_DOWN: 'kubejs:down_protect',        // 하락 방지권
    ITEM_LUCK: 'kubejs:luck_gem',            // 성공률 보석
    ITEM_CRYSTAL: 'kubejs:magic_crystal',    // 마력 결정 (각인 재료)

    // 대체 재료
    SUB_STONE_ID: 'minecraft:lapis_lazuli',
    SUB_STONE_N: 6,
    SUB_CRYSTAL_ID: 'minecraft:amethyst_shard',
    SUB_CRYSTAL_N: 4,
    SUB_GOLD_ID: 'minecraft:gold_ingot',
    SUB_GOLD_VALUE: 100,

    // 성공률 보석 효과 (+%p)
    LUCK_BONUS: 10
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 강화 확률표 (%)  — +0~+19 (최대 +20)
  //    succ 성공 / stay 유지 / down 하락 / destroy 파괴
  // ══════════════════════════════════════════════════════════════
  var RATE_TABLE = [
    { from: 0, succ: 70, stay: 30, down: 0, destroy: 0 },
    { from: 1, succ: 65, stay: 35, down: 0, destroy: 0 },
    { from: 2, succ: 60, stay: 40, down: 0, destroy: 0 },
    { from: 3, succ: 55, stay: 40, down: 5, destroy: 0 },
    { from: 4, succ: 50, stay: 40, down: 10, destroy: 0 },
    { from: 5, succ: 45, stay: 40, down: 15, destroy: 0 },
    { from: 6, succ: 40, stay: 40, down: 17, destroy: 3 },
    { from: 7, succ: 35, stay: 40, down: 20, destroy: 5 },
    { from: 8, succ: 30, stay: 40, down: 23, destroy: 7 },
    { from: 9, succ: 25, stay: 42, down: 24, destroy: 9 },
    { from: 10, succ: 20, stay: 44, down: 25, destroy: 11 },
    { from: 11, succ: 18, stay: 44, down: 26, destroy: 12 },
    { from: 12, succ: 15, stay: 45, down: 27, destroy: 13 },
    { from: 13, succ: 12, stay: 46, down: 28, destroy: 14 },
    { from: 14, succ: 10, stay: 47, down: 28, destroy: 15 },
    { from: 15, succ: 8, stay: 48, down: 29, destroy: 15 },
    { from: 16, succ: 7, stay: 48, down: 29, destroy: 16 },
    { from: 17, succ: 6, stay: 48, down: 29, destroy: 17 },
    { from: 18, succ: 5, stay: 48, down: 29, destroy: 18 },
    { from: 19, succ: 4, stay: 48, down: 28, destroy: 20 }
  ]

  // ══════════════════════════════════════════════════════════════
  // 2. 강화 비용표 (+N → +N+1 한 번)
  //    gold    : Numismatics 골드 (은행 잔액에서 차감, 없으면 금 주괴 100당 1개로 대체)
  //    stones  : 강화석 (부족하면 청금석 6개로 1개 대체)
  //
  //  v6: 단계마다 약 1.6배씩 커지는 지수 곡선 (사용자 지시: 비용 많이 커지게)
  //    +0~+4   입문        1,000 → 6,500원   · 강화석 1~3개
  //    +5~+9   중반       10,000 → 67,000원  · 강화석 4~10개
  //    +10~+14 고강화     108,000 → 705,000원 · 강화석 13~32개
  //    +15~+19 최상위   1,130,000 → 7,400,000원 · 강화석 40~100개
  //  합계: +0 에서 +20 까지 실패 없이 한 번에 19,716,600원 + 강화석 482개
  //        (실패·하락 반복까지 감안하면 실제 소모는 이보다 훨씬 크다)
  // ══════════════════════════════════════════════════════════════
  var COST_TABLE = [
    { from: 0, stones: 1, gold: 1000 },
    { from: 1, stones: 1, gold: 1600 },
    { from: 2, stones: 2, gold: 2500 },
    { from: 3, stones: 2, gold: 4000 },
    { from: 4, stones: 3, gold: 6500 },
    { from: 5, stones: 4, gold: 10000 },
    { from: 6, stones: 5, gold: 16000 },
    { from: 7, stones: 6, gold: 26000 },
    { from: 8, stones: 8, gold: 42000 },
    { from: 9, stones: 10, gold: 67000 },
    { from: 10, stones: 13, gold: 108000 },
    { from: 11, stones: 16, gold: 172000 },
    { from: 12, stones: 20, gold: 275000 },
    { from: 13, stones: 25, gold: 440000 },
    { from: 14, stones: 32, gold: 705000 },
    { from: 15, stones: 40, gold: 1130000 },
    { from: 16, stones: 50, gold: 1800000 },
    { from: 17, stones: 64, gold: 2890000 },
    { from: 18, stones: 80, gold: 4620000 },
    { from: 19, stones: 100, gold: 7400000 }
  ]

  // ══════════════════════════════════════════════════════════════
  // 3. 마력 각인 12종
  // ══════════════════════════════════════════════════════════════
  var SEALS = [
    { id: 'vein', name: '3×3 광역 채굴', cat: 'tool', crystals: 2, xp: 3, icon: 'minecraft:iron_pickaxe',
      desc: '곡괭이로 블록을 캐면 같은 높이의 3×3을 함께 캡니다.', short: '3×3 채굴' },
    { id: 'smelt', name: '자동 제련', cat: 'tool', crystals: 2, xp: 3, icon: 'minecraft:furnace',
      desc: '원석·모래 같은 블록이 제련된 결과물로 떨어집니다.', short: '자동 제련' },
    { id: 'replant', name: '자동 재파종', cat: 'tool', crystals: 1, xp: 2, icon: 'minecraft:wheat_seeds',
      desc: '다 자란 곡물을 수확하면 그 자리에 다시 심습니다.', short: '자동 재파종' },
    { id: 'magnet', name: '자석 흡입', cat: 'tool', crystals: 1, xp: 2, icon: 'minecraft:lodestone',
      desc: '주변 6칸 안의 떨어진 아이템을 끌어당깁니다.', short: '자석 흡입' },

    { id: 'lifesteal', name: '흡혈', cat: 'weapon', crystals: 2, xp: 3, icon: 'minecraft:ghast_tear',
      desc: '가한 피해의 12%만큼 체력을 회복합니다.', short: '흡혈 12%' },
    { id: 'boss', name: '보스 추가 피해', cat: 'weapon', crystals: 2, xp: 3, icon: 'minecraft:netherite_sword',
      desc: '보스(최대 체력 100 이상)에게 주는 피해가 15% 늘어납니다.', short: '보스 +15%' },
    { id: 'bleed', name: '출혈', cat: 'weapon', crystals: 1, xp: 2, icon: 'minecraft:wither_rose',
      desc: '25% 확률로 상처를 입혀 3초 동안 시들게 합니다.', short: '출혈 25%' },
    { id: 'thunder', name: '번개 일격', cat: 'weapon', crystals: 3, xp: 4, icon: 'minecraft:lightning_rod',
      desc: '12% 확률로 대상 위치에 번개가 내리칩니다.', short: '번개 12%' },

    { id: 'swift', name: '이동 속도 증가', cat: 'armor', crystals: 1, xp: 2, icon: 'minecraft:feather',
      desc: '이동 속도가 8% 빨라집니다.', short: '이동 +8%' },
    { id: 'vital', name: '최대 체력 증가', cat: 'armor', crystals: 2, xp: 3, icon: 'minecraft:golden_apple',
      desc: '최대 체력이 4 늘어납니다.', short: '체력 +4' },
    { id: 'wisdom', name: '경험치 보너스', cat: 'armor', crystals: 1, xp: 2, icon: 'minecraft:experience_bottle',
      desc: '블록·몬스터에게서 얻는 경험치가 15% 늘어납니다.', short: '경험치 +15%' },
    { id: 'fall', name: '낙하 피해 경감', cat: 'armor', crystals: 1, xp: 2, icon: 'minecraft:white_wool',
      desc: '낙하 피해를 35% 덜 받습니다.', short: '낙하 -35%' }
  ]

  // ══════════════════════════════════════════════════════════════
  // 4. 강화 보너스 (장비 1개 기준)
  // ══════════════════════════════════════════════════════════════
  var BONUS = {
    ATK_PER: 0.5,
    ARMOR_PER: 0.5,
    MINE_PER: 0.06,
    SWIFT_PCT: 0.08,
    VITAL_HP: 4.0,
    WISDOM_PCT: 0.15,
    FALL_PCT: 0.35,
    LIFESTEAL_PCT: 0.12,
    BOSS_PCT: 0.15,
    BLEED_CHANCE: 25,
    THUNDER_CHANCE: 12
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 분해 결과
  // ══════════════════════════════════════════════════════════════
  var SALVAGE = {
    netherite: [{ id: 'minecraft:diamond', n: 2 }, { id: 'kubejs:enhance_stone', n: 1 }],
    diamond: [{ id: 'minecraft:diamond', n: 1 }, { id: 'minecraft:lapis_lazuli', n: 4 }],
    gold: [{ id: 'minecraft:gold_ingot', n: 3 }, { id: 'minecraft:lapis_lazuli', n: 2 }],
    iron: [{ id: 'minecraft:iron_ingot', n: 3 }, { id: 'minecraft:lapis_lazuli', n: 2 }],
    stone: [{ id: 'minecraft:iron_ingot', n: 1 }, { id: 'minecraft:lapis_lazuli', n: 3 }],
    wood: [{ id: 'minecraft:lapis_lazuli', n: 2 }],
    leather: [{ id: 'minecraft:lapis_lazuli', n: 2 }],
    other: [{ id: 'minecraft:lapis_lazuli', n: 1 }]
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 순수 함수 — 확률 / 비용
  // ══════════════════════════════════════════════════════════════
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v))
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function rowOf(table, level) {
    var lv = clampInt(level, 0, 99)
    var best = table[0]
    for (var i = 0; i < table.length; i++) {
      if (table[i].from <= lv && table[i].from >= best.from) best = table[i]
    }
    return best
  }

  // 단조 미니게임 보너스는 서버·클라이언트 모두 0~5 정수로 자른다 (패킷 조작 방지)
  function mgClampBonus(v) {
    return clampInt(v, 0, F.MG_MAX_BONUS)
  }

  // 한 타의 점수: 맞히면 +1%p, 식거나 빗나가면 0
  function mgPoints(grade) {
    var g = String(grade === undefined || grade === null ? '' : grade)
    if (g === 'hit' || g === 'perfect' || g === 'good') return F.MG_HIT_PTS
    return 0
  }

  // 판정 목록 → 합계 보너스 (최대 5)
  function mgBonus(grades) {
    var arr = grades || []
    var sum = 0
    for (var i = 0; i < arr.length; i++) sum += mgPoints(arr[i])
    return mgClampBonus(sum)
  }

  // 클릭 지점이 과녁 안인지 (거리/반지름)
  function mgHitTest(dx, dy, radius) {
    var r = Number(radius)
    if (!(r > 0)) return false
    var d = Math.sqrt(Number(dx) * Number(dx) + Number(dy) * Number(dy))
    if (isNaN(d)) return false
    return d <= r
  }

  // 보호/행운/단조 보너스를 반영한 최종 확률 (합 100)
  //  protect   = 파괴 방지석 (파괴 → 유지)
  //  luck      = 성공률 보석 (성공 +10%p)
  //  downGuard = 하락 방지권 (하락 → 유지)
  //  minigameBonus = 단조 미니게임 보너스 (0~5%p, 성공 +, 유지 -)
  function odds(level, protect, luck, downGuard, minigameBonus) {
    var base = rowOf(RATE_TABLE, level)
    var succ = base.succ
    var stay = base.stay
    var down = base.down
    var destroy = base.destroy
    if (luck && succ < 99) {
      var gain = Math.min(F.LUCK_BONUS, 99 - succ, stay)
      succ += gain
      stay -= gain
    }
    var bonus = mgClampBonus(minigameBonus)
    if (bonus > 0 && succ < 99 && stay > 0) {
      var gain2 = Math.min(bonus, 99 - succ, stay)
      succ += gain2
      stay -= gain2
    }
    if (downGuard && down > 0) {
      stay += down
      down = 0
    }
    if (protect && destroy > 0) {
      stay += destroy
      destroy = 0
    }
    return { succ: succ, stay: stay, down: down, destroy: destroy }
  }

  function successRate(level) { return rowOf(RATE_TABLE, level).succ }
  // 하락이 일어날 수 있는 구간인지 (하락 방지권이 실제로 쓰이는지)
  function canDown(level) { return rowOf(RATE_TABLE, level).down > 0 }
  function downRate(level) { return rowOf(RATE_TABLE, level).down }
  function destroyRate(level) { return rowOf(RATE_TABLE, level).destroy }

  function costOf(level) {
    var r = rowOf(COST_TABLE, level)
    return { stones: r.stones, gold: r.gold, crystals: 0 }
  }

  // roll(0~99) 하나로 결과 판정. 파괴/하락은 방지 아이템이 켜져 있으면 유지로 바뀐다.
  //  v4: 확률이 0 인 결과는 그 분기로 절대 빠지지 않는다.
  //      (예전에는 남은 구간을 무조건 '파괴'로 넘겨서, 파괴 0% 구간에서도
  //       합이 100 이 아닌 값이 들어오면 파괴가 나올 수 있었습니다)
  function enhanceRoll(level, roll, protect, luck, downGuard, minigameBonus) {
    var lv = clampInt(level, 0, F.MAX_ENH)
    if (lv >= F.MAX_ENH) return { outcome: 'max', level: lv }
    var o = odds(lv, protect, luck, downGuard, minigameBonus)
    var succ = Math.max(0, o.succ)
    var stay = Math.max(0, o.stay)
    var down = Math.max(0, o.down)
    var destroy = Math.max(0, o.destroy)
    var r = clampInt(roll, 0, 99)
    if (succ > 0 && r < succ) return { outcome: 'success', level: lv + 1 }
    r -= succ
    if (stay > 0 && r < stay) return { outcome: 'stay', level: lv }
    r -= stay
    if (down > 0 && r < down) return { outcome: 'down', level: Math.max(0, lv - 1) }
    r -= down
    if (destroy > 0 && r < destroy) return { outcome: 'destroy', level: lv }
    // 확률표 합이 100 이 아니어도 여기까지 남은 roll 은 '유지'로 처리한다
    return { outcome: 'stay', level: lv }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 장비 분류 · 재질
  // ══════════════════════════════════════════════════════════════
  function itemPath(itemId) {
    var s = String(itemId === undefined || itemId === null ? '' : itemId).toLowerCase()
    var i = s.indexOf(':')
    return i >= 0 ? s.substring(i + 1) : s
  }

  var WEAPON_KEYS = ['sword', 'bow', 'crossbow', 'trident', 'mace']
  var ARMOR_KEYS = ['helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'shield', 'tunic', 'pants', 'cap', 'robe']
  var TOOL_KEYS = ['pickaxe', 'axe', 'shovel', 'hoe', 'shears', 'fishing_rod', 'flint_and_steel', 'brush']

  function hasAny(path, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (path.indexOf(keys[i]) >= 0) return true
    }
    return false
  }

  function categoryOf(itemId) {
    var p = itemPath(itemId)
    if (!p || p.indexOf('_spawn_egg') >= 0) return ''
    if (hasAny(p, WEAPON_KEYS)) return 'weapon'
    if (hasAny(p, ARMOR_KEYS)) return 'armor'
    if (hasAny(p, TOOL_KEYS)) return 'tool'
    return ''
  }

  function canEnhance(itemId) { return categoryOf(itemId) !== '' }

  function tierOf(itemId) {
    var p = itemPath(itemId)
    if (p.indexOf('netherite') >= 0) return 'netherite'
    if (p.indexOf('diamond') >= 0) return 'diamond'
    if (p.indexOf('golden') >= 0 || p.indexOf('gold_') >= 0) return 'gold'
    if (p.indexOf('iron') >= 0) return 'iron'
    if (p.indexOf('stone') >= 0) return 'stone'
    if (p.indexOf('wooden') >= 0 || p.indexOf('_wood') >= 0) return 'wood'
    if (p.indexOf('leather') >= 0 || p.indexOf('chainmail') >= 0) return 'leather'
    return 'other'
  }

  function enhColor(level) {
    var lv = clampInt(level, 0, F.MAX_ENH)
    if (lv >= 20) return (0xFFFFE9A8 | 0)
    if (lv >= 11) return mixRgb((0xFFFF8A3D | 0), (0xFFFFE9A8 | 0), (lv - 11) / 9)
    if (lv >= 10) return (0xFFFFB23E | 0)
    if (lv >= 7) return (0xFFC77DFF | 0)
    if (lv >= 4) return (0xFF6FB6FF | 0)
    if (lv >= 1) return (0xFF63C08A | 0)
    return (0xFF8A93A3 | 0)
  }

  function enhLabel(level) {
    var lv = clampInt(level, -1, F.MAX_ENH)
    return lv > 0 ? ('+' + lv) : ''
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 각인
  // ══════════════════════════════════════════════════════════════
  function sealById(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return null
    for (var i = 0; i < SEALS.length; i++) {
      if (SEALS[i].id === s) return SEALS[i]
    }
    return null
  }

  function sealsFor(cat) {
    var out = []
    for (var i = 0; i < SEALS.length; i++) {
      if (SEALS[i].cat === cat) out.push(SEALS[i])
    }
    return out
  }

  function decodeSeals(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = []
    var parts = s.split(',')
    for (var i = 0; i < parts.length; i++) {
      var id = String(parts[i]).trim()
      if (!id || !sealById(id)) continue
      if (out.indexOf(id) >= 0) continue
      out.push(id)
    }
    return out
  }

  function encodeSeals(slots) {
    var arr = slots || []
    var out = []
    for (var i = 0; i < arr.length && i < F.MAX_SEALS; i++) {
      var id = String(arr[i] || '')
      if (!id || !sealById(id)) continue
      out.push(id)
    }
    return out.join(',')
  }

  function applySeal(slots, seal, slotIndex) {
    var cur = []
    var src = slots || []
    for (var i = 0; i < src.length && i < F.MAX_SEALS; i++) cur.push(String(src[i] || ''))
    while (cur.length < F.MAX_SEALS) cur.push('')
    if (!seal) return { ok: false, code: 'noseal', slots: cur }
    if (!sealById(seal.id)) return { ok: false, code: 'noseal', slots: cur }
    for (var j = 0; j < cur.length; j++) {
      if (cur[j] === seal.id) return { ok: false, code: 'dup', slots: cur }
    }
    var idx = clampInt(slotIndex, 0, F.MAX_SEALS - 1)
    var replaced = cur[idx] || ''
    cur[idx] = seal.id
    return { ok: true, code: replaced ? 'replace' : 'add', slots: cur, replaced: replaced }
  }

  function removeSeal(slots, slotIndex) {
    var cur = []
    var src = slots || []
    for (var i = 0; i < src.length && i < F.MAX_SEALS; i++) cur.push(String(src[i] || ''))
    while (cur.length < F.MAX_SEALS) cur.push('')
    var idx = clampInt(slotIndex, 0, F.MAX_SEALS - 1)
    var had = cur[idx] || ''
    cur[idx] = ''
    return { ok: !!had, code: had ? 'removed' : 'empty', slots: cur, removed: had }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 보너스
  // ══════════════════════════════════════════════════════════════
  function round2(n) { return Math.round(Number(n) * 100) / 100 }

  // 32비트 색 두 개를 섞는다 (알파는 0xFF 고정)
  function mixRgb(a, b, t) {
    var aa = a | 0
    var bb = b | 0
    var k = Number(t)
    if (isNaN(k)) k = 0
    if (k < 0) k = 0
    if (k > 1) k = 1
    var ar = (aa >> 16) & 0xFF
    var ag = (aa >> 8) & 0xFF
    var ab = aa & 0xFF
    var br = (bb >> 16) & 0xFF
    var bg = (bb >> 8) & 0xFF
    var bbl = bb & 0xFF
    var r = Math.round(ar + (br - ar) * k)
    var g = Math.round(ag + (bg - ag) * k)
    var bl = Math.round(ab + (bbl - ab) * k)
    return (0xFF000000 | (r << 16) | (g << 8) | bl) | 0
  }

  function bonusOf(category, enh, sealIds) {
    var lv = clampInt(enh, 0, F.MAX_ENH)
    var seals = sealIds || []
    var out = {
      atk: 0, armor: 0, minePct: 0,
      speedPct: 0, hp: 0, xpPct: 0, fallPct: 0,
      lifesteal: false, boss: false, bleed: false, thunder: false,
      vein: false, smelt: false, replant: false, magnet: false
    }
    if (category === 'weapon') out.atk = round2(lv * BONUS.ATK_PER)
    else if (category === 'armor') out.armor = round2(lv * BONUS.ARMOR_PER)
    else if (category === 'tool') out.minePct = round2(lv * BONUS.MINE_PER * 100)
    for (var i = 0; i < seals.length; i++) {
      var id = String(seals[i] || '')
      if (id === 'swift') out.speedPct += BONUS.SWIFT_PCT * 100
      else if (id === 'vital') out.hp += BONUS.VITAL_HP
      else if (id === 'wisdom') out.xpPct += BONUS.WISDOM_PCT * 100
      else if (id === 'fall') out.fallPct += BONUS.FALL_PCT * 100
      else if (id === 'lifesteal') out.lifesteal = true
      else if (id === 'boss') out.boss = true
      else if (id === 'bleed') out.bleed = true
      else if (id === 'thunder') out.thunder = true
      else if (id === 'vein') out.vein = true
      else if (id === 'smelt') out.smelt = true
      else if (id === 'replant') out.replant = true
      else if (id === 'magnet') out.magnet = true
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 분해
  // ══════════════════════════════════════════════════════════════
  function salvageList(itemId, enh, sealIds) {
    var tier = tierOf(itemId)
    var base = SALVAGE[tier] || SALVAGE.other
    var out = []
    for (var i = 0; i < base.length; i++) out.push({ id: base[i].id, n: base[i].n })
    var lv = clampInt(enh, 0, F.MAX_ENH)
    var refundStone = Math.floor(lv * 0.5)
    if (refundStone > 0) out.push({ id: F.ITEM_STONE, n: refundStone })
    var seals = sealIds || []
    var refundCrystal = Math.floor(seals.length * 0.5)
    if (refundCrystal > 0) out.push({ id: F.ITEM_CRYSTAL, n: refundCrystal })
    var merged = []
    for (var j = 0; j < out.length; j++) {
      var found = null
      for (var k = 0; k < merged.length; k++) {
        if (merged[k].id === out[j].id) { found = merged[k]; break }
      }
      if (found) found.n += out[j].n
      else merged.push({ id: out[j].id, n: out[j].n })
    }
    return { tier: tier, items: merged, xp: lv * 3 }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 장비 목록 직렬화
  // ══════════════════════════════════════════════════════════════
  function encodeItems(list) {
    var out = []
    var arr = list || []
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i]
      if (!it || !it.itemId) continue
      var seals = it.seals || []
      out.push([
        String(it.key || ''),
        String(it.itemId || ''),
        String(clampInt(it.enh, 0, F.MAX_ENH)),
        it.lock ? '1' : '0',
        String(seals[0] || ''),
        String(seals[1] || ''),
        String(it.cat || '')
      ].join('|'))
    }
    return out.join('\n')
  }

  function decodeItems(text) {
    var out = []
    var lines = String(text === undefined || text === null ? '' : text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i])
      if (!line) continue
      var p = line.split('|')
      if (p.length < 7) continue
      if (!p[0] || !p[1]) continue
      out.push({
        key: p[0],
        itemId: p[1],
        enh: clampInt(p[2], 0, F.MAX_ENH),
        lock: p[3] === '1',
        seals: decodeSeals(String(p[4] || '') + ',' + String(p[5] || '')),
        cat: p[6]
      })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 문구
  // ══════════════════════════════════════════════════════════════
  function goldText(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(Math.abs(v))
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (v < 0 ? '-' : '') + out
  }

  // /강화 관리 지급 에서 쓰는 재료 종류 (이름 → 아이템 id)
  var ADMIN_KINDS = [
    { key: 'enhance', id: F.ITEM_STONE, label: '강화석' },
    { key: 'protect', id: F.ITEM_PROTECT, label: '파괴 방지석' },
    { key: 'down', id: F.ITEM_DOWN, label: '하락 방지권' },
    { key: 'luck', id: F.ITEM_LUCK, label: '성공률 보석' },
    { key: 'crystal', id: F.ITEM_CRYSTAL, label: '마력 결정' }
  ]

  // '강화석' / '보석' / 'stone' / 'all' 같은 입력을 종류표로 바꾼다
  function adminKindOf(name) {
    var s = String(name === undefined || name === null ? '' : name).toLowerCase()
    if (!s) return null
    if (s === 'all' || s === '전체' || s === '전부') return { all: true }
    for (var i = 0; i < ADMIN_KINDS.length; i++) {
      var k = ADMIN_KINDS[i]
      if (s === k.key || s === String(k.label).toLowerCase()) return k
    }
    if (s === '강화석' || s === 'stone' || s === '강화') return ADMIN_KINDS[0]
    if (s === '방지석' || s === '보호석') return ADMIN_KINDS[1]
    if (s === '하락권' || s === '하락방지권') return ADMIN_KINDS[2]
    if (s === '보석' || s === '성공보석') return ADMIN_KINDS[3]
    if (s === '결정' || s === '마력결정') return ADMIN_KINDS[4]
    return null
  }

  function costText(cost) {
    var parts = []
    if (cost.gold > 0) parts.push(goldText(cost.gold) + '원')
    if (cost.stones > 0) parts.push('강화석 ' + cost.stones)
    if (cost.crystals > 0) parts.push('마력 결정 ' + cost.crystals)
    if (cost.xp > 0) parts.push('경험치 ' + cost.xp)
    return parts.join(' · ')
  }

  function oddsText(o) {
    return '성공 ' + o.succ + '% · 유지 ' + o.stay + '%' +
      (o.down > 0 ? (' · 하락 ' + o.down + '%') : '') +
      (o.destroy > 0 ? (' · 파괴 ' + o.destroy + '%') : '')
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 내보내기
  // ══════════════════════════════════════════════════════════════
  global.ForgeShared = {
    F: F,
    RATE_TABLE: RATE_TABLE,
    COST_TABLE: COST_TABLE,
    SEALS: SEALS,
    BONUS: BONUS,
    clampInt: clampInt,
    odds: odds,
    mgClampBonus: mgClampBonus,
    mgPoints: mgPoints,
    mgBonus: mgBonus,
    mgHitTest: mgHitTest,
    successRate: successRate,
    canDown: canDown,
    downRate: downRate,
    destroyRate: destroyRate,
    costOf: costOf,
    enhanceRoll: enhanceRoll,
    itemPath: itemPath,
    categoryOf: categoryOf,
    canEnhance: canEnhance,
    tierOf: tierOf,
    enhColor: enhColor,
    enhLabel: enhLabel,
    sealById: sealById,
    sealsFor: sealsFor,
    decodeSeals: decodeSeals,
    encodeSeals: encodeSeals,
    applySeal: applySeal,
    removeSeal: removeSeal,
    bonusOf: bonusOf,
    round2: round2,
    salvageList: salvageList,
    encodeItems: encodeItems,
    decodeItems: decodeItems,
    goldText: goldText,
    costText: costText,
    oddsText: oddsText,
    ADMIN_KINDS: ADMIN_KINDS,
    adminKindOf: adminKindOf
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 커스텀 재료 아이템 등록 (진짜 마인크래프트 아이템)
  //     kubejs:enhance_stone · protect_stone · down_protect · luck_gem · magic_crystal
  //     텍스처 : kubejs/assets/kubejs/textures/item/…png
  //     모델   : kubejs/assets/kubejs/models/item/…json
  //     한글이름: 이 파일의 displayName + kubejs/assets/kubejs/lang/ko_kr.json
  // ══════════════════════════════════════════════════════════════
  var McRarity = null
  try { McRarity = Java.loadClass('net.minecraft.world.item.Rarity') } catch (eRar) { McRarity = null }

  function rarityOf(name) {
    if (!McRarity) return null
    try { return McRarity[name] } catch (e) { return null }
  }

  function registerItem(event, id, name, rarityName, lore) {
    var b = null
    try { b = event.create(id) } catch (e) { b = null }
    if (!b) {
      console.error('[Forge] 아이템 등록 실패: kubejs:' + id + ' — ' + e)
      return
    }
    try { b.displayName(name) } catch (e1) {
      try { b.displayName(Text.of(name)) } catch (e2) {}
    }
    var rar = rarityOf(rarityName)
    if (rar) { try { b.rarity(rar) } catch (e3) {} }
    if (lore) {
      try { b.tooltip(Text.of(lore)) } catch (e4) {
        try { b.tooltip([Text.of(lore)]) } catch (e5) {}
      }
    }
  }

  try {
    StartupEvents.registry('item', event => {
      registerItem(event, 'enhance_stone', '강화석', 'UNCOMMON', '모루에서 장비를 강화할 때 쓰는 돌. +0~+20강까지 단계마다 소모됩니다.')
      registerItem(event, 'protect_stone', '파괴 방지석', 'RARE', '강화 한 번 동안 파괴 확률을 0%로 만듭니다.')
      registerItem(event, 'down_protect', '하락 방지권', 'RARE', '강화 한 번 동안 하락 확률을 0%로 만듭니다. +5강부터 사용됩니다.')
      registerItem(event, 'luck_gem', '성공률 보석', 'RARE', '강화 한 번 동안 성공 확률을 +10%p 올립니다.')
      registerItem(event, 'magic_crystal', '마력 결정', 'RARE', '마법부여대 마력 각인에 쓰는 결정.')
    })
  } catch (eReg) {
    console.error('[Forge] 커스텀 재료 아이템 등록 실패: ' + eReg)
  }
})()
