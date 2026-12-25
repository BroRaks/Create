// kubejs/startup_scripts/TownNpc_Shared_v1.js
// 🧙 모험가 마을 자체 NPC 3인방 — 공용 정의 (v1 · 2026-12-24)
//   필요: server_scripts/TownNpc_Server_v1.js
//         mods-src/raks_mobs (raks_mobs:town_npc · TownNpc.java · TownNpcModel.java)
//
//   · 모험가 마을(외해 안전구역 섬 · kubejs:rrpg · 중심 -1000, 540 · 표면 y=64) 광장·건물 앞에
//     상인 3명이 자동으로 서 있다. 하나의 엔티티(raks_mobs:town_npc)에 Role 데이터를 실어 구분한다.
//        weapon   무기상인  → 무기 상점 (Shop_Client · 무기 탭)
//        armor    갑옷상인  → 갑옷 상점 (Shop_Client · 갑옷 탭)
//        general  잡화상인  → 잡화 상점 (포션 + 초기화권 4종 · Shop_Client npcShop='general')
//     대장장이·감정사·전직관 NPC는 엔티티를 줄이기 위해 제거했다.
//        강화·각인·감정은 허수아비 동쪽 작업대 3개, 직업 선택은 능력치 탭(Lv.5),
//        전직 8종은 능력치 탭 아래 전직 창(Lv.20 + 1번째 보스 처치)에서 한다.
//
//   · 좌표(dx, dz)는 마을 중심(-1000, 540) 기준 상대값. yaw 는 광장 중심을 바라보는 각도(도).
//     (MC yaw: 0=남쪽 +z · 90=서쪽 -x · -90=동쪽 +x)
//   · startup 스크립트라 이 파일을 바꾸면 게임을 "재시작"해야 적용된다.
(() => {
  var DIM = 'kubejs:rrpg'
  var VILLAGE_X = -1000
  var VILLAGE_Z = 540
  var FEET_Y = 65                 // 표면 y=64 위 (발 y=65)
  var BUILT_KEY = 'rrpg_built_v10' // RRPG_World_Shared STARTER_BUILT_KEY 와 같은 값
  var ENTITY_ID = 'raks_mobs:town_npc'
  var NPC_TAG = 'town_npc'

  // 상인 3인방 — 순서는 미리보기·문서와 같다.
  var ROLES = [
    { key: 'weapon',   name: '무기상인', dx:  10.5, dz: -15.5, yaw:   34.1, ui: 'shop', shop: 'weapon',  desc: '무기 상점' },
    { key: 'armor',    name: '갑옷상인', dx:  10.5, dz:  16.5, yaw:  147.5, ui: 'shop', shop: 'armor',   desc: '갑옷 상점' },
    { key: 'general',  name: '잡화상인', dx: -10.5, dz:  16.5, yaw: -147.5, ui: 'shop', shop: 'general', desc: '포션 + 초기화권 4종' }
  ]

  // 허수아비(-999.5, 65, 518.5) 동쪽 작업대 — 이 정확한 3개만 커스텀 창을 연다.
  // 다른 모루·마법부여대·숫돌은 바닐라 화면을 유지한다.
  var WORKSTATIONS = [
    { key: 'forge',    name: '강화 모루',     block: 'minecraft:anvil',            x: -996, y: 65, z: 516 },
    { key: 'engrave',  name: '각인 마법부여대', block: 'minecraft:enchanting_table', x: -996, y: 65, z: 518 },
    { key: 'appraise', name: '감정 숫돌',     block: 'minecraft:grindstone',       x: -996, y: 65, z: 520 }
  ]

  // 잡화상인(포션 + 초기화권 4종) 필터에 쓰는 초기화권 id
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
  function worldX(role) { return VILLAGE_X + Number(role.dx) }
  function worldZ(role) { return VILLAGE_Z + Number(role.dz) }
  CORE.roleByKey = roleByKey
  CORE.worldX = worldX
  CORE.worldZ = worldZ

  global.TownNpcCore = CORE
})()
