// kubejs/startup_scripts/TownNpc_Shared_v1.js
// 🧙 모험가 마을 — 허수아비 동쪽 작업대 3개 유지 (v2 · 2027-01-01)
//   필요: server_scripts/TownNpc_Server_v1.js
//
//   ⚠ 2027-01-01 형락님 — 모험 상점 시안 RS-A 반영과 함께 **상인 NPC 3명(무기상인·갑옷상인·잡화상인)
//     제거**: 자동 소환과 우클릭 상호작용(상점 열기)을 없앴다. 모험 상점은 모험/보스 월드
//     인벤토리 사이드 독의 「모험상점」 탭(RpgShop_Client_v1.js)으로 연다.
//     · 기존 월드에 이미 소환돼 있는 raks_mobs:town_npc 엔티티는 서버가 안전하게 자동 정리(discard)한다.
//     · 허수아비 옆 작업대 3개(강화 모루 · 각인 마법부여대 · 감정 숫돌)와 허수아비·다른 몹은 그대로 보존한다.
//     · raks_mobs-1.0.0.jar 의 엔티티 레지스트리(raks_mobs:town_npc)는 기존 세이브 호환성을 위해 그대로 둔다.
//
//   · 좌표는 마을 중심(-1000, 540) 기준. 표면 y=64 위 (발 y=65).
//   · startup 스크립트라 이 파일을 바꾸면 게임을 \"재시작\"해야 적용된다.
(() => {
  var DIM = 'kubejs:rrpg'
  var VILLAGE_X = -1000
  var VILLAGE_Z = 540
  var FEET_Y = 65                 // 표면 y=64 위 (발 y=65)
  var BUILT_KEY = 'rrpg_built_v10' // RRPG_World_Shared STARTER_BUILT_KEY 와 같은 값
  var ENTITY_ID = 'raks_mobs:town_npc'
  var NPC_TAG = 'town_npc'

  // 2027-01-01 — 상인 3인방 제거. 자동 소환하지 않는다(기존 엔티티는 서버가 정리).
  var ROLES = []

  // 허수아비(-999.5, 65, 518.5) 동쪽 작업대 — 이 정확한 3개만 커스텀 창을 연다.
  // 다른 모루·마법부여대·숫돌은 바닐라 화면을 유지한다. (100% 그대로 보존)
  var WORKSTATIONS = [
    { key: 'forge',    name: '강화 모루',     block: 'minecraft:anvil',            x: -996, y: 65, z: 516 },
    { key: 'engrave',  name: '각인 마법부여대', block: 'minecraft:enchanting_table', x: -996, y: 65, z: 518 },
    { key: 'appraise', name: '감정 숫돌',     block: 'minecraft:grindstone',       x: -996, y: 65, z: 520 }
  ]

  // (호환용) 초기화권 id 목록 — 예전 잡화상인 필터에 쓰던 값
  var RESET_TICKETS = [
    'kubejs:job_reset_ticket',
    'kubejs:stat_reset_ticket',
    'kubejs:skill_reset_ticket',
    'kubejs:adv_change_ticket'
  ]

  var CORE = {
    DIM: DIM,
    VILLAGE_X: VILLAGE_X,
    VILLAGE_Z: VILLAGE_Z,
    FEET_Y: FEET_Y,
    BUILT_KEY: BUILT_KEY,
    ENTITY_ID: ENTITY_ID,
    NPC_TAG: NPC_TAG,
    ROLES: ROLES,
    WORKSTATIONS: WORKSTATIONS,
    RESET_TICKETS: RESET_TICKETS,
    INTERACT_RANGE: 9.0
  }

  function roleByKey(key) {
    var k = String(key || '')
    for (var i = 0; i < ROLES.length; i++) {
      if (ROLES[i].key === k) return ROLES[i]
    }
    return null
  }
  function worldX(role) { return VILLAGE_X + Number(role ? role.dx : 0) }
  function worldZ(role) { return VILLAGE_Z + Number(role ? role.dz : 0) }
  CORE.roleByKey = roleByKey
  CORE.worldX = worldX
  CORE.worldZ = worldZ

  global.TownNpcCore = CORE
})()
