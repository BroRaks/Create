// kubejs/startup_scripts/Forge_Shared_v5.js
// ⚒ 모루 강화 · 숫돌 감정(Appraise) · 마법부여대 각인(Engrave) — 공통 정의 (서버·클라이언트가 같이 씀)
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   kubejs/startup_scripts/Forge_Shared_v5.js     ← 이 파일
//   kubejs/server_scripts/Forge_Server_v9.js       (강화 · 인첸트 반영 · ForgeCore)
//   kubejs/server_scripts/Appraise_Server_v2.js    (숫돌 감정)
//   kubejs/server_scripts/Engrave_Server_v2.js     (마법부여대 랜덤 각인)
//   kubejs/client_scripts/Forge_Client_v15.js      (강화 · 수리 · 잠금 창 + 툴팁)
//   kubejs/client_scripts/Appraise_Client_v1.js    (장비 감정 창)
//   kubejs/client_scripts/Engrave_Client_v1.js     (마력 각인 창)
//   kubejs/server_scripts/NoMending_v1.js          (수선 차단 — 이미 붙은 수선 정리)
//   kubejs/assets/kubejs/...                      ← 재료 아이템 · GUI(forge_v15/engrave_v1/appraise_v1)
//
// ── v19 (2026-12-22) — 강화 골드 곡선 완만화 (1.6배 → 1.35배) ────────
//   형락님: "지금도 강화하는데 너무 빡세네" ("농사로는 얼마나 걸려 강화하는데")
//   · COST_TABLE 의 골드(gold)만 단계마다 약 1.35배씩 커지는 지수 곡선으로 낮췄습니다.
//     강화석 개수(stones) · 강화 확률(RATE_TABLE) · 파괴/하락 구간 · REPAIR · BONUS 는 그대로입니다.
//   · 전후 대표값: +0→+1 1,000(그대로) · +9→+10 67,000→18,000 · +14→+15 705,000→80,000 ·
//     +19→+20 7,400,000→350,000.  +0→+20 골드 합계 19,716,600 → 1,354,600원(약 93% 인하).
//   · 강화 재료 5종 구매가 인하는 상점 쪽(Shop_Server_v12.js 카탈로그 v26)에서 함께 했습니다.
//
// ── v18 (2026-12-21) — RPG 직업 무기(신규 커스텀·모드 무기) 강화·감정·각인 연동 ──
//   형락님: "강화·마력 각인 연동 점검 — 새로 추가된 커스텀·모드 무기에도 빠짐없이"
//   · 전에는 아이템 이름의 '_' 토큰(sword · dagger · bow · staff …)으로만 장비 종류를
//     판별했다. 그래서 이름 토큰이 없는 모드 무기(대검·창·건틀릿·총/포/취관·사브르 등
//     60여 종)와 새 커스텀 무기(부채·이름이 다른 지팡이 등)는 강화·감정·각인 창에
//     아예 등록되지 않았다.
//   · global.RpgWeapon(직업별 무기 분류표)을 읽기 전용으로 참조해(rpgJobOf),
//     직업 무기면 토큰으로 못 잡아도 'weapon' 으로 분류한다. 종류(itemKindOf)는
//     궁수 무기 → 'bow'(원거리 투사체 보너스·활 각인), 나머지 → 'sword'(근접 각인).
//   · RpgWeapon 이 없는 환경(QA 목 등)에서는 기존 토큰 분류만으로 동작한다.
//
// ── v17 (2026-12-18) — 수리비 등급 배율 소폭 인하
//   형락님: "수리비 등급당 오르는금액은 조금줄여줘"
//   유니크 4.2→3.7 · 레전드리 5.6→4.9 · 신화 7.7→6.8 (약 12% 인하).
//   에픽 이하·기본가·강화/각인 보정은 그대로.
//   예) 유니크 다이아 곡괭이 +7 완전 손상 29,820원 → 26,270원,
//       각인 3칸이면 38,770원 → 34,150원.
//
// ── v16 (2026-12-18) — 각인 수만큼 수리비 인상
//   형락님: "각인도 수리비 영향 조금만줘"
//   채워진 각인 1칸당 수리비 +10% (빈 칸은 0). 서버·클라이언트 모두
//   repairQuote 에 실제 각인 칸(slots)을 넘겨 표시=실제 청구를 일치시킨다.
//   예) 유니크 다이아 곡괭이 +7 각인 3칸 완전 손상 29,820원 → 38,770원.
//
// ── v15 (2026-12-18) — 좋은 장비 수리비 인상 ─────────────────────
//   형락님: "좋은 장비 수리비 조금 올려줘"
//   유니크 이상 등급 배수만 약 40% 인상 (유니크 3.0→4.2 · 레전드리 4.0→5.6 ·
//   신화 5.5→7.7). 에픽 이하·기본가·강화 보정(+6%/단계)은 그대로라
//   낮은 장비 수리비는 변하지 않는다.
//   예) 유니크 다이아 곡괭이 +7 완전 손상 21,300원 → 29,820원.
//
// ── v14 (2026-12-16) — 감사 수정 (확률표·비용표 수치 변경 없음) ─────
//   1) +20(최대)에서는 odds()/costOf() 가 +19 행을 재사용하던 가짜 표시를 없앴다
//      (전부 0 반환). canProtect()/canLuck()/effectiveCatalysts() 를 추가해
//      파괴 0 구간(+0~+5)에서 파괴 방지석, 하락 0 구간(+0~+2)에서 하락 방지권이
//      소모되지 않도록 서버·클라가 같은 기준으로 게이트할 수 있게 했다.
//   2) 분류를 부분 문자열 → 토큰 기준으로 바꿨다 (rainbow_boots 가 활, bowl 이 활,
//      capacitor 가 모자, phoenix 가 괭이로 잡히던 오분류 제거).
//      bonusOfItem() 신설 — 방패=방어력(오프핸드/메인핸드), 활·석궁=공격력(투사체),
//      도끼=채굴+공격력 이중 보너스. 실제 적용은 서버 gearBonus/투사체 처리가 맡는다.
//   3) 각인 레벨 상한을 저장·읽기에서도 강제한다 (등급 maxLv · 인첸트 표 max 중 작은 값,
//      중복 칸 합침). 예전에는 clampSlots 가 99까지 허용해 sharpness@99 가 그대로 살았다.
//   4) 수리비 NaN 수정 — 분류가 없는 아이템의 repairFullOf 가 undefined 를 돌려줘
//      견적이 NaN 이 되던 경로 차단. 장비 목록 패킷에 스택 수량(count) 칸 추가(뒤에 붙임,
//      옛 패킷은 1개로 읽음). 등급 표기(공백·한글 이름·숫자) 마이그레이션 허용,
//      clampSlots(…, true) 로 등급을 모르는 옛 장비의 각인을 지우지 않고 보존 가능.
//
// ── v13 (2026-12-15) — 「분해」 제거 ──────────────────────────────
//   형락님: "분해기능 빼버려"
//   1) 분해 결과 표(SALVAGE)와 salvageList() 를 지웠습니다 — 모루는 3탭(강화 · 수리 · 잠금)입니다.
//      강화·수리·잠금이 쓰는 표(BONUS·REPAIR·ENCH·등급)는 그대로입니다.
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
//  1) 모루 창에 「수리」 탭이 붙었습니다. (지금은 분해가 빠져 3탭)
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
//       노말 50.0% 0칸 · 고급 30.0% 1칸(Lv.2) · 레어 12.0% 2칸(Lv.3) · 에픽 5.5% 3칸(Lv.4)
//       유니크 1.5% 4칸(Lv.5) · 레전드리 0.8% 5칸(Lv.6) · 신화 0.2% 6칸(Lv.7)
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
//  (v19 에서 1.35배 곡선으로 다시 완만화 — 위 v19 주석과 아래 COST_TABLE 참고)
//  강화석도 구간마다 증가: +0 1개 → +9 10개 → +14 32개 → +19 100개
//
// ── 강화 구조 (메이플 스타포스식) ────────────────────────────────
//   비용      : 골드(자체 '원' 지갑 global['RaksWallet']) + 강화석
//   +0~+2     : 실패해도 단계 유지 (하락·파괴 없음)
//   +3~+5     : 실패 시 일정 확률로 -1 (하락, 파괴 없음)
//   +6~+14    : 하락 + 파괴 확률이 단계마다 커짐
//   +15~+19   : 고강화 구간
//   최대 +20  : MAX_ENH = 20
//   파괴 방지석 / 하락 방지권 / 성공률 보석 / 5타 단조 미니게임은 그대로입니다.
(() => {
  // ══════════════════════════════════════════════════════════════
  // 0. 기본 상수
  // ══════════════════════════════════════════════════════════════
  var F = {
    VERSION: 11,         // 표 내부 버전 (파일 이름 v5 와 별개로 계속 올려 온 번호)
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
    APPRAISE_GOLD: 10000,    // 감정 1회 10,000원 (재감정 포함 · 지갑 우선, 없으면 금 주괴)
    // ── 각인(Engrave) ──
    ENGRAVE_CRYSTAL: 1,      // 랜덤 각인 1회 — 마력 결정 1개
    ENGRAVE_XP: 3,           //             + 경험치 3레벨
    ENGRAVE_CLEAR_GOLD: 10000 // 칸 비우기 1회 10,000원 ( /각인 관리 무료 세션에서만 무료 )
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
  //    v19 (2026-12-22): 골드는 약 1.35배 곡선으로 완만화 — 강화석 개수(stones)는 그대로.
  //    +0 1,000 → +9 18,000 → +14 80,000 → +19 350,000
  // ══════════════════════════════════════════════════════════════
  var COST_TABLE = [
    { from: 0, stones: 1, gold: 1000 },
    { from: 1, stones: 1, gold: 1400 },
    { from: 2, stones: 2, gold: 1800 },
    { from: 3, stones: 2, gold: 2500 },
    { from: 4, stones: 3, gold: 3300 },
    { from: 5, stones: 4, gold: 4500 },
    { from: 6, stones: 5, gold: 6000 },
    { from: 7, stones: 6, gold: 8100 },
    { from: 8, stones: 8, gold: 11000 },
    { from: 9, stones: 10, gold: 18000 },
    { from: 10, stones: 13, gold: 24000 },
    { from: 11, stones: 16, gold: 32000 },
    { from: 12, stones: 20, gold: 44000 },
    { from: 13, stones: 25, gold: 59000 },
    { from: 14, stones: 32, gold: 80000 },
    { from: 15, stones: 40, gold: 108000 },
    { from: 16, stones: 50, gold: 145000 },
    { from: 17, stones: 64, gold: 195000 },
    { from: 18, stones: 80, gold: 260000 },
    { from: 19, stones: 100, gold: 350000 }
  ]

  // ══════════════════════════════════════════════════════════════
  // 3. 감정 등급 7단계 — 형락님 확정 확률 (합 10,000 = 100.00%)
  //    노말 50.0% · 고급 30.0% · 레어 12.0% · 에픽 5.5% · 유니크 1.5% · 레전드리 0.8% · 신화 0.2%
  //    weight 는 0.01% 단위 정수. slots = 각인 칸, maxLv = 각인 최대 인첸트 레벨.
  //    확률을 바꿀 때는 이 표의 weight 만 고치면 서버·클라·미리보기가 모두 따라옵니다.
  // ══════════════════════════════════════════════════════════════
  var GRADES = [
    { id: 'normal', name: '노말', weight: 5000, slots: 0, maxLv: 0,
      color: (0xFFA8B0BE | 0), colorHi: (0xFFD8DEE9 | 0), glow: (0xFF7E8797 | 0) },
    { id: 'uncommon', name: '고급', weight: 3000, slots: 1, maxLv: 2,
      color: (0xFF63C08A | 0), colorHi: (0xFFB6F0CE | 0), glow: (0xFF49A874 | 0) },
    { id: 'rare', name: '레어', weight: 1200, slots: 2, maxLv: 3,
      color: (0xFF6FB6FF | 0), colorHi: (0xFFC3E2FF | 0), glow: (0xFF4A8FDB | 0) },
    { id: 'epic', name: '에픽', weight: 550, slots: 3, maxLv: 4,
      color: (0xFFC77DFF | 0), colorHi: (0xFFEBD2FF | 0), glow: (0xFF9A54D6 | 0) },
    { id: 'unique', name: '유니크', weight: 150, slots: 4, maxLv: 5,
      color: (0xFFFFB23E | 0), colorHi: (0xFFFFE2A8 | 0), glow: (0xFFD98A1E | 0) },
    { id: 'legendary', name: '레전드리', weight: 80, slots: 5, maxLv: 6,
      color: (0xFFFF8A3D | 0), colorHi: (0xFFFFD3AE | 0), glow: (0xFFE0601C | 0) },
    { id: 'mythic', name: '신화', weight: 20, slots: 6, maxLv: 7,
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
    'minecraft:mending': 1,
    // 2026-12-29: Epic Fight 자체 인챈트(data/epicfight/enchantment/*.json) — 마법부여대·전리품·주민 거래·모루·각인에서 전면 차단
    'epicfight:armor_piercing': 1,
    'epicfight:impactful': 1,
    'epicfight:lightweight': 1,
    'epicfight:unshakable': 1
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
    ATK_PER: 0.8,      // 무기 공격력 +0.8 / 단계 (2027-01-01 방어 개편 밸런스 — 기존 +0.5 → +0.8)
    ARMOR_PER: 1.0,    // 방어구 방어력 +1.0 / 단계 (2027-01-01 def/(def+50) 개편 · 기존 +0.5 → +1.0)
    MINE_PER: 0.06
  }

  // ══════════════════════════════════════════════════════════════
  // 5-b. 수리(Repair) 비용 — 모루 「수리」 탭
  //    수리비 = 손상 비율 × 기본가(재질·종류) × 등급 배수 × (1 + 강화 보정)
  //             × (1 + 각인 보정)
  //      · FULL[재질][종류] = 내구도가 완전히 0 이 됐을 때의 수리비(원).
  //        (2026-12-15 상향) 다이아몬드 검 5,000 · 다이아몬드 흉갑 18,000 ·
  //          네더라이트 흉갑 100,000 · 겉날개 180,000 — 상점가의 22~28% 수준.
  //        값싼 장비(철·가죽 등)는 상점가보다 비싸집니다 — 수리 대신 새로 사는 쪽이 싸므로,
  //          수리는 강화·감정한 좋은 장비를 살리는 용도입니다.
  //      · 손상 50% 면 절반, 최소 1,000원, 10원 단위 반올림.
  //      · 등급 배수: 미확인·노말 1.0 → 신화 6.8 (좋은 장비일수록 손이 더 간다)
  //      · 강화 보정: +1마다 +6% ( +20 = 2.2배 ) — 강화된 장비일수록 복구가 어렵다
  //      · 각인 보정: 채워진 각인 1칸마다 +10% ( 최대 6칸 = 1.6배 )
  //    표를 바꾸면 서버·클라이언트·미리보기가 모두 이 함수를 쓰므로 같이 따라옵니다.
  // ══════════════════════════════════════════════════════════════
  var REPAIR = {
    MIN: 1000,
    STEP: 10,
    ENH_PER: 0.06,
    ENGRAVE_PER: 0.10,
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
      unique: 3.7, legendary: 4.9, mythic: 6.8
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

  // 최대 단계(+20)에서는 다음 단계가 없다 — +19 행을 재사용해 가짜 확률·비용을
  // 보여 주지 않는다. 아래 odds()/costOf()/각종 rate 는 전부 0 을 돌려준다.
  function isMaxLevel(level) {
    var n = Number(level)
    return isFinite(n) && Math.floor(n) >= F.MAX_ENH
  }

  // 촉매가 실제로 일을 하는 구간인지 — 소모 게이트의 단일 기준.
  //   파괴 방지석: 파괴 확률이 있는 +6~+19 에서만
  //   하락 방지권: 하락 확률이 있는 +3~+19 에서만
  //   성공률 보석: 성공 확률을 실제로 올릴 수 있을 때만 (최대 단계 제외)
  function canProtect(level) {
    if (isMaxLevel(level)) return false
    return rowOf(RATE_TABLE, level).destroy > 0
  }

  function canLuck(level) {
    if (isMaxLevel(level)) return false
    var base = rowOf(RATE_TABLE, level)
    return base.succ < 99 && base.stay > 0
  }

  // 켠 촉매 중 실제로 적용·소모해야 하는 것만 남긴다.
  // 서버는 소모 전에, 클라는 칩 활성화·자동 끄기에 이 결과를 쓴다.
  function effectiveCatalysts(level, protect, luck, downGuard) {
    return {
      protect: !!protect && canProtect(level),
      luck: !!luck && canLuck(level),
      downGuard: !!downGuard && canDown(level)
    }
  }

  function odds(level, protect, luck, downGuard, minigameBonus) {
    if (isMaxLevel(level)) return { succ: 0, stay: 0, down: 0, destroy: 0 }
    var eff = effectiveCatalysts(level, protect, luck, downGuard)
    protect = eff.protect
    luck = eff.luck
    downGuard = eff.downGuard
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

  function successRate(level) { return isMaxLevel(level) ? 0 : rowOf(RATE_TABLE, level).succ }
  function canDown(level) { return !isMaxLevel(level) && rowOf(RATE_TABLE, level).down > 0 }
  function downRate(level) { return isMaxLevel(level) ? 0 : rowOf(RATE_TABLE, level).down }
  function destroyRate(level) { return isMaxLevel(level) ? 0 : rowOf(RATE_TABLE, level).destroy }

  function costOf(level) {
    if (isMaxLevel(level)) return { stones: 0, gold: 0, crystals: 0 }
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
    // 분류가 없는 손상 가능 아이템 — 예전에는 FULL.other.other(undefined)를 돌려줘
    // 견적 전체가 NaN 이 됐다. 일반 도구 기본가로 떨어뜨려 항상 숫자를 보장한다.
    if (v === undefined || v === null || !isFinite(Number(v)) || Number(v) <= 0) v = REPAIR.FULL.other.tool
    return Number(v)
  }

  // 수리 한 번 견적
  //   damage / maxDamage : 지금 손상도와 최대 내구도 (0 이면 수리 불필요)
  //   engraves : 채워진 각인 칸 수(숫자) 또는 slots 배열 — 배열이면 id 있는 칸만 센다.
  //              생략하면 0칸(옛 호출 호환).
  //   discountPct : (선택) 생활 '대장장이' 레벨 할인율(%). 0~90 으로 자른다 — 생략하면 0.
  //                 할인은 최소 수리비를 붙인 뒤 금액에 적용하고 10원 단위로 다시 반올림한다.
  //                 (최소 STEP=10원 보장) baseGold = 할인 전 금액, discountPct = 적용한 할인율(%)
  //   반환 { ok, gold, baseGold, discountPct, ratio, pct, max, damage, cur, full, gradeMult, enhMult,
  //          engraveCount, engraveMult }
  function repairQuote(itemId, damage, maxDamage, enh, grade, engraves, discountPct) {
    var mRaw = Number(maxDamage)
    var dRaw = Number(damage)
    var m = isFinite(mRaw) ? Math.floor(mRaw) : 0
    var d = isFinite(dRaw) ? Math.floor(dRaw) : 0
    if (m < 0) m = 0
    if (d < 0) d = 0
    if (m > 0 && d > m) d = m
    var out = {
      ok: false, gold: 0, baseGold: 0, discountPct: 0, ratio: 0, pct: 0,
      max: m, damage: m > 0 ? d : 0, cur: m > 0 ? (m - d) : 0,
      full: 0, gradeMult: 1, enhMult: 1, engraveCount: 0, engraveMult: 1
    }
    if (m <= 0) return out
    out.ratio = d / m
    out.pct = Math.round(out.ratio * 100)
    var full = repairFullOf(itemId)
    out.full = full
    out.gradeMult = REPAIR.GRADE_MULT[gradeIdOf(grade)] || 1
    out.enhMult = 1 + clampInt(enh, 0, F.MAX_ENH) * REPAIR.ENH_PER
    var engCount = 0
    if (engraves && typeof engraves === 'object' && typeof engraves.length === 'number') {
      for (var ei = 0; ei < engraves.length && ei < F.MAX_SLOTS; ei++) {
        var es = engraves[ei]
        if (es && es.id) engCount++
      }
    } else {
      engCount = clampInt(engraves, 0, F.MAX_SLOTS)
    }
    out.engraveCount = engCount
    out.engraveMult = 1 + engCount * REPAIR.ENGRAVE_PER
    if (d <= 0) return out
    if (!isFinite(full) || full <= 0) return out
    var raw = full * out.ratio * out.gradeMult * out.enhMult * out.engraveMult
    var gold = Math.round(raw / REPAIR.STEP) * REPAIR.STEP
    if (!isFinite(gold)) return out
    if (gold < REPAIR.MIN) gold = REPAIR.MIN
    out.baseGold = gold
    var disc = Number(discountPct)
    if (!isFinite(disc) || disc < 0) disc = 0
    if (disc > 90) disc = 90
    out.discountPct = disc
    if (disc > 0) {
      gold = Math.round(gold * (100 - disc) / 100 / REPAIR.STEP) * REPAIR.STEP
      if (!isFinite(gold) || gold < REPAIR.STEP) gold = REPAIR.STEP
    }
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
    // roll 은 0~99 정수 계약이다. NaN·범위 밖 값이 오면 성공(0으로 자름)이나
    // 파괴(99로 자름)를 지어내지 않고 유지로 처리한다.
    var rollNum = Number(roll)
    if (!isFinite(rollNum) || rollNum < 0 || rollNum > 99) return { outcome: 'stay', level: lv }
    var r = Math.floor(rollNum)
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

  // 분류는 부분 문자열이 아니라 '_' 토큰 기준으로 한다.
  //   예전 방식은 rainbow_boots(활)·bowl(활)·capacitor(모자)·phoenix(괭이)·
  //   redstone_*(돌 재질) 같은 오분류를 만들었다. 합성어(greatsword·battleaxe·
  //   longbow·towershield)는 토큰 끝 일치로 계속 잡는다.
  function pathTokens(itemId) {
    var p = itemPath(itemId)
    return p ? p.split('_') : []
  }

  function hasToken(tokens, tok) {
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i] === tok) return true
    }
    return false
  }

  function tokenEnds(tokens, suffix, exclude) {
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i]
      if (exclude && exclude[t]) continue
      if (t.length > suffix.length && t.substring(t.length - suffix.length) === suffix) return true
    }
    return false
  }

  function isBowTokens(t) {
    return hasToken(t, 'bow') || hasToken(t, 'crossbow') ||
      hasToken(t, 'longbow') || hasToken(t, 'shortbow') || hasToken(t, 'warbow')
  }

  function isSwordTokens(t) {
    return hasToken(t, 'sword') || tokenEnds(t, 'sword', { password: 1 })
  }


  // 무기 이름 토큰 (2026-12-16) — 이름 자체가 무기인 말들. 다른 모드의 같은 이름 무기도 같이 잡는다
  //   (부분 문자열이 아니라 '_' 토큰 일치). 칼집(sheath/scabbard)은 무기가 아니므로 제외한다.
  var MELEE_WEAPON_TOKENS = {
    dagger: 1, spear: 1, katana: 1, tachi: 1, glaive: 1, halberd: 1, scythe: 1,
    cutlass: 1, claymore: 1, chakram: 1, twinblade: 1, warglaive: 1, rapier: 1,
    sai: 1, bokken: 1, longsword: 1, greatsword: 1, shortsword: 1,
    staff: 1, wand: 1, talisman: 1
  }

  function isMeleeWeaponTokens(t) {
    if (hasToken(t, 'sheath') || hasToken(t, 'scabbard')) return false
    for (var i = 0; i < t.length; i++) {
      if (MELEE_WEAPON_TOKENS[t[i]] === 1) return true
    }
    return false
  }


  function isAxeTokens(t) {
    // pickaxe 는 곡괭이다 — 도끼로 세지 않는다 (kind 판정에서 먼저 거른다)
    if (hasToken(t, 'pickaxe') || tokenEnds(t, 'pickaxe')) return false
    return hasToken(t, 'axe') || tokenEnds(t, 'axe')
  }

  // ── RPG 직업 무기 연동 (v18 · 2026-12-21) ───────────────────────
  //   global.RpgWeapon (startup/RpgWeapon_Shared_v1.js) 은 직업별 무기 ID 를 모두 갖고 있다.
  //   Forge_Shared 가 먼저 로드될 수 있으므로 로드 때가 아니라 '부를 때' 읽는다.
  //   읽기 전용 — RpgWeapon 파일은 건드리지 않는다.
  function rpgJobOf(itemId) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId).trim()
    if (!id) return ''
    var W = null
    try { W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null } catch (e0) { W = null }
    if (!W) return ''
    var job = ''
    try { if (typeof W.jobOfItem === 'function') job = String(W.jobOfItem(id) || '') } catch (e1) { job = '' }
    if (job) return job
    // jobOfItem 이 없는 옛/다른 모양의 RpgWeapon 도 목록(JOB_WEAPONS)으로 직접 찾는다
    try {
      if (typeof W.isJobWeapon === 'function' && W.isJobWeapon(id)) {
        var lists = W.JOB_WEAPONS || {}
        var ids = W.JOB_IDS || []
        for (var j = 0; j < ids.length; j++) {
          var arr = lists[ids[j]] || []
          for (var k = 0; k < arr.length; k++) {
            if (String(arr[k]).trim() === id) { job = String(ids[j]); break }
          }
          if (job) break
        }
      }
    } catch (e2) { job = '' }
    return job
  }

  function isRpgJobWeapon(itemId) {
    return rpgJobOf(itemId) !== ''
  }

  // 직업 무기의 각인/보너스 종류 — 궁수 무기는 원거리('bow'), 나머지는 근접 검 계열('sword')
  function rpgJobKindOf(itemId) {
    var job = rpgJobOf(itemId)
    if (!job) return ''
    if (job === 'archer') return 'bow'
    return 'sword'
  }

  function categoryOf(itemId) {
    var p = itemPath(itemId)
    if (!p || p.indexOf('_spawn_egg') >= 0 || p === 'spawn_egg') return ''
    var t = pathTokens(itemId)
    // 무기 — 활·석궁 포함 (보너스 적용 방식은 bonusOfItem 의 ranged/applies 참조)
    if (isSwordTokens(t) || isMeleeWeaponTokens(t) || isBowTokens(t) ||
        hasToken(t, 'trident') || hasToken(t, 'mace')) return 'weapon'
    // 방어구 — 방패·겉날개 포함. 방패 보너스는 오프핸드/메인핸드 장착 시 적용(서버 담당)
    if (hasToken(t, 'helmet') || tokenEnds(t, 'helmet') ||
        hasToken(t, 'chestplate') || tokenEnds(t, 'chestplate') ||
        hasToken(t, 'leggings') || tokenEnds(t, 'leggings') ||
        hasToken(t, 'boots') || tokenEnds(t, 'boots') ||
        hasToken(t, 'elytra') || hasToken(t, 'shield') || tokenEnds(t, 'shield') ||
        hasToken(t, 'tunic') || hasToken(t, 'pants') || hasToken(t, 'robe') || hasToken(t, 'charm') ||
        hasToken(t, 'hat') ||
        hasToken(t, 'cap') || hasToken(t, 'skullcap') || hasToken(t, 'cape')) return 'armor'
    // 도구 — 도끼 포함 (도끼는 채굴+공격력 이중 보너스, bonusOfItem 참조)
    if (hasToken(t, 'pickaxe') || tokenEnds(t, 'pickaxe') || isAxeTokens(t) ||
        hasToken(t, 'shovel') || tokenEnds(t, 'shovel') || hasToken(t, 'hoe') ||
        hasToken(t, 'shears') || hasToken(t, 'brush') ||
        (hasToken(t, 'fishing') && hasToken(t, 'rod')) ||
        p === 'flint_and_steel') return 'tool'
    // 이름 토큰으로 못 잡은 RPG 직업 무기 — 신규 커스텀 무기·모드 무기(대검·창·건틀릿·총/포/취관 등)
    if (isRpgJobWeapon(itemId)) return 'weapon'
    return ''
  }

  function canEnhance(itemId) { return categoryOf(itemId) !== '' }

  // 인첸트 후보를 고르는 단위 — 곡괭이/도끼, 석궁/활처럼 겹치는 이름을 먼저 걸러냅니다.
  function itemKindOf(itemId) {
    var p = itemPath(itemId)
    if (!p) return ''
    var t = pathTokens(itemId)
    if (hasToken(t, 'crossbow')) return 'crossbow'
    if (isBowTokens(t)) return 'bow'
    if (hasToken(t, 'pickaxe') || tokenEnds(t, 'pickaxe')) return 'pickaxe'
    if (isAxeTokens(t)) return 'axe'
    if (hasToken(t, 'shovel') || tokenEnds(t, 'shovel')) return 'shovel'
    if (hasToken(t, 'hoe')) return 'hoe'
    // 이름이 무기인 것들은 모두 검 인첸트 풀(sword)을 쓴다
    if (isSwordTokens(t) || isMeleeWeaponTokens(t)) return 'sword'
    if (hasToken(t, 'trident')) return 'trident'
    if (hasToken(t, 'mace')) return 'mace'
    if (hasToken(t, 'elytra')) return 'elytra'
    if (hasToken(t, 'shield') || tokenEnds(t, 'shield')) return 'shield'
    if (hasToken(t, 'helmet') || tokenEnds(t, 'helmet') || hasToken(t, 'hat') || hasToken(t, 'cap') || hasToken(t, 'skullcap')) return 'helmet'
    if (hasToken(t, 'chestplate') || tokenEnds(t, 'chestplate') || hasToken(t, 'tunic') || hasToken(t, 'robe') || hasToken(t, 'cape')) return 'chestplate'
    if (hasToken(t, 'leggings') || tokenEnds(t, 'leggings') || hasToken(t, 'pants')) return 'leggings'
    if (hasToken(t, 'boots') || tokenEnds(t, 'boots')) return 'boots'
    if (hasToken(t, 'shears')) return 'shears'
    if (hasToken(t, 'fishing') && hasToken(t, 'rod')) return 'fishing_rod'
    if (categoryOf(itemId)) {
      // 토큰으로 종류를 못 정한 직업 무기 — 직업에 맞는 종류를 돌려준다
      var jk = rpgJobKindOf(itemId)
      if (jk) return jk
      return 'other'
    }
    return ''
  }

  function tierOf(itemId) {
    var t = pathTokens(itemId)
    if (hasToken(t, 'netherite')) return 'netherite'
    if (hasToken(t, 'diamond')) return 'diamond'
    if (hasToken(t, 'golden') || hasToken(t, 'gold')) return 'gold'
    if (hasToken(t, 'iron')) return 'iron'
    if (hasToken(t, 'stone') || hasToken(t, 'cobblestone')) return 'stone'
    if (hasToken(t, 'wooden') || hasToken(t, 'wood')) return 'wood'
    if (hasToken(t, 'leather') || hasToken(t, 'chainmail')) return 'leather'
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
    if (id === undefined || id === null) return null
    // 옛 저장분 마이그레이션 — 숫자(1=노말 … 7=신화), 공백, 한글 이름도 읽는다.
    // 못 읽어 unidentified 로 떨어지면 clampSlots 가 각인을 지우는 소실로 이어진다.
    if (typeof id === 'number') {
      var nn = Math.floor(id)
      return (nn >= 1 && nn <= GRADES.length) ? GRADES[nn - 1] : null
    }
    var s = String(id).trim().toLowerCase()
    if (!s) return null
    for (var i = 0; i < GRADES.length; i++) {
      if (GRADES[i].id === s || GRADES[i].name === s) return GRADES[i]
    }
    if (/^[1-7]$/.test(s)) return GRADES[Number(s) - 1]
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
    // 저장/패킷 구분자(| , 탭 @ 따옴표 등)가 섞인 id 는 칸 전체를 깨뜨리므로 거부한다.
    // 정상적인 등록 id 문자만 허용 (네임스페이스:경로, 경로의 / . - _ 허용).
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(s)) return ''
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

  // 칸 레벨 상한 — 표에 있는 인첸트는 표 최대 레벨까지만. 등급 상한은 clampSlots 가
  // 추가로 자른다. 표에 없는(모드) 인첸트는 기존 데이터 보존을 위해 99까지 둔다.
  function slotLvCap(id, gradeCap) {
    var cap = 99
    var info = enchInfo(id)
    if (info) cap = Math.min(cap, info.max)
    var g = Number(gradeCap)
    if (isFinite(g) && g > 0) cap = Math.min(cap, Math.floor(g))
    return cap
  }

  // 칸 하나의 문자열 표현 (막은 마법부여는 빈 칸으로 쓴다)
  function slotText(entry) {
    if (!entry || !entry.id) return ''
    if (isBlockedEnchant(entry.id)) return ''
    var key = normEnchId(entry.id)
    if (!key) return ''
    var lv = clampInt(entry.lv, 1, slotLvCap(key))
    return key + '@' + lv
  }

  function parseSlotText(text) {
    var s = String(text === undefined || text === null ? '' : text).trim()
    if (!s || s === '-') return null
    var at = s.lastIndexOf('@')
    var id = at > 0 ? s.substring(0, at) : s
    var lvText = at > 0 ? s.substring(at + 1) : ''
    if (at < 0) {
      // 옛 표기 'minecraft:sharpness:3' 도 읽는다 (끝의 :숫자만 레벨로 본다)
      var m = s.match(/^(.+):([0-9]+)$/)
      if (m && m[1].indexOf(':') > 0) { id = m[1]; lvText = m[2] }
    }
    var key = normEnchId(id)
    if (!key) return null
    // 서버에서 쓰지 않는 마법부여(수선)는 읽는 순간 빈 칸으로 본다
    if (isBlockedEnchant(key)) return null
    var lv = lvText === '' ? 1 : clampInt(lvText, 1, slotLvCap(key))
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
    // 패킷용(탭)과 저장용(콤마, slotsToText) 두 표기를 모두 읽는다 —
    // 섞여 들어와도 칸이 통째로 사라지지 않게.
    var parts = s.indexOf('\t') >= 0 ? s.split('\t') : s.split(',')
    for (var i = 0; i < parts.length && i < F.MAX_SLOTS; i++) {
      var t = String(parts[i]).trim()
      if (!t || t === '-') continue
      out[i] = parseSlotText(t)
    }
    return out
  }

  // slotsToText 의 짝 (콤마 표기 읽기)
  function slotsFromText(text) { return decodeSlots(text) }

  // 칸 목록 정리 — 위치(칸 번호)는 유지하고, 중복 인첸트는 가장 높은 레벨로 합치며,
  // 레벨은 min(등급 maxLv, 인첸트 표 max) 로 자른다.
  //   dropUnknown=true 면 표에 없는 옛 커스텀 각인(lifesteal 등)을 버린다 (기존 동작).
  function normalizeSlots(slots, maxCount, gradeCap, dropUnknown) {
    var out = emptySlots()
    var arr = slots || []
    var seenAt = {}
    var n = clampInt(maxCount, 0, F.MAX_SLOTS)
    for (var i = 0; i < F.MAX_SLOTS && i < n; i++) {
      var e = arr[i]
      if (!e || !e.id) continue
      var key = normEnchId(e.id)
      if (!key) continue
      if (isBlockedEnchant(key)) continue
      if (dropUnknown && !enchInfo(key)) continue
      var cap = slotLvCap(key, gradeCap)
      if (cap < 1) continue
      var lv = clampInt(e.lv, 1, cap)
      if (seenAt[key] !== undefined) {
        // 같은 인첸트가 두 칸에 있으면 실제 컴포넌트에는 하나만 남으므로,
        // 표시도 하나로 합치고 높은 레벨을 보존한다.
        var prev = out[seenAt[key]]
        if (prev && lv > prev.lv) prev.lv = lv
        continue
      }
      seenAt[key] = i
      out[i] = { id: key, lv: lv }
    }
    return out
  }

  // 등급에 맞게 칸 수를 자른다 — 줄어든 칸의 인첸트는 목록에서 빠진다 (서버가 컴포넌트에서도 지움)
  //   preserveUnknownGrade=true: 등급을 모르는(미확인/옛 표기) 장비의 각인을 지우지 않고
  //   보존한다. 등급 원본값이 깨진 장비가 다음 저장에서 각인까지 잃는 소실을 막는 용도이며,
  //   호출측(서버 stateOf 등)이 '원본 등급 문자열이 있었는데 못 읽은 경우'에만 켜야 한다.
  //   등급이 확정된 장비(노말 0칸 포함)는 기존대로 칸 수·레벨 상한을 강제한다.
  function clampSlots(slots, gradeId, preserveUnknownGrade) {
    var g = gradeById(gradeId)
    if (!g) {
      if (preserveUnknownGrade) return normalizeSlots(slots, F.MAX_SLOTS, 99, false)
      return emptySlots()
    }
    return normalizeSlots(slots, g.slots, g.maxLv, true)
  }

  function usedEnchIds(slots, exceptIndex) {
    var out = []
    var arr = slots || []
    for (var i = 0; i < arr.length; i++) {
      if (i === exceptIndex) continue
      if (arr[i] && arr[i].id) {
        // 후보 비교(enchantCandidates)가 정규화된 id 로 하므로 여기서도 맞춘다
        // ('sharpness' 와 'minecraft:sharpness' 가 중복으로 안 걸리던 문제)
        var key = normEnchId(arr[i].id)
        if (key && out.indexOf(key) < 0) out.push(key)
      }
    }
    return out
  }

  // 아이템 종류에 맞는 인첸트 후보 (다른 칸과 중복 제외)
  //   maxLevelFn(id) 를 주면 레지스트리의 실제 최대 레벨을 씁니다 (없으면 표 값).
  function enchantCandidates(kind, gradeId, usedIds, maxLevelFn) {
    var list = KIND_ENCHANTS[kind] || KIND_ENCHANTS.other
    var usedRaw = usedIds || []
    var used = []
    for (var u = 0; u < usedRaw.length; u++) {
      var uk = normEnchId(usedRaw[u])
      if (uk) used.push(uk)
    }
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
        // 레지스트리 조회가 0 이하/예외면 그 인첸트는 실제로 붙일 수 없는 것이므로
        // 후보에서 뺀다 (예전에는 표 값으로 뽑힌 뒤 저장 단계에서야 실패했다).
        var v = NaN
        try { v = Number(maxLevelFn(id)) } catch (e) { v = NaN }
        if (!(v > 0)) continue
        realMax = isFinite(v) ? Math.min(tableMax, Math.floor(v)) : tableMax
        if (realMax < 1) continue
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
  function round2(n) {
    var v = Number(n)
    return isFinite(v) ? Math.round(v * 100) / 100 : 0
  }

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
  //   분류 단위 레거시 함수 — 도끼의 공격력처럼 아이템 단위 예외는 bonusOfItem 참조.
  function bonusOf(category, enh, slots) {
    var lv = clampInt(enh, 0, F.MAX_ENH)
    var out = { atk: 0, armor: 0, minePct: 0 }
    if (category === 'weapon') out.atk = round2(lv * BONUS.ATK_PER)
    else if (category === 'armor') out.armor = round2(lv * BONUS.ARMOR_PER)
    else if (category === 'tool') out.minePct = round2(lv * BONUS.MINE_PER * 100)
    return out
  }

  // 아이템 단위 보너스 정책 (표시 = 실제 적용의 단일 기준)
  //   방패       : 방어력 — 오프핸드(또는 메인핸드) 장착 시 적용해야 한다 (서버 gearBonus)
  //   활 · 석궁  : 공격력 — 근접 공격력 속성이 아니라 발사한 투사체 피해에 적용해야 한다
  //   도끼       : 채굴 속도 + 공격력 이중 보너스 (무기 겸 도구)
  //   그 외 무기/도구: 메인핸드, 방어구: 착용 시
  // 반환 { atk, armor, minePct, cat, kind, applies, ranged }
  //   applies: 'mainhand' | 'worn' | 'offhand_or_mainhand' | 'projectile' | ''
  function bonusOfItem(itemId, enh, slots) {
    var cat = categoryOf(itemId)
    var kind = itemKindOf(itemId)
    var b = bonusOf(cat, enh, slots)
    var out = {
      atk: b.atk, armor: b.armor, minePct: b.minePct,
      cat: cat, kind: kind, applies: '', ranged: false
    }
    if (kind === 'axe') {
      out.atk = round2(clampInt(enh, 0, F.MAX_ENH) * BONUS.ATK_PER)
      out.applies = 'mainhand'
    } else if (kind === 'bow' || kind === 'crossbow') {
      out.ranged = true
      out.applies = 'projectile'
    } else if (kind === 'shield') {
      out.applies = 'offhand_or_mainhand'
    } else if (cat === 'weapon' || cat === 'tool') {
      out.applies = 'mainhand'
    } else if (cat === 'armor') {
      out.applies = 'worn'
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 장비 목록 직렬화
  //   key|itemId|enh|lock|seal1|seal2|cat|grade|seal3|seal4|seal5|seal6|dmg|maxDmg|count
  //   (칸 값은 'id@lv', 빈 칸은 빈 문자열 · dmg/maxDmg 는 v10, count 는 v14 에서 뒤에 붙였다.
  //    옛 7/8/12/14칸 문자열도 그대로 읽히며 count 가 없으면 1개로 본다)
  //   count: 스택 수량. 2개 이상인 스택을 강화하면 전체가 한 번에 강화/파괴되므로
  //          서버는 count 를 실어 보내고, 강화·각인·감정·수리 전에 1개로 나누거나 거절해야 한다.
  // ══════════════════════════════════════════════════════════════
  function cleanField(v) {
    // 구분자(| 줄바꿈)가 섞이면 뒤 칸이 전부 밀려 데이터가 깨진다
    return String(v === undefined || v === null ? '' : v).replace(/[|\r\n\t]/g, '')
  }

  function stackCountOf(it) {
    if (!it) return 1
    return clampInt(it.count, 1, 9999)
  }

  function encodeItems(list) {
    var out = []
    var arr = list || []
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i]
      if (!it || !it.itemId) continue
      var slots = it.slots || []
      var cat = (it.cat === 'weapon' || it.cat === 'armor' || it.cat === 'tool')
        ? it.cat : categoryOf(it.itemId)
      var fields = [
        cleanField(it.key),
        cleanField(it.itemId),
        String(clampInt(it.enh, 0, F.MAX_ENH)),
        it.lock ? '1' : '0',
        slotText(slots[0]),
        slotText(slots[1]),
        cat,
        gradeIdOf(it.grade)
      ]
      for (var s = 2; s < F.MAX_SLOTS; s++) fields.push(slotText(slots[s]))
      fields.push(String(clampInt(it.dmg, 0, 99999)))
      fields.push(String(clampInt(it.maxDmg, 0, 99999)))
      fields.push(String(stackCountOf(it)))
      out.push(fields.join('|'))
    }
    return out.join('\n')
  }

  function decodeItems(text) {
    var out = []
    var lines = String(text === undefined || text === null ? '' : text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).replace(/\r$/, '')
      if (!line) continue
      var p = line.split('|')
      if (p.length < 7) continue
      var key = String(p[0] || '').trim()
      var itemId = String(p[1] || '').trim()
      if (!key || !itemId) continue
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
      // 등급이 확정된 장비는 칸 수·레벨 상한·중복을 정리해 표시=실제로 맞추고,
      // 등급을 모르는 옛 패킷은 각인을 지우지 않고 보존한다.
      slots = clampSlots(slots, grade, true)
      var maxDmg = 0
      var dmg = 0
      if (p.length >= 14) {
        maxDmg = clampInt(p[13], 0, 99999)
        dmg = clampInt(p[12], 0, maxDmg > 0 ? maxDmg : 99999)
      }
      var cat = String(p[6] || '').trim()
      if (cat !== 'weapon' && cat !== 'armor' && cat !== 'tool') cat = categoryOf(itemId)
      out.push({
        key: key,
        itemId: itemId,
        enh: clampInt(p[2], 0, F.MAX_ENH),
        lock: p[3] === '1' || p[3] === 'true',
        slots: slots,
        grade: grade,
        cat: cat,
        dmg: dmg,
        maxDmg: maxDmg,
        count: p.length >= 15 ? clampInt(p[14], 1, 9999) : 1
      })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 문구
  // ══════════════════════════════════════════════════════════════
  function goldText(n) {
    var raw = Number(n)
    var v = isFinite(raw) ? Math.floor(raw) : 0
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
    var s = String(name === undefined || name === null ? '' : name).trim().toLowerCase()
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
    var c = cost || {}
    var parts = []
    if (Number(c.gold) > 0) parts.push(goldText(c.gold) + '원')
    if (Number(c.stones) > 0) parts.push('강화석 ' + Math.floor(Number(c.stones)))
    if (Number(c.crystals) > 0) parts.push('마력 결정 ' + Math.floor(Number(c.crystals)))
    if (Number(c.xp) > 0) parts.push('경험치 ' + Math.floor(Number(c.xp)))
    return parts.join(' · ')
  }

  function oddsText(o) {
    var v = o || {}
    var succ = isFinite(Number(v.succ)) ? Number(v.succ) : 0
    var stay = isFinite(Number(v.stay)) ? Number(v.stay) : 0
    var down = isFinite(Number(v.down)) ? Number(v.down) : 0
    var destroy = isFinite(Number(v.destroy)) ? Number(v.destroy) : 0
    return '성공 ' + succ + '% · 유지 ' + stay + '%' +
      (down > 0 ? (' · 하락 ' + down + '%') : '') +
      (destroy > 0 ? (' · 파괴 ' + destroy + '%') : '')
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
  //   ⚠ global 의 '키' 는 startup 스크립트에서만 만들 수 있다 (KubeJS 1.21 규칙).
  //      서버/클라 스크립트에서 `global.ForgeCore = {...}` 처럼 키를 새로 넣으면
  //      "'global' cannot be assigned to in client or server scripts" 로 스크립트 로드가 죽는다.
  //      그래서 키는 여기(startup)에서 빈 객체로 만들어 두고,
  //      Forge_Server_v8.js 가 그 객체의 '속성' 을 채운다(속성 변경은 서버에서도 허용).
  // ══════════════════════════════════════════════════════════════
  global.ForgeCore = {}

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
    isMaxLevel: isMaxLevel,
    canProtect: canProtect,
    canLuck: canLuck,
    effectiveCatalysts: effectiveCatalysts,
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
    slotLvCap: slotLvCap,
    parseSlotText: parseSlotText,
    slotsToText: slotsToText,
    slotsFromText: slotsFromText,
    encodeSlots: encodeSlots,
    decodeSlots: decodeSlots,
    normalizeSlots: normalizeSlots,
    clampSlots: clampSlots,
    usedEnchIds: usedEnchIds,
    enchantCandidates: enchantCandidates,
    rollEnchant: rollEnchant,
    bonusOf: bonusOf,
    bonusOfItem: bonusOfItem,
    round2: round2,
    stackCountOf: stackCountOf,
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
    var createErr = null
    try { b = event.create(id) } catch (e) { b = null; createErr = e }
    if (!b) {
      console.error('[Forge] 아이템 등록 실패: kubejs:' + id + ' — ' + createErr)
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
      registerItem(event, 'protect_stone', '파괴 방지석', 'RARE', '강화 한 번 동안 파괴 확률을 0%로 만듭니다. +6강부터 사용됩니다.')
      registerItem(event, 'down_protect', '하락 방지권', 'RARE', '강화 한 번 동안 하락 확률을 0%로 만듭니다. +3강부터 사용됩니다.')
      registerItem(event, 'luck_gem', '성공률 보석', 'RARE', '강화 한 번 동안 성공 확률을 +10%p 올립니다.')
      registerItem(event, 'magic_crystal', '마력 결정', 'RARE', '마법부여대 마력 각인에 쓰는 결정.')
    })
  } catch (eReg) {
    console.error('[Forge] 커스텀 재료 아이템 등록 실패: ' + eReg)
  }
})()
