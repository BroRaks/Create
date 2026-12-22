// kubejs/startup_scripts/RpgSkill_Shared_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 10종(직업 5종 × 2) 공용 정의 (v1 · 2026-12-21)
//
//   필요: kubejs/startup_scripts/RpgJob_Shared_v1.js (직업 5종 · 마나 최대치)
//         kubejs/startup_scripts/RpgLevel_Shared_v1.js (RPG 레벨)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js (발동·쿨타임·마나·효과)
//            client_scripts/RpgSkill_Client_v1.js (마나 HUD · 구르기 신호)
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
//   전사  방패 돌진(Lv.1 · 방패로 막은 직후 공격, 마나 10) · 회전 베기(Lv.5 · 웅크리고 공격, 마나 15)
//   도적  뒤치기(Lv.1 · 적 뒤에서 공격, 마나 8)            · 그림자 이동(Lv.5 · 구르기 직후 우클릭, 마나 12)
//   궁수  관통 사격(Lv.1 · 웅크리고 활 우클릭, 마나 12)    · 다중 사격(Lv.5 · 공중에서 활 우클릭, 마나 15)
//   법사  화염구(Lv.1 · 지팡이 우클릭, 마나 25)            · 번개(Lv.5 · 공중에서 공격, 마나 35)
//   도사  회복진(Lv.1 · 웅크리고 우클릭, 마나 30)          · 결계(Lv.5 · 공중에서 우클릭, 마나 40)
//   · 새 단축키는 기본으로 등록하지 않는다(2026-12-22: 스킬 탭에서 유저가 직접 지정한 키만 SkillTab 이 발동).
//     전부 기존 공격·우클릭·구르기·방패 막기 상태로만 발동한다.
//   · 전 직업(전사·도적·궁수·법사·도사)이 스킬 발동에 마나를 쓴다 — 2026-12-22 "모든직업이 마나는 조금이라도 써야지".
//     부족하면 발동하지 않고 필요/현재 마나를 안내한다. 마나 비례 추가 피해(manaPower)는 법사·도사만 받는다(물리 직업 0).
//   · 모든 스킬은 RRPG 차원(kubejs:rrpg) 안에서만 발동한다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgSkill = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CH_REQ = 'rpg:skill'          // 클라이언트 → 서버 { act: 'rolled' }
  var BASE_P = 70                   // KubejsRPG skill_res_coef.json base
  var ROLL_WINDOW_MS = 2500         // 구르기 직후 스킬 허용 시간
  var SHIELD_WINDOW_MS = 2500       // 방패로 막은 직후 스킬 허용 시간
  var BACKSTAB_WINDOW_MS = 900      // 뒤치기 예약 피해 유지 시간

  // 직업별 스킬 공격력 몫(p%) 과 스탯 보정 — KubejsRPG skill_res_coef.json 의 p 값을 그대로 쓴다.
  var JOB_COEF = {
    warrior: { p: 72, str: 0.5, vit: 0.15, agi: 0, luk: 0 },
    rogue: { p: 76, str: 0, vit: 0, agi: 0.3, luk: 0.15 },
    archer: { p: 60, str: 0.15, vit: 0, agi: 0.45, luk: 0 },
    mage: { p: 63, str: 0, vit: 0, agi: 0.15, luk: 0.35 },
    shaman: { p: 70, str: 0, vit: 0.35, agi: 0, luk: 0.2 }
  }
  // 무기별 스킬 기본 위력 — 활(완충)·지팡이(마력)·부적(기운)은 속성 공격력이 낮아 보정한다.
  var WEAPON_ATK_FIX = { warrior: 0, rogue: 0, archer: 5, mage: 3, shaman: 2 }

  // trigger: 서버가 판정하는 발동 조건 키 (RpgSkill_Server_v1.js)
  // coef: 피해/회복 계수 · manaPower: 소모 마나 1당 더해지는 피해(회복량) — 법사·도사만 0 초과, 물리 직업은 0
  // range/radius: 블록 단위 · effectShort: 능력치 탭 한 줄 요약
  var SKILLS = [
    {
      id: 'shield_rush', job: 'warrior', slot: 0, name: '방패 돌진', unlock: 1,
      trigger: 'shield_attack', triggerShort: '방패로 막은 뒤 공격', triggerLong: '방패로 공격을 막은 뒤 2.5초 안에 공격',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 10,
      coef: 1.8, manaPower: 0, range: 5, radius: 2.2, knockback: 1.15,
      effectShort: '5칸 돌진 · 180% 피해 · 넉백', effectLong: '바라보는 방향으로 5칸 돌진하며 지나가는 적에게 공격력 180% 피해와 넉백'
    },
    {
      id: 'whirl_slash', job: 'warrior', slot: 1, name: '회전 베기', unlock: 5,
      trigger: 'crouch_attack', triggerShort: '웅크리고 공격', triggerLong: '웅크린 채(Shift) 공격',
      cooldownMs: 6000, cooldownSec: 6, manaCost: 15,
      coef: 1.5, manaPower: 0, range: 4.5, radius: 4.5, knockback: 0.35,
      effectShort: '반경 4.5칸 · 150% 피해', effectLong: '내 둘레 4.5칸 안 모든 적에게 공격력 150% 피해'
    },
    {
      id: 'backstab', job: 'rogue', slot: 0, name: '뒤치기', unlock: 1,
      trigger: 'behind_attack', triggerShort: '적 뒤에서 공격', triggerLong: '적의 등 뒤(시야 110° 밖)에서 공격',
      cooldownMs: 4000, cooldownSec: 4, manaCost: 8,
      coef: 1.7, manaPower: 0, range: 4, radius: 0, knockback: 0,
      effectShort: '추가 피해 170%', effectLong: '적의 뒤에서 공격하면 일반 공격에 공격력 170% 추가 피해'
    },
    {
      id: 'shadow_step', job: 'rogue', slot: 1, name: '그림자 이동', unlock: 5,
      trigger: 'roll_right', triggerShort: '구르기 뒤 우클릭', triggerLong: '구르기(Combat Roll) 직후 2.5초 안에 우클릭',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 12,
      coef: 0, manaPower: 0, range: 7, radius: 0, knockback: 0,
      effectShort: '시선 방향 7칸 순간이동', effectLong: '바라보는 방향으로 최대 7칸 순간이동(벽 앞에서 멈춤)'
    },
    {
      id: 'pierce_shot', job: 'archer', slot: 0, name: '관통 사격', unlock: 1,
      trigger: 'crouch_right', triggerShort: '웅크리고 활 우클릭', triggerLong: '웅크린 채(Shift) 궁수 활로 우클릭',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 12,
      coef: 2.0, manaPower: 0, range: 24, radius: 1.0, knockback: 0,
      effectShort: '24칸 직선 관통 · 200%', effectLong: '바라보는 방향 24칸 직선 위 모든 적에게 공격력 200% 피해'
    },
    {
      id: 'multi_shot', job: 'archer', slot: 1, name: '다중 사격', unlock: 5,
      trigger: 'air_right', triggerShort: '공중에서 활 우클릭', triggerLong: '점프해 떠 있는 동안 궁수 활로 우클릭',
      cooldownMs: 7000, cooldownSec: 7, manaCost: 15,
      coef: 1.15, manaPower: 0, range: 14, radius: 0.5, knockback: 0, rays: 3, spreadDeg: 14,
      effectShort: '부채꼴 3발 · 각 115%', effectLong: '좌우 14°로 퍼지는 3갈래 사격 — 각 갈래 14칸 · 115% 피해(한 적은 한 갈래만)'
    },
    {
      id: 'fireball', job: 'mage', slot: 0, name: '화염구', unlock: 1,
      trigger: 'right', triggerShort: '지팡이 우클릭', triggerLong: '법사 지팡이를 들고 우클릭',
      cooldownMs: 5000, cooldownSec: 5, manaCost: 25,
      coef: 2.0, manaPower: 0.25, range: 16, radius: 3.2, knockback: 0.3,
      effectShort: '화염구 폭발 · 반경 3.2칸 200%', effectLong: '바라보는 쪽 16칸까지 날아가 터지는 화염구 — 터진 자리 3.2칸 안 모든 적에게 공격력 200% + 마나 보정 피해'
    },
    {
      id: 'lightning', job: 'mage', slot: 1, name: '번개', unlock: 5,
      trigger: 'air_attack', triggerShort: '공중에서 공격', triggerLong: '점프해 떠 있는 동안 공격',
      cooldownMs: 8000, cooldownSec: 8, manaCost: 35,
      coef: 2.3, manaPower: 0.25, range: 6, radius: 0, knockback: 0,
      effectShort: '단일 낙뢰 · 230% 피해', effectLong: '공중에서 공격한 대상에게 낙뢰 — 공격력 230% + 마나 보정 고피해'
    },
    {
      id: 'heal_field', job: 'shaman', slot: 0, name: '회복진', unlock: 1,
      trigger: 'crouch_right', triggerShort: '웅크리고 우클릭', triggerLong: '웅크린 채(Shift) 도사 부적검으로 우클릭',
      cooldownMs: 12000, cooldownSec: 12, manaCost: 30,
      coef: 2.6, manaPower: 0.15, range: 5, radius: 5, durationTicks: 160, healIntervalTicks: 20,
      effectShort: '반경 5칸 · 8초 회복 장판', effectLong: '내 둘레 5칸에 8초 회복진 — 나와 파티원을 1초마다 회복(회복량 = 계수 260% + 마나 보정)'
    },
    {
      id: 'barrier', job: 'shaman', slot: 1, name: '결계', unlock: 5,
      trigger: 'air_right', triggerShort: '공중에서 우클릭', triggerLong: '점프해 떠 있는 동안 도사 부적검으로 우클릭',
      cooldownMs: 18000, cooldownSec: 18, manaCost: 40,
      coef: 0, manaPower: 0, range: 8, radius: 8, durationTicks: 160, reduce: 0.25,
      effectShort: '파티 8칸 · 8초 받는 피해 -25%', effectLong: '나와 8칸 안 파티원에게 8초 결계 — 받는 피해 25% 감소'
    }
  ]

  function forJob(jobId) {
    var out = []
    var s = String(jobId || '')
    for (var i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].job === s) out.push(SKILLS[i])
    }
    out.sort(function (a, b) { return a.slot - b.slot })
    return out
  }
  function byId(id) {
    var s = String(id || '')
    for (var i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].id === s) return SKILLS[i]
    }
    return null
  }
  function bySlot(jobId, slot) {
    var list = forJob(jobId)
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
    VERSION: VERSION,
    DIM: DIM,
    CH_REQ: CH_REQ,
    BASE_P: BASE_P,
    ROLL_WINDOW_MS: ROLL_WINDOW_MS,
    SHIELD_WINDOW_MS: SHIELD_WINDOW_MS,
    BACKSTAB_WINDOW_MS: BACKSTAB_WINDOW_MS,
    JOB_COEF: JOB_COEF,
    WEAPON_ATK_FIX: WEAPON_ATK_FIX,
    SKILLS: SKILLS,
    forJob: forJob,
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
