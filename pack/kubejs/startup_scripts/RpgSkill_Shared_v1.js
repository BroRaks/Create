// kubejs/startup_scripts/RpgSkill_Shared_v1.js
// ⚔️ RRPG SP 기반 12트리 스킬 — 공용 정의 (v2 · 2026-12-24)
//
//   필요: kubejs/startup_scripts/RpgJob_Shared_v1.js (직업 4종 · 전직 8종)
//         kubejs/startup_scripts/RpgLevel_Shared_v1.js (RPG 레벨 · 레벨업당 2 SP · Lv.0 시작)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js (발동·쿨타임·마나·효과·SP 투자)
//            server_scripts/RpgSkillTier_Server_v1.js (상위 스킬 실행)
//            server_scripts/SkillTab_Server_v1.js (스킬 탭 SP 적용 · 원자 검증)
//            client_scripts/SkillTab_Client_v1.js (12트리 스킬 창 · Lv.1~5 투자)
//            client_scripts/RpgHud_Client_v1.js (하단 단축키 5칸)
//
// ── 2026-12-24 형락님 확정 사양 ────────────────────────────────────
//   · 레벨당 2 SP (2026-12-25 — Lv.0 시작과 함께 1 → 2 상향) — 레벨에 닿으면 스킬이
//     자동으로 열리던 방식을 없애고, 플레이어가 스킬 창에서 SP를 직접 찍는다. 총 SP = level × 2.
//   · 스킬당 최대 5레벨(5 SP) — Lv.1 이 기본이고, Lv.2 → Lv.5 마다 피해 계수 +15%/Lv,
//     지속·회전 시간 +10%/Lv 로 커진다 (atLevel).
//   · 해금 레벨 제한 유지 · 티어당 4개:
//       전직 전(Lv.1~19) 4직업 베이스 트리 4개 — 전사·도적·궁수·법사
//         각 트리 4티어(Lv.1 · 5 · 10 · 15) × 4스킬 = 16스킬
//       전직 후(Lv.20+) 8전직 전용 트리 8개 — 수호기사·광전사·암살자·쌍검사·레인저·저격수·원소술사·성직자
//         각 트리 2티어(Lv.20 · 30) × 4스킬 = 8스킬
//       → 12트리 128스킬. 기존 40스킬(8트리 × 5)은 전직 트리의 Lv.20(4종)·Lv.30(궁극기 1종)으로 옮기고
//         Lv.30 에 신규 3종을 더했다.
//   · 새 스킬도 모두 기존 핸들러(baseId) 를 쓴다 — 실행은 baseId, 연출은 핸들러가 내보내는 원형 id.
//   · 저장 키 규약(SkillTab_Shared · RpgSkill_Server 공통):
//       persistentData int  'raks_skill_lv_<스킬 id>'  0~5  (투자한 스킬 레벨)
//       persistentData int  'raks_skill_sp'            누적 투자 SP 표식
//
// ── 값의 뜻 (KubejsRPG 이식 그대로) ────────────────────────────────
//   · 피해 = (공격력 × p/70) × 계수 + 소모 마나 × 마나 몫(manaPower, 0 초과는 마법 계열만).
//     p: 전사 72 · 도적 76 · 궁수 60 · 법사 63
//   · trigger 는 전부 'key_only' — 스킬 창에서 지정한 단축키(1~5칸)로만 발동한다.
//     법사(mage) 원소술사(staff) 스킬은 단축키로 선택(프라이밍) → 우클릭 캐스팅(RpgMageCast 가 발동),
//     성직자(tome) 스킬과 전직 전 베이스 마법은 instant(즉시 발동).
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgSkill = (function () {
  var VERSION = 2
  var DIM = 'kubejs:rrpg'
  var CH_REQ = 'rpg:skill'          // 호환용 상수(미사용)
  var BASE_P = 70
  // ── SP 규칙 ──────────────────────────────────────────────────────
  var MAX_SKILL_LV = 5              // 스킬당 최대 5레벨 (5 SP)
  var SP_PER_LEVEL = 2              // 2026-12-25 레벨업당 2 SP — Lv.0 시작 · 총 SP = level × 2
  var LV_COEF_STEP = 0.15           // Lv.1 → Lv.5: 계수 +15% / Lv
  var LV_DUR_STEP = 0.10            // Lv.1 → Lv.5: 지속·회전 시간 +10% / Lv
  var TIERS_BASE = [1, 5, 10, 15]   // 전직 전 — Lv.1·5·10·15 티어 (티어당 4개)
  var TIERS_ADV = [20, 30]          // 전직 후 — Lv.20·30 티어 (티어당 4개)
  var K_SKILL_LV_PREFIX = 'raks_skill_lv_'
  var K_SP_TOTAL = 'raks_skill_sp'
  var ADV_TREE_IDS = ['guardian', 'berserker', 'assassin', 'dualist', 'ranger', 'sniper', 'elementalist', 'priest']
  var BASE_TREE_IDS = ['warrior', 'rogue', 'archer', 'mage']
  // ── 2026-12-30 전 직업 Lv.1 회피 선택 — 「구르기」 / 「스텝」 (상호 배타 택1) ──
  //   common: true · job: '*' · tree: 'common' — 직업 4종·전직 8종 어디서나 Lv.1(SP 1)부터 배운다.
  //   exclusive: 'evade' — 하나를 배우면 다른 하나는 잠기고, 스킬 초기화로만 다시 고른다.
  var EVADE_GROUP = 'evade'
  var EVADE_IDS = ['evade_roll', 'evade_step']
  var EVADE_COUNTERPART = { evade_roll: 'evade_step', evade_step: 'evade_roll' }

  // 직업별 스킬 공격력 몫(p%) — KubejsRPG skill_res_coef.json 의 p 값을 그대로 쓴다.
  var JOB_COEF = {
    warrior: { p: 72, str: 0.5, vit: 0.15, agi: 0, luk: 0 },
    rogue: { p: 76, str: 0, vit: 0, agi: 0.3, luk: 0.15 },
    archer: { p: 60, str: 0.15, vit: 0, agi: 0.45, luk: 0 },
    mage: { p: 63, str: 0, vit: 0, agi: 0.3, luk: 0.6 }
  }
  // 무기별 스킬 기본 위력 보정 — 활·지팡이는 속성 공격력이 낮아 보정한다.
  var WEAPON_ATK_FIX = { warrior: 0, rogue: 0, archer: 5, mage: 3 }

  // ── 12트리 정의 ───────────────────────────────────────────────────
  //   kind: 'base'(전직 전 직업 트리) · 'adv'(전직 후 전용 트리)
  //   tiers: 이 트리의 티어(해금 레벨) 목록 — 티어마다 4스킬
  var TREES = [
    { id: 'warrior', kind: 'base', job: 'warrior', style: 'base', label: '전사', tiers: [1, 5, 10, 15], desc: '전사 베이스 스킬 트리' },
    { id: 'rogue', kind: 'base', job: 'rogue', style: 'base', label: '도적', tiers: [1, 5, 10, 15], desc: '도적 베이스 스킬 트리' },
    { id: 'archer', kind: 'base', job: 'archer', style: 'base', label: '궁수', tiers: [1, 5, 10, 15], desc: '궁수 베이스 스킬 트리' },
    { id: 'mage', kind: 'base', job: 'mage', style: 'base', label: '법사', tiers: [1, 5, 10, 15], desc: '법사 베이스 스킬 트리' },
    { id: 'guardian', kind: 'adv', job: 'warrior', style: 'shield', label: '수호기사', tiers: [20, 30], desc: '방패로 파티를 지키는 수호기사' },
    { id: 'berserker', kind: 'adv', job: 'warrior', style: 'greatsword', label: '광전사', tiers: [20, 30], desc: '화염과 함께 베는 대검 광전사' },
    { id: 'assassin', kind: 'adv', job: 'rogue', style: 'single', label: '암살자', tiers: [20, 30], desc: '한 명을 노리는 단도 암살자' },
    { id: 'dualist', kind: 'adv', job: 'rogue', style: 'dual', label: '쌍검사', tiers: [20, 30], desc: '두 자루로 몰아치는 쌍검사' },
    { id: 'ranger', kind: 'adv', job: 'archer', style: 'shortbow', label: '레인저', tiers: [20, 30], desc: '빠른 연사와 기동의 레인저' },
    { id: 'sniper', kind: 'adv', job: 'archer', style: 'longbow', label: '저격수', tiers: [20, 30], desc: '멀리서 꿰뚫는 저격수' },
    { id: 'elementalist', kind: 'adv', job: 'mage', style: 'staff', label: '원소술사', tiers: [20, 30], desc: '원소로 광역을 불태우는 원소술사' },
    { id: 'priest', kind: 'adv', job: 'mage', style: 'tome', label: '성직자', tiers: [20, 30], desc: '치유와 보호의 성직자' }
  ]

  // ── 128스킬 정의 ─────────────────────────────────────────────────
  //   id = 고유 스킬 id · baseId = 실행 핸들러 원형(서버 dispatch) · tree = 소속 트리 id
  //   tier = 해금 레벨(unlock 과 같다) · slot = 티어 안 순서 0~3
  //   ult: true = Lv.30 궁극기
  var SKILLS = [
    // ── 2026-12-30 Lv.1 전 직업 공통 회피 — 「구르기」 / 「스텝」 중 하나 (상호 배타) ──
    //   evadeDist(칸) · iframeTicks(무적 1틱=50ms, 소수 가능) · cooldownMs 는 스킬 레벨마다 성장한다 (atLevel).
    //     거리 = evadeDist(Lv.1) → evadeDistMax(Lv.5) 선형 보간 · 쿨타임 = cooldownMs(Lv.1) → cooldownMsMax(Lv.5) 선형 보간
    //     무적 = iframeTicks(Lv.1) → iframeTicksMax(Lv.5) 선형 보간 (구르기 5.6→12틱 = 0.28→0.60초 · 스텝 2.8→6틱 = 0.14→0.30초)
    //   구르기: 긴 거리 · 넉넉한 무적 · 긴 쿨타임 / 스텝: 짧은 거리 · 짧은 무적 · 짧은 쿨타임 · 적은 마나.
    { id: 'evade_roll', baseId: 'evade_roll', tree: 'common', tier: 1, unlock: 1, slot: 0, job: '*', common: true, exclusive: 'evade', style: 'evade', name: '구르기', trigger: 'key_only', triggerShort: '지정 키 · 구르기', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 2.4칸 구르기 · 잠깐 무적', cooldownMs: 12000, cooldownSec: 12, cooldownMsMax: 8000, manaCost: 30, coef: 0, manaPower: 0, range: 2.4, radius: 0, knockback: 0, hits: 0, evadeDist: 2.4, evadeDistMax: 4, iframeTicks: 5.6, iframeTicksMax: 12, fxStyle: 'evade', effectShort: '전방 2.4칸 구르기 · 무적 0.28초', effectLong: '바라보는 방향으로 구르며 잠깐 무적 — 낙하·세계 밖·kill 피해는 무적 제외 · 마나 30 · 레벨이 오를 때마다 거리·쿨타임·무적 성장 (Lv.1 2.4칸·12초·0.28초 → Lv.5 4칸·8초·0.6초)' },
    { id: 'evade_step', baseId: 'evade_step', tree: 'common', tier: 1, unlock: 1, slot: 0, job: '*', common: true, exclusive: 'evade', style: 'evade', name: '스텝', trigger: 'key_only', triggerShort: '지정 키 · 스텝', triggerLong: '스킬 탭에서 지정한 키 — 바라보는 방향으로 1.2칸 빠른 스텝 · 잠깐 무적', cooldownMs: 6000, cooldownSec: 6, cooldownMsMax: 4000, manaCost: 15, coef: 0, manaPower: 0, range: 1.2, radius: 0, knockback: 0, hits: 0, evadeDist: 1.2, evadeDistMax: 2, iframeTicks: 2.8, iframeTicksMax: 6, fxStyle: 'evade', effectShort: '전방 1.2칸 스텝 · 무적 0.14초', effectLong: '바라보는 방향으로 빠르게 스텝 — 낙하·세계 밖·kill 피해는 무적 제외 · 마나 15 · 레벨이 오를 때마다 거리·쿨타임·무적 성장 (Lv.1 1.2칸·6초·0.14초 → Lv.5 2칸·4초·0.3초)' },
    { id: 'w_slash', baseId: 'whirl_slash', tree: 'warrior', tier: 1, unlock: 1, slot: 0, job: 'warrior', style: 'shield', name: '검 휘두르기', trigger: 'key_only', triggerShort: '지정 키 · 검 휘두르기', triggerLong: '스킬 탭에서 지정한 키 — 내 둘레 360° 검 휘두르기', cooldownMs: 4000, cooldownSec: 4, manaCost: 5, coef: 1, manaPower: 0, range: 0, radius: 3.2, knockback: 0.5, fxStyle: 'shield', effectShort: '내 둘레 360° 검 휘두르기', effectLong: '내 둘레 360° 검 휘두르기 — 공격력 100% 피해 · 쿨타임 4초 · 마나 5 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_bash', baseId: 'earth_shatter', tree: 'warrior', tier: 1, unlock: 1, slot: 1, job: 'warrior', style: 'shield', name: '방패 치기', trigger: 'key_only', triggerShort: '지정 키 · 방패 치기', triggerLong: '스킬 탭에서 지정한 키 — 전방 원뿔 방패 강타 · 둔화', cooldownMs: 6000, cooldownSec: 6, manaCost: 7, coef: 1.1, manaPower: 0, range: 4.5, radius: 2.6, knockback: 0.4, slowTicks: 40, resistTicks: 40, fxStyle: 'shield', effectShort: '전방 원뿔 방패 강타 · 둔화', effectLong: '전방 원뿔 방패 강타 · 둔화 — 공격력 110% 피해 · 쿨타임 6초 · 마나 7 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_rush', baseId: 'shield_rush', tree: 'warrior', tier: 1, unlock: 1, slot: 2, job: 'warrior', style: 'shield', name: '돌진 박치기', trigger: 'key_only', triggerShort: '지정 키 · 돌진 박치기', triggerLong: '스킬 탭에서 지정한 키 — 전방 돌진 박치기 · 넉백', cooldownMs: 6000, cooldownSec: 6, manaCost: 7, coef: 1.3, manaPower: 0, range: 4, radius: 2, knockback: 0.9, resistTicks: 40, fxStyle: 'shield', effectShort: '전방 돌진 박치기 · 넉백', effectLong: '전방 돌진 박치기 · 넉백 — 공격력 130% 피해 · 쿨타임 6초 · 마나 7 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_leap', baseId: 'shield_rush', tree: 'warrior', tier: 1, unlock: 1, slot: 3, job: 'warrior', style: 'greatsword', name: '내려찍기', trigger: 'key_only', triggerShort: '지정 키 · 내려찍기', triggerLong: '스킬 탭에서 지정한 키 — 짧은 도약 내려찍기 충격파', cooldownMs: 7000, cooldownSec: 7, manaCost: 8, coef: 1.5, manaPower: 0, range: 4.2, radius: 2.4, knockback: 0.4, hits: 1, airLift: 0.22, fxStyle: 'greatsword', effectShort: '짧은 도약 내려찍기 충격파', effectLong: '짧은 도약 내려찍기 충격파 — 공격력 150% 피해 · 쿨타임 7초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_sweep', baseId: 'whirl_slash', tree: 'warrior', tier: 5, unlock: 5, slot: 0, job: 'warrior', style: 'greatsword', name: '넓게 베기', trigger: 'key_only', triggerShort: '지정 키 · 넓게 베기', triggerLong: '스킬 탭에서 지정한 키 — 전방 120° 넓은 부채꼴 베기', cooldownMs: 6000, cooldownSec: 6, manaCost: 9, coef: 1.5, manaPower: 0, range: 4.6, radius: 4.6, knockback: 0.5, coneDeg: 120, coneDot: 0.5, fxStyle: 'greatsword', effectShort: '전방 120° 넓은 부채꼴 베기', effectLong: '전방 120° 넓은 부채꼴 베기 — 공격력 150% 피해 · 쿨타임 6초 · 마나 9 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_quake', baseId: 'earth_shatter', tree: 'warrior', tier: 5, unlock: 5, slot: 1, job: 'warrior', style: 'greatsword', name: '대지 가르기', trigger: 'key_only', triggerShort: '지정 키 · 대지 가르기', triggerLong: '스킬 탭에서 지정한 키 — 지면 강타 충격파 · 에어본', cooldownMs: 8000, cooldownSec: 8, manaCost: 11, coef: 2, manaPower: 0, range: 4.5, radius: 3, knockback: 0.25, airLift: 0.4, fxStyle: 'greatsword', effectShort: '지면 강타 충격파 · 에어본', effectLong: '지면 강타 충격파 · 에어본 — 공격력 200% 피해 · 쿨타임 8초 · 마나 11 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_guard', baseId: 'iron_roar', tree: 'warrior', tier: 5, unlock: 5, slot: 2, job: 'warrior', style: 'shield', name: '방패 태세', trigger: 'key_only', triggerShort: '지정 키 · 방패 태세', triggerLong: '스킬 탭에서 지정한 키 — 5초 방어 태세 · 파티 받는 피해 감소', cooldownMs: 14000, cooldownSec: 14, manaCost: 12, coef: 0, manaPower: 0, range: 5, radius: 5, knockback: 0, durationTicks: 100, reduce: 0.15, fxStyle: 'shield', effectShort: '5초 방어 태세 · 파티 받는 피해 감소', effectLong: '5초 방어 태세 · 파티 받는 피해 감소 — 5초 방어 태세 · 파티 받는 피해 감소 · 쿨타임 14초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_roar', baseId: 'iron_roar', tree: 'warrior', tier: 5, unlock: 5, slot: 3, job: 'warrior', style: 'greatsword', name: '전투의 함성', trigger: 'key_only', triggerShort: '지정 키 · 전투의 함성', triggerLong: '스킬 탭에서 지정한 키 — 주변 함성 피해 · 4초 힘 I', cooldownMs: 14000, cooldownSec: 14, manaCost: 12, coef: 0.6, manaPower: 0, range: 4, radius: 4, knockback: 0, durationTicks: 80, fxStyle: 'greatsword', effectShort: '주변 함성 피해 · 4초 힘 I', effectLong: '주변 함성 피해 · 4초 힘 I — 공격력 60% 피해 · 쿨타임 14초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_storm', baseId: 'whirl_slash', tree: 'warrior', tier: 10, unlock: 10, slot: 0, job: 'warrior', style: 'shield', name: '폭풍 회전베기', trigger: 'key_only', triggerShort: '지정 키 · 폭풍 회전베기', triggerLong: '스킬 탭에서 지정한 키 — 넓은 360° 회전베기 · 강한 넉백', cooldownMs: 7000, cooldownSec: 7, manaCost: 14, coef: 1.6, manaPower: 0, range: 0, radius: 4.4, knockback: 1, fxStyle: 'shield', effectShort: '넓은 360° 회전베기 · 강한 넉백', effectLong: '넓은 360° 회전베기 · 강한 넉백 — 공격력 160% 피해 · 쿨타임 7초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_crush', baseId: 'earth_shatter', tree: 'warrior', tier: 10, unlock: 10, slot: 1, job: 'warrior', style: 'greatsword', name: '충격파 내려찍기', trigger: 'key_only', triggerShort: '지정 키 · 충격파 내려찍기', triggerLong: '스킬 탭에서 지정한 키 — 전방 대형 충격파 · 높이 띄우기', cooldownMs: 10000, cooldownSec: 10, manaCost: 16, coef: 2.8, manaPower: 0, range: 5.5, radius: 3.5, knockback: 0.3, airLift: 0.7, fxStyle: 'greatsword', effectShort: '전방 대형 충격파 · 높이 띄우기', effectLong: '전방 대형 충격파 · 높이 띄우기 — 공격력 280% 피해 · 쿨타임 10초 · 마나 16 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_bulwark', baseId: 'iron_roar', tree: 'warrior', tier: 10, unlock: 10, slot: 2, job: 'warrior', style: 'shield', name: '철벽의 맹세', trigger: 'key_only', triggerShort: '지정 키 · 철벽의 맹세', triggerLong: '스킬 탭에서 지정한 키 — 7초 파티 결계 · 보호막', cooldownMs: 18000, cooldownSec: 18, manaCost: 18, coef: 0, manaPower: 0, range: 6, radius: 6, knockback: 0, durationTicks: 140, absorbAmp: 1, reduce: 0.2, fxStyle: 'shield', effectShort: '7초 파티 결계 · 보호막', effectLong: '7초 파티 결계 · 보호막 — 7초 파티 결계 · 보호막 · 쿨타임 18초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_charge', baseId: 'shield_rush', tree: 'warrior', tier: 10, unlock: 10, slot: 3, job: 'warrior', style: 'shield', name: '관통 돌격', trigger: 'key_only', triggerShort: '지정 키 · 관통 돌격', triggerLong: '스킬 탭에서 지정한 키 — 6칸 관통 돌격 · 강한 넉백', cooldownMs: 9000, cooldownSec: 9, manaCost: 15, coef: 2.3, manaPower: 0, range: 6, radius: 2.4, knockback: 1.1, resistTicks: 60, fxStyle: 'shield', effectShort: '6칸 관통 돌격 · 강한 넉백', effectLong: '6칸 관통 돌격 · 강한 넉백 — 공격력 230% 피해 · 쿨타임 9초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_giant', baseId: 'earth_shatter', tree: 'warrior', tier: 15, unlock: 15, slot: 0, job: 'warrior', style: 'greatsword', name: '거인의 일격', trigger: 'key_only', triggerShort: '지정 키 · 거인의 일격', triggerLong: '스킬 탭에서 지정한 키 — 거대한 일격 · 광범위 에어본', cooldownMs: 11000, cooldownSec: 11, manaCost: 20, coef: 3.4, manaPower: 0, range: 5.5, radius: 3.2, knockback: 0.35, airLift: 0.75, fxStyle: 'greatsword', effectShort: '거대한 일격 · 광범위 에어본', effectLong: '거대한 일격 · 광범위 에어본 — 공격력 340% 피해 · 쿨타임 11초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_fury', baseId: 'iron_roar', tree: 'warrior', tier: 15, unlock: 15, slot: 1, job: 'warrior', style: 'greatsword', name: '투지의 포효', trigger: 'key_only', triggerShort: '지정 키 · 투지의 포효', triggerLong: '스킬 탭에서 지정한 키 — 폭발하는 포효 · 7초 힘 II', cooldownMs: 18000, cooldownSec: 18, manaCost: 22, coef: 1.5, manaPower: 0, range: 5.5, radius: 5.5, knockback: 0, durationTicks: 140, strengthAmp: 1, fxStyle: 'greatsword', effectShort: '폭발하는 포효 · 7초 힘 II', effectLong: '폭발하는 포효 · 7초 힘 II — 공격력 150% 피해 · 쿨타임 18초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_rampart', baseId: 'lava_cleave', tree: 'warrior', tier: 15, unlock: 15, slot: 2, job: 'warrior', style: 'shield', name: '불굴의 방패벽', trigger: 'key_only', triggerShort: '지정 키 · 불굴의 방패벽', triggerLong: '스킬 탭에서 지정한 키 — 거대 방패벽 전개 · 파티 저항 II·흡수 II', cooldownMs: 22000, cooldownSec: 22, manaCost: 26, coef: 2.2, manaPower: 0, range: 7, radius: 7, knockback: 1.2, resistAmp: 1, durationTicks: 140, absorbAmp: 1, fxStyle: 'shield', effectShort: '거대 방패벽 전개 · 파티 저항 II·흡수 II', effectLong: '거대 방패벽 전개 · 파티 저항 II·흡수 II — 공격력 220% 피해 · 쿨타임 22초 · 마나 26 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'w_breach', baseId: 'shield_rush', tree: 'warrior', tier: 15, unlock: 15, slot: 3, job: 'warrior', style: 'shield', name: '성벽 돌파', trigger: 'key_only', triggerShort: '지정 키 · 성벽 돌파', triggerLong: '스킬 탭에서 지정한 키 — 7칸 성벽 돌파 · 최강 넉백', cooldownMs: 12000, cooldownSec: 12, manaCost: 20, coef: 2.9, manaPower: 0, range: 7, radius: 2.8, knockback: 1.3, resistTicks: 80, fxStyle: 'shield', effectShort: '7칸 성벽 돌파 · 최강 넉백', effectLong: '7칸 성벽 돌파 · 최강 넉백 — 공격력 290% 피해 · 쿨타임 12초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    // 2026-12-25 도적 1차 리워크 — 티어당 2스킬 (1렙: 연속 찌르기 · 그림자 이동 / 5렙: 암습 · 연막). 뒤 티어는 추후 재작성 예정.
    { id: 'r_stab', baseId: 'rapid_thrust', tree: 'rogue', tier: 1, unlock: 1, slot: 0, job: 'rogue', style: 'single', name: '연속 찌르기', trigger: 'key_only', triggerShort: '지정 키 · 연속 찌르기', triggerLong: '스킬 탭에서 지정한 키 — 전방에 2연속으로 찌르기 공격', cooldownMs: 3500, cooldownSec: 3.5, manaCost: 5, coef: 0.72, manaPower: 0, range: 4, radius: 1.2, knockback: 0, hits: 2, fxStyle: 'single', effectShort: '전방 2연속 찌르기', effectLong: '전방 2연속 찌르기 — 공격력 72% 피해 ×2 · 쿨타임 3.5초 · 마나 5 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_dash', baseId: 'shadow_step', tree: 'rogue', tier: 1, unlock: 1, slot: 1, job: 'rogue', style: 'dual', name: '그림자 이동', trigger: 'key_only', triggerShort: '지정 키 · 그림자 이동', triggerLong: '스킬 탭에서 지정한 키 — 전방 5칸 대시 베기', cooldownMs: 5000, cooldownSec: 5, manaCost: 6, coef: 1, manaPower: 0, range: 5, radius: 1.4, knockback: 0, hits: 1, dashWidth: 1.4, fxStyle: 'dual', effectShort: '전방 5칸 대시 베기', effectLong: '전방 5칸 대시 베기 — 공격력 100% 피해 · 쿨타임 5초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_shadow', baseId: 'ambush_teleport', tree: 'rogue', tier: 5, unlock: 5, slot: 0, job: 'rogue', style: 'single', name: '암습', trigger: 'key_only', triggerShort: '지정 키 · 암습', triggerLong: '스킬 탭에서 지정한 키 — 10칸 내 적 등 뒤로 순간이동 · 다음 공격 +80%', cooldownMs: 9000, cooldownSec: 9, manaCost: 10, coef: 0, manaPower: 0, range: 10, radius: 0, knockback: 0, hits: 1, ambushCoef: 0.8, ambushWindowMs: 5000, fxStyle: 'single', effectShort: '적 등 뒤 순간이동 · 다음 공격 +80%', effectLong: '적 등 뒤 순간이동 · 다음 공격 +80% — 10칸 내 적 등 뒤로 순간이동 후 5초 안 다음 공격 +80% 피해 · 쿨타임 9초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_veil', baseId: 'stealth_veil', tree: 'rogue', tier: 5, unlock: 5, slot: 1, job: 'rogue', style: 'single', name: '연막', trigger: 'key_only', triggerShort: '지정 키 · 연막', triggerLong: '스킬 탭에서 지정한 키 — 연막을 피우고 5초간 은신 · 은신 일격 +30%', cooldownMs: 14000, cooldownSec: 14, manaCost: 10, coef: 0, manaPower: 0, range: 4, radius: 4, knockback: 0, hits: 1, durationTicks: 100, stealthBonus: 0.3, fxStyle: 'single', effectShort: '연막 + 5초 은신 · 은신 일격 +30%', effectLong: '연막 + 5초 은신 · 은신 일격 +30% — 연막을 피우고 5초간 은신 상태 진입, 은신 상태로 적 타격 시 추가 데미지 +30% 후 해제 · 쿨타임 14초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_vital', baseId: 'backstab', tree: 'rogue', tier: 10, unlock: 10, slot: 0, job: 'rogue', style: 'single', name: '급소 찌르기', trigger: 'key_only', triggerShort: '지정 키 · 급소 찌르기', triggerLong: '스킬 탭에서 지정한 키 — 급소를 노린 강한 단일 찌르기', cooldownMs: 7000, cooldownSec: 7, manaCost: 14, coef: 2.4, manaPower: 0, range: 4.5, radius: 0, knockback: 0, hits: 1, fxStyle: 'single', effectShort: '급소를 노린 강한 단일 찌르기', effectLong: '급소를 노린 강한 단일 찌르기 — 공격력 240% 피해 · 쿨타임 7초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_venom10', baseId: 'venom_flurry', tree: 'rogue', tier: 10, unlock: 10, slot: 1, job: 'rogue', style: 'single', name: '맹독 상처', trigger: 'key_only', triggerShort: '지정 키 · 맹독 상처', triggerLong: '스킬 탭에서 지정한 키 — 깊은 맹독 찌르기 · 독 II 5초', cooldownMs: 8000, cooldownSec: 8, manaCost: 15, coef: 2, manaPower: 0, range: 4.5, radius: 0, knockback: 0, hits: 1, poisonTicks: 100, poisonAmp: 1, fxStyle: 'single', effectShort: '깊은 맹독 찌르기 · 독 II 5초', effectLong: '깊은 맹독 찌르기 · 독 II 5초 — 공격력 200% 피해 · 쿨타임 8초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_dance10', baseId: 'venom_flurry', tree: 'rogue', tier: 10, unlock: 10, slot: 2, job: 'rogue', style: 'dual', name: '쌍검 난무', trigger: 'key_only', triggerShort: '지정 키 · 쌍검 난무', triggerLong: '스킬 탭에서 지정한 키 — 전방 4연속 쌍검 난무 · 중독', cooldownMs: 8000, cooldownSec: 8, manaCost: 15, coef: 0.62, manaPower: 0, range: 4.5, radius: 2.8, knockback: 0, hits: 4, poisonTicks: 60, coneDot: 0.35, fxStyle: 'dual', effectShort: '전방 4연속 쌍검 난무 · 중독', effectLong: '전방 4연속 쌍검 난무 · 중독 — 공격력 62% 피해 ×4 · 쿨타임 8초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_veil10', baseId: 'smoke_veil', tree: 'rogue', tier: 10, unlock: 10, slot: 3, job: 'rogue', style: 'single', name: '암막 연무', trigger: 'key_only', triggerShort: '지정 키 · 암막 연무', triggerLong: '스킬 탭에서 지정한 키 — 6초 이동속도 II · 연막', cooldownMs: 15000, cooldownSec: 15, manaCost: 16, coef: 0, manaPower: 0, range: 4, radius: 4, knockback: 0, durationTicks: 120, speedAmp: 1, fxStyle: 'single', effectShort: '6초 이동속도 II · 연막', effectLong: '6초 이동속도 II · 연막 — 6초 이동속도 II · 연막 · 쿨타임 15초 · 마나 16 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_exec15', baseId: 'abyss_exec', tree: 'rogue', tier: 15, unlock: 15, slot: 0, job: 'rogue', style: 'single', name: '처형', trigger: 'key_only', triggerShort: '지정 키 · 처형', triggerLong: '스킬 탭에서 지정한 키 — 대상 등 뒤 순간이동 · 단일 처형', cooldownMs: 20000, cooldownSec: 20, manaCost: 24, coef: 6, manaPower: 0, range: 10, radius: 0, knockback: 0.4, hits: 1, fxStyle: 'single', effectShort: '대상 등 뒤 순간이동 · 단일 처형', effectLong: '대상 등 뒤 순간이동 · 단일 처형 — 공격력 600% 피해 · 쿨타임 20초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_step15', baseId: 'shadow_step', tree: 'rogue', tier: 15, unlock: 15, slot: 1, job: 'rogue', style: 'single', name: '심연 도약', trigger: 'key_only', triggerShort: '지정 키 · 심연 도약', triggerLong: '스킬 탭에서 지정한 키 — 8칸 순간이동 · 다음 일격 암습 +100%', cooldownMs: 7000, cooldownSec: 7, manaCost: 14, coef: 0, manaPower: 0, range: 8, radius: 0, knockback: 0, ambushCoef: 1, ambushWindowMs: 5000, fxStyle: 'single', effectShort: '8칸 순간이동 · 다음 일격 암습 +100%', effectLong: '8칸 순간이동 · 다음 일격 암습 +100% — 8칸 순간이동 · 다음 일격 암습 +100% · 쿨타임 7초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_dual15', baseId: 'abyss_exec', tree: 'rogue', tier: 15, unlock: 15, slot: 2, job: 'rogue', style: 'dual', name: '쌍검 폭풍', trigger: 'key_only', triggerShort: '지정 키 · 쌍검 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 대상 앞 순간이동 · 3연속 범위 처형', cooldownMs: 18000, cooldownSec: 18, manaCost: 22, coef: 2, manaPower: 0, range: 10, radius: 2.2, knockback: 0.4, hits: 3, fxStyle: 'dual', effectShort: '대상 앞 순간이동 · 3연속 범위 처형', effectLong: '대상 앞 순간이동 · 3연속 범위 처형 — 공격력 200% 피해 ×3 · 쿨타임 18초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'r_frenzy15', baseId: 'smoke_veil', tree: 'rogue', tier: 15, unlock: 15, slot: 3, job: 'rogue', style: 'dual', name: '질풍 광기', trigger: 'key_only', triggerShort: '지정 키 · 질풍 광기', triggerLong: '스킬 탭에서 지정한 키 — 6초 공격속도 +0.6', cooldownMs: 15000, cooldownSec: 15, manaCost: 18, coef: 0, manaPower: 0, range: 4, radius: 4.5, knockback: 0, durationTicks: 120, attackSpeedAdd: 0.6, fxStyle: 'dual', effectShort: '6초 공격속도 +0.6', effectLong: '6초 공격속도 +0.6 — 6초 공격속도 +0.6 · 쿨타임 15초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_rapid', baseId: 'pierce_shot', tree: 'archer', tier: 1, unlock: 1, slot: 0, job: 'archer', style: 'shortbow', name: '빠른 사격', trigger: 'key_only', triggerShort: '지정 키 · 빠른 사격', triggerLong: '스킬 탭에서 지정한 키 — 빠른 2연속 사격', cooldownMs: 4000, cooldownSec: 4, manaCost: 5, coef: 0.6, manaPower: 0, range: 16, radius: 0.8, knockback: 0, hits: 2, fxStyle: 'shortbow', effectShort: '빠른 2연속 사격', effectLong: '빠른 2연속 사격 — 공격력 60% 피해 ×2 · 쿨타임 4초 · 마나 5 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_snipe', baseId: 'pierce_shot', tree: 'archer', tier: 1, unlock: 1, slot: 1, job: 'archer', style: 'longbow', name: '정밀 사격', trigger: 'key_only', triggerShort: '지정 키 · 정밀 사격', triggerLong: '스킬 탭에서 지정한 키 — 22칸 정밀 관통 사격', cooldownMs: 5000, cooldownSec: 5, manaCost: 6, coef: 1.5, manaPower: 0, range: 22, radius: 0.8, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '22칸 정밀 관통 사격', effectLong: '22칸 정밀 관통 사격 — 공격력 150% 피해 · 쿨타임 5초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_fan', baseId: 'multi_shot', tree: 'archer', tier: 1, unlock: 1, slot: 2, job: 'archer', style: 'shortbow', name: '부채꼴 사격', trigger: 'key_only', triggerShort: '지정 키 · 부채꼴 사격', triggerLong: '스킬 탭에서 지정한 키 — 3갈래 부채꼴 사격', cooldownMs: 5000, cooldownSec: 5, manaCost: 6, coef: 0.6, manaPower: 0, range: 10, radius: 0.4, knockback: 0, hits: 1, rays: 3, spreadDeg: 14, fxStyle: 'shortbow', effectShort: '3갈래 부채꼴 사격', effectLong: '3갈래 부채꼴 사격 — 공격력 60% 피해 · 쿨타임 5초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_back', baseId: 'vine_snare', tree: 'archer', tier: 1, unlock: 1, slot: 3, job: 'archer', style: 'shortbow', name: '뒤로 도약', trigger: 'key_only', triggerShort: '지정 키 · 뒤로 도약', triggerLong: '스킬 탭에서 지정한 키 — 뒤로 4칸 도약 + 발밑 둔화 덫', cooldownMs: 9000, cooldownSec: 9, manaCost: 6, coef: 0.4, manaPower: 0, range: 4, radius: 2.4, knockback: 0, hits: 1, durationTicks: 60, dodgeBack: 4, fxStyle: 'shortbow', effectShort: '뒤로 4칸 도약 + 발밑 둔화 덫', effectLong: '뒤로 4칸 도약 + 발밑 둔화 덫 — 공격력 40% 피해 · 쿨타임 9초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_volley', baseId: 'pierce_shot', tree: 'archer', tier: 5, unlock: 5, slot: 0, job: 'archer', style: 'shortbow', name: '연속 사격', trigger: 'key_only', triggerShort: '지정 키 · 연속 사격', triggerLong: '스킬 탭에서 지정한 키 — 3연속 속사', cooldownMs: 5000, cooldownSec: 5, manaCost: 8, coef: 0.7, manaPower: 0, range: 18, radius: 0.8, knockback: 0, hits: 3, fxStyle: 'shortbow', effectShort: '3연속 속사', effectLong: '3연속 속사 — 공격력 70% 피해 ×3 · 쿨타임 5초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_pierce', baseId: 'pierce_shot', tree: 'archer', tier: 5, unlock: 5, slot: 1, job: 'archer', style: 'longbow', name: '관통 사격', trigger: 'key_only', triggerShort: '지정 키 · 관통 사격', triggerLong: '스킬 탭에서 지정한 키 — 26칸 관통 저격', cooldownMs: 6000, cooldownSec: 6, manaCost: 10, coef: 2, manaPower: 0, range: 26, radius: 1, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '26칸 관통 저격', effectLong: '26칸 관통 저격 — 공격력 200% 피해 · 쿨타임 6초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_rain', baseId: 'gale_rain', tree: 'archer', tier: 5, unlock: 5, slot: 2, job: 'archer', style: 'shortbow', name: '화살비', trigger: 'key_only', triggerShort: '지정 키 · 화살비', triggerLong: '스킬 탭에서 지정한 키 — 목표 지점 2파도 화살비', cooldownMs: 8000, cooldownSec: 8, manaCost: 11, coef: 0.5, manaPower: 0, range: 12, radius: 4, knockback: 0, hits: 2, fxStyle: 'shortbow', effectShort: '목표 지점 2파도 화살비', effectLong: '목표 지점 2파도 화살비 — 공격력 50% 피해 ×2 · 쿨타임 8초 · 마나 11 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_trap', baseId: 'vine_snare', tree: 'archer', tier: 5, unlock: 5, slot: 3, job: 'archer', style: 'longbow', name: '덩굴 덫', trigger: 'key_only', triggerShort: '지정 키 · 덩굴 덫', triggerLong: '스킬 탭에서 지정한 키 — 원거리 덩굴 폭발 · 둔화 II', cooldownMs: 10000, cooldownSec: 10, manaCost: 10, coef: 0.8, manaPower: 0, range: 10, radius: 3.4, knockback: 0, hits: 1, slowAmp: 1, durationTicks: 60, fxStyle: 'longbow', effectShort: '원거리 덩굴 폭발 · 둔화 II', effectLong: '원거리 덩굴 폭발 · 둔화 II — 공격력 80% 피해 · 쿨타임 10초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_storm', baseId: 'pierce_shot', tree: 'archer', tier: 10, unlock: 10, slot: 0, job: 'archer', style: 'shortbow', name: '폭풍 연사', trigger: 'key_only', triggerShort: '지정 키 · 폭풍 연사', triggerLong: '스킬 탭에서 지정한 키 — 4연속 폭풍 속사', cooldownMs: 6000, cooldownSec: 6, manaCost: 13, coef: 0.85, manaPower: 0, range: 20, radius: 0.9, knockback: 0, hits: 4, fxStyle: 'shortbow', effectShort: '4연속 폭풍 속사', effectLong: '4연속 폭풍 속사 — 공격력 85% 피해 ×4 · 쿨타임 6초 · 마나 13 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_lance', baseId: 'pierce_shot', tree: 'archer', tier: 10, unlock: 10, slot: 1, job: 'archer', style: 'longbow', name: '은하수 관통', trigger: 'key_only', triggerShort: '지정 키 · 은하수 관통', triggerLong: '스킬 탭에서 지정한 키 — 28칸 은하수 관통 빔', cooldownMs: 8000, cooldownSec: 8, manaCost: 15, coef: 3, manaPower: 0, range: 28, radius: 1.1, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '28칸 은하수 관통 빔', effectLong: '28칸 은하수 관통 빔 — 공격력 300% 피해 · 쿨타임 8초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_meteor', baseId: 'gale_rain', tree: 'archer', tier: 10, unlock: 10, slot: 2, job: 'archer', style: 'longbow', name: '유성 화살', trigger: 'key_only', triggerShort: '지정 키 · 유성 화살', triggerLong: '스킬 탭에서 지정한 키 — 하늘에서 떨어지는 유성 화살', cooldownMs: 9000, cooldownSec: 9, manaCost: 15, coef: 2, manaPower: 0, range: 14, radius: 2.6, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '하늘에서 떨어지는 유성 화살', effectLong: '하늘에서 떨어지는 유성 화살 — 공격력 200% 피해 · 쿨타임 9초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_gale', baseId: 'gale_rain', tree: 'archer', tier: 10, unlock: 10, slot: 3, job: 'archer', style: 'shortbow', name: '휘몰이 화살비', trigger: 'key_only', triggerShort: '지정 키 · 휘몰이 화살비', triggerLong: '스킬 탭에서 지정한 키 — 광범위 3파도 화살비', cooldownMs: 10000, cooldownSec: 10, manaCost: 17, coef: 0.55, manaPower: 0, range: 14, radius: 4.6, knockback: 0, hits: 3, fxStyle: 'shortbow', effectShort: '광범위 3파도 화살비', effectLong: '광범위 3파도 화살비 — 공격력 55% 피해 ×3 · 쿨타임 10초 · 마나 17 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_phantom', baseId: 'star_meteor', tree: 'archer', tier: 15, unlock: 15, slot: 0, job: 'archer', style: 'shortbow', name: '환영 화살 폭풍', trigger: 'key_only', triggerShort: '지정 키 · 환영 화살 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 주변 360° 2연속 화살 폭풍', cooldownMs: 20000, cooldownSec: 20, manaCost: 20, coef: 0.9, manaPower: 0, range: 5, radius: 5, knockback: 0, hits: 2, fxStyle: 'shortbow', effectShort: '주변 360° 2연속 화살 폭풍', effectLong: '주변 360° 2연속 화살 폭풍 — 공격력 90% 피해 ×2 · 쿨타임 20초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_nova', baseId: 'star_meteor', tree: 'archer', tier: 15, unlock: 15, slot: 1, job: 'archer', style: 'longbow', name: '성운 저격', trigger: 'key_only', triggerShort: '지정 키 · 성운 저격', triggerLong: '스킬 탭에서 지정한 키 — 성운 관통포 + 끝점 확산 폭발', cooldownMs: 20000, cooldownSec: 20, manaCost: 20, coef: 1.8, manaPower: 0, range: 26, radius: 1.6, knockback: 0.3, hits: 1, splashRadius: 3.5, splashCoef: 1, fxStyle: 'longbow', effectShort: '성운 관통포 + 끝점 확산 폭발', effectLong: '성운 관통포 + 끝점 확산 폭발 — 공격력 180% 피해 · 쿨타임 20초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_root', baseId: 'vine_snare', tree: 'archer', tier: 15, unlock: 15, slot: 2, job: 'archer', style: 'longbow', name: '속박의 덩굴', trigger: 'key_only', triggerShort: '지정 키 · 속박의 덩굴', triggerLong: '스킬 탭에서 지정한 키 — 넓은 에메랄드 덩굴 · 둔화 III', cooldownMs: 13000, cooldownSec: 13, manaCost: 16, coef: 1.2, manaPower: 0, range: 12, radius: 4, knockback: 0, hits: 1, slowAmp: 2, durationTicks: 80, fxStyle: 'longbow', effectShort: '넓은 에메랄드 덩굴 · 둔화 III', effectLong: '넓은 에메랄드 덩굴 · 둔화 III — 공격력 120% 피해 · 쿨타임 13초 · 마나 16 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'a_dodge', baseId: 'vine_snare', tree: 'archer', tier: 15, unlock: 15, slot: 3, job: 'archer', style: 'shortbow', name: '질풍 도약', trigger: 'key_only', triggerShort: '지정 키 · 질풍 도약', triggerLong: '스킬 탭에서 지정한 키 — 뒤로 5.5칸 도약 · 이동속도 II · 덫', cooldownMs: 12000, cooldownSec: 12, manaCost: 13, coef: 0.9, manaPower: 0, range: 4.5, radius: 3.2, knockback: 0, hits: 1, slowAmp: 1, durationTicks: 80, speedAmp: 1, dodgeBack: 5.5, fxStyle: 'shortbow', effectShort: '뒤로 5.5칸 도약 · 이동속도 II · 덫', effectLong: '뒤로 5.5칸 도약 · 이동속도 II · 덫 — 공격력 90% 피해 · 쿨타임 12초 · 마나 13 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_fire', baseId: 'fireball', tree: 'mage', tier: 1, unlock: 1, slot: 0, job: 'mage', style: 'staff', name: '작은 화염구', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 작은 화염구', triggerLong: '스킬 탭에서 지정한 키 — 작은 화염구 폭발 · 화상', cooldownMs: 4000, cooldownSec: 4, manaCost: 6, coef: 1.6, manaPower: 0.15, range: 12, radius: 2.8, knockback: 0.25, burnTicks: 40, fxStyle: 'staff', effectShort: '작은 화염구 폭발 · 화상', effectLong: '작은 화염구 폭발 · 화상 — 공격력 160% 피해 · 쿨타임 4초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_bolt', baseId: 'lightning', tree: 'mage', tier: 1, unlock: 1, slot: 1, job: 'mage', style: 'staff', name: '마력탄', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 마력탄', triggerLong: '스킬 탭에서 지정한 키 — 범위 안 최대 3명에게 번개', cooldownMs: 4000, cooldownSec: 4, manaCost: 6, coef: 1.4, manaPower: 0.15, range: 10, radius: 2.6, knockback: 0, maxTargets: 3, fxStyle: 'staff', effectShort: '범위 안 최대 3명에게 번개', effectLong: '범위 안 최대 3명에게 번개 — 공격력 140% 피해 · 쿨타임 4초 · 마나 6 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_heal', baseId: 'heal_field', tree: 'mage', tier: 1, unlock: 1, slot: 2, job: 'mage', style: 'tome', name: '치유의 빛', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 치유의 빛', triggerLong: '스킬 탭에서 지정한 키 — 4초 회복진 · 1초마다 회복', cooldownMs: 10000, cooldownSec: 10, manaCost: 12, coef: 1.2, manaPower: 0.1, range: 4, radius: 4, knockback: 0, durationTicks: 80, healIntervalTicks: 20, fxStyle: 'talisman', effectShort: '4초 회복진 · 1초마다 회복', effectLong: '4초 회복진 · 1초마다 회복 — 회복량 120% · 쿨타임 10초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_ward', baseId: 'barrier', tree: 'mage', tier: 1, unlock: 1, slot: 3, job: 'mage', style: 'tome', name: '수호 결계', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 수호 결계', triggerLong: '스킬 탭에서 지정한 키 — 5초 결계 · 받는 피해 -15%', cooldownMs: 15000, cooldownSec: 15, manaCost: 12, coef: 0, manaPower: 0, range: 6, radius: 6, knockback: 0, durationTicks: 100, reduce: 0.15, fxStyle: 'talisman', effectShort: '5초 결계 · 받는 피해 -15%', effectLong: '5초 결계 · 받는 피해 -15% — 5초 결계 · 받는 피해 -15% · 쿨타임 15초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_fire5', baseId: 'fireball', tree: 'mage', tier: 5, unlock: 5, slot: 0, job: 'mage', style: 'staff', name: '화염 폭발', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 화염 폭발', triggerLong: '스킬 탭에서 지정한 키 — 넓은 화염 폭발 · 불장판', cooldownMs: 6000, cooldownSec: 6, manaCost: 10, coef: 2.2, manaPower: 0.15, range: 14, radius: 3.4, knockback: 0.3, burnTicks: 60, fxStyle: 'staff', effectShort: '넓은 화염 폭발 · 불장판', effectLong: '넓은 화염 폭발 · 불장판 — 공격력 220% 피해 · 쿨타임 6초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_ice', baseId: 'frost_lance', tree: 'mage', tier: 5, unlock: 5, slot: 1, job: 'mage', style: 'staff', name: '얼음 창', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 얼음 창', triggerLong: '스킬 탭에서 지정한 키 — 전방 얼음 창 · 둔화·빙결', cooldownMs: 6000, cooldownSec: 6, manaCost: 10, coef: 2.2, manaPower: 0.15, range: 8, radius: 3.5, knockback: 0, slowTicks: 40, freezeTicks: 20, durationTicks: 40, coneDeg: 70, fxStyle: 'staff', effectShort: '전방 얼음 창 · 둔화·빙결', effectLong: '전방 얼음 창 · 둔화·빙결 — 공격력 220% 피해 · 쿨타임 6초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_talisman', baseId: 'pure_talisman', tree: 'mage', tier: 5, unlock: 5, slot: 2, job: 'mage', style: 'tome', name: '빛의 부적', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 빛의 부적', triggerLong: '스킬 탭에서 지정한 키 — 빛 부적 3연사 · 아군 디버프 해제', cooldownMs: 8000, cooldownSec: 8, manaCost: 12, coef: 1, manaPower: 0.15, range: 12, radius: 0.6, knockback: 0, slowTicks: 30, rays: 3, spreadDeg: 14, fxStyle: 'talisman', effectShort: '빛 부적 3연사 · 아군 디버프 해제', effectLong: '빛 부적 3연사 · 아군 디버프 해제 — 공격력 100% 피해 · 쿨타임 8초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_ward5', baseId: 'barrier', tree: 'mage', tier: 5, unlock: 5, slot: 3, job: 'mage', style: 'tome', name: '강화 결계', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 강화 결계', triggerLong: '스킬 탭에서 지정한 키 — 7초 결계 · 받는 피해 -20%', cooldownMs: 18000, cooldownSec: 18, manaCost: 16, coef: 0, manaPower: 0, range: 7, radius: 7, knockback: 0, durationTicks: 140, reduce: 0.2, fxStyle: 'talisman', effectShort: '7초 결계 · 받는 피해 -20%', effectLong: '7초 결계 · 받는 피해 -20% — 7초 결계 · 받는 피해 -20% · 쿨타임 18초 · 마나 16 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_thunder', baseId: 'lightning', tree: 'mage', tier: 10, unlock: 10, slot: 0, job: 'mage', style: 'staff', name: '연쇄 번개', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 연쇄 번개', triggerLong: '스킬 탭에서 지정한 키 — 최대 5명에게 연쇄 번개', cooldownMs: 7000, cooldownSec: 7, manaCost: 14, coef: 2.6, manaPower: 0.2, range: 11, radius: 3.4, knockback: 0, maxTargets: 5, fxStyle: 'staff', effectShort: '최대 5명에게 연쇄 번개', effectLong: '최대 5명에게 연쇄 번개 — 공격력 260% 피해 · 쿨타임 7초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_frost', baseId: 'frost_lance', tree: 'mage', tier: 10, unlock: 10, slot: 1, job: 'mage', style: 'staff', name: '서리 파동', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 서리 파동', triggerLong: '스킬 탭에서 지정한 키 — 전방 서리 파동 · 둔화 II·빙결', cooldownMs: 8000, cooldownSec: 8, manaCost: 16, coef: 3.2, manaPower: 0.2, range: 10, radius: 4, knockback: 0, slowTicks: 60, slowAmp: 1, freezeTicks: 30, durationTicks: 60, coneDeg: 80, fxStyle: 'staff', effectShort: '전방 서리 파동 · 둔화 II·빙결', effectLong: '전방 서리 파동 · 둔화 II·빙결 — 공격력 320% 피해 · 쿨타임 8초 · 마나 16 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_totem', baseId: 'spirit_totem', tree: 'mage', tier: 10, unlock: 10, slot: 2, job: 'mage', style: 'tome', name: '치유의 등불', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 치유의 등불', triggerLong: '스킬 탭에서 지정한 키 — 6초 등불 장판 · 적 피해 + 아군 회복', cooldownMs: 16000, cooldownSec: 16, manaCost: 20, coef: 2, manaPower: 0.1, range: 8, radius: 4, knockback: 0, slowTicks: 30, durationTicks: 120, tickIntervalTicks: 20, healPerTick: 1, fxStyle: 'talisman', effectShort: '6초 등불 장판 · 적 피해 + 아군 회복', effectLong: '6초 등불 장판 · 적 피해 + 아군 회복 — 회복량 200% · 쿨타임 16초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_meteor10', baseId: 'meteor_fall', tree: 'mage', tier: 10, unlock: 10, slot: 3, job: 'mage', style: 'staff', name: '불덩이 낙하', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 불덩이 낙하', triggerLong: '스킬 탭에서 지정한 키 — 반경 4.2칸 불덩이 낙하', cooldownMs: 10000, cooldownSec: 10, manaCost: 18, coef: 5.5, manaPower: 0.2, range: 13, radius: 4.2, knockback: 0.3, fxStyle: 'staff', effectShort: '반경 4.2칸 불덩이 낙하', effectLong: '반경 4.2칸 불덩이 낙하 — 공격력 550% 피해 · 쿨타임 10초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_storm15', baseId: 'thunder_storm', tree: 'mage', tier: 15, unlock: 15, slot: 0, job: 'mage', style: 'staff', name: '번개 폭풍', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 번개 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 3갈래 연속 낙뢰 폭격', cooldownMs: 18000, cooldownSec: 18, manaCost: 25, coef: 6, manaPower: 0.2, range: 12, radius: 5.5, knockback: 0, strikes: 3, strikeRadius: 2, fxStyle: 'staff', effectShort: '3갈래 연속 낙뢰 폭격', effectLong: '3갈래 연속 낙뢰 폭격 — 공격력 600% 피해 · 쿨타임 18초 · 마나 25 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_meteor15', baseId: 'meteor_fall', tree: 'mage', tier: 15, unlock: 15, slot: 1, job: 'mage', style: 'staff', name: '대유성', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 대유성', triggerLong: '스킬 탭에서 지정한 키 — 반경 5칸 대유성 낙하', cooldownMs: 14000, cooldownSec: 14, manaCost: 24, coef: 9, manaPower: 0.2, range: 15, radius: 5, knockback: 0.4, fxStyle: 'staff', effectShort: '반경 5칸 대유성 낙하', effectLong: '반경 5칸 대유성 낙하 — 공격력 900% 피해 · 쿨타임 14초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'm_bless', baseId: 'immortal_palace', tree: 'mage', tier: 15, unlock: 15, slot: 2, job: 'mage', style: 'tome', name: '천상의 축복', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 천상의 축복', triggerLong: '스킬 탭에서 지정한 키 — 8칸 범위 대량 회복 + 보호막 + 힘 I', cooldownMs: 22000, cooldownSec: 22, manaCost: 38, coef: 3, manaPower: 0.15, range: 8, radius: 8, knockback: 0, durationTicks: 160, fxStyle: 'talisman', effectShort: '8칸 범위 대량 회복 + 보호막 + 힘 I', effectLong: '8칸 범위 대량 회복 + 보호막 + 힘 I — 공격력 300% 피해 · 쿨타임 22초 · 마나 38 · 스킬 레벨이 오를 때마다 피해·효과 +15%', shieldAmp: 1 },
    { id: 'm_pure15', baseId: 'pure_talisman', tree: 'mage', tier: 15, unlock: 15, slot: 3, job: 'mage', style: 'tome', name: '정화의 빛', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 정화의 빛', triggerLong: '스킬 탭에서 지정한 키 — 정화 부적 4연사 · 둔화 II · 디버프 해제', cooldownMs: 10000, cooldownSec: 10, manaCost: 18, coef: 1.8, manaPower: 0.15, range: 14, radius: 0.7, knockback: 0, slowTicks: 40, slowAmp: 1, rays: 4, spreadDeg: 18, fxStyle: 'talisman', effectShort: '정화 부적 4연사 · 둔화 II · 디버프 해제', effectLong: '정화 부적 4연사 · 둔화 II · 디버프 해제 — 공격력 180% 피해 · 쿨타임 10초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'shield_rush', baseId: 'shield_rush', tree: 'guardian', tier: 20, unlock: 20, slot: 0, job: 'warrior', style: 'shield', name: '방패 돌진', trigger: 'key_only', triggerShort: '지정 키 · 방패 돌진', triggerLong: '스킬 탭에서 지정한 키 — 5칸 방패벽 돌진 · 넉백 · 짧은 저항', cooldownMs: 7000, cooldownSec: 7, manaCost: 10, coef: 2.8, manaPower: 0, range: 5, radius: 2.2, knockback: 1.15, resistTicks: 60, fxStyle: 'shield', effectShort: '5칸 방패벽 돌진 · 넉백 · 짧은 저항', effectLong: '5칸 방패벽 돌진 · 넉백 · 짧은 저항 — 공격력 280% 피해 · 쿨타임 7초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'whirl_slash', baseId: 'whirl_slash', tree: 'guardian', tier: 20, unlock: 20, slot: 1, job: 'warrior', style: 'shield', name: '수호 회전베기', trigger: 'key_only', triggerShort: '지정 키 · 수호 회전베기', triggerLong: '스킬 탭에서 지정한 키 — 내 둘레 360° 회전베기 · 넉백', cooldownMs: 6000, cooldownSec: 6, manaCost: 15, coef: 1.1, manaPower: 0, range: 4, radius: 4, knockback: 0.85, fxStyle: 'shield', effectShort: '내 둘레 360° 회전베기 · 넉백', effectLong: '내 둘레 360° 회전베기 · 넉백 — 공격력 110% 피해 · 쿨타임 6초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'earth_shatter', baseId: 'earth_shatter', tree: 'guardian', tier: 20, unlock: 20, slot: 2, job: 'warrior', style: 'shield', name: '방패 강타', trigger: 'key_only', triggerShort: '지정 키 · 방패 강타', triggerLong: '스킬 탭에서 지정한 키 — 전방 원뿔 강타 · 둔화 · 저항', cooldownMs: 10000, cooldownSec: 10, manaCost: 20, coef: 2.4, manaPower: 0, range: 5, radius: 3.2, knockback: 0.4, slowTicks: 60, slowAmp: 1, resistTicks: 80, fxStyle: 'shield', effectShort: '전방 원뿔 강타 · 둔화 · 저항', effectLong: '전방 원뿔 강타 · 둔화 · 저항 — 공격력 240% 피해 · 쿨타임 10초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'iron_roar', baseId: 'iron_roar', tree: 'guardian', tier: 20, unlock: 20, slot: 3, job: 'warrior', style: 'shield', name: '철벽 포효', trigger: 'key_only', triggerShort: '지정 키 · 철벽 포효', triggerLong: '스킬 탭에서 지정한 키 — 주변 황금 돔 · 파티 저항·흡수', cooldownMs: 16000, cooldownSec: 16, manaCost: 25, coef: 0, manaPower: 0, range: 7, radius: 7, knockback: 0, durationTicks: 200, absorbAmp: 1, reduce: 0.2, fxStyle: 'shield', effectShort: '주변 황금 돔 · 파티 저항·흡수', effectLong: '주변 황금 돔 · 파티 저항·흡수 — 주변 황금 돔 · 파티 저항·흡수 · 쿨타임 16초 · 마나 25 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'g_slam', baseId: 'earth_shatter', tree: 'guardian', tier: 30, unlock: 30, slot: 0, job: 'warrior', style: 'shield', name: '천벌의 방패', trigger: 'key_only', triggerShort: '지정 키 · 천벌의 방패', triggerLong: '스킬 탭에서 지정한 키 — 거대 원뿔 강타 · 둔화 III · 저항 II', cooldownMs: 14000, cooldownSec: 14, manaCost: 28, coef: 3.6, manaPower: 0, range: 6, radius: 4, knockback: 0.9, slowTicks: 80, slowAmp: 2, resistTicks: 100, resistAmp: 1, fxStyle: 'shield', effectShort: '거대 원뿔 강타 · 둔화 III · 저항 II', effectLong: '거대 원뿔 강타 · 둔화 III · 저항 II — 공격력 360% 피해 · 쿨타임 14초 · 마나 28 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'g_charge', baseId: 'shield_rush', tree: 'guardian', tier: 30, unlock: 30, slot: 1, job: 'warrior', style: 'shield', name: '성전 돌격', trigger: 'key_only', triggerShort: '지정 키 · 성전 돌격', triggerLong: '스킬 탭에서 지정한 키 — 8칸 성전 돌격 · 최강 넉백 · 저항 II', cooldownMs: 14000, cooldownSec: 14, manaCost: 26, coef: 4, manaPower: 0, range: 8, radius: 3, knockback: 1.5, resistTicks: 100, resistAmp: 1, fxStyle: 'shield', effectShort: '8칸 성전 돌격 · 최강 넉백 · 저항 II', effectLong: '8칸 성전 돌격 · 최강 넉백 · 저항 II — 공격력 400% 피해 · 쿨타임 14초 · 마나 26 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'g_aegis', baseId: 'iron_roar', tree: 'guardian', tier: 30, unlock: 30, slot: 2, job: 'warrior', style: 'shield', name: '성역의 방패', trigger: 'key_only', triggerShort: '지정 키 · 성역의 방패', triggerLong: '스킬 탭에서 지정한 키 — 10초 성역 · 파티 저항 II·흡수 II', cooldownMs: 24000, cooldownSec: 24, manaCost: 30, coef: 0, manaPower: 0, range: 8, radius: 8, knockback: 0, resistAmp: 1, durationTicks: 200, absorbAmp: 1, reduce: 0.3, fxStyle: 'shield', effectShort: '10초 성역 · 파티 저항 II·흡수 II', effectLong: '10초 성역 · 파티 저항 II·흡수 II — 10초 성역 · 파티 저항 II·흡수 II · 쿨타임 24초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'lava_cleave', baseId: 'lava_cleave', tree: 'guardian', tier: 30, unlock: 30, slot: 3, job: 'warrior', style: 'shield', name: '불굴의 성벽', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 불굴의 성벽', triggerLong: '스킬 탭에서 지정한 키 — 거대 성벽 결계 · 광역 피해 · 파티 강한 저항·흡수', cooldownMs: 22000, cooldownSec: 22, manaCost: 35, coef: 3.6, manaPower: 0, range: 8, radius: 8, knockback: 1.2, resistAmp: 1, durationTicks: 160, absorbAmp: 1, fxStyle: 'shield', effectShort: '거대 성벽 결계 · 광역 피해 · 파티 강한 저항·흡수', effectLong: '거대 성벽 결계 · 광역 피해 · 파티 강한 저항·흡수 — 공격력 360% 피해 · 쿨타임 22초 · 마나 35 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'shield_rush_greatsword', baseId: 'shield_rush', tree: 'berserker', tier: 20, unlock: 20, slot: 0, job: 'warrior', style: 'greatsword', name: '파쇄 도약', trigger: 'key_only', triggerShort: '지정 키 · 파쇄 도약', triggerLong: '스킬 탭에서 지정한 키 — 전방 도약 내려찍기 충격파 · 넉백', cooldownMs: 7000, cooldownSec: 7, manaCost: 10, coef: 3.1, manaPower: 0, range: 4.5, radius: 3, knockback: 0.5, hits: 1, airLift: 0.22, fxStyle: 'greatsword', effectShort: '전방 도약 내려찍기 충격파 · 넉백', effectLong: '전방 도약 내려찍기 충격파 · 넉백 — 공격력 310% 피해 · 쿨타임 7초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'whirl_slash_greatsword', baseId: 'whirl_slash', tree: 'berserker', tier: 20, unlock: 20, slot: 1, job: 'warrior', style: 'greatsword', name: '거인 횡베기', trigger: 'key_only', triggerShort: '지정 키 · 거인 횡베기', triggerLong: '스킬 탭에서 지정한 키 — 전방 150° 부채꼴 거대 강타', cooldownMs: 6000, cooldownSec: 6, manaCost: 15, coef: 1.9, manaPower: 0, range: 5.5, radius: 5.5, knockback: 0.6, coneDeg: 150, coneDot: 0.2588, fxStyle: 'greatsword', effectShort: '전방 150° 부채꼴 거대 강타', effectLong: '전방 150° 부채꼴 거대 강타 — 공격력 190% 피해 · 쿨타임 6초 · 마나 15 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'earth_shatter_greatsword', baseId: 'earth_shatter', tree: 'berserker', tier: 20, unlock: 20, slot: 2, job: 'warrior', style: 'greatsword', name: '대지 분쇄', trigger: 'key_only', triggerShort: '지정 키 · 대지 분쇄', triggerLong: '스킬 탭에서 지정한 키 — 방사형 균열 충격파 · 강한 에어본', cooldownMs: 10000, cooldownSec: 10, manaCost: 20, coef: 4.2, manaPower: 0, range: 5.5, radius: 3.5, knockback: 0.3, airLift: 0.85, fxStyle: 'greatsword', effectShort: '방사형 균열 충격파 · 강한 에어본', effectLong: '방사형 균열 충격파 · 강한 에어본 — 공격력 420% 피해 · 쿨타임 10초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'iron_roar_greatsword', baseId: 'iron_roar', tree: 'berserker', tier: 20, unlock: 20, slot: 3, job: 'warrior', style: 'greatsword', name: '광전사의 포효', trigger: 'key_only', triggerShort: '지정 키 · 광전사의 포효', triggerLong: '스킬 탭에서 지정한 키 — 화염 폭발 링 · 힘 버프', cooldownMs: 16000, cooldownSec: 16, manaCost: 25, coef: 1, manaPower: 0, range: 5, radius: 5, knockback: 0, durationTicks: 200, fxStyle: 'greatsword', effectShort: '화염 폭발 링 · 힘 버프', effectLong: '화염 폭발 링 · 힘 버프 — 공격력 100% 피해 · 쿨타임 16초 · 마나 25 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'b_crush', baseId: 'earth_shatter', tree: 'berserker', tier: 30, unlock: 30, slot: 0, job: 'warrior', style: 'greatsword', name: '천지 분쇄', trigger: 'key_only', triggerShort: '지정 키 · 천지 분쇄', triggerLong: '스킬 탭에서 지정한 키 — 대지를 뒤집는 초광역 분쇄 · 강한 에어본', cooldownMs: 14000, cooldownSec: 14, manaCost: 30, coef: 6, manaPower: 0, range: 6, radius: 4.5, knockback: 0.5, airLift: 1, fxStyle: 'greatsword', effectShort: '대지를 뒤집는 초광역 분쇄 · 강한 에어본', effectLong: '대지를 뒤집는 초광역 분쇄 · 강한 에어본 — 공격력 600% 피해 · 쿨타임 14초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'b_sweep', baseId: 'whirl_slash', tree: 'berserker', tier: 30, unlock: 30, slot: 1, job: 'warrior', style: 'greatsword', name: '화염 거인 베기', trigger: 'key_only', triggerShort: '지정 키 · 화염 거인 베기', triggerLong: '스킬 탭에서 지정한 키 — 전방 170° 초거대 화염 횡베기', cooldownMs: 10000, cooldownSec: 10, manaCost: 25, coef: 3.6, manaPower: 0, range: 6.5, radius: 6.5, knockback: 0.9, coneDeg: 170, coneDot: 0.13, fxStyle: 'greatsword', effectShort: '전방 170° 초거대 화염 횡베기', effectLong: '전방 170° 초거대 화염 횡베기 — 공격력 360% 피해 · 쿨타임 10초 · 마나 25 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'b_fury', baseId: 'iron_roar', tree: 'berserker', tier: 30, unlock: 30, slot: 2, job: 'warrior', style: 'greatsword', name: '광폭화', trigger: 'key_only', triggerShort: '지정 키 · 광폭화', triggerLong: '스킬 탭에서 지정한 키 — 10초 힘 III · 화염 폭발', cooldownMs: 22000, cooldownSec: 22, manaCost: 28, coef: 1.8, manaPower: 0, range: 6, radius: 6, knockback: 0, durationTicks: 200, strengthAmp: 2, fxStyle: 'greatsword', effectShort: '10초 힘 III · 화염 폭발', effectLong: '10초 힘 III · 화염 폭발 — 공격력 180% 피해 · 쿨타임 22초 · 마나 28 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'lava_cleave_greatsword', baseId: 'lava_cleave', tree: 'berserker', tier: 30, unlock: 30, slot: 3, job: 'warrior', style: 'greatsword', name: '용암 일섬', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 용암 일섬', triggerLong: '스킬 탭에서 지정한 키 — 전방 14칸 화염 검기 · 넉백', cooldownMs: 22000, cooldownSec: 22, manaCost: 35, coef: 6.5, manaPower: 0, range: 14, radius: 2.4, knockback: 0.6, fxStyle: 'greatsword', effectShort: '전방 14칸 화염 검기 · 넉백', effectLong: '전방 14칸 화염 검기 · 넉백 — 공격력 650% 피해 · 쿨타임 22초 · 마나 35 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'backstab', baseId: 'backstab', tree: 'assassin', tier: 20, unlock: 20, slot: 0, job: 'rogue', style: 'single', name: '암살 일격', trigger: 'key_only', triggerShort: '지정 키 · 암살 일격', triggerLong: '스킬 탭에서 지정한 키 — 단일 암살 강타 180%', cooldownMs: 4000, cooldownSec: 4, manaCost: 8, coef: 1.8, manaPower: 0, range: 4, radius: 0, knockback: 0, hits: 1, fxStyle: 'single', effectShort: '단일 암살 강타 180%', effectLong: '단일 암살 강타 180% — 공격력 180% 피해 · 쿨타임 4초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'shadow_step', baseId: 'shadow_step', tree: 'assassin', tier: 20, unlock: 20, slot: 1, job: 'rogue', style: 'single', name: '그림자 잠행', trigger: 'key_only', triggerShort: '지정 키 · 그림자 잠행', triggerLong: '스킬 탭에서 지정한 키 — 순간이동 · 다음 일격 암습 강화', cooldownMs: 5000, cooldownSec: 5, manaCost: 12, coef: 0, manaPower: 0, range: 7, radius: 0, knockback: 0, ambushCoef: 0.9, ambushWindowMs: 5000, fxStyle: 'single', effectShort: '순간이동 · 다음 일격 암습 강화', effectLong: '순간이동 · 다음 일격 암습 강화 — 순간이동 · 다음 일격 암습 강화 · 쿨타임 5초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'venom_flurry', baseId: 'venom_flurry', tree: 'assassin', tier: 20, unlock: 20, slot: 2, job: 'rogue', style: 'single', name: '맹독 찌르기', trigger: 'key_only', triggerShort: '지정 키 · 맹독 찌르기', triggerLong: '스킬 탭에서 지정한 키 — 단일 맹독 찌르기 · 중독', cooldownMs: 8000, cooldownSec: 8, manaCost: 18, coef: 2.2, manaPower: 0, range: 4.5, radius: 0, knockback: 0, hits: 1, poisonTicks: 100, poisonAmp: 1, fxStyle: 'single', effectShort: '단일 맹독 찌르기 · 중독', effectLong: '단일 맹독 찌르기 · 중독 — 공격력 220% 피해 · 쿨타임 8초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'smoke_veil', baseId: 'smoke_veil', tree: 'assassin', tier: 20, unlock: 20, slot: 3, job: 'rogue', style: 'single', name: '암막 은신', trigger: 'key_only', triggerShort: '지정 키 · 암막 은신', triggerLong: '스킬 탭에서 지정한 키 — 짙은 연막 · 이동속도·저항', cooldownMs: 15000, cooldownSec: 15, manaCost: 22, coef: 0, manaPower: 0, range: 6, radius: 4, knockback: 0, durationTicks: 120, speedAmp: 1, fxStyle: 'single', effectShort: '짙은 연막 · 이동속도·저항', effectLong: '짙은 연막 · 이동속도·저항 — 짙은 연막 · 이동속도·저항 · 쿨타임 15초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 's_mark', baseId: 'venom_flurry', tree: 'assassin', tier: 30, unlock: 30, slot: 0, job: 'rogue', style: 'single', name: '죽음의 표식', trigger: 'key_only', triggerShort: '지정 키 · 죽음의 표식', triggerLong: '스킬 탭에서 지정한 키 — 단일 맹독 처형 찌르기 · 독 III 7초', cooldownMs: 12000, cooldownSec: 12, manaCost: 24, coef: 4.5, manaPower: 0, range: 5, radius: 0, knockback: 0, hits: 1, poisonTicks: 140, poisonAmp: 2, fxStyle: 'single', effectShort: '단일 맹독 처형 찌르기 · 독 III 7초', effectLong: '단일 맹독 처형 찌르기 · 독 III 7초 — 공격력 450% 피해 · 쿨타임 12초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 's_blink', baseId: 'shadow_step', tree: 'assassin', tier: 30, unlock: 30, slot: 1, job: 'rogue', style: 'single', name: '그림자 연격', trigger: 'key_only', triggerShort: '지정 키 · 그림자 연격', triggerLong: '스킬 탭에서 지정한 키 — 9칸 순간이동 · 다음 일격 암습 +160%', cooldownMs: 8000, cooldownSec: 8, manaCost: 20, coef: 0, manaPower: 0, range: 9, radius: 0, knockback: 0, ambushCoef: 1.6, ambushWindowMs: 6000, fxStyle: 'single', effectShort: '9칸 순간이동 · 다음 일격 암습 +160%', effectLong: '9칸 순간이동 · 다음 일격 암습 +160% — 9칸 순간이동 · 다음 일격 암습 +160% · 쿨타임 8초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 's_rend', baseId: 'backstab', tree: 'assassin', tier: 30, unlock: 30, slot: 2, job: 'rogue', style: 'single', name: '심장 가르기', trigger: 'key_only', triggerShort: '지정 키 · 심장 가르기', triggerLong: '스킬 탭에서 지정한 키 — 심장을 노린 단일 초고배율 일격', cooldownMs: 10000, cooldownSec: 10, manaCost: 22, coef: 6.5, manaPower: 0, range: 5, radius: 0, knockback: 0, hits: 1, fxStyle: 'single', effectShort: '심장을 노린 단일 초고배율 일격', effectLong: '심장을 노린 단일 초고배율 일격 — 공격력 650% 피해 · 쿨타임 10초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'abyss_exec', baseId: 'abyss_exec', tree: 'assassin', tier: 30, unlock: 30, slot: 3, job: 'rogue', style: 'single', name: '심연의 단죄', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 심연의 단죄', triggerLong: '스킬 탭에서 지정한 키 — 등 뒤 순간이동 · 단일 처형', cooldownMs: 22000, cooldownSec: 22, manaCost: 30, coef: 10, manaPower: 0, range: 12, radius: 0, knockback: 0.5, hits: 1, fxStyle: 'single', effectShort: '등 뒤 순간이동 · 단일 처형', effectLong: '등 뒤 순간이동 · 단일 처형 — 공격력 1000% 피해 · 쿨타임 22초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'backstab_dual', baseId: 'backstab', tree: 'dualist', tier: 20, unlock: 20, slot: 0, job: 'rogue', style: 'dual', name: '쌍인 교차', trigger: 'key_only', triggerShort: '지정 키 · 쌍인 교차', triggerLong: '스킬 탭에서 지정한 키 — 전방 2연속 교차 베기', cooldownMs: 4000, cooldownSec: 4, manaCost: 8, coef: 0.75, manaPower: 0, range: 4, radius: 0, knockback: 0, hits: 2, fxStyle: 'dual', effectShort: '전방 2연속 교차 베기', effectLong: '전방 2연속 교차 베기 — 공격력 75% 피해 ×2 · 쿨타임 4초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'shadow_step_dual', baseId: 'shadow_step', tree: 'dualist', tier: 20, unlock: 20, slot: 1, job: 'rogue', style: 'dual', name: '그림자 선풍', trigger: 'key_only', triggerShort: '지정 키 · 그림자 선풍', triggerLong: '스킬 탭에서 지정한 키 — 전방 대시 경로 베기', cooldownMs: 5000, cooldownSec: 5, manaCost: 12, coef: 0.9, manaPower: 0, range: 4.5, radius: 1.8, knockback: 0, hits: 1, dashWidth: 1.8, fxStyle: 'dual', effectShort: '전방 대시 경로 베기', effectLong: '전방 대시 경로 베기 — 공격력 90% 피해 · 쿨타임 5초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'venom_flurry_dual', baseId: 'venom_flurry', tree: 'dualist', tier: 20, unlock: 20, slot: 2, job: 'rogue', style: 'dual', name: '독날 난무', trigger: 'key_only', triggerShort: '지정 키 · 독날 난무', triggerLong: '스킬 탭에서 지정한 키 — 전방 4연속 난무 · 중독', cooldownMs: 8000, cooldownSec: 8, manaCost: 18, coef: 0.55, manaPower: 0, range: 4.5, radius: 2.8, knockback: 0, hits: 4, poisonTicks: 60, coneDot: 0.35, fxStyle: 'dual', effectShort: '전방 4연속 난무 · 중독', effectLong: '전방 4연속 난무 · 중독 — 공격력 55% 피해 ×4 · 쿨타임 8초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'smoke_veil_dual', baseId: 'smoke_veil', tree: 'dualist', tier: 20, unlock: 20, slot: 3, job: 'rogue', style: 'dual', name: '질풍 광기', trigger: 'key_only', triggerShort: '지정 키 · 질풍 광기', triggerLong: '스킬 탭에서 지정한 키 — 자주빛 연무 · 공격속도·이동속도', cooldownMs: 15000, cooldownSec: 15, manaCost: 22, coef: 0, manaPower: 0, range: 6, radius: 4, knockback: 0, durationTicks: 120, attackSpeedAdd: 0.6, fxStyle: 'dual', effectShort: '자주빛 연무 · 공격속도·이동속도', effectLong: '자주빛 연무 · 공격속도·이동속도 — 자주빛 연무 · 공격속도·이동속도 · 쿨타임 15초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'd_storm', baseId: 'venom_flurry', tree: 'dualist', tier: 30, unlock: 30, slot: 0, job: 'rogue', style: 'dual', name: '쌍검 폭풍', trigger: 'key_only', triggerShort: '지정 키 · 쌍검 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 전방 6연속 쌍검 폭풍 · 중독 II', cooldownMs: 12000, cooldownSec: 12, manaCost: 24, coef: 0.9, manaPower: 0, range: 5, radius: 3.2, knockback: 0, hits: 6, poisonTicks: 60, poisonAmp: 1, coneDot: 0.35, fxStyle: 'dual', effectShort: '전방 6연속 쌍검 폭풍 · 중독 II', effectLong: '전방 6연속 쌍검 폭풍 · 중독 II — 공격력 90% 피해 ×6 · 쿨타임 12초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'd_gale', baseId: 'shadow_step', tree: 'dualist', tier: 30, unlock: 30, slot: 1, job: 'rogue', style: 'dual', name: '질풍 참격', trigger: 'key_only', triggerShort: '지정 키 · 질풍 참격', triggerLong: '스킬 탭에서 지정한 키 — 6.5칸 대시 일섬 참격', cooldownMs: 8000, cooldownSec: 8, manaCost: 20, coef: 2.4, manaPower: 0, range: 6.5, radius: 2.4, knockback: 0, hits: 1, dashWidth: 2.4, fxStyle: 'dual', effectShort: '6.5칸 대시 일섬 참격', effectLong: '6.5칸 대시 일섬 참격 — 공격력 240% 피해 · 쿨타임 8초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'd_cross', baseId: 'backstab', tree: 'dualist', tier: 30, unlock: 30, slot: 2, job: 'rogue', style: 'dual', name: '쌍월 교차', trigger: 'key_only', triggerShort: '지정 키 · 쌍월 교차', triggerLong: '스킬 탭에서 지정한 키 — 4연속 쌍월 X자 교차 베기', cooldownMs: 9000, cooldownSec: 9, manaCost: 22, coef: 1.4, manaPower: 0, range: 4.5, radius: 0, knockback: 0, hits: 4, fxStyle: 'dual', effectShort: '4연속 쌍월 X자 교차 베기', effectLong: '4연속 쌍월 X자 교차 베기 — 공격력 140% 피해 ×4 · 쿨타임 9초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'abyss_exec_dual', baseId: 'abyss_exec', tree: 'dualist', tier: 30, unlock: 30, slot: 3, job: 'rogue', style: 'dual', name: '심연의 쌍처형', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 심연의 쌍처형', triggerLong: '스킬 탭에서 지정한 키 — 대상 앞 순간이동 · 3연속 X자 처형', cooldownMs: 22000, cooldownSec: 22, manaCost: 30, coef: 3, manaPower: 0, range: 12, radius: 2.3, knockback: 0.5, hits: 3, fxStyle: 'dual', effectShort: '대상 앞 순간이동 · 3연속 X자 처형', effectLong: '대상 앞 순간이동 · 3연속 X자 처형 — 공격력 300% 피해 ×3 · 쿨타임 22초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pierce_shot', baseId: 'pierce_shot', tree: 'ranger', tier: 20, unlock: 20, slot: 0, job: 'archer', style: 'shortbow', name: '속사 연발', trigger: 'key_only', triggerShort: '지정 키 · 속사 연발', triggerLong: '스킬 탭에서 지정한 키 — 2연속 속사 화살', cooldownMs: 5000, cooldownSec: 5, manaCost: 8, coef: 1, manaPower: 0, range: 20, radius: 0.9, knockback: 0, hits: 2, fxStyle: 'shortbow', effectShort: '2연속 속사 화살', effectLong: '2연속 속사 화살 — 공격력 100% 피해 ×2 · 쿨타임 5초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'multi_shot', baseId: 'multi_shot', tree: 'ranger', tier: 20, unlock: 20, slot: 1, job: 'archer', style: 'shortbow', name: '부채꼴 난사', trigger: 'key_only', triggerShort: '지정 키 · 부채꼴 난사', triggerLong: '스킬 탭에서 지정한 키 — 5갈래 부채꼴 연사', cooldownMs: 7000, cooldownSec: 7, manaCost: 10, coef: 0.72, manaPower: 0, range: 12, radius: 0.45, knockback: 0, hits: 1, rays: 5, spreadDeg: 20, fxStyle: 'shortbow', effectShort: '5갈래 부채꼴 연사', effectLong: '5갈래 부채꼴 연사 — 공격력 72% 피해 · 쿨타임 7초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'gale_rain', baseId: 'gale_rain', tree: 'ranger', tier: 20, unlock: 20, slot: 2, job: 'archer', style: 'shortbow', name: '돌풍 화살비', trigger: 'key_only', triggerShort: '지정 키 · 돌풍 화살비', triggerLong: '스킬 탭에서 지정한 키 — 목표 지점 3파도 화살비', cooldownMs: 11000, cooldownSec: 11, manaCost: 14, coef: 0.42, manaPower: 0, range: 14, radius: 5, knockback: 0, hits: 3, fxStyle: 'shortbow', effectShort: '목표 지점 3파도 화살비', effectLong: '목표 지점 3파도 화살비 — 공격력 42% 피해 ×3 · 쿨타임 11초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'vine_snare', baseId: 'vine_snare', tree: 'ranger', tier: 20, unlock: 20, slot: 3, job: 'archer', style: 'shortbow', name: '회피 덤블링', trigger: 'key_only', triggerShort: '지정 키 · 회피 덤블링', triggerLong: '스킬 탭에서 지정한 키 — 뒤로 도약 · 이동속도 · 둔화 덫', cooldownMs: 14000, cooldownSec: 14, manaCost: 14, coef: 0.6, manaPower: 0, range: 4.5, radius: 3, knockback: 0, hits: 1, slowAmp: 1, durationTicks: 60, speedAmp: 1, dodgeBack: 4.5, fxStyle: 'shortbow', effectShort: '뒤로 도약 · 이동속도 · 둔화 덫', effectLong: '뒤로 도약 · 이동속도 · 둔화 덫 — 공격력 60% 피해 · 쿨타임 14초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'rg_flurry', baseId: 'pierce_shot', tree: 'ranger', tier: 30, unlock: 30, slot: 0, job: 'archer', style: 'shortbow', name: '폭풍 연발', trigger: 'key_only', triggerShort: '지정 키 · 폭풍 연발', triggerLong: '스킬 탭에서 지정한 키 — 22칸 5연속 폭풍 속사', cooldownMs: 8000, cooldownSec: 8, manaCost: 18, coef: 1.2, manaPower: 0, range: 22, radius: 1, knockback: 0, hits: 5, fxStyle: 'shortbow', effectShort: '22칸 5연속 폭풍 속사', effectLong: '22칸 5연속 폭풍 속사 — 공격력 120% 피해 ×5 · 쿨타임 8초 · 마나 18 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'rg_volley', baseId: 'multi_shot', tree: 'ranger', tier: 30, unlock: 30, slot: 1, job: 'archer', style: 'shortbow', name: '화살 폭우', trigger: 'key_only', triggerShort: '지정 키 · 화살 폭우', triggerLong: '스킬 탭에서 지정한 키 — 7갈래 부채꼴 화살 폭우', cooldownMs: 10000, cooldownSec: 10, manaCost: 20, coef: 0.9, manaPower: 0, range: 14, radius: 0.5, knockback: 0, hits: 1, rays: 7, spreadDeg: 24, fxStyle: 'shortbow', effectShort: '7갈래 부채꼴 화살 폭우', effectLong: '7갈래 부채꼴 화살 폭우 — 공격력 90% 피해 · 쿨타임 10초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'rg_rain', baseId: 'gale_rain', tree: 'ranger', tier: 30, unlock: 30, slot: 2, job: 'archer', style: 'shortbow', name: '돌풍 폭풍', trigger: 'key_only', triggerShort: '지정 키 · 돌풍 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 목표 지점 4파도 돌풍 화살비', cooldownMs: 14000, cooldownSec: 14, manaCost: 24, coef: 0.8, manaPower: 0, range: 15, radius: 5.5, knockback: 0, hits: 4, fxStyle: 'shortbow', effectShort: '목표 지점 4파도 돌풍 화살비', effectLong: '목표 지점 4파도 돌풍 화살비 — 공격력 80% 피해 ×4 · 쿨타임 14초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'star_meteor', baseId: 'star_meteor', tree: 'ranger', tier: 30, unlock: 30, slot: 3, job: 'archer', style: 'shortbow', name: '바람의 환무', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 바람의 환무', triggerLong: '스킬 탭에서 지정한 키 — 주변 360° 고속 화살 폭풍', cooldownMs: 24000, cooldownSec: 24, manaCost: 22, coef: 1.05, manaPower: 0, range: 5.5, radius: 5.5, knockback: 0, hits: 2, fxStyle: 'shortbow', effectShort: '주변 360° 고속 화살 폭풍', effectLong: '주변 360° 고속 화살 폭풍 — 공격력 105% 피해 ×2 · 쿨타임 24초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pierce_shot_longbow', baseId: 'pierce_shot', tree: 'sniper', tier: 20, unlock: 20, slot: 0, job: 'archer', style: 'longbow', name: '관통 저격', trigger: 'key_only', triggerShort: '지정 키 · 관통 저격', triggerLong: '스킬 탭에서 지정한 키 — 28칸 관통 바람 빔', cooldownMs: 5000, cooldownSec: 5, manaCost: 8, coef: 2.1, manaPower: 0, range: 28, radius: 1.1, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '28칸 관통 바람 빔', effectLong: '28칸 관통 바람 빔 — 공격력 210% 피해 · 쿨타임 5초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'multi_shot_longbow', baseId: 'multi_shot', tree: 'sniper', tier: 20, unlock: 20, slot: 1, job: 'archer', style: 'longbow', name: '폭풍 쌍시', trigger: 'key_only', triggerShort: '지정 키 · 폭풍 쌍시', triggerLong: '스킬 탭에서 지정한 키 — 좁은 각도 2발 집중 저격', cooldownMs: 7000, cooldownSec: 7, manaCost: 10, coef: 1.45, manaPower: 0, range: 20, radius: 0.5, knockback: 0, hits: 1, rays: 2, spreadDeg: 4, fxStyle: 'longbow', effectShort: '좁은 각도 2발 집중 저격', effectLong: '좁은 각도 2발 집중 저격 — 공격력 145% 피해 · 쿨타임 7초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'gale_rain_longbow', baseId: 'gale_rain', tree: 'sniper', tier: 20, unlock: 20, slot: 2, job: 'archer', style: 'longbow', name: '유성 강하', trigger: 'key_only', triggerShort: '지정 키 · 유성 강하', triggerLong: '스킬 탭에서 지정한 키 — 수직 관통 포격', cooldownMs: 11000, cooldownSec: 11, manaCost: 14, coef: 2.2, manaPower: 0, range: 16, radius: 2.2, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '수직 관통 포격', effectLong: '수직 관통 포격 — 공격력 220% 피해 · 쿨타임 11초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'vine_snare_longbow', baseId: 'vine_snare', tree: 'sniper', tier: 20, unlock: 20, slot: 3, job: 'archer', style: 'longbow', name: '속박 덩굴', trigger: 'key_only', triggerShort: '지정 키 · 속박 덩굴', triggerLong: '스킬 탭에서 지정한 키 — 원거리 덩굴 속박 · 둔화 III', cooldownMs: 14000, cooldownSec: 14, manaCost: 14, coef: 1, manaPower: 0, range: 12, radius: 4.2, knockback: 0, hits: 1, slowAmp: 2, durationTicks: 80, fxStyle: 'longbow', effectShort: '원거리 덩굴 속박 · 둔화 III', effectLong: '원거리 덩굴 속박 · 둔화 III — 공격력 100% 피해 · 쿨타임 14초 · 마나 14 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'sn_shot', baseId: 'pierce_shot', tree: 'sniper', tier: 30, unlock: 30, slot: 0, job: 'archer', style: 'longbow', name: '필멸의 한 발', trigger: 'key_only', triggerShort: '지정 키 · 필멸의 한 발', triggerLong: '스킬 탭에서 지정한 키 — 30칸 필멸의 관통 저격', cooldownMs: 10000, cooldownSec: 10, manaCost: 20, coef: 5.5, manaPower: 0, range: 30, radius: 1.2, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '30칸 필멸의 관통 저격', effectLong: '30칸 필멸의 관통 저격 — 공격력 550% 피해 · 쿨타임 10초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'sn_barrage', baseId: 'multi_shot', tree: 'sniper', tier: 30, unlock: 30, slot: 1, job: 'archer', style: 'longbow', name: '성운 연격', trigger: 'key_only', triggerShort: '지정 키 · 성운 연격', triggerLong: '스킬 탭에서 지정한 키 — 좁은 각도 3연속 성운 저격', cooldownMs: 9000, cooldownSec: 9, manaCost: 20, coef: 2.2, manaPower: 0, range: 24, radius: 0.5, knockback: 0, hits: 1, rays: 3, spreadDeg: 3, fxStyle: 'longbow', effectShort: '좁은 각도 3연속 성운 저격', effectLong: '좁은 각도 3연속 성운 저격 — 공격력 220% 피해 · 쿨타임 9초 · 마나 20 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'sn_meteor', baseId: 'gale_rain', tree: 'sniper', tier: 30, unlock: 30, slot: 2, job: 'archer', style: 'longbow', name: '유성 포격', trigger: 'key_only', triggerShort: '지정 키 · 유성 포격', triggerLong: '스킬 탭에서 지정한 키 — 18칸 유성 수직 포격', cooldownMs: 12000, cooldownSec: 12, manaCost: 22, coef: 4.5, manaPower: 0, range: 18, radius: 3, knockback: 0, hits: 1, fxStyle: 'longbow', effectShort: '18칸 유성 수직 포격', effectLong: '18칸 유성 수직 포격 — 공격력 450% 피해 · 쿨타임 12초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'star_meteor_longbow', baseId: 'star_meteor', tree: 'sniper', tier: 30, unlock: 30, slot: 3, job: 'archer', style: 'longbow', name: '성운 천공시', ult: true, trigger: 'key_only', triggerShort: '지정 키 · 성운 천공시', triggerLong: '스킬 탭에서 지정한 키 — 28칸 별빛 관통포 + 확산 대폭발', cooldownMs: 24000, cooldownSec: 24, manaCost: 22, coef: 2.1, manaPower: 0, range: 28, radius: 1.9, knockback: 0.4, hits: 1, splashRadius: 4, splashCoef: 1.3, fxStyle: 'longbow', effectShort: '28칸 별빛 관통포 + 확산 대폭발', effectLong: '28칸 별빛 관통포 + 확산 대폭발 — 공격력 210% 피해 · 쿨타임 24초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'fireball', baseId: 'fireball', tree: 'elementalist', tier: 20, unlock: 20, slot: 0, job: 'mage', style: 'staff', name: '대화염구', trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 대화염구', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅 — 반경 4칸 화염 폭발 · 불장판', cooldownMs: 5000, cooldownSec: 5, manaCost: 8, coef: 3.3, manaPower: 0.25, range: 16, radius: 4, knockback: 0.35, burnTicks: 60, castMs: 750, fxStyle: 'staff', effectShort: '반경 4칸 화염 폭발 · 불장판', effectLong: '반경 4칸 화염 폭발 · 불장판 — 공격력 330% 피해 · 쿨타임 5초 · 마나 8 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'lightning', baseId: 'lightning', tree: 'elementalist', tier: 20, unlock: 20, slot: 1, job: 'mage', style: 'staff', name: '낙뢰 폭풍', trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 낙뢰 폭풍', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅 — 반경 4칸 다중 낙뢰', cooldownMs: 8000, cooldownSec: 8, manaCost: 10, coef: 3.6, manaPower: 0.25, range: 9, radius: 4, knockback: 0, maxTargets: 6, castMs: 800, fxStyle: 'staff', effectShort: '반경 4칸 다중 낙뢰', effectLong: '반경 4칸 다중 낙뢰 — 공격력 360% 피해 · 쿨타임 8초 · 마나 10 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'frost_lance', baseId: 'frost_lance', tree: 'elementalist', tier: 20, unlock: 20, slot: 2, job: 'mage', style: 'staff', name: '빙하 파열', trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 빙하 파열', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅 — 전방 부채꼴 얼음 가시 · 둔화·빙결', cooldownMs: 8000, cooldownSec: 8, manaCost: 12, coef: 5.5, manaPower: 0.25, range: 10, radius: 4.5, knockback: 0, slowAmp: 1, freezeTicks: 40, durationTicks: 60, coneDeg: 85, castMs: 850, fxStyle: 'staff', effectShort: '전방 부채꼴 얼음 가시 · 둔화·빙결', effectLong: '전방 부채꼴 얼음 가시 · 둔화·빙결 — 공격력 550% 피해 · 쿨타임 8초 · 마나 12 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'meteor_fall', baseId: 'meteor_fall', tree: 'elementalist', tier: 20, unlock: 20, slot: 3, job: 'mage', style: 'staff', name: '거대 유성 낙하', trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 거대 유성 낙하', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅 — 반경 5.5칸 초광역 대폭발', cooldownMs: 15000, cooldownSec: 15, manaCost: 22, coef: 17, manaPower: 0.25, range: 16, radius: 5.5, knockback: 0.5, castMs: 1100, fxStyle: 'staff', effectShort: '반경 5.5칸 초광역 대폭발', effectLong: '반경 5.5칸 초광역 대폭발 — 공격력 1700% 피해 · 쿨타임 15초 · 마나 22 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'el_inferno', baseId: 'fireball', tree: 'elementalist', tier: 30, unlock: 30, slot: 0, job: 'mage', style: 'staff', name: '지옥불 폭풍', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 지옥불 폭풍', triggerLong: '스킬 탭에서 지정한 키 — 반경 5칸 지옥불 폭발 · 강력한 불장판', cooldownMs: 12000, cooldownSec: 12, manaCost: 24, coef: 6, manaPower: 0.25, range: 18, radius: 5, knockback: 0.4, burnTicks: 100, fxStyle: 'staff', effectShort: '반경 5칸 지옥불 폭발 · 강력한 불장판', effectLong: '반경 5칸 지옥불 폭발 · 강력한 불장판 — 공격력 600% 피해 · 쿨타임 12초 · 마나 24 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'el_glacier', baseId: 'frost_lance', tree: 'elementalist', tier: 30, unlock: 30, slot: 1, job: 'mage', style: 'staff', name: '빙하기', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 빙하기', triggerLong: '스킬 탭에서 지정한 키 — 전방 100° 빙하기 · 둔화 III·빙결', cooldownMs: 14000, cooldownSec: 14, manaCost: 26, coef: 8, manaPower: 0.25, range: 12, radius: 5, knockback: 0, slowTicks: 80, slowAmp: 2, freezeTicks: 50, durationTicks: 80, coneDeg: 100, fxStyle: 'staff', effectShort: '전방 100° 빙하기 · 둔화 III·빙결', effectLong: '전방 100° 빙하기 · 둔화 III·빙결 — 공격력 800% 피해 · 쿨타임 14초 · 마나 26 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'el_comet', baseId: 'meteor_fall', tree: 'elementalist', tier: 30, unlock: 30, slot: 2, job: 'mage', style: 'staff', name: '혜성 낙하', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 혜성 낙하', triggerLong: '스킬 탭에서 지정한 키 — 반경 6칸 혜성 대폭발', cooldownMs: 18000, cooldownSec: 18, manaCost: 30, coef: 22, manaPower: 0.25, range: 18, radius: 6, knockback: 0.6, fxStyle: 'staff', effectShort: '반경 6칸 혜성 대폭발', effectLong: '반경 6칸 혜성 대폭발 — 공격력 2200% 피해 · 쿨타임 18초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'thunder_storm', baseId: 'thunder_storm', tree: 'elementalist', tier: 30, unlock: 30, slot: 3, job: 'mage', style: 'staff', name: '천벌의 뇌우', ult: true, trigger: 'key_only', triggerShort: '스킬 키 → 우클릭 · 천벌의 뇌우', triggerLong: '스킬 키로 선택 후 우클릭 캐스팅 — 범위 7칸 5갈래 낙뢰 폭격', cooldownMs: 20000, cooldownSec: 20, manaCost: 28, coef: 18, manaPower: 0.25, range: 14, radius: 7, knockback: 0, strikes: 5, strikeRadius: 2.2, castMs: 1250, fxStyle: 'staff', effectShort: '범위 7칸 5갈래 낙뢰 폭격', effectLong: '범위 7칸 5갈래 낙뢰 폭격 — 공격력 1800% 피해 · 쿨타임 20초 · 마나 28 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'heal_field', baseId: 'heal_field', tree: 'priest', tier: 20, unlock: 20, slot: 0, job: 'mage', style: 'tome', name: '회복진', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 회복진', triggerLong: '스킬 탭에서 지정한 키 — 반경 5칸 8초 회복 장판', cooldownMs: 12000, cooldownSec: 12, manaCost: 30, coef: 2.6, manaPower: 0.15, range: 5, radius: 5, knockback: 0, durationTicks: 160, healIntervalTicks: 20, fxStyle: 'talisman', effectShort: '반경 5칸 8초 회복 장판', effectLong: '반경 5칸 8초 회복 장판 — 회복량 260% · 쿨타임 12초 · 마나 30 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'barrier', baseId: 'barrier', tree: 'priest', tier: 20, unlock: 20, slot: 1, job: 'mage', style: 'tome', name: '결계', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 결계', triggerLong: '스킬 탭에서 지정한 키 — 파티 8칸 8초 받는 피해 -25%', cooldownMs: 18000, cooldownSec: 18, manaCost: 40, coef: 0, manaPower: 0, range: 8, radius: 8, knockback: 0, durationTicks: 160, reduce: 0.25, fxStyle: 'talisman', effectShort: '파티 8칸 8초 받는 피해 -25%', effectLong: '파티 8칸 8초 받는 피해 -25% — 파티 8칸 8초 받는 피해 -25% · 쿨타임 18초 · 마나 40 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pure_talisman', baseId: 'pure_talisman', tree: 'priest', tier: 20, unlock: 20, slot: 2, job: 'mage', style: 'tome', name: '정화의 부적', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 정화의 부적', triggerLong: '스킬 탭에서 지정한 키 — 비취 부적 3연사 · 둔화 · 아군 디버프 해제', cooldownMs: 10000, cooldownSec: 10, manaCost: 25, coef: 2.2, manaPower: 0.15, range: 14, radius: 0.7, knockback: 0, slowTicks: 40, rays: 3, spreadDeg: 16, fxStyle: 'talisman', effectShort: '비취 부적 3연사 · 둔화 · 아군 디버프 해제', effectLong: '비취 부적 3연사 · 둔화 · 아군 디버프 해제 — 공격력 220% 피해 · 쿨타임 10초 · 마나 25 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'spirit_totem', baseId: 'spirit_totem', tree: 'priest', tier: 20, unlock: 20, slot: 3, job: 'mage', style: 'tome', name: '신수 등불', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 신수 등불', triggerLong: '스킬 탭에서 지정한 키 — 8초 장판 · 적 지속 피해 · 아군 회복', cooldownMs: 18000, cooldownSec: 18, manaCost: 40, coef: 4.2, manaPower: 0.15, range: 9, radius: 4.5, knockback: 0, slowTicks: 40, durationTicks: 160, tickIntervalTicks: 20, healPerTick: 1.5, fxStyle: 'talisman', effectShort: '8초 장판 · 적 지속 피해 · 아군 회복', effectLong: '8초 장판 · 적 지속 피해 · 아군 회복 — 회복량 420% · 쿨타임 18초 · 마나 40 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pr_sanctuary', baseId: 'heal_field', tree: 'priest', tier: 30, unlock: 30, slot: 0, job: 'mage', style: 'tome', name: '성역', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 성역', triggerLong: '스킬 탭에서 지정한 키 — 반경 7칸 10초 대형 회복진', cooldownMs: 16000, cooldownSec: 16, manaCost: 40, coef: 3.6, manaPower: 0.15, range: 6, radius: 7, knockback: 0, durationTicks: 200, healIntervalTicks: 20, fxStyle: 'talisman', effectShort: '반경 7칸 10초 대형 회복진', effectLong: '반경 7칸 10초 대형 회복진 — 회복량 360% · 쿨타임 16초 · 마나 40 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pr_judgment', baseId: 'pure_talisman', tree: 'priest', tier: 30, unlock: 30, slot: 1, job: 'mage', style: 'tome', name: '심판의 빛', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 심판의 빛', triggerLong: '스킬 탭에서 지정한 키 — 심판 부적 5연사 · 둔화 II · 디버프 해제', cooldownMs: 12000, cooldownSec: 12, manaCost: 28, coef: 4, manaPower: 0.15, range: 16, radius: 0.8, knockback: 0, slowTicks: 60, slowAmp: 1, rays: 5, spreadDeg: 20, fxStyle: 'talisman', effectShort: '심판 부적 5연사 · 둔화 II · 디버프 해제', effectLong: '심판 부적 5연사 · 둔화 II · 디버프 해제 — 공격력 400% 피해 · 쿨타임 12초 · 마나 28 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'pr_blessing', baseId: 'spirit_totem', tree: 'priest', tier: 30, unlock: 30, slot: 2, job: 'mage', style: 'tome', name: '축복의 등불', instant: true, trigger: 'key_only', triggerShort: '지정 키 · 축복의 등불', triggerLong: '스킬 탭에서 지정한 키 — 10초 축복 등불 장판 · 적 피해 + 아군 대량 회복', cooldownMs: 20000, cooldownSec: 20, manaCost: 42, coef: 5, manaPower: 0.15, range: 9, radius: 5, knockback: 0, slowTicks: 40, slowAmp: 1, durationTicks: 200, tickIntervalTicks: 20, healPerTick: 2.2, fxStyle: 'talisman', effectShort: '10초 축복 등불 장판 · 적 피해 + 아군 대량 회복', effectLong: '10초 축복 등불 장판 · 적 피해 + 아군 대량 회복 — 회복량 500% · 쿨타임 20초 · 마나 42 · 스킬 레벨이 오를 때마다 피해·효과 +15%' },
    { id: 'immortal_palace', baseId: 'immortal_palace', tree: 'priest', tier: 30, unlock: 30, slot: 3, job: 'mage', style: 'tome', name: '선인의 천궁', ult: true, instant: true, trigger: 'key_only', triggerShort: '지정 키 · 선인의 천궁', triggerLong: '스킬 탭에서 지정한 키 — 9칸 대량 회복 + 보호막 + 힘 II', cooldownMs: 26000, cooldownSec: 26, manaCost: 70, coef: 5, manaPower: 0.15, range: 9, radius: 9, knockback: 0, durationTicks: 200, strengthAmp: 1, fxStyle: 'talisman', effectShort: '9칸 대량 회복 + 보호막 + 힘 II', effectLong: '9칸 대량 회복 + 보호막 + 힘 II — 공격력 500% 피해 · 쿨타임 26초 · 마나 70 · 스킬 레벨이 오를 때마다 피해·효과 +15%', shieldAmp: 2 }
  ]

  // ── 색인 ─────────────────────────────────────────────────────────
  var BY_ID = {}
  var BY_TREE = {}
  var TREE_BY_ID = {}
  var i0
  for (i0 = 0; i0 < TREES.length; i0++) {
    TREE_BY_ID[TREES[i0].id] = TREES[i0]
    BY_TREE[TREES[i0].id] = []
  }
  for (i0 = 0; i0 < SKILLS.length; i0++) {
    var sk0 = SKILLS[i0]
    BY_ID[sk0.id] = sk0
    if (!BY_TREE[sk0.tree]) BY_TREE[sk0.tree] = []
    BY_TREE[sk0.tree].push(sk0)
  }
  function sortTree(tid) {
    var list = BY_TREE[tid] || []
    list.sort(function (a, b) {
      if (a.tier !== b.tier) return a.tier - b.tier
      return a.slot - b.slot
    })
    BY_TREE[tid] = list
    return list
  }
  for (i0 = 0; i0 < TREES.length; i0++) sortTree(TREES[i0].id)

  function treeById(treeId) {
    return TREE_BY_ID[String(treeId || '')] || null
  }
  function isAdvTree(treeId) {
    var t = treeById(treeId)
    return !!(t && t.kind === 'adv')
  }
  function treesForJob(jobId) {
    var j = String(jobId || '')
    var out = []
    var i
    for (i = 0; i < TREES.length; i++) {
      if (TREES[i].job === j) out.push(TREES[i])
    }
    return out
  }
  // 지금 이 플레이어가 열 수 있는 트리 id 목록 — [기본 직업 트리, (전직했으면) 고른 전직 트리]
  function accessibleTreeIds(jobId, advId) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    if (j === 'shaman') j = 'mage'
    var out = []
    if (TREE_BY_ID[j] && TREE_BY_ID[j].kind === 'base') out.push(j)
    var a = String(advId === undefined || advId === null ? '' : advId)
    var at = TREE_BY_ID[a]
    if (at && at.kind === 'adv' && at.job === j) out.push(a)
    return out
  }
  // 스킬(또는 트리)에 지금 접근할 수 있나 — 기본 트리는 직업만 맞으면, 전직 트리는 그 전직을 골라야 한다.
  function treeAccessible(treeOrSkill, jobId, advId) {
    var tid = ''
    var j0 = String(jobId === undefined || jobId === null ? '' : jobId)
    if (j0 === 'shaman') j0 = 'mage'
    if (treeOrSkill && typeof treeOrSkill === 'object') {
      if (isCommonSkill(treeOrSkill)) return !!j0
      tid = String(treeOrSkill.tree || '')
    } else {
      tid = String(treeOrSkill || '')
      if (tid === 'common') return !!j0
    }
    var t = TREE_BY_ID[tid]
    if (!t) return false
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    if (j === 'shaman') j = 'mage'
    if (t.job !== j) return false
    if (t.kind === 'base') return true
    return String(advId === undefined || advId === null ? '' : advId) === tid
  }
  function skillsOfTree(treeId) {
    var tid = String(treeId || '')
    return (BY_TREE[tid] || []).slice()
  }
  function skillsOfTier(treeId, tier) {
    var list = BY_TREE[String(treeId || '')] || []
    var out = []
    var want = Math.floor(Number(tier) || 0)
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].tier) === want) out.push(list[i])
    }
    return out
  }
  function tiersOfTree(treeId) {
    var t = TREE_BY_ID[String(treeId || '')]
    return t ? t.tiers.slice() : []
  }
  // 스타일 → 전직 트리 id (기존 forJob(job, style) 호환)
  var STYLE_TO_TREE = {
    shield: 'guardian', greatsword: 'berserker', single: 'assassin', dual: 'dualist',
    shortbow: 'ranger', longbow: 'sniper', staff: 'elementalist', tome: 'priest'
  }
  function treeIdOfStyle(jobId, style) {
    var j = String(jobId || '')
    if (j === 'shaman') j = 'mage'
    var st = String(style || '')
    var tid = STYLE_TO_TREE[st]
    if (tid) {
      var t = TREE_BY_ID[tid]
      if (t && t.job === j) return tid
    }
    return j
  }
  // forJob(jobId, style) — style 이 있으면 그 전직 트리 8스킬, 없으면 베이스 직업 트리 16스킬.
  function forJob(jobId, style) {
    var j = String(jobId || '')
    if (j === 'shaman') j = 'mage'
    var st = String(style || '')
    var tid = j
    if (st && STYLE_TO_TREE[st]) {
      var cand = STYLE_TO_TREE[st]
      if (TREE_BY_ID[cand] && TREE_BY_ID[cand].job === j) tid = cand
    }
    return skillsOfTree(tid)
  }
  function forJobStyle(jobId, style) {
    return forJob(jobId, style)
  }
  function allForJob(jobId) {
    var j = String(jobId || '')
    if (j === 'shaman') j = 'mage'
    var out = []
    var ts = treesForJob(j)
    for (var i = 0; i < ts.length; i++) {
      var list = skillsOfTree(ts[i].id)
      for (var k = 0; k < list.length; k++) out.push(list[k])
    }
    return out
  }
  function allSkills() { return SKILLS }
  function byId(id) { return BY_ID[String(id === undefined || id === null ? '' : id)] || null }
  // ── 2026-12-30 전 직업 공통 스킬(구르기·스텝) 도우미 ──────────────────
  function isCommonSkill(skillOrId) {
    if (!skillOrId) return false
    if (typeof skillOrId === 'object') return skillOrId.common === true || String(skillOrId.job || '') === '*'
    var sk = BY_ID[String(skillOrId)]
    return !!(sk && (sk.common === true || String(sk.job || '') === '*'))
  }
  function commonSkills() {
    var out = []
    for (var i = 0; i < SKILLS.length; i++) if (isCommonSkill(SKILLS[i])) out.push(SKILLS[i])
    return out
  }
  function evadeCounterpart(skillOrId) {
    var id = ''
    if (skillOrId && typeof skillOrId === 'object') id = String(skillOrId.id || '')
    else id = String(skillOrId === undefined || skillOrId === null ? '' : skillOrId)
    return String(EVADE_COUNTERPART[id] || '')
  }
  function isEvadeSkill(skillOrId) {
    if (skillOrId && typeof skillOrId === 'object') return String(skillOrId.exclusive || '') === EVADE_GROUP
    return !!EVADE_COUNTERPART[String(skillOrId === undefined || skillOrId === null ? '' : skillOrId)]
  }
  function bySlot(jobId, idx, style) {
    var list = forJob(jobId, style)
    var n = Math.floor(Number(idx) || 0)
    return (n >= 0 && n < list.length) ? list[n] : null
  }
  function coefOf(jobId) {
    var c = JOB_COEF[String(jobId || '')]
    return c || null
  }
  function weaponFixOf(jobId) {
    var v = WEAPON_ATK_FIX[String(jobId || '')]
    return v === undefined ? 0 : v
  }
  // 스탯 보정 합 — 스탯은 속성 효과로만 들어가고 스킬 공식은 최종 공격력을 읽는다(호환용, 항상 0).
  function statBonus(jobId, str, vit, agi, luk) { return 0 }
  // 공격력에서 스킬 기본 피해 — coef 와 manaPower 반영
  function skillPower(jobId, attack, statBonusValue, coef, manaSpent, manaPower) {
    var c = coefOf(jobId)
    var p = c ? c.p : BASE_P
    var base = (Number(attack) || 0) * (p / BASE_P) + (Number(statBonusValue) || 0)
    var dmg = base * (Number(coef) || 0)
    if (manaSpent > 0 && manaPower > 0) dmg += (Number(manaSpent) || 0) * manaPower
    return dmg
  }

  // ── SP — 레벨당 2 SP · 스킬 최대 5레벨 (2026-12-25 Lv.0 시작) ──────
  //   총 SP = level × 2 (Lv.0 = 0 · Lv.1 = 2 · Lv.5 = 10 …) — 이미 투자한 SP 는 그대로, 남은 SP 만 재계산
  function spTotalOf(level) {
    var lv = Math.floor(Number(level))
    if (!isFinite(lv)) lv = 0
    if (lv < 0) lv = 0
    if (lv > 100) lv = 100
    return lv * SP_PER_LEVEL
  }
  // 스킬 레벨별 배율 — Lv.1 = 1.0 · Lv.5 = 1.60 (계수 +15%/Lv)
  function coefMultAt(lv) {
    var L = Math.max(1, Math.min(MAX_SKILL_LV, Math.floor(Number(lv) || 1)))
    return 1 + LV_COEF_STEP * (L - 1)
  }
  // 지속·회전 시간 배율 — Lv.1 = 1.0 · Lv.5 = 1.40 (+10%/Lv)
  function durMultAt(lv) {
    var L = Math.max(1, Math.min(MAX_SKILL_LV, Math.floor(Number(lv) || 1)))
    return 1 + LV_DUR_STEP * (L - 1)
  }
  function round3(v) { return Math.round((Number(v) || 0) * 1000) / 1000 }
  // atLevel(skill, lv) — 투자 레벨 lv 의 실제 발동용 스킬 사본.
  //   계수(피해·회복) +15%/Lv, 마나 몫 +15%/Lv, 지속·회전 시간 +10%/Lv.
  //   lv <= 1 이거나 스킬이 없으면 원본을 그대로 돌려준다(복사 없음).
  function atLevel(skill, lv) {
    if (!skill) return null
    var L = Math.max(1, Math.min(MAX_SKILL_LV, Math.floor(Number(lv) || 1)))
    var out = {}
    var k
    for (k in skill) out[k] = skill[k]
    out.lv = L
    if (L <= 1) return out
    var cm = coefMultAt(L)
    var dm = durMultAt(L)
    if (Number(skill.coef) > 0) out.coef = round3(skill.coef * cm)
    if (Number(skill.manaPower) > 0) out.manaPower = round3(skill.manaPower * cm)
    if (Number(skill.ambushCoef) > 0) out.ambushCoef = round3(skill.ambushCoef * cm)
    if (Number(skill.splashCoef) > 0) out.splashCoef = round3(skill.splashCoef * cm)
    if (Number(skill.healPerTick) > 0) out.healPerTick = round3(skill.healPerTick * cm)
    var durKeys = ['durationTicks', 'burnTicks', 'poisonTicks', 'slowTicks', 'resistTicks', 'freezeTicks', 'iframeTicks']
    for (k = 0; k < durKeys.length; k++) {
      var dk = durKeys[k]
      if (dk === 'iframeTicks' && Number(skill.iframeTicksMax) > 0) continue   // 아래에서 Lv.1 → Lv.MAX 선형 보간
      if (Number(skill[dk]) > 0) out[dk] = Math.max(1, Math.round(skill[dk] * dm))
    }
    if (Number(skill.reduce) > 0) out.reduce = round3(Math.min(0.6, skill.reduce * cm))
    // 2026-12-31 회피 스킬(구르기·스텝) — 거리·쿨타임이 스킬 레벨마다 성장한다 (Lv.1 → Lv.MAX 선형 보간).
    //   · 거리: evadeDist(Lv.1) → evadeDistMax(Lv.MAX), 소수 둘째 자리 반올림
    //   · 쿨타임: cooldownMs(Lv.1) → cooldownMsMax(Lv.MAX) · cooldownSec 도 같은 값으로 맞춘다 (예: 구르기 12초 → 8초)
    //   · 무적: iframeTicks(Lv.1) → iframeTicksMax(Lv.MAX) 선형 보간 (소수 틱 허용 — 1틱 = 50ms, 소수 둘째 자리)
    if (Number(skill.evadeDist) > 0) {
      var dMax = Number(skill.evadeDistMax) > 0 ? Number(skill.evadeDistMax) : Number(skill.evadeDist)
      var dNow = Number(skill.evadeDist) + (dMax - Number(skill.evadeDist)) * (L - 1) / (MAX_SKILL_LV - 1)
      out.evadeDist = Math.round(dNow * 100) / 100
    }
    if (Number(skill.cooldownMs) > 0 && Number(skill.cooldownMsMax) > 0) {
      var cdNow = Number(skill.cooldownMs) + (Number(skill.cooldownMsMax) - Number(skill.cooldownMs)) * (L - 1) / (MAX_SKILL_LV - 1)
      out.cooldownMs = Math.round(cdNow)
      out.cooldownSec = Math.round(out.cooldownMs / 100) / 10
    }
    if (Number(skill.iframeTicks) > 0 && Number(skill.iframeTicksMax) > 0) {
      var iMax = Number(skill.iframeTicksMax)
      var iNow = Number(skill.iframeTicks) + (iMax - Number(skill.iframeTicks)) * (L - 1) / (MAX_SKILL_LV - 1)
      out.iframeTicks = Math.round(iNow * 100) / 100
    }
    return out
  }
  // 전직 트리(전직 후 Lv.20·30) 스킬 id 전부 — 전직 초기화·전직 변경 때 그 투자를 비운다.
  function advTreeSkillIds() {
    var out = []
    var i, k
    for (i = 0; i < ADV_TREE_IDS.length; i++) {
      var list = BY_TREE[ADV_TREE_IDS[i]] || []
      for (k = 0; k < list.length; k++) out.push(list[k].id)
    }
    return out
  }
  function baseTreeSkillIds() {
    var out = []
    var i, k
    for (i = 0; i < BASE_TREE_IDS.length; i++) {
      var list = BY_TREE[BASE_TREE_IDS[i]] || []
      for (k = 0; k < list.length; k++) out.push(list[k].id)
    }
    return out
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH_REQ: CH_REQ,
    BASE_P: BASE_P,
    MAX_SKILL_LV: MAX_SKILL_LV,
    SP_PER_LEVEL: SP_PER_LEVEL,
    LV_COEF_STEP: LV_COEF_STEP,
    LV_DUR_STEP: LV_DUR_STEP,
    TIERS_BASE: TIERS_BASE,
    TIERS_ADV: TIERS_ADV,
    K_SKILL_LV_PREFIX: K_SKILL_LV_PREFIX,
    K_SP_TOTAL: K_SP_TOTAL,
    ADV_TREE_IDS: ADV_TREE_IDS,
    BASE_TREE_IDS: BASE_TREE_IDS,
    EVADE_GROUP: EVADE_GROUP,
    EVADE_IDS: EVADE_IDS,
    EVADE_COUNTERPART: EVADE_COUNTERPART,
    JOB_COEF: JOB_COEF,
    WEAPON_ATK_FIX: WEAPON_ATK_FIX,
    TREES: TREES,
    SKILLS: SKILLS,
    treeById: treeById,
    isAdvTree: isAdvTree,
    treesForJob: treesForJob,
    accessibleTreeIds: accessibleTreeIds,
    treeAccessible: treeAccessible,
    skillsOfTree: skillsOfTree,
    skillsOfTier: skillsOfTier,
    tiersOfTree: tiersOfTree,
    treeIdOfStyle: treeIdOfStyle,
    forJob: forJob,
    forJobStyle: forJobStyle,
    allForJob: allForJob,
    allSkills: allSkills,
    byId: byId,
    isCommonSkill: isCommonSkill,
    commonSkills: commonSkills,
    evadeCounterpart: evadeCounterpart,
    isEvadeSkill: isEvadeSkill,
    bySlot: bySlot,
    coefOf: coefOf,
    weaponFixOf: weaponFixOf,
    statBonus: statBonus,
    skillPower: skillPower,
    spTotalOf: spTotalOf,
    coefMultAt: coefMultAt,
    durMultAt: durMultAt,
    atLevel: atLevel,
    advTreeSkillIds: advTreeSkillIds,
    baseTreeSkillIds: baseTreeSkillIds,
    // 서버 다리 그릇 — RpgSkill_Server_v1.js 가 castByKey · investedSpOf · resetSkills 를 채운다
    srv: {}
  }
})()
