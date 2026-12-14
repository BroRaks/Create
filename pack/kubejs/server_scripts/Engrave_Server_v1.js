// kubejs/server_scripts/Engrave_Server_v1.js
// ◆ 마법부여대 마력 각인 — 서버 (각인 적용/해제만 담당)
//
// 필요 파일 세트 (v8 — 강화와 각인이 분리됐습니다)
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표·재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_v8.js     (강화 + 효과 + ForgeCore) ← 이 파일이 의존
//   kubejs/server_scripts/Engrave_Server_v1.js   (이 파일)
//   kubejs/client_scripts/Forge_Client_v14.js    (강화 화면)
//   kubejs/client_scripts/Engrave_Client_v1.js   (각인 화면)
//   kubejs/assets/kubejs/...                     (재료 아이템 텍스처·모델·한글 이름)
//   ⚠ 구버전은 지워 주세요: Forge_Server_v7.js · Forge_Client_v13.js
//     (v7이 같이 있으면 마법부여대 우클릭·/각인이 두 번 걸리고 영구 무료가 되살아납니다)
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 마법부여대 우클릭 → 마력 각인 UI (Shift+우클릭도 같은 창, 바닐라 인챈트 차단)
//  2) /각인 명령어 (OP 전용 — 일반 플레이어는 마법부여대 우클릭으로만 이용)
//  3) 각인 적용/해제 처리 — 모든 검증은 서버에서 다시 한다
//     (클라이언트가 보낸 슬롯 키·각인 id 를 그대로 믿지 않고 실제 아이템을 읽어 확인)
//  · 각인 효과(속성/전투/채굴 이벤트, refreshPlayer 합산)는 Forge_Server_v8.js 에 있습니다.
//  · 공통 헬퍼(stateOf/commitState/stackAt/itemMatches/listEquipment/크리스탈 지불/
//    refreshPlayer 등)는 복사하지 않고 Forge_Server 가 노출한 global.ForgeCore 를
//    호출 시점에 조회해 씁니다. 그래서 두 파일의 로드 순서는 상관없습니다.
//    ForgeCore 가 없으면(Forge_Server_v8.js 누락) 안내 로그를 남기고 각인을 열지 않습니다.
//
// ── 채널 ─────────────────────────────────────────────────────────
//   engrave:open    서버 → 클라  각인 창 열기/새로고침 (데이터는 기존 enchant 모드와 동일 필드)
//   engrave:refresh 클라 → 서버  새로고침 요청
//   engrave:seal    클라 → 서버  각인 적용 { key, seal, slot, item }
//   engrave:unseal  클라 → 서버  각인 해제 { key, slot, item }
//
// ── 비용 ─────────────────────────────────────────────────────────
//   각인마다 마력 결정(부족하면 자수정 조각 4개로 1개 대체) + 경험치 레벨.
//   OP여도, 관리자 무료 강화 세션 중이어도 각인은 재료가 필요합니다 (무료 없음).
//   각인 창을 열면 관리자 무료 강화 세션은 해제됩니다 (무료는 관리자 강화창에서만).
//
// ── 저장 위치 ────────────────────────────────────────────────────
//   아이템의 minecraft:custom_data 안 fsys_seal1 / fsys_seal2 (기존과 동일)
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Engrave] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F
  var OP_LEVEL = 2 // /각인 명령어는 OP(권한 2) 전용 — Forge_Server_v8.js 와 같은 값

  // ForgeCore 는 호출 시점에 조회한다 (로드 순서 무관). 없을 때만 안내 로그를 한 번 남긴다.
  var CORE_WARNED = false
  function core() {
    var c = global.ForgeCore
    if (!c) {
      if (!CORE_WARNED) {
        CORE_WARNED = true
        console.error('[Engrave] global.ForgeCore 가 없습니다 — kubejs/server_scripts/Forge_Server_v8.js 가 같이 있어야 각인이 동작합니다.')
      }
      return null
    }
    return c
  }

  // 각인 창 열기/새로고침. 데이터 필드는 기존 sendForge enchant 모드와 동일하게 보낸다.
  // freeAdmin 은 각인에 무료가 없으므로 항상 0 (클라이언트 표시용).
  function sendEngrave(player, msg) {
    var c = core()
    if (!c || !player) return
    var list = c.listEquipment(player)
    var xp = 0
    try { xp = Number(player.experienceLevel) } catch (e) {}
    var lb = c.lastBlockOf(player)
    var gi = c.goldInfo(player)
    var data = {
      mode: 'enchant',
      itemsText: S.encodeItems(list),
      stones: c.countId(player, F.ITEM_STONE),
      stoneSub: c.countId(player, F.SUB_STONE_ID),
      crystals: c.countId(player, F.ITEM_CRYSTAL),
      crystalSub: c.countId(player, F.SUB_CRYSTAL_ID),
      protect: c.countId(player, F.ITEM_PROTECT),
      downProtect: c.countId(player, F.ITEM_DOWN),
      luck: c.countId(player, F.ITEM_LUCK),
      gold: gi.bank,
      goldIngots: gi.ingots,
      goldTotal: gi.total,
      xp: xp,
      hasBlock: lb && lb.mode === 'enchant' ? 1 : 0,
      blockX: lb ? lb.x : 0,
      blockY: lb ? lb.y : 0,
      blockZ: lb ? lb.z : 0,
      freeAdmin: 0,
      outcome: '',
      from: -1,
      to: -1,
      msg: String(msg || '')
    }
    player.sendData('engrave:open', data)
  }

  // 각인 창을 여는 공통 경로 — 관리자 무료 강화 세션은 여기서 끝난다
  function openEngrave(player) {
    var c = core()
    if (!c || !player) return
    c.clearAdminSession(player)
    sendEngrave(player, '')
  }

  // ══════════════════════════════════════════════════════════════
  // 마력 각인 적용 / 해제 (비용·확률은 Forge_Shared 표 그대로, 무료 없음)
  // ══════════════════════════════════════════════════════════════
  function runSeal(player, key, sealId, slot, expectId) {
    var c = core()
    if (!c) return
    var stack = c.stackAt(player, key)
    if (!stack) { sendEngrave(player, '장비를 찾지 못했습니다.'); return }
    if (!c.itemMatches(player, key, expectId)) { sendEngrave(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = c.stateOf(stack)
    if (state.lock) { sendEngrave(player, '잠긴 장비입니다.'); return }
    var cat = S.categoryOf(state.itemId)
    var seal = S.sealById(sealId)
    if (!seal) { sendEngrave(player, '알 수 없는 각인입니다.'); return }
    if (seal.cat !== cat) { sendEngrave(player, '이 장비에는 붙일 수 없는 각인입니다.'); return }

    var applied = S.applySeal(state.seals, seal, slot)
    if (!applied.ok) {
      var why = applied.code === 'dup' ? '이미 같은 각인이 붙어 있습니다.' : '각인할 수 없습니다.'
      sendEngrave(player, why)
      return
    }
    // OP여도 재료 필요 — 관리자 무료 세션은 각인에 적용되지 않는다
    var crystalPlan = c.planCrystals(player, seal.crystals)
    var xpNow = 0
    try { xpNow = Number(player.experienceLevel) } catch (e) {}
    if (!crystalPlan.ok || xpNow < seal.xp) {
      var lack = []
      var cs = c.crystalShortText(crystalPlan)
      if (cs) lack.push(cs)
      if (xpNow < seal.xp) lack.push('경험치 ' + (seal.xp - xpNow) + '레벨')
      sendEngrave(player, '재료가 부족합니다: ' + lack.join(', '))
      return
    }
    if (!c.payCrystals(player, crystalPlan)) {
      c.refundCrystals(player, crystalPlan)
      sendEngrave(player, '재료를 꺼내지 못했습니다.')
      return
    }
    try { player.giveExperienceLevels(-seal.xp) } catch (e2) {
      try { player.addExperienceLevels(-seal.xp) } catch (e3) {}
    }
    c.syncInv(player)
    if (!c.commitState(player, key, stack, state.enh, state.lock, applied.slots)) {
      c.refundCrystals(player, crystalPlan)
      try { player.giveExperienceLevels(seal.xp) } catch (e4) {}
      sendEngrave(player, '각인을 저장하지 못했습니다. (재료는 돌려드렸습니다)')
      return
    }
    c.refreshPlayer(player)
    sendEngrave(player, '◆ ' + seal.name + ' 각인 완료!' + (applied.replaced ? ' (기존 각인 교체)' : ''))
  }

  function runUnseal(player, key, slot, expectId) {
    var c = core()
    if (!c) return
    var stack = c.stackAt(player, key)
    if (!stack) { sendEngrave(player, '장비를 찾지 못했습니다.'); return }
    if (!c.itemMatches(player, key, expectId)) { sendEngrave(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = c.stateOf(stack)
    if (state.lock) { sendEngrave(player, '잠긴 장비입니다.'); return }
    var removed = S.removeSeal(state.seals, slot)
    if (!removed.ok) { sendEngrave(player, '비어 있는 슬롯입니다.'); return }
    if (!c.commitState(player, key, stack, state.enh, state.lock, removed.slots)) {
      sendEngrave(player, '각인 해제를 저장하지 못했습니다.')
      return
    }
    var seal = S.sealById(removed.removed)
    c.refreshPlayer(player)
    sendEngrave(player, '각인 해제: ' + (seal ? seal.name : removed.removed))
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('engrave:refresh', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_refresh', () => { sendEngrave(event.player, '') })
  })

  NetworkEvents.dataReceived('engrave:seal', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_seal', () => {
      runSeal(event.player, c.nbtStr(event.data, 'key'), c.nbtStr(event.data, 'seal'),
        c.nbtNum(event.data, 'slot', 0), c.nbtStr(event.data, 'item'))
    })
  })

  NetworkEvents.dataReceived('engrave:unseal', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_unseal', () => {
      runUnseal(event.player, c.nbtStr(event.data, 'key'), c.nbtNum(event.data, 'slot', 0),
        c.nbtStr(event.data, 'item'))
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 마법부여대 우클릭 · /각인 명령어
  // ══════════════════════════════════════════════════════════════
  BlockEvents.rightClicked('minecraft:enchanting_table', event => {
    var c = core()
    if (!c) return // ForgeCore 가 없으면 바닐라로 둔다 (안내 로그는 core() 가 남김)
    c.safe('engrave_click', () => {
      var player = event.player
      if (!player) return
      // Shift 를 눌러도 바닐라 인챈트로 빠지지 않고 같은 각인 창을 연다
      c.rememberBlock(player, event.block, 'enchant')
      c.cancelEvent(event)
      openEngrave(player)
    })
  })

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    event.register(
      C.literal('각인')
        .requires(source => source.hasPermission(OP_LEVEL))
        .executes(ctx => {
          var c = core()
          if (!c) return 0
          var p = null
          try { p = ctx.source.player } catch (e) { p = null }
          if (!p) return 0
          c.clearLastBlock(p)
          openEngrave(p)
          return 1
        })
    )
  })

  console.info('[Engrave] 각인 서버 v1 준비 완료 — 각인 ' + S.SEALS.length + '종 (효과는 Forge_Server_v8, 헬퍼는 ForgeCore 조회)')
})()
