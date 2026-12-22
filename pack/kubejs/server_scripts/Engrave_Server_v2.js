// kubejs/server_scripts/Engrave_Server_v2.js
// ◆ 마법부여대 마력 각인 — 서버 (랜덤 진짜 마법부여)
//
// 필요 파일 세트
//   kubejs/startup_scripts/Forge_Shared_v5.js    (등급·인첸트 후보 표)
//   kubejs/server_scripts/Forge_Server_v9.js     (인첸트 컴포넌트 · ForgeCore) ← 이 파일이 의존
//   kubejs/server_scripts/Engrave_Server_v2.js   (이 파일)
//   kubejs/client_scripts/Engrave_Client_v1.js   (각인 화면)
//
// ── 감사 수정 (2026-12-16) ────────────────────────────────────────
//  · 결제 원장(ledger): 실제로 차감·소모가 **검증된 양만** 기록하고 그만큼만 환불한다.
//    (예전: payGold/payCrystals 실패 시에도 계획 전체를 환불 + 내부 환불과 겹쳐 돈·재료 생성)
//  · 은행 차감은 deduct(int, ReasonHolder.IGNORED) 단일 서명만 쓰고 잔액 델타로 검증한다.
//    다른 서명을 재시도하지 않는다 (성공 후 예외 시 이중 차감 방지). 입금도 델타 검증.
//  · 은행 계좌·세션·쿨다운 캐시는 UUID 키. 계좌 null 은 캐싱하지 않는다.
//  · 창 세션: UUID + 무작위 창 번호(win) + TTL(10분, 유효 패킷마다 연장).
//    일반 각인(마법부여대)은 같은 차원·8블록 이내·블록이 아직 마법부여대인지 검증한다.
//    관리자 창(/각인 관리, OP)은 거리 예외. 패킷 쿨다운 + 처리 중 잠금.
//  · 부분 차감은 그 자리에서 되돌리고, 과금 후 예외·저장 실패는 원장만큼만 환불한다.
//    환불 아이템은 인벤토리에 직접 넣는다 (발밑 드롭 금지). 못 넣으면
//    persistentData 의 미지급 환불로 보관해 다음 접속/창 열 때 지급한다.
//  · 스택 count=1 강제, 각인 레벨 상한(등급·표·레지스트리 중 최소) 강제,
//    상호배타 인첸트 중복 정리, 경험치 차감 델타 검증 실패 시 중단.
//  · 동기화: 칸이 비었는데 남은 관리 인첸트·수선을 제거하고, 쓰기 실패 시
//    원래 custom_data/인첸트를 되돌린다 (마이그레이션 데이터 소실 방지).
//  · 점검 잠금은 fail-close: 상태를 읽지 못하면 각인을 막는다.
//  · 저장 검증: custom_data 전 필드 + 인첸트 컴포넌트 되읽기까지 확인한다.
//
// 비용/규칙은 그대로: 각인 = 마력 결정 1(자수정 조각 4) + 경험치 3레벨,
// 칸 비우기 10,000원, 무료는 /각인 관리 세션에서만, 점검 중 비OP 차단.
(() => {
  // 경제 감사 로그 (2026-12-22) — 기록만, 실패해도 거래에 영향 없음
  function auditLog(entry) {
    try { if (global.EconAudit) global.EconAudit.log(entry) } catch (eEA) {}
  }
  function auditName(player) {
    var name = ''
    try { name = String(player.getName().getString()) } catch (eN) {}
    if (!name) { try { name = String(player.username || '') } catch (eN2) {} }
    return name
  }
  function auditBalance(player) {
    try {
      var b = balanceOf(player)
      return b && b.ok ? b.balance : -1
    } catch (eB) { return -1 }
  }
  var S = global.ForgeShared
  if (!S) {
    console.error('[Engrave] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F
  var OP_LEVEL = 2
  var ENGRAVE_MAINTENANCE_KEY = 'engrave_maintenance'
  var CLEAR_GOLD = Number(F.ENGRAVE_CLEAR_GOLD) > 0 ? Math.floor(Number(F.ENGRAVE_CLEAR_GOLD)) : 10000
  var INV_SIZE = 41
  var SESSION_TTL_MS = 10 * 60 * 1000
  var ACTION_COOLDOWN_MS = 500
  var REFRESH_COOLDOWN_MS = 250
  var TABLE_DIST_SQ = 64 // 8블록
  var PENDING_KEY = 'engrave_pending_refund_v1'

  var CORE_WARNED = false
  function core() {
    var c = global.ForgeCore
    if (!c || typeof c.safe !== 'function' || typeof c.stateOf !== 'function' ||
        typeof c.readEnchantLevels !== 'function' || typeof c.writeEnchantLevels !== 'function') {
      if (!CORE_WARNED) {
        CORE_WARNED = true
        console.error('[Engrave] global.ForgeCore 가 없습니다 — kubejs/server_scripts/Forge_Server_v9.js 가 같이 있어야 각인이 동작합니다.')
      }
      return null
    }
    return c
  }

  function nowMs() { try { return Date.now() } catch (e) { return 0 } }

  function uuidObjOf(player) {
    if (!player) return null
    try { if (player.uuid) return player.uuid } catch (e) {}
    try { if (typeof player.getUUID === 'function') return player.getUUID() } catch (e2) {}
    return null
  }

  function uuidOf(player) {
    var u = uuidObjOf(player)
    if (!u) return ''
    var s = ''
    try { s = String(u) } catch (e) { s = '' }
    if (!/^[0-9a-fA-F-]{32,36}$/.test(s)) return ''
    return s.toLowerCase()
  }

  function isOp(player) {
    var c = core()
    if (c && typeof c.isOp === 'function') {
      try { return !!c.isOp(player) } catch (e) { return false }
    }
    return false
  }

  function tell(player, text) {
    try { player.tell(Text.gold(text)) } catch (e) {}
  }

  function serverOf(player) {
    if (!player) return null
    try { if (player.server) return player.server } catch (e) {}
    try { if (typeof player.getServer === 'function') return player.getServer() } catch (e2) {}
    return null
  }

  // ── 점검 잠금 fail-close: 상태를 읽지 못하면(null) OP 포함 전원 차단 ──
  function maintenanceState(server) {
    if (!server) return null
    try {
      var pd = server.persistentData
      if (!pd || typeof pd.getBoolean !== 'function') return null
      var v = pd.getBoolean(ENGRAVE_MAINTENANCE_KEY)
      if (v === true || v === false) return v
      return null
    } catch (e) { return null }
  }

  function setMaintenanceVerified(server, on) {
    if (!server) return false
    try { server.persistentData.putBoolean(ENGRAVE_MAINTENANCE_KEY, !!on) } catch (e) { return false }
    return maintenanceState(server) === !!on
  }

  function blockIfMaintenance(player, label) {
    var st = maintenanceState(serverOf(player))
    if (st === false) return false
    if (st === true && isOp(player)) return false
    if (st === null) tell(player, '[' + label + '] 점검 상태를 확인하지 못해 안전을 위해 잠갔습니다. 관리자에게 알려 주세요.')
    else tell(player, '[' + label + '] 현재 점검 중입니다. 잠시 후 다시 이용해 주세요.')
    return true
  }

  // ── 창 세션 (UUID + 무작위 창 번호 + TTL) · 쿨다운 · 처리 중 잠금 ──
  var SESSIONS = {}
  var LAST_PACKET = {}
  var IN_PROGRESS = {}

  function newWin() {
    var w = 0
    try { w = Math.floor(Math.random() * 2000000000) + 1 } catch (e) { w = 0 }
    if (!w) w = (nowMs() % 2000000000) + 1
    return w
  }

  function clearSession(player) {
    var u = uuidOf(player)
    if (u) delete SESSIONS[u]
  }

  function createSession(player, kind, anchor) {
    var u = uuidOf(player)
    if (!u) return null
    var s = {
      win: newWin(), kind: kind,
      dim: anchor ? String(anchor.dim || '') : '',
      x: anchor ? Number(anchor.x) : 0,
      y: anchor ? Number(anchor.y) : 0,
      z: anchor ? Number(anchor.z) : 0,
      expires: nowMs() + SESSION_TTL_MS
    }
    SESSIONS[u] = s
    return s
  }

  function sessionOf(player, win) {
    var u = uuidOf(player)
    if (!u) return null
    var s = SESSIONS[u]
    if (!s) return null
    if (nowMs() > s.expires) {
      delete SESSIONS[u]
      var c = core()
      if (c && s.kind === 'admin') { try { c.clearEngraveAdminSession(player) } catch (e) {} }
      return null
    }
    if (win !== undefined && win !== null && Number(win) !== s.win) return null
    if (s.kind === 'admin' && !isOp(player)) {
      delete SESSIONS[u]
      var c2 = core()
      if (c2) { try { c2.clearEngraveAdminSession(player) } catch (e2) {} }
      return null
    }
    return s
  }

  function touchSession(s) { if (s) s.expires = nowMs() + SESSION_TTL_MS }

  // 관리자 무료 — 자체 세션(창 번호·TTL·OP) + Forge 세션 미러 둘 다 필요.
  // 강화 창을 열면 Forge 가 각인 세션을 지우므로 그 뒤에는 무료가 풀린다.
  function adminFreeOf(player, session) {
    if (!session || session.kind !== 'admin') return false
    if (!isOp(player)) return false
    var c = core()
    if (!c || typeof c.engraveFreeOf !== 'function') return false
    try { return !!c.engraveFreeOf(player) } catch (e) { return false }
  }

  function cooldownOk(player, action, ms) {
    var u = uuidOf(player)
    if (!u) return false
    var key = u + ':' + action
    var now = nowMs()
    if (now - Number(LAST_PACKET[key] || 0) < ms) return false
    LAST_PACKET[key] = now
    var n = 0
    for (var k in LAST_PACKET) { if (LAST_PACKET.hasOwnProperty(k)) n++ }
    if (n > 500) {
      for (var k2 in LAST_PACKET) {
        if (LAST_PACKET.hasOwnProperty(k2) && now - Number(LAST_PACKET[k2]) > 60000) delete LAST_PACKET[k2]
      }
    }
    return true
  }

  // ── 위치 검증 ──
  function dimString(v) {
    if (v === undefined || v === null) return ''
    try {
      if (typeof v === 'function') v = v()
      if (v && typeof v.location === 'function') v = v.location()
      var m = String(v).match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/)
      return m ? m[0] : ''
    } catch (e) { return '' }
  }

  function levelOf(player) {
    if (!player) return null
    try { if (player.level) return player.level } catch (e) {}
    try { if (typeof player.getLevel === 'function') return player.getLevel() } catch (e2) {}
    return null
  }

  function dimOfLevel(lv) {
    if (!lv) return ''
    var tries = [
      function () { return lv.dimension },
      function () { return lv.dimension() },
      function () { return lv.getDimension() },
      function () { return lv.dimensionKey },
      function () { return lv.dimensionKey() },
      function () { return lv.getDimensionKey() }
    ]
    for (var i = 0; i < tries.length; i++) {
      try {
        var d = dimString(tries[i]())
        if (d) return d
      } catch (e) {}
    }
    return ''
  }

  function dimOfPlayer(player) {
    var d = dimOfLevel(levelOf(player))
    if (d) return d
    try { d = dimString(player.dimension) } catch (e) {}
    if (d) return d
    try { d = dimString(player.dimensionKey) } catch (e2) {}
    return d
  }

  function posOfPlayer(player) {
    var x = NaN, y = NaN, z = NaN
    try { x = Number(player.x); y = Number(player.y); z = Number(player.z) } catch (e) {}
    if (isNaN(x)) { try { x = Number(player.getX()); y = Number(player.getY()); z = Number(player.getZ()) } catch (e2) {} }
    if (isNaN(x) || isNaN(y) || isNaN(z)) return null
    return { x: x, y: y, z: z }
  }

  var McBlockPos = null
  function blockIdAtAnchor(player, s) {
    var lv = levelOf(player)
    if (!lv) return ''
    var x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z)
    try {
      if (typeof lv.getBlock === 'function') {
        var b = lv.getBlock(x, y, z)
        if (b) {
          var id1 = ''
          try { id1 = String(b.id) } catch (e1) {}
          if (id1 && id1.indexOf(':') > 0) return id1
        }
      }
    } catch (e) {}
    try {
      if (!McBlockPos) McBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
      var pos = new McBlockPos(x, y, z)
      try {
        var lb = lv.kjs$getBlock(pos)
        if (lb) {
          try { var a = String(lb.kjs$getId()); if (a && a.indexOf(':') > 0) return a } catch (e2) {}
          try { var b2 = String(lb.id); if (b2 && b2.indexOf(':') > 0) return b2 } catch (e3) {}
        }
      } catch (e4) {}
      try {
        var k = String(lv.getBlockState(pos).getBlock().kjs$getKey().location())
        if (k && k.indexOf(':') > 0) return k
      } catch (e5) {}
    } catch (e6) {}
    return ''
  }

  // table 세션만 검증. command(/각인, OP 전용)·admin 은 거리 예외.
  function tableAnchorOk(player, s) {
    if (!s || s.kind !== 'table') return true
    if (!s.dim) return false
    if (dimOfPlayer(player) !== s.dim) return false
    var p = posOfPlayer(player)
    if (!p) return false
    var dx = p.x - (Math.floor(s.x) + 0.5)
    var dy = p.y - (Math.floor(s.y) + 0.5)
    var dz = p.z - (Math.floor(s.z) + 0.5)
    if (dx * dx + dy * dy + dz * dz > TABLE_DIST_SQ) return false
    return blockIdAtAnchor(player, s) === 'minecraft:enchanting_table'
  }

  // ── 인벤토리 정확 차감/지급 (발밑 드롭 금지, 델타 검증) ──
  function invOf(player) {
    try { return player.inventory } catch (e) { return null }
  }

  function stackIdOf(st) {
    if (!st) return ''
    try { return String(st.id) } catch (e) {}
    return ''
  }

  function stackCountOf(st) {
    if (!st) return 0
    try {
      var n = Math.floor(Number(st.count))
      return isNaN(n) || n < 0 ? 0 : n
    } catch (e) { return 0 }
  }

  function isEmptyStack(st) {
    if (!st) return true
    try { return !!st.isEmpty() } catch (e) {}
    return stackCountOf(st) <= 0 || !stackIdOf(st) || stackIdOf(st) === 'minecraft:air'
  }

  function countIdExact(player, id) {
    var inv = invOf(player)
    if (!inv) return 0
    var total = 0
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      if (stackIdOf(st) === id) total += stackCountOf(st)
    }
    return total
  }

  function componentTextOf(st) {
    if (!st) return ''
    try {
      var v = st.componentString
      if (typeof v === 'function') v = v()
      if (v !== undefined && v !== null) return String(v)
    } catch (e) {}
    try {
      var t = String(st.toItemString())
      var idx = t.indexOf('[')
      if (idx > 0) return t.substring(idx)
    } catch (e2) {}
    return ''
  }

  function maxStackOf(st) {
    try {
      var m = Number(st.maxStackSize)
      if (m > 0) return Math.floor(m)
    } catch (e) {}
    try {
      if (typeof st.getMaxStackSize === 'function') {
        var m2 = Number(st.getMaxStackSize())
        if (m2 > 0) return Math.floor(m2)
      }
    } catch (e2) {}
    return 64
  }

  // 인벤토리(0~35)에만 넣는다. 실제로 들어간 개수를 델타로 검증해 돌려준다.
  function giveExact(player, id, n) {
    var want = Math.floor(Number(n) || 0)
    if (want <= 0) return { ok: true, given: 0 }
    var inv = invOf(player)
    if (!inv) return { ok: false, given: 0 }
    var before = countIdExact(player, id)
    var left = want
    try {
      for (var i = 0; i < 36 && left > 0; i++) {
        var st = null
        try { st = inv.getItem(i) } catch (e) { break }
        if (isEmptyStack(st) || stackIdOf(st) !== id) continue
        var ct = componentTextOf(st)
        if (ct && ct !== '[]') continue // 이름/컴포넌트 있는 스택은 건드리지 않음
        var have = stackCountOf(st)
        var room = maxStackOf(st) - have
        if (room <= 0) continue
        var add = Math.min(room, left)
        st.setCount(have + add)
        try { inv.setItem(i, st) } catch (e2) {}
        left -= add
      }
      for (var j = 0; j < 36 && left > 0; j++) {
        var cur = null
        try { cur = inv.getItem(j) } catch (e3) { break }
        if (!isEmptyStack(cur)) continue
        var made = null
        try { made = Item.of(id) } catch (e4) { made = null }
        if (!made || isEmptyStack(made)) break
        var chunk = Math.min(left, maxStackOf(made))
        try { made.setCount(chunk) } catch (e5) {}
        if (stackCountOf(made) !== chunk) break
        inv.setItem(j, made)
        left -= chunk
      }
    } catch (e6) {}
    var given = countIdExact(player, id) - before
    if (given < 0) given = 0
    if (given > want) given = want
    return { ok: given === want, given: given }
  }

  // 정확히 n개 차감. 부분 차감/예외면 그 자리에서 되돌리고,
  // 되돌리지 못한 양만 taken 으로 돌려준다 (원장이 그만큼만 환불).
  function takeExact(player, id, n) {
    var want = Math.floor(Number(n) || 0)
    if (want <= 0) return { ok: true, taken: 0 }
    var inv = invOf(player)
    if (!inv) return { ok: false, taken: 0 }
    var before = countIdExact(player, id)
    if (before < want) return { ok: false, taken: 0 }
    var left = want
    try {
      for (var i = 0; i < INV_SIZE && left > 0; i++) {
        var st = null
        try { st = inv.getItem(i) } catch (e) { break }
        if (isEmptyStack(st) || stackIdOf(st) !== id) continue
        var have = stackCountOf(st)
        var take = Math.min(have, left)
        if (take >= have) {
          try { st.setCount(0) } catch (e2) {}
          try { inv.setItem(i, Item.of('minecraft:air')) } catch (e3) {}
        } else {
          st.setCount(have - take)
          try { inv.setItem(i, st) } catch (e4) {}
        }
        left -= take
      }
    } catch (e5) {}
    var taken = before - countIdExact(player, id)
    if (taken === want) return { ok: true, taken: taken }
    if (taken > 0) {
      var back = giveExact(player, id, taken)
      return { ok: false, taken: taken - back.given }
    }
    return { ok: false, taken: 0 }
  }

  // ── 은행 (Numismatics) — 단일 서명 차감 + 잔액 델타 검증, UUID 캐시 ──
  var BANK = { bank: null, saved: null, acctType: null, reason: null, cache: {} }

  function bankInit() {
    if (!BANK.bank) {
      try { BANK.bank = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics').BANK } catch (e) { BANK.bank = null }
    }
    if (!BANK.saved) {
      try { BANK.saved = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e1) { BANK.saved = null }
    }
    if (!BANK.acctType) {
      try { BANK.acctType = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type') } catch (e2) { BANK.acctType = null }
    }
    if (!BANK.reason) {
      try { BANK.reason = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.ReasonHolder') } catch (e3) { BANK.reason = null }
    }
    return !!BANK.bank
  }

  function bankDeductUsable() {
    if (!bankInit() || !BANK.reason) return false
    try { return !!BANK.reason.IGNORED } catch (e) { return false }
  }

  function accountOf(player) {
    if (!bankInit()) return null
    var u = uuidOf(player)
    var uuid = uuidObjOf(player)
    if (!u || !uuid) return null
    var cached = BANK.cache[u]
    if (cached) return cached
    var acct = null
    try { acct = BANK.bank.getAccount(player) } catch (e1) {}
    if (!acct) { try { acct = BANK.bank.getAccount(uuid) } catch (e2) {} }
    if (!acct) { try { acct = BANK.bank.accounts.get(uuid) } catch (e3) {} }
    if (!acct && BANK.saved) {
      try { acct = BANK.saved.load(serverOf(player)).getAccounts().get(uuid) } catch (e4) {}
    }
    if (!acct && BANK.acctType) {
      try { acct = BANK.bank.getOrCreateAccount(uuid, BANK.acctType.PLAYER) } catch (e5) {}
    }
    if (acct) BANK.cache[u] = acct // null 은 캐싱하지 않는다
    return acct || null
  }

  function evictAccount(player) {
    var u = uuidOf(player)
    if (u) delete BANK.cache[u]
  }

  function balanceOf(player) {
    for (var attempt = 0; attempt < 2; attempt++) {
      var a = accountOf(player)
      if (!a) return { ok: false, balance: -1 }
      try {
        var b = Math.floor(Number(a.getBalance()))
        if (!isNaN(b) && b >= 0) return { ok: true, balance: b }
      } catch (e) {}
      evictAccount(player)
    }
    return { ok: false, balance: -1 }
  }

  // 단일 서명 deduct(int, ReasonHolder.IGNORED) 만 호출하고 델타로 검증.
  function deductBankExact(player, amount) {
    var need = Math.floor(Number(amount) || 0)
    if (need <= 0) return { ok: true, deducted: 0 }
    if (!bankDeductUsable()) return { ok: false, deducted: 0 }
    var before = balanceOf(player)
    if (!before.ok || before.balance < need) return { ok: false, deducted: 0 }
    var a = accountOf(player)
    if (!a) return { ok: false, deducted: 0 }
    try { a.deduct(need, BANK.reason.IGNORED) } catch (e) {
      try { console.error('[Engrave] 은행 차감 예외 (델타로 검증): ' + e) } catch (eLog) {}
    }
    var after = balanceOf(player)
    if (!after.ok) {
      try { console.error('[Engrave] 차감 후 잔액을 읽지 못했습니다 uuid=' + uuidOf(player) + ' amount=' + need) } catch (eLog2) {}
      return { ok: false, deducted: 0, unknown: true }
    }
    var deducted = before.balance - after.balance
    if (deducted === need) return { ok: true, deducted: deducted }
    return { ok: false, deducted: deducted > 0 ? deducted : 0 }
  }

  // 입금도 델타 검증. 부분 입금이면 남은 양만 다시 넣는다.
  function depositBankExact(player, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (want <= 0) return { ok: true, deposited: 0 }
    var deposited = 0
    for (var attempt = 0; attempt < 3 && deposited < want; attempt++) {
      var before = balanceOf(player)
      if (!before.ok) break
      var a = accountOf(player)
      if (!a) break
      try { a.deposit(want - deposited) } catch (e) {
        try { console.error('[Engrave] 은행 입금 예외 (델타로 검증): ' + e) } catch (eLog) {}
      }
      var after = balanceOf(player)
      if (!after.ok) break
      var gained = after.balance - before.balance
      if (gained > 0) deposited += gained
      else break
    }
    if (deposited > want) deposited = want
    return { ok: deposited === want, deposited: deposited }
  }

  // ── 경험치 델타 검증 ──
  function xpLevelOf(player) {
    try {
      var v = Math.floor(Number(player.experienceLevel))
      return isNaN(v) ? null : v
    } catch (e) { return null }
  }

  function deductXpExact(player, levels) {
    var need = Math.floor(Number(levels) || 0)
    if (need <= 0) return { ok: true, paid: 0 }
    var before = xpLevelOf(player)
    if (before === null || before < need) return { ok: false, paid: 0 }
    try { player.giveExperienceLevels(-need) } catch (e) {
      try { console.error('[Engrave] 경험치 차감 예외 (델타로 검증): ' + e) } catch (eLog) {}
    }
    var after = xpLevelOf(player)
    if (after === null) return { ok: false, paid: 0, unknown: true }
    var paid = before - after
    if (paid === need) return { ok: true, paid: paid }
    return { ok: false, paid: paid > 0 ? paid : 0 }
  }

  function refundXpExact(player, levels) {
    var want = Math.floor(Number(levels) || 0)
    if (want <= 0) return { ok: true, given: 0 }
    var given = 0
    for (var attempt = 0; attempt < 3 && given < want; attempt++) {
      var before = xpLevelOf(player)
      if (before === null) break
      try { player.giveExperienceLevels(want - given) } catch (e) {}
      var after = xpLevelOf(player)
      if (after === null) break
      var gained = after - before
      if (gained > 0) given += gained
      else break
    }
    if (given > want) given = want
    return { ok: given === want, given: given }
  }

  // ── 미지급 환불 보관 (persistentData) — 형식 bank|금액;xp|레벨;아이템id|개수 ──
  var PENDING_MEM = {}

  function pendingParse(text) {
    var out = []
    var parts = String(text || '').split(';')
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i] || '').trim()
      if (!p) continue
      var bar = p.lastIndexOf('|')
      if (bar <= 0) continue
      var n = Math.floor(Number(p.substring(bar + 1)))
      if (isNaN(n) || n <= 0) continue
      out.push({ kind: p.substring(0, bar), n: n })
    }
    return out
  }

  function pendingText(entries) {
    var parts = []
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].n > 0) parts.push(entries[i].kind + '|' + Math.floor(entries[i].n))
    }
    return parts.join(';')
  }

  function pendingMerge(a, b) {
    var map = {}
    var order = []
    var all = (a || []).concat(b || [])
    for (var i = 0; i < all.length; i++) {
      if (!map[all[i].kind]) { map[all[i].kind] = 0; order.push(all[i].kind) }
      map[all[i].kind] += Math.floor(all[i].n)
    }
    var out = []
    for (var j = 0; j < order.length; j++) out.push({ kind: order[j], n: map[order[j]] })
    return out
  }

  function pendingRead(player) {
    try {
      var pd = player.persistentData
      if (!pd || typeof pd.getString !== 'function') return null
      return pendingParse(pd.getString(PENDING_KEY))
    } catch (e) { return null }
  }

  function pendingWrite(player, entries) {
    var text = pendingText(entries)
    try {
      var pd = player.persistentData
      if (!pd || typeof pd.putString !== 'function') return false
      pd.putString(PENDING_KEY, text)
      return String(pd.getString(PENDING_KEY) || '') === text
    } catch (e) { return false }
  }

  function savePending(player, entries) {
    var clean = pendingMerge(entries, [])
    if (!clean.length) return true
    var cur = pendingRead(player)
    if (cur !== null && pendingWrite(player, pendingMerge(cur, clean))) return true
    var u = uuidOf(player)
    if (u) {
      PENDING_MEM[u] = pendingMerge(PENDING_MEM[u] || [], clean)
      try { console.error('[Engrave] 미지급 환불을 persistentData 에 쓰지 못해 메모리에 보관 uuid=' + u + ' ' + pendingText(clean)) } catch (e) {}
      return true
    }
    try { console.error('[Engrave] 미지급 환불 보관 실패 ' + pendingText(clean)) } catch (e2) {}
    return false
  }

  // 먼저 비우고(claim) 지급해 이중 지급을 막는다.
  function deliverPending(player) {
    var u = uuidOf(player)
    if (!u) return 0
    var stored = pendingRead(player)
    var entries = pendingMerge(stored || [], PENDING_MEM[u] || [])
    if (!entries.length) return 0
    if (stored !== null && stored.length && !pendingWrite(player, [])) return 0
    delete PENDING_MEM[u]
    var remain = []
    var itemBacks = []
    var itemBackTotal = 0
    var delivered = 0
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i]
      var got = 0
      if (e.kind === 'bank') got = depositBankExact(player, e.n).deposited
      else if (e.kind === 'xp') got = refundXpExact(player, e.n).given
      else got = giveExact(player, e.kind, e.n).given
      delivered += got
      if (got < e.n) {
        remain.push({ kind: e.kind, n: e.n - got })
        if (e.kind !== 'bank' && e.kind !== 'xp') {
          itemBacks.push({ id: String(e.kind), count: e.n - got })
          itemBackTotal += (e.n - got)
        }
      }
    }
    // 옛 보관분 중 인벤토리 초과 아이템은 우편함으로 이관한다
    if (itemBacks.length > 0) {
      var mailRes = sendOverflowMail(player, itemBacks, '각인 환불',
        '보관 중이던 각인 재료 환불입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다.\n총 ' + itemBackTotal + '개\n/우편함 에서 받아 주세요.', '')
      if (mailRes && mailRes.ok) {
        var stillRemain = []
        for (var sr = 0; sr < remain.length; sr++) {
          if (remain[sr].kind === 'bank' || remain[sr].kind === 'xp') stillRemain.push(remain[sr])
        }
        remain = stillRemain
        delivered += itemBackTotal
        try { tell(player, '[각인] 인벤토리가 가득 차 환불 아이템 ' + itemBackTotal + '개를 우편함으로 보냈습니다. (/우편함)') } catch (eMail) {}
      }
    }
    if (remain.length) savePending(player, remain)
    if (delivered > 0) {
      var c = core()
      if (c) { try { c.syncInv(player) } catch (eSync) {} }
      tell(player, '[각인] 보관 중이던 환불을 지급했습니다.')
    }
    return delivered
  }

  // ── 인벤토리 초과분 → 우편함 (/우편함) ─────────────────────────
  function overflowMailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  // 반환: 우편 API 결과({ok, ...}). ok 일 때만 우편함 저장이 확정된 것
  function sendOverflowMail(player, items, title, body, idemKey) {
    if (!items || items.length === 0) return { ok: true, duplicate: true }
    var api = overflowMailApi()
    if (!api) return { ok: false, code: 'no_mail', why: '우편함 시스템을 찾지 못했습니다.' }
    var srv = serverOf(player)
    if (!srv) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var name = ''
    try { name = String(player.getName().getString()) } catch (eN) {}
    if (!name) { try { name = String(player.username || '') } catch (eN2) {} }
    var res = null
    try {
      res = api.sendOverflow(srv, {
        toUuid: uuidOf(player), toName: name, fromLabel: '각인',
        title: title, body: body, items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    return res || { ok: false, code: 'error', why: '우편 발송 중 오류가 났습니다.' }
  }

  // ── 결제 원장 — 검증된 차감만 기록, 그만큼만 환불 (멱등) ──
  function newLedger() {
    return { bank: 0, ingots: 0, crystal: 0, crystalSub: 0, xp: 0, settled: false }
  }

  function ledgerEntries(ledger) {
    var out = []
    if (ledger.bank > 0) out.push({ kind: 'bank', n: ledger.bank })
    if (ledger.xp > 0) out.push({ kind: 'xp', n: ledger.xp })
    if (ledger.ingots > 0) out.push({ kind: F.SUB_GOLD_ID, n: ledger.ingots })
    if (ledger.crystal > 0) out.push({ kind: F.ITEM_CRYSTAL, n: ledger.crystal })
    if (ledger.crystalSub > 0) out.push({ kind: F.SUB_CRYSTAL_ID, n: ledger.crystalSub })
    return out
  }

  function refundLedger(player, ledger) {
    if (!ledger || ledger.settled) return true
    var entries = ledgerEntries(ledger)
    if (!entries.length) { ledger.settled = true; return true }
    var remain = []
    var itemBacks = []
    var itemBackTotal = 0
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i]
      var got = 0
      if (e.kind === 'bank') got = depositBankExact(player, e.n).deposited
      else if (e.kind === 'xp') got = refundXpExact(player, e.n).given
      else got = giveExact(player, e.kind, e.n).given
      if (got < e.n) {
        remain.push({ kind: e.kind, n: e.n - got })
        if (e.kind !== 'bank' && e.kind !== 'xp') {
          itemBacks.push({ id: String(e.kind), count: e.n - got })
          itemBackTotal += (e.n - got)
        }
      }
    }
    ledger.bank = 0; ledger.ingots = 0; ledger.crystal = 0; ledger.crystalSub = 0; ledger.xp = 0
    ledger.settled = true
    // 인벤토리가 가득 차 못 돌려준 아이템은 우편함으로 보낸다
    if (itemBacks.length > 0) {
      var mailRes = sendOverflowMail(player, itemBacks, '각인 환불',
        '인벤토리가 가득 차 우편함으로 보낸 각인 재료 환불입니다.\n총 ' + itemBackTotal + '개\n/우편함 에서 받아 주세요.', '')
      if (mailRes && mailRes.ok) {
        var stillRemain = []
        for (var sr = 0; sr < remain.length; sr++) {
          if (remain[sr].kind === 'bank' || remain[sr].kind === 'xp') stillRemain.push(remain[sr])
        }
        remain = stillRemain
        try { tell(player, '[각인] 인벤토리가 가득 차 환불 아이템 ' + itemBackTotal + '개를 우편함으로 보냈습니다. (/우편함)') } catch (eMail) {}
      }
    }
    if (remain.length) {
      savePending(player, remain)
      tell(player, '[각인] 환불 일부를 지금 지급하지 못해 보관했습니다. 인벤토리를 비우고 창을 다시 열면 지급됩니다.')
      try { console.error('[Engrave] 환불 일부 보관 uuid=' + uuidOf(player) + ' ' + pendingText(remain)) } catch (e) {}
    }
    var c = core()
    if (c) { try { c.syncInv(player) } catch (eSync) {} }
    return remain.length === 0
  }

  // ── 각인 칸 정리: 레벨 상한 · 중복 · 상호배타 ──
  var EXCLUSIVE_GROUPS = [
    ['minecraft:sharpness', 'minecraft:smite', 'minecraft:bane_of_arthropods'],
    ['minecraft:silk_touch', 'minecraft:fortune'],
    ['minecraft:protection', 'minecraft:fire_protection', 'minecraft:blast_protection', 'minecraft:projectile_protection'],
    ['minecraft:depth_strider', 'minecraft:frost_walker'],
    ['minecraft:riptide', 'minecraft:loyalty'],
    ['minecraft:riptide', 'minecraft:channeling'],
    ['minecraft:multishot', 'minecraft:piercing'],
    ['minecraft:density', 'minecraft:breach', 'minecraft:wind_burst'],
    ['minecraft:infinity', 'minecraft:mending']
  ]

  function exclusiveMates(id) {
    var key = S.normEnchId(id)
    var out = []
    for (var i = 0; i < EXCLUSIVE_GROUPS.length; i++) {
      var g = EXCLUSIVE_GROUPS[i]
      if (g.indexOf(key) < 0) continue
      for (var j = 0; j < g.length; j++) {
        if (g[j] !== key && out.indexOf(g[j]) < 0) out.push(g[j])
      }
    }
    return out
  }

  function conflictsWithAny(id, ids) {
    var mates = exclusiveMates(id)
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] === S.normEnchId(id)) return true
      if (mates.indexOf(ids[i]) >= 0) return true
    }
    return false
  }

  // 레벨 상한 = 등급 최대 · 표 최대 · 레지스트리 최대 중 최소.
  // 레지스트리에 없는 인첸트는 missing 으로 표시한다 (지우지 않고 중단해 데이터 보존).
  function sanitizeSlots(player, grade, slots) {
    var c = core()
    var out = S.emptySlots()
    var allowed = S.gradeSlots(grade)
    var gradeCap = S.gradeMaxLv(grade)
    var keptIds = []
    var changed = false
    var missing = []
    var arr = slots || []
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      var e = arr[i]
      if (!e || !e.id) continue
      if (i >= allowed) { changed = true; continue }
      var id = S.normEnchId(e.id)
      if (!S.enchInfo(id) || (S.isBlockedEnchant && S.isBlockedEnchant(id))) { changed = true; continue }
      var regMax = 0
      if (c && typeof c.enchantMaxLevelOf === 'function') {
        try { regMax = Math.floor(Number(c.enchantMaxLevelOf(player, id))) } catch (eMax) { regMax = 0 }
      }
      if (!(regMax > 0)) { missing.push(id); continue }
      if (conflictsWithAny(id, keptIds)) { changed = true; continue }
      var cap = Math.min(gradeCap, S.enchTableMax(id), regMax)
      if (cap < 1) { changed = true; continue }
      var lv = S.clampInt(e.lv, 1, cap)
      if (lv !== Math.floor(Number(e.lv))) changed = true
      out[i] = { id: id, lv: lv }
      keptIds.push(id)
    }
    return { slots: out, changed: changed, missing: missing, keptIds: keptIds }
  }

  function slotsEqual(a, b) {
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      var x = a && a[i] ? a[i] : null
      var y = b && b[i] ? b[i] : null
      if (!x && !y) continue
      if (!x || !y) return false
      if (S.normEnchId(x.id) !== S.normEnchId(y.id)) return false
      if (Math.floor(Number(x.lv)) !== Math.floor(Number(y.lv))) return false
    }
    return true
  }

  // 원하는 인첸트 컴포넌트: 정리된 칸 + 표에 없는(모드) 인첸트만 보존.
  // 표에 있는 인첸트 중 칸에 없는 것(비운 칸 잔존·수선)은 제거 대상이다.
  function desiredEnchantMap(player, stack, cleanSlots) {
    var c = core()
    var cur = {}
    try { cur = c.readEnchantLevels(stack) || {} } catch (e) { cur = {} }
    var want = {}
    for (var k in cur) {
      if (!cur.hasOwnProperty(k)) continue
      var id = S.normEnchId(k)
      if (!id) continue
      if (S.enchInfo(id)) continue
      if (S.isBlockedEnchant && S.isBlockedEnchant(id)) continue
      want[id] = S.clampInt(cur[k], 1, 99)
    }
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      var e = cleanSlots[i]
      if (e && e.id) want[S.normEnchId(e.id)] = Math.floor(Number(e.lv))
    }
    return want
  }

  function enchantMapsEqual(a, b) {
    var ka = []
    var kb = []
    var k = ''
    for (k in a) { if (a.hasOwnProperty(k)) ka.push(k) }
    for (k in b) { if (b.hasOwnProperty(k)) kb.push(k) }
    if (ka.length !== kb.length) return false
    for (var i = 0; i < ka.length; i++) {
      if (Math.floor(Number(a[ka[i]])) !== Math.floor(Number(b[ka[i]]))) return false
    }
    return true
  }

  // ── custom_data 쓰기 (전 필드 검증 + 원래 값 복구) ──
  var JCLS = { compound: null, customData: null, components: null }
  function javaCls() {
    if (!JCLS.compound) { try { JCLS.compound = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e) { JCLS.compound = null } }
    if (!JCLS.customData) { try { JCLS.customData = Java.loadClass('net.minecraft.world.item.component.CustomData') } catch (e1) { JCLS.customData = null } }
    if (!JCLS.components) { try { JCLS.components = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e2) { JCLS.components = null } }
    return JCLS
  }

  var SLOT_KEYS = [F.KEY_SEAL1, F.KEY_SEAL2, F.KEY_SEAL3, F.KEY_SEAL4, F.KEY_SEAL5, F.KEY_SEAL6]

  function tagCopyOf(stack) {
    var j = javaCls()
    if (j.components) {
      try {
        var cd = stack.get(j.components.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') return cd.copyTag()
          if (cd.tag) return cd.tag
        }
        return null
      } catch (e) {}
    }
    try {
      var t = stack.nbt
      if (t) return typeof t.copy === 'function' ? t.copy() : t
    } catch (e2) {}
    return null
  }

  function hasCustomData(stack) {
    var j = javaCls()
    if (j.components) {
      try { return !!stack.has(j.components.CUSTOM_DATA) } catch (e) {}
    }
    return !!tagCopyOf(stack)
  }

  function stateMatches(stack, enh, lock, grade, slots) {
    var c = core()
    if (!c) return false
    var st = null
    try { st = c.stateOf(stack) } catch (e) { return false }
    if (!st) return false
    if (Math.floor(Number(st.enh)) !== S.clampInt(enh, 0, F.MAX_ENH)) return false
    if (!!st.lock !== !!lock) return false
    if (S.gradeIdOf(st.grade) !== S.gradeIdOf(grade)) return false
    return slotsEqual(st.slots, slots)
  }

  // tag 를 스택에 쓰고 전 필드 되읽기 검증. 실패하면 false (호출측이 원래 tag 복구)
  function writeTagVerified(stack, tag, enh, lock, grade, slots) {
    var j = javaCls()
    if (j.components && j.customData) {
      try {
        stack.set(j.components.CUSTOM_DATA, j.customData.of(tag))
        if (stateMatches(stack, enh, lock, grade, slots)) return true
      } catch (e) {}
    }
    try {
      stack.set('minecraft:custom_data', tag)
      if (stateMatches(stack, enh, lock, grade, slots)) return true
    } catch (e2) {}
    try {
      stack.nbt = tag
      if (stateMatches(stack, enh, lock, grade, slots)) return true
    } catch (e3) {}
    return false
  }

  function restoreCustom(stack, origTag, hadCustom, origState) {
    if (hadCustom && origTag) {
      var copy = origTag
      try { if (typeof origTag.copy === 'function') copy = origTag.copy() } catch (e) {}
      return writeTagVerified(stack, copy, origState.enh, origState.lock, origState.grade, origState.slots)
    }
    var j = javaCls()
    if (j.components) {
      try { stack.remove(j.components.CUSTOM_DATA) } catch (e2) {}
    }
    return !hasCustomData(stack)
  }

  // 칸 목록을 custom_data + 인첸트 컴포넌트에 함께 저장한다.
  // 어느 단계든 실패하면 원래 custom_data/인첸트로 되돌리고 false.
  // (ForgeCore.commitState 는 쓰지 않는다 — 재조립(rebuild)이 다른 컴포넌트를
  //  잃을 수 있고, 검증이 강화 수치 하나뿐이라서다.)
  function commitEngrave(player, stack, state, cleanSlots) {
    var c = core()
    if (!c || !stack || isEmptyStack(stack)) return false
    if (stackCountOf(stack) !== 1) return false
    var j = javaCls()
    if (!j.compound) return false
    var origTag = tagCopyOf(stack)
    var hadCustom = hasCustomData(stack)
    if (hadCustom && !origTag) return false // 다른 custom_data 키를 잃지 않게 중단
    if (origTag && typeof origTag.copy !== 'function') return false
    var origEnch = {}
    try { origEnch = c.readEnchantLevels(stack) || {} } catch (e) { origEnch = {} }
    var want = desiredEnchantMap(player, stack, cleanSlots)

    var tag = null
    if (origTag) {
      try { tag = typeof origTag.copy === 'function' ? origTag.copy() : origTag } catch (e2) { tag = null }
    }
    if (!tag) {
      try { tag = new j.compound() } catch (e3) { return false }
    }
    try {
      tag.putInt(F.KEY_ENH, S.clampInt(state.enh, 0, F.MAX_ENH))
      tag.putInt(F.KEY_LOCK, state.lock ? 1 : 0)
      tag.putString(F.KEY_GRADE, S.gradeIdOf(state.grade))
      for (var i = 0; i < F.MAX_SLOTS; i++) {
        tag.putString(SLOT_KEYS[i], S.slotText(cleanSlots[i]))
      }
    } catch (e4) { return false }

    if (!writeTagVerified(stack, tag, state.enh, state.lock, state.grade, cleanSlots)) {
      restoreCustom(stack, origTag, hadCustom, state)
      return false
    }
    var enchOk = false
    try { enchOk = !!c.writeEnchantLevels(player, stack, want) } catch (e5) { enchOk = false }
    if (enchOk) {
      var after = {}
      try { after = c.readEnchantLevels(stack) || {} } catch (e6) { after = {} }
      enchOk = enchantMapsEqual(after, want)
    }
    if (!enchOk) {
      restoreCustom(stack, origTag, hadCustom, state)
      try { c.writeEnchantLevels(player, stack, origEnch) } catch (e7) {}
      try { console.error('[Engrave] 인첸트 컴포넌트 저장 실패 — 원래 상태로 복구 시도 uuid=' + uuidOf(player)) } catch (eLog) {}
      return false
    }
    return stateMatches(stack, state.enh, state.lock, state.grade, cleanSlots)
  }

  function isManagedStack(stack, state) {
    var ct = componentTextOf(stack)
    if (ct.indexOf(F.KEY_ENH) >= 0 || ct.indexOf(F.KEY_GRADE) >= 0 ||
        ct.indexOf(F.KEY_SEAL1) >= 0 || ct.indexOf(F.KEY_LOCK) >= 0) return true
    if (!state) return false
    if (state.grade !== S.GRADE_UNID || state.enh > 0 || state.lock) return true
    for (var i = 0; i < F.MAX_SLOTS; i++) { if (state.slots[i]) return true }
    return false
  }

  // 인벤토리 전체 동기화: 칸 ↔ 컴포넌트 일치, 잔존/수선/상한 초과/상호배타 정리.
  // 관리 대상이 아닌 아이템은 수선만 제거하고 나머지는 건드리지 않는다.
  // 쓰기 실패 시 원래 상태로 되돌리고 failed 로 센다 (다음 기회에 재시도 가능).
  function syncEnchantsOwn(player) {
    var out = { seen: 0, fixed: 0, failed: 0 }
    var c = core()
    var inv = invOf(player)
    if (!c || !inv) return out
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      if (stackIdOf(st) === 'minecraft:enchanted_book') continue
      var state = null
      try { state = c.stateOf(st) } catch (e2) { continue }
      var curEnch = {}
      try { curEnch = c.readEnchantLevels(st) || {} } catch (e3) { curEnch = {} }
      var hasBlocked = false
      for (var k in curEnch) {
        if (curEnch.hasOwnProperty(k) && S.isBlockedEnchant && S.isBlockedEnchant(k)) hasBlocked = true
      }
      var managed = isManagedStack(st, state)
      if (!managed && !hasBlocked) continue
      out.seen++
      if (stackCountOf(st) !== 1) {
        // 겹친 스택은 통째로 고치지 않는다 (복제 방지) — 각인 실행도 거부된다
        if (hasBlocked) out.failed++
        continue
      }
      if (!managed) {
        var wantB = {}
        for (var k2 in curEnch) {
          if (!curEnch.hasOwnProperty(k2)) continue
          if (S.isBlockedEnchant && S.isBlockedEnchant(k2)) continue
          wantB[S.normEnchId(k2)] = S.clampInt(curEnch[k2], 1, 99)
        }
        var okB = false
        try { okB = !!c.writeEnchantLevels(player, st, wantB) } catch (e4) { okB = false }
        if (okB) {
          var afterB = {}
          try { afterB = c.readEnchantLevels(st) || {} } catch (e5) { afterB = {} }
          okB = enchantMapsEqual(afterB, wantB)
        }
        if (okB) out.fixed++
        else {
          try { c.writeEnchantLevels(player, st, curEnch) } catch (e6) {}
          out.failed++
        }
        continue
      }
      // 마이그레이션 보존: 등급이 없는데 각인 칸이 있거나, 표에 없는 옛 각인이면
      // 지우지 않고 실패로 남긴다 (관리자가 확인 후 처리)
      var rawTag = tagCopyOf(st)
      var rawIssue = false
      if (rawTag) {
        for (var ri = 0; ri < SLOT_KEYS.length; ri++) {
          var rawText = ''
          try { rawText = String(rawTag.getString(SLOT_KEYS[ri]) || '') } catch (eRaw) {}
          if (!rawText) continue
          var rawEntry = S.parseSlotText(rawText)
          if (state.grade === S.GRADE_UNID) rawIssue = true
          if (rawEntry && !S.enchInfo(rawEntry.id)) rawIssue = true
        }
      }
      if (rawIssue) { out.failed++; continue }
      var clean = sanitizeSlots(player, state.grade, state.slots)
      if (clean.missing.length) { out.failed++; continue } // 레지스트리에 없으면 지우지 않고 보존
      var want = desiredEnchantMap(player, st, clean.slots)
      var needWrite = clean.changed || !slotsEqual(clean.slots, state.slots) || !enchantMapsEqual(curEnch, want)
      if (!needWrite) continue
      if (commitEngrave(player, st, state, clean.slots)) out.fixed++
      else out.failed++
    }
    if (out.fixed > 0 || out.failed > 0) {
      try { c.syncInv(player) } catch (e7) {}
      try {
        console.info('[Engrave] 동기화 uuid=' + uuidOf(player) + ' 확인 ' + out.seen + ' 복구 ' + out.fixed + ' 실패 ' + out.failed)
      } catch (eLog) {}
    }
    return out
  }

  // ── 창 열기/새로고침 ──
  function sendEngrave(player, session, msg, res) {
    var c = core()
    if (!c || !player || !session) return
    deliverPending(player)
    var sync = syncEnchantsOwn(player)
    var list = []
    try { list = c.listEquipment(player) || [] } catch (e) { list = [] }
    // 표시용 칸도 상한/상호배타 정리된 값으로 보낸다
    for (var i = 0; i < list.length; i++) {
      var clean = sanitizeSlots(player, list[i].grade, list[i].slots)
      if (!clean.missing.length) list[i].slots = clean.slots
    }
    var bal = balanceOf(player)
    var ingots = countIdExact(player, F.SUB_GOLD_ID)
    var xp = xpLevelOf(player)
    var note = String(msg || '')
    if (sync.failed > 0 && !note) note = '일부 장비의 각인 동기화에 실패했습니다. 관리자에게 알려 주세요.'
    var data = {
      itemsText: S.encodeItems(list),
      crystals: countIdExact(player, F.ITEM_CRYSTAL),
      crystalSub: countIdExact(player, F.SUB_CRYSTAL_ID),
      crystalNeed: F.ENGRAVE_CRYSTAL,
      xp: xp === null ? -1 : xp,
      xpNeed: F.ENGRAVE_XP,
      gold: bal.ok ? bal.balance : -1,
      goldIngots: ingots,
      goldTotal: (bal.ok ? bal.balance : 0) + ingots * F.SUB_GOLD_VALUE,
      clearNeed: CLEAR_GOLD,
      hasBlock: session.kind === 'table' ? 1 : 0,
      blockX: session.kind === 'table' ? Math.floor(session.x) : 0,
      blockY: session.kind === 'table' ? Math.floor(session.y) : 0,
      blockZ: session.kind === 'table' ? Math.floor(session.z) : 0,
      freeAdmin: adminFreeOf(player, session) ? 1 : 0,
      win: session.win,
      outcome: res ? String(res.outcome || '') : '',
      grade: res ? String(res.grade || '') : '',
      slot: res ? Number(res.slot || 0) : 0,
      enchId: res ? String(res.enchId || '') : '',
      enchName: res ? String(res.enchName || '') : '',
      enchLv: res ? Number(res.enchLv || 0) : 0,
      msg: note
    }
    player.sendData('engrave:open', data)
  }

  // 일반 창 (/각인 · 마법부여대) — OP여도 재료 필요, 무료 세션 전부 해제
  function openEngrave(player, kind, anchor) {
    var c = core()
    if (!c || !player) return
    if (!uuidOf(player)) { tell(player, '[각인] 플레이어 정보를 확인하지 못했습니다. 다시 접속해 주세요.'); return }
    try { c.clearAllAdminSessions(player) } catch (e) {}
    clearSession(player)
    if (blockIfMaintenance(player, '각인')) return
    var session = createSession(player, kind, anchor)
    if (!session) return
    sendEngrave(player, session, '')
  }

  // 관리자 무료 창 — /각인 관리(OP) 에서만
  function openAdminEngrave(player) {
    var c = core()
    if (!c || !player) return
    if (!uuidOf(player)) { tell(player, '[각인] 플레이어 정보를 확인하지 못했습니다.'); return }
    try { c.clearAllAdminSessions(player) } catch (e) {}
    clearSession(player)
    if (blockIfMaintenance(player, '각인')) return
    try { c.setEngraveAdminSession(player) } catch (e2) {}
    try { c.clearLastBlock(player) } catch (e3) {}
    var session = createSession(player, 'admin', null)
    if (!session) {
      try { c.clearEngraveAdminSession(player) } catch (e4) {}
      return
    }
    sendEngrave(player, session, '관리자 무료 각인 창입니다 — 이 창에서만 재료·경험치 없이 각인합니다.')
  }

  function rndBig() {
    try { return Math.floor(Math.random() * 1000000) } catch (e) { return 0 }
  }

  // 패킷 공통 검증. 실패하면 null (창 번호를 모르는 요청에는 창을 다시 보내지 않는다)
  function packetSession(player, win, action) {
    if (!uuidOf(player)) return null
    if (blockIfMaintenance(player, '각인')) return null
    var session = sessionOf(player, win)
    if (!session) {
      tell(player, '[각인] 창 세션이 만료됐습니다. 마법부여대에서 다시 열어 주세요.')
      try { player.sendData('engrave:force_close', {}) } catch (e) {}
      return null
    }
    if (!tableAnchorOk(player, session)) {
      sendEngrave(player, session, '마법부여대 근처에서만 각인할 수 있습니다. 가까이 가서 다시 시도해 주세요.')
      return null
    }
    if (session.kind === 'admin' && !adminFreeOf(player, session)) {
      clearSession(player)
      var c = core()
      if (c) { try { c.clearEngraveAdminSession(player) } catch (e2) {} }
      tell(player, '[각인] 관리자 무료 세션이 풀렸습니다. /각인 관리 로 다시 열어 주세요.')
      try { player.sendData('engrave:force_close', {}) } catch (e3) {}
      return null
    }
    touchSession(session)
    return session
  }

  function parseTarget(player, key, slot, expectId) {
    var c = core()
    var m = String(key || '').match(/^inv:([0-9]+)$/)
    if (!m) return { error: '장비를 찾지 못했습니다.' }
    var idx = parseInt(m[1], 10)
    if (idx < 0 || idx >= INV_SIZE) return { error: '장비를 찾지 못했습니다.' }
    var slotNum = Number(slot)
    if (isNaN(slotNum) || Math.floor(slotNum) !== slotNum || slotNum < 0 || slotNum >= F.MAX_SLOTS) {
      return { error: '각인 칸을 다시 골라 주세요.' }
    }
    var stack = null
    try { stack = c.stackAt(player, key) } catch (e) { stack = null }
    if (!stack) return { error: '장비를 찾지 못했습니다.' }
    if (!expectId || stackIdOf(stack) !== String(expectId)) {
      return { error: '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.' }
    }
    if (stackCountOf(stack) !== 1) {
      return { error: '겹쳐 있는 장비는 각인할 수 없습니다. 1개만 따로 두고 시도해 주세요.' }
    }
    if (stackIdOf(stack) === 'minecraft:enchanted_book') return { error: '각인할 수 없는 아이템입니다.' }
    var state = null
    try { state = c.stateOf(stack) } catch (e2) { state = null }
    if (!state) return { error: '장비 정보를 읽지 못했습니다.' }
    if (state.lock) return { error: '잠긴 장비입니다.' }
    return { stack: stack, state: state, slot: slotNum, key: key }
  }

  // 과금 직후 장비가 그대로인지 재확인
  function targetUnchanged(player, target, cleanSlots) {
    var c = core()
    var stack = null
    try { stack = c.stackAt(player, target.key) } catch (e) { stack = null }
    if (!stack || stackIdOf(stack) !== target.state.itemId || stackCountOf(stack) !== 1) return false
    var state = null
    try { state = c.stateOf(stack) } catch (e2) { return false }
    if (!state) return false
    if (state.enh !== target.state.enh || !!state.lock !== !!target.state.lock) return false
    if (S.gradeIdOf(state.grade) !== S.gradeIdOf(target.state.grade)) return false
    // 정리 전 칸과 같거나, 동기화로 이미 정리된 칸과 같으면 된다
    return slotsEqual(state.slots, target.state.slots) || slotsEqual(state.slots, cleanSlots)
  }

  // ── 랜덤 각인 ──
  function runRoll(player, session, key, slot, expectId) {
    var c = core()
    var auditBalBefore = auditBalance(player)
    var ledger = newLedger()
    var committed = false
    try {
      var target = parseTarget(player, key, slot, expectId)
      if (target.error) { sendEngrave(player, session, target.error); return }
      var state = target.state
      var grade = state.grade
      var allowed = S.gradeSlots(grade)
      if (grade === S.GRADE_UNID) { sendEngrave(player, session, '감정하지 않은 장비입니다. 숫돌에서 먼저 감정해 주세요.'); return }
      if (allowed <= 0) { sendEngrave(player, session, S.gradeTag(grade) + ' 등급은 각인 칸이 없습니다. 다시 감정해 등급을 올려 주세요.'); return }
      if (target.slot >= allowed) { sendEngrave(player, session, '이 등급에서 쓸 수 있는 칸은 ' + allowed + '칸입니다.'); return }
      var kind = S.itemKindOf(state.itemId)
      if (!kind) { sendEngrave(player, session, '각인할 수 없는 아이템입니다.'); return }

      var clean = sanitizeSlots(player, grade, state.slots)
      if (clean.missing.length) {
        sendEngrave(player, session, '기존 각인 정보를 확인하지 못해 중단했습니다. 관리자에게 알려 주세요.')
        return
      }
      if (clean.slots[target.slot]) {
        sendEngrave(player, session, '이미 각인이 있는 칸입니다 — 바꾸려면 먼저 [칸 비우기](' + S.goldText(CLEAR_GOLD) + '원)로 비워 주세요.')
        return
      }

      // 후보 제외: 다른 칸 + 상호배타 짝 + 컴포넌트에 남은 표 인첸트와 그 짝
      var exclude = []
      var i = 0
      for (i = 0; i < clean.keptIds.length; i++) exclude.push(clean.keptIds[i])
      var curEnch = {}
      try { curEnch = c.readEnchantLevels(target.stack) || {} } catch (e) { curEnch = {} }
      for (var k in curEnch) {
        if (curEnch.hasOwnProperty(k) && S.enchInfo(k) && exclude.indexOf(S.normEnchId(k)) < 0) {
          exclude.push(S.normEnchId(k))
        }
      }
      var baseExclude = exclude.slice()
      for (i = 0; i < baseExclude.length; i++) {
        var mates = exclusiveMates(baseExclude[i])
        for (var j = 0; j < mates.length; j++) {
          if (exclude.indexOf(mates[j]) < 0) exclude.push(mates[j])
        }
      }
      var pick = S.rollEnchant(kind, grade, exclude, rndBig(), rndBig(), function (id) {
        return c.enchantMaxLevelOf(player, id)
      })
      if (!pick) { sendEngrave(player, session, '붙일 수 있는 마법부여를 찾지 못했습니다. (칸을 비우고 다시 시도해 주세요)'); return }
      var pickCap = Math.min(S.gradeMaxLv(grade), S.enchTableMax(pick.id),
        Math.floor(Number(c.enchantMaxLevelOf(player, pick.id))) || 0)
      if (pickCap < 1 || pick.lv < 1 || pick.lv > pickCap || conflictsWithAny(pick.id, clean.keptIds)) {
        sendEngrave(player, session, '각인 후보를 확인하지 못해 중단했습니다. 다시 시도해 주세요.')
        return
      }

      var adminFree = adminFreeOf(player, session)
      if (!adminFree) {
        var needCrystal = Math.floor(Number(F.ENGRAVE_CRYSTAL)) || 1
        var needXp = Math.floor(Number(F.ENGRAVE_XP)) || 3
        var haveCrystal = countIdExact(player, F.ITEM_CRYSTAL)
        var haveSub = countIdExact(player, F.SUB_CRYSTAL_ID)
        var useCrystal = Math.min(haveCrystal, needCrystal)
        var useSub = (needCrystal - useCrystal) * F.SUB_CRYSTAL_N
        var xpNow = xpLevelOf(player)
        if (useSub > haveSub || xpNow === null || xpNow < needXp) {
          var lack = []
          if (useSub > haveSub) lack.push('마력 결정 ' + (needCrystal - useCrystal) + '개(자수정 조각 ' + useSub + '개)')
          if (xpNow === null || xpNow < needXp) lack.push('경험치 ' + needXp + '레벨')
          sendEngrave(player, session, '재료가 부족합니다: ' + lack.join(', '))
          return
        }
        if (useCrystal > 0) {
          var t1 = takeExact(player, F.ITEM_CRYSTAL, useCrystal)
          ledger.crystal += t1.taken
          if (!t1.ok) {
            refundLedger(player, ledger)
            sendEngrave(player, session, '재료를 꺼내지 못했습니다. (차감된 재료는 돌려드렸습니다)')
            return
          }
        }
        if (useSub > 0) {
          var t2 = takeExact(player, F.SUB_CRYSTAL_ID, useSub)
          ledger.crystalSub += t2.taken
          if (!t2.ok) {
            refundLedger(player, ledger)
            sendEngrave(player, session, '재료를 꺼내지 못했습니다. (차감된 재료는 돌려드렸습니다)')
            return
          }
        }
        var xpRes = deductXpExact(player, needXp)
        ledger.xp += xpRes.paid
        if (!xpRes.ok) {
          refundLedger(player, ledger)
          sendEngrave(player, session, xpRes.unknown
            ? '경험치 차감을 확인하지 못해 중단했습니다. 관리자에게 알려 주세요.'
            : '경험치를 차감하지 못해 중단했습니다. (재료는 돌려드렸습니다)')
          return
        }
        try { c.syncInv(player) } catch (eSync) {}
      }

      if (!targetUnchanged(player, target, clean.slots)) {
        refundLedger(player, ledger)
        sendEngrave(player, session, '장비가 바뀌어 각인을 중단했습니다.' + (adminFree ? '' : ' (재료·경험치는 돌려드렸습니다)'))
        return
      }
      var newSlots = S.emptySlots()
      for (i = 0; i < F.MAX_SLOTS; i++) newSlots[i] = clean.slots[i] || null
      newSlots[target.slot] = { id: pick.id, lv: pick.lv }
      var stackNow = c.stackAt(player, target.key)
      if (!commitEngrave(player, stackNow, state, newSlots)) {
        refundLedger(player, ledger)
        sendEngrave(player, session, '각인을 저장하지 못했습니다.' + (adminFree ? '' : ' (재료·경험치는 돌려드렸습니다)'))
        return
      }
      committed = true
      ledger.settled = true
      try { c.refreshPlayer(player) } catch (eRef) {}
      try { c.syncInv(player) } catch (eSync2) {}
      // 생활 '대장장이' — 각인을 마치면 숙련 +3 (Forge_Server_v9 의 lifeXp 경로)
      try { if (typeof c.lifeXp === 'function') c.lifeXp(player, 'blacksmith', 3) } catch (eLifeXp) {}
      auditLog({ kind: 'engrave_roll', player: auditName(player), uuid: uuidOf(player), counterparty: '각인',
        item: state.itemId, count: 1, amount: 0,
        balanceBefore: auditBalBefore, balanceAfter: auditBalance(player), ref: '',
        note: pick.id + ' Lv.' + pick.lv + ' · 마력결정 ' + ledger.crystal + '개 · 자수정조각 ' + ledger.crystalSub +
          '개 · 경험치 ' + ledger.xp + '레벨' + (adminFree ? ' · 관리자 무료' : '') })
      sendEngrave(player, session, '◆ 각인 완료 — ' + pick.name + ' ' + S.roman(pick.lv) + ' (Lv.' + pick.lv + ')' +
        (adminFree ? '  [관리자 무료]' : ''), {
        outcome: 'rolled', grade: grade, slot: target.slot,
        enchId: pick.id, enchName: pick.name, enchLv: pick.lv
      })
    } catch (err) {
      try { console.error('[Engrave] 각인 처리 예외 uuid=' + uuidOf(player) + ': ' + err) } catch (eLog) {}
      if (!committed) refundLedger(player, ledger)
      try { sendEngrave(player, session, '각인 중 오류가 발생했습니다.' + (committed ? '' : ' (차감된 재료·경험치는 돌려드렸습니다)')) } catch (eSend) {}
    }
  }

  // ── 칸 비우기 (10,000원) ──
  function runClear(player, session, key, slot, expectId) {
    var c = core()
    var auditBalBefore = auditBalance(player)
    var ledger = newLedger()
    var committed = false
    var changeBank = 0
    var changeIngots = 0
    try {
      var target = parseTarget(player, key, slot, expectId)
      if (target.error) { sendEngrave(player, session, target.error); return }
      var state = target.state
      var clean = sanitizeSlots(player, state.grade, state.slots)
      if (clean.missing.length) {
        sendEngrave(player, session, '기존 각인 정보를 확인하지 못해 중단했습니다. 관리자에게 알려 주세요.')
        return
      }
      var had = clean.slots[target.slot]
      if (!had) { sendEngrave(player, session, '비어 있는 칸입니다.'); return }

      var adminFree = adminFreeOf(player, session)
      if (!adminFree) {
        var bal = balanceOf(player)
        var bankPart = 0
        if (bal.ok && bankDeductUsable()) bankPart = Math.max(0, Math.min(bal.balance, CLEAR_GOLD))
        var rest = CLEAR_GOLD - bankPart
        var ingotsNeeded = Math.ceil(rest / F.SUB_GOLD_VALUE)
        var haveIngots = countIdExact(player, F.SUB_GOLD_ID)
        if (ingotsNeeded > haveIngots) {
          sendEngrave(player, session, '칸 비우기 비용이 부족합니다: ' + S.goldText(CLEAR_GOLD) + '원 필요 (은행 ' +
            (bal.ok ? S.goldText(bal.balance) : '확인 불가') + '원 + 금 주괴 ' + haveIngots + '개)')
          return
        }
        var overpay = bankPart + ingotsNeeded * F.SUB_GOLD_VALUE - CLEAR_GOLD
        changeIngots = Math.floor(overpay / F.SUB_GOLD_VALUE)
        changeBank = overpay - changeIngots * F.SUB_GOLD_VALUE
        if (bankPart > 0) {
          var dRes = deductBankExact(player, bankPart)
          ledger.bank += dRes.deducted
          if (!dRes.ok) {
            refundLedger(player, ledger)
            sendEngrave(player, session, dRes.unknown
              ? '은행 차감을 확인하지 못해 중단했습니다. 관리자에게 알려 주세요.'
              : '칸 비우기 비용을 내지 못했습니다. (차감된 금액은 돌려드렸습니다)')
            return
          }
        }
        if (ingotsNeeded > 0) {
          var tRes = takeExact(player, F.SUB_GOLD_ID, ingotsNeeded)
          ledger.ingots += tRes.taken
          if (!tRes.ok) {
            refundLedger(player, ledger)
            sendEngrave(player, session, '칸 비우기 비용을 내지 못했습니다. (차감된 금액·금 주괴는 돌려드렸습니다)')
            return
          }
        }
        try { c.syncInv(player) } catch (eSync) {}
      }

      if (!targetUnchanged(player, target, clean.slots)) {
        refundLedger(player, ledger)
        sendEngrave(player, session, '장비가 바뀌어 칸 비우기를 중단했습니다.' + (adminFree ? '' : ' (비용은 돌려드렸습니다)'))
        return
      }
      var newSlots = S.emptySlots()
      for (var i = 0; i < F.MAX_SLOTS; i++) newSlots[i] = clean.slots[i] || null
      newSlots[target.slot] = null
      var stackNow = c.stackAt(player, target.key)
      if (!commitEngrave(player, stackNow, state, newSlots)) {
        refundLedger(player, ledger)
        sendEngrave(player, session, '각인을 지우지 못했습니다.' + (adminFree ? '' : ' (비용은 돌려드렸습니다)'))
        return
      }
      committed = true
      ledger.settled = true
      // 금 주괴 거스름 — 정확히 10,000원만 받는다. 못 주면 미지급 환불로 보관.
      if (!adminFree && (changeBank > 0 || changeIngots > 0)) {
        var remainChange = []
        if (changeIngots > 0) {
          var g1 = giveExact(player, F.SUB_GOLD_ID, changeIngots)
          if (g1.given < changeIngots) {
            var chLeft = changeIngots - g1.given
            var chMail = sendOverflowMail(player, [{ id: String(F.SUB_GOLD_ID), count: chLeft }],
              '각인 거스름돈',
              '칸 비우기 거스름 금 주괴입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함)', '')
            if (chMail && chMail.ok) {
              try { tell(player, '[각인] 인벤토리가 가득 차 거스름 금 주괴 ' + chLeft + '개를 우편함으로 보냈습니다. (/우편함)') } catch (eCh) {}
            } else {
              remainChange.push({ kind: F.SUB_GOLD_ID, n: chLeft })
            }
          }
        }
        if (changeBank > 0) {
          var g2 = depositBankExact(player, changeBank)
          if (g2.deposited < changeBank) remainChange.push({ kind: 'bank', n: changeBank - g2.deposited })
        }
        if (remainChange.length) savePending(player, remainChange)
      }
      try { c.refreshPlayer(player) } catch (eRef) {}
      try { c.syncInv(player) } catch (eSync2) {}
      auditLog({ kind: 'engrave_clear', player: auditName(player), uuid: uuidOf(player), counterparty: '각인',
        item: state.itemId, count: 1, amount: adminFree ? 0 : -CLEAR_GOLD,
        balanceBefore: auditBalBefore, balanceAfter: auditBalance(player), ref: '',
        note: had.id + ' Lv.' + had.lv + ' 칸 비우기 · 은행 ' + ledger.bank + '원 · 금주괴 ' + ledger.ingots + '개' +
          (adminFree ? ' · 관리자 무료' : '') })
      sendEngrave(player, session, '칸을 비웠습니다 — ' + S.enchName(had.id) + ' ' + S.roman(had.lv) +
        (adminFree ? '  [관리자 무료]' : ('  [-' + S.goldText(CLEAR_GOLD) + '원]')), {
        outcome: 'cleared', grade: state.grade, slot: target.slot,
        enchId: had.id, enchName: S.enchName(had.id), enchLv: had.lv
      })
    } catch (err) {
      try { console.error('[Engrave] 칸 비우기 예외 uuid=' + uuidOf(player) + ': ' + err) } catch (eLog) {}
      if (!committed) refundLedger(player, ledger)
      try { sendEngrave(player, session, '칸 비우기 중 오류가 발생했습니다.' + (committed ? '' : ' (차감된 비용은 돌려드렸습니다)')) } catch (eSend) {}
    }
  }

  // ── 패킷 ──
  function guardedAction(player, win, action, fn) {
    var u = uuidOf(player)
    if (!u) return
    if (!cooldownOk(player, action, ACTION_COOLDOWN_MS)) return
    if (IN_PROGRESS[u]) return
    var session = packetSession(player, win, action)
    if (!session) return
    IN_PROGRESS[u] = true
    try { fn(session) } finally { delete IN_PROGRESS[u] }
  }

  NetworkEvents.dataReceived('engrave:refresh', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_refresh', () => {
      var player = event.player
      if (!cooldownOk(player, 'refresh', REFRESH_COOLDOWN_MS)) return
      var session = packetSession(player, c.nbtNum(event.data, 'win', 0), 'refresh')
      if (!session) return
      sendEngrave(player, session, '')
    })
  })

  NetworkEvents.dataReceived('engrave:close', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_close', () => {
      var player = event.player
      var win = c.nbtNum(event.data, 'win', 0)
      var session = sessionOf(player, win)
      if (!session) return // 옛 창의 닫힘 패킷이 새 세션을 지우지 않게
      clearSession(player)
      if (session.kind === 'admin') {
        try { c.clearEngraveAdminSession(player) } catch (e) {}
      }
    })
  })

  NetworkEvents.dataReceived('engrave:roll', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_roll', () => {
      guardedAction(event.player, c.nbtNum(event.data, 'win', 0), 'roll', function (session) {
        runRoll(event.player, session, c.nbtStr(event.data, 'key'),
          c.nbtNum(event.data, 'slot', -1), c.nbtStr(event.data, 'item'))
      })
    })
  })

  NetworkEvents.dataReceived('engrave:clear', event => {
    var c = core()
    if (!c) return
    c.safe('engrave_clear', () => {
      guardedAction(event.player, c.nbtNum(event.data, 'win', 0), 'clear', function (session) {
        runClear(event.player, session, c.nbtStr(event.data, 'key'),
          c.nbtNum(event.data, 'slot', -1), c.nbtStr(event.data, 'item'))
      })
    })
  })

  // 접속/종료 — 세션·계좌 캐시 정리, 미지급 환불 지급
  try {
    PlayerEvents.loggedIn(event => {
      var c = core()
      if (!c || !event.player) return
      c.safe('engrave_login', () => {
        clearSession(event.player)
        evictAccount(event.player)
        deliverPending(event.player)
      })
    })
    PlayerEvents.loggedOut(event => {
      var c = core()
      if (!c || !event.player) return
      c.safe('engrave_logout', () => {
        clearSession(event.player)
        evictAccount(event.player)
        var u = uuidOf(event.player)
        if (u) delete IN_PROGRESS[u]
      })
    })
  } catch (eLogin) {
    console.error('[Engrave] 접속 이벤트를 걸지 못했습니다: ' + eLogin)
  }

  // ── 마법부여대 우클릭 · /각인 명령어 ──
  // cancel() 은 EventExit 예외로 핸들러를 끝내므로 try/catch 없이 마지막에 부른다.
  function cancelVanilla(event) {
    event.cancel()
  }

  function isMainHand(event) {
    try {
      var h = String(event.hand)
      if (h.indexOf('OFF') >= 0) return false
      return true
    } catch (e) { return true }
  }

  BlockEvents.rightClicked('minecraft:enchanting_table', event => {
    if (isMainHand(event)) {
      var c = core()
      if (c) {
        c.safe('engrave_click', () => {
          var player = event.player
          if (!player) return
          var anchor = null
          try {
            var pos = event.block.pos
            anchor = {
              x: Number(pos.getX()), y: Number(pos.getY()), z: Number(pos.getZ()),
              dim: dimOfLevel(event.level) || dimOfPlayer(player)
            }
          } catch (e) {
            try {
              anchor = {
                x: Math.floor(Number(event.block.x)),
                y: Math.floor(Number(event.block.y)),
                z: Math.floor(Number(event.block.z)),
                dim: dimOfLevel(event.level) || dimOfPlayer(player)
              }
            } catch (e2) { anchor = null }
          }
          try { c.rememberBlock(player, event.block, 'enchant') } catch (e3) {}
          openEngrave(player, 'table', anchor)
        })
      }
    }
    cancelVanilla(event)
  })

  var GUARD_ANVILS = ['minecraft:anvil', 'minecraft:chipped_anvil', 'minecraft:damaged_anvil']
  GUARD_ANVILS.forEach(function (blockId) {
    BlockEvents.rightClicked(blockId, event => {
      if (global.ForgeCore && typeof global.ForgeCore.cancelEvent === 'function') return
      try {
        var player = event.player
        if (player) player.tell(Text.gold('[Forge] 강화 스크립트가 로드되지 않았습니다. 모루 대신 마법부여대를 우클릭해 주세요. 게임을 껐다 켜면 강화도 복구됩니다.'))
      } catch (e) {}
      cancelVanilla(event)
    })
  })

  function onlinePlayers(server) {
    var list = []
    if (!server) return list
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) { try { src = server.playerList.players } catch (e2) { src = null } }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      }
    } catch (e3) {}
    return list
  }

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
      try { c.clearLastBlock(p) } catch (e) {}
      openEngrave(p, 'command', null)
      return 1
    })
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
    root.then(C.literal('동기화').requires(source => source.hasPermission(OP_LEVEL)).executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      deliverPending(p)
      var r = syncEnchantsOwn(p)
      p.tell(Text.gold('[각인] 컴포넌트 동기화 — 확인 ' + r.seen + '개 · 복구 ' + r.fixed + '개' +
        (r.failed > 0 ? (' · 실패 ' + r.failed + '개 (로그 확인)') : '')))
      try { c.refreshPlayer(p) } catch (e) {}
      try { c.syncInv(p) } catch (e2) {}
      return 1
    }))
    root.then(C.literal('점검').executes(ctx => {
      var c = core()
      if (!c) return 0
      var p = asPlayer(ctx)
      if (!p) return 0
      var server = null
      try { server = ctx.source.server } catch (eSrv) { server = null }
      if (!server) server = serverOf(p)
      var cur = maintenanceState(server)
      // 상태를 모르면 fail-close 방향(점검 켜기)으로 복구한다
      var want = cur === null ? true : !cur
      if (!setMaintenanceVerified(server, want)) {
        p.tell(Text.red('[각인] 점검 상태를 저장하지 못했습니다. 각인은 안전을 위해 잠긴 상태로 유지됩니다.'))
        try { console.error('[Engrave] 점검 상태 저장 실패 want=' + want) } catch (eLog) {}
        return 0
      }
      p.tell(Text.gold(want
        ? '[각인] 점검 모드를 켰습니다. 일반 유저는 각인 창을 열거나 각인할 수 없습니다. (OP는 이용 가능)'
        : '[각인] 점검 모드를 껐습니다. 각인을 다시 이용할 수 있습니다.'))
      try { console.info('[Engrave] 점검 모드 ' + (want ? 'ON' : 'OFF') + ' uuid=' + uuidOf(p)) } catch (eLog2) {}
      var players = onlinePlayers(server)
      for (var i = 0; i < players.length; i++) {
        var q = players[i]
        if (!q || uuidOf(q) === uuidOf(p)) continue
        try {
          q.tell(Text.gold(want
            ? '[각인] 점검을 시작합니다. 각인 창이 닫힙니다.'
            : '[각인] 점검이 끝나 각인을 다시 이용할 수 있습니다.'))
        } catch (e) {}
        if (want && !isOp(q)) {
          clearSession(q)
          try { q.sendData('engrave:force_close', {}) } catch (e2) {}
        }
      }
      return 1
    }))
    event.register(root)
  })

  console.info('[Engrave] 각인 서버 v2 준비 완료 — 진짜 마법부여 랜덤 각인 (등급 칸 0~' + F.MAX_SLOTS + ')')
})()
