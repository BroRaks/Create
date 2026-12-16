// kubejs/server_scripts/Auction_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🔨 서버 경매장 — 서버
//    /경매           경매장 창 열기
//    /경매 관리      (OP·콘솔) 현황 · 즉시 정산 · 강제 내리기 · 보류 재시도
//
//  ── 돈·아이템이 사라지지 않는 규칙 ────────────────────────────
//   · 등록: 고른 아이템을 **등록 순간 인벤토리에서 빼서** 서버 persistentData 에
//     항목별 키(auction_l_<번호>)로 저장한다 → 강화·등급·각인 보존, 복사 불가.
//     (예전 단일 문자열 auction_listings/auction_mail 은 첫 로드 때 자동 마이그레이션)
//   · 입찰: 입찰하는 순간 잔액을 **즉시 차감**해 서버가 들고 있는다(에스크로).
//     차감 전에 저널을 먼저 저장하고, 차감 뒤 단계를 저장한다 — 재시작해도 이어서 처리.
//   · 지급은 전부 **우편함**으로 간다 (경매 전용 수령함 없음):
//     낙찰 아이템 · 판매자 정산금 · 유찰/취소 반환 · 상회 입찰 환불 · 관리자 취소.
//     우편 발송 전에는 보류 큐(auction_p_<id>)에 먼저 기록하고, 우편함이 가득 차거나
//     우편 시스템이 없으면 보류 큐에 남아 주기적으로 재시도한다(소멸 없음).
//     보류 id 는 결정적이고, 우편 발송 때 그 id 로 만든 멱등 키
//     (sendSystemMail 의 idemKey)를 넘겨 발송 직후 죽어도 재시도가
//     중복 발송되지 않는다.
//   · 정산(settling): 단계 비트(settleStep)를 저장하면서 진행한다. 정산 도중
//     서버가 꺼져도 다음 로드/틱에 남은 단계만 이어서 한다(버리지 않는다).
//     단, 구버전에서 넘어온 settling 은 지급 여부를 알 수 없어 자동 재개하지 않고
//     관리자 명령(/경매 관리 정산재개 <번호>)으로만 재개한다.
//   · 발밑 드롭 없음: 가방에 못 넣는 반환은 보류 큐 → 우편으로 간다.
//     canFit 은 메인 인벤토리(0~35)만 본다(갑옷·보조손 제외).
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · client_scripts/Auction_Client_v1.js
//        Mail_Server_v1.js (global.Mail.srv.sendSystemMail / open) · Create: Numismatics (화폐 `원`)
// ══════════════════════════════════════════════════════════════════════
(function () {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[경매] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var A = TA.AUCTION
  var CH = TA.CH

  // ══════════════════════════════════════════════════════════════
  // 0. 도구 (거래 서버와 독립 — 이 파일만 있어도 동작한다)
  // ══════════════════════════════════════════════════════════════
  function nowMs() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[경매] ' + label + ' → ' + e)
      return undefined
    }
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.getDouble === 'function') {
        if (typeof data.contains !== 'function' || data.contains(key)) return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function tell(p, s) {
    if (!p) return
    var text = String(s === undefined || s === null ? '' : s)
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') {
        p.tell(Text.of(text))
        return
      }
    } catch (e) {}
    try { p.tell(text) } catch (e2) {}
  }

  // 명령 소스(플레이어 또는 콘솔)에게 알린다
  function tellSource(ctx, s) {
    var text = String(s === undefined || s === null ? '' : s)
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (p) { tell(p, text); return }
    try {
      var src = ctx.source
      if (src && typeof src.sendSuccess === 'function' && typeof Text !== 'undefined' && Text.of) {
        try { src.sendSuccess(Text.of(text), false); return } catch (e1) {}
        try {
          var Sup = Java.loadClass('java.util.function.Supplier')
          src.sendSuccess(new JavaAdapter(Sup, { get: function () { return Text.of(text) } }), false)
          return
        } catch (e2) {}
      }
    } catch (e3) {}
    console.info(text)
  }

  function sourceIsOp(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (!p) return true // 콘솔
    return isOp(p)
  }

  function playerName(p) {
    if (!p) return '?'
    try { if (p.username) return String(p.username) } catch (e) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return '?'
  }

  function uuidOf(p) {
    if (!p) return ''
    try { if (p.uuid) return String(p.uuid) } catch (e) {}
    try { return String(p.getUUID()) } catch (e2) {}
    return ''
  }

  function onlinePlayers(server) {
    var list = []
    if (!server) return list
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) {
      try { src = server.playerList.players } catch (e2) { src = null }
    }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      }
    } catch (e3) {
      return []
    }
    return list
  }

  function playerByUuid(server, uuid) {
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      if (uuidOf(players[i]) === String(uuid)) return players[i]
    }
    return null
  }

  function isOp(p) {
    if (!p) return false
    try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e) {}
    try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e2) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 화폐 — Create: Numismatics
  //    실제 서명 (Shop_Server_v12 가 1.1.0 소스로 확인한 것과 동일):
  //      BankAccount.deduct(int, ReasonHolder) → boolean   ← 이것 하나만 쓴다
  //      BankAccount.deposit(int) / getBalance() → int
  //      ReasonHolder.IGNORED (1.1.x)
  //    다른 오버로드를 차례로 시도하면 false 반환 뒤 재시도로 이중 차감이 될 수 있어
  //    단일 서명 + 차감 전후 잔액 검증으로 확정한다. 서명이 없으면 차감을 거부한다.
  // ══════════════════════════════════════════════════════════════
  var NJ = {
    numismatics: null, bankType: null, reasonHolder: null, bankSavedData: null,
    uuidClass: null, bank: null, lastTry: 0, cache: {}, warns: {}
  }
  var NJ_RETRY_MS = 5000

  function njLoad(path) {
    try { return Java.loadClass(path) } catch (e) { return null }
  }

  // 은행 연결이 처음에 실패해도 영원히 잠기지 않게 주기적으로 다시 시도한다
  function njInit() {
    if (NJ.bank && NJ.reasonHolder && NJ.bankType) return true
    var now = nowMs()
    if (NJ.lastTry && (now - NJ.lastTry) < NJ_RETRY_MS) return Boolean(NJ.bank)
    NJ.lastTry = now
    if (!NJ.numismatics) NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics')
    if (!NJ.bankType) NJ.bankType = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type')
    if (!NJ.reasonHolder) NJ.reasonHolder = njLoad('dev.ithundxr.createnumismatics.content.backend.ReasonHolder')
    if (!NJ.bankSavedData) NJ.bankSavedData = njLoad('dev.ithundxr.createnumismatics.content.backend.BankSavedData')
    if (!NJ.uuidClass) NJ.uuidClass = njLoad('java.util.UUID')
    if (!NJ.bank) {
      try { if (NJ.numismatics) NJ.bank = NJ.numismatics.BANK } catch (e) { NJ.bank = null }
    }
    if (!NJ.bank) njWarn('nobank', '[경매] Create: Numismatics 은행을 연결하지 못했습니다 — 입찰·구매가 잠깁니다. (재시도 중)')
    return Boolean(NJ.bank)
  }

  function njWarn(key, text) {
    var now = nowMs()
    var last = NJ.warns[key] || 0
    if (last && (now - last) < 300000) return
    NJ.warns[key] = now
    console.error(text)
  }

  function njUuidObj(p) {
    if (!p) return null
    try { var u = p.getUUID(); if (u) return u } catch (e) {}
    try { if (p.uuid) return p.uuid } catch (e2) {}
    var s = uuidOf(p)
    if (s && NJ.uuidClass) {
      try { return NJ.uuidClass.fromString(s) } catch (e3) { return null }
    }
    return null
  }

  function serverOf(p) {
    try { if (p.server) return p.server } catch (e) {}
    try { return p.getServer() } catch (e2) {}
    try { return Utils.getServer() } catch (e3) {}
    return null
  }

  function acctBalance(acct) {
    if (!acct) return -1
    try {
      var n = Number(acct.getBalance())
      return isNaN(n) ? -1 : Math.floor(n)
    } catch (e) { return -1 }
  }

  function accountOf(p) {
    njInit()
    if (!NJ.bank || !p) return null
    var uuid = njUuidObj(p)
    if (!uuid) return null
    var key = String(uuid)
    var cached = NJ.cache[key]
    if (cached) {
      if (acctBalance(cached) >= 0) return cached
      delete NJ.cache[key] // 죽은 캐시는 버리고 다시 찾는다
    }
    var acct = null
    try { acct = NJ.bank.getAccount(uuid) } catch (e1) { acct = null }
    if (!acct) {
      try {
        var m = NJ.bank.accounts
        if (m && typeof m.get === 'function') acct = m.get(uuid)
      } catch (e2) { acct = null }
    }
    if (!acct && NJ.bankSavedData) {
      // BANK.accounts 가 비어 있을 때 디스크 저장 데이터에서 복구 (상점과 같은 경로)
      try {
        var srv = serverOf(p)
        if (srv) {
          var data = NJ.bankSavedData.load(srv)
          if (data) {
            var acc = data.getAccounts()
            if (acc && typeof acc.get === 'function') acct = acc.get(uuid)
          }
        }
      } catch (e3) { acct = null }
    }
    if (!acct) {
      try {
        var t = NJ.bankType ? NJ.bankType.PLAYER : null
        if (t) acct = NJ.bank.getOrCreateAccount(uuid, t)
      } catch (e4) { acct = null }
    }
    if (acct && acctBalance(acct) >= 0) {
      NJ.cache[key] = acct
      return acct
    }
    return null
  }

  function balanceOf(p) {
    return acctBalance(accountOf(p))
  }

  function njDirty() {
    try { if (NJ.bank) NJ.bank.markBankDirty() } catch (e) {}
  }

  // 단일 서명 deduct(int, ReasonHolder.IGNORED) + 잔액 검증
  function deductMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    njInit()
    if (!NJ.reasonHolder || NJ.reasonHolder.IGNORED === undefined || NJ.reasonHolder.IGNORED === null) {
      njWarn('nosig', '[경매] ReasonHolder.IGNORED 가 없어 차감을 거부합니다. (Numismatics 버전 확인 필요)')
      return false
    }
    var acct = accountOf(p)
    if (!acct) return false
    var before = acctBalance(acct)
    if (before < amt) return false
    var res = null
    var threw = null
    try {
      res = acct.deduct(amt, NJ.reasonHolder.IGNORED)
    } catch (e) { threw = e }
    var after = acctBalance(acct)
    if (after >= 0 && before - after === amt) {
      njDirty()
      if (res !== true) njWarn('deductret', '[경매] deduct 반환값이 true 가 아니지만 잔액은 정확히 줄었습니다. (' + playerName(p) + ', ' + amt + '원)')
      return true
    }
    if (after === before) {
      njWarn('deduct', '[경매] 출금 실패 (' + playerName(p) + ', ' + amt + '원' + (threw ? ', ' + threw : '') + ')')
      return false
    }
    // 잔액이 예상과 다르게 변했다 — 이중 차감/부분 차감 의심, 크게 남긴다
    console.error('[경매] deduct 잔액 이상 (' + playerName(p) + '): ' + before + ' → ' + after + ' (요청 ' + amt + '원, 반환 ' + res + (threw ? ', 예외 ' + threw : '') + ')')
    njDirty()
    return before - after >= amt
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아이템 인벤토리 — 발밑 드롭 없음, canFit 은 메인 칸(0~35)만
  // ══════════════════════════════════════════════════════════════
  var MAIN_SLOTS = 36 // 핫바 9 + 메인 27. 갑옷(36~39)·보조손(40)은 받지 않는다

  function invOf(p) {
    try { return p.inventory } catch (e) {}
    return null
  }

  function invSize(inv) {
    var n = -1
    try { n = Number(inv.getContainerSize()) } catch (e) {}
    if (!(n > 0)) {
      try { n = Number(inv.slots.length) } catch (e2) { n = 41 }
    }
    if (!(n > 0)) n = 41
    return Math.floor(n)
  }

  function stackAt(inv, i) {
    var st = null
    try { st = inv.getItem(i) } catch (e) { return null }
    if (!st) return null
    try { if (st.isEmpty()) return null } catch (e2) {}
    return st
  }

  function stackCount(st) {
    if (!st) return 0
    try { return Math.max(0, Math.floor(Number(st.getCount()))) } catch (e) {}
    try { return Math.max(0, Math.floor(Number(st.count))) } catch (e2) {}
    return 0
  }

  var MAXSTACK_CACHE = {}
  function maxStackOf(rec) {
    var k = String(rec.id) + '\u0001' + TA.compsKey(rec.comps)
    if (MAXSTACK_CACHE[k] !== undefined) return MAXSTACK_CACHE[k]
    var n = 64
    var st = TA.makeStack(rec.id, 1, rec.comps)
    if (st) {
      try {
        var ms = Math.floor(Number(st.getMaxStackSize()))
        if (ms >= 1) n = ms
      } catch (e) {}
    }
    MAXSTACK_CACHE[k] = n
    return n
  }

  // 메인 인벤토리(0~35)에 rec 를 다 넣을 수 있는지 시뮬레이션 (가방을 건드리지 않는다)
  function canFit(p, rec) {
    if (!p || !rec) return false
    var inv = invOf(p)
    if (!inv) return false
    var size = Math.min(MAIN_SLOTS, invSize(inv))
    var left = Math.max(1, Math.floor(Number(rec.count) || 1))
    var max = maxStackOf(rec)
    var key = String(rec.id) + '\u0001' + TA.compsKey(rec.comps)
    var empty = 0
    for (var i = 0; i < size && left > 0; i++) {
      var st = stackAt(inv, i)
      if (!st) { empty++; continue }
      var cur = TA.itemRec(st)
      if (!cur || cur.key !== key) continue
      var room = max - cur.count
      if (room > 0) left -= Math.min(room, left)
    }
    while (left > 0 && empty > 0) {
      left -= Math.min(max, left)
      empty--
    }
    return left <= 0
  }

  function peekSlot(p, slot) {
    var inv = invOf(p)
    if (!inv) return null
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= invSize(inv)) return null
    var st = stackAt(inv, idx)
    if (!st) return null
    return TA.itemRec(st)
  }

  function takeSlot(p, slot) {
    var inv = invOf(p)
    if (!inv) return null
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= invSize(inv)) return null
    var rec = peekSlot(p, idx)
    if (!rec) return null
    try { inv.setItem(idx, null) } catch (e) { return null }
    if (stackAt(inv, idx)) return null
    return rec
  }

  // 반환: { r: 'inv' | 'partial' | 'fail', left: 못 넣은 개수 }
  // 절대 발밑에 떨어뜨리지 않는다. 못 넣은 몫은 호출자가 보류 큐(우편)로 보낸다.
  function giveRec(p, rec) {
    var want = Math.max(1, Math.floor(Number(rec && rec.count) || 1))
    if (!p || !rec) return { r: 'fail', left: want }
    if (!canFit(p, rec)) return { r: 'fail', left: want }
    var st = TA.makeStack(rec.id, rec.count, rec.comps)
    if (!st) return { r: 'fail', left: want }
    var inv = invOf(p)
    if (!inv) return { r: 'fail', left: want }
    try { inv.add(st) } catch (e) {}
    var left = stackCount(st)
    if (left <= 0) return { r: 'inv', left: 0 }
    if (left < want) return { r: 'partial', left: left }
    return { r: 'fail', left: want }
  }

  function encodeInv(p) {
    var inv = invOf(p)
    if (!inv) return ''
    var size = invSize(inv)
    var out = []
    for (var i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) continue
      var rec = TA.itemRec(st)
      if (!rec) continue
      out.push(TA.packRec([i, rec.id, rec.count, rec.comps, rec.name, rec.grade, rec.enh]))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 저장 — persistentData, 항목별 키 (단일 문자열 64KB 한계 회피)
  //    auction_l_<번호>   경매 한 건
  //    auction_p_<보류id> 우편 발송 보류 한 건
  //    auction_lidx / auction_pidx  id 목록 (길면 ~0,~1… 조각 키로 분할)
  //    auction_seq        다음 번호
  //    auction_v2         마이그레이션 완료 표시
  //    (구) auction_listings / auction_mail — 첫 로드 때 위 형식으로 옮기고 지운다
  //  경매 줄: id|sellerUuid|sellerName|itemId|count|comps|name|grade|enh|
  //           start|buyout|created|endAt|topBid|topUuid|topName|category|state|
  //           settleStep|journal        ← 뒤 두 칸은 신버전 추가 (구버전 줄과 호환)
  //  보류 줄: pid|uuid|name|kind|itemId|count|comps|name|grade|enh|note|at
  //           (kind=money 이면 count 가 금액)
  // ══════════════════════════════════════════════════════════════
  var KEY_LIST_OLD = 'auction_listings'
  var KEY_MAIL_OLD = 'auction_mail'
  var KEY_SEQ = 'auction_seq'
  var KEY_V2 = 'auction_v2'
  var KEY_LIDX = 'auction_lidx'
  var KEY_PIDX = 'auction_pidx'
  var KV_CHUNK = 12000 // 글자 수 기준. 한글 3바이트로 쳐도 64KB 아래

  function pdata(server) {
    try { return server ? server.persistentData : null } catch (e) { return null }
  }

  function readKey(server, key) {
    var data = pdata(server)
    if (!data) return ''
    try { return String(data.getString(key) || '') } catch (e) { return '' }
  }

  function writeKey(server, key, text) {
    var data = pdata(server)
    if (!data) return false
    var s = String(text === undefined || text === null ? '' : text)
    try {
      data.putString(key, s)
    } catch (e) { return false }
    // 실제로 저장됐는지 되읽어 확인한다 (64KB 초과 등은 여기서 걸린다)
    return readKey(server, key) === s
  }

  function removeKey(server, key) {
    var data = pdata(server)
    if (!data) return false
    try { if (typeof data.remove === 'function') data.remove(key) } catch (e) {}
    if (readKey(server, key) === '') return true
    return writeKey(server, key, '')
  }

  // 긴 값은 key='~c:<조각수>', key~0, key~1… 로 나눠 저장한다
  function kvPut(server, key, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var old = readKey(server, key)
    var oldChunks = 0
    if (old.substring(0, 3) === '~c:') oldChunks = Math.floor(TA.numOf(old.substring(3), 0))
    if (s.length <= KV_CHUNK) {
      if (!writeKey(server, key, s)) return false
      for (var i = 0; i < oldChunks; i++) removeKey(server, key + '~' + i)
      return true
    }
    var n = Math.ceil(s.length / KV_CHUNK)
    for (var j = 0; j < n; j++) {
      if (!writeKey(server, key + '~' + j, s.substring(j * KV_CHUNK, (j + 1) * KV_CHUNK))) return false
    }
    if (!writeKey(server, key, '~c:' + n)) return false
    for (var k = n; k < oldChunks; k++) removeKey(server, key + '~' + k)
    return true
  }

  function kvGet(server, key) {
    var head = readKey(server, key)
    if (head.substring(0, 3) !== '~c:') return head
    var n = Math.floor(TA.numOf(head.substring(3), 0))
    var out = ''
    for (var i = 0; i < n; i++) {
      var part = readKey(server, key + '~' + i)
      if (!part && i < n - 1) return '' // 조각 유실 — 없는 것으로 보고 상위에서 복구/보류
      out += part
    }
    return out
  }

  function kvDel(server, key) {
    var head = readKey(server, key)
    if (head.substring(0, 3) === '~c:') {
      var n = Math.floor(TA.numOf(head.substring(3), 0))
      for (var i = 0; i < n; i++) removeKey(server, key + '~' + i)
    }
    return removeKey(server, key)
  }

  function nextId(server) {
    var data = pdata(server)
    var cur = 1
    try { cur = Math.max(1, Math.floor(Number(data.getInt(KEY_SEQ)) || 1)) } catch (e) { cur = 1 }
    // 기존 번호와 겹치지 않게 (마이그레이션 직후 등)
    var guard = 0
    while ((findListing(String(cur)) || kvGet(server, 'auction_l_' + cur)) && guard < 100000) {
      cur++
      guard++
    }
    try { data.putInt(KEY_SEQ, cur + 1) } catch (e2) {}
    return cur
  }

  var LISTINGS = []   // 메모리 사본 (persistentData 가 원본)
  var PENDING = []    // 우편 발송 보류 큐
  var loaded = false
  var storageBroken = false // 마이그레이션/저장 실패 시 변경 동작을 막는다 (자산 보호)

  function listingFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 18) return null
    return {
      id: String(f[0]),
      sellerUuid: String(f[1]),
      sellerName: String(f[2]),
      itemId: String(f[3]),
      count: Math.max(1, Math.floor(TA.numOf(f[4], 1))),
      comps: String(f[5]),
      name: String(f[6] || f[3]),
      grade: String(f[7]),
      enh: Math.floor(TA.numOf(f[8], 0)),
      start: Math.floor(TA.numOf(f[9], 0)),
      buyout: Math.floor(TA.numOf(f[10], 0)),
      created: Math.floor(TA.numOf(f[11], 0)),
      endAt: Math.floor(TA.numOf(f[12], 0)),
      topBid: Math.floor(TA.numOf(f[13], 0)),
      topUuid: String(f[14]),
      topName: String(f[15]),
      category: String(f[16] || 'etc'),
      state: String(f[17] || A.ST_LIVE),
      settleStep: f.length > 18 ? Math.floor(TA.numOf(f[18], 0)) : 0,
      journal: f.length > 19 ? String(f[19]) : ''
    }
  }

  function listingToLine(L) {
    return TA.packRec([L.id, L.sellerUuid, L.sellerName, L.itemId, L.count, L.comps, L.name, L.grade,
      L.enh, L.start, L.buyout, L.created, L.endAt, L.topBid, L.topUuid, L.topName, L.category, L.state,
      Math.floor(Number(L.settleStep) || 0), String(L.journal || '')])
  }

  function pendingFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 12) return null
    return {
      pid: String(f[0]),
      uuid: String(f[1]),
      owner: String(f[2]),
      kind: String(f[3]),
      itemId: String(f[4]),
      count: Math.max(1, Math.floor(TA.numOf(f[5], 1))),
      comps: String(f[6]),
      name: String(f[7]),
      grade: String(f[8]),
      enh: Math.floor(TA.numOf(f[9], 0)),
      note: String(f[10]),
      at: Math.floor(TA.numOf(f[11], 0))
    }
  }

  function pendingToLine(m) {
    return TA.packRec([m.pid, m.uuid, m.owner, m.kind, m.itemId, m.count, m.comps, m.name, m.grade,
      m.enh, m.note, m.at])
  }

  // 구 수령함 줄: mid|uuid|ownerName|kind|itemId|count|comps|name|grade|enh|note|at
  function legacyMailToPending(line) {
    var m = pendingFromLine(line)
    if (!m) return null
    m.pid = 'legacy-' + m.pid
    return m
  }

  function findListing(id) {
    var want = String(id)
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].id === want) return LISTINGS[i]
    }
    return null
  }

  function findPending(pid) {
    var want = String(pid)
    for (var i = 0; i < PENDING.length; i++) {
      if (PENDING[i].pid === want) return PENDING[i]
    }
    return null
  }

  function saveListing(server, L) {
    return kvPut(server, 'auction_l_' + L.id, listingToLine(L))
  }

  function saveListingIndex(server) {
    var ids = []
    for (var i = 0; i < LISTINGS.length; i++) ids.push(LISTINGS[i].id)
    return kvPut(server, KEY_LIDX, ids.join('\n'))
  }

  function savePendingEntry(server, m) {
    return kvPut(server, 'auction_p_' + m.pid, pendingToLine(m))
  }

  function savePendingIndex(server) {
    var ids = []
    for (var i = 0; i < PENDING.length; i++) ids.push(PENDING[i].pid)
    return kvPut(server, KEY_PIDX, ids.join('\n'))
  }

  // 경매 한 건을 메모리+저장소에서 지운다. 기록(인덱스)을 먼저 지우고 본문을 지운다.
  function dropListing(server, id) {
    var want = String(id)
    var idx = -1
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].id === want) { idx = i; break }
    }
    if (idx < 0) return false
    LISTINGS.splice(idx, 1)
    var okIdx = saveListingIndex(server)
    kvDel(server, 'auction_l_' + want)
    return okIdx
  }

  function dropPending(server, pid) {
    var want = String(pid)
    var idx = -1
    for (var i = 0; i < PENDING.length; i++) {
      if (PENDING[i].pid === want) { idx = i; break }
    }
    if (idx < 0) return false
    PENDING.splice(idx, 1)
    var okIdx = savePendingIndex(server)
    kvDel(server, 'auction_p_' + want)
    return okIdx
  }

  // 인덱스에 없는데 본문만 남은 항목(저장 도중 종료 등)을 되살린다 — best effort
  function scanOrphans(server) {
    var data = pdata(server)
    if (!data) return 0
    var keys = []
    try {
      var all = null
      if (typeof data.getAllKeys === 'function') all = data.getAllKeys()
      else if (typeof data.keySet === 'function') all = data.keySet()
      if (!all) return 0
      if (typeof all.toArray === 'function') {
        var arr = all.toArray()
        for (var i = 0; i < arr.length; i++) keys.push(String(arr[i]))
      } else if (typeof all.forEach === 'function') {
        all.forEach(function (k) { keys.push(String(k)) })
      } else if (typeof all.iterator === 'function') {
        var it = all.iterator()
        while (it.hasNext()) keys.push(String(it.next()))
      }
    } catch (e) {
      return 0
    }
    var found = 0
    var i2
    for (i2 = 0; i2 < keys.length; i2++) {
      var k = keys[i2]
      if (k.indexOf('~') >= 0) continue
      if (k.substring(0, 10) === 'auction_l_') {
        var id = k.substring(10)
        if (!id || findListing(id)) continue
        var L = listingFromLine(kvGet(server, k))
        if (L && L.id === id) { LISTINGS.push(L); found++ }
      } else if (k.substring(0, 10) === 'auction_p_') {
        var pid = k.substring(10)
        if (!pid || findPending(pid)) continue
        var m = pendingFromLine(kvGet(server, k))
        if (m && m.pid === pid) { PENDING.push(m); found++ }
      }
    }
    if (found > 0) {
      console.info('[경매] 인덱스에 없던 항목 ' + found + '건을 복구했습니다.')
      saveListingIndex(server)
      savePendingIndex(server)
    }
    return found
  }

  function loadAll(server) {
    LISTINGS = []
    PENDING = []
    storageBroken = false
    var migrated = readKey(server, KEY_V2) === '1'
    if (!migrated) {
      // ── 구버전 단일 문자열 → 항목별 키 마이그레이션 ──
      var oldLines = TA.splitLines(kvGet(server, KEY_LIST_OLD))
      var i
      for (i = 0; i < oldLines.length; i++) {
        var L0 = listingFromLine(oldLines[i])
        if (!L0) continue
        if (L0.state === 'settling') {
          // 구버전 정산 중이던 건은 지급 여부를 알 수 없다 — 자동 재개 금지, 관리자 재개만
          L0.settleStep = -1
          console.error('[경매] 구버전 정산 중이던 경매 #' + L0.id + ' 는 자동 정산하지 않습니다. ' +
            '지급 여부를 확인한 뒤 /경매 관리 정산재개 ' + L0.id + ' 로 재개하세요.')
        }
        if (!findListing(L0.id)) LISTINGS.push(L0)
      }
      var oldMail = TA.splitLines(kvGet(server, KEY_MAIL_OLD))
      for (i = 0; i < oldMail.length; i++) {
        var pm = legacyMailToPending(oldMail[i])
        if (!pm) continue
        if (pm.kind === 'money' && pm.count > 1000000000) {
          var leftAmt = pm.count
          var partNo = 0
          while (leftAmt > 0) {
            var partEntry = {
              pid: partNo === 0 ? pm.pid : (pm.pid + '-part' + (partNo + 1)),
              uuid: pm.uuid, owner: pm.owner, kind: 'money', itemId: '',
              count: Math.min(leftAmt, 1000000000), comps: '', name: '', grade: '',
              enh: 0, note: pm.note, at: pm.at
            }
            if (!findPending(partEntry.pid)) PENDING.push(partEntry)
            leftAmt -= partEntry.count
            partNo++
          }
        } else if (!findPending(pm.pid)) {
          PENDING.push(pm)
        }
      }
      var ok = true
      for (i = 0; i < LISTINGS.length; i++) if (!saveListing(server, LISTINGS[i])) ok = false
      for (i = 0; i < PENDING.length; i++) if (!savePendingEntry(server, PENDING[i])) ok = false
      if (ok) ok = saveListingIndex(server)
      if (ok) ok = savePendingIndex(server)
      if (!ok) {
        // 구 데이터는 그대로 두고 변경 동작을 막는다 — 다음 로드에서 다시 시도
        storageBroken = true
        console.error('[경매] 저장 마이그레이션에 실패했습니다. 구 데이터는 보존했고, 경매 변경 동작을 잠급니다.')
        loaded = true
        return
      }
      writeKey(server, KEY_V2, '1')
      kvDel(server, KEY_LIST_OLD)
      kvDel(server, KEY_MAIL_OLD)
      if (oldLines.length > 0 || oldMail.length > 0) {
        console.info('[경매] 구 데이터 마이그레이션 완료 — 경매 ' + LISTINGS.length + '건, 구 수령함 ' +
          PENDING.length + '건을 우편 보류 큐로 이관')
      }
    } else {
      var lids = TA.splitLines(kvGet(server, KEY_LIDX))
      var j
      for (j = 0; j < lids.length; j++) {
        var L = listingFromLine(kvGet(server, 'auction_l_' + lids[j]))
        if (L && !findListing(L.id)) LISTINGS.push(L)
        else if (!L) console.error('[경매] 경매 #' + lids[j] + ' 본문을 읽지 못했습니다.')
      }
      var pids = TA.splitLines(kvGet(server, KEY_PIDX))
      for (j = 0; j < pids.length; j++) {
        var m = pendingFromLine(kvGet(server, 'auction_p_' + pids[j]))
        if (m && !findPending(m.pid)) PENDING.push(m)
        else if (!m) console.error('[경매] 보류 항목 ' + pids[j] + ' 본문을 읽지 못했습니다.')
      }
      // 마이그레이션 표시 뒤에 남은 구 키 정리
      if (readKey(server, KEY_LIST_OLD)) kvDel(server, KEY_LIST_OLD)
      if (readKey(server, KEY_MAIL_OLD)) kvDel(server, KEY_MAIL_OLD)
    }
    scanOrphans(server)
    loaded = true
  }

  function ensureLoaded(server) {
    if (!loaded) loadAll(server)
    return !storageBroken
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 우편 발송 보류 큐 — 모든 지급은 여기를 거쳐 우편함으로 간다
  //    기록 먼저(보류 큐 저장) → 발송 → 기록 삭제. 우편함 가득/우편 시스템
  //    부재 시 보류 상태로 남아 재시도한다. 돈은 같은 사람 것끼리 합쳐 보낸다.
  // ══════════════════════════════════════════════════════════════
  var MAIL_MAX_MONEY = 1000000000 // 우편 한 통 최대 금액 (Mail CFG.MAX_MONEY)
  var pendingRetryAt = {}         // uuid → 다음 재시도 시각 (메모리)
  var mailWarnAt = 0

  function mailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendSystemMail === 'function') return m.srv
    } catch (e) {}
    return null
  }

  // 보류 id → 우편 멱등 키. 같은 보류 항목은 몇 번 재시도해도 같은 키라
  // 우편 쪽(sendSystemMail)이 중복 발송을 막고 duplicate:true 를 돌려준다.
  // 제목·본문·금액·첨부도 보류 항목에서만 만들어 재시도 때마다 동일해야
  // 한다(다르면 우편 쪽이 idem_conflict 로 거부한다).
  function mailIdemKey(pid) {
    return 'auction-pending:' + pid
  }

  // 보류 항목을 만든다. 같은 pid 가 이미 있으면 그대로 쓴다(멱등).
  // 저장에 실패하면 null — 호출자는 단계를 진행시키지 말고 나중에 다시 시도해야 한다.
  function addPending(server, pid, uuid, owner, kind, rec, note) {
    if (!uuid || !pid) return null
    var existing = findPending(pid)
    if (existing) return existing
    // 이미 발송된 pid 가 다시 들어와도(호출자 저널 재시도 등) 그대로 큐에
    // 넣는다 — 발송 때 같은 멱등 키라 우편 쪽이 duplicate 로 돌려주고
    // 기록만 정리된다. 여기서 미리 거를 필요가 없다.
    var m = {
      pid: String(pid),
      uuid: String(uuid),
      owner: String(owner || '?'),
      kind: String(kind),
      itemId: '',
      count: 1,
      comps: '',
      name: '',
      grade: '',
      enh: 0,
      note: String(note || ''),
      at: nowMs()
    }
    if (kind === 'money') {
      m.count = Math.max(1, Math.floor(Number(rec) || 0))
      if (!m.note) m.note = '경매 정산금'
    } else {
      if (!rec || !rec.id) return null
      m.itemId = String(rec.id)
      m.count = Math.max(1, Math.floor(Number(rec.count) || 1))
      m.comps = String(rec.comps || '')
      m.name = String(rec.name || rec.id)
      m.grade = String(rec.grade || '')
      m.enh = Math.floor(Number(rec.enh) || 0)
    }
    PENDING.push(m)
    if (!savePendingEntry(server, m) || !savePendingIndex(server)) {
      // 기록을 남기지 못하면 큐에 넣지 않는다 (자산은 호출자 쪽 저널에 남아 있다)
      PENDING.splice(PENDING.length - 1, 1)
      kvDel(server, 'auction_p_' + m.pid)
      console.error('[경매] 보류 항목 저장 실패 (' + m.pid + ') — 지급을 보류하고 재시도합니다.')
      return null
    }
    return m
  }

  function pendingFor(uuid) {
    var out = []
    for (var i = 0; i < PENDING.length; i++) {
      if (PENDING[i].uuid === String(uuid)) out.push(PENDING[i])
    }
    return out
  }

  function describePending(m) {
    if (m.kind === 'money') return (m.note || '경매 정산금') + ' ' + TA.fmtMoney(m.count) + '원'
    return (m.note || '경매 아이템') + ' — ' + (m.name || m.itemId) + ' x' + m.count
  }

  // 보류 큐를 우편으로 보낸다. onlyUuid 가 있으면 그 사람 것만.
  // 보류 항목 1건 = 우편 1통. 멱등 키가 보류 id 단위라 여러 건을 한 통에
  // 합치면 재시도 때 묶음 구성이 달라져(일부만 정리된 경우 등) 이미 보낸
  // 건이 다시 지급될 수 있다.
  // 반환: 처리한 우편 수 (이미 보냈던 것 duplicate 포함)
  function trySendPending(server, onlyUuid) {
    if (storageBroken) return 0
    var api = mailApi()
    if (!api) {
      if (PENDING.length > 0 && nowMs() - mailWarnAt > 300000) {
        mailWarnAt = nowMs()
        console.error('[경매] 우편 시스템(global.Mail.srv)이 없어 지급 ' + PENDING.length + '건이 보류 중입니다.')
      }
      return 0
    }
    var now = nowMs()
    var sent = 0
    var blockedUuid = {} // 이번 차례에 실패한 사람 — 뒤 항목은 건너뛴다
    // dropPending 이 PENDING 을 줄이므로 복사본으로 돈다
    var queue = PENDING.slice()
    for (var i = 0; i < queue.length; i++) {
      var m = queue[i]
      if (onlyUuid && m.uuid !== String(onlyUuid)) continue
      if (blockedUuid[m.uuid]) continue
      if (!onlyUuid && pendingRetryAt[m.uuid] && pendingRetryAt[m.uuid] > now) continue
      if (!findPending(m.pid)) continue // 이미 처리됨

      var stacks = []
      var money = 0
      if (m.kind === 'money') {
        money = m.count
        if (!(money >= 1) || money > MAIL_MAX_MONEY) {
          njWarn('badmoney-' + m.pid, '[경매] 보류 금액이 올바르지 않습니다 (' + m.pid + ', ' + money + '원) — 보류 유지')
          continue
        }
      } else {
        // ItemStack 으로 넘긴다 — 등급/강화는 우편 쪽이 컴포넌트에서 다시
        // 읽으므로 저장된 표시용 grade/enh 문자열을 믿지 않는다.
        var st = TA.makeStack(m.itemId, m.count, m.comps)
        if (!st) {
          njWarn('baditem-' + m.pid, '[경매] 보류 아이템을 만들 수 없습니다 (' + m.pid + ', ' + m.itemId + ') — 보류 유지')
          continue
        }
        stacks.push(st)
      }
      var title = ('[경매] ' + String(m.note || '지급')).substring(0, 40)
      var body = describePending(m) + '\n경매장에서 보낸 우편입니다.'
      if (body.length > 300) body = body.substring(0, 300)
      var res = null
      try {
        res = api.sendSystemMail(server, {
          toUuid: m.uuid,
          toName: m.owner,
          fromLabel: '경매장',
          title: title,
          body: body,
          items: stacks,
          money: money,
          idemKey: mailIdemKey(m.pid),
          expireDays: 0 // 정산·반환 우편은 만료 없음
        })
      } catch (e) {
        res = { ok: false, why: String(e) }
      }
      if (res && res.ok) {
        // duplicate:true = 예전에 이미 보낸 우편 — 기록만 정리하면 된다
        dropPending(server, m.pid)
        delete pendingRetryAt[m.uuid]
        sent++
        if (!res.duplicate) {
          var p = playerByUuid(server, m.uuid)
          if (p) tell(p, '[경매] ' + title.substring(5) + ' 우편이 도착했습니다. (/우편함)')
        }
      } else {
        // box_full 등 — 보류 유지, 잠시 뒤 재시도 (소멸 없음)
        pendingRetryAt[m.uuid] = now + 60000
        blockedUuid[m.uuid] = true
        njWarn('mailfail-' + m.uuid, '[경매] 우편 발송 보류 (' + m.owner + ', ' + m.pid +
          (res && res.code ? ', ' + res.code : '') + '): ' + (res && res.why ? res.why : '실패'))
      }
    }
    return sent
  }

  // 아이템 지급 예약 (우편) — 기록이 남으면 true
  function queueItem(server, pid, uuid, name, rec, note) {
    var m = addPending(server, pid, uuid, name, 'item', rec, note)
    if (!m) return false
    trySendPending(server, uuid)
    return true
  }

  // 돈 지급 예약 (우편) — 기록이 남으면 true
  function queueMoney(server, pid, uuid, name, amount, note) {
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return true
    var part = 0
    var left = amt
    while (left > 0) {
      var chunk = Math.min(left, MAIL_MAX_MONEY)
      var partPid = part === 0 ? pid : (pid + '-part' + (part + 1))
      if (!addPending(server, partPid, uuid, name, 'money', chunk, note)) return false
      left -= chunk
      part++
    }
    trySendPending(server, uuid)
    return true
  }

  function openMailbox(server, p) {
    var api = mailApi()
    if (api && typeof api.open === 'function') {
      try { api.open(server, p); return true } catch (e) {}
    }
    tell(p, '[경매] 우편함은 /우편함 명령으로 열어 주세요.')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 전송
  // ══════════════════════════════════════════════════════════════
  function listingRecord(L, meUuid) {
    return TA.packRec([L.id, L.itemId, L.count, L.comps, L.name, L.grade, L.enh, L.start, L.buyout,
      L.endAt, L.topBid, L.topName, L.category, L.sellerName, (L.sellerUuid === meUuid) ? 1 : 0,
      (L.topUuid && L.topUuid === meUuid) ? 1 : 0])
  }

  function sendState(server, p, msg) {
    if (!p) return
    ensureLoaded(server)
    var meUuid = uuidOf(p)
    var me = playerName(p)
    var live = []
    var mine = []
    var i
    for (i = 0; i < LISTINGS.length; i++) {
      var L = LISTINGS[i]
      if (L.state !== A.ST_LIVE) continue
      live.push(listingRecord(L, meUuid))
      if (L.sellerUuid === meUuid) mine.push(listingRecord(L, meUuid))
    }
    var pendingMine = pendingFor(meUuid).length
    try {
      p.sendData(CH.AUCTION_STATE, {
        open: true,
        meName: TA.esc(me),
        isOp: isOp(p),
        balance: balanceOf(p),
        liveText: live.join('\n'),
        mineText: mine.join('\n'),
        // 구 클라이언트 호환: 수령함은 없고, 보류 건수만 알린다
        mailText: '',
        mailCount: pendingMine,
        pendingCount: pendingMine,
        invText: encodeInv(p),
        now: nowMs(),
        feePct: A.FEE_PCT,
        maxListings: A.MAX_LISTINGS,
        msg: TA.esc(msg || '')
      })
    } catch (e) {
      console.error('[경매] 상태 전송 실패 → ' + e)
    }
  }

  function newsTo(server, uuid, text, kind) {
    var p = playerByUuid(server, uuid)
    if (!p) return
    try {
      p.sendData(CH.AUCTION_NEWS, { text: TA.esc(text), kind: String(kind || 'info') })
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 정산 · 저널 재개
  //    settleStep 비트: 1 = 판매자 정산금(또는 환불) 기록 완료
  //                     2 = 아이템 반환/지급 기록 완료
  //    각 단계는 보류 큐 기록이 남아야 다음 단계로 간다. 도중 종료돼도
  //    다음 로드/틱에 남은 단계만 이어서 한다.
  // ══════════════════════════════════════════════════════════════
  function itemRecOf(L) {
    return { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
  }

  // 낙찰/유찰 정산 — 한 건. 완료하면 true, 보류/실패면 false(다음에 재개)
  function settleOne(server, L) {
    if (!L) return false
    if (L.state === A.ST_LIVE) {
      L.state = 'settling'
      L.settleStep = 0
      if (!saveListing(server, L)) {
        L.state = A.ST_LIVE
        console.error('[경매] 정산 시작 기록 실패 #' + L.id + ' — 다음 틱에 재시도')
        return false
      }
    }
    if (L.state !== 'settling') return false
    if (L.settleStep < 0) return false // 구버전 정산 중 — 관리자 재개 전용

    var price = Math.floor(Number(L.topBid) || 0)
    var sold = price > 0 && Boolean(L.topUuid)
    var rec = itemRecOf(L)

    if (sold) {
      var fee = TA.feeOf(price)
      var net = TA.netOf(price)
      if (!(L.settleStep & 1)) {
        if (!queueMoney(server, 'settle-' + L.id + '-pay', L.sellerUuid, L.sellerName, net,
          '경매 낙찰 정산(수수료 ' + TA.fmtMoney(fee) + '원)')) return false
        L.settleStep = L.settleStep | 1
        saveListing(server, L)
      }
      if (!(L.settleStep & 2)) {
        if (!queueItem(server, 'settle-' + L.id + '-item', L.topUuid, L.topName, rec, '경매 낙찰')) return false
        L.settleStep = L.settleStep | 2
        saveListing(server, L)
      }
      newsTo(server, L.sellerUuid, L.name + ' x' + L.count + ' 낙찰 — ' + TA.fmtMoney(net) + '원 정산 우편 발송', 'sold')
      newsTo(server, L.topUuid, L.name + ' x' + L.count + ' 낙찰 — 우편함에서 받으세요', 'won')
      console.info('[경매] 낙찰 #' + L.id + ' ' + L.name + ' x' + L.count + ' → ' + L.topName +
        ' / 정산 ' + net + '원 (수수료 ' + fee + ')')
    } else {
      if (!(L.settleStep & 2)) {
        if (!queueItem(server, 'settle-' + L.id + '-item', L.sellerUuid, L.sellerName, rec, '유찰 반환')) return false
        L.settleStep = L.settleStep | 2
        saveListing(server, L)
      }
      newsTo(server, L.sellerUuid, L.name + ' x' + L.count + ' 유찰 — 우편함에서 찾아가세요', 'unsold')
      console.info('[경매] 유찰 #' + L.id + ' ' + L.name + ' x' + L.count)
    }
    dropListing(server, L.id)
    return true
  }

  // 취소(판매자 내리기 / 관리자 내리기) 재개 — state='cancelling'
  // journal: 'cancel' 또는 'admin' (admin 은 최고 입찰자 환불 단계 포함)
  function resumeCancel(server, L) {
    if (!L || L.state !== 'cancelling') return false
    if (L.settleStep < 0) return false
    var isAdmin = String(L.journal || '') === 'admin'
    if (isAdmin && !(L.settleStep & 1)) {
      if (Number(L.topBid) > 0 && L.topUuid) {
        if (!queueMoney(server, 'admincancel-' + L.id + '-refund', L.topUuid, L.topName,
          Number(L.topBid), '관리자 취소 환불')) return false
        newsTo(server, L.topUuid, '경매 취소 — ' + TA.fmtMoney(Number(L.topBid)) + '원 환불 우편 발송', 'outbid')
      }
      L.settleStep = L.settleStep | 1
      saveListing(server, L)
    }
    if (!(L.settleStep & 2)) {
      var note = isAdmin ? '관리자 취소 반환' : '경매 취소 반환'
      if (!queueItem(server, 'cancel-' + L.id + '-item', L.sellerUuid, L.sellerName, itemRecOf(L), note)) return false
      L.settleStep = L.settleStep | 2
      saveListing(server, L)
    }
    dropListing(server, L.id)
    return true
  }

  // 입찰/즉시구매 저널 재개
  // journal = packRec([종류, uuid, name, 금액, 차감액, 이전uuid, 이전name, 이전금액, 단계, 환불완료])
  // 단계: 'deducting'(차감 전 기록) → 'deducted'(차감 완료 기록)
  function journalOf(L) {
    if (!L.journal) return null
    var f = TA.unpackRec(L.journal)
    if (f.length < 10) return null
    return {
      kind: String(f[0]), uuid: String(f[1]), name: String(f[2]),
      amount: Math.floor(TA.numOf(f[3], 0)), deductAmt: Math.floor(TA.numOf(f[4], 0)),
      prevUuid: String(f[5]), prevName: String(f[6]), prevAmt: Math.floor(TA.numOf(f[7], 0)),
      phase: String(f[8]), refundDone: String(f[9]) === '1'
    }
  }

  function setJournal(server, L, j) {
    L.journal = j ? TA.packRec([j.kind, j.uuid, j.name, j.amount, j.deductAmt,
      j.prevUuid, j.prevName, j.prevAmt, j.phase, j.refundDone ? 1 : 0]) : ''
    return saveListing(server, L)
  }

  function resumeJournal(server, L) {
    var j = journalOf(L)
    if (!j) return true
    if (j.phase === 'deducting') {
      // 차감 직전/직후에 죽은 경우 — 차감 여부를 알 수 없다.
      // 입찰을 없던 것으로 되돌리고 크게 남긴다(무료 입찰/복사 방지 우선).
      console.error('[경매] 차감 도중 중단된 ' + j.kind + ' 저널 #' + L.id + ' (' + j.name + ', ' +
        TA.fmtMoney(j.deductAmt) + '원) 를 되돌렸습니다. 실제 차감됐는지 잔액을 확인해 주세요.')
      setJournal(server, L, null)
      return true
    }
    if (j.phase !== 'deducted') {
      console.error('[경매] 알 수 없는 저널 단계 #' + L.id + ': ' + j.phase)
      return false
    }
    // 이전 최고 입찰자 환불 (본인 인상/본인 즉시구매면 없음)
    if (!j.refundDone) {
      if (j.prevUuid && j.prevAmt > 0 && j.prevUuid !== j.uuid) {
        var pid = (j.kind === 'buy' ? 'buyout-' : 'bid-') + L.id + '-' + j.amount + '-refund'
        if (!queueMoney(server, pid, j.prevUuid, j.prevName, j.prevAmt,
          j.kind === 'buy' ? '즉시구매로 인한 입찰 환불' : '상회 입찰 환불')) return false
        newsTo(server, j.prevUuid, (j.kind === 'buy' ? '즉시구매 발생' : '상회 입찰') +
          ' — ' + TA.fmtMoney(j.prevAmt) + '원 환불 우편 발송', 'outbid')
      }
      j.refundDone = true
      setJournal(server, L, j)
    }
    if (j.kind === 'bid') {
      L.topBid = j.amount
      L.topUuid = j.uuid
      L.topName = j.name
      L.journal = ''
      saveListing(server, L)
      var sp = playerByUuid(server, L.sellerUuid)
      if (sp) tell(sp, '[경매] ' + L.name + ' x' + L.count + ' 에 ' + j.name + ' 님이 ' + TA.fmtMoney(j.amount) + '원 입찰했습니다.')
      return true
    }
    if (j.prevUuid === j.uuid && j.prevAmt > j.amount) {
      if (!queueMoney(server, 'buyout-' + L.id + '-excess', j.uuid, j.name,
        j.prevAmt - j.amount, '즉시구매 초과 입찰금 환불')) return false
    }
    // 즉시구매: 정산 단계로 넘긴다
    L.topBid = j.amount
    L.topUuid = j.uuid
    L.topName = j.name
    L.endAt = nowMs()
    L.journal = ''
    L.state = 'settling'
    L.settleStep = 0
    if (!saveListing(server, L)) return false
    return settleOne(server, L)
  }

  // 만료 정산 + 중단된 단계 재개. 바뀐 게 없으면 아무것도 저장하지 않는다.
  function settleDue(server) {
    if (!ensureLoaded(server)) return 0
    var now = nowMs()
    var ids = []
    var i
    for (i = 0; i < LISTINGS.length; i++) {
      var L = LISTINGS[i]
      if (L.state === 'settling' && L.settleStep >= 0) ids.push(L.id)
      else if (L.state === 'cancelling') ids.push(L.id)
      else if (L.state === A.ST_LIVE && L.journal) ids.push(L.id)
      else if (L.state === A.ST_LIVE && Number(L.endAt) <= now) ids.push(L.id)
    }
    var n = 0
    for (i = 0; i < ids.length; i++) {
      var one = findListing(ids[i])
      if (!one) continue
      var done = false
      if (one.state === 'settling') done = settleOne(server, one)
      else if (one.state === 'cancelling') done = resumeCancel(server, one)
      else if (one.journal) {
        done = resumeJournal(server, one)
        // 저널을 마쳤는데 이미 만료됐으면 바로 정산
        var after = findListing(ids[i])
        if (after && after.state === A.ST_LIVE && Number(after.endAt) <= nowMs()) {
          if (settleOne(server, after)) n++
        }
      } else if (one.state === A.ST_LIVE && Number(one.endAt) <= nowMs()) {
        done = settleOne(server, one)
      }
      if (done) n++
    }
    if (n > 0) console.info('[경매] ' + n + '건 정산/재개 완료')
    return n
  }

  function isExpired(L) {
    return Number(L.endAt) <= nowMs()
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 동작 — 등록 / 입찰 / 즉시구매 / 취소
  // ══════════════════════════════════════════════════════════════
  function countMine(uuid) {
    var n = 0
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].sellerUuid === uuid && LISTINGS[i].state === A.ST_LIVE) n++
    }
    return n
  }

  function registerListing(server, p, slot, startPrice, buyout, durId, expect) {
    if (!ensureLoaded(server)) {
      sendState(server, p, '경매 저장소에 문제가 있어 등록을 잠시 막았습니다. 관리자에게 알려 주세요.')
      return
    }
    var meUuid = uuidOf(p)
    var me = playerName(p)
    if (countMine(meUuid) >= A.MAX_LISTINGS) {
      sendState(server, p, '경매는 한 번에 ' + A.MAX_LISTINGS + '개까지 올릴 수 있습니다.')
      return
    }
    if (!(startPrice >= A.MIN_PRICE) || startPrice > A.MAX_PRICE) {
      sendState(server, p, '시작가는 ' + TA.fmtMoney(A.MIN_PRICE) + '원 ~ ' + TA.fmtMoney(A.MAX_PRICE) + '원 사이로 정해 주세요.')
      return
    }
    if (buyout > 0) {
      if (buyout > A.MAX_PRICE) {
        sendState(server, p, '즉시구매가가 너무 큽니다.')
        return
      }
      if (buyout < Math.floor(startPrice * A.BUYOUT_MIN_PCT / 100)) {
        sendState(server, p, '즉시구매가는 시작가의 ' + A.BUYOUT_MIN_PCT + '% 이상으로 정해 주세요. (최소 ' +
          TA.fmtMoney(Math.floor(startPrice * A.BUYOUT_MIN_PCT / 100)) + '원)')
        return
      }
    }
    // 기대 아이템 대조 — 창을 연 뒤 가방이 바뀌었으면 다른 아이템이 올라가지 않게
    var peek = peekSlot(p, slot)
    if (!peek) {
      sendState(server, p, '그 칸에 아이템이 없습니다.')
      return
    }
    if (expect && expect.id) {
      var same = peek.id === expect.id && peek.count === expect.count &&
        TA.compsKey(peek.comps) === String(expect.key || '')
      if (!same) {
        sendState(server, p, '가방 내용이 바뀌었습니다. 아이템을 다시 골라 주세요.')
        return
      }
    }
    var dur = TA.durationOf(durId)
    var rec = takeSlot(p, slot)
    if (!rec) {
      sendState(server, p, '그 칸에 아이템이 없습니다.')
      return
    }
    if (expect && expect.id && (rec.id !== expect.id || rec.count !== expect.count ||
        TA.compsKey(rec.comps) !== String(expect.key || ''))) {
      // 꺼낸 뒤에야 어긋난 경우 — 되돌리고 거부
      var back0 = giveRec(p, rec)
      if (back0.r !== 'inv') {
        var rest0 = { id: rec.id, count: back0.left, comps: rec.comps, name: rec.name, grade: rec.grade, enh: rec.enh }
        queueItem(server, 'regmismatch-' + meUuid + '-' + nowMs(), meUuid, me, rest0, '경매 등록 취소 반환')
      }
      sendState(server, p, '가방 내용이 바뀌었습니다. 아이템을 다시 골라 주세요.')
      return
    }
    var L = {
      id: String(nextId(server)),
      sellerUuid: meUuid,
      sellerName: me,
      itemId: rec.id,
      count: rec.count,
      comps: rec.comps,
      name: rec.name,
      grade: rec.grade,
      enh: rec.enh,
      start: Math.floor(startPrice),
      buyout: Math.floor(buyout),
      created: nowMs(),
      endAt: nowMs() + Number(dur.ms),
      topBid: 0,
      topUuid: '',
      topName: '',
      category: TA.classify(rec.id),
      state: A.ST_LIVE,
      settleStep: 0,
      journal: ''
    }
    LISTINGS.push(L)
    if (!saveListing(server, L) || !saveListingIndex(server)) {
      dropListing(server, L.id)
      var back = giveRec(p, rec)
      if (back.r === 'inv') {
        sendState(server, p, '경매 등록을 저장하지 못했습니다. 아이템은 가방으로 돌려드렸습니다.')
      } else {
        var rest = { id: rec.id, count: back.left, comps: rec.comps, name: rec.name, grade: rec.grade, enh: rec.enh }
        queueItem(server, 'regfail-' + L.id, meUuid, me, rest, '경매 등록 실패 반환')
        sendState(server, p, '경매 등록을 저장하지 못했습니다. 아이템은 우편으로 돌려드립니다.')
      }
      return
    }
    sendState(server, p, rec.name + ' x' + rec.count + ' 을(를) ' + dur.label + ' 경매에 올렸습니다. (시작가 ' +
      TA.fmtMoney(L.start) + '원)')
    tell(p, '[경매] 등록 완료 — ' + rec.name + ' x' + rec.count + ' · 시작가 ' + TA.fmtMoney(L.start) + '원' +
      (L.buyout > 0 ? ' · 즉시구매 ' + TA.fmtMoney(L.buyout) + '원' : '') + ' · 마감 ' + TA.fmtDate(L.endAt))
    tell(p, '[경매] 낙찰되면 수수료 ' + A.FEE_PCT + '%를 뺀 금액이 우편으로 정산됩니다.')
  }

  // 입찰/즉시구매 공통 앞단 검증. 문제 있으면 안내하고 null
  function liveListingFor(server, p, id) {
    if (!ensureLoaded(server)) {
      sendState(server, p, '경매 저장소에 문제가 있어 잠시 막았습니다. 관리자에게 알려 주세요.')
      return null
    }
    var L = findListing(id)
    if (!L || L.state !== A.ST_LIVE) {
      sendState(server, p, '이미 끝난 경매입니다.')
      return null
    }
    if (L.journal) {
      resumeJournal(server, L)
      L = findListing(id)
      if (!L || L.state !== A.ST_LIVE || L.journal) {
        sendState(server, p, '처리 중인 경매입니다. 잠시 뒤 새로고침해 주세요.')
        return null
      }
    }
    if (isExpired(L)) {
      settleDue(server)
      sendState(server, p, '마감된 경매입니다.')
      return null
    }
    return L
  }

  function doBid(server, p, id, amount) {
    var L = liveListingFor(server, p, id)
    if (!L) return
    var meUuid = uuidOf(p)
    var me = playerName(p)
    if (L.sellerUuid === meUuid) {
      sendState(server, p, '내가 올린 경매에는 입찰할 수 없습니다.')
      return
    }
    var v = TA.validBid(amount, L.topBid, L.start, L.buyout)
    if (!v.ok) {
      sendState(server, p, v.why)
      return
    }
    var amt = Math.floor(amount)
    var isSelfTop = L.topUuid === meUuid
    var deductAmt = isSelfTop ? amt - Math.floor(L.topBid) : amt
    if (deductAmt <= 0) {
      sendState(server, p, '이미 내가 최고 입찰자입니다.')
      return
    }
    var bal = balanceOf(p)
    if (bal < 0) {
      sendState(server, p, '계좌를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    if (bal < deductAmt) {
      sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(deductAmt) + '원)')
      return
    }
    // ① 차감 전 저널 기록 ② 차감 ③ 차감 완료 기록 ④ 환불·반영 (재개 가능)
    var j = {
      kind: 'bid', uuid: meUuid, name: me, amount: amt, deductAmt: deductAmt,
      prevUuid: L.topUuid, prevName: L.topName, prevAmt: Math.floor(Number(L.topBid) || 0),
      phase: 'deducting', refundDone: false
    }
    if (!setJournal(server, L, j)) {
      sendState(server, p, '입찰을 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    if (!deductMoney(p, deductAmt)) {
      setJournal(server, L, null)
      sendState(server, p, '잔액이 부족하거나 출금에 실패했습니다. (필요 ' + TA.fmtMoney(deductAmt) + '원)')
      return
    }
    j.phase = 'deducted'
    setJournal(server, L, j)
    if (!resumeJournal(server, L)) {
      sendState(server, p, '입찰은 접수됐고 마무리를 재시도 중입니다. 새로고침해 주세요.')
      return
    }
    sendState(server, p, '입찰했습니다 — ' + TA.fmtMoney(amt) + '원')
    tell(p, '[경매] ' + L.name + ' x' + L.count + ' 에 ' + TA.fmtMoney(amt) + '원을 입찰했습니다.')
  }

  function doBuyout(server, p, id) {
    var L = liveListingFor(server, p, id)
    if (!L) return
    var meUuid = uuidOf(p)
    if (L.sellerUuid === meUuid) {
      sendState(server, p, '내가 올린 경매는 즉시구매할 수 없습니다.')
      return
    }
    if (!(L.buyout > 0)) {
      sendState(server, p, '이 경매는 즉시구매가 없습니다.')
      return
    }
    var price = Math.floor(L.buyout)
    // 내가 최고 입찰자면 이미 맡긴 입찰금을 뺀 차액만 더 낸다
    var isSelfTop = L.topUuid === meUuid
    var deductAmt = isSelfTop ? price - Math.floor(Number(L.topBid) || 0) : price
    if (deductAmt < 0) deductAmt = 0
    var bal = balanceOf(p)
    if (bal < 0) {
      sendState(server, p, '계좌를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    if (bal < deductAmt) {
      sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(deductAmt) + '원)')
      return
    }
    var j = {
      kind: 'buy', uuid: meUuid, name: playerName(p), amount: price, deductAmt: deductAmt,
      prevUuid: L.topUuid, prevName: L.topName, prevAmt: Math.floor(Number(L.topBid) || 0),
      phase: 'deducting', refundDone: false
    }
    if (!setJournal(server, L, j)) {
      sendState(server, p, '즉시구매를 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    if (deductAmt > 0 && !deductMoney(p, deductAmt)) {
      setJournal(server, L, null)
      sendState(server, p, '잔액이 부족하거나 출금에 실패했습니다. (필요 ' + TA.fmtMoney(deductAmt) + '원)')
      return
    }
    j.phase = 'deducted'
    setJournal(server, L, j)
    var fee = TA.feeOf(price)
    if (!resumeJournal(server, L)) {
      sendState(server, p, '즉시구매는 접수됐고 정산을 재시도 중입니다. 우편함을 확인해 주세요.')
      return
    }
    sendState(server, p, '즉시구매 완료 — ' + L.name + ' x' + L.count + ' (우편함으로 발송, 수수료 ' + TA.fmtMoney(fee) + '원은 판매자 부담)')
    tell(p, '[경매] 즉시구매 완료 — ' + L.name + ' x' + L.count + ' · ' + TA.fmtMoney(price) + '원 · 아이템은 우편함에서 받으세요.')
    console.info('[경매] 즉시구매 #' + L.id + ' ' + L.name + ' x' + L.count + ' by ' + playerName(p) + ' (' + price + '원)')
  }

  function doCancel(server, p, id) {
    var L = liveListingFor(server, p, id)
    if (!L) return
    var meUuid = uuidOf(p)
    if (L.sellerUuid !== meUuid) {
      sendState(server, p, '내가 올린 경매만 내릴 수 있습니다.')
      return
    }
    if (Number(L.topBid) > 0) {
      sendState(server, p, '입찰이 들어온 경매는 내릴 수 없습니다. (입찰자 보호)')
      return
    }
    // 기록 먼저: cancelling 으로 바꾸고 저장한 뒤 우편 반환을 예약한다
    L.state = 'cancelling'
    L.settleStep = 0
    L.journal = 'cancel'
    if (!saveListing(server, L)) {
      L.state = A.ST_LIVE
      L.journal = ''
      sendState(server, p, '취소를 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    resumeCancel(server, L)
    sendState(server, p, '경매를 내렸습니다. 아이템은 우편함으로 돌려드립니다.')
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 명령어 (OP · 콘솔)
  // ══════════════════════════════════════════════════════════════
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands

    function adminInfo(ctx) {
      if (!sourceIsOp(ctx)) { tellSource(ctx, '[경매] 관리자(OP) 전용입니다.'); return 0 }
      var server = ctx.source.server
      ensureLoaded(server)
      var live = 0
      var bids = 0
      var hold = 0
      var settling = 0
      var i
      for (i = 0; i < LISTINGS.length; i++) {
        var L = LISTINGS[i]
        if (L.state === A.ST_LIVE) {
          live++
          if (Number(L.topBid) > 0) { bids++; hold += Number(L.topBid) }
        } else {
          settling++
        }
      }
      tellSource(ctx, '[경매 관리] 진행 중 ' + live + '건 · 입찰 ' + bids + '건 (보관 중인 입찰금 ' + TA.fmtMoney(hold) + '원)')
      tellSource(ctx, '[경매 관리] 정산/취소 진행 ' + settling + '건 · 우편 보류 ' + PENDING.length + '건 · 수수료 ' + A.FEE_PCT + '%' +
        (storageBroken ? ' · ⚠ 저장소 문제로 변경 잠김' : ''))
      tellSource(ctx, '[경매 관리] 하위 명령 — 정산 · 내리기 <번호> · 정산재개 <번호> · 보류재시도 · 우편이관 <닉네임>')
      var shown = 0
      for (i = 0; i < LISTINGS.length && shown < 10; i++) {
        var L2 = LISTINGS[i]
        if (L2.state !== A.ST_LIVE) continue
        shown++
        tellSource(ctx, '  #' + L2.id + ' ' + L2.name + ' x' + L2.count + ' · 시작 ' + TA.fmtMoney(L2.start) +
          ' · 입찰 ' + TA.fmtMoney(L2.topBid) + ' · 마감 ' + TA.fmtDate(L2.endAt) + ' · ' + L2.sellerName)
      }
      for (i = 0; i < LISTINGS.length; i++) {
        var L3 = LISTINGS[i]
        if (L3.state === 'settling' && L3.settleStep < 0) {
          tellSource(ctx, '  ⚠ #' + L3.id + ' 구버전 정산 중 (지급 여부 확인 후 정산재개 필요) · ' + L3.name + ' x' + L3.count)
        }
      }
      return 1
    }

    function adminSettle(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var server = ctx.source.server
      var n = settleDue(server)
      var sent = trySendPending(server, null)
      tellSource(ctx, '[경매 관리] ' + n + '건을 정산/재개했고, 보류 우편 ' + sent + '통을 보냈습니다.')
      return 1
    }

    function argNum(ctx) {
      var num = String(ctx.getArgument('번호'))
      if (num.length > 2 && num.substring(num.length - 2) === '.0') num = num.substring(0, num.length - 2)
      return num
    }

    function adminDrop(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var num = argNum(ctx)
      var server = ctx.source.server
      if (!ensureLoaded(server)) { tellSource(ctx, '[경매 관리] 저장소 문제로 막혀 있습니다.'); return 0 }
      var L = findListing(num)
      if (!L) {
        tellSource(ctx, '[경매 관리] #' + num + ' 경매가 없습니다.')
        return 0
      }
      if (L.state !== A.ST_LIVE || L.journal) {
        tellSource(ctx, '[경매 관리] #' + num + ' 은(는) 정산/처리 중이라 내릴 수 없습니다. (상태 ' + L.state + ')')
        return 0
      }
      if (isExpired(L)) {
        settleDue(server)
        tellSource(ctx, '[경매 관리] #' + num + ' 은(는) 이미 마감돼 정산했습니다.')
        return 0
      }
      L.state = 'cancelling'
      L.settleStep = 0
      L.journal = 'admin'
      if (!saveListing(server, L)) {
        L.state = A.ST_LIVE
        L.journal = ''
        tellSource(ctx, '[경매 관리] 취소를 기록하지 못했습니다.')
        return 0
      }
      resumeCancel(server, L)
      tellSource(ctx, '[경매 관리] #' + num + ' 을(를) 내렸습니다. 아이템·환불은 우편으로 갑니다.')
      return 1
    }

    // 구버전 settling(settleStep=-1) 강제 재개 — 지급 여부를 확인한 관리자만
    function adminResume(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var num = argNum(ctx)
      var server = ctx.source.server
      ensureLoaded(server)
      var L = findListing(num)
      if (!L) { tellSource(ctx, '[경매 관리] #' + num + ' 경매가 없습니다.'); return 0 }
      if (L.state === 'settling' && L.settleStep < 0) {
        L.settleStep = 0
        saveListing(server, L)
        console.info('[경매] 관리자 정산 재개 #' + L.id)
      }
      var done = false
      if (L.state === 'settling') done = settleOne(server, L)
      else if (L.state === 'cancelling') done = resumeCancel(server, L)
      else if (L.journal) done = resumeJournal(server, L)
      tellSource(ctx, '[경매 관리] #' + num + (done ? ' 재개 완료.' : ' 재개 시도 — 보류 중이면 다음 틱에 이어서 합니다.'))
      return 1
    }

    function adminRetry(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var server = ctx.source.server
      ensureLoaded(server)
      pendingRetryAt = {}
      var sent = trySendPending(server, null)
      tellSource(ctx, '[경매 관리] 보류 우편 ' + sent + '통 발송, 남은 보류 ' + PENDING.length + '건.')
      return 1
    }

    // 구 수령함 이관/보류 강제 발송 (구 명령 수령함비우기 호환)
    function adminFlush(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var who = String(ctx.getArgument('닉네임'))
      var server = ctx.source.server
      ensureLoaded(server)
      var uuid = ''
      var players = onlinePlayers(server)
      var i
      for (i = 0; i < players.length; i++) {
        if (playerName(players[i]).toLowerCase() === who.toLowerCase()) uuid = uuidOf(players[i])
      }
      if (!uuid) {
        for (i = 0; i < PENDING.length; i++) {
          if (String(PENDING[i].owner).toLowerCase() === who.toLowerCase()) { uuid = PENDING[i].uuid; break }
        }
      }
      if (!uuid) {
        tellSource(ctx, '[경매 관리] "' + who + '" 님의 보류 항목을 찾지 못했습니다.')
        return 0
      }
      delete pendingRetryAt[uuid]
      var sent = trySendPending(server, uuid)
      tellSource(ctx, '[경매 관리] ' + who + ' 님 우편 ' + sent + '통 발송, 남은 보류 ' + pendingFor(uuid).length + '건.')
      return 1
    }

    var admin = Commands.literal('관리').executes(adminInfo)
    admin = admin.then(Commands.literal('정산').executes(adminSettle))
    admin = admin.then(Commands.literal('보류재시도').executes(adminRetry))

    // 인자 타입은 KubeJS 버전마다 만드는 방법이 다르다 — 없으면 그 하위 명령만 조용히 빠진다
    function argType(kind, name) {
      var a = null
      try {
        if (event.arguments && event.arguments[kind] && typeof event.arguments[kind].create === 'function') {
          a = event.arguments[kind].create(event)
        }
      } catch (e1) { a = null }
      if (!a) {
        try {
          if (kind === 'INTEGER') a = event.arguments.createInteger(name)
          else a = event.arguments.createString(name)
        } catch (e2) { a = null }
      }
      if (!a) {
        try {
          if (kind === 'INTEGER') a = Java.loadClass('net.minecraft.commands.arguments.IntegerArgumentType').integer()
          else a = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType').string()
        } catch (e3) { a = null }
      }
      return a
    }

    var numArg = argType('INTEGER', '번호')
    if (!numArg) numArg = argType('STRING', '번호')
    if (numArg) {
      try {
        admin = admin.then(Commands.literal('내리기').then(Commands.argument('번호', numArg).executes(adminDrop)))
        var numArg2 = argType('INTEGER', '번호') || argType('STRING', '번호')
        admin = admin.then(Commands.literal('정산재개').then(Commands.argument('번호', numArg2).executes(adminResume)))
      } catch (eN) {
        console.error('[경매] 내리기/정산재개 인자를 붙이지 못했습니다: ' + eN)
      }
    }

    var nameArg = argType('STRING', '닉네임')
    if (nameArg) {
      try {
        admin = admin.then(Commands.literal('우편이관').then(Commands.argument('닉네임', nameArg).executes(adminFlush)))
        var nameArg2 = argType('STRING', '닉네임')
        admin = admin.then(Commands.literal('수령함비우기').then(Commands.argument('닉네임', nameArg2).executes(adminFlush)))
      } catch (eN2) {
        console.error('[경매] 우편이관 인자를 붙이지 못했습니다: ' + eN2)
      }
    }

    event.register(
      Commands.literal('경매')
        .executes(ctx => {
          var p = ctx.source.player
          var server = ctx.source.server
          if (!p) {
            tellSource(ctx, '[경매] 콘솔에서는 /경매 관리 를 사용하세요.')
            return 1
          }
          ensureLoaded(server)
          settleDue(server)
          trySendPending(server, uuidOf(p))
          sendState(server, p, '')
          return 1
        })
        .then(admin)
    )
  })

  // ══════════════════════════════════════════════════════════════
  // 9. 클라이언트 요청 — 패킷 속도 제한 포함
  // ══════════════════════════════════════════════════════════════
  var ACT_MIN_MS = { open: 500, refresh: 500, open_mail: 500 }
  var ACT_DEFAULT_MIN_MS = 250
  var ACT_WINDOW_MS = 10000
  var ACT_WINDOW_MAX = 30
  var actGate = {} // uuid → { last: {act: 시각}, stamps: [] }

  function actAllowed(uuid, act) {
    var now = nowMs()
    var g = actGate[uuid]
    if (!g) { g = { last: {}, stamps: [] }; actGate[uuid] = g }
    var minMs = ACT_MIN_MS[act] !== undefined ? ACT_MIN_MS[act] : ACT_DEFAULT_MIN_MS
    if (g.last[act] && now - g.last[act] < minMs) return false
    var stamps = []
    for (var i = 0; i < g.stamps.length; i++) {
      if (now - g.stamps[i] < ACT_WINDOW_MS) stamps.push(g.stamps[i])
    }
    if (stamps.length >= ACT_WINDOW_MAX) { g.stamps = stamps; return false }
    stamps.push(now)
    g.stamps = stamps
    g.last[act] = now
    return true
  }

  NetworkEvents.dataReceived(CH.AUCTION_ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var act = String(nbtStr(event.data, 'act') || '')
    if (!act) return
    if (!actAllowed(uuidOf(p), act)) return
    if (act === 'open' || act === 'refresh') {
      ensureLoaded(server)
      settleDue(server)
      trySendPending(server, uuidOf(p))
      sendState(server, p, '')
      return
    }
    if (act === 'open_mail') {
      ensureLoaded(server)
      trySendPending(server, uuidOf(p))
      openMailbox(server, p)
      return
    }
    if (act === 'register') {
      var slot = Math.floor(nbtNum(event.data, 'slot', -1))
      var start = Math.floor(nbtNum(event.data, 'start', -1))
      var buyout = Math.floor(nbtNum(event.data, 'buyout', 0))
      if (buyout < 0) buyout = 0
      var durId = String(nbtStr(event.data, 'dur') || A.DEFAULT_DURATION)
      if (slot < 0) {
        sendState(server, p, '올릴 아이템을 먼저 골라 주세요.')
        return
      }
      var expect = null
      var expectId = String(nbtStr(event.data, 'expectId') || '')
      if (expectId) {
        expect = {
          id: expectId,
          count: Math.max(1, Math.floor(nbtNum(event.data, 'expectCount', 1))),
          key: String(nbtStr(event.data, 'expectKey') || '')
        }
      }
      registerListing(server, p, slot, start, buyout, durId, expect)
      return
    }
    if (act === 'bid') {
      doBid(server, p, String(nbtStr(event.data, 'id') || ''), Math.floor(nbtNum(event.data, 'amount', 0)))
      return
    }
    if (act === 'buy') {
      doBuyout(server, p, String(nbtStr(event.data, 'id') || ''))
      return
    }
    if (act === 'cancel') {
      doCancel(server, p, String(nbtStr(event.data, 'id') || ''))
      return
    }
    // 구 클라이언트 수령함 동작 — 이제 우편함으로 안내한다
    if (act === 'take' || act === 'take_all') {
      ensureLoaded(server)
      trySendPending(server, uuidOf(p))
      openMailbox(server, p)
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 10. 시작 · 주기 정산/재시도
  // ══════════════════════════════════════════════════════════════
  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    loaded = false
    ensureLoaded(server)
    var n = settleDue(server)
    var sent = trySendPending(server, null)
    console.info('[경매] 경매장 목록 ' + LISTINGS.length + '건 · 우편 보류 ' + PENDING.length + '건 로드' +
      (n > 0 ? ' · ' + n + '건 정산/재개' : '') + (sent > 0 ? ' · 보류 우편 ' + sent + '통 발송' : ''))
  }))

  var tickCount = 0
  var lastMigrateRetry = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % A.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      if (storageBroken && nowMs() - lastMigrateRetry > 60000) {
        lastMigrateRetry = nowMs()
        loaded = false // 구 데이터에서 마이그레이션 재시도
      }
      if (!ensureLoaded(server)) return
      settleDue(server)
      if (PENDING.length > 0) trySendPending(server, null)
    })
  })

  console.info('[경매] Auction_Server_v1.js 준비 완료 (' + TA.VERSION + ')')
})()
