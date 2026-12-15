// kubejs/server_scripts/Appraise_Server_v2.js
// 🔮 숫돌 감정(Appraise) — 서버
//
// 필요 파일 세트 (v9 — 감정/각인/강화 분리)
//   kubejs/startup_scripts/Forge_Shared_v5.js     (등급 표 · 확률 · 인첸트 표)
//   kubejs/server_scripts/Forge_Server_v9.js      (강화 + 인첸트 컴포넌트 + ForgeCore) ← 이 파일이 의존
//   kubejs/server_scripts/Appraise_Server_v2.js   (이 파일)
//   kubejs/server_scripts/Engrave_Server_v2.js    (마법부여대 랜덤 각인)
//   kubejs/client_scripts/Appraise_Client_v1.js   (감정 화면)
//   kubejs/assets/kubejs/textures/gui/appraise_v1/ (감정 화면 텍스처)
//
// ── v2 (2026-12-15) — 바닐라 숫돌 창 차단 '근본 수정' ─────────────────────
//  `try { event.cancel() } catch (…)` 는 KubeJS 의 EventExit 예외를 먹어 취소가
//  사라집니다(그래서 바닐라 GrindstoneMenu 가 열렸습니다).
//  → cancel 은 try/catch 없이, 감정 창 열기 뒤 **마지막** 문장으로.
//  → 두 번째 방어는 Forge_Server_v9.js 의 installClickGuard(NeoForge 원본 이벤트),
//    세 번째는 클라 ScreenEvent$Opening 가드(Forge_Client_v15.js).
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 숫돌(minecraft:grindstone) 우클릭(Shift 포함) → 장비 감정 UI
//     바닐라 숫돌 화면은 열리지 않습니다.
//  2) /감정 · /감정 관리(OP, 관리자 무료 세션) · /감정 점검(OP) 명령어
//  3) 감정 1회(재감정 포함)마다 10,000원을 서버에서 차감합니다
//     (Numismatics 은행 우선, 모자라면 금 주괴 1개 = 100원).
//     무료는 /감정 관리로 연 관리자 감정창 세션에서만입니다 (세션 + 권한 2를 서버가 다시 확인).
//  4) 감정 결과로 등급(fsys_grade)을 정하고, 칸 수가 줄면 넘치는 칸의
//     인첸트를 실제 마법부여 컴포넌트에서도 함께 지웁니다 (ForgeCore.applyEnchantComponent).
//
// ── 채널 ─────────────────────────────────────────────────────────
//   appraise:open        서버 → 클라  창 열기/새로고침
//   appraise:force_close 서버 → 클라  점검 시작 시 창 강제 종료
//   appraise:refresh     클라 → 서버  새로고침
//   appraise:do          클라 → 서버  감정 실행 { key, item }
//   appraise:close       클라 → 서버  창 닫힘 (관리자 무료 세션 해제)
//
// ── 저장 위치 ────────────────────────────────────────────────────
//   아이템 custom_data 의 fsys_grade (unidentified / normal / … / mythic)
//   각인 칸은 fsys_seal1~6, 실제 효과는 minecraft:enchantments 컴포넌트.
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Appraise] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F
  var OP_LEVEL = 2
  var APPRAISE_MAINTENANCE_KEY = 'appraise_maintenance' // /감정 점검 상태 (강화·각인 점검과 별도)
  var APPRAISE_COST = F.APPRAISE_GOLD || 10000

  var CORE_WARNED = false
  function core() {
    var c = global.ForgeCore
    // startup 의 Forge_Shared 가 global.ForgeCore = {} 만 만들어 두고 Forge_Server 가
    //   로드되지 못하면 '빈 상자'가 남는다 — 그건 없는 것으로 본다
    //   (2026-12-15: 빈 상자를 믿고 c.safe() 를 부르다 던져서 바닐라 화면이 열렸다).
    if (!c || typeof c.safe !== 'function') {
      if (!CORE_WARNED) {
        CORE_WARNED = true
        console.error('[Appraise] global.ForgeCore 가 없습니다 — kubejs/server_scripts/Forge_Server_v9.js 가 같이 있어야 감정이 동작합니다.')
      }
      return null
    }
    return c
  }

  // 감정 창 열기/새로고침
  function sendAppraise(player, msg, res) {
    var c = core()
    if (!c || !player) return
    if (c.blockIfMaintenance(player, APPRAISE_MAINTENANCE_KEY, '감정')) return
    // 창을 열 때 각인 칸(fsys_seal) ↔ 실제 인첸트 컴포넌트를 먼저 맞춰 둔다
    //   (예전 버전에서 각인한 장비는 컴포넌트가 비어 있어 효과가 없었다 — 2026-12-15)
    try { if (typeof c.syncEnchants === 'function') c.syncEnchants(player) } catch (eSy) {}
    var list = c.listEquipment(player)
    var gi = c.goldInfo(player)
    var lb = c.lastBlockOf(player)
    var data = {
      itemsText: S.encodeItems(list),
      gold: gi.bank,
      goldIngots: gi.ingots,
      goldTotal: gi.total,
      cost: APPRAISE_COST,
      hasBlock: lb && lb.mode === 'appraise' ? 1 : 0,
      blockX: lb ? lb.x : 0,
      blockY: lb ? lb.y : 0,
      blockZ: lb ? lb.z : 0,
      freeAdmin: c.appraiseFreeOf(player) ? 1 : 0,
      outcome: res ? String(res.outcome || '') : '',
      grade: res ? String(res.grade || '') : '',
      prev: res ? String(res.prev || '') : '',
      slotFrom: res ? Number(res.slotFrom || 0) : 0,
      slotTo: res ? Number(res.slotTo || 0) : 0,
      msg: String(msg || '')
    }
    player.sendData('appraise:open', data)
  }

  // 일반 감정 창 (/감정 · 숫돌) — OP여도 돈이 필요, 무료 세션 전부 해제
  //   무료는 /감정 관리(OP)로 연 세션에서만 (appraiseFreeOf = 감정 세션 + 권한 2)
  function openAppraise(player) {
    var c = core()
    if (!c || !player) return
    c.clearAllAdminSessions(player)
    sendAppraise(player, '')
  }

  // 관리자 무료 감정창 — 감정 무료 세션을 시작하는 유일한 경로 (/감정 관리, OP 전용)
  function openAdminAppraise(player) {
    var c = core()
    if (!c) return
    c.clearAllAdminSessions(player)
    c.setAppraiseAdminSession(player)
    c.clearLastBlock(player)
    sendAppraise(player, '관리자 무료 감정 창입니다 — 이 창에서만 ' + S.goldText(APPRAISE_COST) + '원 없이 감정합니다.')
  }

  // ══════════════════════════════════════════════════════════════
  // 감정 실행 — 비용 확인 → 등급 추첨 → 저장 (초과 칸 정리)
  // ══════════════════════════════════════════════════════════════
  function runAppraise(player, key, expectId) {
    var c = core()
    if (!c) return
    var stack = c.stackAt(player, key)
    if (!stack) { sendAppraise(player, '장비를 찾지 못했습니다.'); return }
    if (!c.itemMatches(player, key, expectId)) { sendAppraise(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = c.stateOf(stack)
    if (!state.itemId) { sendAppraise(player, '장비를 찾지 못했습니다.'); return }
    if (!S.canEnhance(state.itemId)) { sendAppraise(player, '감정할 수 없는 아이템입니다.'); return }
    if (state.lock) { sendAppraise(player, '잠긴 장비입니다. [잠금] 탭에서 먼저 풀어 주세요.'); return }

    // 무료는 /감정 관리로 연 관리자 감정창 세션에서만 (세션 + OP 권한을 서버가 다시 확인)
    var adminFree = c.appraiseFreeOf(player)
    var goldPlan = null
    if (!adminFree) {
      goldPlan = c.planGold(player, APPRAISE_COST)
      if (!goldPlan.ok) {
        sendAppraise(player, '감정 비용이 부족합니다: ' + S.goldText(APPRAISE_COST) + '원 필요 (보유 ' +
          S.goldText(goldPlan.balance) + '원 + 금 주괴 ' + goldPlan.haveIngots + '개)')
        return
      }
      if (!c.payGold(player, goldPlan)) {
        c.refundGold(player, goldPlan)
        sendAppraise(player, '감정 비용을 내지 못했습니다.')
        return
      }
    }
    c.syncInv(player)

    var prevGrade = state.grade
    var roll = 0
    try { roll = Math.floor(Math.random() * S.GRADE_WEIGHT_SUM) } catch (e) { roll = 0 }
    var grade = S.rollGrade(roll)
    var slots = S.clampSlots(state.slots, grade) // 줄어든 칸의 인첸트는 여기서 빠진다
    if (!c.commitState(player, key, stack, state.enh, state.lock, grade, slots)) {
      if (!adminFree) c.refundGold(player, goldPlan)
      sendAppraise(player, '감정 결과를 저장하지 못했습니다.' + (adminFree ? '' : ' (비용은 돌려드렸습니다)'))
      return
    }
    c.refreshPlayer(player)
    var g = S.gradeById(grade)
    var msg = '감정 완료 — ' + S.gradeTag(grade) + ' ' + (g ? g.name : '') +
      ' · 각인 ' + S.gradeSlots(grade) + '칸' + (S.gradeSlots(grade) > 0 ? (' · 최대 Lv.' + S.gradeMaxLv(grade)) : '') +
      (adminFree ? '  [관리자 무료]' : '')
    if (prevGrade === grade) msg = '재감정 — ' + S.gradeTag(grade) + ' 그대로입니다.' + (adminFree ? '  [관리자 무료]' : '')
    if (prevGrade !== S.GRADE_UNID && S.gradeSlots(prevGrade) > S.gradeSlots(grade)) {
      msg += ' (칸이 줄어 초과 각인을 정리했습니다)'
    }
    sendAppraise(player, msg, {
      outcome: 'appraised',
      grade: grade,
      prev: prevGrade,
      slotFrom: S.gradeSlots(prevGrade),
      slotTo: S.gradeSlots(grade)
    })
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('appraise:refresh', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_refresh', () => {
      if (c.blockIfMaintenance(event.player, APPRAISE_MAINTENANCE_KEY, '감정')) return
      sendAppraise(event.player, '')
    })
  })

  NetworkEvents.dataReceived('appraise:close', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_close', () => { c.clearAppraiseAdminSession(event.player) })
  })

  NetworkEvents.dataReceived('appraise:do', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_do', () => {
      if (c.blockIfMaintenance(event.player, APPRAISE_MAINTENANCE_KEY, '감정')) return
      runAppraise(event.player, c.nbtStr(event.data, 'key'), c.nbtStr(event.data, 'item'))
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 숫돌 우클릭 · /감정 명령어
  // ══════════════════════════════════════════════════════════════
  // 양손에 대해 rightClicked 가 따로 오므로, 창은 주손(MAIN_HAND)에서만 연다.
  function isMainHand(event) {
    try {
      var h = String(event.hand)
      if (h.indexOf('OFF') >= 0) return false
      return true
    } catch (e) { return true }
  }

  BlockEvents.rightClicked('minecraft:grindstone', event => {
    // 감정 창 열기 → 그 다음 취소.
    //  ⚠ cancel() 은 EventExit 예외로 핸들러를 끝내므로 try/catch 로 감싸지 말고 마지막에.
    if (isMainHand(event)) {
      var c = core()
      if (c) {
        c.safe('appraise_click', () => {
          var player = event.player
          if (!player) return
          c.rememberBlock(player, event.block, 'appraise')
          openAppraise(player)
        })
      }
    }
    event.cancel()   // ← 바닐라 숫돌창(GrindstoneMenu) 차단 — 여기서 핸들러가 끝난다
  })

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }
    var root = C.literal('감정')
    root.requires(source => source.hasPermission(OP_LEVEL))
    root.executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      c.clearLastBlock(p)
      openAppraise(p)
      return 1
    })
    // 관리 진입 = 무료 (OP 전용). 일반 진입(/감정 · 숫돌)은 openAppraise 가 무료 세션을 지운다.
    root.then(C.literal('관리').requires(source => source.hasPermission(OP_LEVEL)).executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      p.tell(Text.gold('[감정] 관리자 무료 감정 창 — 이 창에서만 ' + S.goldText(APPRAISE_COST) + '원 없이 감정합니다.'))
      p.tell(Text.gray('  /감정 · 숫돌 우클릭으로 열면 일반 창(비용 ' + S.goldText(APPRAISE_COST) + '원) / 창을 닫으면 무료 종료'))
      openAdminAppraise(p)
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
      var on = c.setMaintenance(server, APPRAISE_MAINTENANCE_KEY, !c.maintenanceOn(server, APPRAISE_MAINTENANCE_KEY))
      p.tell(Text.gold(on
        ? '[감정] 점검 모드를 켰습니다. 일반 유저는 감정 창을 열거나 감정할 수 없습니다. (OP는 이용 가능)'
        : '[감정] 점검 모드를 껐습니다. 감정을 다시 이용할 수 있습니다.'))
      try { console.info('[Appraise] 점검 모드 ' + (on ? 'ON' : 'OFF') + ' by ' + c.pkey(p)) } catch (eLog) {}
      c.announceMaintenance(server, p, '감정', on, 'appraise:force_close')
      return 1
    }))
    event.register(root)
  })

  console.info('[Appraise] 감정 서버 v2 준비 완료 — 등급 ' + S.GRADES.length + '단계 / 비용 ' + APPRAISE_COST + '원')
})()
