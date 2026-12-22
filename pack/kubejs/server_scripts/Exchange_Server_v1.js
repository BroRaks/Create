// kubejs/server_scripts/Exchange_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📈 서버 거래소 — 서버
//    /거래소            거래소 창 열기  (/거래소 열기 도 같음)
//    /경매              거래소 창 열기  (기존 메뉴 버튼 호환)
//    /거래소 관리       (OP·콘솔) 현황 · 보류재시도 · 강제취소 <번호> · 정산재개 <번호>
//
//  ── 주문 방식 ──────────────────────────────────────────────────
//   · 판매 주문: 슬롯 아이템 qty개를 등록 순간 인벤토리에서 빼서 에스크로로
//     들고 있는다(개당 가격). 구매 주문: 템플릿 아이템(소모 안 함)과 같은
//     id+컴포넌트 아이템을 개당가×수량만큼 돈 에스크로를 차감해 등록한다.
//   · 자동 체결: 새 주문이 반대쪽 기존 주문과 가격 교차하면(판매가<=구매가,
//     같은 id+compsKey, 자기 주문 제외) 최선가→오래된 순으로 부분 체결하고
//     체결가는 기존(메이커) 주문 가격이다. 잔량만 주문으로 남는다.
//   · 수동 체결(fill): 판매 주문은 구매자가 돈을 내고 아이템을 우편으로,
//     판매 대금은 수수료 5%를 떼고 우편으로 받는다. 구매 주문은 판매자가
//     슬롯의 동일 아이템을 제출하고, 아이템은 구매자 우편, 돈은 수수료를
//     떼고 판매자 우편으로 간다. 자기 주문 차단.
//   · 취소는 본인(또는 OP)만, 에스크로 아이템/돈은 우편 반환. 만료 7일 자동
//     반환. 주문 20개 · 개당가 1~10억 · 수량 9999 · 총액 10억 상한.
//
//  ── 돈·아이템이 사라지지 않는 규칙 (구 경매 서버 패턴 재사용) ──
//   · 체결/등록은 저널(exchange_j_<id>)을 먼저 저장하고 단계별로 진행한다.
//     돈 차감·아이템 제거 전에 저널이 남고, 차감 뒤 단계를 저장하므로
//     재시작해도 남은 단계만 이어서 한다. 차감 직전/직후에 죽은 저널은
//     잔액·슬롯 수량 대조로 자동 판정하고, 판정이 안 되면 'stuck' 으로
//     남겨 관리자 현황에 표시한다(자산 임의 소멸/복사 방지).
//   · 지급은 전부 우편함(global.Mail.srv.sendSystemMail, fromLabel '거래소').
//     발송 전 보류 큐(exchange_p_<id>)에 먼저 기록하고, 보류 id 로 만든
//     멱등 키를 넘겨 재시도해도 중복 발송되지 않는다. 우편함이 가득 차거나
//     우편 시스템이 없으면 보류 큐에 남아 주기적으로 재시도한다.
//   · 저장은 항목별 키(exchange_o_<번호> 주문 · exchange_p_ 보류 ·
//     exchange_j_ 저널 + 각 인덱스)라 단일 문자열 64KB 한계와 무관하다.
//   · 구 경매 데이터(auction_*)가 있으면 첫 로드 때 마이그레이션한다:
//     진행 중 경매는 아이템 판매자 반환 + 최고입찰자 환불, settling/
//     cancelling 은 남은 단계 이어서 완료, auction 보류 큐는 원래 멱등 키·
//     제목·본문 그대로 거래소 보류 큐로 이관하고, 끝나면 auction 키를 지운다.
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · client_scripts/Exchange_Client_v1.js
//        Mail_Server_v1.js (global.Mail.srv.sendSystemMail / open) · Create: Numismatics (화폐 `원`)
// ══════════════════════════════════════════════════════════════════════
(function () {
  // 경제 감사 로그 (2026-12-22) — 기록만, 실패해도 거래에 영향 없음
  function auditLog(entry) {
    try { if (global.EconAudit) global.EconAudit.log(entry) } catch (eEA) {}
  }
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[거래소] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var E = TA.EXCHANGE || {
    FEE_PCT: 5, MIN_PRICE: 1, MAX_PRICE: 1000000000, MAX_TOTAL: 1000000000,
    MAX_QTY: 9999, MAX_ORDERS: 20, EXPIRE_MS: 7 * 24 * 3600 * 1000, TICK_CHECK: 100
  }
  var CH = TA.CH
  var CH_STATE = CH.EXCHANGE_STATE || 'exchange:state'
  var CH_ACT = CH.EXCHANGE_ACT || 'exchange:act'
  var CH_NEWS = CH.EXCHANGE_NEWS || 'exchange:news'

  // ══════════════════════════════════════════════════════════════
  // 0. 도구
  // ══════════════════════════════════════════════════════════════
  function nowMs() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[거래소] ' + label + ' → ' + e)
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
  // 1. 화폐 — Create: Numismatics (구 경매 서버와 동일 경로)
  //    BankAccount.deduct(int, ReasonHolder.IGNORED) 단일 서명만 쓰고
  //    차감 전후 잔액 델타로 확정한다. 다른 오버로드를 차례로 시도하면
  //    false 반환 뒤 재시도로 이중 차감이 될 수 있어 쓰지 않는다.
  // ══════════════════════════════════════════════════════════════
  var NJ = {
    numismatics: null, bankType: null, reasonHolder: null, bankSavedData: null,
    uuidClass: null, bank: null, lastTry: 0, cache: {}, warns: {}
  }
  var NJ_RETRY_MS = 5000

  function njLoad(path) {
    try { return Java.loadClass(path) } catch (e) { return null }
  }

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
    if (!NJ.bank) njWarn('nobank', '[거래소] Create: Numismatics 은행을 연결하지 못했습니다 — 구매 주문·체결이 잠깁니다. (재시도 중)')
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
      delete NJ.cache[key]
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

  // 단일 서명 deduct(int, ReasonHolder.IGNORED) + 잔액 델타 검증
  function deductMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    njInit()
    if (!NJ.reasonHolder || NJ.reasonHolder.IGNORED === undefined || NJ.reasonHolder.IGNORED === null) {
      njWarn('nosig', '[거래소] ReasonHolder.IGNORED 가 없어 차감을 거부합니다. (Numismatics 버전 확인 필요)')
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
      if (res !== true) njWarn('deductret', '[거래소] deduct 반환값이 true 가 아니지만 잔액은 정확히 줄었습니다. (' + playerName(p) + ', ' + amt + '원)')
      return true
    }
    if (after === before) {
      njWarn('deduct', '[거래소] 출금 실패 (' + playerName(p) + ', ' + amt + '원' + (threw ? ', ' + threw : '') + ')')
      return false
    }
    console.error('[거래소] deduct 잔액 이상 (' + playerName(p) + '): ' + before + ' → ' + after + ' (요청 ' + amt + '원, 반환 ' + res + (threw ? ', 예외 ' + threw : '') + ')')
    njDirty()
    return before - after >= amt
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아이템 인벤토리 — 발밑 드롭 없음, canFit 은 메인 칸(0~35)만
  // ══════════════════════════════════════════════════════════════
  var MAIN_SLOTS = 36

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

  var MAXSTACK_CACHE = {}
  function maxStackOf(rec) {
    var k = String(rec.id) + '' + TA.compsKey(rec.comps)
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

  function canFit(p, rec) {
    if (!p || !rec) return false
    var inv = invOf(p)
    if (!inv) return false
    var size = Math.min(MAIN_SLOTS, invSize(inv))
    var left = Math.max(1, Math.floor(Number(rec.count) || 1))
    var max = maxStackOf(rec)
    var key = String(rec.id) + '' + TA.compsKey(rec.comps)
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

  // 슬롯에서 qty개만 뺀다. 기대 아이템(id+compsKey)이 그대로일 때만 성공.
  // ★ 전량 제거에 inv.setItem(idx, null) 을 쓰면 안 된다 — 바닐라
  //   Inventory.setItem 은 stack.isEmpty() 를 바로 호출해 null 에서
  //   NullPointerException 이 나고, 그게 "가방 내용이 바뀌었습니다" 로
  //   둔갑해 전량 등록(장비 1개 등)이 항상 취소됐다 (2026-12-17).
  //   수량을 0 으로 줄여 빈 스택으로 만드는 Forge 쪽 검증된 방식을 쓴다.
  var lastTakeFail = ''
  function takeSlotQty(p, slot, qty, expectKey) {
    lastTakeFail = ''
    var inv = invOf(p)
    if (!inv) { lastTakeFail = '인벤토리 없음'; return false }
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= invSize(inv)) { lastTakeFail = '슬롯 범위 밖 ' + slot; return false }
    var rec = peekSlot(p, idx)
    if (!rec) { lastTakeFail = '슬롯 ' + idx + ' 비어 있음'; return false }
    if (rec.count < qty) { lastTakeFail = '수량 부족 ' + rec.count + '<' + qty; return false }
    if (expectKey && rec.key !== expectKey) {
      lastTakeFail = '아이템 불일치 slot=' + idx + ' 실제=' + rec.id + ' 기대키≠실제키'
      return false
    }
    var st = stackAt(inv, idx)
    if (!st) { lastTakeFail = '스택 없음 slot=' + idx; return false }
    var remain = rec.count - qty
    try { st.setCount(remain) } catch (e2) {
      lastTakeFail = 'setCount 실패: ' + e2
      return false
    }
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e3) {}
    if (remain === 0) {
      if (!stackAt(inv, idx)) return true
      // 수량 0 인데 칸이 안 비워졌으면 빈 스택 객체로 교체해 본다 (null 금지)
      var empty = null
      try { empty = Item.of('minecraft:air') } catch (e4) { empty = null }
      if (empty) {
        try { inv.setItem(idx, empty) } catch (e5) {}
        try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e6) {}
      }
      if (!stackAt(inv, idx)) return true
      lastTakeFail = '전량 제거 후에도 칸이 비지 않음 slot=' + idx
      return false
    }
    var after = peekSlot(p, idx)
    if (after && after.count === remain && after.key === rec.key) return true
    lastTakeFail = '부분 제거 검증 실패 slot=' + idx
    return false
  }

  // 메인 인벤토리(0~35)에 같은 아이템이 총 몇 개인지 (저널 재개 판정용)
  function invCountOf(p, itemId, comps) {
    var inv = invOf(p)
    if (!inv) return -1
    var size = Math.min(MAIN_SLOTS, invSize(inv))
    var key = String(itemId) + '' + TA.compsKey(comps)
    var total = 0
    for (var i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) continue
      var rec = TA.itemRec(st)
      if (rec && rec.key === key) total += rec.count
    }
    return total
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
  //    exchange_o_<번호>   주문 한 건
  //    exchange_p_<보류id> 우편 발송 보류 한 건
  //    exchange_j_<저널id> 체결/등록 저널 한 건 (j1, j2…)
  //    exchange_oidx/pidx/jidx  id 목록 (길면 ~0,~1… 조각 키로 분할)
  //    exchange_seq/jseq   다음 주문/저널 번호
  //    exchange_idem       처리한 요청 멱등 키 목록 (최근 1000건)
  //  주문 줄: id|side|ownerUuid|ownerName|itemId|count|origCount|comps|
  //           name|grade|enh|price|category|createdAt|expireAt|state|step|reason
  //           state: live / cancelling (step 비트 1 = 에스크로 반환 기록 완료)
  //  보류 줄: pid|uuid|name|kind|itemId|count|comps|name|grade|enh|note|at|
  //           idemKey|fromLabel|title|body   (kind=money 이면 count 가 금액)
  //           제목·본문·멱등 키를 기록에 박아 재시도 때마다 같은 우편이 된다
  //           (구 경매 보류 이관 시 원래 값 그대로 보존하기 위함이기도 하다)
  //  저널 줄: jid|kind|phase|actorUuid|actorName|idem|createdAt|payload(JSON)
  //           phase: prepared(에스크로 전 기록) → escrowed(차감/제거 완료)
  //                  → 단계 완료 후 삭제. 판정 불가면 stuck(관리자 확인)
  // ══════════════════════════════════════════════════════════════
  var KEY_SEQ = 'exchange_seq'
  var KEY_JSEQ = 'exchange_jseq'
  var KEY_OIDX = 'exchange_oidx'
  var KEY_PIDX = 'exchange_pidx'
  var KEY_JIDX = 'exchange_jidx'
  var KEY_IDEM = 'exchange_idem'
  var KEY_MIGRATED = 'exchange_auction_migrated'
  var KV_CHUNK = 12000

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
    return readKey(server, key) === s
  }

  function removeKey(server, key) {
    var data = pdata(server)
    if (!data) return false
    try { if (typeof data.remove === 'function') data.remove(key) } catch (e) {}
    if (readKey(server, key) === '') return true
    return writeKey(server, key, '')
  }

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
    // 행 방지: 깨진 청크 수로 무한에 가까운 문자열 누적 루프가 되지 않게 상한을 둔다.
    if (!(n >= 1) || n > 512) return ''
    var parts = []
    for (var i = 0; i < n; i++) {
      var part = readKey(server, key + '~' + i)
      if (!part && i < n - 1) return ''
      parts.push(part)
    }
    return parts.join('')
  }

  function kvDel(server, key) {
    var head = readKey(server, key)
    if (head.substring(0, 3) === '~c:') {
      var n = Math.floor(TA.numOf(head.substring(3), 0))
      if (n >= 1 && n <= 512) {
        for (var i = 0; i < n; i++) removeKey(server, key + '~' + i)
      }
    }
    return removeKey(server, key)
  }

  function allKeys(server) {
    var data = pdata(server)
    var keys = []
    if (!data) return keys
    try {
      var all = null
      if (typeof data.getAllKeys === 'function') all = data.getAllKeys()
      else if (typeof data.keySet === 'function') all = data.keySet()
      if (!all) return keys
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
      return []
    }
    return keys
  }

  var ORDERS = []
  var PENDING = []
  var JOURNALS = []
  var IDEMS = [] // {uuid, idem, at}
  var loaded = false
  var storageBroken = false
  var processing = false // 저널/만료 재개 재진입 방지

  function orderFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 16) return null
    return {
      id: String(f[0]),
      side: String(f[1]) === 'buy' ? 'buy' : 'sell',
      ownerUuid: String(f[2]),
      ownerName: String(f[3]),
      itemId: String(f[4]),
      count: Math.max(0, Math.floor(TA.numOf(f[5], 0))),
      origCount: Math.max(1, Math.floor(TA.numOf(f[6], 1))),
      comps: String(f[7]),
      name: String(f[8] || f[4]),
      grade: String(f[9]),
      enh: Math.floor(TA.numOf(f[10], 0)),
      price: Math.floor(TA.numOf(f[11], 0)),
      category: String(f[12] || 'etc'),
      createdAt: Math.floor(TA.numOf(f[13], 0)),
      expireAt: Math.floor(TA.numOf(f[14], 0)),
      state: String(f[15] || 'live'),
      step: f.length > 16 ? Math.floor(TA.numOf(f[16], 0)) : 0,
      reason: f.length > 17 ? String(f[17]) : '',
      ver: f.length > 18 ? Math.floor(TA.numOf(f[18], 0)) : 0
    }
  }

  function orderToLine(o) {
    return TA.packRec([o.id, o.side, o.ownerUuid, o.ownerName, o.itemId, o.count, o.origCount,
      o.comps, o.name, o.grade, o.enh, o.price, o.category, o.createdAt, o.expireAt, o.state,
      Math.floor(Number(o.step) || 0), String(o.reason || ''), Math.floor(Number(o.ver) || 0)])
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
      at: Math.floor(TA.numOf(f[11], 0)),
      idemKey: f.length > 12 ? String(f[12]) : '',
      fromLabel: f.length > 13 ? String(f[13]) : '',
      title: f.length > 14 ? String(f[14]) : '',
      body: f.length > 15 ? String(f[15]) : ''
    }
  }

  function pendingToLine(m) {
    return TA.packRec([m.pid, m.uuid, m.owner, m.kind, m.itemId, m.count, m.comps, m.name, m.grade,
      m.enh, m.note, m.at, m.idemKey || '', m.fromLabel || '', m.title || '', m.body || ''])
  }

  function journalFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 8) return null
    var payload = null
    try { payload = JSON.parse(String(f[7])) } catch (e) { payload = null }
    if (!payload || typeof payload !== 'object') return null
    return {
      jid: String(f[0]),
      kind: String(f[1]),
      phase: String(f[2]),
      actorUuid: String(f[3]),
      actorName: String(f[4]),
      idem: String(f[5]),
      createdAt: Math.floor(TA.numOf(f[6], 0)),
      payload: payload
    }
  }

  function journalToLine(J) {
    return TA.packRec([J.jid, J.kind, J.phase, J.actorUuid, J.actorName, J.idem, J.createdAt,
      JSON.stringify(J.payload)])
  }

  function findOrder(id) {
    var want = String(id)
    for (var i = 0; i < ORDERS.length; i++) {
      if (ORDERS[i].id === want) return ORDERS[i]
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

  function findJournal(jid) {
    var want = String(jid)
    for (var i = 0; i < JOURNALS.length; i++) {
      if (JOURNALS[i].jid === want) return JOURNALS[i]
    }
    return null
  }

  function saveOrder(server, o) {
    return kvPut(server, 'exchange_o_' + o.id, orderToLine(o))
  }

  function saveOrderIndex(server) {
    var ids = []
    for (var i = 0; i < ORDERS.length; i++) ids.push(ORDERS[i].id)
    return kvPut(server, KEY_OIDX, ids.join('\n'))
  }

  function savePendingEntry(server, m) {
    return kvPut(server, 'exchange_p_' + m.pid, pendingToLine(m))
  }

  function savePendingIndex(server) {
    var ids = []
    for (var i = 0; i < PENDING.length; i++) ids.push(PENDING[i].pid)
    return kvPut(server, KEY_PIDX, ids.join('\n'))
  }

  function saveJournal(server, J) {
    return kvPut(server, 'exchange_j_' + J.jid, journalToLine(J))
  }

  function saveJournalIndex(server) {
    var ids = []
    for (var i = 0; i < JOURNALS.length; i++) ids.push(JOURNALS[i].jid)
    return kvPut(server, KEY_JIDX, ids.join('\n'))
  }

  function dropOrder(server, id) {
    var want = String(id)
    var idx = -1
    for (var i = 0; i < ORDERS.length; i++) {
      if (ORDERS[i].id === want) { idx = i; break }
    }
    if (idx < 0) return false
    ORDERS.splice(idx, 1)
    var okIdx = saveOrderIndex(server)
    kvDel(server, 'exchange_o_' + want)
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
    kvDel(server, 'exchange_p_' + want)
    return okIdx
  }

  function dropJournal(server, jid) {
    var want = String(jid)
    var idx = -1
    for (var i = 0; i < JOURNALS.length; i++) {
      if (JOURNALS[i].jid === want) { idx = i; break }
    }
    if (idx < 0) return false
    JOURNALS.splice(idx, 1)
    var okIdx = saveJournalIndex(server)
    kvDel(server, 'exchange_j_' + want)
    return okIdx
  }

  function nextSeq(server, key, existsFn, prefix) {
    var data = pdata(server)
    var cur = 1
    try { cur = Math.max(1, Math.floor(Number(data.getInt(key)) || 1)) } catch (e) { cur = 1 }
    var guard = 0
    while ((existsFn(String(cur)) || kvGet(server, prefix + cur)) && guard < 100000) {
      cur++
      guard++
    }
    try { data.putInt(key, cur + 1) } catch (e2) {}
    return cur
  }

  function nextOrderId(server) {
    return String(nextSeq(server, KEY_SEQ, findOrder, 'exchange_o_'))
  }

  function nextJournalId(server) {
    // 저널 id 는 'j' 접두사 — 주문 번호와 관리자 명령에서 구분된다
    var data = pdata(server)
    var cur = 1
    try { cur = Math.max(1, Math.floor(Number(data.getInt(KEY_JSEQ)) || 1)) } catch (e) { cur = 1 }
    var guard = 0
    while ((findJournal('j' + cur) || kvGet(server, 'exchange_j_j' + cur)) && guard < 100000) {
      cur++
      guard++
    }
    try { data.putInt(KEY_JSEQ, cur + 1) } catch (e2) {}
    return 'j' + cur
  }

  // ── 요청 멱등 키 ────────────────────────────────────────────────
  function idemSeen(uuid, idem) {
    if (!idem) return false
    for (var j = 0; j < JOURNALS.length; j++) {
      if (JOURNALS[j].actorUuid === String(uuid) && JOURNALS[j].idem === String(idem)) return true
    }
    for (var i = 0; i < IDEMS.length; i++) {
      if (IDEMS[i].uuid === String(uuid) && IDEMS[i].idem === String(idem)) return true
    }
    return false
  }

  function saveIdems(server) {
    var lines = []
    for (var i = 0; i < IDEMS.length; i++) {
      lines.push(TA.packRec([IDEMS[i].uuid, IDEMS[i].idem, IDEMS[i].at]))
    }
    return kvPut(server, KEY_IDEM, lines.join('\n'))
  }

  function idemRecord(server, uuid, idem) {
    if (!idem) return true
    // 저널 스캔(idemSeen)이 아니라 목록만 본다 — 방금 만든 저널 때문에 기록을 건너뛰면 안 된다
    for (var i = 0; i < IDEMS.length; i++) {
      if (IDEMS[i].uuid === String(uuid) && IDEMS[i].idem === String(idem)) return true
    }
    IDEMS.push({ uuid: String(uuid), idem: String(idem), at: nowMs() })
    while (IDEMS.length > 1000) IDEMS.shift()
    return saveIdems(server)
  }

  function idemForget(server, uuid, idem) {
    if (!idem) return
    var changed = false
    for (var i = IDEMS.length - 1; i >= 0; i--) {
      if (IDEMS[i].uuid === String(uuid) && IDEMS[i].idem === String(idem)) {
        IDEMS.splice(i, 1)
        changed = true
      }
    }
    if (changed) saveIdems(server)
  }

  // 인덱스에 없는데 본문만 남은 항목(저장 도중 종료 등)을 되살린다
  function scanOrphans(server) {
    var keys = allKeys(server)
    var found = 0
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i]
      if (k.indexOf('~') >= 0) continue
      if (k.substring(0, 11) === 'exchange_o_') {
        var oid = k.substring(11)
        if (!oid || findOrder(oid)) continue
        var o = orderFromLine(kvGet(server, k))
        if (o && o.id === oid) { ORDERS.push(o); found++ }
      } else if (k.substring(0, 11) === 'exchange_p_') {
        var pid = k.substring(11)
        if (!pid || findPending(pid)) continue
        var m = pendingFromLine(kvGet(server, k))
        if (m && m.pid === pid) { PENDING.push(m); found++ }
      } else if (k.substring(0, 11) === 'exchange_j_') {
        var jid = k.substring(11)
        if (!jid || findJournal(jid)) continue
        var J = journalFromLine(kvGet(server, k))
        if (J && J.jid === jid) { JOURNALS.push(J); found++ }
      }
    }
    if (found > 0) {
      console.info('[거래소] 인덱스에 없던 항목 ' + found + '건을 복구했습니다.')
      saveOrderIndex(server)
      savePendingIndex(server)
      saveJournalIndex(server)
    }
    return found
  }

  function loadAll(server) {
    ORDERS = []
    PENDING = []
    JOURNALS = []
    IDEMS = []
    storageBroken = false
    var i
    var oids = TA.splitLines(kvGet(server, KEY_OIDX))
    for (i = 0; i < oids.length; i++) {
      var o = orderFromLine(kvGet(server, 'exchange_o_' + oids[i]))
      if (o && !findOrder(o.id)) ORDERS.push(o)
      else if (!o) console.error('[거래소] 주문 #' + oids[i] + ' 본문을 읽지 못했습니다.')
    }
    var pids = TA.splitLines(kvGet(server, KEY_PIDX))
    for (i = 0; i < pids.length; i++) {
      var m = pendingFromLine(kvGet(server, 'exchange_p_' + pids[i]))
      if (m && !findPending(m.pid)) PENDING.push(m)
      else if (!m) console.error('[거래소] 보류 항목 ' + pids[i] + ' 본문을 읽지 못했습니다.')
    }
    var jids = TA.splitLines(kvGet(server, KEY_JIDX))
    for (i = 0; i < jids.length; i++) {
      var J = journalFromLine(kvGet(server, 'exchange_j_' + jids[i]))
      if (J && !findJournal(J.jid)) JOURNALS.push(J)
      else if (!J) console.error('[거래소] 저널 ' + jids[i] + ' 본문을 읽지 못했습니다.')
    }
    var idemLines = TA.splitLines(kvGet(server, KEY_IDEM))
    for (i = 0; i < idemLines.length; i++) {
      var f = TA.unpackRec(idemLines[i])
      if (f.length >= 2 && f[0] && f[1]) {
        IDEMS.push({ uuid: String(f[0]), idem: String(f[1]), at: Math.floor(TA.numOf(f[2], 0)) })
      }
    }
    scanOrphans(server)
    // 구 경매 데이터가 남아 있으면 마이그레이션 (실패하면 auction 키 보존 + 변경 잠금)
    if (!migrateAuction(server)) {
      storageBroken = true
      console.error('[거래소] 구 경매 데이터 마이그레이션에 실패했습니다. 구 데이터는 보존했고, 거래소 변경 동작을 잠급니다.')
    }
    loaded = true
  }

  function ensureLoaded(server) {
    if (!loaded) loadAll(server)
    return !storageBroken
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 우편 발송 보류 큐 — 모든 지급은 여기를 거쳐 우편함으로 간다
  //    기록 먼저(보류 큐 저장) → 발송 → 기록 삭제. 보류 1건 = 우편 1통.
  //    멱등 키·제목·본문은 보류 기록에 박혀 있어 재시도 때마다 동일하다.
  // ══════════════════════════════════════════════════════════════
  var MAIL_MAX_MONEY = 1000000000
  var pendingRetryAt = {}
  var mailWarnAt = 0

  function mailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendSystemMail === 'function') return m.srv
    } catch (e) {}
    return null
  }

  function describePending(m) {
    if (m.kind === 'money') return (m.note || '거래소 정산금') + ' ' + TA.fmtMoney(m.count) + '원'
    return (m.note || '거래소 아이템') + ' — ' + (m.name || m.itemId) + ' x' + m.count
  }

  // 보류 항목을 만든다. 같은 pid 가 이미 있으면 그대로 쓴다(멱등).
  // opts: {idemKey, fromLabel, title, body} — 구 경매 이관 때 원래 값 보존용.
  // 저장에 실패하면 null — 호출자는 단계를 진행시키지 말고 나중에 다시 시도해야 한다.
  function addPending(server, pid, uuid, owner, kind, rec, note, opts) {
    if (!uuid || !pid) return null
    var existing = findPending(pid)
    if (existing) return existing
    var o = opts || {}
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
      at: nowMs(),
      idemKey: String(o.idemKey || ('exchange-pending:' + pid)),
      fromLabel: String(o.fromLabel || '거래소'),
      title: '',
      body: ''
    }
    if (kind === 'money') {
      m.count = Math.max(1, Math.floor(Number(rec) || 0))
      if (!m.note) m.note = '거래소 정산금'
    } else {
      if (!rec || !rec.id) return null
      m.itemId = String(rec.id)
      m.count = Math.max(1, Math.floor(Number(rec.count) || 1))
      m.comps = String(rec.comps || '')
      m.name = String(rec.name || rec.id)
      m.grade = String(rec.grade || '')
      m.enh = Math.floor(Number(rec.enh) || 0)
    }
    m.title = String(o.title || ('[거래소] ' + String(m.note || '지급'))).substring(0, 40)
    m.body = String(o.body || (describePending(m) + '\n거래소에서 보낸 우편입니다.'))
    if (m.body.length > 300) m.body = m.body.substring(0, 300)
    PENDING.push(m)
    if (!savePendingEntry(server, m) || !savePendingIndex(server)) {
      PENDING.splice(PENDING.length - 1, 1)
      kvDel(server, 'exchange_p_' + m.pid)
      console.error('[거래소] 보류 항목 저장 실패 (' + m.pid + ') — 지급을 보류하고 재시도합니다.')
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

  // 보류 큐를 우편으로 보낸다. onlyUuid 가 있으면 그 사람 것만.
  // 반환: 처리한 우편 수 (이미 보냈던 것 duplicate 포함)
  function trySendPending(server, onlyUuid) {
    if (storageBroken) return 0
    var api = mailApi()
    if (!api) {
      if (PENDING.length > 0 && nowMs() - mailWarnAt > 300000) {
        mailWarnAt = nowMs()
        console.error('[거래소] 우편 시스템(global.Mail.srv)이 없어 지급 ' + PENDING.length + '건이 보류 중입니다.')
      }
      return 0
    }
    var now = nowMs()
    var sent = 0
    var blockedUuid = {}
    var queue = PENDING.slice()
    for (var i = 0; i < queue.length; i++) {
      var m = queue[i]
      if (onlyUuid && m.uuid !== String(onlyUuid)) continue
      if (blockedUuid[m.uuid]) continue
      if (!onlyUuid && pendingRetryAt[m.uuid] && pendingRetryAt[m.uuid] > now) continue
      if (!findPending(m.pid)) continue

      var items = []
      var money = 0
      if (m.kind === 'money') {
        money = m.count
        if (!(money >= 1) || money > MAIL_MAX_MONEY) {
          njWarn('badmoney-' + m.pid, '[거래소] 보류 금액이 올바르지 않습니다 (' + m.pid + ', ' + money + '원) — 보류 유지')
          continue
        }
      } else {
        // 레코드({id,count,comps})로 넘긴다 — 수량이 스택 상한(64)을 넘는
        // 구매 주문 체결분(최대 9999)도 우편 한 통에 그대로 실린다.
        // 등급/강화는 등록 때 컴포넌트에서 읽은 값이라 표시 위조가 아니다.
        if (!TA.itemExists(m.itemId)) {
          njWarn('baditem-' + m.pid, '[거래소] 보류 아이템을 만들 수 없습니다 (' + m.pid + ', ' + m.itemId + ') — 보류 유지')
          continue
        }
        items.push({ id: m.itemId, count: m.count, comps: m.comps, name: m.name, grade: m.grade, enh: m.enh })
      }
      var res = null
      try {
        res = api.sendSystemMail(server, {
          toUuid: m.uuid,
          toName: m.owner,
          fromLabel: m.fromLabel || '거래소',
          title: m.title || ('[거래소] ' + String(m.note || '지급')).substring(0, 40),
          body: m.body || describePending(m),
          items: items,
          money: money,
          idemKey: m.idemKey || ('exchange-pending:' + m.pid),
          expireDays: 0
        })
      } catch (e) {
        res = { ok: false, why: String(e) }
      }
      if (res && res.ok) {
        dropPending(server, m.pid)
        delete pendingRetryAt[m.uuid]
        sent++
        if (!res.duplicate) {
          var p = playerByUuid(server, m.uuid)
          if (p) tell(p, '[' + (m.fromLabel || '거래소') + '] ' + String(m.note || '지급') + ' 우편이 도착했습니다. (/우편함)')
        }
      } else {
        pendingRetryAt[m.uuid] = now + 60000
        blockedUuid[m.uuid] = true
        njWarn('mailfail-' + m.uuid, '[거래소] 우편 발송 보류 (' + m.owner + ', ' + m.pid +
          (res && res.code ? ', ' + res.code : '') + '): ' + (res && res.why ? res.why : '실패'))
      }
    }
    return sent
  }

  function queueItem(server, pid, uuid, name, rec, note, opts) {
    var m = addPending(server, pid, uuid, name, 'item', rec, note, opts)
    if (!m) return false
    trySendPending(server, uuid)
    return true
  }

  function queueMoney(server, pid, uuid, name, amount, note, opts) {
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return true
    var part = 0
    var left = amt
    // 행 방지: chunk 가 0 이하로 계산되는 비정상 값에서도 루프가 끝나게 횟수를 제한한다.
    while (left > 0 && part < 10000) {
      var chunk = Math.min(left, MAIL_MAX_MONEY)
      var partPid = part === 0 ? pid : (pid + '-part' + (part + 1))
      var partOpts = opts
      if (opts && part > 0 && opts.idemKey) {
        partOpts = {
          idemKey: opts.idemKey + '-part' + (part + 1),
          fromLabel: opts.fromLabel, title: opts.title, body: opts.body
        }
      }
      if (!addPending(server, partPid, uuid, name, 'money', chunk, note, partOpts)) return false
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
    tell(p, '[거래소] 우편함은 /우편함 명령으로 열어 주세요.')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 전송 · 알림
  // ══════════════════════════════════════════════════════════════
  function orderRecord(o, meUuid) {
    return TA.packRec([o.id, o.side, o.itemId, o.count, o.origCount, o.comps, o.name, o.grade,
      o.enh, o.price, o.ownerName, o.category, o.createdAt, o.expireAt,
      (o.ownerUuid === meUuid) ? 1 : 0])
  }

  function sendState(server, p, msg) {
    if (!p) return
    ensureLoaded(server)
    var meUuid = uuidOf(p)
    var live = []
    var sorted = ORDERS.slice()
    sorted.sort(function (a, b) {
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt
      return Number(a.id) - Number(b.id)
    })
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].state !== 'live') continue
      live.push(orderRecord(sorted[i], meUuid))
    }
    // NBT 문자열은 writeUTF 64KB 한계가 있어 긴 텍스트를 한 필드에 넣으면
    // 패킷 인코딩 실패로 접속이 끊긴다. 12000자 조각 필드로 나눠 보낸다.
    var payload = {
      open: true,
      meName: TA.esc(playerName(p)),
      isOp: isOp(p),
      balance: balanceOf(p),
      now: nowMs(),
      feePct: E.FEE_PCT,
      maxOrders: E.MAX_ORDERS,
      pendingCount: pendingFor(meUuid).length,
      msg: TA.esc(msg || '')
    }
    var texts = [
      ['ordersText', live.join('\n')],
      ['invText', encodeInv(p)],
      ['logsText', TA.esc(historyTextOf(server, meUuid))]
    ]
    for (var ti = 0; ti < texts.length; ti++) {
      var full = String(texts[ti][1] || '')
      var parts = []
      for (var ci = 0; ci < full.length && parts.length < 512; ci += 12000) {
        parts.push(full.substring(ci, ci + 12000))
      }
      if (parts.length === 0) parts.push('')
      payload[texts[ti][0] + 'Parts'] = parts.length
      for (var pi = 0; pi < parts.length; pi++) payload[texts[ti][0] + pi] = parts[pi]
    }
    try {
      p.sendData(CH_STATE, payload)
    } catch (e) {
      console.error('[거래소] 상태 전송 실패 → ' + e)
    }
  }

  function newsTo(server, uuid, text, kind) {
    var p = playerByUuid(server, uuid)
    if (!p) return
    try {
      p.sendData(CH_NEWS, { text: TA.esc(text), kind: String(kind || 'info') })
    } catch (e) {}
  }

  function itemRecOf(o, count) {
    return {
      id: o.itemId, count: Math.max(1, Math.floor(Number(count) || o.count)),
      comps: o.comps, name: o.name, grade: o.grade, enh: o.enh
    }
  }

  function keyOf(itemId, comps) {
    return String(itemId) + '' + TA.compsKey(comps)
  }

  // ── 거래 기록 (상점 거래기록 방식) — 본인 것만, 최근 200건 ──
  // 줄: hid|시각|상대|구분|아이템ID|개수|금액|표시이름 (packRec 이스케이프)
  // 구분: 구매(-총액) / 판매(+수수료 제외 정산) / 취소·만료(반환, 금액은 예치금 또는 0)
  var HIST_MAX = 200
  function histTimeText(ms) {
    var d = new Date(ms + 9 * 3600 * 1000) // KST
    function p2(n) { return (n < 10 ? '0' : '') + n }
    return p2(d.getUTCMonth() + 1) + '/' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes())
  }
  function addHistory(server, hid, uuid, counter, action, itemId, count, amount, label) {
    if (!uuid) return
    try {
      var key = 'exchange_h_' + uuid
      var cur = kvGet(server, key)
      var lines = cur ? cur.split('\n') : []
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf(hid + '|') === 0) return // 재시도 중복 방지
      }
      lines.unshift(TA.packRec([hid, histTimeText(nowMs()), counter || '', action, itemId,
        Math.max(0, Math.floor(Number(count) || 0)), Math.floor(Number(amount) || 0), label || '']))
      if (lines.length > HIST_MAX) lines = lines.slice(0, HIST_MAX)
      kvPut(server, key, lines.join('\n'))
    } catch (e) { console.error('[거래소] 거래 기록 저장 실패 → ' + e) }
  }
  function historyTextOf(server, uuid) {
    var cur = kvGet(server, 'exchange_h_' + uuid)
    if (!cur) return ''
    var out = []
    var lines = cur.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 8) continue
      out.push(TA.packRec([f[1], f[2], f[3], f[4], f[5], f[6], f[7]]))
    }
    return out.join('\n')
  }
  function recordFill(server, hid, item, qty, price, buyerUuid, buyerName, sellerUuid, sellerName) {
    var total = price * qty
    addHistory(server, hid + '-b', buyerUuid, sellerName, '구매', item.id, qty, -total, item.name)
    addHistory(server, hid + '-s', sellerUuid, buyerName, '판매', item.id, qty, TA.netOf(total), item.name)
    // 체결 시점에는 정산이 우편으로 가므로 잔액 전후는 -1(미확인), 금액/수수료만 기록
    auditLog({ kind: 'exchange_fill_buy', player: buyerName, uuid: buyerUuid, counterparty: sellerName,
      item: item.id, count: qty, amount: -total, balanceBefore: -1, balanceAfter: -1,
      ref: hid, note: '개당 ' + price + '원 · 아이템 우편 정산' })
    auditLog({ kind: 'exchange_fill_sell', player: sellerName, uuid: sellerUuid, counterparty: buyerName,
      item: item.id, count: qty, amount: TA.netOf(total), balanceBefore: -1, balanceAfter: -1,
      ref: hid, note: '개당 ' + price + '원 · 수수료 ' + TA.feeOf(total) + '원 · 돈 우편 정산' })
  }

  function countMine(uuid) {
    var n = 0
    for (var i = 0; i < ORDERS.length; i++) {
      if (ORDERS[i].ownerUuid === uuid && ORDERS[i].state === 'live') n++
    }
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 저널 엔진 — 등록/체결을 단계별로 진행하고 재시작 시 재개한다
  //    prepared : 에스크로(돈 차감/아이템 제거) 전에 기록한 상태
  //    escrowed : 에스크로 완료 기록 — 남은 단계(메이커 차감·지급 큐·
  //               잔량 주문 등록)를 멱등하게 이어서 한다
  //    stuck    : 차감 여부를 판정할 수 없어 관리자 확인이 필요한 상태
  // ══════════════════════════════════════════════════════════════
  function createJournal(server, kind, actorUuid, actorName, idem, payload) {
    var J = {
      jid: nextJournalId(server),
      kind: kind,
      phase: 'prepared',
      actorUuid: String(actorUuid),
      actorName: String(actorName),
      idem: String(idem || ''),
      createdAt: nowMs(),
      payload: payload
    }
    JOURNALS.push(J)
    if (!saveJournal(server, J) || !saveJournalIndex(server)) {
      JOURNALS.splice(JOURNALS.length - 1, 1)
      kvDel(server, 'exchange_j_' + J.jid)
      return null
    }
    return J
  }

  function takeEscrow(server, J, p) {
    var pl = J.payload
    if (pl.escrowType === 'money') return deductMoney(p, pl.escrowAmt)
    return takeSlotQty(p, pl.slot, pl.qty, keyOf(pl.item.id, pl.item.comps))
  }

  // 메이커 주문 잔량을 qty 만큼 줄인다. 이미 줄인 뒤 죽었던 경우도 판정한다.
  // 반환: 'done' | 'gone'(주문 없음/잔량 부족 — 체결 불가) | 'retry'(저장 실패)
  function decrementMaker(server, makerId, qty, makerBefore, makerAfter, makerVerBefore) {
    var maker = findOrder(makerId)
    if (!maker) return makerAfter === 0 ? 'done' : 'gone'
    if (maker.state !== 'live') return 'gone'
    // ver(잔량 변경 횟수)로 '내가 이미 줄인 뒤 죽은 경우'와 '남이 줄인 경우'를 가른다
    if (makerVerBefore !== undefined && makerVerBefore !== null &&
        maker.ver === makerVerBefore + 1 && maker.count === makerAfter) return 'done'
    if (maker.count < qty) return 'gone'
    maker.count -= qty
    maker.ver = Math.floor(Number(maker.ver) || 0) + 1
    if (maker.count === 0) {
      if (!dropOrder(server, maker.id)) {
        // dropOrder 가 메모리에서 이미 뺐을 수 있다 — 되살려 다음에 재시도
        if (!findOrder(maker.id)) {
          maker.count += qty
          maker.ver -= 1
          ORDERS.push(maker)
          saveOrder(server, maker)
          saveOrderIndex(server)
        }
        return 'retry'
      }
      return 'done'
    }
    if (!saveOrder(server, maker)) {
      maker.count += qty
      maker.ver -= 1
      return 'retry'
    }
    return 'done'
  }

  function legItemRec(pl, qty) {
    return {
      id: pl.item.id, count: qty, comps: pl.item.comps,
      name: pl.item.name, grade: pl.item.grade, enh: pl.item.enh
    }
  }

  // 자동 체결 한 다리(leg) 지급: 아이템은 구매자 우편, 대금은 수수료 떼고 판매자 우편
  function processPlaceLeg(server, J, leg, idx) {
    var pl = J.payload
    if ((leg.step & 7) === 7) return true
    if (!(leg.step & 1)) {
      var dec = decrementMaker(server, leg.makerId, leg.qty, leg.makerBefore, leg.makerAfter, leg.makerVerBefore)
      if (dec === 'retry') return false
      if (dec === 'gone') {
        // 메이커 주문이 취소/만료 등으로 사라졌다 — 테이커 에스크로를 돌려준다
        var refundPid = 'x' + J.jid + '-l' + idx + '-refund'
        var okRefund
        if (pl.side === 'sell') {
          okRefund = queueItem(server, refundPid, J.actorUuid, J.actorName,
            legItemRec(pl, leg.qty), '거래소 체결 취소 반환')
        } else {
          okRefund = queueMoney(server, refundPid, J.actorUuid, J.actorName,
            leg.price * leg.qty, '거래소 체결 취소 환불')
        }
        if (!okRefund) return false
        leg.step = 7
        leg.aborted = 1
        saveJournal(server, J)
        console.error('[거래소] 저널 ' + J.jid + ' 다리 ' + idx + ' 메이커 주문 #' + leg.makerId +
          ' 가 사라져 테이커 에스크로를 반환했습니다.')
        return true
      }
      leg.step = leg.step | 1
      saveJournal(server, J)
    }
    if (!(leg.step & 2)) {
      if (!queueItem(server, 'x' + J.jid + '-l' + idx + '-item', leg.buyerUuid, leg.buyerName,
        legItemRec(pl, leg.qty), '거래소 체결')) return false
      leg.step = leg.step | 2
      saveJournal(server, J)
    }
    if (!(leg.step & 4)) {
      var total = leg.price * leg.qty
      var fee = TA.feeOf(total)
      var net = TA.netOf(total)
      if (!queueMoney(server, 'x' + J.jid + '-l' + idx + '-pay', leg.sellerUuid, leg.sellerName,
        net, '거래소 판매 정산(수수료 ' + TA.fmtMoney(fee) + '원)')) return false
      leg.step = leg.step | 4
      saveJournal(server, J)
      recordFill(server, 'x' + J.jid + '-l' + idx, pl.item, leg.qty, leg.price,
        leg.buyerUuid, leg.buyerName, leg.sellerUuid, leg.sellerName)
      if (leg.sellerUuid !== J.actorUuid) {
        newsTo(server, leg.sellerUuid, pl.item.name + ' x' + leg.qty + ' 체결 — ' +
          TA.fmtMoney(net) + '원 정산 우편 발송', 'sold')
      }
      if (leg.buyerUuid !== J.actorUuid) {
        newsTo(server, leg.buyerUuid, pl.item.name + ' x' + leg.qty + ' 체결 — 우편함에서 받으세요', 'bought')
      }
      console.info('[거래소] 자동 체결 ' + pl.item.name + ' x' + leg.qty + ' @' + leg.price +
        '원 (판매 ' + leg.sellerName + ' → 구매 ' + leg.buyerName + ', 수수료 ' + fee + '원)')
    }
    return true
  }

  function processPlaceJournal(server, J) {
    var pl = J.payload
    var i
    for (i = 0; i < pl.legs.length; i++) {
      if (!processPlaceLeg(server, J, pl.legs[i], i)) return false
    }
    if (pl.residual > 0 && !(pl.step & 2)) {
      if (!findOrder(pl.residualOrderId)) {
        var o = {
          id: String(pl.residualOrderId),
          side: pl.side,
          ownerUuid: J.actorUuid,
          ownerName: J.actorName,
          itemId: pl.item.id,
          count: pl.residual,
          origCount: pl.qty,
          comps: pl.item.comps,
          name: pl.item.name,
          grade: pl.item.grade,
          enh: pl.item.enh,
          price: pl.price,
          category: pl.category,
          createdAt: J.createdAt,
          expireAt: J.createdAt + E.EXPIRE_MS,
          state: 'live',
          step: 0,
          reason: '',
          ver: 0
        }
        ORDERS.push(o)
        if (!saveOrder(server, o) || !saveOrderIndex(server)) {
          ORDERS.splice(ORDERS.length - 1, 1)
          kvDel(server, 'exchange_o_' + o.id)
          return false
        }
      }
      pl.step = pl.step | 2
      saveJournal(server, J)
    }
    dropJournal(server, J.jid)
    return true
  }

  function processFillJournal(server, J) {
    var pl = J.payload
    if (!(pl.step & 1)) {
      var dec = decrementMaker(server, pl.makerId, pl.qty, pl.makerBefore, pl.makerAfter, pl.makerVerBefore)
      if (dec === 'retry') return false
      if (dec === 'gone') {
        // 메이커 주문이 사라졌다 — 테이커 에스크로 전액 반환 후 종료
        var okRefund
        if (pl.escrowType === 'money') {
          okRefund = queueMoney(server, 'x' + J.jid + '-refund', J.actorUuid, J.actorName,
            pl.escrowAmt, '거래소 체결 취소 환불')
        } else {
          okRefund = queueItem(server, 'x' + J.jid + '-refund', J.actorUuid, J.actorName,
            legItemRec(pl, pl.qty), '거래소 체결 취소 반환')
        }
        if (!okRefund) return false
        console.error('[거래소] 저널 ' + J.jid + ' 메이커 주문 #' + pl.makerId +
          ' 가 사라져 테이커 에스크로를 반환했습니다.')
        dropJournal(server, J.jid)
        return true
      }
      pl.step = pl.step | 1
      saveJournal(server, J)
    }
    if (!(pl.step & 2)) {
      var total = pl.price * pl.qty
      var fee = TA.feeOf(total)
      var net = TA.netOf(total)
      if (!queueMoney(server, 'x' + J.jid + '-pay', pl.sellerUuid, pl.sellerName,
        net, '거래소 판매 정산(수수료 ' + TA.fmtMoney(fee) + '원)')) return false
      pl.step = pl.step | 2
      saveJournal(server, J)
      console.info('[거래소] 수동 체결 ' + pl.item.name + ' x' + pl.qty + ' @' + pl.price +
        '원 (판매 ' + pl.sellerName + ' → 구매 ' + pl.buyerName + ', 수수료 ' + fee + '원)')
    }
    if (!(pl.step & 4)) {
      var rec = legItemRec(pl, pl.qty)
      var receiver = playerByUuid(server, pl.buyerUuid)
      if (pl.itemPhase === 'delivering') {
        // 인벤 지급 직전/직후에 죽은 경우 — 인벤 수량으로 판정, 아니면 우편
        var have = receiver ? invCountOf(receiver, pl.item.id, pl.item.comps) : -1
        if (!(have >= 0 && have >= (pl.invBefore || 0) + pl.qty)) {
          if (!queueItem(server, 'x' + J.jid + '-item', pl.buyerUuid, pl.buyerName, rec, '거래소 체결')) return false
          console.error('[거래소] 저널 ' + J.jid + ' 인벤 지급 여부를 확정할 수 없어 우편으로 보냈습니다. ' +
            '(중복 지급이면 회수해 주세요 — 구매자 ' + pl.buyerName + ')')
        }
      } else {
        // 수동 체결 아이템도 자동 체결과 마찬가지로 항상 우편으로 지급한다.
        // (itemPhase='delivering' 인 구 저널만 위 분기에서 기존 방식대로
        //  판정해 중복 지급/소실을 막는다.)
        if (!queueItem(server, 'x' + J.jid + '-item', pl.buyerUuid, pl.buyerName, rec, '거래소 체결')) return false
      }
      pl.step = pl.step | 4
      saveJournal(server, J)
      recordFill(server, 'x' + J.jid, pl.item, pl.qty, pl.price,
        pl.buyerUuid, pl.buyerName, pl.sellerUuid, pl.sellerName)
      if (pl.sellerUuid !== J.actorUuid) {
        newsTo(server, pl.sellerUuid, pl.item.name + ' x' + pl.qty + ' 체결 — ' +
          TA.fmtMoney(TA.netOf(pl.price * pl.qty)) + '원 정산 우편 발송', 'sold')
      }
      if (pl.buyerUuid !== J.actorUuid) {
        newsTo(server, pl.buyerUuid, pl.item.name + ' x' + pl.qty + ' 체결 — 우편함에서 받으세요', 'bought')
      }
    }
    dropJournal(server, J.jid)
    return true
  }

  function processJournalSteps(server, J) {
    if (J.kind === 'place') return processPlaceJournal(server, J)
    if (J.kind === 'fill') return processFillJournal(server, J)
    return false
  }

  // prepared 저널 재개 판정 — 에스크로가 실제로 빠졌는지 잔액/슬롯으로 확인
  function resolvePrepared(server, J) {
    var pl = J.payload
    var actor = playerByUuid(server, J.actorUuid)
    if (!actor) return false // 접속하면 다음 틱/동작 때 판정
    var taken = null // true=빠짐, false=안 빠짐, null=판정 불가
    if (pl.escrowType === 'money') {
      var bal = balanceOf(actor)
      if (bal < 0) return false
      if (bal === pl.balanceBefore) taken = false
      else if (bal === pl.balanceBefore - pl.escrowAmt) taken = true
    } else {
      var rec = peekSlot(actor, pl.slot)
      var cur = (rec && rec.key === keyOf(pl.item.id, pl.item.comps)) ? rec.count : 0
      if (rec && rec.key === keyOf(pl.item.id, pl.item.comps) && cur === pl.slotCountBefore) taken = false
      else if (cur === pl.slotCountBefore - pl.qty) taken = true
    }
    if (taken === false) {
      console.info('[거래소] 중단됐던 저널 ' + J.jid + ' (' + J.actorName + ') 는 에스크로 전이라 취소했습니다.')
      idemForget(server, J.actorUuid, J.idem)
      dropJournal(server, J.jid)
      newsTo(server, J.actorUuid, '중단됐던 거래소 요청이 취소됐습니다. 다시 시도해 주세요.', 'info')
      return true
    }
    if (taken === true) {
      J.phase = 'escrowed'
      saveJournal(server, J)
      console.info('[거래소] 중단됐던 저널 ' + J.jid + ' (' + J.actorName + ') 를 이어서 처리합니다.')
      return processJournalSteps(server, J)
    }
    J.phase = 'stuck'
    saveJournal(server, J)
    console.error('[거래소] 저널 ' + J.jid + ' (' + J.actorName + ', ' + J.kind + ') 의 에스크로 차감 여부를 ' +
      '판정할 수 없어 보류합니다. 잔액/가방을 확인한 뒤 /거래소 관리 정산재개 ' + J.jid +
      ' (차감됐음) 또는 강제취소 ' + J.jid + ' (차감 안 됐음) 로 처리해 주세요.')
    newsTo(server, J.actorUuid, '거래소 요청 확인이 필요합니다. 관리자에게 알려 주세요. (' + J.jid + ')', 'info')
    return false
  }

  function processJournal(server, J) {
    if (J.phase === 'prepared') return resolvePrepared(server, J)
    if (J.phase === 'escrowed') return processJournalSteps(server, J)
    return false // stuck — 관리자 처리 전용
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 취소 · 만료 — 에스크로 반환은 보류 큐(우편) 경유, 단계 기록
  // ══════════════════════════════════════════════════════════════
  function processCancelOrder(server, o) {
    if (!o || o.state !== 'cancelling') return false
    if (!(o.step & 1)) {
      var prefix = o.reason === 'expire' ? 'expire-' : (o.reason === 'admin' ? 'admincancel-' : 'cancel-')
      var note = o.reason === 'expire' ? '거래소 주문 만료 반환'
        : (o.reason === 'admin' ? '거래소 관리자 취소 반환' : '거래소 주문 취소 반환')
      var ok
      if (o.side === 'sell') {
        ok = queueItem(server, prefix + o.id + '-item', o.ownerUuid, o.ownerName,
          itemRecOf(o, o.count), note)
      } else {
        ok = queueMoney(server, prefix + o.id + '-money', o.ownerUuid, o.ownerName,
          o.price * o.count, note)
      }
      if (!ok) return false
      o.step = o.step | 1
      saveOrder(server, o)
      addHistory(server, prefix + o.id, o.ownerUuid, '', o.reason === 'expire' ? '만료' : '취소',
        o.itemId, o.count, o.side === 'buy' ? o.price * o.count : 0, o.name)
      auditLog({ kind: o.reason === 'expire' ? 'exchange_expire' : (o.reason === 'admin' ? 'exchange_admin_cancel' : 'exchange_cancel'),
        player: o.ownerName, uuid: o.ownerUuid, counterparty: '거래소', item: o.itemId, count: o.count,
        amount: o.side === 'buy' ? o.price * o.count : 0, balanceBefore: -1, balanceAfter: -1,
        ref: o.id, note: (o.side === 'buy' ? '구매' : '판매') + ' 주문 · 개당 ' + o.price + '원 · 에스크로 우편 반환' })
      newsTo(server, o.ownerUuid, o.name + ' 주문이 ' +
        (o.reason === 'expire' ? '만료' : '취소') + '돼 에스크로가 우편으로 반환됩니다.', o.reason === 'expire' ? 'expired' : 'cancel')
    }
    dropOrder(server, o.id)
    return true
  }

  function orderReferencedByJournal(id) {
    var want = String(id)
    for (var i = 0; i < JOURNALS.length; i++) {
      var J = JOURNALS[i]
      var pl = J.payload || {}
      if (J.kind === 'fill' && String(pl.makerId) === want) return J
      if (J.kind === 'place' && pl.legs) {
        for (var j = 0; j < pl.legs.length; j++) {
          if (String(pl.legs[j].makerId) === want && (pl.legs[j].step & 7) !== 7) return J
        }
      }
    }
    return null
  }

  function startCancel(server, o, reason) {
    o.state = 'cancelling'
    o.step = 0
    o.reason = reason
    if (!saveOrder(server, o)) {
      o.state = 'live'
      o.reason = ''
      return false
    }
    processCancelOrder(server, o)
    return true
  }

  function expireDue(server) {
    var now = nowMs()
    var due = []
    var i
    for (i = 0; i < ORDERS.length; i++) {
      if (ORDERS[i].state === 'live' && ORDERS[i].expireAt > 0 && ORDERS[i].expireAt <= now &&
          !orderReferencedByJournal(ORDERS[i].id)) {
        due.push(ORDERS[i].id)
      }
    }
    var n = 0
    for (i = 0; i < due.length; i++) {
      var o = findOrder(due[i])
      if (o && o.state === 'live' && startCancel(server, o, 'expire')) n++
    }
    if (n > 0) console.info('[거래소] 주문 ' + n + '건 만료 반환')
    return n
  }

  // 저널 재개 + 취소 재개 + 만료. 동작/틱/로드 때마다 먼저 부른다.
  function processAll(server) {
    if (processing) return 0
    if (!ensureLoaded(server)) return 0
    processing = true
    var n = 0
    try {
      var journals = JOURNALS.slice()
      var i
      for (i = 0; i < journals.length; i++) {
        var J = findJournal(journals[i].jid)
        if (J && processJournal(server, J)) n++
      }
      var orders = ORDERS.slice()
      for (i = 0; i < orders.length; i++) {
        var o = findOrder(orders[i].id)
        if (o && o.state === 'cancelling' && processCancelOrder(server, o)) n++
      }
      n += expireDue(server)
    } finally {
      processing = false
    }
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 동작 — 주문 등록(자동 체결) / 수동 체결 / 취소
  // ══════════════════════════════════════════════════════════════
  function validPriceQty(price, qty) {
    if (!(price >= E.MIN_PRICE) || price > E.MAX_PRICE) {
      return '개당 가격은 ' + TA.fmtMoney(E.MIN_PRICE) + '원 ~ ' + TA.fmtMoney(E.MAX_PRICE) + '원 사이로 정해 주세요.'
    }
    if (!(qty >= 1) || qty > E.MAX_QTY) {
      return '수량은 1 ~ ' + TA.fmtMoney(E.MAX_QTY) + '개 사이로 정해 주세요.'
    }
    if (qty > Math.floor(E.MAX_TOTAL / price)) {
      return '주문 총액이 ' + TA.fmtMoney(E.MAX_TOTAL) + '원을 넘을 수 없습니다.'
    }
    return ''
  }

  // 반대쪽 기존 주문과 가격 교차하는 체결 계획 (최선가 → 오래된 순)
  function planMatches(side, itemKey, price, qty, meUuid) {
    var now = nowMs()
    var cands = []
    for (var i = 0; i < ORDERS.length; i++) {
      var o = ORDERS[i]
      if (o.state !== 'live' || o.side === side) continue
      if (o.ownerUuid === meUuid) continue
      if (o.expireAt > 0 && o.expireAt <= now) continue
      if (keyOf(o.itemId, o.comps) !== itemKey) continue
      if (side === 'sell' && o.price < price) continue
      if (side === 'buy' && o.price > price) continue
      cands.push(o)
    }
    cands.sort(function (a, b) {
      if (a.price !== b.price) return side === 'sell' ? b.price - a.price : a.price - b.price
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt
      return Number(a.id) - Number(b.id)
    })
    var legs = []
    var left = qty
    for (var j = 0; j < cands.length && left > 0; j++) {
      var maker = cands[j]
      var take = Math.min(left, maker.count)
      if (take <= 0) continue
      legs.push({
        makerId: maker.id,
        qty: take,
        price: maker.price,
        makerBefore: maker.count,
        makerAfter: maker.count - take,
        makerVerBefore: Math.floor(Number(maker.ver) || 0),
        sellerUuid: side === 'sell' ? meUuid : maker.ownerUuid,
        sellerName: side === 'sell' ? '' : maker.ownerName,
        buyerUuid: side === 'buy' ? meUuid : maker.ownerUuid,
        buyerName: side === 'buy' ? '' : maker.ownerName,
        step: 0
      })
      left -= take
    }
    return { legs: legs, matched: qty - left, residual: left }
  }

  function placeOrder(server, p, side, slot, price, qty, expectId, idem, itemIdOverride) {
    if (!ensureLoaded(server)) {
      sendState(server, p, '거래소 저장소에 문제가 있어 등록을 잠시 막았습니다. 관리자에게 알려 주세요.')
      return
    }
    processAll(server)
    var meUuid = uuidOf(p)
    var me = playerName(p)
    if (idem && idemSeen(meUuid, idem)) {
      sendState(server, p, '이미 처리된 요청입니다.')
      return
    }
    var bad = validPriceQty(price, qty)
    if (bad) {
      sendState(server, p, bad)
      return
    }
    var peek = null
    if (side === 'buy' && itemIdOverride) {
      // 이름 검색 구매 주문 — 가방에 없어도 아이템 ID 만으로 등록한다.
      // 서버 검증: 형식·존재·생성 가능·거래 불가 아이템 차단.
      var wantId = String(itemIdOverride)
      var DENY = {
        'minecraft:air': 1, 'minecraft:bedrock': 1, 'minecraft:barrier': 1,
        'minecraft:command_block': 1, 'minecraft:chain_command_block': 1,
        'minecraft:repeating_command_block': 1, 'minecraft:structure_block': 1,
        'minecraft:structure_void': 1, 'minecraft:jigsaw': 1,
        'minecraft:debug_stick': 1, 'minecraft:knowledge_book': 1,
        'minecraft:light': 1, 'minecraft:spawner': 1
      }
      if (DENY[wantId] || !TA.itemExists(wantId) || !TA.makeStack(wantId, 1, '')) {
        sendState(server, p, '구매 주문을 올릴 수 없는 아이템입니다.')
        return
      }
      peek = { id: wantId, comps: '', name: wantId, grade: '', enh: 0, count: 0, key: keyOf(wantId, '') }
      slot = -1
    } else {
      peek = peekSlot(p, slot)
    }
    if (!peek) {
      sendState(server, p, '그 칸에 아이템이 없습니다.')
      return
    }
    if (expectId && peek.id !== expectId) {
      sendState(server, p, '가방 내용이 바뀌었습니다. 아이템을 다시 골라 주세요.')
      return
    }
    if (side === 'sell' && qty > peek.count) {
      sendState(server, p, '고른 칸에 ' + peek.count + '개뿐입니다.')
      return
    }
    var plan = planMatches(side, peek.key, price, qty, meUuid)
    if (plan.residual > 0 && countMine(meUuid) >= E.MAX_ORDERS) {
      sendState(server, p, '주문은 한 번에 ' + E.MAX_ORDERS + '개까지 올릴 수 있습니다.')
      return
    }
    var escrowAmt = qty
    var balanceBefore = balanceOf(p)
    if (side === 'buy') {
      escrowAmt = plan.residual * price
      for (var i = 0; i < plan.legs.length; i++) escrowAmt += plan.legs[i].price * plan.legs[i].qty
      if (balanceBefore < 0) {
        sendState(server, p, '계좌를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
        return
      }
      if (balanceBefore < escrowAmt) {
        sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(escrowAmt) + '원)')
        return
      }
    }
    for (var j = 0; j < plan.legs.length; j++) {
      if (plan.legs[j].sellerUuid === meUuid) plan.legs[j].sellerName = me
      if (plan.legs[j].buyerUuid === meUuid) plan.legs[j].buyerName = me
    }
    var payload = {
      side: side,
      slot: Math.floor(Number(slot)),
      price: price,
      qty: qty,
      residual: plan.residual,
      residualOrderId: plan.residual > 0 ? nextOrderId(server) : '',
      item: { id: peek.id, comps: peek.comps, name: peek.name, grade: peek.grade, enh: peek.enh },
      category: TA.classify(peek.id),
      escrowType: side === 'sell' ? 'item' : 'money',
      escrowAmt: escrowAmt,
      slotCountBefore: peek.count,
      balanceBefore: balanceBefore,
      legs: plan.legs,
      step: 0
    }
    // ① 저널 기록 ② 에스크로 차감/제거 ③ 차감 완료 기록 ④ 체결·잔량 등록
    var J = createJournal(server, 'place', meUuid, me, idem, payload)
    if (!J) {
      sendState(server, p, '주문을 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    idemRecord(server, meUuid, idem)
    if (!takeEscrow(server, J, p)) {
      if (side === 'sell') console.error('[거래소] 판매 등록 에스크로 실패 (' + me + '): ' + lastTakeFail)
      dropJournal(server, J.jid)
      idemForget(server, meUuid, idem)
      sendState(server, p, side === 'sell'
        ? '가방 내용이 바뀌었습니다. 아이템을 다시 골라 주세요.'
        : '잔액이 부족하거나 출금에 실패했습니다. (필요 ' + TA.fmtMoney(escrowAmt) + '원)')
      return
    }
    J.phase = 'escrowed'
    if (!saveJournal(server, J)) {
      console.error('[거래소] 저널 ' + J.jid + ' 에스크로 완료 기록 실패 — 재시작 시 잔액/슬롯 대조로 판정합니다.')
    }
    var done = processJournalSteps(server, J)
    var msg = (side === 'sell' ? '판매' : '구매') + ' 주문 — ' + peek.name + ' x' + qty +
      ' · 개당 ' + TA.fmtMoney(price) + '원'
    if (plan.matched > 0) msg += ' · ' + plan.matched + '개 즉시 체결(우편 발송)'
    if (plan.residual > 0) msg += ' · ' + plan.residual + '개 주문 등록'
    if (!done) msg += ' · 마무리를 재시도 중입니다'
    auditLog({ kind: side === 'buy' ? 'exchange_place_buy' : 'exchange_place_sell', player: me, uuid: meUuid,
      counterparty: '거래소', item: peek.id, count: qty,
      amount: side === 'buy' ? -escrowAmt : 0,
      balanceBefore: balanceBefore, balanceAfter: balanceOf(p),
      ref: payload.residualOrderId || J.jid,
      note: '개당 ' + price + '원 · 즉시체결 ' + plan.matched + '개 · 잔량등록 ' + plan.residual + '개' +
        (side === 'sell' ? ' · 아이템 에스크로' : ' · 돈 에스크로') })
    sendState(server, p, msg)
    tell(p, '[거래소] ' + msg)
    if (side === 'sell' && plan.residual > 0) {
      tell(p, '[거래소] 체결되면 수수료 ' + E.FEE_PCT + '%를 뺀 금액이 우편으로 정산됩니다.')
    }
  }

  function fillOrder(server, p, id, slot, qty, expectId, idem) {
    if (!ensureLoaded(server)) {
      sendState(server, p, '거래소 저장소에 문제가 있어 잠시 막았습니다. 관리자에게 알려 주세요.')
      return
    }
    processAll(server)
    var meUuid = uuidOf(p)
    var me = playerName(p)
    if (idem && idemSeen(meUuid, idem)) {
      sendState(server, p, '이미 처리된 요청입니다.')
      return
    }
    var o = findOrder(id)
    if (!o || o.state !== 'live') {
      sendState(server, p, '이미 끝난 주문입니다.')
      return
    }
    if (o.ownerUuid === meUuid) {
      sendState(server, p, '내 주문과는 체결할 수 없습니다.')
      return
    }
    if (o.expireAt > 0 && o.expireAt <= nowMs()) {
      sendState(server, p, '만료된 주문입니다.')
      return
    }
    if (expectId && expectId !== o.itemId) {
      sendState(server, p, '주문 내용이 바뀌었습니다. 새로고침해 주세요.')
      return
    }
    if (!(qty >= 1) || qty > E.MAX_QTY) {
      sendState(server, p, '수량은 1 ~ ' + TA.fmtMoney(E.MAX_QTY) + '개 사이로 정해 주세요.')
      return
    }
    if (qty > o.count) {
      sendState(server, p, '잔량이 ' + o.count + '개뿐입니다.')
      return
    }
    var total = o.price * qty
    var payload = {
      makerId: o.id,
      makerSide: o.side,
      slot: Math.floor(Number(slot)),
      qty: qty,
      price: o.price,
      item: { id: o.itemId, comps: o.comps, name: o.name, grade: o.grade, enh: o.enh },
      sellerUuid: o.side === 'sell' ? o.ownerUuid : meUuid,
      sellerName: o.side === 'sell' ? o.ownerName : me,
      buyerUuid: o.side === 'buy' ? o.ownerUuid : meUuid,
      buyerName: o.side === 'buy' ? o.ownerName : me,
      escrowType: o.side === 'sell' ? 'money' : 'item',
      escrowAmt: o.side === 'sell' ? total : qty,
      slotCountBefore: 0,
      balanceBefore: balanceOf(p),
      makerBefore: o.count,
      makerAfter: o.count - qty,
      makerVerBefore: Math.floor(Number(o.ver) || 0),
      step: 0,
      itemPhase: '',
      invBefore: 0
    }
    if (o.side === 'sell') {
      if (payload.balanceBefore < 0) {
        sendState(server, p, '계좌를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
        return
      }
      if (payload.balanceBefore < total) {
        sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(total) + '원)')
        return
      }
    } else {
      var peek = peekSlot(p, slot)
      if (!peek || peek.key !== keyOf(o.itemId, o.comps)) {
        sendState(server, p, '고른 칸에 동일 아이템이 없습니다.')
        return
      }
      if (qty > peek.count) {
        sendState(server, p, '고른 칸에 ' + peek.count + '개뿐입니다.')
        return
      }
      payload.slotCountBefore = peek.count
    }
    var J = createJournal(server, 'fill', meUuid, me, idem, payload)
    if (!J) {
      sendState(server, p, '체결을 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    idemRecord(server, meUuid, idem)
    if (!takeEscrow(server, J, p)) {
      if (o.side !== 'sell') console.error('[거래소] 구매 주문 체결 에스크로 실패 (' + me + '): ' + lastTakeFail)
      dropJournal(server, J.jid)
      idemForget(server, meUuid, idem)
      sendState(server, p, o.side === 'sell'
        ? '잔액이 부족하거나 출금에 실패했습니다. (필요 ' + TA.fmtMoney(total) + '원)'
        : '가방 내용이 바뀌었습니다. 아이템을 다시 골라 주세요.')
      return
    }
    J.phase = 'escrowed'
    if (!saveJournal(server, J)) {
      console.error('[거래소] 저널 ' + J.jid + ' 에스크로 완료 기록 실패 — 재시작 시 잔액/슬롯 대조로 판정합니다.')
    }
    var done = processJournalSteps(server, J)
    var fee = TA.feeOf(total)
    var msg
    if (o.side === 'sell') {
      msg = '구매 체결 — ' + o.name + ' x' + qty + ' · ' + TA.fmtMoney(total) + '원 · 아이템 우편 발송'
    } else {
      msg = '판매 체결 — ' + o.name + ' x' + qty + ' · 정산 ' + TA.fmtMoney(total - fee) +
        '원(수수료 ' + TA.fmtMoney(fee) + '원) 우편 발송'
    }
    if (!done) msg += ' · 마무리를 재시도 중입니다'
    sendState(server, p, msg)
    tell(p, '[거래소] ' + msg)
  }

  function cancelOrderAct(server, p, id, idem) {
    if (!ensureLoaded(server)) {
      sendState(server, p, '거래소 저장소에 문제가 있어 잠시 막았습니다. 관리자에게 알려 주세요.')
      return
    }
    processAll(server)
    var meUuid = uuidOf(p)
    if (idem && idemSeen(meUuid, idem)) {
      sendState(server, p, '이미 처리된 요청입니다.')
      return
    }
    var o = findOrder(id)
    if (!o || o.state !== 'live') {
      sendState(server, p, '이미 끝난 주문입니다.')
      return
    }
    if (orderReferencedByJournal(o.id)) {
      sendState(server, p, '체결 처리 중인 주문이라 지금은 취소할 수 없습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    var mine = o.ownerUuid === meUuid
    if (!mine && !isOp(p)) {
      sendState(server, p, '내 주문만 취소할 수 있습니다.')
      return
    }
    idemRecord(server, meUuid, idem)
    if (!startCancel(server, o, mine ? 'cancel' : 'admin')) {
      idemForget(server, meUuid, idem)
      sendState(server, p, '취소를 기록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    sendState(server, p, '주문을 취소했습니다. 에스크로는 우편함으로 돌려드립니다.')
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 구 경매 데이터 마이그레이션 (auction_* → 거래소 보류 큐)
  //    · 진행 중 경매: 아이템 판매자 반환 + 최고입찰자 환불
  //    · settling/cancelling: 남은 단계 이어서 완료 (구 경매와 같은
  //      보류 id·멱등 키·제목·본문을 써서 이미 발송된 우편과 중복 방지)
  //    · auction 보류 큐: 원래 멱등 키·제목·본문 그대로 이관
  //    · 차감 여부를 알 수 없는 건(deducting / 구버전 settling)은
  //      stuck 저널로 남겨 관리자 판정(정산재개/강제취소)을 받는다
  //    · 전부 기록된 뒤에만 auction 키를 지운다. 실패하면 키를 보존하고
  //      다음 로드/틱에 재시도한다 (보류 id 가 결정적이라 멱등).
  // ══════════════════════════════════════════════════════════════
  function auctionListingFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 18) return null
    return {
      id: String(f[0]), sellerUuid: String(f[1]), sellerName: String(f[2]),
      itemId: String(f[3]), count: Math.max(1, Math.floor(TA.numOf(f[4], 1))),
      comps: String(f[5]), name: String(f[6] || f[3]), grade: String(f[7]),
      enh: Math.floor(TA.numOf(f[8], 0)), start: Math.floor(TA.numOf(f[9], 0)),
      buyout: Math.floor(TA.numOf(f[10], 0)), created: Math.floor(TA.numOf(f[11], 0)),
      endAt: Math.floor(TA.numOf(f[12], 0)), topBid: Math.floor(TA.numOf(f[13], 0)),
      topUuid: String(f[14]), topName: String(f[15]), category: String(f[16] || 'etc'),
      state: String(f[17] || 'live'),
      settleStep: f.length > 18 ? Math.floor(TA.numOf(f[18], 0)) : 0,
      journal: f.length > 19 ? String(f[19]) : ''
    }
  }

  function auctionJournalOf(L) {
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

  // 구 경매가 보냈을 우편과 글자 단위로 같은 제목·본문·멱등 키
  function auctionMailOpts(pid, kind, note, name, count) {
    var desc = kind === 'money'
      ? (note || '경매 정산금') + ' ' + TA.fmtMoney(count) + '원'
      : (note || '경매 아이템') + ' — ' + name + ' x' + count
    var body = desc + '\n경매장에서 보낸 우편입니다.'
    if (body.length > 300) body = body.substring(0, 300)
    return {
      idemKey: 'auction-pending:' + pid,
      fromLabel: '경매장',
      title: ('[경매] ' + String(note || '지급')).substring(0, 40),
      body: body
    }
  }

  function migPidFree(pid, uuid, kind, count, itemId) {
    var ex = findPending(pid)
    if (!ex) return pid
    if (ex.uuid === String(uuid) && ex.kind === kind && ex.count === count &&
        (kind === 'money' || ex.itemId === itemId)) return pid
    console.error('[거래소] 마이그레이션 보류 id 충돌 (' + pid + ') — mig- 접두사로 분리합니다.')
    return 'mig-' + pid
  }

  function migQueueItem(server, pid, uuid, name, rec, note) {
    var usePid = migPidFree(pid, uuid, 'item', Math.max(1, Math.floor(Number(rec.count) || 1)), rec.id)
    return queueItem(server, usePid, uuid, name, rec, note,
      auctionMailOpts(usePid, 'item', note, rec.name || rec.id, rec.count))
  }

  function migQueueMoney(server, pid, uuid, name, amount, note) {
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return true
    var usePid = migPidFree(pid, uuid, 'money', Math.min(amt, MAIL_MAX_MONEY), '')
    return queueMoney(server, usePid, uuid, name, amt, note,
      auctionMailOpts(usePid, 'money', note, '', Math.min(amt, MAIL_MAX_MONEY)))
  }

  function migItemRec(L) {
    return { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
  }

  function migStuckJournal(server, L, j, reason) {
    for (var i = 0; i < JOURNALS.length; i++) {
      var ex = JOURNALS[i]
      if (ex.kind === 'mig_auction' && ex.payload && ex.payload.listing &&
          String(ex.payload.listing.id) === String(L.id)) return ex
    }
    var J = createJournal(server, 'mig_auction', L.sellerUuid, L.sellerName, '',
      { reason: reason, listing: L, journal: j })
    if (!J) return null
    J.phase = 'stuck'
    saveJournal(server, J)
    console.error('[거래소] 구 경매 #' + L.id + ' (' + L.name + ' x' + L.count + ') 는 ' + reason +
      ' 상태라 자동 처리하지 않습니다. 저널 ' + J.jid + ' — 지급/차감 여부를 확인한 뒤 ' +
      '/거래소 관리 정산재개 ' + J.jid + ' 또는 강제취소 ' + J.jid + ' 로 처리해 주세요.')
    return J
  }

  // 차감 완료된 구 경매 입찰/즉시구매 저널을 마저 처리한다
  function migCompleteDeducted(server, L, j) {
    var rec = migItemRec(L)
    if (j.kind === 'buy') {
      if (!j.refundDone && j.prevUuid && j.prevAmt > 0 && j.prevUuid !== j.uuid) {
        if (!migQueueMoney(server, 'buyout-' + L.id + '-' + j.amount + '-refund',
          j.prevUuid, j.prevName, j.prevAmt, '즉시구매로 인한 입찰 환불')) return false
      }
      if (j.prevUuid === j.uuid && j.prevAmt > j.amount) {
        if (!migQueueMoney(server, 'buyout-' + L.id + '-excess',
          j.uuid, j.name, j.prevAmt - j.amount, '즉시구매 초과 입찰금 환불')) return false
      }
      var fee = TA.feeOf(j.amount)
      if (!migQueueMoney(server, 'settle-' + L.id + '-pay', L.sellerUuid, L.sellerName,
        TA.netOf(j.amount), '경매 낙찰 정산(수수료 ' + TA.fmtMoney(fee) + '원)')) return false
      if (!migQueueItem(server, 'settle-' + L.id + '-item', j.uuid, j.name, rec, '경매 낙찰')) return false
      return true
    }
    // bid: 차감액을 입찰자에게, 이전 최고 입찰금(환불 전이면)을 이전 입찰자에게 돌려준다
    if (!migQueueMoney(server, 'mig-a-' + L.id + '-journal', j.uuid, j.name,
      j.deductAmt, '구 경매 입찰 환불')) return false
    if (!j.refundDone && j.prevUuid && j.prevAmt > 0) {
      if (!migQueueMoney(server, 'mig-a-' + L.id + '-refund', j.prevUuid, j.prevName,
        j.prevAmt, '구 경매 입찰 환불')) return false
    }
    if (!migQueueItem(server, 'mig-a-' + L.id + '-item', L.sellerUuid, L.sellerName,
      rec, '구 경매 종료 반환')) return false
    return true
  }

  function migSettle(server, L, step) {
    var rec = migItemRec(L)
    var sold = L.topBid > 0 && Boolean(L.topUuid)
    if (sold) {
      var fee = TA.feeOf(L.topBid)
      if (!(step & 1)) {
        if (!migQueueMoney(server, 'settle-' + L.id + '-pay', L.sellerUuid, L.sellerName,
          TA.netOf(L.topBid), '경매 낙찰 정산(수수료 ' + TA.fmtMoney(fee) + '원)')) return false
      }
      if (!(step & 2)) {
        if (!migQueueItem(server, 'settle-' + L.id + '-item', L.topUuid, L.topName,
          rec, '경매 낙찰')) return false
      }
    } else if (!(step & 2)) {
      if (!migQueueItem(server, 'settle-' + L.id + '-item', L.sellerUuid, L.sellerName,
        rec, '유찰 반환')) return false
    }
    return true
  }

  // stuck 마이그레이션 저널 관리자 처리
  // assumeDeducted=true(정산재개): 차감/미지급으로 보고 마저 지급
  // assumeDeducted=false(강제취소): 차감 안 됨/이미 지급으로 보고 반환·환불만
  function completeMigStuck(server, J, assumeDeducted) {
    var L = J.payload.listing
    var j = J.payload.journal
    var rec = migItemRec(L)
    var ok = false
    if (J.payload.reason === 'settling-unknown') {
      if (assumeDeducted) {
        ok = migSettle(server, L, 0)
      } else {
        ok = migQueueItem(server, 'mig-a-' + L.id + '-item', L.sellerUuid, L.sellerName,
          rec, '구 경매 종료 반환')
        if (ok && L.topBid > 0 && L.topUuid) {
          ok = migQueueMoney(server, 'mig-a-' + L.id + '-refund', L.topUuid, L.topName,
            L.topBid, '구 경매 입찰 환불')
        }
      }
    } else if (assumeDeducted && j) {
      ok = migCompleteDeducted(server, L, j)
    } else {
      ok = migQueueItem(server, 'mig-a-' + L.id + '-item', L.sellerUuid, L.sellerName,
        rec, '구 경매 종료 반환')
      if (ok && L.topBid > 0 && L.topUuid) {
        ok = migQueueMoney(server, 'mig-a-' + L.id + '-refund', L.topUuid, L.topName,
          L.topBid, '구 경매 입찰 환불')
      }
    }
    if (!ok) return false
    dropJournal(server, J.jid)
    console.info('[거래소] 구 경매 #' + L.id + ' 마이그레이션 저널 ' + J.jid + ' 처리 완료 (' +
      (assumeDeducted ? '정산재개' : '강제취소') + ')')
    return true
  }

  function migrateAuction(server) {
    var keys = allKeys(server)
    var hasAuction = false
    var i
    for (i = 0; i < keys.length; i++) {
      if (keys[i].substring(0, 8) === 'auction_') { hasAuction = true; break }
    }
    if (!hasAuction) {
      hasAuction = Boolean(readKey(server, 'auction_lidx') || readKey(server, 'auction_pidx') ||
        readKey(server, 'auction_listings') || readKey(server, 'auction_mail') ||
        readKey(server, 'auction_v2'))
    }
    if (!hasAuction) return true

    // ── 경매 목록 수집 (항목별 키 + 구 단일 문자열, id 중복 시 항목별 키 우선) ──
    var byId = {}
    var listings = []
    function addListing(L) {
      if (!L) return
      if (byId[L.id]) {
        for (var k = 0; k < listings.length; k++) {
          if (listings[k].id === L.id) { listings[k] = L; return }
        }
      }
      byId[L.id] = 1
      listings.push(L)
    }
    var oldLines = TA.splitLines(kvGet(server, 'auction_listings'))
    for (i = 0; i < oldLines.length; i++) addListing(auctionListingFromLine(oldLines[i]))
    var lids = TA.splitLines(kvGet(server, 'auction_lidx'))
    for (i = 0; i < lids.length; i++) {
      addListing(auctionListingFromLine(kvGet(server, 'auction_l_' + lids[i])))
    }
    for (i = 0; i < keys.length; i++) {
      var lk = keys[i]
      if (lk.indexOf('~') >= 0) continue
      if (lk.substring(0, 10) === 'auction_l_') {
        addListing(auctionListingFromLine(kvGet(server, lk)))
      }
    }

    // ── 보류 큐 수집·이관 (원래 멱등 키·제목·본문 보존) ──
    var pendings = []
    var seenPid = {}
    function addAuctionPending(m) {
      if (!m || seenPid[m.pid]) return
      seenPid[m.pid] = 1
      pendings.push(m)
    }
    var oldMail = TA.splitLines(kvGet(server, 'auction_mail'))
    for (i = 0; i < oldMail.length; i++) {
      var lm = pendingFromLine(oldMail[i])
      if (lm) { lm.pid = 'legacy-' + lm.pid; addAuctionPending(lm) }
    }
    var pids = TA.splitLines(kvGet(server, 'auction_pidx'))
    for (i = 0; i < pids.length; i++) {
      addAuctionPending(pendingFromLine(kvGet(server, 'auction_p_' + pids[i])))
    }
    for (i = 0; i < keys.length; i++) {
      var pk = keys[i]
      if (pk.indexOf('~') >= 0) continue
      if (pk.substring(0, 10) === 'auction_p_') {
        addAuctionPending(pendingFromLine(kvGet(server, pk)))
      }
    }
    for (i = 0; i < pendings.length; i++) {
      var m = pendings[i]
      if (m.kind === 'money' && m.count > MAIL_MAX_MONEY) {
        var leftAmt = m.count
        var partNo = 0
        while (leftAmt > 0) {
          var chunk = Math.min(leftAmt, MAIL_MAX_MONEY)
          var partPid = partNo === 0 ? m.pid : (m.pid + '-part' + (partNo + 1))
          if (!addPending(server, migPidFree(partPid, m.uuid, 'money', chunk, ''),
            m.uuid, m.owner, 'money', chunk, m.note,
            auctionMailOpts(partPid, 'money', m.note, '', chunk))) return false
          leftAmt -= chunk
          partNo++
        }
      } else if (m.kind === 'money') {
        if (!addPending(server, migPidFree(m.pid, m.uuid, 'money', m.count, ''),
          m.uuid, m.owner, 'money', m.count, m.note,
          auctionMailOpts(m.pid, 'money', m.note, '', m.count))) return false
      } else {
        var rec0 = { id: m.itemId, count: m.count, comps: m.comps, name: m.name, grade: m.grade, enh: m.enh }
        if (!addPending(server, migPidFree(m.pid, m.uuid, 'item', m.count, m.itemId),
          m.uuid, m.owner, 'item', rec0, m.note,
          auctionMailOpts(m.pid, 'item', m.note, m.name, m.count))) return false
      }
    }

    // ── 경매 건별 처리 ──
    var stuckCount = 0
    for (i = 0; i < listings.length; i++) {
      var L = listings[i]
      var rec = migItemRec(L)
      var j = auctionJournalOf(L)
      if (L.state === 'settling') {
        if (L.settleStep < 0) {
          if (!migStuckJournal(server, L, j, 'settling-unknown')) return false
          stuckCount++
        } else if (!migSettle(server, L, L.settleStep)) return false
      } else if (L.state === 'cancelling') {
        var isAdmin = String(L.journal || '') === 'admin'
        if (isAdmin && !(L.settleStep & 1) && L.topBid > 0 && L.topUuid) {
          if (!migQueueMoney(server, 'admincancel-' + L.id + '-refund',
            L.topUuid, L.topName, L.topBid, '관리자 취소 환불')) return false
        }
        if (!(L.settleStep & 2)) {
          if (!migQueueItem(server, 'cancel-' + L.id + '-item', L.sellerUuid, L.sellerName,
            rec, isAdmin ? '관리자 취소 반환' : '경매 취소 반환')) return false
        }
      } else if (j && j.phase === 'deducting') {
        if (!migStuckJournal(server, L, j, 'deducting')) return false
        stuckCount++
      } else if (j && j.phase === 'deducted') {
        if (!migCompleteDeducted(server, L, j)) return false
      } else if (L.state === 'sold' && L.topBid > 0 && L.topUuid) {
        if (!migSettle(server, L, 0)) return false
      } else {
        // 진행 중(live) 또는 유찰/취소 잔여 — 아이템 반환 + 최고입찰 환불
        if (!migQueueItem(server, 'mig-a-' + L.id + '-item', L.sellerUuid, L.sellerName,
          rec, '구 경매 종료 반환')) return false
        if (L.topBid > 0 && L.topUuid) {
          if (!migQueueMoney(server, 'mig-a-' + L.id + '-refund', L.topUuid, L.topName,
            L.topBid, '구 경매 입찰 환불')) return false
        }
      }
    }

    // ── 전부 기록됐으면 auction 키 삭제 ──
    writeKey(server, KEY_MIGRATED, '1')
    var known = ['auction_listings', 'auction_mail', 'auction_lidx', 'auction_pidx',
      'auction_seq', 'auction_v2']
    for (i = 0; i < known.length; i++) kvDel(server, known[i])
    for (i = 0; i < lids.length; i++) kvDel(server, 'auction_l_' + lids[i])
    for (i = 0; i < pids.length; i++) kvDel(server, 'auction_p_' + pids[i])
    var keysAfter = allKeys(server)
    for (i = 0; i < keysAfter.length; i++) {
      if (keysAfter[i].substring(0, 8) === 'auction_') removeKey(server, keysAfter[i])
    }
    console.info('[거래소] 구 경매 마이그레이션 완료 — 경매 ' + listings.length + '건, 보류 ' +
      pendings.length + '건 이관' + (stuckCount > 0 ? ', 관리자 확인 필요 ' + stuckCount + '건' : '') +
      '. 지급은 우편 보류 큐에서 발송됩니다.')
    trySendPending(server, null)
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 명령어 — /거래소 · /경매 (열기) · /거래소 관리 (OP·콘솔)
  // ══════════════════════════════════════════════════════════════
  function openExchange(server, p) {
    ensureLoaded(server)
    processAll(server)
    trySendPending(server, uuidOf(p))
    sendState(server, p, '')
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands

    function adminInfo(ctx) {
      if (!sourceIsOp(ctx)) { tellSource(ctx, '[거래소] 관리자(OP) 전용입니다.'); return 0 }
      var server = ctx.source.server
      ensureLoaded(server)
      processAll(server)
      var sell = 0
      var buy = 0
      var escrowMoney = 0
      var cancelling = 0
      var i
      for (i = 0; i < ORDERS.length; i++) {
        var o = ORDERS[i]
        if (o.state === 'live') {
          if (o.side === 'sell') sell++
          else { buy++; escrowMoney += o.price * o.count }
        } else cancelling++
      }
      var stuck = 0
      for (i = 0; i < JOURNALS.length; i++) if (JOURNALS[i].phase === 'stuck') stuck++
      tellSource(ctx, '[거래소 관리] 판매 주문 ' + sell + '건 · 구매 주문 ' + buy +
        '건 (보관 중인 에스크로 ' + TA.fmtMoney(escrowMoney) + '원)')
      tellSource(ctx, '[거래소 관리] 취소 진행 ' + cancelling + '건 · 저널 ' + JOURNALS.length +
        '건(확인 필요 ' + stuck + '건) · 우편 보류 ' + PENDING.length + '건 · 수수료 ' + E.FEE_PCT + '%' +
        (storageBroken ? ' · ⚠ 저장소 문제로 변경 잠김' : ''))
      tellSource(ctx, '[거래소 관리] 하위 명령 — 현황 · 보류재시도 · 강제취소 <번호> · 정산재개 <번호>')
      tellSource(ctx, '[거래소 관리] 번호는 주문 번호 또는 저널 id(j1…)입니다. 저널 강제취소는 에스크로가 ' +
        '빠지지 않았다고 보고 버리는 것이니 잔액/가방 확인 후 쓰세요.')
      var shown = 0
      for (i = 0; i < ORDERS.length && shown < 10; i++) {
        var o2 = ORDERS[i]
        if (o2.state !== 'live') continue
        shown++
        tellSource(ctx, '  #' + o2.id + ' ' + (o2.side === 'sell' ? '판매' : '구매') + ' ' + o2.name +
          ' x' + o2.count + '/' + o2.origCount + ' · 개당 ' + TA.fmtMoney(o2.price) + '원 · 만료 ' +
          TA.fmtDate(o2.expireAt) + ' · ' + o2.ownerName)
      }
      for (i = 0; i < JOURNALS.length; i++) {
        var J = JOURNALS[i]
        if (J.phase === 'stuck') {
          tellSource(ctx, '  ⚠ 저널 ' + J.jid + ' ' + J.kind + ' · ' + J.actorName +
            ' · ' + TA.fmtDate(J.createdAt) + ' (정산재개/강제취소 필요)')
        }
      }
      return 1
    }

    function adminRetry(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var server = ctx.source.server
      ensureLoaded(server)
      var n = processAll(server)
      pendingRetryAt = {}
      var sent = trySendPending(server, null)
      tellSource(ctx, '[거래소 관리] 저널/만료 ' + n + '건 처리, 보류 우편 ' + sent +
        '통 발송, 남은 보류 ' + PENDING.length + '건.')
      return 1
    }

    function argText(ctx) {
      var v = String(ctx.getArgument('번호'))
      if (v.length > 2 && v.substring(v.length - 2) === '.0') v = v.substring(0, v.length - 2)
      return v
    }

    function adminForceCancel(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var num = argText(ctx)
      var server = ctx.source.server
      if (!ensureLoaded(server)) { tellSource(ctx, '[거래소 관리] 저장소 문제로 막혀 있습니다.'); return 0 }
      processAll(server)
      var J = findJournal(num)
      if (J) {
        if (J.kind === 'mig_auction') {
          var okMig = completeMigStuck(server, J, false)
          tellSource(ctx, '[거래소 관리] 구 경매 저널 ' + num + (okMig
            ? ' 를 반환·환불로 처리했습니다.'
            : ' 처리 실패 — 보류 큐 저장 문제, 다시 시도해 주세요.'))
          return okMig ? 1 : 0
        }
        console.error('[거래소] 관리자 강제취소 저널 ' + J.jid + ' (' + J.kind + ', ' + J.actorName +
          ') — 에스크로가 빠지지 않았다고 보고 버립니다.')
        dropJournal(server, J.jid)
        tellSource(ctx, '[거래소 관리] 저널 ' + num + ' 을(를) 버렸습니다. 에스크로가 실제로 빠졌다면 수동 복구가 필요합니다.')
        return 1
      }
      var o = findOrder(num)
      if (!o) {
        tellSource(ctx, '[거래소 관리] #' + num + ' 주문/저널이 없습니다.')
        return 0
      }
      if (o.state !== 'live') {
        processCancelOrder(server, o)
        tellSource(ctx, '[거래소 관리] #' + num + ' 은(는) 취소 진행 중이라 반환을 재시도했습니다.')
        return 1
      }
      var refJ = orderReferencedByJournal(o.id)
      if (refJ) {
        tellSource(ctx, '[거래소 관리] #' + num + ' 은(는) 저널 ' + refJ.jid +
          ' 가 체결 처리 중이라 강제취소할 수 없습니다. 저널부터 정산재개/강제취소해 주세요.')
        return 0
      }
      if (!startCancel(server, o, 'admin')) {
        tellSource(ctx, '[거래소 관리] 취소를 기록하지 못했습니다.')
        return 0
      }
      tellSource(ctx, '[거래소 관리] #' + num + ' 주문을 강제 취소했습니다. 에스크로는 우편으로 반환됩니다.')
      return 1
    }

    function adminResume(ctx) {
      if (!sourceIsOp(ctx)) return 0
      var num = argText(ctx)
      var server = ctx.source.server
      if (!ensureLoaded(server)) { tellSource(ctx, '[거래소 관리] 저장소 문제로 막혀 있습니다.'); return 0 }
      var J = findJournal(num)
      if (J) {
        var done = false
        if (J.kind === 'mig_auction') {
          done = completeMigStuck(server, J, true)
        } else {
          if (J.phase === 'stuck' || J.phase === 'prepared') {
            // 관리자가 에스크로 차감을 확인했다는 전제
            J.phase = 'escrowed'
            saveJournal(server, J)
            console.info('[거래소] 관리자 정산재개 저널 ' + J.jid + ' (' + J.kind + ', ' + J.actorName + ')')
          }
          done = processJournalSteps(server, J)
        }
        tellSource(ctx, '[거래소 관리] 저널 ' + num + (done ? ' 재개 완료.' : ' 재개 시도 — 보류 중이면 다음 틱에 이어서 합니다.'))
        return 1
      }
      var o = findOrder(num)
      if (o && o.state === 'cancelling') {
        var ok = processCancelOrder(server, o)
        tellSource(ctx, '[거래소 관리] #' + num + (ok ? ' 반환 완료.' : ' 반환 재시도 중입니다.'))
        return 1
      }
      tellSource(ctx, '[거래소 관리] ' + num + ' 저널/취소 중 주문이 없습니다.')
      return 0
    }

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

    function buildAdmin() {
      var admin = Commands.literal('관리').executes(adminInfo)
      admin = admin.then(Commands.literal('현황').executes(adminInfo))
      admin = admin.then(Commands.literal('보류재시도').executes(adminRetry))
      // 저널 id(j1…)도 받아야 해서 문자열 인자를 쓴다
      var numArg = argType('STRING', '번호')
      if (numArg) {
        try {
          admin = admin.then(Commands.literal('강제취소').then(Commands.argument('번호', numArg).executes(adminForceCancel)))
          var numArg2 = argType('STRING', '번호')
          admin = admin.then(Commands.literal('정산재개').then(Commands.argument('번호', numArg2).executes(adminResume)))
        } catch (eN) {
          console.error('[거래소] 강제취소/정산재개 인자를 붙이지 못했습니다: ' + eN)
        }
      }
      return admin
    }

    function openExec(ctx) {
      var p = ctx.source.player
      var server = ctx.source.server
      if (!p) {
        tellSource(ctx, '[거래소] 콘솔에서는 /거래소 관리 를 사용하세요.')
        return 1
      }
      openExchange(server, p)
      return 1
    }

    event.register(
      Commands.literal('거래소')
        .executes(openExec)
        .then(Commands.literal('열기').executes(openExec))
        .then(buildAdmin())
    )
    // 기존 메뉴 버튼이 /경매 를 호출한다 — 거래소로 연다
    event.register(
      Commands.literal('경매')
        .executes(openExec)
        .then(Commands.literal('열기').executes(openExec))
        .then(buildAdmin())
    )
  })

  // ══════════════════════════════════════════════════════════════
  // 11. 클라이언트 요청 — 패킷 속도 제한 + 멱등 키
  //     act ∈ open/refresh/place_sell/place_buy/fill/cancel/mailbox
  // ══════════════════════════════════════════════════════════════
  var ACT_MIN_MS = { open: 500, refresh: 500, mailbox: 500 }
  var ACT_DEFAULT_MIN_MS = 250
  var ACT_WINDOW_MS = 10000
  var ACT_WINDOW_MAX = 30
  var actGate = {}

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

  NetworkEvents.dataReceived(CH_ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var act = String(nbtStr(event.data, 'act') || '')
    if (!act) return
    if (!actAllowed(uuidOf(p), act)) return
    var idem = String(nbtStr(event.data, 'idem') || '').substring(0, 64)
    if (act === 'open' || act === 'refresh') {
      openExchange(server, p)
      return
    }
    if (act === 'mailbox') {
      ensureLoaded(server)
      processAll(server)
      trySendPending(server, uuidOf(p))
      openMailbox(server, p)
      return
    }
    if (act === 'place_buy_item') {
      var wantItemId = String(nbtStr(event.data, 'itemId') || '').substring(0, 128)
      if (!wantItemId) {
        sendState(server, p, '구매할 아이템을 먼저 골라 주세요.')
        return
      }
      placeOrder(server, p, 'buy', -1,
        Math.floor(nbtNum(event.data, 'price', -1)),
        Math.floor(nbtNum(event.data, 'qty', -1)),
        String(nbtStr(event.data, 'expectId') || ''), idem, wantItemId)
      return
    }
    if (act === 'place_sell' || act === 'place_buy') {
      var slot = Math.floor(nbtNum(event.data, 'slot', -1))
      if (slot < 0) {
        sendState(server, p, '올릴 아이템을 먼저 골라 주세요.')
        return
      }
      placeOrder(server, p, act === 'place_sell' ? 'sell' : 'buy', slot,
        Math.floor(nbtNum(event.data, 'price', -1)),
        Math.floor(nbtNum(event.data, 'qty', -1)),
        String(nbtStr(event.data, 'expectId') || ''), idem)
      return
    }
    if (act === 'fill') {
      var fillId = String(nbtStr(event.data, 'id') || '')
      if (!fillId) fillId = String(Math.floor(nbtNum(event.data, 'id', 0)) || '')
      fillOrder(server, p, fillId,
        Math.floor(nbtNum(event.data, 'slot', -1)),
        Math.floor(nbtNum(event.data, 'qty', -1)),
        String(nbtStr(event.data, 'expectId') || ''), idem)
      return
    }
    if (act === 'cancel') {
      var cancelId = String(nbtStr(event.data, 'id') || '')
      if (!cancelId) cancelId = String(Math.floor(nbtNum(event.data, 'id', 0)) || '')
      cancelOrderAct(server, p, cancelId, idem)
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 12. 시작 · 주기 점검 (만료 · 저널 재개 · 보류 재시도)
  // ══════════════════════════════════════════════════════════════
  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    loaded = false
    ensureLoaded(server)
    var n = processAll(server)
    var sent = trySendPending(server, null)
    var live = 0
    for (var i = 0; i < ORDERS.length; i++) if (ORDERS[i].state === 'live') live++
    console.info('[거래소] 주문 ' + live + '건 · 저널 ' + JOURNALS.length + '건 · 우편 보류 ' +
      PENDING.length + '건 로드' + (n > 0 ? ' · ' + n + '건 처리/재개' : '') +
      (sent > 0 ? ' · 보류 우편 ' + sent + '통 발송' : ''))
  }))

  var tickCount = 0
  var lastMigrateRetry = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % E.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      if (storageBroken && nowMs() - lastMigrateRetry > 60000) {
        lastMigrateRetry = nowMs()
        loaded = false // 구 데이터에서 마이그레이션 재시도
      }
      if (!ensureLoaded(server)) return
      processAll(server)
      if (PENDING.length > 0) trySendPending(server, null)
    })
  })

  // 다른 스크립트/점검용 공개 API (srv 자리는 startup 에서 만들어 둔다)
  TA.srv.exchange = {
    open: openExchange,
    processAll: processAll,
    trySendPending: trySendPending,
    orders: function () { return ORDERS.slice() },
    pending: function () { return PENDING.slice() },
    journals: function () { return JOURNALS.slice() },
    stats: function (server) {
      ensureLoaded(server)
      var live = 0
      for (var i = 0; i < ORDERS.length; i++) if (ORDERS[i].state === 'live') live++
      return { orders: live, pending: PENDING.length, journals: JOURNALS.length, storageBroken: storageBroken }
    }
  }

  console.info('[거래소] Exchange_Server_v1.js 준비 완료 (' + TA.VERSION + ')')
})()
