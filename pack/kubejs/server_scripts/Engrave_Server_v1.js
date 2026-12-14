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
//  2) /각인 · /각인 관리(관리자 무료 각인창) 명령어 (OP 전용 — 일반 플레이어는 마법부여대 우클릭으로만 이용)
//     /각인 점검 (OP) — 각인만 따로 잠그는 점검 토글 (강화 점검과 독립).
//     점검 중 비OP는 각인 창 열기·각인 적용/해제가 차단되고 열려 있던 창은
//     강제 종료됩니다. OP는 점검 중에도 이용 가능. 상태는
//     server.persistentData 'engrave_maintenance' 에 저장돼 재시작 후에도 유지.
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
//   engrave:force_close 서버 → 클라  점검 시작 시 열려 있는 각인 창 강제 종료
//   engrave:refresh 클라 → 서버  새로고침 요청
//   engrave:seal    클라 → 서버  각인 적용 { key, seal, slot, item }
//   engrave:unseal  클라 → 서버  각인 해제 { key, slot, item }
//   engrave:close   클라 → 서버  창 닫힘 (관리자 무료 세션 해제)
//
// ── 비용 ─────────────────────────────────────────────────────────
//   각인마다 마력 결정(부족하면 자수정 조각 4개로 1개 대체) + 경험치 레벨.
//   무료는 /각인 관리로 연 관리자 각인창 세션에서만입니다. 일반 창(/각인·
//   마법부여대)은 OP여도 재료가 필요하고, 강화/각인 무료 세션은 다른 쪽
//   창을 열거나 해당 창을 닫으면 해제됩니다.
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
  var ENGRAVE_MAINTENANCE_KEY = 'engrave_maintenance' // /각인 점검 상태 (강화 점검과 별도 키)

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
  // freeAdmin 은 각인 관리자 세션(/각인 관리) 표시용 — 실제 무료 판정은 실행 시 서버가 다시 한다.
  function sendEngrave(player, msg) {
    var c = core()
    if (!c || !player) return
    // 점검 중 비OP에게는 어떤 경로로도 창을 열지 않는다 (마법부여대 포함하는 최종 가드)
    if (c.blockIfMaintenance(player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
    // 각인 창이 열리면 강화 관리자 무료 세션은 끝난다 (다른 창을 열면 해제)
    c.clearAdminSession(player)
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
      freeAdmin: c.engraveFreeOf(player) ? 1 : 0,
      outcome: '',
      from: -1,
      to: -1,
      msg: String(msg || '')
    }
    player.sendData('engrave:open', data)
  }

  // 일반 각인 창 열기 (/각인 · 마법부여대) — OP여도 재료 필요, 무료 세션 전부 해제
  function openEngrave(player) {
    var c = core()
    if (!c || !player) return
    c.clearAllAdminSessions(player)
    sendEngrave(player, '')
  }

  // 관리자 각인창 열기 — 각인 무료 세션을 시작하는 유일한 경로 (OP 전용 /각인 관리 에서만 호출)
  function openAdminEngrave(player) {
    var c = core()
    if (!c || !player) return
    c.clearAdminSession(player)
    c.setEngraveAdminSession(player)
    c.clearLastBlock(player)
    sendEngrave(player, '관리자 무료 각인 창입니다 — 이 창에서만 재료·경험치 없이 각인합니다. (강화 무료는 /강화 관리 창에서만)')
  }

  // ══════════════════════════════════════════════════════════════
  // 마력 각인 적용 / 해제 (비용은 Forge_Shared 표 그대로, 관리자 각인창 세션만 무료)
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
    // 무료는 /각인 관리로 연 관리자 각인창 세션에서만 (세션 + OP 권한을 서버가 다시 확인).
    // 일반 창(/각인·마법부여대)은 OP여도 재료·경험치가 필요합니다.
    var adminFree = c.engraveFreeOf(player)
    var crystalPlan = null
    if (!adminFree) {
      crystalPlan = c.planCrystals(player, seal.crystals)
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
    }
    c.syncInv(player)
    if (!c.commitState(player, key, stack, state.enh, state.lock, applied.slots)) {
      if (!adminFree) {
        c.refundCrystals(player, crystalPlan)
        try { player.giveExperienceLevels(seal.xp) } catch (e4) {}
      }
      sendEngrave(player, '각인을 저장하지 못했습니다.' + (adminFree ? '' : ' (재료는 돌려드렸습니다)'))
      return
    }
    c.refreshPlayer(player)
    sendEngrave(player, '◆ ' + seal.name + ' 각인 완료!' + (applied.replaced ? ' (기존 각인 교체)' : '') + (adminFree ? '  [관리자 무료]' : ''))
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
    c.safe('engrave_refresh', () => {
      if (c.blockIfMaintenance(event.player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
      sendEngrave(event.player, '')
    })
  })

  // 각인 창을 닫으면 관리자 무료 세션도 끝난다 (클라이언트가 닫힐 때 보냄)
  NetworkEvents.dataReceived('engrave:close', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_close', () => { c.clearEngraveAdminSession(event.player) })
  })

  NetworkEvents.dataReceived('engrave:seal', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_seal', () => {
      // 점검 중 비OP는 재료 차감 전에 차단
      if (c.blockIfMaintenance(event.player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
      runSeal(event.player, c.nbtStr(event.data, 'key'), c.nbtStr(event.data, 'seal'),
        c.nbtNum(event.data, 'slot', 0), c.nbtStr(event.data, 'item'))
    })
  })

  NetworkEvents.dataReceived('engrave:unseal', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_unseal', () => {
      if (c.blockIfMaintenance(event.player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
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
    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }
    // /각인 · /각인 관리 · /각인 점검 — 전부 OP 전용 (루트 requires 가 권한 2 강제)
    var root = C.literal('각인')
    root.requires(source => source.hasPermission(OP_LEVEL))
    // 일반 각인 창 (OP여도 재료 필요, 무료 세션 해제)
    root.executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      c.clearLastBlock(p)
      openEngrave(p)
      return 1
    })
    // 관리자 무료 각인창 (이 창 세션에서만 재료·경험치 없이 각인)
    root.then(C.literal('관리').executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      p.tell(Text.gold('[각인] 관리자 무료 각인 창 — 이 창에서만 재료·경험치 없이 각인합니다.'))
      p.tell(Text.gray('  /각인 · 마법부여대 우클릭으로 열면 일반 창(재료 필요) / 창을 닫으면 무료 종료'))
      openAdminEngrave(p)
      return 1
    }))
    // 점검 토글 (비OP 차단·창 강제 종료, OP는 이용 가능)
    root.then(C.literal('점검').executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      var server = null
      try { server = ctx.source.server } catch (eSrv) { server = null }
      if (!server) server = c.serverOf(p)
      var on = c.setMaintenance(server, ENGRAVE_MAINTENANCE_KEY, !c.maintenanceOn(server, ENGRAVE_MAINTENANCE_KEY))
      p.tell(Text.gold(on
        ? '[각인] 점검 모드를 켰습니다. 일반 유저는 각인 창을 열거나 각인할 수 없습니다. (OP는 이용 가능)'
        : '[각인] 점검 모드를 껐습니다. 각인을 다시 이용할 수 있습니다.'))
      try { console.info('[Engrave] 점검 모드 ' + (on ? 'ON' : 'OFF') + ' by ' + c.pkey(p)) } catch (eLog) {}
      c.announceMaintenance(server, p, '각인', on, 'engrave:force_close')
      return 1
    }))
    event.register(root)
  })

  console.info('[Engrave] 각인 서버 v1 준비 완료 — 각인 ' + S.SEALS.length + '종 (효과는 Forge_Server_v8, 헬퍼는 ForgeCore 조회)')
})()
