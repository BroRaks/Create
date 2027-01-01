// kubejs/startup_scripts/RpgGearStats_Shared_v1.js
// ⚔️ RRPG 장비 공격력·방어력 분리 계산 — 공용 정의 (v2 · 2026-12-22)
//
//   사용자 요청: "생활에서 바닐라 무기 방어구 공격력 방어력은 그냥두고
//                RRPG에서는 따로 계산하게 만들어줘"
//                "바닐라 무기 검은 만들기쉬우니까 RRPG에서는 약해야해"
//                "그리고 rrpg에서는 렙제도 달아"
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · 생활 월드(및 RRPG 밖 모든 차원)는 아무것도 바꾸지 않는다.
//     바닐라 무기·방어구의 공격력·방어력·방어강도·넉백 저항은 바닐라 그대로다.
//     RRPG 레벨 제한도 RRPG 차원에서만 적용한다.
//   · RRPG 차원(kubejs:rrpg)에서는 장비의 바닐라 기본 공격력·방어력을 그대로 쓰지 않고
//     아래 RRPG 전용 공식으로 다시 계산한 값만 전투에 반영한다.
//
// ── RRPG 공격력 (무기) ───────────────────────────────────────────
//   · 바닐라 검 6종(제작이 쉬운 기본 무기): 아래 VANILLA_RRPG_ATK 고정 표를 쓴다
//       나무검 1.5 · 돌검 2.0 · 금검 2.0 · 철검 2.5 · 다이아검 3.0 · 네더라이트검 3.5
//     → 커스텀/드랍 RPG 무기(atk 표 값)보다 항상 약해서 바닐라 검 < RPG 무기 서열이 된다
//   · 바닐라 삼지창: 근접·원거리 모두 3.5 (원거리 기본치와 같은 값)
//   · 바닐라 철퇴(mace): 시련의 방에서만 얻는 비제작 무기(Lv.10 전사 전용)라
//     하향하지 않고 기존 공식(총 공격력 6 → 5.0)을 유지한다 — 제작이 쉬운 검·활과 다르다
//   · 그 밖의 일반 무기(모드 무기):  RRPG 공격력 = 1 + (바닐라 총 공격력 − 1) × 0.8
//     (플레이어 기본 1은 남기고, 무기가 더하던 몫만 0.8배로 환산한다)
//   · 커스텀 RPG 무기(RpgCustomWeapons):  표에 적은 atk 값을 그대로 RRPG 공격력으로 쓴다
//       예) 서풍의 단검 4.5 · 제사의 춤검 9.4 · 아모스의 황혼궁 8.0
//   · 도구(곡괭이·도끼·삽·괭이):  RRPG 공격력 1.0 (RRPG 도구 전투 피해 1 제한과 같음)
//   · 그 밖의 아이템·빈손:  1.0
//   · 기존 RRPG 보정(힘 스탯 ×0.4 · 직업 무기 보너스 + 레벨 곡선 · 장신구 · 물약 · 강화)은
//     지금처럼 그 위에 더해진다. 바뀌는 것은 '무기가 바닐라로 더하던 몫'뿐이다.
//
// ── RRPG 원거리 공격력 (활·석궁·삼지창·궁수 무기) ──────────────────
//   · 활(바닐라) 2.0 · 석궁 2.5 · 삼지창 3.5 · 커스텀 활은 표의 atk 그대로
//   · 모드 원거리 무기는 바닐라 공격력이 있으면 1 + (바닐라 − 1)×0.8, 없으면 4.0
//   · RRPG 투사체 피해 = (현재 RRPG 공격력 − 무기 몫) + RRPG 원거리 기본치
//     → 힘·직업·장신구·물약·강화 보정은 그대로 얹히고, 무기 몫만 원거리 기본치로 바뀐다.
//
// ── RRPG 레벨 제한 (바닐라 장비) ─────────────────────────────────
//   · RRPG 차원에서만 적용. 생활 월드·다른 차원에서는 제한 없음(바닐라 그대로).
//   · 바닐라 검:   나무 1 · 돌 2 · 금 3 · 철 5 · 다이아 10 · 네더라이트 15
//     바닐라 원거리: 활 1 · 석궁 5 · 삼지창 12 · 철퇴 10 (초원 Lv.1~4 성장 동선)
//   · 바닐라 방어구(세트): 가죽 1 · 사슬/금 3 · 철/거북 등딱지 5 · 다이아 10 · 네더라이트 15
//   · 커스텀/모드 무기 166종의 기존 제한(RpgWeapon.REQ_LEVEL)은 그대로 둔다.
//     RpgWeapon.reqLevelOf 는 이 표(VANILLA_WEAPON_REQ_LEVEL)를 먼저 읽어 같은 값을 쓴다.
//   · 레벨이 부족하면: 바닐라 무기는 공격·원거리 발사·피해 차단 + 안내, 바닐라 방어구는
//     그 부위의 방어력·방어강도(→ 넉백 저항)를 0으로 계산 + 안내. 아이템은 그대로 둔다.
//
// ── RRPG 방어력 (방어구) ─────────────────────────────────────────
//   · 2027-01-01 방어 공식 개편 — 피해 감소 = RRPG 방어력 / (RRPG 방어력 + 50), 최대 75%.
//     (기존 def/(def+25) → def/(def+50), K=50. 같은 방어 수치의 경감률이 절반 수준이 된다)
//     RRPG 몹·보스도 같은 곡선(damageReduction)을 쓴다 — 상대 피해가 커져도 경감률이 일정하다.
//   · 직업 전용 방어구(RpgJob):
//       해당 직업이 RRPG에서 입을 때만 직업별 목표 방어력
//       2027-01-01 7단계 체계 — 필요 레벨 Lv.5 / 10 / 15 / 20 / 25 / 30 (부위별 투구·갑옷·바지·신발):
//         Lv.5  전사 [3,5,4,2]=14 · 도적 [2,3,3,1]=9  · 궁수 [2,4,3,2]=11 · 법사 [1,3,2,1]=7
//         Lv.10 전사 [5,8,6,4]=23 · 도적 [3,6,4,3]=16 · 궁수 [4,6,5,3]=18 · 법사 [3,5,3,2]=13
//         Lv.15 전사 [7,11,9,6]=33 · 도적 [5,8,6,4]=23 · 궁수 [6,9,7,5]=27 · 법사 [4,7,5,4]=20
//         Lv.20 전사 [10,15,12,8]=45 · 도적 [7,11,8,6]=32 · 궁수 [8,12,10,7]=37 · 법사 [6,10,7,5]=28
//         Lv.25 전사 [13,19,16,11]=59 · 도적 [9,14,11,8]=42 · 궁수 [10,16,13,9]=48 · 법사 [8,13,10,7]=38  (2027-01-01 추가)
//         Lv.30 전사 [16,24,20,14]=74 · 도적 [12,18,14,10]=54 · 궁수 [13,20,16,11]=60 · 법사 [10,16,13,9]=48  (2027-01-01 추가)
//       다른 직업·무직이 입으면 0 (기존 규칙과 같음). 각 세트는 레벨 미달(level 인자)도 0.
//   · Lv.1 공용 방어구(kubejs:lv1_common_*, 2026-12-30 — "1렙은 공용으로"):
//       전 직업·무직 공용 · 필요 레벨 Lv.1 · 부위별 [1,2,1,1] 합계 5 (9.1%). 직업 제한이 없어 RpgJob.gearOf 에는 잡히지 않고
//       아래 표(commonArmorOf — RpgJob_Shared.LV1_COMMON 이 원본)로 바닐라 철·다이아·네더라이트 방어구와 같은 길을 탄다.
//       레벨 미달(Lv.0)이면 0 + 안내. 생활 월드에서는 바닐라 가죽 방어구 그대로다.
//   · 바닐라 철·다이아·네더라이트 방어구 (2026-12-23 추가 → 2027-01-01 K=50 비례 2배):
//       투구·갑옷·바지·신발 구분 없이 부위당 철 2 · 다이아 4 · 네더라이트 6 (기존 1/2/3 → 2/4/6)
//       4부위 풀세트 합계: 철 8 (13.8%) · 다이아 16 (24.2%) · 네더라이트 24 (32.4%)
//       RRPG 차원에서만 적용하고, 레벨 미달(철 Lv.5 · 다이아 Lv.10 · 네더라이트 Lv.15)인
//       부위는 기존처럼 0으로 계산한다. 생활 월드는 바닐라 방어력 그대로.
//   · 그 외 바닐라·모드 방어구(가죽·사슬·금·거북 등딱지 등)는 RRPG에서 외형만 — 방어력 0.
//       그 갑옷에 붙은 강화 방어력도 함께 0으로 계산한다 (직업 갑옷 강화만 유효).
//   · 물약 방어력(+8, 수호의 비약)·장신구·강화(단계당 +1.0) 등 갑옷이 아닌 출처의 ARMOR 보너스는 합산된다.
//   · 피해 감소 = RRPG 방어력 / (RRPG 방어력 + 50), 최대 75% (고방어력 클램프)
//       0 → 0% · 5 → 9.1% · 14 → 21.9% · 23 → 31.5% · 33 → 39.8% · 45 → 47.4% · 50 → 50% · 150 → 75%
//     RRPG 방어력이 0이면 감소 없음, 음수는 0으로 본다. 피해는 최소 0.1 밑으로 내려가지 않는다.
//   · 넉백 저항 = min(0.5, RRPG 방어력 × 0.01)  (방어구의 바닐라 넉백 저항은 대체)
//   · 바닐라 방어력·방어강도 속성은 RRPG에서 0으로 막아 바닐라 경감 공식이 두 번 걸리지 않게 한다.
//   · RRPG 몹·보스(2027-01-01) — 바닐라 ARMOR 경감은 큰 타격에서 효율이 떨어지므로, 몹·보스의 RRPG 방어력은
//       ARMOR_TOUGHNESS 속성(바닐라 ARMOR 는 0)에 저장하고 같은 damageReduction(def) 곡선을 적용한다.
//       (RpgGearStats_Server 의 LivingDamageEvent$Pre LOWEST 훅 · RRPG 차원/보스 차원에서만)
//
//   채널: rpg:gear (서버 → 클라 플레이어 RRPG 장비 수치)
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0.
global.RpgGearStats = (function () {
  var VERSION = 6
  var DIM = 'kubejs:rrpg'
  var COMMON_ARMOR_TIER = 'lv1'
  var CH_SYNC = 'rpg:gear'

  var ATK_SCALE = 0.8          // 모드 일반 무기 바닐라 공격력을 RRPG로 옮기는 배율
  var ARMOR_TO_DEF = 1.0       // 바닐라 방어력 → RRPG 방어력
  var TOUGHNESS_TO_DEF = 0.5   // 바닐라 방어강도 → RRPG 방어력
  var DR_K = 50                // RRPG 피해 감소 곡선: def / (def + 50) — 플레이어·몹·보스 공용 (2027-01-01)
  var DR_MAX = 0.75            // 최대 피해 감소 75%
  var MIN_DAMAGE = 0.1         // 방어 경감 뒤 최소 피해
  var KB_PER_DEF = 0.01        // RRPG 넉백 저항 = def × 0.01
  var KB_MAX = 0.5
  var LEATHER_BASE = [1, 3, 2, 1]

  // 바닐라 무기 총 공격력(플레이어 기본 1 포함) — 아이템 속성을 못 읽을 때 쓰는 대체 표.
  var VANILLA_WEAPON_TOTAL = {
    'minecraft:wooden_sword': 4, 'minecraft:stone_sword': 5, 'minecraft:iron_sword': 6,
    'minecraft:golden_sword': 6, 'minecraft:diamond_sword': 7, 'minecraft:netherite_sword': 8,
    'minecraft:wooden_axe': 7, 'minecraft:stone_axe': 9, 'minecraft:iron_axe': 9,
    'minecraft:golden_axe': 9, 'minecraft:diamond_axe': 9, 'minecraft:netherite_axe': 10,
    'minecraft:wooden_pickaxe': 2, 'minecraft:stone_pickaxe': 3, 'minecraft:iron_pickaxe': 4,
    'minecraft:golden_pickaxe': 4, 'minecraft:diamond_pickaxe': 5, 'minecraft:netherite_pickaxe': 6,
    'minecraft:wooden_shovel': 2.5, 'minecraft:stone_shovel': 3.5, 'minecraft:iron_shovel': 4.5,
    'minecraft:golden_shovel': 4.5, 'minecraft:diamond_shovel': 5.5, 'minecraft:netherite_shovel': 6.5,
    'minecraft:wooden_hoe': 1, 'minecraft:stone_hoe': 1, 'minecraft:iron_hoe': 1,
    'minecraft:golden_hoe': 1, 'minecraft:diamond_hoe': 1, 'minecraft:netherite_hoe': 1,
    'minecraft:trident': 9, 'minecraft:mace': 6, 'minecraft:bow': 1, 'minecraft:crossbow': 1
  }

  // 바닐라 방어구 — 방어력(a) · 방어강도(t) · 넉백 저항(k) · 부위(s: 1 머리 2 가슴 3 다리 4 발)
  var VANILLA_ARMOR = {
    'minecraft:leather_helmet': { a: 1, t: 0, k: 0, s: 1 },
    'minecraft:leather_chestplate': { a: 3, t: 0, k: 0, s: 2 },
    'minecraft:leather_leggings': { a: 2, t: 0, k: 0, s: 3 },
    'minecraft:leather_boots': { a: 1, t: 0, k: 0, s: 4 },
    'minecraft:chainmail_helmet': { a: 2, t: 0, k: 0, s: 1 },
    'minecraft:chainmail_chestplate': { a: 5, t: 0, k: 0, s: 2 },
    'minecraft:chainmail_leggings': { a: 4, t: 0, k: 0, s: 3 },
    'minecraft:chainmail_boots': { a: 1, t: 0, k: 0, s: 4 },
    'minecraft:iron_helmet': { a: 2, t: 0, k: 0, s: 1 },
    'minecraft:iron_chestplate': { a: 6, t: 0, k: 0, s: 2 },
    'minecraft:iron_leggings': { a: 5, t: 0, k: 0, s: 3 },
    'minecraft:iron_boots': { a: 2, t: 0, k: 0, s: 4 },
    'minecraft:golden_helmet': { a: 2, t: 0, k: 0, s: 1 },
    'minecraft:golden_chestplate': { a: 5, t: 0, k: 0, s: 2 },
    'minecraft:golden_leggings': { a: 3, t: 0, k: 0, s: 3 },
    'minecraft:golden_boots': { a: 1, t: 0, k: 0, s: 4 },
    'minecraft:diamond_helmet': { a: 3, t: 2, k: 0, s: 1 },
    'minecraft:diamond_chestplate': { a: 8, t: 2, k: 0, s: 2 },
    'minecraft:diamond_leggings': { a: 6, t: 2, k: 0, s: 3 },
    'minecraft:diamond_boots': { a: 3, t: 2, k: 0, s: 4 },
    'minecraft:netherite_helmet': { a: 3, t: 3, k: 0.1, s: 1 },
    'minecraft:netherite_chestplate': { a: 8, t: 3, k: 0.1, s: 2 },
    'minecraft:netherite_leggings': { a: 6, t: 3, k: 0.1, s: 3 },
    'minecraft:netherite_boots': { a: 3, t: 3, k: 0.1, s: 4 },
    'minecraft:turtle_helmet': { a: 2, t: 0, k: 0, s: 1 },
    'minecraft:elytra': { a: 0, t: 0, k: 0, s: 2 }
  }

  // 바닐라 무기 RRPG 전용 고정 공격력 (2026-12-22 하향)
  //   "바닐라 무기 검은 만들기쉬우니까 RRPG에서는 약해야해"
  //   · 검 6종은 제작이 쉬운 입문 무기라 커스텀/드랍 RPG 무기(atk 4.5~)보다 항상 약하게 둔다.
  //   · 삼지창은 근접·원거리 모두 3.5 (아래 RANGED_BASE 와 같은 값).
  //   · 철퇴(mace)는 시련의 방 전리품(브리즈 막대 + 무거운 핵)이라 제외 — 기존 공식 5.0 유지.
  var VANILLA_RRPG_ATK = {
    'minecraft:wooden_sword': 1.5,
    'minecraft:stone_sword': 2.0,
    'minecraft:golden_sword': 2.0,
    'minecraft:iron_sword': 2.5,
    'minecraft:diamond_sword': 3.0,
    'minecraft:netherite_sword': 3.5,
    'minecraft:trident': 3.5
  }

  // 직업 Lv.1 기본 무기(RpgJob_Shared 등록)의 RRPG 공격력 — 2026-12-24 단일 기준.
  //   아이템 바닐라 속성 총합도 이 값으로 맞춘다(attackDamageBaseline = 값 − 3).
  //   · 전사 검: 바닐라 4 → RRPG 3.4 (1 + (4−1)×0.8)
  //   · 도적 단검: 2026-12-26 형락님 지정 — Epic Fight 나무단검 기반 · 공격력 2.0 · 공격속도 2.5 · 최대타격(max_strikes) 1
  //   · 법사 지팡이: 기본 아이템(공격 모디파이어 없음) = 1.0
  //   표에 두어 클라 툴팁이 속성 측정 실패로 1.0 을 보여 주던 어긋남을 막는다.
  //   ※ 2026-12-24 구형 2D 무기 삭제 — shaman_talisman(옛 도사 부적검) · mycelia_halberd(균사왕 도끼창) 항목 제거.
  var JOB_WEAPON_ATK = {
    'kubejs:warrior_sword': 3.4,
    'kubejs:rogue_dagger': 2.0,
    'kubejs:mage_staff': 1.0,
    // 2026-12-24 궁수 기본 활(kubejs:archer_bow) — 근접 몫은 바닐라 활과 같은 1.0,
    //   원거리 기본치는 아래 RANGED_BASE 2.0 (바닐라 활과 동일)
    'kubejs:archer_bow': 1.0
  }

  // 초보자 공용 무기(RRPG 첫 입장 1회 지급 · 전 직업·무직 공용 · 필요 레벨 Lv.0)의 RRPG 공격력 — 2026-12-24
  //   · kubejs:novice_wooden_sword 「초보자의 나무검」 한손검 — RRPG 공격력 2.2
  //     (바닐라 나무검 1.5 · 돌검 2.0 보다 조금 낫고, 철검 2.5 · 직업 기본 무기 2.6~3.4 보다 약한 초반 균형)
  //   · 1구역 초원(Lv.1~4) 몹을 무리 없이 잡는 수치 · 직업 보정(weaponBonus)은 직업 무기가 아니므로 붙지 않는다.
  var COMMON_WEAPON_ATK = {
    'kubejs:novice_wooden_sword': 2.2
  }

  // 직업 Lv.1 기본 무기의 공격 속도(총합 · 플레이어 기본 4 포함)
  //   2026-12-24 공격 속도 밸런스: 무기군별 목표 구간(회/초)에 맞춰 조정 — 아래 ATTACK_CLASS_BANDS
  //     전사 검(대검) 0.9회/초(1150ms) · 도적 단검 2.5(400ms, 2026-12-26 지정) · 법사 지팡이 1.4(750ms)
  var JOB_WEAPON_SPEED = {
    'kubejs:warrior_sword': 0.9,
    'kubejs:rogue_dagger': 2.5,
    'kubejs:mage_staff': 1.4,
    // 궁수 기본 활 — RRPG 연사 간격은 RpgBowSpeed 표(500ms · 표준 활)가 정한다. 여기 값은 바닐라 활과 같은 4.0
    'kubejs:archer_bow': 4.0
  }

  // 초보자 공용 무기의 공격 속도(총합 · 플레이어 기본 4 포함) — 한손검 구간(1.5~1.7회/초)의 1.6
  var COMMON_WEAPON_SPEED = {
    'kubejs:novice_wooden_sword': 1.6
  }

  // 바닐라 무기·도구 공격 속도(총합 · 플레이어 기본 4 포함) — 툴팁 상단 표 '공격 속도'
  var VANILLA_ATTACK_SPEED = {
    'minecraft:wooden_sword': 1.6, 'minecraft:stone_sword': 1.6, 'minecraft:iron_sword': 1.6,
    'minecraft:golden_sword': 1.6, 'minecraft:diamond_sword': 1.6, 'minecraft:netherite_sword': 1.6,
    'minecraft:wooden_axe': 0.8, 'minecraft:stone_axe': 0.8, 'minecraft:iron_axe': 0.9,
    'minecraft:golden_axe': 1.0, 'minecraft:diamond_axe': 1.0, 'minecraft:netherite_axe': 1.0,
    'minecraft:wooden_pickaxe': 1.2, 'minecraft:stone_pickaxe': 1.2, 'minecraft:iron_pickaxe': 1.2,
    'minecraft:golden_pickaxe': 1.2, 'minecraft:diamond_pickaxe': 1.2, 'minecraft:netherite_pickaxe': 1.2,
    'minecraft:wooden_shovel': 1.0, 'minecraft:stone_shovel': 1.0, 'minecraft:iron_shovel': 1.0,
    'minecraft:golden_shovel': 1.0, 'minecraft:diamond_shovel': 1.0, 'minecraft:netherite_shovel': 1.0,
    'minecraft:wooden_hoe': 1.0, 'minecraft:stone_hoe': 2.0, 'minecraft:iron_hoe': 3.0,
    'minecraft:golden_hoe': 1.0, 'minecraft:diamond_hoe': 4.0, 'minecraft:netherite_hoe': 4.0,
    'minecraft:trident': 1.25, 'minecraft:mace': 1.0,
    'minecraft:bow': 4.0, 'minecraft:crossbow': 4.0
  }

  // ── 무기군별 공격 속도 목표 구간 (2026-12-24 공속 밸런스 · 형락님 지정) ──────────
  //   [최소, 최대] 회/초 — 툴팁에 표기되는 attack_speed(RpgGearStats.attackSpeedOf)와 쿨다운(1000/attackSpeed ms)이 1:1
  //   · 단검/쌍도 2.0~2.5회/초 (400~500ms) — 빠른 연타 (상한 2.5 = 도적 단검 지정값)
  //   · 한손검     1.5~1.7회/초 (590~670ms) — 표준 균형  (바닐라 검 6종·부적검·검방)
  //   · 창/도끼창  1.2~1.4회/초 (710~830ms) — 긴 리치
  //   · 지팡이     1.3~1.5회/초 (670~770ms) — 마법 궤적
  //   · 둔기/망치  0.95~1.1회/초 (910~1050ms) — 묵직한 타격
  //   · 대검       0.80~0.95회/초 (1050~1250ms) — 넓은 범위·압도적 한 방 (kubejs:warrior_sword)
  var ATTACK_CLASS_BANDS = {
    dagger: [2.0, 2.5],
    sword: [1.5, 1.7],
    spear: [1.2, 1.4],
    staff: [1.3, 1.5],
    mace: [0.95, 1.1],
    greatsword: [0.80, 0.95]
  }
  var ATTACK_TICK_MS = 50
  var ATTACK_INTERVAL_FALLBACK_MS = 650

  // 아이템 ID → 근접 무기군 키 (대검·한손검·단검·창·둔기·지팡이 · RpgWeaponFx_Server.cmWeaponClass 와 같은 규칙)
  function attackClassOf(itemId) {
    var id = normId(itemId).toLowerCase()
    if (!id) return ''
    if (id === 'kubejs:warrior_sword') return 'greatsword'
    if (id === 'kubejs:rogue_dagger') return 'dagger'
    if (id === 'kubejs:mage_staff') return 'staff'
    if (id === 'kubejs:novice_wooden_sword') return 'sword'
    if (id === 'minecraft:mace') return 'mace'
    if (id === 'minecraft:trident') return 'spear'
    if (id.indexOf('minecraft:') === 0) {
      var vp = id.substring('minecraft:'.length)
      if (vp === 'shield') return 'sword'
      if (vp.substring(vp.length - 6) === '_sword') return 'sword'
      if (vp === 'bow' || vp === 'crossbow') return ''
      return ''
    }
    var cw = customWeaponOf(id)
    if (cw) {
      var kind = String(cw.kind || '')
      if (kind === 'dagger') return 'dagger'
      if (kind === 'talisman') return 'sword'
      if (kind === 'staff' || kind === 'tome' || kind === 'charm' || kind === 'fan' || kind === 'beads' || kind === 'bell' || kind === 'rod' || kind === 'gohei') return 'staff'
      // 2027-01-01 신규 무기 19종 — 무기군 → 공속 구간 키 (sword 1.5~1.7 · greatsword 0.80~0.95 · spear 1.2~1.4)
      if (kind === 'sword') return 'sword'
      if (kind === 'greatsword' || kind === 'longsword' || kind === 'tachi') return 'greatsword'
      if (kind === 'spear') return 'spear'
    }
    return ''
  }

  // 근접 평타 쿨다운(ms) — 툴팁 공격 속도(attackSpeedOf)와 1:1 · 1000 / attackSpeed 를 50ms(1틱) 경계로 올림.
  //   바닐라 공격 충전(20/attackSpeed 틱)과 같은 틱에 맞춰지므로 쿨다운이 차는 순간 항상 100% 풀 피해가 들어간다.
  function attackIntervalMs(itemId, measuredSpeed) {
    var sp = attackSpeedOf(itemId, measuredSpeed)
    if (!(sp > 0)) return 0
    return Math.ceil((1000 / sp) / ATTACK_TICK_MS) * ATTACK_TICK_MS
  }

  // 초당 실효 공격 횟수(쿨다운 기준) — QA·밸런스 표용
  function attackRateOf(itemId, measuredSpeed) {
    var ms = attackIntervalMs(itemId, measuredSpeed)
    if (!(ms > 0)) return 0
    return Math.round((1000 / ms) * 100) / 100
  }

  // 원거리 무기 RRPG 기본치(플레이어 기본 1 포함) — 바닐라 3종 (2026-12-22 하향)
  var RANGED_BASE = {
    'minecraft:bow': 2.0,
    'kubejs:archer_bow': 2.0,
    'minecraft:crossbow': 2.5,
    'minecraft:trident': 3.5
  }

  // 바닐라 철·다이아·네더라이트 방어구 — RRPG 부위당 방어력 (2026-12-23 → 2027-01-01 K=50 비례 2배)
  //   "철 1 / 다이아 2 / 네더 3 / 이렇게 방어구 부위당 방어력주자" → K=50 에서 같은 체감이 되도록 2배(2/4/6).
  //   투구·갑옷·바지·신발 구분 없이 같은 값. 4부위 합계 철 8 · 다이아 16 · 네더라이트 24 (13.8% / 24.2% / 32.4%).
  //   직업 방어구 Lv.20(전사 45 … 법사 28)보다 분명히 낮게 유지한다.
  //   그 외 바닐라·모드 방어구는 표에 없으므로 0(외형만)이다.
  var VANILLA_RRPG_ARMOR = {
    'minecraft:iron_helmet': 2, 'minecraft:iron_chestplate': 2,
    'minecraft:iron_leggings': 2, 'minecraft:iron_boots': 2,
    'minecraft:diamond_helmet': 4, 'minecraft:diamond_chestplate': 4,
    'minecraft:diamond_leggings': 4, 'minecraft:diamond_boots': 4,
    'minecraft:netherite_helmet': 6, 'minecraft:netherite_chestplate': 6,
    'minecraft:netherite_leggings': 6, 'minecraft:netherite_boots': 6
  }

  // ── 바닐라 장비 RRPG 레벨 제한 (RRPG 차원 전용) ─────────────────
  //   값이 있는 아이템만 제한 대상. 없는 아이템(도구·커스텀/모드 장비·기타)은 제한 없음.
  //   Lv.1 은 사실상 제한 없음(시작부터 사용 가능)이지만 툴팁에 [필요 레벨 Lv.1] 로 보여 준다.
  var VANILLA_WEAPON_REQ_LEVEL = {
    'minecraft:wooden_sword': 1,
    'minecraft:stone_sword': 2,
    'minecraft:golden_sword': 3,
    'minecraft:iron_sword': 5,
    'minecraft:diamond_sword': 10,
    'minecraft:netherite_sword': 15,
    'minecraft:bow': 1,
    'minecraft:crossbow': 5,
    'minecraft:trident': 12,
    'minecraft:mace': 10
  }
  var VANILLA_ARMOR_REQ_LEVEL = {
    'minecraft:leather_helmet': 1, 'minecraft:leather_chestplate': 1,
    'minecraft:leather_leggings': 1, 'minecraft:leather_boots': 1,
    'minecraft:chainmail_helmet': 3, 'minecraft:chainmail_chestplate': 3,
    'minecraft:chainmail_leggings': 3, 'minecraft:chainmail_boots': 3,
    'minecraft:golden_helmet': 3, 'minecraft:golden_chestplate': 3,
    'minecraft:golden_leggings': 3, 'minecraft:golden_boots': 3,
    'minecraft:iron_helmet': 5, 'minecraft:iron_chestplate': 5,
    'minecraft:iron_leggings': 5, 'minecraft:iron_boots': 5,
    'minecraft:turtle_helmet': 5,
    'minecraft:diamond_helmet': 10, 'minecraft:diamond_chestplate': 10,
    'minecraft:diamond_leggings': 10, 'minecraft:diamond_boots': 10,
    'minecraft:netherite_helmet': 15, 'minecraft:netherite_chestplate': 15,
    'minecraft:netherite_leggings': 15, 'minecraft:netherite_boots': 15
  }
  var RANGED_PARTS = ['bow', 'crossbow', 'trident', 'gun', 'cannon', 'gatling', 'launcher', 'blowgun', 'sling']

  function round1(v) { return Math.round(Number(v) * 10) / 10 }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function round3(v) { return Math.round(Number(v) * 1000) / 1000 }
  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    return String(itemId).trim()
  }
  function customWeaponOf(id) {
    try {
      if (typeof global !== 'undefined' && global && global.RpgCustomWeapons && typeof global.RpgCustomWeapons.weaponOf === 'function') {
        return global.RpgCustomWeapons.weaponOf(id)
      }
    } catch (e) {}
    return null
  }
  function jobGearOf(id) {
    try {
      if (typeof global !== 'undefined' && global && global.RpgJob && typeof global.RpgJob.gearOf === 'function') {
        return global.RpgJob.gearOf(id)
      }
    } catch (e) {}
    return null
  }
  function isToolId(id) {
    try {
      if (typeof global !== 'undefined' && global && global.RpgWeapon && typeof global.RpgWeapon.isToolId === 'function') {
        return !!global.RpgWeapon.isToolId(id)
      }
    } catch (e) {}
    // RpgWeapon 이 아직 없을 때를 위한 최소 판정
    var s = normId(id).toLowerCase()
    if (!s) return false
    var path = s.indexOf(':') >= 0 ? s.substring(s.indexOf(':') + 1) : s
    return path.indexOf('pickaxe') >= 0 || path.indexOf('shovel') >= 0 || path.indexOf('hoe') >= 0 ||
      path === 'axe' || path.substring(path.length - 4) === '_axe'
  }

  // 아이템 ID 만으로 아는 바닐라 총 공격력(플레이어 기본 1 포함). 모르면 1.
  function vanillaWeaponTotalOf(itemId) {
    var id = normId(itemId)
    if (!id) return 1
    var cw = customWeaponOf(id)
    if (cw) {
      var ca = Number(cw.atk)
      return (isFinite(ca) && ca > 1) ? ca : 1
    }
    var ja = JOB_WEAPON_ATK[id]
    if (ja !== undefined) return ja
    var ca = COMMON_WEAPON_ATK[id]
    if (ca !== undefined) return ca
    var v = VANILLA_WEAPON_TOTAL[id]
    return v === undefined ? 1 : v
  }

  // 장비 하나의 공격 속도(총합) — 커스텀 표 → 직업 무기 → 바닐라 표 → 측정값 순.
  // 모르면 0(툴팁에서 그 줄을 숨긴다).
  function attackSpeedOf(itemId, measuredSpeed) {
    var id = normId(itemId)
    if (!id) return 0
    var cw = customWeaponOf(id)
    if (cw) {
      var cs = Number(cw.spd)
      if (isFinite(cs) && cs > 0) return round2(cs)
    }
    var js = JOB_WEAPON_SPEED[id]
    if (js !== undefined) return js
    var cs = COMMON_WEAPON_SPEED[id]
    if (cs !== undefined) return cs
    var vs = VANILLA_ATTACK_SPEED[id]
    if (vs !== undefined) return vs
    var m = Number(measuredSpeed)
    if (isFinite(m) && m > 0) return round2(m)
    return 0
  }

  // 장비의 RRPG 공격력(무기 몫, 플레이어 기본 1 포함).
  // measuredTotal: 서버·클라가 아이템 속성에서 읽은 바닐라 총 공격력(모르면 null).
  function weaponAttack(itemId, measuredTotal) {
    var id = normId(itemId)
    if (!id) return 1
    var cw = customWeaponOf(id)
    if (cw) {
      var ca = Number(cw.atk)
      return (isFinite(ca) && ca > 1) ? round1(ca) : 1
    }
    if (isToolId(id)) return 1
    // 직업 Lv.1 기본 무기 — 측정값과 무관하게 고정값(단일 기준)
    var jobAtk = JOB_WEAPON_ATK[id]
    if (jobAtk !== undefined) return round1(jobAtk)
    // 초보자 공용 무기 — 고정값 (kubejs:novice_wooden_sword 2.2)
    var commonAtk = COMMON_WEAPON_ATK[id]
    if (commonAtk !== undefined) return round1(commonAtk)
    // 바닐라 검·삼지창 고정 하향 표 (측정값과 무관하게 이 값)
    var fixedAtk = VANILLA_RRPG_ATK[id]
    if (fixedAtk !== undefined) return round1(fixedAtk)
    var base = Number(measuredTotal)
    if (!isFinite(base) || base < 1) base = vanillaWeaponTotalOf(id)
    if (!(base > 1)) return 1
    return round1(1 + (base - 1) * ATK_SCALE)
  }

  // 바닐라 레벨 제한 표 조회 — 표에 없으면 0 (제한 대상 아님)
  function vanillaWeaponReqLevelOf(itemId) {
    var id = normId(itemId)
    if (!id) return 0
    var n = VANILLA_WEAPON_REQ_LEVEL[id]
    if (n === undefined) return 0
    return normReqLevel(n)
  }
  function vanillaArmorReqLevelOf(itemId) {
    var id = normId(itemId)
    if (!id) return 0
    var n = VANILLA_ARMOR_REQ_LEVEL[id]
    if (n === undefined) return 0
    return normReqLevel(n)
  }
  // Lv.1 공용 방어구 — RpgJob_Shared.LV1_COMMON 표(gear 4부위 · armor 4값 · reqLevel 1)에서 찾는다. 없으면 null.
  //   startup 로드 순서상 RpgGearStats_Shared 가 먼저 로드되므로 표는 호출 시점에 global.RpgJob 에서 읽는다.
  function commonArmorOf(itemId) {
    var id = normId(itemId)
    if (!id) return null
    try {
      if (typeof global !== 'undefined' && global && global.RpgJob && global.RpgJob.LV1_COMMON) {
        var C1 = global.RpgJob.LV1_COMMON
        var arr = C1.gear || []
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] === id) {
            var d = Number((C1.armor || [])[i])
            var rq = Number(C1.reqLevel)
            return { def: (isFinite(d) && d > 0) ? round2(d) : 0, slot: i + 1, req: (isFinite(rq) && rq > 0) ? Math.floor(rq) : 1 }
          }
        }
      }
    } catch (e) {}
    return null
  }
  function hasCommonArmor(itemId) { return !!commonArmorOf(itemId) }
  function commonArmorReqLevelOf(itemId) {
    var c = commonArmorOf(itemId)
    return c ? normReqLevel(c.req) : 0
  }
  // Lv.1 공용 방어구의 RRPG 부위 방어력 — 필요 레벨 Lv.1 미만(Lv.0)이면 0. level 미지정이면 값 그대로.
  function commonArmorDefenseOf(itemId, level) {
    var c = commonArmorOf(itemId)
    if (!c) return 0
    if (level !== undefined && level !== null) {
      var lv = Number(level)
      if (!isFinite(lv) || lv < 0) lv = 0
      if (lv < Number(c.req)) return 0
    }
    return round2(Number(c.def) || 0)
  }
  // RRPG 방어력 표(바닐라 철·다이아·네더라이트 + Lv.1 공용) 공통 조회
  function hasRrpgTableArmor(itemId) {
    return hasVanillaRrpgArmor(itemId) || hasCommonArmor(itemId)
  }
  function rrpgTableArmorReqLevelOf(itemId) {
    var w = vanillaArmorReqLevelOf(itemId)
    if (w > 0) return w
    return commonArmorReqLevelOf(itemId)
  }
  function rrpgTableArmorDefenseOf(itemId, level) {
    var v = vanillaArmorDefenseOf(itemId, level)
    if (v > 0) return v
    return commonArmorDefenseOf(itemId, level)
  }

  // 바닐라 무기·방어구 어느 쪽이든 필요 레벨(없으면 1)
  function vanillaReqLevelOf(itemId) {
    var w = vanillaWeaponReqLevelOf(itemId)
    if (w > 0) return w
    var a = vanillaArmorReqLevelOf(itemId)
    if (a > 0) return a
    return 1
  }
  function normReqLevel(v) {
    var n = Number(v)
    if (!isFinite(n) || n < 1) n = 1
    if (n > 100) n = 100
    return Math.floor(n)
  }
  // RpgWeapon.levelMessage 와 같은 문구 형식
  function weaponLevelMessage(reqLevel, level) {
    return '§c이 무기는 Lv.' + String(reqLevel) + ' 이상 사용 가능해요 (현재 Lv.' + String(level) + ')'
  }
  function armorLevelMessage(reqLevel, level) {
    return '§c이 방어구는 Lv.' + String(reqLevel) + ' 이상 착용 가능해요 (현재 Lv.' + String(level) + ') · RRPG에선 그 부위 방어 효과가 없어요'
  }

  // 원거리 무기인가 — 커스텀 활 · 바닐라 활/석궁/삼지창 · 모드 발사 무기
  function isRangedId(itemId) {
    var id = normId(itemId)
    if (!id) return false
    var cw = customWeaponOf(id)
    if (cw) return String(cw.kind || '') === 'bow'
    if (RANGED_BASE[id] !== undefined) return true
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1).toLowerCase() : id.toLowerCase()
    for (var i = 0; i < RANGED_PARTS.length; i++) {
      if (path.indexOf(RANGED_PARTS[i]) >= 0) return true
    }
    return false
  }
  // 원거리 무기의 RRPG 기본 공격력(플레이어 기본 1 포함).
  function rangedBaseOf(itemId, measuredTotal) {
    var id = normId(itemId)
    if (!id) return 4.0
    var cw = customWeaponOf(id)
    if (cw) {
      var ca = Number(cw.atk)
      return (isFinite(ca) && ca > 1) ? round1(ca) : 4.0
    }
    var fixed = RANGED_BASE[id]
    if (fixed !== undefined) return fixed
    var base = Number(measuredTotal)
    if (!isFinite(base) || base < 1) base = vanillaWeaponTotalOf(id)
    if (base > 1) return round1(1 + (base - 1) * ATK_SCALE)
    return 4.0
  }

  // 방어구 부위(1 머리 2 가슴 3 다리 4 발) — 방어구가 아니면 0
  function armorSlotOf(itemId) {
    var id = normId(itemId)
    if (!id) return 0
    var gi = jobGearOf(id)
    if (gi && gi.slot >= 1 && gi.slot <= 4) return gi.slot
    var va = VANILLA_ARMOR[id]
    if (va) return va.s
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1).toLowerCase() : id.toLowerCase()
    if (path === 'turtle_helmet' || path.indexOf('helmet') >= 0 || path.indexOf('_hat') >= 0 || path.indexOf('_cap') >= 0 || path.indexOf('mask') >= 0) return 1
    if (path.indexOf('chestplate') >= 0 || path.indexOf('elytra') >= 0 || path.indexOf('_robe') >= 0 || path.indexOf('_tunic') >= 0) return 2
    if (path.indexOf('leggings') >= 0 || path.indexOf('_pants') >= 0) return 3
    if (path.indexOf('boots') >= 0) return 4
    return 0
  }
  // 바닐라 방어구의 원래 수치(아이템 속성을 못 읽을 때 대체). 모르는 모드 방어구는 0.
  function vanillaArmorOf(itemId) {
    var id = normId(itemId)
    if (!id) return { a: 0, t: 0, k: 0, s: 0 }
    var gi = jobGearOf(id)
    if (gi && gi.slot >= 1 && gi.slot <= 4) {
      // 직업 방어구는 가죽 재질([1,3,2,1])로 등록된다
      return { a: LEATHER_BASE[gi.slot - 1] || 0, t: 0, k: 0, s: gi.slot }
    }
    // Lv.1 공용 방어구도 가죽 재질([1,3,2,1])로 등록된다 (2026-12-30)
    var c1 = commonArmorOf(id)
    if (c1) return { a: LEATHER_BASE[c1.slot - 1] || 0, t: 0, k: 0, s: c1.slot }
    var va = VANILLA_ARMOR[id]
    if (va) return { a: va.a, t: va.t, k: va.k, s: va.s }
    return { a: 0, t: 0, k: 0, s: armorSlotOf(id) }
  }

  // 직업 방어구인가 (부위 1~4). 일반·모드 방어구는 false.
  function isJobArmorPiece(itemId) {
    var gi = jobGearOf(normId(itemId))
    return !!(gi && gi.slot >= 1 && gi.slot <= 4)
  }
  // 직업 방어구의 필요 레벨 (2026-12-25 — Lv.20 세트는 20 · 기본 세트/옛 도사는 0=제한 없음)
  function jobArmorReqLevelOf(itemId) {
    var gi = jobGearOf(normId(itemId))
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4)) return 0
    var n = Number(gi.reqLevel)
    return (isFinite(n) && n > 0) ? Math.floor(n) : 0
  }
  // 직업 방어구 부위의 RRPG 목표 방어력 — Lv.20 세트는 armor20, 기본 세트는 job.armor
  function jobArmorValueOf(itemId) {
    var gi = jobGearOf(normId(itemId))
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4)) return 0
    var arr = gi.armor || (gi.job && gi.job.armor) || []
    var v = Number(arr[gi.slot - 1])
    return (isFinite(v) && v > 0) ? round2(v) : 0
  }
  // 직업 방어구인지 — Lv.20 세트(tier lv20) 포함 (Lv.25·Lv.30 은 pieceDefense 가 info.armor 로 그대로 처리)
  function isLv20JobArmor(itemId) {
    var gi = jobGearOf(normId(itemId))
    return !!(gi && gi.slot >= 1 && gi.slot <= 4 && gi.tier === 'lv20')
  }
  // 바닐라 철·다이아·네더라이트 방어구인가 (RRPG 부위당 방어력 표 대상)
  function hasVanillaRrpgArmor(itemId) {
    var id = normId(itemId)
    return !!id && VANILLA_RRPG_ARMOR[id] !== undefined
  }
  // 바닐라 철·다이아·네더라이트 방어구의 RRPG 부위 방어력 — 표에 없으면 0.
  // level 을 넘기면 RRPG 레벨 제한(철 Lv.5 · 다이아 Lv.10 · 네더라이트 Lv.15) 미달 시 0.
  function vanillaArmorDefenseOf(itemId, level) {
    var id = normId(itemId)
    if (!id) return 0
    var d = VANILLA_RRPG_ARMOR[id]
    if (d === undefined) return 0
    if (level !== undefined && level !== null) {
      var lv = Number(level)
      if (!isFinite(lv) || lv < 1) lv = 1
      if (lv < vanillaArmorReqLevelOf(id)) return 0
    }
    return d
  }
  // 방어구 한 부위의 RRPG 방어력 — 직업 갑옷은 직업 일치 시 목표값(job.armor · armor10 · armor15 · armor20 · armor25 · armor30),
  // 바닐라 철·다이아·네더라이트는 부위당 2/4/6 · Lv.1 공용 방어구는 [1,2,1,1] (level 인자가 있으면 레벨 미달 시 0),
  // 그 외 일반·모드 방어구는 0(외형만)이다. rawArmor/rawToughness 는 쓰지 않는다.
  // 2026-12-25: 직업 Lv.20 갑옷은 level 인자가 있고 레벨 < 20 이면 그 부위 0(외형만).
  // 2026-12-30: 직업 Lv.5/10/15/20 갑옷은 각각 필요 레벨 5/10/15/20 미만이면 0 · Lv.1 공용은 Lv.1 미만이면 0.
  function pieceDefense(itemId, rawArmor, rawToughness, jobId, level) {
    var id = normId(itemId)
    if (!id) return 0
    var gi = jobGearOf(id)
    if (gi && gi.slot >= 1 && gi.slot <= 4) {
      if (jobId && gi.job && gi.job.id === String(jobId)) {
        var req = Number(gi.reqLevel)
        if (isFinite(req) && req > 0 && level !== undefined && level !== null) {
          var lv = Number(level)
          if (!isFinite(lv) || lv < 1) lv = 1
          if (lv < req) return 0
        }
        var arr = gi.armor || (gi.job && gi.job.armor) || []
        var ja = Number(arr[gi.slot - 1])
        return (isFinite(ja) && ja > 0) ? round2(ja) : 0
      }
      return 0
    }
    return rrpgTableArmorDefenseOf(id, level)
  }

  // RRPG 방어력 → 피해 감소율 (0 ~ 0.75)
  function damageReduction(defense) {
    var d = Number(defense)
    if (!isFinite(d) || d < 0) d = 0
    if (d > 100000) d = 100000
    var dr = d / (d + DR_K)
    if (dr > DR_MAX) dr = DR_MAX
    if (dr < 0) dr = 0
    return dr
  }
  function defensePct(defense) {
    return Math.round(damageReduction(defense) * 100)
  }
  // 피해에 RRPG 방어력 경감을 적용한 최종 피해
  function applyDefense(damage, defense) {
    var v = Number(damage)
    if (!isFinite(v) || !(v > 0)) return 0
    var dr = damageReduction(defense)
    var out = v * (1 - dr)
    if (out < MIN_DAMAGE) out = Math.min(v, MIN_DAMAGE)
    return round3(out)
  }
  // RRPG 방어력 → 넉백 저항 속성값
  function knockbackOf(defense) {
    var d = Number(defense)
    if (!isFinite(d) || d < 0) d = 0
    var kb = d * KB_PER_DEF
    if (kb > KB_MAX) kb = KB_MAX
    return round2(kb)
  }

  // 클라 다리 그릇 — RpgGearStats_Client_v1.js 가 채운다 (state/attack/defense)
  var cli = {}
  // 서버 다리 그릇 — RpgGearStats_Server_v1.js 가 채운다 (refresh/snapshot/...)
  var srv = {}

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH_SYNC: CH_SYNC,
    ATK_SCALE: ATK_SCALE,
    ARMOR_TO_DEF: ARMOR_TO_DEF,
    TOUGHNESS_TO_DEF: TOUGHNESS_TO_DEF,
    DR_K: DR_K,
    DR_MAX: DR_MAX,
    MIN_DAMAGE: MIN_DAMAGE,
    KB_PER_DEF: KB_PER_DEF,
    KB_MAX: KB_MAX,
    LEATHER_BASE: LEATHER_BASE,
    VANILLA_WEAPON_TOTAL: VANILLA_WEAPON_TOTAL,
    VANILLA_ARMOR: VANILLA_ARMOR,
    VANILLA_RRPG_ATK: VANILLA_RRPG_ATK,
    JOB_WEAPON_ATK: JOB_WEAPON_ATK,
    JOB_WEAPON_SPEED: JOB_WEAPON_SPEED,
    COMMON_WEAPON_ATK: COMMON_WEAPON_ATK,
    COMMON_WEAPON_SPEED: COMMON_WEAPON_SPEED,
    VANILLA_ATTACK_SPEED: VANILLA_ATTACK_SPEED,
    ATTACK_CLASS_BANDS: ATTACK_CLASS_BANDS,
    ATTACK_TICK_MS: ATTACK_TICK_MS,
    ATTACK_INTERVAL_FALLBACK_MS: ATTACK_INTERVAL_FALLBACK_MS,
    attackClassOf: attackClassOf,
    attackIntervalMs: attackIntervalMs,
    attackRateOf: attackRateOf,
    attackSpeedOf: attackSpeedOf,
    RANGED_BASE: RANGED_BASE,
    VANILLA_RRPG_ARMOR: VANILLA_RRPG_ARMOR,
    COMMON_ARMOR_TIER: COMMON_ARMOR_TIER,
    commonArmorOf: commonArmorOf,
    hasCommonArmor: hasCommonArmor,
    commonArmorReqLevelOf: commonArmorReqLevelOf,
    commonArmorDefenseOf: commonArmorDefenseOf,
    hasRrpgTableArmor: hasRrpgTableArmor,
    rrpgTableArmorReqLevelOf: rrpgTableArmorReqLevelOf,
    rrpgTableArmorDefenseOf: rrpgTableArmorDefenseOf,
    VANILLA_WEAPON_REQ_LEVEL: VANILLA_WEAPON_REQ_LEVEL,
    VANILLA_ARMOR_REQ_LEVEL: VANILLA_ARMOR_REQ_LEVEL,
    vanillaWeaponReqLevelOf: vanillaWeaponReqLevelOf,
    vanillaArmorReqLevelOf: vanillaArmorReqLevelOf,
    vanillaReqLevelOf: vanillaReqLevelOf,
    weaponLevelMessage: weaponLevelMessage,
    armorLevelMessage: armorLevelMessage,
    round1: round1,
    round2: round2,
    vanillaWeaponTotalOf: vanillaWeaponTotalOf,
    isToolId: isToolId,
    weaponAttack: weaponAttack,
    isRangedId: isRangedId,
    rangedBaseOf: rangedBaseOf,
    armorSlotOf: armorSlotOf,
    vanillaArmorOf: vanillaArmorOf,
    pieceDefense: pieceDefense,
    isJobArmorPiece: isJobArmorPiece,
    jobArmorReqLevelOf: jobArmorReqLevelOf,
    jobArmorValueOf: jobArmorValueOf,
    isLv20JobArmor: isLv20JobArmor,
    hasVanillaRrpgArmor: hasVanillaRrpgArmor,
    vanillaArmorDefenseOf: vanillaArmorDefenseOf,
    damageReduction: damageReduction,
    defensePct: defensePct,
    applyDefense: applyDefense,
    knockbackOf: knockbackOf,
    cli: cli,
    srv: srv
  }
})()
