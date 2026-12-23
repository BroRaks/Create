// kubejs/startup_scripts/RpgSkill_Shared_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 10종(직업 5종 × 2) 공용 정의 (v1 · 2026-12-21)
//
//   필요: kubejs/startup_scripts/RpgJob_Shared_v1.js (직업 5종 · 마나 최대치)
//         kubejs/startup_scripts/RpgLevel_Shared_v1.js (RPG 레벨)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js (발동·쿨타임·마나·효과)
//            client_scripts/SkillTab_Client_v1.js (스킬 탭 · 지정 단축키 발동)
//            client_scripts/Menu_Client_v1.js (능력치 탭 스킬 안내)
//
// ── KubejsRPG에서 가져온 값 (2026-12-21 사용자 지시) ──────────────
//   · config/skill_res_coef.json — 직업별 스킬 공격력 몫 p% 와 기준 base=70.
//     자원을 쓰지 않는 스킬은 "공격력 × p ÷ base" 로 직업 배율만 남기고,
//     자원을 쓰는 스킬은 소모 자원 몫을 더한다. 그래서 피해식은
//       피해 = (공격력 × p/70 + 스탯 보정) × 스킬 계수 + 소모 마나 × 마나 몫
//     이다. p: 전사 72 · 도적 76 · 궁수 60 · 법사 63 · 도사(priest) 70.
//   · client_scripts/rpg_skill_desc.js — 스킬 구성·설명 문구(돌진 거리·반경·
//     관통 줄·부채꼴·단일 고피해 낙뢰·회복 장판·보호 결계)를 참고했다.
//   · config/class_std_spec.json — 직업별 Lv.1 기준 공격력 21 / 생명력 34~46 /
//     마나 1018~1033 중 우리 팩 스케일에 맞는 저레벨 비율만 참고했다.
//     (우리 마나 최대치는 기존 RpgJob_Shared: 100 + 레벨×2 유지)
//
// ── 스킬 10종 ────────────────────────────────────────────────────
//   전사  방패 돌진(Lv.1 · 지정 키, 마나 10) · 회전 베기(Lv.5 · 지정 키, 마나 15)
//   도적  암살 일격(Lv.1 · 지정 키, 마나 8)  · 그림자 잠행(Lv.5 · 지정 키, 마나 12)
//   궁수  속사 연발(Lv.1 · 지정 키, 마나 8)  · 부채꼴 난사(Lv.5 · 지정 키, 마나 10)
//   법사  대화염구(Lv.1 · 키 선택 → 우클릭, 마나 8) · 낙뢰 폭풍(Lv.5 · 키 선택 → 우클릭, 마나 10)
//   도사  회복진(Lv.1 · 지정 키, 마나 30)    · 결계(Lv.5 · 지정 키, 마나 40)
//   · 2026-12-24 — 스킬은 오직 플레이어가 스킬 탭(SkillTab)에서 직접 지정한 슬롯 단축키를 눌렀을 때만 발동한다.
//     평타(좌클릭)·우클릭·웅크리기·구르기·방패 막기·적 등 뒤 공격 같은 조건 자동 발동은 전부 제거했다.
//     평타는 순수 평타(일반 타격 피해 + 일반 스윙 연출)만 낸다. trigger 는 모든 스킬이 'key_only'.
//     법사(mage)만 예외 흐름: 스킬 키 = 선택(프라이밍), 우클릭 캐스팅 완료(RpgMageCast_Server)에서 실제 발동.
//   · 새 단축키는 기본으로 등록하지 않는다(스킬 탭에서 유저가 직접 지정한 키만 SkillTab 이 발동).
//   · 전 직업(전사·도적·궁수·법사·도사)이 스킬 발동에 마나를 쓴다 — 2026-12-22 "모든직업이 마나는 조금이라도 써야지".
//     부족하면 발동하지 않고 필요/현재 마나를 안내한다. 마나 비례 추가 피해(manaPower)는 법사·도사만 받는다(물리 직업 0).
//   · 모든 스킬은 RRPG 차원(kubejs:rrpg) 안에서만 발동한다.
//
//   2026-12-22 전 직업 밸런스 조정: 전사는 묵직한 한방(계수↑ · 회전 베기↓) · 도적은 단일 폭딜(심연의 처치↑) ·
//     궁수는 마나 부담↓ · 법사는 광역/누킹(계수↑ · 마나 소모↓) · 도사는 서포터(회복진 유지 · 정화의 부적/신수 등불에 둔화 추가).
//     자세한 전후 수치는 docs/rpg-balance.md.
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgSkill = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CH_REQ = 'rpg:skill'          // (2026-12-24 구르기 자동 발동 제거로 미사용 — 호환용 상수)
  var BASE_P = 70                   // KubejsRPG skill_res_coef.json base
  var ROLL_WINDOW_MS = 2500         // (미사용 — 조건 자동 발동 제거)
  var SHIELD_WINDOW_MS = 2500       // (미사용 — 조건 자동 발동 제거)
  var BACKSTAB_WINDOW_MS = 900      // (미사용 — 조건 자동 발동 제거)

  // 직업별 스킬 공격력 몫(p%) 과 스탯 보정 — KubejsRPG skill_res_coef.json 의 p 값을 그대로 쓴다.
  var JOB_COEF = {
    warrior: { p: 72, str: 0.5, vit: 0.15, agi: 0, luk: 0 },
    rogue: { p: 76, str: 0, vit: 0, agi: 0.3, luk: 0.15 },
    archer: { p: 60, str: 0.15, vit: 0, agi: 0.45, luk: 0 },
    mage: { p: 63, str: 0, vit: 0, agi: 0.3, luk: 0.6 },   // 2026-12-22 밸런스: 법사 스탯 보정(캐스팅 피해) 상향 — 0.15/0.35 → 0.3/0.6
    shaman: { p: 70, str: 0, vit: 0.35, agi: 0, luk: 0.2 }
  }
  // 무기별 스킬 기본 위력 — 활(완충)·지팡이(마력)·부적(기운)은 속성 공격력이 낮아 보정한다.
  var WEAPON_ATK_FIX = { warrior: 0, rogue: 0, archer: 5, mage: 3, shaman: 2 }

  // trigger: 서버가 판정하는 발동 조건 키 (RpgSkill_Server_v1.js)
  // coef: 피해/회복 계수 · manaPower: 소모 마나 1당 더해지는 피해(회복량) — 법사·도사만 0 초과, 물리 직업은 0
  // range/radius: 블록 단위 · effectShort: 능력치 탭 한 줄 요약
  var SKILLS = [
    // ── 전사 검방(한손 검+방패 탱킹·보호) 트리 — 2026-12-22 검방/대검 분리 ─────────
    //   · 기존 id(shield_rush·whirl_slash·earth_shatter·iron_roar·lava_cleave)는 검방 트리 id 로 유지하고,
    //     대검 트리는 GREATSWORD_SKILLS 배열에 '_greatsword' 접미사 id 로 정의한다(RpgWarriorStyle_Shared_v1.js 단일 출처).
    //   · 검방은 방패 돌진·회전베기·강타·철벽 포효·불굴의 성벽 — 피해 + 넉백 + 둔화 + 파티 저항·흡수.
    //   · 두 트리의 합계 피해량·마나는 기존 밸런스와 비슷하게 맞췄다.
    {
      id: 'shield_rush', baseId: 'shield_rush', style: 'shield', job: 'warrior', slot: 0, name: '방패 돌진', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 방패벽 돌진', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향 5칸 방패벽 돌진',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 2.8, manaPower: 0, range: 5, radius: 2.2, knockback: 1.15,
      resistTicks: 60, resistAmp: 0, fxStyle: 'shield',
      effectShort: '5칸 방패벽 돌진 · 280% · 넉백 · 3초 저항', effectLong: '바라보는 방향으로 5칸 방패벽 돌진 — 지나가는 적에게 공격력 280% 피해와 넉백, 3초간 저항(받는 피해 -20%)'
    },
    {
      id: 'whirl_slash', baseId: 'whirl_slash', style: 'shield', job: 'warrior', slot: 1, name: '수호 회전베기', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 수호 회전베기', triggerLong: '스킬 탭에서 지정한 키 — 내 둘레 360° 수호 회전베기',
      cooldownMs: 6000, cooldownSec: 6, manaCost: 15,
      coef: 1.1, manaPower: 0, range: 4.0, radius: 4.0, knockback: 0.85, fxStyle: 'shield',
      effectShort: '360° 반경 4칸 · 110% · 주변 넉백', effectLong: '내 둘레 4칸 안 모든 적에게 공격력 110% 피해와 강한 넉백 — 백금-황금 링'
    },
    // ── 도적 단도(한손 암살) 트리 — 2026-12-22 단도/쌍도 분리 ──────────
    //   · 기존 id(backstab·shadow_step·venom_flurry·smoke_veil·abyss_exec)는 단도 트리 id 로 유지하고,
    //     쌍도 트리는 DUAL_SKILLS 배열에 '_dual' 접미사 id 로 정의한다(RpgRogueStyle_Shared_v1.js 단일 출처).
    //   · 두 트리의 합계 피해량·마나는 기존 밸런스와 비슷하게 맞췄다.
    {
      id: 'backstab', baseId: 'backstab', style: 'single', job: 'rogue', slot: 0, name: '암살 일격', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 즉시 암살 강타', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 적 1명에게 즉시 180% 암살 강타',
      cooldownMs: 4000, cooldownSec: 4, manaCost: 8,
      coef: 1.8, manaPower: 0, range: 4, radius: 0, knockback: 0, hits: 1, fxStyle: 'single',
      effectShort: '단일 암살 강타 180% · 진홍 관통 섬광', effectLong: '지정 키로 바라보는 적 1명에게 공격력 180% 추가 피해를 즉시 넣는다 — 굵은 단일 진홍 관통 섬광'
    },
    {
      id: 'shadow_step', baseId: 'shadow_step', style: 'single', job: 'rogue', slot: 1, name: '그림자 잠행', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 그림자 잠행', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 최대 7칸 순간이동, 5초 안 다음 일격 +90% 암습',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 12,
      coef: 0, manaPower: 0, range: 7, radius: 0, knockback: 0, hits: 0,
      ambushCoef: 0.9, ambushWindowMs: 5000, fxStyle: 'single',
      effectShort: '7칸 순간이동 · 다음 일격 +90% 암습', effectLong: '바라보는 방향으로 최대 7칸 순간이동(벽 앞에서 멈춤) — 5초 안 다음 일격에 공격력 90% 암습 추가 피해'
    },
    // ── 궁수 단궁(속사·기동·연타) 트리 — 2026-12-22 단궁/장궁 분리 ──────
    //   · 기존 id(pierce_shot·multi_shot·gale_rain·vine_snare·star_meteor)는 단궁 트리 id 로 유지하고,
    //     장궁 트리는 LONG_SKILLS 배열에 '_longbow' 접미사 id 로 정의한다(RpgArcherStyle_Shared_v1.js 단일 출처).
    //   · 두 트리의 합계 피해량·마나·쿨타임은 기존 밸런스와 비슷하게 맞췄다.
    {
      id: 'pierce_shot', baseId: 'pierce_shot', style: 'shortbow', job: 'archer', slot: 0, name: '속사 연발', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 2연속 속사', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 빠른 2연속 화살',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 8,
      coef: 1.0, manaPower: 0, range: 20, radius: 0.9, knockback: 0, hits: 2, fxStyle: 'shortbow',
      effectShort: '2연속 화살 · 각 100% · 민트 바람 스파크', effectLong: '바라보는 방향으로 빠른 2연속 화살을 연달아 쏴 20칸 직선 위 모든 적에게 각 100% 피해(총 200%) — 경쾌한 민트 바람 스파크'
    },
    {
      id: 'multi_shot', baseId: 'multi_shot', style: 'shortbow', job: 'archer', slot: 1, name: '부채꼴 난사', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 5갈래 난사', triggerLong: '스킬 탭에서 지정한 키 — 좌우 20°씩 넓게 퍼지는 5갈래 연사',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 0.72, manaPower: 0, range: 12, radius: 0.45, knockback: 0, rays: 5, spreadDeg: 20, hits: 1, fxStyle: 'shortbow',
      effectShort: '부채꼴 5갈래 근·중거리 난사 · 각 72%', effectLong: '좌우 20°씩 넓게 퍼지는 5갈래 연사 — 각 갈래 12칸 · 72% 피해(한 적은 한 갈래만, 총 최대 360%)'
    },
    // ── 법사 지팡이(광역·대폭발) 트리 — 2026-12-22 지팡이/마도서 분리 ──────
    //   · 기존 id(fireball·lightning·frost_lance·meteor_fall·thunder_storm)는 지팡이 트리 id 로 유지하고,
    //     마도서 트리는 TOME_SKILLS 배열에 '_tome' 접미사 id 로 정의한다(RpgMageStyle_Shared_v1.js 단일 출처).
    //   · 법사 스킬은 스킬 키로 선택(프라이밍) → 우클릭 캐스팅 발동(RpgMageCast_Server_v1.js).
    //   · 지팡이 트리 = 묵직한 캐스팅 · 넓은 범위 · 대폭발 / 마도서 트리 = 짧은 캐스팅 · 단일 폭딜.
    {
      id: 'fireball', baseId: 'fireball', style: 'staff', job: 'mage', slot: 0, name: '대화염구', shortName: '대화염구', unlock: 1,
      trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 대화염구', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.75초) — 넓은 범위 화염 폭발과 불장판',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 8,
      coef: 3.3, manaPower: 0.25, range: 16, radius: 4.0, knockback: 0.35, burnTicks: 60, castMs: 750, fxStyle: 'staff',
      effectShort: '대화염구 · 반경 4.0칸 330% · 불장판', effectLong: '바라보는 쪽 16칸까지 날아가 터지는 대화염구 — 반경 4.0칸 모든 적에게 공격력 330% + 마나 보정 피해, 3초 불장판(화상)'
    },
    {
      id: 'lightning', baseId: 'lightning', style: 'staff', job: 'mage', slot: 1, name: '낙뢰 폭풍', shortName: '낙뢰폭풍', unlock: 5,
      trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 낙뢰 폭풍', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.8초) — 범위 안 다중 주변 적 전격 파동',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 10,
      coef: 3.6, manaPower: 0.25, range: 9, radius: 4.0, maxTargets: 6, castMs: 800, fxStyle: 'staff',
      effectShort: '낙뢰 폭풍 · 반경 4.0칸 다중 낙뢰 · 360%', effectLong: '목표 지점 반경 4.0칸에 전격 파동이 몰아친다 — 범위 안 최대 6명의 적에게 공격력 360% + 마나 보정 번개 피해'
    },
    // ── 도사 부적(힐·결계·정화) 트리 — 2026-12-22 부적/부채 분리 ──────
    //   · 기존 id(heal_field·barrier·pure_talisman·spirit_totem·immortal_palace)는 부적 트리 id 로 유지하고,
    //     부채 트리는 FAN_SKILLS 배열에 '_fan' 접미사 id 로 정의한다(RpgShamanStyle_Shared_v1.js 단일 출처).
    //   · 부채 트리(바람·선술 딜 · CC · 밀어내기)도 같은 5슬롯·쿨타임·마나대를 쓴다.
    {
      id: 'heal_field', baseId: 'heal_field', style: 'talisman', job: 'shaman', slot: 0, name: '회복진', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 회복진', triggerLong: '스킬 탭에서 지정한 키 — 내 둘레 5칸에 8초 회복진',
      cooldownMs: 12000, cooldownSec: 12, manaCost: 30,
      coef: 2.6, manaPower: 0.15, range: 5, radius: 5, durationTicks: 160, healIntervalTicks: 20, fxStyle: 'talisman',
      effectShort: '반경 5칸 · 8초 회복 장판', effectLong: '내 둘레 5칸에 8초 회복진 — 나와 파티원을 1초마다 회복(회복량 = 계수 260% + 마나 보정)'
    },
    {
      id: 'barrier', baseId: 'barrier', style: 'talisman', job: 'shaman', slot: 1, name: '결계', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 결계', triggerLong: '스킬 탭에서 지정한 키 — 나와 8칸 안 파티원에게 8초 결계(받는 피해 -25%)',
      cooldownMs: 18000, cooldownSec: 18, manaCost: 40,
      coef: 0, manaPower: 0, range: 8, radius: 8, durationTicks: 160, reduce: 0.25, fxStyle: 'talisman',
      effectShort: '파티 8칸 · 8초 받는 피해 -25%', effectLong: '나와 8칸 안 파티원에게 8초 결계 — 받는 피해 25% 감소'
    },

    // ── 상위 스킬 15종 (Lv.10 · Lv.20 · Lv.30 · 2026-12-22) ───────────
    //   trigger: 'key_only' — 스킬 탭에서 유저가 지정한 단축키로만 발동한다(조건 발동 없음).
    //   실행: server_scripts/RpgSkillTier_Server_v1.js · 연출: RpgSkillTierFx_Server_v1.js
    //   물리 직업(전사·도적·궁수)은 마나를 쓰지만 마나 비례 추가 피해(manaPower)는 0 이다.
    //   ult: true = Lv.30 궁극기 (비네트 플래시·FOV 줌 킥·묵직한 사운드).
    {
      id: 'earth_shatter', baseId: 'earth_shatter', style: 'shield', job: 'warrior', slot: 2, unlock: 10, name: '방패 강타', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 황금 원뿔 충격', triggerLong: '스킬 탭에서 지정한 키 — 전방 황금 원뿔 충격파, 짧은 둔화와 방패 방어 상승',
      cooldownMs: 10000, cooldownSec: 10, manaCost: 20,
      coef: 2.4, manaPower: 0, range: 5.0, radius: 3.2, knockback: 0.4,
      slowTicks: 60, slowAmp: 1, resistTicks: 80, resistAmp: 0, fxStyle: 'shield',
      effectShort: '원뿔 강타 · 240% · 둔화 II 3초 · 저항 4초', effectLong: '바라보는 방향 5칸 지점 원뿔 범위에 공격력 240% 피해와 3초 둔화(Slowness II) — 나에게 4초 저항(받는 피해 -20%)'
    },
    {
      id: 'iron_roar', baseId: 'iron_roar', style: 'shield', job: 'warrior', slot: 3, unlock: 20, name: '철벽 포효', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 황금 방패 돔', triggerLong: '스킬 탭에서 지정한 키 — 거대 황금 방패 돔과 함께 나와 파티원에게 저항·흡수 버프',
      cooldownMs: 16000, cooldownSec: 16, manaCost: 25,
      coef: 0, manaPower: 0, range: 7, radius: 7, durationTicks: 200, reduce: 0.2, resistAmp: 0, absorbAmp: 1, fxStyle: 'shield',
      effectShort: '주변 7칸 · 10초 저항 I · 흡수 I(+4)', effectLong: '주변 7칸 거대 황금 방패 돔 — 나와 파티원에게 10초 저항 I(받는 피해 -20%)와 흡수 I(보호막 +4)'
    },
    {
      id: 'lava_cleave', baseId: 'lava_cleave', style: 'shield', job: 'warrior', slot: 4, unlock: 30, name: '불굴의 성벽', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 주변 거대 황금 성벽 결계 전개, 적 피해·넉백과 파티 강한 저항·흡수 (궁극기)',
      cooldownMs: 22000, cooldownSec: 22, manaCost: 35,
      coef: 3.6, manaPower: 0, range: 8, radius: 8, knockback: 1.2, durationTicks: 160, resistAmp: 1, absorbAmp: 1, fxStyle: 'shield',
      effectShort: '반경 8칸 성벽 · 360% · 저항 II·흡수 II (궁극기)', effectLong: '주변 8칸에 거대 황금 육각 성벽 결계를 펼쳐 적에게 공격력 360% 피해와 강한 넉백 — 나와 파티원에게 8초 저항 II(받는 피해 -40%)와 흡수 II(보호막 +8)'
    },
    {
      id: 'venom_flurry', baseId: 'venom_flurry', style: 'single', job: 'rogue', slot: 2, unlock: 10, name: '맹독 찌르기', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 단일 맹독 찌르기', triggerLong: '스킬 탭에서 지정한 키 — 전방 대상 1명에게 맹독 찌르기와 강한 중독',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 18,
      coef: 2.2, manaPower: 0, range: 4.5, radius: 0, hits: 1, poisonTicks: 100, poisonAmp: 1, fxStyle: 'single',
      effectShort: '단일 찌르기 220% · 맹독 5초(독 II)', effectLong: '전방 4.5칸 안 대상 1명을 깊게 찔러 공격력 220% 피해 — 5초간 맹독(독 II) 부여'
    },
    {
      id: 'smoke_veil', baseId: 'smoke_veil', style: 'single', job: 'rogue', slot: 3, unlock: 20, name: '암막 은신', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 암막 연막', triggerLong: '스킬 탭에서 지정한 키 — 짙은 암막 연막과 함께 이동속도·저항 상승',
      cooldownMs: 15000, cooldownSec: 15, manaCost: 22,
      coef: 0, manaPower: 0, range: 6, radius: 4, durationTicks: 120, speedAmp: 1, resistAmp: 0, hits: 0, fxStyle: 'single',
      effectShort: '짙은 연막 · 6초 이동속도 II · 저항 I', effectLong: '짙은 암막 연막을 폭발시키고 6초간 이동속도 II(+40%)와 저항 I(받는 피해 -20%) 획득'
    },
    {
      id: 'abyss_exec', baseId: 'abyss_exec', style: 'single', job: 'rogue', slot: 4, unlock: 30, name: '심연의 단죄', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 대상 등 뒤로 순간이동해 단일 초고배율 처형 (궁극기)',
      cooldownMs: 22000, cooldownSec: 22, manaCost: 30,
      coef: 10.0, manaPower: 0, range: 12, radius: 0, knockback: 0.5, hits: 1, fxStyle: 'single',
      effectShort: '등 뒤 순간이동 · 단일 단죄 참격 1000% (궁극기)', effectLong: '사거리 12칸 안 대상의 등 뒤로 순간이동해 대상 1명에게 공격력 1000% 단일 처형 — 세로 균열·역삼각 섬광'
    },
    {
      id: 'gale_rain', baseId: 'gale_rain', style: 'shortbow', job: 'archer', slot: 2, unlock: 10, name: '돌풍 화살비', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 돌풍 화살비', triggerLong: '스킬 탭에서 지정한 키 — 목표 지점에 빠른 3파도 다중 화살 낙하',
      cooldownMs: 11000, cooldownSec: 11, manaCost: 14,
      coef: 0.42, manaPower: 0, range: 14, radius: 5.0, hits: 3, fxStyle: 'shortbow',
      effectShort: '목표 지점 반경 5칸 3파도 화살비 · 파도마다 42%', effectLong: '바라보는 지점에 반경 5칸 돌풍 화살비가 3파도로 쏟아진다 — 파도마다 42% 피해(총 126%)와 민트 바람 소용돌이'
    },
    {
      id: 'vine_snare', baseId: 'vine_snare', style: 'shortbow', job: 'archer', slot: 3, unlock: 20, name: '회피 덤블링', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 뒤로 도약', triggerLong: '스킬 탭에서 지정한 키 — 뒤로 도약하며 이동속도 상승 + 출발 자리 둔화 덫',
      cooldownMs: 14000, cooldownSec: 14, manaCost: 14,
      coef: 0.6, manaPower: 0, range: 4.5, radius: 3.0, durationTicks: 60, slowAmp: 1, dodgeBack: 4.5, speedAmp: 1, hits: 1, fxStyle: 'shortbow',
      effectShort: '뒤로 4.5칸 도약 · 이속 II 3초 · 발밑 둔화 덫 60%', effectLong: '바라보는 반대쪽으로 4.5칸 도약하며 3초간 이동속도 II(+40%) — 출발 자리 발밑 반경 3칸에 둔화 덫(60% 피해 · 둔화 II 3초)'
    },
    {
      id: 'star_meteor', baseId: 'star_meteor', style: 'shortbow', job: 'archer', slot: 4, unlock: 30, name: '바람의 환무', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 주변 360° 고속 에메랄드 화살 폭풍 (궁극기)',
      cooldownMs: 24000, cooldownSec: 24, manaCost: 22,
      coef: 1.05, manaPower: 0, range: 5.5, radius: 5.5, hits: 2, knockback: 0, fxStyle: 'shortbow',
      effectShort: '주변 5.5칸 360° 화살 폭풍 · 각 105%×2 (궁극기)', effectLong: '내 둘레 5.5칸 360° 모든 방향으로 고속 에메랄드 화살 폭풍 — 반경 안 모든 적에게 2연속 105% 피해(총 210%) (궁극기)'
    },
    {
      id: 'frost_lance', baseId: 'frost_lance', style: 'staff', job: 'mage', slot: 2, unlock: 10, name: '빙하 파열', shortName: '빙하파열', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 전방 빙하 파열', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.85초) — 전방 넓은 얼음 가시 파동과 둔화',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 12,
      coef: 5.5, manaPower: 0.25, range: 10, radius: 4.5, coneDeg: 85, durationTicks: 60, slowAmp: 1, freezeTicks: 40, castMs: 850, fxStyle: 'staff',
      effectShort: '빙하 파열 · 전방 넓은 얼음 가시 · 550% · 둔화', effectLong: '바라보는 방향 10칸 부채꼴(폭 4.5칸)로 얼음 가시가 솟구친다 — 공격력 550% + 마나 보정, 3초 둔화와 짧은 빙결'
    },
    {
      id: 'meteor_fall', baseId: 'meteor_fall', style: 'staff', job: 'mage', slot: 3, unlock: 20, name: '거대 유성 낙하', shortName: '거대유성', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 거대 화염 메테오', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(1.1초) — 하늘에서 거대 화염 메테오가 떨어져 초광역 대폭발(지형 파괴 없음)',
      cooldownMs: 15000, cooldownSec: 15, manaCost: 22,
      coef: 17.0, manaPower: 0.25, range: 16, radius: 5.5, knockback: 0.5, castMs: 1100, fxStyle: 'staff',
      effectShort: '거대 유성 낙하 · 반경 5.5칸 1700% 대폭발', effectLong: '목표 지점 하늘에서 거대한 화염 메테오가 낙하해 반경 5.5칸 초광역 대폭발 — 공격력 1700% + 마나 보정(피해·파티클·사운드만, 지형 파괴 없음)'
    },
    {
      id: 'thunder_storm', baseId: 'thunder_storm', style: 'staff', job: 'mage', slot: 4, unlock: 30, name: '천벌의 뇌우', shortName: '천벌뇌우', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(1.25초) — 넓은 범위 5갈래 다중 낙뢰 폭격과 거대 전격 육각진 (궁극기)',
      cooldownMs: 20000, cooldownSec: 20, manaCost: 28,
      coef: 18.0, manaPower: 0.25, range: 14, radius: 7.0, strikes: 5, strikeRadius: 2.2, castMs: 1250, fxStyle: 'staff',
      effectShort: '범위 7칸 다중 낙뢰 5연타 · 각 1800% (궁극기)', effectLong: '목표 지점 반경 7칸에 5갈래 낙뢰가 연속 폭격(타격당 1800% + 마나 보정) — 거대 전격 육각진(지형 파괴 없음)'
    },
    {
      id: 'pure_talisman', baseId: 'pure_talisman', style: 'talisman', job: 'shaman', slot: 2, unlock: 10, name: '정화의 부적', tier: 10, fxStyle: 'talisman',
      trigger: 'key_only', triggerShort: '지정 키 · 부적 3연사', triggerLong: '스킬 탭에서 지정한 키 — 전방 비취 부적 3연사 피해와 아군 디버프 해제',
      cooldownMs: 10000, cooldownSec: 10, manaCost: 25,
      coef: 2.2, manaPower: 0.15, range: 14, radius: 0.7, rays: 3, spreadDeg: 16, slowTicks: 40, slowAmp: 0,
      effectShort: '비취 부적 3연사 · 각 220% · 둔화 · 아군 디버프 해제', effectLong: '전방 부채꼴로 비취 부적 3연사(타격당 220% + 마나 보정) — 맞은 적을 2초 둔화(Slowness I)하고, 나와 8칸 안 파티원의 디버프를 해제'
    },
    {
      id: 'spirit_totem', baseId: 'spirit_totem', style: 'talisman', job: 'shaman', slot: 3, unlock: 20, name: '신수 등불', tier: 20, fxStyle: 'talisman',
      trigger: 'key_only', triggerShort: '지정 키 · 영혼 등불 장판', triggerLong: '스킬 탭에서 지정한 키 — 8초간 옥색 영혼 등불 장판(적 지속 피해 + 아군 회복)',
      cooldownMs: 18000, cooldownSec: 18, manaCost: 40,
      coef: 4.2, manaPower: 0.15, range: 9, radius: 4.5, durationTicks: 160, tickIntervalTicks: 20, healPerTick: 1.5, slowTicks: 40, slowAmp: 0,
      effectShort: '8초 신수 등불 장판 · 적 지속 피해·둔화 · 아군 회복', effectLong: '내 자리에 8초 옥색 영혼 등불 장판 — 반경 4.5칸 적에게 1초마다 420% + 마나 보정 피해(총량 분배)와 둔화(Slowness I 2초), 나와 파티원은 1초마다 +1.5 회복'
    },
    {
      id: 'immortal_palace', baseId: 'immortal_palace', style: 'talisman', job: 'shaman', slot: 4, unlock: 30, name: '선인의 천궁', tier: 30, ult: true, fxStyle: 'talisman',
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 거대 금-비취 6각 천궁 마법진과 대량 회복·보호막·힘 버프 (궁극기)',
      cooldownMs: 26000, cooldownSec: 26, manaCost: 70,
      coef: 5.0, manaPower: 0.15, range: 9, radius: 9, durationTicks: 200, shieldAmp: 2, strengthAmp: 1,
      effectShort: '9칸 대량 회복 + 보호막 12 + 힘 II 10초 (궁극기)', effectLong: '거대 금-비취 6각 천궁 마법진 — 나와 9칸 안 파티원을 500% + 마나 보정만큼 회복, 10초 보호막(흡수 12)과 힘 II(+6) 부여'
    }
  ]

  // ── 도적 쌍도(양손 단검) 트리 5종 — 단도 트리와 같은 5슬롯(Lv.1·5·10·20·30)을 쌍도 전용으로 채운다 ──
  //   id = 단도 id + '_dual' · baseId = 단도 id · style = 'dual'
  //   실행: RpgSkill_Server_v1.js(1·5슬롯) · RpgSkillTier_Server_v1.js(10·20·30슬롯) · 연출: RpgSkill*Fx_Server_v1.js
  var DUAL_SKILLS = [
    {
      id: 'backstab_dual', baseId: 'backstab', style: 'dual', job: 'rogue', slot: 0, name: '쌍인 교차', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 좌우 2연속 교차', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 대상에게 좌/우 2연속 교차 베기',
      cooldownMs: 4000, cooldownSec: 4, manaCost: 8,
      coef: 0.75, manaPower: 0, range: 4, radius: 0, knockback: 0, hits: 2, fxStyle: 'dual',
      effectShort: '전방 2연속 교차 베기 · 각 75% · X자 번개', effectLong: '대상을 향해 좌/우 2연속 교차 베기 — 타격당 75% 피해(정면에서도 안정적 연타), 쌍수 X자 번개 섬광'
    },
    {
      id: 'shadow_step_dual', baseId: 'shadow_step', style: 'dual', job: 'rogue', slot: 1, name: '그림자 선풍', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 전방 대시 베기', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 최대 4.5칸 대시 베기',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 12,
      coef: 0.9, manaPower: 0, range: 4.5, radius: 1.8, knockback: 0, hits: 1, dashWidth: 1.8, fxStyle: 'dual',
      effectShort: '전방 4.5칸 대시 · 경로 베기 90%', effectLong: '바라보는 방향으로 최대 4.5칸 대시하며 경로 위 적을 1회 베기(90%) — 나선 보라 잔상'
    },
    {
      id: 'venom_flurry_dual', baseId: 'venom_flurry', style: 'dual', job: 'rogue', slot: 2, unlock: 10, name: '독날 난무', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 전방 4연타', triggerLong: '스킬 탭에서 지정한 키 — 전방 부채꼴 4연속 좌/우 교대 난무와 중독',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 18,
      coef: 0.55, manaPower: 0, range: 4.5, radius: 2.8, hits: 4, coneDot: 0.35, poisonTicks: 60, poisonAmp: 0, fxStyle: 'dual',
      effectShort: '전방 4연속 난무 · 각 55% · 중독 3초', effectLong: '전방 4.5칸 부채꼴 안 적에게 4연속 고속 좌/우 교대 난무(타격당 55% 피해) — 3초 중독 부여'
    },
    {
      id: 'smoke_veil_dual', baseId: 'smoke_veil', style: 'dual', job: 'rogue', slot: 3, unlock: 20, name: '질풍 광기', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 자주빛 연무', triggerLong: '스킬 탭에서 지정한 키 — 얇은 자주빛 연무와 공격속도·연타 집중 버프',
      cooldownMs: 15000, cooldownSec: 15, manaCost: 22,
      coef: 0, manaPower: 0, range: 6, radius: 4, durationTicks: 120, speedAmp: 0, attackSpeedAdd: 0.6, hits: 0, fxStyle: 'dual',
      effectShort: '자주빛 연무 · 6초 공격속도 +0.6 · 이동속도 I', effectLong: '얇은 자주빛 연무를 일으키고 6초간 공격속도 +0.6(초당 공격 +약 20%)와 이동속도 I(+20%) 획득'
    },
    {
      id: 'abyss_exec_dual', baseId: 'abyss_exec', style: 'dual', job: 'rogue', slot: 4, unlock: 30, name: '심연의 쌍처형', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 대상 앞으로 순간이동해 범위 3연속 쌍수 X자 회전 처형 (궁극기)',
      cooldownMs: 22000, cooldownSec: 22, manaCost: 30,
      coef: 3.0, manaPower: 0, range: 12, radius: 2.3, knockback: 0.5, hits: 3, fxStyle: 'dual',
      effectShort: '대상 앞 순간이동 · 3연속 쌍수 X자 처형 300%×3 (궁극기)', effectLong: '사거리 12칸 안 대상 앞으로 순간이동해 반경 2.3칸 적에게 3연속 쌍수 X자 회전 처형(타격당 300%, 총 900%)'
    }
  ]

  // ── 전사 대검(양손 대검 파쇄·광전사) 트리 5종 — 검방 트리와 같은 5슬롯(Lv.1·5·10·20·30)을 대검 전용으로 채운다 ──
  //   id = 검방 id + '_greatsword' · baseId = 검방 id · style = 'greatsword'
  //   실행: RpgSkill_Server_v1.js(1·5슬롯) · RpgSkillTier_Server_v1.js(10·20·30슬롯) · 연출: RpgSkill*Fx_Server_v1.js
  var GREATSWORD_SKILLS = [
    {
      id: 'shield_rush_greatsword', baseId: 'shield_rush', style: 'greatsword', job: 'warrior', slot: 0, name: '파쇄 도약', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 도약 강타', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 짧게 도약해 내려찍는 충격파',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 3.1, manaPower: 0, range: 4.5, radius: 3.0, knockback: 0.5, airLift: 0.22, hits: 1, fxStyle: 'greatsword',
      effectShort: '전방 4.5칸 도약 강타 · 반경 3칸 310% · 넉백', effectLong: '바라보는 방향 4.5칸까지 짧게 도약해 내려찍기 — 착지점 반경 3칸 적에게 공격력 310% 피해와 넉백(바닥 균열 + 호박 스파크)'
    },
    {
      id: 'whirl_slash_greatsword', baseId: 'whirl_slash', style: 'greatsword', job: 'warrior', slot: 1, name: '거인 횡베기', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 거인 횡베기', triggerLong: '스킬 탭에서 지정한 키 — 전방 150° 부채꼴 초거대 1타 강타',
      cooldownMs: 6000, cooldownSec: 6, manaCost: 15,
      coef: 1.9, manaPower: 0, range: 5.5, radius: 5.5, coneDeg: 150, coneDot: 0.2588, knockback: 0.6, fxStyle: 'greatsword',
      effectShort: '전방 150° 부채꼴 · 5.5칸 · 190% 강타', effectLong: '바라보는 방향 150° 넓은 부채꼴 5.5칸 안 모든 적에게 공격력 190% 피해와 넉백 — 두꺼운 화염-호박 초승달'
    },
    {
      id: 'earth_shatter_greatsword', baseId: 'earth_shatter', style: 'greatsword', job: 'warrior', slot: 2, unlock: 10, name: '대지 분쇄', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 방사형 균열', triggerLong: '스킬 탭에서 지정한 키 — 바닥 방사형 균열선과 강한 에어본(띄우기) 고배율 한방',
      cooldownMs: 10000, cooldownSec: 10, manaCost: 20,
      coef: 4.2, manaPower: 0, range: 5.5, radius: 3.5, knockback: 0.3, airLift: 0.85, fxStyle: 'greatsword',
      effectShort: '대지 분쇄 · 반경 3.5칸 · 420% · 강한 에어본', effectLong: '바라보는 방향 5.5칸 지점에 반경 3.5칸 방사형 균열 충격파 — 공격력 420% 피해와 강한 에어본(띄우기)'
    },
    {
      id: 'iron_roar_greatsword', baseId: 'iron_roar', style: 'greatsword', job: 'warrior', slot: 3, unlock: 20, name: '광전사의 포효', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 화염 폭발 링', triggerLong: '스킬 탭에서 지정한 키 — 붉은-호박 화염 폭발 링과 함께 공격력(힘)·화염 오라 집중',
      cooldownMs: 16000, cooldownSec: 16, manaCost: 25,
      coef: 1.0, manaPower: 0, range: 5, radius: 5, durationTicks: 200, strengthAmp: 0, fxStyle: 'greatsword',
      effectShort: '화염 폭발 100% · 10초 힘 I(+3) · 오라', effectLong: '붉은-호박 화염 폭발 링으로 주변 5칸 적에게 공격력 100% 피해 — 10초간 힘 I(공격력 +3)와 화염 오라 획득'
    },
    {
      id: 'lava_cleave_greatsword', baseId: 'lava_cleave', style: 'greatsword', job: 'warrior', slot: 4, unlock: 30, name: '용암 일섬', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 전방 14칸 지면을 가르는 초거대 화염-황금 검기 (궁극기)',
      cooldownMs: 22000, cooldownSec: 22, manaCost: 35,
      coef: 6.5, manaPower: 0, range: 14, radius: 2.4, knockback: 0.6, fxStyle: 'greatsword',
      effectShort: '전방 14칸 참격 · 650% · 넉백 (궁극기)', effectLong: '바라보는 방향 14칸 지면을 가르는 초거대 화염-황금 검기 — 직선 위 모든 적에게 공격력 650% 피해와 넉백(지형 파괴 없음)'
    }
  ]

  // ── 궁수 장궁(저격·관통·포격) 트리 5종 — 단궁 트리와 같은 5슬롯(Lv.1·5·10·20·30)을 장궁 전용으로 채운다 ──
  //   id = 단궁 id + '_longbow' · baseId = 단궁 id · style = 'longbow'
  //   실행: RpgSkill_Server_v1.js(1·5슬롯) · RpgSkillTier_Server_v1.js(10·20·30슬롯) · 연출: RpgSkill*Fx_Server_v1.js
  var LONG_SKILLS = [
    {
      id: 'pierce_shot_longbow', baseId: 'pierce_shot', style: 'longbow', job: 'archer', slot: 0, name: '관통 저격', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 관통 저격', triggerLong: '스킬 탭에서 지정한 키 — 28칸 관통 바람 빔',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 8,
      coef: 2.1, manaPower: 0, range: 28, radius: 1.1, knockback: 0, hits: 1, fxStyle: 'longbow',
      effectShort: '28칸 관통 바람 빔 · 210% 강한 1타', effectLong: '바라보는 방향 28칸 직선 위 모든 적을 꿰뚫는 초고속 장거리 바람 빔 — 공격력 210% 강한 1타'
    },
    {
      id: 'multi_shot_longbow', baseId: 'multi_shot', style: 'longbow', job: 'archer', slot: 1, name: '폭풍 쌍시', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 폭풍 쌍시', triggerLong: '스킬 탭에서 지정한 키 — 좁은 각도 고배율 2발 집중 저격',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 1.45, manaPower: 0, range: 20, radius: 0.5, knockback: 0, rays: 2, spreadDeg: 4, hits: 1, fxStyle: 'longbow',
      effectShort: '좁은 각도 2발 집중 저격 · 각 145%', effectLong: '좌우 4°로 좁게 벌어진 고배율 2발 집중 저격 — 각 갈래 20칸 · 145% 피해(한 적은 한 갈래만)'
    },
    {
      id: 'gale_rain_longbow', baseId: 'gale_rain', style: 'longbow', job: 'archer', slot: 2, unlock: 10, name: '유성 강하', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 수직 관통 포격', triggerLong: '스킬 탭에서 지정한 키 — 목표 지점에 하늘에서 떨어지는 묵직한 수직 관통 포격',
      cooldownMs: 11000, cooldownSec: 11, manaCost: 14,
      coef: 2.2, manaPower: 0, range: 16, radius: 2.2, hits: 1, fxStyle: 'longbow',
      effectShort: '단일 지점 수직 관통 포격 · 반경 2.2칸 · 220%', effectLong: '바라보는 지점 하늘에서 유성처럼 별빛 화살이 수직 강하 — 반경 2.2칸 모든 적에게 공격력 220% 묵직한 관통 포격'
    },
    {
      id: 'vine_snare_longbow', baseId: 'vine_snare', style: 'longbow', job: 'archer', slot: 3, unlock: 20, name: '속박 덩굴', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 원거리 덩굴 폭발', triggerLong: '스킬 탭에서 지정한 키 — 원거리 지정 범위에 강한 에메랄드 속박 덩굴',
      cooldownMs: 14000, cooldownSec: 14, manaCost: 14,
      coef: 1.0, manaPower: 0, range: 12, radius: 4.2, durationTicks: 80, slowAmp: 2, hits: 1, fxStyle: 'longbow',
      effectShort: '원거리 12칸 덩굴 속박 · 반경 4.2칸 · 100% · 둔화 III 4초', effectLong: '목표 지점 반경 4.2칸에 에메랄드 속박 덩굴 폭발 — 공격력 100% 피해와 4초간 강한 둔화(Slowness III)'
    },
    {
      id: 'star_meteor_longbow', baseId: 'star_meteor', style: 'longbow', job: 'archer', slot: 4, unlock: 30, name: '성운 천공시', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 초장거리 28칸 별빛 거대 관통포 + 끝점 확산 대폭발 (궁극기)',
      cooldownMs: 24000, cooldownSec: 24, manaCost: 22,
      coef: 2.1, manaPower: 0, range: 28, radius: 1.9, splashRadius: 4.0, splashCoef: 1.3, knockback: 0.4, hits: 1, fxStyle: 'longbow',
      effectShort: '28칸 별빛 관통포 210% + 확산 대폭발 130% (궁극기)', effectLong: '바라보는 방향 28칸 직선을 꿰뚫는 별빛 거대 관통포(210%) — 끝점 반경 4칸 확산 대폭발(130%) (궁극기)'
    }
  ]

  // ── 법사 마도서(짧은 캐스팅·단일 폭딜) 트리 5종 — 지팡이 트리와 같은 5슬롯을 마도서 전용으로 채운다 ──
  //   id = 지팡이 id + '_tome' · baseId = 지팡이 id · style = 'tome'
  //   실행: RpgSkill_Server_v1.js(1·5슬롯) · RpgSkillTier_Server_v1.js(10·20·30슬롯) · 연출: RpgSkill*Fx_Server_v1.js
  var TOME_SKILLS = [
    {
      id: 'fireball_tome', baseId: 'fireball', style: 'tome', job: 'mage', slot: 0, name: '화염 탄환', shortName: '화염탄환', unlock: 1,
      trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 화염 탄환', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.45초) — 빠른 단일 고화력 직선 화염탄',
      cooldownMs: 4500, cooldownSec: 4.5, manaCost: 8,
      coef: 4.6, manaPower: 0.25, range: 22, radius: 0.9, knockback: 0.2, castMs: 450, fxStyle: 'tome',
      effectShort: '화염 탄환 · 단일 460% · 22칸 직선', effectLong: '바라보는 방향 22칸 직선 위 첫 적 1명에게 꽂히는 고화력 화염탄 — 공격력 460% + 마나 보정 피해'
    },
    {
      id: 'lightning_tome', baseId: 'lightning', style: 'tome', job: 'mage', slot: 1, unlock: 5, name: '연쇄 섬전', shortName: '연쇄섬전',
      trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 연쇄 섬전', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.5초) — 단일 집중 초고압 번개 일격',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 5.4, manaPower: 0.25, range: 10, radius: 0, castMs: 500, fxStyle: 'tome',
      effectShort: '연쇄 섬전 · 단일 집중 540% · 10칸', effectLong: '사거리 10칸 안 대상 1명에게 초고압 번개가 집중된다 — 공격력 540% + 마나 보정 피해'
    },
    {
      id: 'frost_lance_tome', baseId: 'frost_lance', style: 'tome', job: 'mage', slot: 2, unlock: 10, name: '절대영도 창', shortName: '절대영도', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 절대영도 창', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.5초) — 초장거리 관통 빙결 창과 강한 둔화/빙결',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 12,
      coef: 6.6, manaPower: 0.25, range: 24, radius: 1.0, durationTicks: 60, slowAmp: 2, freezeTicks: 140, castMs: 500, fxStyle: 'tome',
      effectShort: '절대영도 창 · 24칸 관통 660% · 강한 빙결', effectLong: '바라보는 방향 24칸 직선 위 모든 적을 꿰뚫는 절대영도 창 — 공격력 660% + 마나 보정, 3초 강한 둔화(Slowness III)와 7초 빙결'
    },
    {
      id: 'meteor_fall_tome', baseId: 'meteor_fall', style: 'tome', job: 'mage', slot: 3, unlock: 20, name: '아르카나 집중포', shortName: '아르카나포', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 아르카나 집중포', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.75초) — 대상 단일 극폭딜 마력 붕괴',
      cooldownMs: 13000, cooldownSec: 13, manaCost: 20,
      coef: 18.0, manaPower: 0.25, range: 18, radius: 0, castMs: 750, fxStyle: 'tome',
      effectShort: '아르카나 집중포 · 단일 1800% 마력 붕괴', effectLong: '사거리 18칸 안 대상 1명에게 마력을 응축해 터뜨린다 — 공격력 1800% + 마나 보정 극폭딜(지형 파괴 없음)'
    },
    {
      id: 'thunder_storm_tome', baseId: 'thunder_storm', style: 'tome', job: 'mage', slot: 4, unlock: 30, name: '종말의 마도서', shortName: '종말마도서', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅(0.65초) — 단일/소수 대상 초고속 3연속 비전 집중 빔과 별빛 대폭발 (궁극기)',
      cooldownMs: 20000, cooldownSec: 20, manaCost: 26,
      coef: 6.6, manaPower: 0.25, range: 18, radius: 1.5, hits: 3, strikes: 3, castMs: 650, fxStyle: 'tome',
      effectShort: '종말의 마도서 · 3연속 비전 집중 빔 각 660% (궁극기)', effectLong: '사거리 18칸 안 대상에게 초고속 3연속 비전 집중 빔(타격당 660% + 마나 보정) — 별빛 대폭발 비네트(지형 파괴 없음)'
    }
  ]

  // ── 도사 부채(바람·선술 딜 · CC · 밀어내기) 트리 5종 — 부적 트리와 같은 5슬롯을 부채 전용으로 채운다 ──
  //   id = 부적 id + '_fan' · baseId = 부적 id · style = 'fan'
  //   실행: RpgSkill_Server_v1.js(1·5슬롯) · RpgSkillTier_Server_v1.js(10·20·30슬롯) · 연출: RpgSkill*Fx_Server_v1.js
  //   · 힐은 부적 트리 전용 — 부채 트리는 피해 · CC(둔화·끌기·에어본) · 밀어내기로 채운다.
  var FAN_SKILLS = [
    {
      id: 'heal_field_fan', baseId: 'heal_field', style: 'fan', job: 'shaman', slot: 0, name: '선풍진', unlock: 1,
      trigger: 'key_only', triggerShort: '지정 키 · 선풍진', triggerLong: '스킬 탭에서 지정한 키 — 전방 돌풍 부채꼴',
      cooldownMs: 12000, cooldownSec: 12, manaCost: 30,
      coef: 2.6, manaPower: 0.15, range: 6, radius: 6, coneDeg: 80, knockback: 0.9, hits: 1, fxStyle: 'fan',
      effectShort: '전방 부채꼴 돌풍 · 260% · 넉백', effectLong: '바라보는 방향 부채꼴 6칸에 에메랄드 돌풍 — 공격력 260% + 마나 보정 피해와 넉백'
    },
    {
      id: 'barrier_fan', baseId: 'barrier', style: 'fan', job: 'shaman', slot: 1, name: '바람 장막', unlock: 5,
      trigger: 'key_only', triggerShort: '지정 키 · 바람 장막', triggerLong: '스킬 탭에서 지정한 키 — 주변 바람 장막(밀어내기·둔화)',
      cooldownMs: 18000, cooldownSec: 18, manaCost: 40,
      coef: 0.8, manaPower: 0.15, range: 6.5, radius: 6.5, durationTicks: 160, slowTicks: 60, slowAmp: 1, speedAmp: 1, knockback: 1.1, hits: 1, fxStyle: 'fan',
      effectShort: '주변 6.5칸 둔화 II·밀어내기 · 본인 이속 II 8초', effectLong: '내 둘레 6.5칸 적을 밀어내고 3초 둔화(Slowness II) — 나는 8초 이동속도 II(+40%)'
    },
    {
      id: 'pure_talisman_fan', baseId: 'pure_talisman', style: 'fan', job: 'shaman', slot: 2, unlock: 10, name: '태풍 깃부채', tier: 10,
      trigger: 'key_only', triggerShort: '지정 키 · 넓은 바람 참격', triggerLong: '스킬 탭에서 지정한 키 — 전방 넓은 부채꼴의 강한 바람 참격과 에어본',
      cooldownMs: 10000, cooldownSec: 10, manaCost: 25,
      coef: 3.4, manaPower: 0.15, range: 8, radius: 8, coneDeg: 110, airLift: 0.85, knockback: 0.2, hits: 1, fxStyle: 'fan',
      effectShort: '전방 넓은 바람 참격 · 340% · 에어본', effectLong: '전방 8칸 넓은 부채꼴에 강한 바람 참격 — 공격력 340% + 마나 보정 피해와 에어본(띄우기)'
    },
    {
      id: 'spirit_totem_fan', baseId: 'spirit_totem', style: 'fan', job: 'shaman', slot: 3, unlock: 20, name: '돌풍 소용돌이', tier: 20,
      trigger: 'key_only', triggerShort: '지정 키 · 회오리 장판', triggerLong: '스킬 탭에서 지정한 키 — 8초 회전 회오리 장판(적 지속 피해 + 중앙 끌기 + 둔화)',
      cooldownMs: 18000, cooldownSec: 18, manaCost: 40,
      coef: 4.2, manaPower: 0.15, range: 9, radius: 4.5, durationTicks: 160, tickIntervalTicks: 20, slowTicks: 40, slowAmp: 0, pull: 0.35, fxStyle: 'fan',
      effectShort: '8초 회오리 장판 · 적 지속 피해·끌기·둔화', effectLong: '내 자리에 8초 회전 회오리 장판 — 반경 4.5칸 적에게 1초마다 420% + 마나 보정 피해(총량 분배), 중앙으로 끌어당기며 둔화(Slowness I 2초)'
    },
    {
      id: 'immortal_palace_fan', baseId: 'immortal_palace', style: 'fan', job: 'shaman', slot: 4, unlock: 30, name: '천풍 대선풍', tier: 30, ult: true,
      trigger: 'key_only', triggerShort: '지정 키 · 궁극기', triggerLong: '스킬 탭에서 지정한 키 — 거대 비취-황금 회오리 폭풍 4연타와 강한 넉백·둔화 (궁극기)',
      cooldownMs: 26000, cooldownSec: 26, manaCost: 70,
      coef: 1.7, hits: 4, manaPower: 0.15, range: 9, radius: 8, knockback: 1.3, slowTicks: 80, slowAmp: 1, fxStyle: 'fan',
      effectShort: '8칸 회오리 폭풍 4연타 · 170%×4 · 넉백/둔화 (궁극기)', effectLong: '거대 비취-황금 회오리 폭풍 — 반경 8칸 적에게 4연타(타격당 170% + 마나 보정, 총 680%), 강한 넉백과 둔화(Slowness II 4초)'
    }
  ]

  // forJob(jobId, style) — style 은 도적('single'/'dual') · 전사('shield'/'greatsword') · 궁수('shortbow'/'longbow') ·
  //   법사('staff'/'tome') · 도사('talisman'/'fan')에 의미가 있다. 다른 직업은 style 을 무시하고 항상 기존 5종을 돌려준다.
  function forJob(jobId, style) {
    var out = []
    var s = String(jobId || '')
    var st = String(style || '')
    var src = SKILLS
    if (s === 'rogue' && st === 'dual') src = DUAL_SKILLS
    else if (s === 'warrior' && st === 'greatsword') src = GREATSWORD_SKILLS
    else if (s === 'archer' && st === 'longbow') src = LONG_SKILLS
    else if (s === 'mage' && st === 'tome') src = TOME_SKILLS
    else if (s === 'shaman' && st === 'fan') src = FAN_SKILLS
    for (var i = 0; i < src.length; i++) {
      if (src[i].job === s) out.push(src[i])
    }
    out.sort(function (a, b) { return a.slot - b.slot })
    return out
  }
  function forJobStyle(jobId, style) {
    var j = String(jobId || '')
    if (j === 'rogue') return forJob(j, String(style || 'single'))
    if (j === 'warrior') return forJob(j, String(style || 'shield'))
    if (j === 'archer') return forJob(j, String(style || 'shortbow'))
    if (j === 'mage') return forJob(j, String(style || 'staff'))
    if (j === 'shaman') return forJob(j, String(style || 'talisman'))
    return forJob(j, '')
  }
  function allForJob(jobId) {
    var j = String(jobId || '')
    var out = forJob(j, 'single')
    if (j === 'rogue') {
      var d = forJob('rogue', 'dual')
      for (var i = 0; i < d.length; i++) out.push(d[i])
    } else if (j === 'warrior') {
      var g = forJob('warrior', 'greatsword')
      for (var k = 0; k < g.length; k++) out.push(g[k])
    } else if (j === 'archer') {
      var l = forJob('archer', 'longbow')
      for (var m = 0; m < l.length; m++) out.push(l[m])
    }
    if (j === 'mage') {
      var t = forJob('mage', 'tome')
      for (var k2 = 0; k2 < t.length; k2++) out.push(t[k2])
    }
    if (j === 'shaman') {
      var f = forJob('shaman', 'fan')
      for (var k3 = 0; k3 < f.length; k3++) out.push(f[k3])
    }
    return out
  }
  function allSkills() {
    var out = []
    var i
    for (i = 0; i < SKILLS.length; i++) out.push(SKILLS[i])
    for (i = 0; i < DUAL_SKILLS.length; i++) out.push(DUAL_SKILLS[i])
    for (i = 0; i < GREATSWORD_SKILLS.length; i++) out.push(GREATSWORD_SKILLS[i])
    for (i = 0; i < LONG_SKILLS.length; i++) out.push(LONG_SKILLS[i])
    for (i = 0; i < TOME_SKILLS.length; i++) out.push(TOME_SKILLS[i])
    for (i = 0; i < FAN_SKILLS.length; i++) out.push(FAN_SKILLS[i])
    return out
  }
  function byId(id) {
    var s = String(id || '')
    var i
    for (i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].id === s) return SKILLS[i]
    }
    for (i = 0; i < DUAL_SKILLS.length; i++) {
      if (DUAL_SKILLS[i].id === s) return DUAL_SKILLS[i]
    }
    for (i = 0; i < GREATSWORD_SKILLS.length; i++) {
      if (GREATSWORD_SKILLS[i].id === s) return GREATSWORD_SKILLS[i]
    }
    for (i = 0; i < LONG_SKILLS.length; i++) {
      if (LONG_SKILLS[i].id === s) return LONG_SKILLS[i]
    }
    for (i = 0; i < TOME_SKILLS.length; i++) {
      if (TOME_SKILLS[i].id === s) return TOME_SKILLS[i]
    }
    for (i = 0; i < FAN_SKILLS.length; i++) {
      if (FAN_SKILLS[i].id === s) return FAN_SKILLS[i]
    }
    return null
  }
  function bySlot(jobId, slot, style) {
    var list = forJob(jobId, style)
    for (var i = 0; i < list.length; i++) {
      if (list[i].slot === slot) return list[i]
    }
    return null
  }
  function coefOf(jobId) {
    var c = JOB_COEF[String(jobId || '')]
    return c || null
  }
  function weaponFixOf(jobId) {
    var v = WEAPON_ATK_FIX[String(jobId || '')]
    return v === undefined ? 0 : v
  }
  // 스탯 보정 합 — 이중 반영 제거(2026-12-22): 스탯은 속성 효과로만 들어가고
  // 스킬 공식은 최종 공격력을 읽는다. 호환용으로 함수만 남기고 항상 0.
  function statBonus(jobId, str, vit, agi, luk) {
    return 0
  }
  // 공격력(속성값)에서 스킬 기본 피해를 만든다 — coef 와 manaPower 반영
  function skillPower(jobId, attack, statBonusValue, coef, manaSpent, manaPower) {
    var c = coefOf(jobId)
    var p = c ? c.p : BASE_P
    var base = (Number(attack) || 0) * (p / BASE_P) + (Number(statBonusValue) || 0)
    var dmg = base * (Number(coef) || 0)
    if (manaSpent > 0 && manaPower > 0) dmg += (Number(manaSpent) || 0) * manaPower
    return dmg
  }

  return {
    VERSION: 1,
    DIM: DIM,
    CH_REQ: CH_REQ,
    BASE_P: BASE_P,
    ROLL_WINDOW_MS: ROLL_WINDOW_MS,
    SHIELD_WINDOW_MS: SHIELD_WINDOW_MS,
    BACKSTAB_WINDOW_MS: BACKSTAB_WINDOW_MS,
    JOB_COEF: JOB_COEF,
    WEAPON_ATK_FIX: WEAPON_ATK_FIX,
    SKILLS: SKILLS,
    DUAL_SKILLS: DUAL_SKILLS,
    GREATSWORD_SKILLS: GREATSWORD_SKILLS,
    LONG_SKILLS: LONG_SKILLS,
    TOME_SKILLS: TOME_SKILLS,
    FAN_SKILLS: FAN_SKILLS,
    forJob: forJob,
    forJobStyle: forJobStyle,
    allForJob: allForJob,
    allSkills: allSkills,
    byId: byId,
    bySlot: bySlot,
    coefOf: coefOf,
    weaponFixOf: weaponFixOf,
    statBonus: statBonus,
    skillPower: skillPower,
    // 서버 다리 그릇 — RpgSkill_Server_v1.js 가 castByKey 를 채운다 (SkillTab_Server 가 지정 단축키로 부름)
    srv: {}
  }
})()
