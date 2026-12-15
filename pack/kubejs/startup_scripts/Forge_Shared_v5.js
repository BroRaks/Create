// kubejs/startup_scripts/Forge_Shared_v5.js
// ⚒ 모루 강화 · 숫돌 감정(Appraise) · 마법부여대 각인(Engrave) — 공통 정의 (서버·클라이언트가 같이 씀)
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   kubejs/startup_scripts/Forge_Shared_v5.js     ← 이 파일
//   kubejs/server_scripts/Forge_Server_v8.js       (강화 · 인첸트 반영 · ForgeCore)
//   kubejs/server_scripts/Appraise_Server_v1.js    (숫돌 감정)
//   kubejs/server_scripts/Engrave_Server_v1.js     (마법부여대 랜덤 각인)
//   kubejs/client_scripts/Forge_Client_v14.js      (강화 · 수리 · 분해 · 잠금 창 + 툴팁)
//   kubejs/client_scripts/Appraise_Client_v1.js    (장비 감정 창)
//   kubejs/client_scripts/Engrave_Client_v1.js     (마력 각인 창)
//   kubejs/server_scripts/NoMending_v1.js          (수선 차단 — 이미 붙은 수선 정리)
//   kubejs/assets/kubejs/...                      ← 재료 아이템 · GUI(forge_v15/engrave_v1/appraise_v1)
//
// ── v12 (2026-12-15) — 수리비 대폭 상향 ──────────────────────────
//   형락님: "수리비 너무 싸다 좀더 올려줘"
//  1) 기본가(REPAIR.FULL)를 5~10배 올렸습니다 — 다이아 검 5,000원, 다이아 갑옷 18,000원,
//     네더라이트 검 15,000원, 네더라이트 갑옷 100,000원, 겉날개 180,000원.
//  2) 등급 배수를 등급마다 뚜렷하게: 노말 1.0 · 고급 1.3 · 레어 1.7 · 에픽 2.2 ·
//     유니크 3.0 · 레전드리 4.0 · 신화 5.5 (기존 최대 2.2).
//  3) 강화 보정을 단계당 +6% 로 ( +20 = 2.2배, 기존 +80% ), 최소 수리비 100원 → 1,000원.
//
// ── v10 (2026-12-15) — 모루에 「수리」 탭 ─────────────────────────
//  1) 모루 창이 4탭(강화 · 수리 · 분해 · 잠금, 숫자키 1·2·3·4)이 됩니다.
//  2) 수리비는 손상 비율 × 재질·종류 기본가 × 등급 배수 × (1 + 강화 보정), 최소 1,000원.
//     표는 아래 REPAIR — 완전 손상(내구도 0) 기준 값이고, 손상 50% 면 절반입니다.
//  3) 장비 목록 패킷에 내구도(damage / maxDamage)가 두 칸 늘어납니다
//     (encodeItems 끝에 dmg|maxDmg — 옛 12칸 문자열도 그대로 읽힙니다).
// ── v11 (2026-12-15) — 각인·서버에서 '수선(minecraft:mending)' 제거 ──
//   형락님: "각인에 수선은 빼버려 서버에 수선은 존재안하게해야해"
//   1) ENCH 표와 KIND_ENCHANTS 모든 목록에서 minecraft:mending 을 뺐습니다 (각인 후보에 없음).
//   2) BLOCKED_ENCHANTS 목록을 두고, 칸을 읽을 때(parseSlotText 신뢰 안 함)·후보를 뽑을 때
//      (enchantCandidates) · 칸 수를 자를 때(clampSlots) 모두 이 목록을 걸러 냅니다.
//      → 예전에 새겨진 fsys_seal 의 minecraft:mending@N 은 빈 칸으로 읽힙니다.
//   3) 실제 인첸트 컴포넌트에서도 지웁니다 — Forge_Server(applyEnchantComponent) ·
//      NoMending_v1(인벤토리 정리) · NoLootEnchant_v2(루트·몹·드롭).
//
// ── v9 (2026-12-15) — 감정 등급 + 진짜 마법부여 각인 ────────────────
//  1) 장비 등급(fsys_grade) 7단계를 추가했습니다. 감정 전에는 unidentified(미확인).
//       노말 44.4% 0칸 · 고급 30% 1칸(Lv.2) · 레어 15% 2칸(Lv.3) · 에픽 7% 3칸(Lv.4)
//       유니크 2.3% 4칸(Lv.5) · 레전드리 1% 5칸(Lv.6) · 신화 0.3% 6칸(Lv.7)
//     확률은 0.01% 단위 정수 가중치(WEIGHT) 표 하나로만 계산합니다 (합 10000).
//  2) 커스텀 각인 12종을 없애고, 실제 마인크래프트 마법부여(인첸트)를 씁니다.
//     아이템 종류(검·도끼·곡괭이·삽·괭이·투구·흉갑·각반·부츠·활·석궁·삼지창·철퇴·방패·겉날개·낚싯대·가위)별
//     후보 표(KIND_ENCHANTS)에서 랜덤으로 하나를 골라 1~min(등급 최대, 그 인첸트 최대) 레벨로 붙입니다.
//     같은 장비의 다른 칸과 중복은 제외합니다.
//  3) 각인 칸 저장: custom_data 의 fsys_seal1~6 각각에 "id@레벨" (빈 칸은 빈 문자열).
//     실제 효과는 바닐라 minecraft:enchantments 컴포넌트가 담당합니다 (Forge_Server 가 기록).
//
// ── v6 (2026-12-15) — 강화 비용 대폭 증가 ────────────────────────
//  COST_TABLE 골드를 단계마다 약 1.6배씩 커지는 지수 곡선으로 교체
//    +0 1,000원 → +9 67,000원 → +14 705,000원 → +19 7,400,000원
//  강화석도 구간마다 증가: +0 1개 → +9 10개 → +14 32개 → +19 100개
//
// ── 강화 구조 (메이플 스타포스식) ────────────────────────────────
//   비용      : 골드(Numismatics 은행) + 강화석
//   +0~+4     : 실패해도 단계 유지 (파괴 없음)
//   +5~+7     : 실패 시 일정 확률로 -1 (하락)
//   +8~+14    : 하락 + 파괴 확률이 단계마다 커짐
//   +15~+19   : 고강화 구간
//   최대 +20  : MAX_ENH = 20
//   파괴 방지석 / 하락 방지권 / 성공률 보석 / 5타 단조 미니게임은 그대로입니다.
(() => {
  // ══════════════════════════════════════════════════════════════
  // 0. 기본 상수
  // ══════════════════════════════════════════════════════════════
  var F = {
    VERSION: 10,         // 표 내부 버전 (파일 이름 v5 와 별개로 계속 올려 온 번호)
    MAX_ENH: 20,
    MAX_SLOTS: 6,        // 각인 칸 최대 (신화 6칸)

    // 단조 미니게임 (모루 스테이지에서 달궈진 지점 5군데 두드리기)
    MG_ROUNDS: 5,
    MG_HIT_PTS: 1,
    MG_MAX_BONUS: 5,
    MG_WINDOW_MIN: 1150,
    MG_WINDOW_MAX: 1250,

    // 아이템 custom_data(minecraft:custom_data) 안에 들어가는 키 이름
    KEY_ENH: 'fsys_enh',
    KEY_LOCK: 'fsys_lock',
    KEY_GRADE: 'fsys_grade',
    KEY_SEAL1: 'fsys_seal1',
    KEY_SEAL2: 'fsys_seal2',
    KEY_SEAL3: 'fsys_seal3',
    KEY_SEAL4: 'fsys_seal4',
    KEY_SEAL5: 'fsys_seal5',
    KEY_SEAL6: 'fsys_seal6',
    // OP 관리자 무료 모드 (플레이어 persistentData 에 저장)
    KEY_FREE: 'fsys_admin_free',

    // 커스텀 재료
    ITEM_STONE: 'kubejs:enhance_stone',
    ITEM_PROTECT: 'kubejs:protect_stone',
    ITEM_DOWN: 'kubejs:down_protect',
    ITEM_LUCK: 'kubejs:luck_gem',
    ITEM_CRYSTAL: 'kubejs:magic_crystal',

    // 대체 재료
    SUB_STONE_ID: 'minecraft:lapis_lazuli',
    SUB_STONE_N: 6,
    SUB_CRYSTAL_ID: 'minecraft:amethyst_shard',
    SUB_CRYSTAL_N: 4,
    SUB_GOLD_ID: 'minecraft:gold_ingot',
    SUB_GOLD_VALUE: 100,

    LUCK_BONUS: 10,

    // ── 감정(Appraise) ──
    APPRAISE_GOLD: 10000,    // 감정 1회 10,000원 (재감정 포함 · Numismatics 은행 우선, 없으면 금 주괴)
    // ── 각인(Engrave) ──
    ENGRAVE_CRYSTAL: 1,      // 랜덤 각인 1회 — 마력 결정 1개
    ENGRAVE_XP: 3            //             + 경험치 3레벨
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
  // 3. 감정 등급 7단계 — 형락님 확정 확률 (합 10,000 = 100.00%)
  //    노말 44.4% · 고급 30% · 레어 15% · 에픽 7% · 유니크 2.3% · 레전드리 1% · 신화 0.3%
  //    weight 는 0.01% 단위 정수. slots = 각인 칸, maxLv = 각인 최대 인첸트 레벨.
  //    확률을 바꿀 때는 이 표의 weight 만 고치면 서버·클라·미리보기가 모두 따라옵니다.
  // ══════════════════════════════════════════════════════════════
  var GRADES = [
    { id: 'normal', name: '노말', weight: 4440, slots: 0, maxLv: 0,
      color: (0xFFA8B0BE | 0), colorHi: (0xFFD8DEE9 | 0), glow: (0xFF7E8797 | 0) },
    { id: 'uncommon', name: '고급', weight: 3000, slots: 1, maxLv: 2,
      color: (0xFF63C08A | 0), colorHi: (0xFFB6F0CE | 0), glow: (0xFF49A874 | 0) },
    { id: 'rare', name: '레어', weight: 1500, slots: 2, maxLv: 3,
      color: (0xFF6FB6FF | 0), colorHi: (0xFFC3E2FF | 0), glow: (0xFF4A8FDB | 0) },
    { id: 'epic', name: '에픽', weight: 700, slots: 3, maxLv: 4,
      color: (0xFFC77DFF | 0), colorHi: (0xFFEBD2FF | 0), glow: (0xFF9A54D6 | 0) },
    { id: 'unique', name: '유니크', weight: 230, slots: 4, maxLv: 5,
      color: (0xFFFFB23E | 0), colorHi: (0xFFFFE2A8 | 0), glow: (0xFFD98A1E | 0) },
    { id: 'legendary', name: '레전드리', weight: 100, slots: 5, maxLv: 6,
      color: (0xFFFF8A3D | 0), colorHi: (0xFFFFD3AE | 0), glow: (0xFFE0601C | 0) },
    { id: 'mythic', name: '신화', weight: 30, slots: 6, maxLv: 7,
      color: (0xFFFF5470 | 0), colorHi: (0xFFFFC2CC | 0), glow: (0xFFE02A4C | 0) }
  ]
  var GRADE_UNID = 'unidentified'
  var GRADE_WEIGHT_SUM = 10000

  // ══════════════════════════════════════════════════════════════
  // 4. 마법부여(인첸트) 표 — 진짜 마인크래프트 인첸트만 씁니다
  //    id  : 인첸트 등록 id (1.21.1)
  //    max : 바닐라 최대 레벨 (서버는 레지스트리의 실제 값과 min 으로 다시 자름)
  //    name: 한국어 이름 (툴팁·결과 표시용)
  // ══════════════════════════════════════════════════════════════
  var ENCH = {
    'minecraft:sharpness': { name: '날카로움', max: 5 },
    'minecraft:smite': { name: '강타', max: 5 },
    'minecraft:bane_of_arthropods': { name: '살충', max: 5 },
    'minecraft:knockback': { name: '밀치기', max: 2 },
    'minecraft:fire_aspect': { name: '발화', max: 2 },
    'minecraft:looting': { name: '약탈', max: 3 },
    'minecraft:sweeping_edge': { name: '휩쓸기', max: 3 },
    'minecraft:unbreaking': { name: '내구성', max: 3 },
    'minecraft:efficiency': { name: '효율', max: 5 },
    'minecraft:silk_touch': { name: '섬세한 손길', max: 1 },
    'minecraft:fortune': { name: '행운', max: 3 },
    'minecraft:power': { name: '힘', max: 5 },
    'minecraft:punch': { name: '밀어내기', max: 2 },
    'minecraft:flame': { name: '화염', max: 1 },
    'minecraft:infinity': { name: '무한', max: 1 },
    'minecraft:multishot': { name: '다중 발사', max: 1 },
    'minecraft:quick_charge': { name: '빠른 장전', max: 3 },
    'minecraft:piercing': { name: '관통', max: 4 },
    'minecraft:loyalty': { name: '충성', max: 3 },
    'minecraft:impaling': { name: '찌르기', max: 5 },
    'minecraft:riptide': { name: '급류', max: 3 },
    'minecraft:channeling': { name: '집전', max: 1 },
    'minecraft:density': { name: '밀도', max: 5 },
    'minecraft:breach': { name: '파쇄', max: 4 },
    'minecraft:wind_burst': { name: '돌풍', max: 3 },
    'minecraft:protection': { name: '보호', max: 4 },
    'minecraft:fire_protection': { name: '화염 보호', max: 4 },
    'minecraft:blast_protection': { name: '폭발 보호', max: 4 },
    'minecraft:projectile_protection': { name: '발사체 보호', max: 4 },
    'minecraft:respiration': { name: '호흡', max: 3 },
    'minecraft:aqua_affinity': { name: '친수성', max: 1 },
    'minecraft:thorns': { name: '가시', max: 3 },
    'minecraft:feather_falling': { name: '가벼운 착지', max: 4 },
    'minecraft:depth_strider': { name: '물갈퀴', max: 3 },
    'minecraft:frost_walker': { name: '서리 걷기', max: 2 },
    'minecraft:soul_speed': { name: '영혼 속도', max: 3 },
    'minecraft:swift_sneak': { name: '신속한 잠행', max: 3 },
    'minecraft:luck_of_the_sea': { name: '바다의 행운', max: 3 },
    'minecraft:lure': { name: '미끼', max: 3 }
  }

  // 아이템 종류별 후보 — 바닐라에서 실제로 그 장비에 붙는 인첸트만 넣습니다.
  var KIND_ENCHANTS = {
    sword: ['sharpness', 'smite', 'bane_of_arthropods', 'knockback', 'fire_aspect', 'looting', 'sweeping_edge', 'unbreaking'],
    axe: ['sharpness', 'smite', 'bane_of_arthropods', 'efficiency', 'silk_touch', 'fortune', 'unbreaking'],
    pickaxe: ['efficiency', 'silk_touch', 'fortune', 'unbreaking'],
    shovel: ['efficiency', 'silk_touch', 'fortune', 'unbreaking'],
    hoe: ['efficiency', 'silk_touch', 'fortune', 'unbreaking'],
    shears: ['efficiency', 'unbreaking'],
    fishing_rod: ['luck_of_the_sea', 'lure', 'unbreaking'],
    bow: ['power', 'punch', 'flame', 'infinity', 'unbreaking'],
    crossbow: ['multishot', 'quick_charge', 'piercing', 'unbreaking'],
    trident: ['loyalty', 'impaling', 'riptide', 'channeling', 'unbreaking'],
    mace: ['density', 'breach', 'wind_burst', 'smite', 'bane_of_arthropods', 'fire_aspect', 'unbreaking'],
    helmet: ['protection', 'fire_protection', 'blast_protection', 'projectile_protection', 'respiration', 'aqua_affinity', 'unbreaking', 'thorns'],
    chestplate: ['protection', 'fire_protection', 'blast_protection', 'projectile_protection', 'unbreaking', 'thorns'],
    leggings: ['protection', 'fire_protection', 'blast_protection', 'projectile_protection', 'swift_sneak', 'unbreaking', 'thorns'],
    boots: ['protection', 'fire_protection', 'blast_protection', 'projectile_protection', 'feather_falling', 'depth_strider', 'frost_walker', 'soul_speed', 'unbreaking', 'thorns'],
    shield: ['unbreaking'],
    elytra: ['unbreaking'],
    other: ['unbreaking']
  }

  // ══════════════════════════════════════════════════════════════
  // 4-1. 서버에서 쓰지 않는 마법부여
  //   2026-12-15 형락님 — "각인에 수선은 빼버려 서버에 수선은 존재안하게"
  //   · ENCH · KIND_ENCHANTS 에서 빼는 것만으로는 예전에 새겨진 장비나
  //     다른 모드·루트·명령어로 들어온 아이템에 붙은 것이 남습니다.
  //   · 그래서 읽기(parseSlotText · clampSlots) · 후보 뽑기(enchantCandidates) ·
  //     정리(Forge_Server · NoMending_v1 · NoLootEnchant)가 모두 이 목록을 확인합니다.
  //   · 여기에 id 를 더하면 그 마법부여는 각인 후보에서 빠지고, 이미 붙어 있던 것도 정리됩니다.
  // ══════════════════════════════════════════════════════════════
  var BLOCKED_ENCHANTS = {
    'minecraft:mending': 1
  }

  function isBlockedEnchant(id) {
    var key = normEnchId(id)
    if (!key) return false
    return BLOCKED_ENCHANTS[key] === 1
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 강화 보너스 (장비 1개 기준) — 강화 단계에서만 나옵니다.
  //    (각인 효과는 이제 진짜 인첸트라서 바닐라가 계산합니다)
  // ══════════════════════════════════════════════════════════════
  var BONUS = {
    ATK_PER: 0.5,
    ARMOR_PER: 0.5,
    MINE_PER: 0.06
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 분해 결과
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
  // 6-b. 수리(Repair) 비용 — 모루 「수리」 탭
  //    수리비 = 손상 비율 × 기본가(재질·종류) × 등급 배수 × (1 + 강화 보정)
  //      · FULL[재질][종류] = 내구도가 완전히 0 이 됐을 때의 수리비(원).
  //        (2026-12-15 상향) 다이아몬드 검 5,000 · 다이아몬드 흉갑 18,000 ·
  //          네더라이트 흉갑 100,000 · 겉날개 180,000 — 상점가의 22~28% 수준.
  //        값싼 장비(철·가죽 등)는 상점가보다 비싸집니다 — 수리 대신 새로 사는 쪽이 싸므로,
  //          수리는 강화·감정한 좋은 장비를 살리는 용도입니다.
  //      · 손상 50% 면 절반, 최소 1,000원, 10원 단위 반올림.
  //      · 등급 배수: 미확인·노말 1.0 → 신화 5.5 (좋은 장비일수록 손이 더 간다)
  //      · 강화 보정: +1마다 +6% ( +20 = 2.2배 ) — 강화된 장비일수록 복구가 어렵다
  //    표를 바꾸면 서버·클라이언트·미리보기가 모두 이 함수를 쓰므로 같이 따라옵니다.
  // ══════════════════════════════════════════════════════════════
  var REPAIR = {
    MIN: 1000,
    STEP: 10,
    ENH_PER: 0.06,
    FULL: {
      wood: { weapon: 800, tool: 700, armor: 1000 },
      stone: { weapon: 1200, tool: 1100, armor: 1500 },
      leather: { weapon: 2500, tool: 2400, armor: 3000 },
      gold: { weapon: 3600, tool: 3400, armor: 5000 },
      iron: { weapon: 3200, tool: 3000, armor: 4500 },
      diamond: { weapon: 5000, tool: 5000, armor: 18000 },
      netherite: { weapon: 15000, tool: 15000, armor: 100000 },
      other: { weapon: 2500, tool: 2400, armor: 4000 }
    },
    // 재질 표로 잡히지 않는 특수 장비 (상점 값에 맞춰 따로)
    SPECIAL: {
      'minecraft:elytra': 180000,
      'minecraft:shield': 1500,
      'minecraft:turtle_helmet': 5000,
      'minecraft:trident': 15000,
      'minecraft:mace': 25000,
      'minecraft:bow': 3000,
      'minecraft:crossbow': 4000,
      'minecraft:fishing_rod': 1200,
      'minecraft:shears': 1000
    },
    GRADE_MULT: {
      unidentified: 1, normal: 1, uncommon: 1.3, rare: 1.7, epic: 2.2,
      unique: 3.0, legendary: 4.0, mythic: 5.5
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 순수 함수 — 확률 / 비용 / 강화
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

  function mgClampBonus(v) {
    return clampInt(v, 0, F.MG_MAX_BONUS)
  }

  function mgPoints(grade) {
    var g = String(grade === undefined || grade === null ? '' : grade)
    if (g === 'hit' || g === 'perfect' || g === 'good') return F.MG_HIT_PTS
    return 0
  }

  function mgBonus(grades) {
    var arr = grades || []
    var sum = 0
    for (var i = 0; i < arr.length; i++) sum += mgPoints(arr[i])
    return mgClampBonus(sum)
  }

  function mgHitTest(dx, dy, radius) {
    var r = Number(radius)
    if (!(r > 0)) return false
    var d = Math.sqrt(Number(dx) * Number(dx) + Number(dy) * Number(dy))
    if (isNaN(d)) return false
    return d <= r
  }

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
  function canDown(level) { return rowOf(RATE_TABLE, level).down > 0 }
  function downRate(level) { return rowOf(RATE_TABLE, level).down }
  function destroyRate(level) { return rowOf(RATE_TABLE, level).destroy }

  function costOf(level) {
    var r = rowOf(COST_TABLE, level)
    return { stones: r.stones, gold: r.gold, crystals: 0 }
  }

  // 내구도가 완전히 0 인 장비의 수리비 (재질 · 종류)
  function repairFullOf(itemId) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId).toLowerCase()
    if (REPAIR.SPECIAL[id] !== undefined) return REPAIR.SPECIAL[id]
    var row = REPAIR.FULL[tierOf(id)]
    if (!row) row = REPAIR.FULL.other
    var cat = categoryOf(id)
    var v = cat ? row[cat] : null
    if (v === undefined || v === null) v = REPAIR.FULL.other.other
    return v
  }

  // 수리 한 번 견적
  //   damage / maxDamage : 지금 손상도와 최대 내구도 (0 이면 수리 불필요)
  //   반환 { ok, gold, ratio, pct, max, damage, cur, full, gradeMult, enhMult }
  function repairQuote(itemId, damage, maxDamage, enh, grade) {
    var m = Math.floor(Number(maxDamage) || 0)
    var d = Math.floor(Number(damage) || 0)
    if (m < 0) m = 0
    if (d < 0) d = 0
    if (m > 0 && d > m) d = m
    var out = {
      ok: false, gold: 0, ratio: 0, pct: 0,
      max: m, damage: m > 0 ? d : 0, cur: m > 0 ? (m - d) : 0,
      full: 0, gradeMult: 1, enhMult: 1
    }
    if (m <= 0) return out
    out.ratio = d / m
    out.pct = Math.round(out.ratio * 100)
    var full = repairFullOf(itemId)
    out.full = full
    out.gradeMult = REPAIR.GRADE_MULT[gradeIdOf(grade)] || 1
    out.enhMult = 1 + clampInt(enh, 0, F.MAX_ENH) * REPAIR.ENH_PER
    if (d <= 0) return out
    var raw = full * out.ratio * out.gradeMult * out.enhMult
    var gold = Math.round(raw / REPAIR.STEP) * REPAIR.STEP
    if (gold < REPAIR.MIN) gold = REPAIR.MIN
    out.gold = gold
    out.ok = true
    return out
  }

  function repairCostText(q) {
    if (!q || !q.ok) return '0원'
    return goldText(q.gold) + '원'
  }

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
    return { outcome: 'stay', level: lv }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 장비 분류 · 종류 · 재질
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

  // 인첸트 후보를 고르는 단위 — 곡괭이/도끼처럼 'axe' 가 겹치는 이름을 먼저 걸러냅니다.
  function itemKindOf(itemId) {
    var p = itemPath(itemId)
    if (!p) return ''
    if (p.indexOf('crossbow') >= 0) return 'crossbow'
    if (p.indexOf('bow') >= 0) return 'bow'
    if (p.indexOf('pickaxe') >= 0) return 'pickaxe'
    if (p.indexOf('axe') >= 0) return 'axe'
    if (p.indexOf('shovel') >= 0) return 'shovel'
    if (p.indexOf('hoe') >= 0) return 'hoe'
    if (p.indexOf('sword') >= 0) return 'sword'
    if (p.indexOf('trident') >= 0) return 'trident'
    if (p.indexOf('mace') >= 0) return 'mace'
    if (p.indexOf('elytra') >= 0) return 'elytra'
    if (p.indexOf('shield') >= 0) return 'shield'
    if (p.indexOf('helmet') >= 0 || p.indexOf('_cap') >= 0) return 'helmet'
    if (p.indexOf('chestplate') >= 0 || p.indexOf('tunic') >= 0 || p.indexOf('robe') >= 0) return 'chestplate'
    if (p.indexOf('leggings') >= 0 || p.indexOf('pants') >= 0) return 'leggings'
    if (p.indexOf('boots') >= 0) return 'boots'
    if (p.indexOf('shears') >= 0) return 'shears'
    if (p.indexOf('fishing_rod') >= 0) return 'fishing_rod'
    return categoryOf(itemId) ? 'other' : ''
  }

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
  // 9. 감정 등급
  // ══════════════════════════════════════════════════════════════
  function gradeById(id) {
    var s = String(id === undefined || id === null ? '' : id).toLowerCase()
    for (var i = 0; i < GRADES.length; i++) {
      if (GRADES[i].id === s) return GRADES[i]
    }
    return null
  }

  // 저장값 → 등급 id (모르는 값·빈 값은 unidentified)
  function gradeIdOf(raw) {
    var g = gradeById(raw)
    return g ? g.id : GRADE_UNID
  }

  function gradeIndex(id) {
    var g = gradeById(id)
    return g ? (GRADES.indexOf(g) + 1) : 0
  }

  function gradeName(id) {
    var g = gradeById(id)
    return g ? g.name : '미확인'
  }

  function gradeSlots(id) {
    var g = gradeById(id)
    return g ? g.slots : 0
  }

  function gradeMaxLv(id) {
    var g = gradeById(id)
    return g ? g.maxLv : 0
  }

  function gradeColor(id) {
    var g = gradeById(id)
    return g ? g.color : (0xFF9AA3B2 | 0)
  }

  function gradeColorHi(id) {
    var g = gradeById(id)
    return g ? g.colorHi : (0xFFC8D0DC | 0)
  }

  function gradeGlow(id) {
    var g = gradeById(id)
    return g ? g.glow : (0xFF6E7788 | 0)
  }

  // 툴팁·채팅에 쓰는 짧은 꼬리표 — 미확인은 미확인
  function gradeTag(id) {
    var g = gradeById(id)
    return '[' + (g ? g.name : '미확인') + ']'
  }

  // 0.01% 단위 확률 (예: 50 → 0.50%)
  function gradeBp(id) {
    var g = gradeById(id)
    return g ? g.weight : 0
  }

  function gradePctText(id) {
    var bp = gradeBp(id)
    var s = (bp / 100).toFixed(2)
    return s + '%'
  }

  // 감정 한 번 — r 은 0~9999 (0.01% 단위). 가중치 누적합으로 뽑는다.
  function rollGrade(r) {
    var roll = clampInt(r, 0, GRADE_WEIGHT_SUM - 1)
    var acc = 0
    for (var i = 0; i < GRADES.length; i++) {
      acc += GRADES[i].weight
      if (roll < acc) return GRADES[i].id
    }
    return GRADES[GRADES.length - 1].id
  }

  // 등급별 기대값 확인용 (QA·미리보기)
  function gradeOdds() {
    var out = []
    for (var i = 0; i < GRADES.length; i++) {
      out.push({ id: GRADES[i].id, name: GRADES[i].name, weight: GRADES[i].weight,
        pct: GRADES[i].weight / 100, slots: GRADES[i].slots, maxLv: GRADES[i].maxLv })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 각인 칸 (진짜 인첸트)
  //   칸 하나 = { id: 'minecraft:sharpness', lv: 3 } 또는 null
  //   저장 문자열 = 'minecraft:sharpness@3'  (빈 칸 = '')
  // ══════════════════════════════════════════════════════════════
  function emptySlots() {
    var out = []
    for (var i = 0; i < F.MAX_SLOTS; i++) out.push(null)
    return out
  }

  function normEnchId(id) {
    var s = String(id === undefined || id === null ? '' : id).trim().toLowerCase()
    if (!s) return ''
    if (s.indexOf(':') < 0) s = 'minecraft:' + s
    return s
  }

  function enchInfo(id) {
    var key = normEnchId(id)
    return ENCH[key] || null
  }

  function enchName(id) {
    var info = enchInfo(id)
    if (info) return info.name
    var p = itemPath(normEnchId(id))
    return p ? p.replace(/_/g, ' ') : '알 수 없는 마법부여'
  }

  function enchTableMax(id) {
    var info = enchInfo(id)
    return info ? info.max : 1
  }

  // 칸 하나의 문자열 표현 (막은 마법부여는 빈 칸으로 쓴다)
  function slotText(entry) {
    if (!entry || !entry.id) return ''
    if (isBlockedEnchant(entry.id)) return ''
    var lv = clampInt(entry.lv, 1, 99)
    return normEnchId(entry.id) + '@' + lv
  }

  function parseSlotText(text) {
    var s = String(text === undefined || text === null ? '' : text).trim()
    if (!s) return null
    var at = s.lastIndexOf('@')
    var id = at > 0 ? s.substring(0, at) : s
    var lv = at > 0 ? clampInt(s.substring(at + 1), 1, 99) : 1
    var key = normEnchId(id)
    if (!key) return null
    // 서버에서 쓰지 않는 마법부여(수선)는 읽는 순간 빈 칸으로 본다
    if (isBlockedEnchant(key)) return null
    return { id: key, lv: lv }
  }

  // 6칸 배열 → 저장용 문자열 하나 (custom_data 에 넣기 전용, , 는 쓰지 않는다)
  function slotsToText(slots) {
    var arr = slots || []
    var out = []
    for (var i = 0; i < F.MAX_SLOTS; i++) out.push(slotText(arr[i]))
    return out.join(',')
  }

  // 6칸 배열 → 패킷용 (탭으로 구분) — 'id@lv' 또는 '-'
  function encodeSlots(slots) {
    var arr = slots || []
    var out = []
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      var t = slotText(arr[i])
      out.push(t ? t : '-')
    }
    return out.join('\t')
  }

  function decodeSlots(text) {
    var out = emptySlots()
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var parts = s.split('\t')
    for (var i = 0; i < parts.length && i < F.MAX_SLOTS; i++) {
      var t = String(parts[i])
      if (!t || t === '-') continue
      out[i] = parseSlotText(t)
    }
    return out
  }

  // 등급에 맞게 칸 수를 자른다 — 줄어든 칸의 인첸트는 목록에서 빠진다 (서버가 컴포넌트에서도 지움)
  function clampSlots(slots, gradeId) {
    var out = emptySlots()
    var arr = slots || []
    var n = gradeSlots(gradeId)
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      if (i >= n) break
      var e = arr[i]
      if (!e || !e.id) continue
      // 표에 없는 id 는 옛 커스텀 각인(lifesteal 등)이므로 버린다
      if (!enchInfo(e.id)) continue
      // 서버에서 쓰지 않는 마법부여(수선)는 칸에서도 버린다
      if (isBlockedEnchant(e.id)) continue
      out[i] = { id: normEnchId(e.id), lv: clampInt(e.lv, 1, 99) }
    }
    return out
  }

  function usedEnchIds(slots, exceptIndex) {
    var out = []
    var arr = slots || []
    for (var i = 0; i < arr.length; i++) {
      if (i === exceptIndex) continue
      if (arr[i] && arr[i].id) out.push(arr[i].id)
    }
    return out
  }

  // 아이템 종류에 맞는 인첸트 후보 (다른 칸과 중복 제외)
  //   maxLevelFn(id) 를 주면 레지스트리의 실제 최대 레벨을 씁니다 (없으면 표 값).
  function enchantCandidates(kind, gradeId, usedIds, maxLevelFn) {
    var list = KIND_ENCHANTS[kind] || KIND_ENCHANTS.other
    var used = usedIds || []
    var cap = gradeMaxLv(gradeId)
    var out = []
    for (var i = 0; i < list.length; i++) {
      var id = normEnchId(list[i])
      if (!id) continue
      if (isBlockedEnchant(id)) continue
      if (used.indexOf(id) >= 0) continue
      var tableMax = enchTableMax(id)
      var realMax = tableMax
      if (maxLevelFn) {
        try {
          var v = Number(maxLevelFn(id))
          if (v > 0) realMax = Math.min(tableMax, Math.floor(v))
        } catch (e) { realMax = tableMax }
      }
      var top = Math.min(cap, realMax)
      if (top < 1) continue
      out.push({ id: id, name: enchName(id), maxLv: top })
    }
    return out
  }

  // 랜덤 각인 한 번 — r1: 후보 선택, r2: 레벨 선택 (둘 다 0 이상 정수)
  //   반환 null 이면 붙일 후보가 없다는 뜻 (모든 인첸트가 이미 다른 칸에 있음)
  function rollEnchant(kind, gradeId, usedIds, r1, r2, maxLevelFn) {
    var cands = enchantCandidates(kind, gradeId, usedIds, maxLevelFn)
    if (!cands.length) return null
    var pick = cands[clampInt(r1, 0, 999999) % cands.length]
    var lv = 1 + (clampInt(r2, 0, 999999) % pick.maxLv)
    return { id: pick.id, name: pick.name, lv: clampInt(lv, 1, pick.maxLv), maxLv: pick.maxLv }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 보너스 (강화 전용)
  // ══════════════════════════════════════════════════════════════
  function round2(n) { return Math.round(Number(n) * 100) / 100 }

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

  // 강화 단계만 반영한 보너스 (각인 효과는 바닐라 인첸트가 계산)
  function bonusOf(category, enh, slots) {
    var lv = clampInt(enh, 0, F.MAX_ENH)
    var out = { atk: 0, armor: 0, minePct: 0 }
    if (category === 'weapon') out.atk = round2(lv * BONUS.ATK_PER)
    else if (category === 'armor') out.armor = round2(lv * BONUS.ARMOR_PER)
    else if (category === 'tool') out.minePct = round2(lv * BONUS.MINE_PER * 100)
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 분해
  // ══════════════════════════════════════════════════════════════
  function salvageList(itemId, enh, slots) {
    var tier = tierOf(itemId)
    var base = SALVAGE[tier] || SALVAGE.other
    var out = []
    for (var i = 0; i < base.length; i++) out.push({ id: base[i].id, n: base[i].n })
    var lv = clampInt(enh, 0, F.MAX_ENH)
    var refundStone = Math.floor(lv * 0.5)
    if (refundStone > 0) out.push({ id: F.ITEM_STONE, n: refundStone })
    var arr = slots || []
    var n = 0
    for (var s = 0; s < arr.length; s++) { if (arr[s] && arr[s].id) n++ }
    var refundCrystal = Math.floor(n * 0.5)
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
  // 13. 장비 목록 직렬화
  //   key|itemId|enh|lock|seal1|seal2|cat|grade|seal3|seal4|seal5|seal6|dmg|maxDmg
  //   (칸 값은 'id@lv', 빈 칸은 빈 문자열 · dmg/maxDmg 는 v10 에서 뒤에 붙였다)
  // ══════════════════════════════════════════════════════════════
  function encodeItems(list) {
    var out = []
    var arr = list || []
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i]
      if (!it || !it.itemId) continue
      var slots = it.slots || []
      var fields = [
        String(it.key || ''),
        String(it.itemId || ''),
        String(clampInt(it.enh, 0, F.MAX_ENH)),
        it.lock ? '1' : '0',
        slotText(slots[0]),
        slotText(slots[1]),
        String(it.cat || ''),
        gradeIdOf(it.grade)
      ]
      for (var s = 2; s < F.MAX_SLOTS; s++) fields.push(slotText(slots[s]))
      fields.push(String(clampInt(it.dmg, 0, 99999)))
      fields.push(String(clampInt(it.maxDmg, 0, 99999)))
      out.push(fields.join('|'))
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
      var slots = emptySlots()
      slots[0] = parseSlotText(p[4])
      slots[1] = parseSlotText(p[5])
      var grade = 'unidentified'
      if (p.length >= 8) {
        grade = gradeIdOf(p[7])
        for (var s = 2; s < F.MAX_SLOTS; s++) {
          slots[s] = parseSlotText(p[7 + s - 1])
        }
      }
      var maxDmg = 0
      var dmg = 0
      if (p.length >= 14) {
        maxDmg = clampInt(p[13], 0, 99999)
        dmg = clampInt(p[12], 0, maxDmg > 0 ? maxDmg : 99999)
      }
      out.push({
        key: p[0],
        itemId: p[1],
        enh: clampInt(p[2], 0, F.MAX_ENH),
        lock: p[3] === '1',
        slots: slots,
        grade: grade,
        cat: p[6],
        dmg: dmg,
        maxDmg: maxDmg
      })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 문구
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

  var ADMIN_KINDS = [
    { key: 'enhance', id: F.ITEM_STONE, label: '강화석' },
    { key: 'protect', id: F.ITEM_PROTECT, label: '파괴 방지석' },
    { key: 'down', id: F.ITEM_DOWN, label: '하락 방지권' },
    { key: 'luck', id: F.ITEM_LUCK, label: '성공률 보석' },
    { key: 'crystal', id: F.ITEM_CRYSTAL, label: '마력 결정' }
  ]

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

  // 각인 칸 요약 — '날카로움 III · 약탈 I' (툴팁·메시지용)
  function slotsText(slots) {
    var arr = slots || []
    var out = []
    for (var i = 0; i < arr.length; i++) {
      if (!arr[i] || !arr[i].id) continue
      out.push(enchName(arr[i].id) + ' ' + roman(arr[i].lv))
    }
    return out.join(' · ')
  }

  function roman(n) {
    var v = clampInt(n, 0, 99)
    if (v <= 0) return ''
    if (v > 10) return String(v)
    var table = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
    return table[v]
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 내보내기
  // ══════════════════════════════════════════════════════════════
  global.ForgeShared = {
    F: F,
    RATE_TABLE: RATE_TABLE,
    COST_TABLE: COST_TABLE,
    GRADES: GRADES,
    GRADE_UNID: GRADE_UNID,
    GRADE_WEIGHT_SUM: GRADE_WEIGHT_SUM,
    ENCH: ENCH,
    KIND_ENCHANTS: KIND_ENCHANTS,
    BLOCKED_ENCHANTS: BLOCKED_ENCHANTS,
    isBlockedEnchant: isBlockedEnchant,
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
    REPAIR: REPAIR,
    repairFullOf: repairFullOf,
    repairQuote: repairQuote,
    repairCostText: repairCostText,
    enhanceRoll: enhanceRoll,
    itemPath: itemPath,
    categoryOf: categoryOf,
    canEnhance: canEnhance,
    itemKindOf: itemKindOf,
    tierOf: tierOf,
    enhColor: enhColor,
    enhLabel: enhLabel,
    gradeById: gradeById,
    gradeIdOf: gradeIdOf,
    gradeIndex: gradeIndex,
    gradeName: gradeName,
    gradeSlots: gradeSlots,
    gradeMaxLv: gradeMaxLv,
    gradeColor: gradeColor,
    gradeColorHi: gradeColorHi,
    gradeGlow: gradeGlow,
    gradeTag: gradeTag,
    gradeBp: gradeBp,
    gradePctText: gradePctText,
    rollGrade: rollGrade,
    gradeOdds: gradeOdds,
    emptySlots: emptySlots,
    normEnchId: normEnchId,
    enchInfo: enchInfo,
    enchName: enchName,
    enchTableMax: enchTableMax,
    slotText: slotText,
    parseSlotText: parseSlotText,
    slotsToText: slotsToText,
    encodeSlots: encodeSlots,
    decodeSlots: decodeSlots,
    clampSlots: clampSlots,
    usedEnchIds: usedEnchIds,
    enchantCandidates: enchantCandidates,
    rollEnchant: rollEnchant,
    bonusOf: bonusOf,
    round2: round2,
    salvageList: salvageList,
    encodeItems: encodeItems,
    decodeItems: decodeItems,
    goldText: goldText,
    costText: costText,
    oddsText: oddsText,
    slotsText: slotsText,
    roman: roman,
    ADMIN_KINDS: ADMIN_KINDS,
    adminKindOf: adminKindOf
  }

  // ══════════════════════════════════════════════════════════════
  // 16. 커스텀 재료 아이템 등록 (진짜 마인크래프트 아이템)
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
