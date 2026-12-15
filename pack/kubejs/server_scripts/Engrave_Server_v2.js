// kubejs/server_scripts/Engrave_Server_v2.js
// ◆ 마법부여대 마력 각인 — 서버 (랜덤 진짜 마법부여)
//
// 필요 파일 세트 (v9 — 감정/각인/강화 분리)
//   kubejs/startup_scripts/Forge_Shared_v5.js    (등급·인첸트 후보 표)
//   kubejs/server_scripts/Forge_Server_v9.js     (인첸트 컴포넌트 · ForgeCore) ← 이 파일이 의존
//   kubejs/server_scripts/Appraise_Server_v2.js  (숫돌 감정)
//   kubejs/server_scripts/Engrave_Server_v2.js   (이 파일)
//   kubejs/client_scripts/Engrave_Client_v1.js   (각인 화면)
//   kubejs/assets/kubejs/textures/gui/engrave_v1/ (각인 화면 텍스처)
//
// ── v2 (2026-12-15) — 바닐라 마법부여대 창 차단 '근본 수정' ───────────────
//  예전에는 `try { event.cancel() } catch (e) { … }` 였는데, KubeJS 의 cancel() 은
//  EventExit **예외**를 던져 취소를 알리고, 그 예외가 스크립트 catch 에 먹히면
//  취소가 통째로 사라집니다(그래서 바닐라 EnchantmentMenu 가 열렸습니다).
//  → cancel 은 try/catch 없이, 각인 창 열기 뒤 **마지막** 문장으로 바꿨습니다.
//  → 두 번째 방어는 Forge_Server_v9.js 의 installClickGuard(NeoForge 원본 이벤트에
//    setUseBlock/setUseItem=FALSE + setCanceled(true)), 세 번째는 클라의
//    ScreenEvent$Opening 가드(Forge_Client_v15.js)입니다.
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 마법부여대 우클릭(Shift 포함) → 마력 각인 UI (바닐라 인챈트 화면 차단)
//  2) /각인 · /각인 관리(OP, 관리자 무료 세션) · /각인 점검(OP)
//  3) 랜덤 각인 — 등급이 정한 **빈 칸**(0~6)에, 그 장비 종류에 붙는 진짜 마법부여를
//     1 ~ min(등급 최대 Lv, 그 인첸트 최대 Lv) 레벨로 하나 붙입니다.
//     다른 칸과 같은 인첸트는 나오지 않습니다.
//     · 비용: 마력 결정 1개(모자라면 자수정 조각 4개) + 경험치 3레벨
//     · 무료는 /각인 관리로 연 관리자 각인창 세션에서만 (세션 + 권한 2를 서버가 다시 확인)
//  4) 칸 비우기 — 붙은 각인을 지웁니다. **10,000원** (F.ENGRAVE_CLEAR_GOLD)
//     · 무료는 /각인 관리 세션에서만. 일반 /각인 · 마법부여대는 OP여도 10,000원을 냅니다.
//     · 이미 찬 칸은 덮어쓰지 않습니다(교체 각인 없음) — 비우고(10,000원) 다시 각인합니다.
//       클라 확인 팝업이 먼저 물어보고, 서버도 찬 칸 roll 을 거절합니다.
//     실제 효과는 바닐라 minecraft:enchantments 컴포넌트가 담당합니다.
//
// ── 채널 ─────────────────────────────────────────────────────────
//   engrave:open         서버 → 클라  각인 창 열기/새로고침
//   engrave:force_close  서버 → 클라  점검 시작 시 창 강제 종료
//   engrave:refresh      클라 → 서버  새로고침
//   engrave:roll         클라 → 서버  랜덤 각인 { key, slot, item }
//   engrave:clear        클라 → 서버  칸 비우기 { key, slot, item }
//   engrave:close        클라 → 서버  창 닫힘 (관리자 무료 세션 해제)
//
// ── 저장 위치 ────────────────────────────────────────────────────
//   아이템 custom_data 의 fsys_seal1~6 ("인첸트id@레벨") + minecraft:enchantments
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Engrave] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F
  var OP_LEVEL = 2
  var ENGRAVE_MAINTENANCE_KEY = 'engrave_maintenance'
  // 칸 비우기 비용 — 공유 상수(F.ENGRAVE_CLEAR_GOLD)를 쓰고, startup 이 옛 파일이면 10,000 으로
  var CLEAR_GOLD = Number(F.ENGRAVE_CLEAR_GOLD) > 0 ? Math.floor(Number(F.ENGRAVE_CLEAR_GOLD)) : 10000

  var CORE_WARNED = false
  function core() {
    var c = global.ForgeCore
    // startup 의 Forge_Shared 가 global.ForgeCore = {} 만 만들어 두고 Forge_Server 가
    //   로드되지 못하면 '빈 상자'가 남는다 — 그건 없는 것으로 본다
    //   (2026-12-15: 빈 상자를 믿고 c.safe() 를 부르다 던져서 바닐라 화면이 열렸다).
    if (!c || typeof c.safe !== 'function') {
      if (!CORE_WARNED) {
        CORE_WARNED = true
        console.error('[Engrave] global.ForgeCore 가 없습니다 — kubejs/server_scripts/Forge_Server_v9.js 가 같이 있어야 각인이 동작합니다.')
      }
      return null
    }
    return c
  }

  function crystalCostText(plan) {
    if (!plan) return ''
    var parts = []
    if (plan.crystal > 0) parts.push('마력 결정 ' + plan.crystal)
    if (plan.crystalSub > 0) parts.push('자수정 조각 ' + plan.crystalSub)
    return parts.join(' + ')
  }

  // 각인 창 열기/새로고침
  function sendEngrave(player, msg, res) {
    var c = core()
    if (!c || !player) return
    if (c.blockIfMaintenance(player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
    // 창을 열 때 각인 칸(fsys_seal) ↔ 실제 minecraft:enchantments 를 먼저 맞춘다
    //   (2026-12-15 이전에 각인한 장비는 컴포넌트가 비어 있어 효과가 없었다)
    try { if (typeof c.syncEnchants === 'function') c.syncEnchants(player) } catch (eSy) {}
    var list = c.listEquipment(player)
    var xp = 0
    try { xp = Number(player.experienceLevel) } catch (e) {}
    var gi = null
    try { gi = c.goldInfo(player) } catch (eGold) { gi = null }
    var lb = c.lastBlockOf(player)
    var data = {
      itemsText: S.encodeItems(list),
      crystals: c.countId(player, F.ITEM_CRYSTAL),
      crystalSub: c.countId(player, F.SUB_CRYSTAL_ID),
      crystalNeed: F.ENGRAVE_CRYSTAL,
      xp: xp,
      xpNeed: F.ENGRAVE_XP,
      gold: gi ? gi.bank : -1,
      goldIngots: gi ? gi.ingots : 0,
      goldTotal: gi ? gi.total : 0,
      clearNeed: CLEAR_GOLD,
      hasBlock: lb && lb.mode === 'enchant' ? 1 : 0,
      blockX: lb ? lb.x : 0,
      blockY: lb ? lb.y : 0,
      blockZ: lb ? lb.z : 0,
      freeAdmin: c.engraveFreeOf(player) ? 1 : 0,
      outcome: res ? String(res.outcome || '') : '',
      grade: res ? String(res.grade || '') : '',
      slot: res ? Number(res.slot || 0) : 0,
      enchId: res ? String(res.enchId || '') : '',
      enchName: res ? String(res.enchName || '') : '',
      enchLv: res ? Number(res.enchLv || 0) : 0,
      msg: String(msg || '')
    }
    player.sendData('engrave:open', data)
  }

  // 일반 각인 창 (/각인 · 마법부여대) — OP여도 재료 필요, 무료 세션 전부 해제
  //   무료는 /각인 관리(OP)로 연 세션에서만 (engraveFreeOf = 각인 세션 + 권한 2)
  function openEngrave(player) {
    var c = core()
    if (!c || !player) return
    c.clearAllAdminSessions(player)
    sendEngrave(player, '')
  }

  // 관리자 무료 각인창 — 각인 무료 세션을 시작하는 유일한 경로 (/각인 관리, OP 전용)
  function openAdminEngrave(player) {
    var c = core()
    if (!c) return
    c.clearAllAdminSessions(player)
    c.setEngraveAdminSession(player)
    c.clearLastBlock(player)
    sendEngrave(player, '관리자 무료 각인 창입니다 — 이 창에서만 재료·경험치 없이 각인합니다.')
  }

  function rndBig() {
    var out = 0
    try { out = Math.floor(Math.random() * 1000000) } catch (e) { out = 0 }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 랜덤 각인 — 등급 칸에 진짜 마법부여 하나
  // ══════════════════════════════════════════════════════════════
  function runRoll(player, key, slot, expectId) {
    var c = core()
    if (!c) return
    var stack = c.stackAt(player, key)
    if (!stack) { sendEngrave(player, '장비를 찾지 못했습니다.'); return }
    if (!c.itemMatches(player, key, expectId)) { sendEngrave(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = c.stateOf(stack)
    if (state.lock) { sendEngrave(player, '잠긴 장비입니다.'); return }

    var grade = state.grade
    var allowed = S.gradeSlots(grade)
    if (grade === S.GRADE_UNID) { sendEngrave(player, '감정하지 않은 장비입니다. 숫돌에서 먼저 감정해 주세요.'); return }
    if (allowed <= 0) { sendEngrave(player, S.gradeTag(grade) + ' 등급은 각인 칸이 없습니다. 다시 감정해 등급을 올려 주세요.'); return }

    var idx = S.clampInt(slot, 0, F.MAX_SLOTS - 1)
    if (idx >= allowed) { sendEngrave(player, '이 등급에서 쓸 수 있는 칸은 ' + allowed + '칸입니다.'); return }
    var kind = S.itemKindOf(state.itemId)
    if (!kind) { sendEngrave(player, '각인할 수 없는 아이템입니다.'); return }
    // 교체 각인 없음 — 찬 칸은 덮어쓰지 않는다. 비우고(10,000원) 다시 각인한다.
    if (state.slots[idx]) {
      sendEngrave(player, '이미 각인이 있는 칸입니다 — 바꾸려면 먼저 [칸 비우기](' +
        S.goldText(CLEAR_GOLD) + '원)로 비워 주세요.')
      return
    }

    var used = S.usedEnchIds(state.slots, idx)
    var maxLevelFn = function (id) { return c.enchantMaxLevelOf(player, id) }
    var pick = S.rollEnchant(kind, grade, used, rndBig(), rndBig(), maxLevelFn)
    if (!pick) { sendEngrave(player, '붙일 수 있는 마법부여를 찾지 못했습니다. (칸을 비우고 다시 시도해 주세요)'); return }

    // ── 비용 (관리자 각인창 세션만 무료) ──
    var adminFree = c.engraveFreeOf(player)
    var crystalPlan = null
    var xpNow = 0
    try { xpNow = Number(player.experienceLevel) } catch (eXp) { xpNow = 0 }
    if (!adminFree) {
      crystalPlan = c.planCrystals(player, F.ENGRAVE_CRYSTAL)
      if (!crystalPlan.ok || xpNow < F.ENGRAVE_XP) {
        var lack = []
        var cs = c.crystalShortText(crystalPlan)
        if (cs) lack.push(cs)
        if (xpNow < F.ENGRAVE_XP) lack.push('경험치 ' + (F.ENGRAVE_XP - xpNow) + '레벨')
        sendEngrave(player, '재료가 부족합니다: ' + lack.join(', '))
        return
      }
      if (!c.payCrystals(player, crystalPlan)) {
        c.refundCrystals(player, crystalPlan)
        sendEngrave(player, '재료를 꺼내지 못했습니다.')
        return
      }
      try { player.giveExperienceLevels(-F.ENGRAVE_XP) } catch (e2) {
        try { player.addExperienceLevels(-F.ENGRAVE_XP) } catch (e3) {}
      }
    }
    c.syncInv(player)

    var slots = S.emptySlots()
    for (var s = 0; s < F.MAX_SLOTS; s++) slots[s] = state.slots[s] || null
    slots[idx] = { id: pick.id, lv: pick.lv }

    if (!c.commitState(player, key, stack, state.enh, state.lock, grade, slots)) {
      if (!adminFree) {
        c.refundCrystals(player, crystalPlan)
        try { player.giveExperienceLevels(F.ENGRAVE_XP) } catch (e4) {}
      }
      sendEngrave(player, '각인을 저장하지 못했습니다.' + (adminFree ? '' : ' (재료는 돌려드렸습니다)'))
      return
    }
    c.refreshPlayer(player)
    var msg = '◆ 각인 완료 — ' + pick.name + ' ' + S.roman(pick.lv) + ' (Lv.' + pick.lv + ')' +
      (adminFree ? '  [관리자 무료]' : '')
    sendEngrave(player, msg, {
      outcome: 'rolled',
      grade: grade,
      slot: idx,
      enchId: pick.id,
      enchName: pick.name,
      enchLv: pick.lv
    })
  }

  // 칸 비우기 — 10,000원 (관리자 무료 세션만 무료)
  function runClear(player, key, slot, expectId) {
    var c = core()
    if (!c) return
    var stack = c.stackAt(player, key)
    if (!stack) { sendEngrave(player, '장비를 찾지 못했습니다.'); return }
    if (!c.itemMatches(player, key, expectId)) { sendEngrave(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = c.stateOf(stack)
    if (state.lock) { sendEngrave(player, '잠긴 장비입니다.'); return }
    var idx = S.clampInt(slot, 0, F.MAX_SLOTS - 1)
    if (!state.slots[idx]) { sendEngrave(player, '비어 있는 칸입니다.'); return }
    var had = state.slots[idx]

    // ── 비용 (관리자 각인창 세션만 무료 · OP여도 일반 창은 10,000원) ──
    var adminFree = c.engraveFreeOf(player)
    var goldPlan = null
    if (!adminFree) {
      goldPlan = c.planGold(player, CLEAR_GOLD)
      if (!goldPlan.ok) {
        sendEngrave(player, '칸 비우기 비용이 부족합니다: ' + S.goldText(CLEAR_GOLD) + '원 필요 (보유 ' +
          S.goldText(goldPlan.balance) + '원 + 금 주괴 ' + goldPlan.haveIngots + '개)')
        return
      }
      if (!c.payGold(player, goldPlan)) {
        c.refundGold(player, goldPlan)
        sendEngrave(player, '칸 비우기 비용을 내지 못했습니다.')
        return
      }
      c.syncInv(player)
    }

    var slots = S.emptySlots()
    for (var s = 0; s < F.MAX_SLOTS; s++) slots[s] = state.slots[s] || null
    slots[idx] = null
    if (!c.commitState(player, key, stack, state.enh, state.lock, state.grade, slots)) {
      if (!adminFree) c.refundGold(player, goldPlan)
      sendEngrave(player, '각인을 지우지 못했습니다.' + (adminFree ? '' : ' (비용은 돌려드렸습니다)'))
      return
    }
    c.refreshPlayer(player)
    sendEngrave(player, '칸을 비웠습니다 — ' + S.enchName(had.id) + ' ' + S.roman(had.lv) +
      (adminFree ? '  [관리자 무료]' : ('  [-' + S.goldText(CLEAR_GOLD) + '원]')), {
      outcome: 'cleared', grade: state.grade, slot: idx, enchId: had.id, enchName: S.enchName(had.id), enchLv: had.lv
    })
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

  NetworkEvents.dataReceived('engrave:close', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_close', () => { c.clearEngraveAdminSession(event.player) })
  })

  NetworkEvents.dataReceived('engrave:roll', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_roll', () => {
      if (c.blockIfMaintenance(event.player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
      runRoll(event.player, c.nbtStr(event.data, 'key'), c.nbtNum(event.data, 'slot', 0), c.nbtStr(event.data, 'item'))
    })
  })

  NetworkEvents.dataReceived('engrave:clear', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_clear', () => {
      if (c.blockIfMaintenance(event.player, ENGRAVE_MAINTENANCE_KEY, '각인')) return
      runClear(event.player, c.nbtStr(event.data, 'key'), c.nbtNum(event.data, 'slot', 0), c.nbtStr(event.data, 'item'))
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 마법부여대 우클릭 · /각인 명령어
  // ══════════════════════════════════════════════════════════════
  // 바닐라 창 차단은 ForgeCore 가 없어도 반드시 동작해야 한다 (자체 헬퍼).
  //  ⚠ cancel() 은 EventExit 예외로 핸들러를 끝내므로 try/catch 로 감싸지 말고
  //    핸들러의 **마지막** 문장으로 부른다. (감싸면 취소가 먹혀 바닐라 창이 열린다 — 2026-12-15)
  function cancelVanilla(event) {
    event.cancel()
  }

  // 양손에 대해 rightClicked 가 따로 오므로, 창은 주손(MAIN_HAND)에서만 연다.
  function isMainHand(event) {
    try {
      var h = String(event.hand)
      if (h.indexOf('OFF') >= 0) return false
      return true
    } catch (e) { return true }
  }

  BlockEvents.rightClicked('minecraft:enchanting_table', event => {
    // 각인 창 열기 → 그 다음 취소. 취소는 예외로 핸들러를 끝내므로 반드시 마지막.
    if (isMainHand(event)) {
      var c = core()
      if (c) {
        c.safe('engrave_click', () => {
          var player = event.player
          if (!player) return
          c.rememberBlock(player, event.block, 'enchant')
          openEngrave(player)
        })
      }
    }
    cancelVanilla(event)   // ← 바닐라 마법부여대창(EnchantmentMenu) 차단 — 여기서 핸들러가 끝난다
  })

  // 안전망 — Forge_Server_v9.js 가 로드되지 않아 강화 핸들러가 없을 때,
  //   바닐라 모루 창만이라도 열리지 않게 막고 원인을 알려 준다.
  //   (ForgeCore 가 살아 있으면 Forge_Server 의 핸들러가 처리하므로 아무것도 하지 않는다)
  var GUARD_ANVILS = ['minecraft:anvil', 'minecraft:chipped_anvil', 'minecraft:damaged_anvil']
  GUARD_ANVILS.forEach(function (blockId) {
    BlockEvents.rightClicked(blockId, event => {
      if (global.ForgeCore && typeof global.ForgeCore.cancelEvent === 'function') return   // 살아 있으면 Forge_Server 의 핵심 핸들러가 처리한다
      try {
        var player = event.player
        if (player) player.tell(Text.gold('[Forge] 강화 스크립트가 로드되지 않았습니다. 모루 대신 /각인 을 쓰거나, 게임을 껐다 켜 주세요.'))
      } catch (e) {}
      cancelVanilla(event)   // 마지막 — 바닐라 모루창 차단
    })
  })

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }
    var root = C.literal('각인')
    root.requires(source => source.hasPermission(OP_LEVEL))
    root.executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      c.clearLastBlock(p)
      openEngrave(p)
      return 1
    })
    // 관리 진입 = 무료 (OP 전용). 일반 진입(/각인 · 마법부여대)은 openEngrave 가 무료 세션을 지운다.
    root.then(C.literal('관리').requires(source => source.hasPermission(OP_LEVEL)).executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      p.tell(Text.gold('[각인] 관리자 무료 각인 창 — 이 창에서만 재료·경험치 없이 각인합니다.'))
      p.tell(Text.gray('  /각인 · 마법부여대 우클릭으로 열면 일반 창(마력 결정 1 + 경험치 3Lv) / 창을 닫으면 무료 종료'))
      openAdminEngrave(p)
      return 1
    }))
    // /각인 동기화 — 각인 칸(fsys_seal1~6)과 실제 minecraft:enchantments 를 지금 맞춘다 (OP)
    //   예전 버전에서 각인한 장비(툴팁엔 보이는데 효과가 없던 장비)를 바로 되살린다.
    root.then(C.literal('동기화').requires(source => source.hasPermission(OP_LEVEL)).executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      if (typeof c.syncEnchants !== 'function') {
        p.tell(Text.red('[각인] 동기화 도우미를 찾지 못했습니다 — Forge_Server_v9.js 가 같이 있어야 합니다.'))
        return 0
      }
      var r = c.syncEnchants(p)
      p.tell(Text.gold('[각인] 컴포넌트 동기화 — 각인된 장비 ' + r.seen + '개 확인 · 복구 ' + r.fixed + '개' +
        (r.failed > 0 ? (' · 실패 ' + r.failed + '개 (로그 확인)') : '')))
      if (r.fixed > 0) p.tell(Text.gray('  복구된 장비는 지금부터 섬세한 손길·효율 같은 효과가 정상 동작합니다.'))
      if (r.seen === 0) p.tell(Text.gray('  인벤토리에 각인된 장비(fsys_seal)가 없습니다.'))
      c.refreshPlayer(p)
      c.syncInv(p)
      return 1
    }))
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

  console.info('[Engrave] 각인 서버 v2 준비 완료 — 진짜 마법부여 랜덤 각인 (등급 칸 0~' + F.MAX_SLOTS + ')')
})()
