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
// ── 2026-12-24 — 숫돌 우클릭 감정 UI 제거 ─────────────────────────
//  형락님: "모루랑 인첸트테이블 숫돌 우클릭으로 켜지던건 빼줘"
//  → 숫돌 우클릭 핸들러·바닐라 숫돌창 차단 제거. 이제 바닐라 숫돌 화면이 정상으로 열린다.
//  → 커스텀 감정 창은 /감정 (OP) · /감정 관리 · 감정사 NPC 로만 연다.
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 장비 감정 UI(appraise:open) — /감정 (OP) · /감정 관리 · 감정사 NPC 로만 연다.
//  2) /감정 · /감정 관리(OP, 관리자 무료 세션) · /감정 점검(OP) 명령어
//  3) 감정 1회(재감정 포함)마다 10,000원을 서버에서 차감합니다
//     (자체 '원' 지갑 우선, 모자라면 금 주괴 1개 = 100원).
//     무료는 /감정 관리로 연 관리자 감정창 세션에서만입니다 (세션 + 권한 2를 서버가 다시 확인).
//  4) 감정 결과로 등급(fsys_grade)을 정하고, 칸 수가 줄면 넘치는 칸의
//     인첸트를 실제 마법부여 컴포넌트에서도 함께 지웁니다 (ForgeCore.applyEnchantComponent).
//  5) 레전드리/신화가 새로 나오면 ForgeCore.worldFxAppraise 로 주변 월드 연출(소리·파티클).
//  6) /감정 명령은 OP(권한 2) 전용 — 일반 플레이어는 숫돌 우클릭으로만 엽니다.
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

  // ── 감사 수정(2026-12-16): 원격 감정·연타·환불 ──────────────────
  //  · 창 세션: 숫돌 우클릭으로 연 경우에만 그 숫돌 근처(8칸)에서 감정/새로고침 가능.
  //    /감정 · /감정 관리 는 OP 전용 명령이라 그 세션은 거리 제한 없이 유지한다.
  //    패킷만 보내서는(세션 없음) 감정할 수 없다.
  //  · 쿨다운: 감정 실행 1초, 새로고침 0.5초 (클라 busy 우회·패킷 연타 차단).
  //  · 결제: payGold 전후 잔액(은행+금 주괴) 델타로 '실제로 낸 만큼'만 환불한다.
  //    payGold 가 실패/예외인데 일부만 빠졌으면 빠진 만큼만, 과다 차감이면 초과분만
  //    즉시 되돌리고, 결제 뒤 예외가 나도 낸 만큼 환불한다 (돈 생성·유실 방지).
  var DO_COOLDOWN_MS = 1000
  var REFRESH_COOLDOWN_MS = 500
  var GRINDSTONE_RANGE = 8 // 블록 중심 기준 거리(칸) — 바닐라 상호작용 거리보다 넉넉하게
  // 2026-12-24 — 감정사 NPC(모험가 마을 · 중심 -1000,540 + dx 4.5, dz -11.5 = -995.5, 65, 528.5) 세션
  //   NPC 우클릭으로 연 창은 그 NPC 주변(NPC_RANGE) 안에 있을 때만 감정/새로고침할 수 있다.
  var NPC_APPRAISE_X = -995.5
  var NPC_APPRAISE_Y = 65.0
  var NPC_APPRAISE_Z = 528.5
  var NPC_APPRAISE_RANGE = 12
  var OPEN_SESSION = {} // pkey -> { mode:'grindstone'|'command'|'admin'|'npc', x,y,z, dim }
  var LAST_DO = {}
  var LAST_REFRESH = {}
  var LAST_DENY_MSG = {}
  var IN_FLIGHT = {}
  var McBlockPos = null
  try { McBlockPos = Java.loadClass('net.minecraft.core.BlockPos') } catch (eBP) { McBlockPos = null }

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

  function pkeyOf(c, player) {
    try { if (c && typeof c.pkey === 'function') return String(c.pkey(player)) } catch (e) {}
    try { return String(player.username) } catch (e2) {}
    return 'player'
  }

  function nowMs() {
    try { return Number(Date.now()) || 0 } catch (e) { return 0 }
  }

  // 플레이어 위치/차원 — 환경마다 이름이 달라 쓸 수 있는 경로를 순서대로 본다
  function playerPos(player) {
    var x = NaN, y = NaN, z = NaN
    try { x = Number(player.x); y = Number(player.y); z = Number(player.z) } catch (e) {}
    if (isNaN(x) || isNaN(y) || isNaN(z)) {
      try {
        var p = player.position()
        x = Number(p.x()); y = Number(p.y()); z = Number(p.z())
      } catch (e2) {}
    }
    if (isNaN(x) || isNaN(y) || isNaN(z)) return null
    return { x: x, y: y, z: z }
  }

  function dimOf(player) {
    try {
      var d = player.level.dimension
      if (d) return String(typeof d === 'function' ? d() : d)
    } catch (e) {}
    try { return String(player.level.dimension().location()) } catch (e2) {}
    try { return String(player.dimension) } catch (e3) {}
    return ''
  }

  // 그 좌표 블록 id — 읽을 수 없으면 '' (거리 검사만으로 판단, 정상 이용을 막지 않음)
  function blockIdAtPos(player, x, y, z) {
    var level = null
    try { level = player.level } catch (e) { level = null }
    if (!level) { try { level = player.getLevel() } catch (e2) { level = null } }
    if (!level) return ''
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        try { var a = String(b.id); if (a.indexOf(':') > 0) return a } catch (e3) {}
        try { var a2 = String(b.kjs$getId()); if (a2.indexOf(':') > 0) return a2 } catch (e4) {}
      }
    } catch (e5) {}
    if (McBlockPos) {
      try {
        var pos = new McBlockPos(x, y, z)
        var st = level.getBlockState(pos)
        var blk = st.getBlock()
        try { var k = String(blk.kjs$getKey().location()); if (k.indexOf(':') > 0) return k } catch (e6) {}
        try { var k2 = String(blk.builtInRegistryHolder().key().location()); if (k2.indexOf(':') > 0) return k2 } catch (e7) {}
      } catch (e8) {}
    }
    return ''
  }

  // 감정/새로고침 패킷을 받아도 되는 세션인가
  //   · 관리자 무료 세션(/감정 관리, OP 재확인) → 허용 (기존 동작 유지)
  //   · /감정 명령 세션 → OP 전용 명령이므로 OP인 동안만 허용 (기존 동작 유지)
  //   · 숫돌 세션 → 같은 차원 + 숫돌 8칸 이내 + (읽히면) 그 자리에 숫돌이 그대로일 때만
  //   · 세션 없음 → 거부 (패킷만으로 원격 감정 불가)
  function sessionAllowed(c, player) {
    if (!c || !player) return false
    try { if (c.appraiseFreeOf(player)) return true } catch (e) {}
    var sess = OPEN_SESSION[pkeyOf(c, player)]
    if (!sess) return false
    if (sess.mode === 'admin' || sess.mode === 'command') {
      try { return typeof c.isOp === 'function' ? !!c.isOp(player) : false } catch (e2) { return false }
    }
    if (sess.mode === 'npc') {
      // 감정사 NPC 세션 — 같은 차원 + 감정사 주변 12칸 이내
      var dimN = dimOf(player)
      if (sess.dim && dimN && sess.dim !== dimN) return false
      var ppN = playerPos(player)
      if (!ppN) return false
      var dxN = ppN.x - sess.x
      var dyN = ppN.y - sess.y
      var dzN = ppN.z - sess.z
      return dxN * dxN + dyN * dyN + dzN * dzN <= NPC_APPRAISE_RANGE * NPC_APPRAISE_RANGE
    }
    if (sess.mode !== 'grindstone') return false
    var dim = dimOf(player)
    if (sess.dim && dim && sess.dim !== dim) return false
    var pp = playerPos(player)
    if (!pp) return false
    var dx = pp.x - (sess.x + 0.5)
    var dy = pp.y - (sess.y + 0.5)
    var dz = pp.z - (sess.z + 0.5)
    if (dx * dx + dy * dy + dz * dz > GRINDSTONE_RANGE * GRINDSTONE_RANGE) return false
    var bid = blockIdAtPos(player, sess.x, sess.y, sess.z)
    if (bid && bid !== 'minecraft:grindstone') return false
    return true
  }

  // 거부 안내 — 연타 패킷으로 안내 패킷을 증폭시키지 않게 0.5초에 한 번만
  function denySession(c, player) {
    var key = pkeyOf(c, player)
    var t = nowMs()
    if (t - Number(LAST_DENY_MSG[key] || 0) < REFRESH_COOLDOWN_MS) return
    LAST_DENY_MSG[key] = t
    var sessD = OPEN_SESSION[key]
    var msgD = (sessD && sessD.mode === 'npc')
      ? '감정사 가까이에서 감정 창을 다시 열어 주세요.'
      : '숫돌 가까이에서 감정 창을 다시 열어 주세요.'
    sendAppraise(player, msgD)
  }

  // ── 결제 델타 검증 ─────────────────────────────────────────────
  // 은행 잔액(bank, 모르면 -1) + 금 주괴 개수 스냅샷
  function goldSnapshot(c, player) {
    try {
      var gi = c.goldInfo(player)
      return { bank: Number(gi.bank), ingots: Math.max(0, Math.floor(Number(gi.ingots) || 0)) }
    } catch (e) {
      return { bank: -1, ingots: 0 }
    }
  }

  // before → after 에서 실제로 빠져나간 양. 은행을 못 읽으면 bankUnknown 표시.
  function paidDelta(before, after) {
    var bankKnown = before.bank >= 0 && after.bank >= 0
    return {
      bank: bankKnown ? Math.max(0, Math.floor(before.bank - after.bank)) : 0,
      ingots: Math.max(0, before.ingots - after.ingots),
      bankUnknown: !bankKnown
    }
  }

  // 낸 만큼만 환불. 은행은 입금이 실제로 반영됐는지 델타로 확인해 한 번만 재시도하고,
  // 금 주괴는 인벤토리가 가득 차면 바닥에 떨어뜨리는 giveId 특성상 개수 델타로
  // 재시도하면 중복 지급이 되므로 한 번만 준다. 이미 환불한 기록은 다시 환불하지 않는다.
  function refundPaid(c, player, paid) {
    if (!paid || paid.refunded) return true
    paid.refunded = true
    var bankLeft = Math.max(0, Math.floor(Number(paid.bank) || 0))
    var ingotsLeft = Math.max(0, Math.floor(Number(paid.ingots) || 0))
    if (bankLeft <= 0 && ingotsLeft <= 0) return true
    for (var attempt = 0; attempt < 2 && bankLeft > 0; attempt++) {
      var before = goldSnapshot(c, player)
      try { c.refundGold(player, { bank: bankLeft, ingots: 0 }) } catch (e) {}
      var after = goldSnapshot(c, player)
      if (before.bank < 0 || after.bank < 0) { bankLeft = 0; break } // 확인 불가 — 중복 입금 방지 위해 중단
      var got = Math.max(0, Math.floor(after.bank - before.bank))
      bankLeft = Math.max(0, bankLeft - got)
    }
    if (ingotsLeft > 0) {
      try { c.refundGold(player, { bank: 0, ingots: ingotsLeft }) } catch (e2) {}
      ingotsLeft = 0
    }
    if (bankLeft > 0) {
      try {
        console.error('[Appraise] 환불 미완료 — ' + pkeyOf(c, player) + ' 은행 ' + bankLeft + '원 미반환 (관리자 확인 필요)')
      } catch (e3) {}
      return false
    }
    return true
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
  // sess: { mode:'grindstone', x,y,z } (숫돌 우클릭) 또는 { mode:'command' } (/감정, OP 전용)
  function openAppraise(player, sess) {
    var c = core()
    if (!c || !player) return
    c.clearAllAdminSessions(player)
    if (sess && sess.mode === 'grindstone') {
      OPEN_SESSION[pkeyOf(c, player)] = { mode: 'grindstone', x: Math.floor(sess.x), y: Math.floor(sess.y), z: Math.floor(sess.z), dim: dimOf(player) }
    } else if (sess && sess.mode === 'command') {
      OPEN_SESSION[pkeyOf(c, player)] = { mode: 'command', x: 0, y: 0, z: 0, dim: dimOf(player) }
    } else {
      delete OPEN_SESSION[pkeyOf(c, player)]
    }
    sendAppraise(player, '')
  }

  // 감정사 NPC 우클릭 전용 — 감정사 근처 세션(mode:'npc')으로 일반 감정 창을 연다 (유료 · OP 아님)
  function openAppraiseNpc(player) {
    var c = core()
    if (!c || !player) return
    c.clearAllAdminSessions(player)
    OPEN_SESSION[pkeyOf(c, player)] = { mode: 'npc', x: NPC_APPRAISE_X, y: NPC_APPRAISE_Y, z: NPC_APPRAISE_Z, dim: dimOf(player) }
    sendAppraise(player, '')
  }

  // 관리자 무료 감정창 — 감정 무료 세션을 시작하는 유일한 경로 (/감정 관리, OP 전용)
  function openAdminAppraise(player) {
    var c = core()
    if (!c) return
    c.clearAllAdminSessions(player)
    c.setAppraiseAdminSession(player)
    c.clearLastBlock(player)
    OPEN_SESSION[pkeyOf(c, player)] = { mode: 'admin', x: 0, y: 0, z: 0, dim: dimOf(player) }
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
    var paid = null // 실제로 낸 양 { bank, ingots, refunded } — 환불은 이만큼만
    if (!adminFree) {
      goldPlan = c.planGold(player, APPRAISE_COST)
      if (!goldPlan.ok) {
        sendAppraise(player, '감정 비용이 부족합니다: ' + S.goldText(APPRAISE_COST) + '원 필요 (보유 ' +
          S.goldText(goldPlan.balance) + '원 + 금 주괴 ' + goldPlan.haveIngots + '개)')
        return
      }
      // 결제 전후 델타 검증 — payGold 반환값만 믿지 않는다.
      //   (은행 차감 API 서명이 여럿이라, 성공했는데 실패로 보이거나 여러 번 빠질 수 있다)
      var beforePay = goldSnapshot(c, player)
      var payOk = false
      var payErr = null
      try { payOk = !!c.payGold(player, goldPlan) } catch (ePay) { payOk = false; payErr = ePay }
      var delta = paidDelta(beforePay, goldSnapshot(c, player))
      if (delta.bankUnknown && goldPlan.bank > 0) {
        // 잔액을 못 읽어 델타를 확정할 수 없음 — 계획만큼 낸 것으로 보고 환불 대상에 넣되 로그를 남긴다
        delta.bank = goldPlan.bank
        try { console.error('[Appraise] 결제 뒤 은행 잔액을 읽지 못했습니다 — ' + pkeyOf(c, player)) } catch (eLog) {}
      }
      if (!payOk) {
        // 실패했는데 일부/전부 빠졌으면 빠진 만큼만 환불 (안 빠졌으면 환불 없음 = 돈 생성 방지)
        refundPaid(c, player, { bank: delta.bank, ingots: delta.ingots, refunded: false })
        if (payErr) { try { console.error('[Appraise] 결제 예외: ' + payErr) } catch (eLog2) {} }
        sendAppraise(player, '감정 비용을 내지 못했습니다.')
        return
      }
      if (delta.bank < goldPlan.bank || delta.ingots < goldPlan.ingots) {
        // 성공이라는데 실제로는 덜 빠짐 — 감정을 진행하지 않고 빠진 만큼만 환불
        refundPaid(c, player, { bank: delta.bank, ingots: delta.ingots, refunded: false })
        try {
          console.error('[Appraise] 결제 델타 부족 — ' + pkeyOf(c, player) +
            ' 계획 은행 ' + goldPlan.bank + '/주괴 ' + goldPlan.ingots +
            ' 실제 은행 ' + delta.bank + '/주괴 ' + delta.ingots)
        } catch (eLog3) {}
        sendAppraise(player, '감정 비용을 내지 못했습니다.')
        return
      }
      // 과다 차감(여러 번 빠짐)이면 초과분만 즉시 되돌린다. 되돌리기가 안 되면 전부 환불하고 중단.
      var excess = {
        bank: delta.bank - goldPlan.bank,
        ingots: delta.ingots - goldPlan.ingots,
        refunded: false
      }
      if ((excess.bank > 0 || excess.ingots > 0) && !refundPaid(c, player, excess)) {
        refundPaid(c, player, { bank: goldPlan.bank, ingots: goldPlan.ingots, refunded: false })
        sendAppraise(player, '감정 비용을 내지 못했습니다.')
        return
      }
      paid = { bank: goldPlan.bank, ingots: goldPlan.ingots, refunded: false }
    }

    // 결제 뒤 예외가 나도 낸 만큼은 반드시 환불한다 (저장이 끝난 뒤 예외는 환불하지 않음)
    var committed = false
    var prevGrade = state.grade
    var grade = prevGrade
    try {
      c.syncInv(player)
      var roll = 0
      try { roll = Math.floor(Math.random() * S.GRADE_WEIGHT_SUM) } catch (e) { roll = 0 }
      grade = S.rollGrade(roll)
      var slots = S.clampSlots(state.slots, grade) // 줄어든 칸의 인첸트는 여기서 빠진다
      if (!c.commitState(player, key, stack, state.enh, state.lock, grade, slots)) {
        var refunded = adminFree ? true : refundPaid(c, player, paid)
        sendAppraise(player, '감정 결과를 저장하지 못했습니다.' +
          (adminFree ? '' : (refunded ? ' (비용은 돌려드렸습니다)' : ' (환불에 실패했습니다 — 관리자에게 알려 주세요)')))
        return
      }
      committed = true
      c.refreshPlayer(player)
    } catch (eRun) {
      try { console.error('[Appraise] 감정 실행 예외 (저장 ' + (committed ? '완료' : '전') + '): ' + eRun) } catch (eLog4) {}
      if (!committed && !adminFree) refundPaid(c, player, paid)
      if (!committed) {
        try { sendAppraise(player, '감정에 실패했습니다.' + (adminFree ? '' : ' (비용은 돌려드렸습니다)')) } catch (eSend) {}
        return
      }
      // 저장은 됐으므로 결과 안내를 계속 보낸다
    }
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
    // 레전드리/신화가 새로 나왔으면 주변 플레이어도 함께 보는 월드 연출 (Forge_Server_v9.js)
    try {
      if (c && typeof c.worldFxAppraise === 'function') {
        c.safe('appraise_world_fx', function () { c.worldFxAppraise(player, grade, prevGrade) })
      }
    } catch (eFx) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('appraise:refresh', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_refresh', () => {
      if (c.blockIfMaintenance(event.player, APPRAISE_MAINTENANCE_KEY, '감정')) return
      // 새로고침 스팸 차단 — 너무 잦으면 응답 없이 버린다 (증폭 방지)
      var key = pkeyOf(c, event.player)
      var t = nowMs()
      if (t - Number(LAST_REFRESH[key] || 0) < REFRESH_COOLDOWN_MS) return
      LAST_REFRESH[key] = t
      if (!sessionAllowed(c, event.player)) { denySession(c, event.player); return }
      sendAppraise(event.player, '')
    })
  })

  NetworkEvents.dataReceived('appraise:close', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_close', () => {
      c.clearAppraiseAdminSession(event.player)
      delete OPEN_SESSION[pkeyOf(c, event.player)]
    })
  })

  NetworkEvents.dataReceived('appraise:do', event => {
    var c = core()
    if (!c) return
    c.safe('appraise_do', () => {
      if (c.blockIfMaintenance(event.player, APPRAISE_MAINTENANCE_KEY, '감정')) return
      var key = pkeyOf(c, event.player)
      // 연타 차단 — 실행 중이거나 직전 실행 1초 이내면 응답 없이 버린다 (다중 차감 방지)
      if (IN_FLIGHT[key]) return
      var t = nowMs()
      if (t - Number(LAST_DO[key] || 0) < DO_COOLDOWN_MS) return
      if (!sessionAllowed(c, event.player)) { denySession(c, event.player); return }
      LAST_DO[key] = t
      IN_FLIGHT[key] = true
      try {
        runAppraise(event.player, c.nbtStr(event.data, 'key'), c.nbtStr(event.data, 'item'))
      } finally {
        delete IN_FLIGHT[key]
      }
    })
  })

  // ══════════════════════════════════════════════════════════════
  // /감정 명령어
  // ══════════════════════════════════════════════════════════════
  //  2026-12-24 — 숫돌 우클릭 감정 UI 제거.
  //  형락님: "모루랑 인첸트테이블 숫돌 우클릭으로 켜지던건 빼줘"
  //  → 이제 숫돌은 바닐라 숫돌 화면이 정상으로 열린다.
  //    커스텀 감정 창은 /감정 (OP) · /감정 관리 또는 감정사 NPC 로만 연다.

  // 로그아웃하면 창 세션·쿨다운을 지운다 (재접속 후 옛 세션으로 감정 불가)
  try {
    PlayerEvents.loggedOut(event => {
      var c = core()
      if (!c || !event.player) return
      var key = pkeyOf(c, event.player)
      delete OPEN_SESSION[key]
      delete LAST_DO[key]
      delete LAST_REFRESH[key]
      delete LAST_DENY_MSG[key]
      delete IN_FLIGHT[key]
    })
  } catch (eLogout) {}

  // 숫돌 우클릭 → 커스텀 감정 UI(· 바닐라 숫돌창 차단) 제거됨 (2026-12-24).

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
      openAppraise(p, { mode: 'command' })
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

  // ── 모험가 마을 감정사 NPC 연결 (2026-12-24) ─────────────────
  //   TownNpc_Server_v1.js 가 global.ForgeCore.openAppraiseNpc(player) 를 부른다.
  //   global 새 키를 만들지 않고, Forge_Shared 가 만든 ForgeCore 객체의 속성만 채운다.
  try {
    var CORE_BOX_APP = global.ForgeCore
    if (CORE_BOX_APP) {
      CORE_BOX_APP.openAppraiseNpc = openAppraiseNpc
      CORE_BOX_APP.openAppraise = openAppraise
    }
  } catch (eExportApp) { console.error('[Appraise] ForgeCore 내보내기 실패: ' + eExportApp) }

  console.info('[Appraise] 감정 서버 v2 준비 완료 — 등급 ' + S.GRADES.length + '단계 / 비용 ' + APPRAISE_COST + '원 · 감정사 NPC 세션(감정사 주변 ' + NPC_APPRAISE_RANGE + '칸)')
})()
