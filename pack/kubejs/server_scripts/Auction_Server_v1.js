// kubejs/server_scripts/Auction_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🔨 서버 경매장 — 서버
//    /경매           경매장 창 열기
//    /경매 관리      (OP) 현황 · 즉시 정산 · 강제 내리기
//
//  ── 돈·아이템이 사라지지 않는 규칙 ────────────────────────────
//   · 등록: 손에 든(고른) 아이템을 **등록 순간 인벤토리에서 빼서** 서버 persistentData 에
//     SNBT/DataComponent 그대로 저장한다 → 강화·등급·각인 100% 보존, 복사 불가.
//   · 입찰: 입찰하는 순간 잔액을 **즉시 차감**해 서버가 들고 있는다(에스크로).
//     더 높은 입찰이 들어오면 이전 입찰자에게 **즉시 환불**(입금 실패 시 수령함에 돈으로 보관).
//   · 낙찰/유찰: 판매자 정산금(낙찰가 − 5% 수수료)은 계좌 입금, 접속이 없거나 실패하면 수령함.
//     아이템은 구매자 **수령함**으로 간다 → 인벤토리가 가득 차도 유실되지 않는다.
//   · 유찰: 아이템은 판매자 수령함으로 돌아간다.
//   · 취소: 입찰이 없을 때만 가능. 아이템은 인벤토리(가득 차면 수령함)로 돌아간다.
//   · 서버 재시작: 모든 목록·입찰·수령함은 persistentData 에 있어 그대로 살아난다.
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · client_scripts/Auction_Client_v1.js
//        Create: Numismatics (화폐 `원`)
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

  function nbtBool(data, key) {
    if (!data) return false
    try {
      if (typeof data.getBoolean === 'function') return Boolean(data.getBoolean(key))
    } catch (e) {}
    return Boolean(nbtNum(data, key, 0))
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
    try { return Boolean(p.hasPermissions(2)) } catch (e) { return false }
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 화폐 — Create: Numismatics
  // ══════════════════════════════════════════════════════════════
  var NJ = { numismatics: null, bankType: null, reasonHolder: null, bank: null, tried: false, cache: {}, warns: {} }

  function njLoad(path) {
    try { return Java.loadClass(path) } catch (e) { return null }
  }

  function njInit() {
    if (NJ.tried) return
    NJ.tried = true
    NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics')
    NJ.bankType = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type')
    NJ.reasonHolder = njLoad('dev.ithundxr.createnumismatics.content.backend.ReasonHolder')
    try { if (NJ.numismatics) NJ.bank = NJ.numismatics.BANK } catch (e) { NJ.bank = null }
    if (!NJ.bank) console.error('[경매] Create: Numismatics 은행을 연결하지 못했습니다 — 입찰·구매가 잠깁니다.')
  }

  function njWarn(key, text) {
    var now = nowMs()
    var last = NJ.warns[key] || 0
    if (last && (now - last) < 300000) return
    NJ.warns[key] = now
    console.error(text)
  }

  function accountOf(p) {
    njInit()
    if (!NJ.bank || !p) return null
    var uuid = null
    try { uuid = p.uuid } catch (e) { uuid = null }
    if (!uuid) return null
    var key = String(uuid)
    if (NJ.cache[key]) return NJ.cache[key]
    var acct = null
    try { acct = NJ.bank.getAccount(uuid) } catch (e1) { acct = null }
    if (!acct) {
      try {
        var m = NJ.bank.accounts
        if (m && typeof m.get === 'function') acct = m.get(uuid)
      } catch (e2) { acct = null }
    }
    if (!acct) {
      try {
        var t = NJ.bankType ? NJ.bankType.PLAYER : null
        if (t) acct = NJ.bank.getOrCreateAccount(uuid, t)
      } catch (e3) { acct = null }
    }
    if (acct) NJ.cache[key] = acct
    return acct
  }

  function accountOfUuid(server, uuid) {
    var p = playerByUuid(server, uuid)
    if (p) return accountOf(p)
    return null
  }

  function balanceOf(p) {
    var acct = accountOf(p)
    if (!acct) return -1
    try { return Math.floor(Number(acct.getBalance())) } catch (e) { return -1 }
  }

  function njDirty() {
    try { if (NJ.bank) NJ.bank.markBankDirty() } catch (e) {}
  }

  function depositMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var acct = accountOf(p)
    if (!acct) {
      njWarn('noacct', '[경매] 계좌를 찾지 못해 입금할 수 없습니다. (' + playerName(p) + ')')
      return false
    }
    try {
      acct.deposit(amt)
      njDirty()
      return true
    } catch (e) {
      njWarn('deposit', '[경매] deposit 실패 → ' + e)
      return false
    }
  }

  function deductMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var acct = accountOf(p)
    if (!acct) return false
    var have = 0
    try { have = Math.floor(Number(acct.getBalance())) } catch (e0) { return false }
    if (have < amt) return false
    var tries = []
    if (NJ.reasonHolder) {
      tries.push(function () { return acct.deduct(amt, NJ.reasonHolder.IGNORED) })
      tries.push(function () { return acct.deduct(amt, false) })
    }
    tries.push(function () { return acct.deduct(amt) })
    for (var i = 0; i < tries.length; i++) {
      try {
        if (tries[i]() === true) {
          njDirty()
          return true
        }
      } catch (e) {}
    }
    njWarn('deduct', '[경매] 출금 실패 (' + playerName(p) + ', ' + amt + '원)')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아이템 인벤토리
  // ══════════════════════════════════════════════════════════════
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

  function takeSlot(p, slot) {
    var inv = invOf(p)
    if (!inv) return null
    var size = invSize(inv)
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= size) return null
    var st = stackAt(inv, idx)
    if (!st) return null
    var rec = TA.itemRec(st)
    if (!rec) return null
    try { inv.setItem(idx, null) } catch (e) { return null }
    if (stackAt(inv, idx)) return null
    return rec
  }

  // 반환: 'inv' | 'drop' | 'fail'
  function giveRec(p, rec) {
    if (!p || !rec) return 'fail'
    var st = TA.makeStack(rec.id, rec.count, rec.comps)
    if (!st) return 'fail'
    var inv = invOf(p)
    if (inv) {
      try {
        if (inv.add(st) === true) return 'inv'
      } catch (e) {}
    }
    var left = stackCount(st)
    if (left <= 0) return 'inv'
    try { p.drop(st, false); return 'drop' } catch (e2) {}
    try { p.give(st); return 'inv' } catch (e3) {}
    return 'fail'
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
  // 3. 저장 — persistentData
  //    auction_listings : id|sellerUuid|sellerName|itemId|count|comps|name|grade|enh|
  //                       start|buyout|created|endAt|topBid|topUuid|topName|category|state
  //    auction_mail     : mid|uuid|ownerName|kind|itemId|count|comps|name|grade|enh|note|at
  //    auction_seq      : 다음 id
  // ══════════════════════════════════════════════════════════════
  var KEY_LIST = 'auction_listings'
  var KEY_MAIL = 'auction_mail'
  var KEY_SEQ = 'auction_seq'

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
    try {
      data.putString(key, String(text || ''))
      return true
    } catch (e) { return false }
  }

  function nextId(server) {
    var data = pdata(server)
    var cur = 1
    try { cur = Math.max(1, Math.floor(Number(data.getInt(KEY_SEQ)) || 1)) } catch (e) { cur = 1 }
    var id = cur
    try { data.putInt(KEY_SEQ, cur + 1) } catch (e2) {}
    return id
  }

  var LISTINGS = []   // 메모리 사본 (persistentData 가 원본)
  var MAIL = []
  var loaded = false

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
      state: String(f[17] || A.ST_LIVE)
    }
  }

  function listingToLine(L) {
    return TA.packRec([L.id, L.sellerUuid, L.sellerName, L.itemId, L.count, L.comps, L.name, L.grade,
      L.enh, L.start, L.buyout, L.created, L.endAt, L.topBid, L.topUuid, L.topName, L.category, L.state])
  }

  function mailFromLine(line) {
    var f = TA.unpackRec(line)
    if (f.length < 12) return null
    return {
      mid: String(f[0]),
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

  function mailToLine(m) {
    return TA.packRec([m.mid, m.uuid, m.owner, m.kind, m.itemId, m.count, m.comps, m.name, m.grade,
      m.enh, m.note, m.at])
  }

  function loadAll(server) {
    var lines = TA.splitLines(readKey(server, KEY_LIST))
    LISTINGS = []
    for (var i = 0; i < lines.length; i++) {
      var L = listingFromLine(lines[i])
      if (L) LISTINGS.push(L)
    }
    var mlines = TA.splitLines(readKey(server, KEY_MAIL))
    MAIL = []
    for (var j = 0; j < mlines.length; j++) {
      var m = mailFromLine(mlines[j])
      if (m) MAIL.push(m)
    }
    loaded = true
  }

  function ensureLoaded(server) {
    if (!loaded) loadAll(server)
  }

  function saveListings(server) {
    var lines = []
    for (var i = 0; i < LISTINGS.length; i++) lines.push(listingToLine(LISTINGS[i]))
    return writeKey(server, KEY_LIST, lines.join('\n'))
  }

  function saveMail(server) {
    var lines = []
    for (var i = 0; i < MAIL.length; i++) lines.push(mailToLine(MAIL[i]))
    return writeKey(server, KEY_MAIL, lines.join('\n'))
  }

  function addMail(server, uuid, owner, kind, rec, note) {
    if (!uuid) return null
    var mine = 0
    for (var i = 0; i < MAIL.length; i++) if (MAIL[i].uuid === uuid) mine++
    if (mine >= A.MAX_MAIL) {
      console.error('[경매] 수령함이 가득 찼습니다 (' + owner + ') — ' + (kind === 'money' ? (rec + '원') : (rec ? rec.id : '?')) + ' ' + note)
      return null
    }
    var m = {
      mid: String(nextId(server)),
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
      m.note = String(note || '경매 정산금')
    } else {
      m.itemId = String(rec.id)
      m.count = Math.max(1, Math.floor(Number(rec.count) || 1))
      m.comps = String(rec.comps || '')
      m.name = String(rec.name || rec.id)
      m.grade = String(rec.grade || '')
      m.enh = Math.floor(Number(rec.enh) || 0)
    }
    MAIL.push(m)
    return m
  }

  // 아이템/돈을 '받는 사람'에게 전달한다. 오프라인이거나 가방이 가득 차면 수령함으로.
  function deliver(server, uuid, name, rec, note) {
    var p = playerByUuid(server, uuid)
    if (p) {
      var r = giveRec(p, rec)
      if (r === 'inv' || r === 'drop') {
        tell(p, '[경매] ' + note + ' — ' + (rec.name || rec.id) + ' x' + rec.count + ' 을(를) 받았습니다.')
        if (r === 'drop') tell(p, '[경매] 가방이 가득 차 발밑에 떨어뜨렸습니다.')
        return true
      }
    }
    var m = addMail(server, uuid, name, 'item', rec, note)
    if (p) tell(p, '[경매] 수령함에 ' + (rec.name || rec.id) + ' x' + rec.count + ' 이(가) 들어왔습니다. (/경매 → 수령함)')
    return Boolean(m)
  }

  // 돈을 보낸다 — 계좌가 없거나 실패하면 수령함에 '돈'으로 보관
  function payMoney(server, uuid, name, amount, note) {
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return true
    var p = playerByUuid(server, uuid)
    if (p) {
      if (depositMoney(p, amt)) {
        tell(p, '[경매] ' + note + ' ' + TA.fmtMoney(amt) + '원이 계좌에 들어왔습니다.')
        return true
      }
    }
    addMail(server, uuid, name, 'money', amt, note)
    if (p) tell(p, '[경매] ' + note + ' ' + TA.fmtMoney(amt) + '원을 수령함에 보관했습니다. (/경매 → 수령함)')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 전송
  // ══════════════════════════════════════════════════════════════
  function listingRecord(L, meUuid) {
    return TA.packRec([L.id, L.itemId, L.count, L.comps, L.name, L.grade, L.enh, L.start, L.buyout,
      L.endAt, L.topBid, L.topName, L.category, L.sellerName, (L.sellerUuid === meUuid) ? 1 : 0])
  }

  function mailRecord(m) {
    return TA.packRec([m.mid, m.kind, m.itemId, m.count, m.comps, m.name, m.grade, m.enh, m.note, m.at])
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
    var mailLines = []
    var mailCount = 0
    for (i = 0; i < MAIL.length; i++) {
      if (MAIL[i].uuid !== meUuid) continue
      mailCount++
      mailLines.push(mailRecord(MAIL[i]))
    }
    var bal = balanceOf(p)
    try {
      p.sendData(CH.AUCTION_STATE, {
        open: true,
        meName: TA.esc(me),
        isOp: isOp(p),
        balance: bal,
        liveText: live.join('\n'),
        mineText: mine.join('\n'),
        mailText: mailLines.join('\n'),
        mailCount: mailCount,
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
  // 5. 정산
  // ══════════════════════════════════════════════════════════════
  function findListing(id) {
    var want = String(id)
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].id === want) return LISTINGS[i]
    }
    return null
  }

  function dropListing(id) {
    var want = String(id)
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].id !== want) continue
      LISTINGS.splice(i, 1)
      return true
    }
    return false
  }

  // 낙찰/유찰 정산 — 한 건
  function settleOne(server, L) {
    if (!L) return false
    var price = Math.floor(Number(L.topBid) || 0)
    var sold = price > 0 && Boolean(L.topUuid)
    var itemRec = { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
    // 크래시 복구 표시 — 이 상태에서 죽으면 다음 로드 때 '이미 지급'으로 보고 버린다
    L.state = 'settling'
    saveListings(server)
    if (sold) {
      var fee = TA.feeOf(price)
      var net = TA.netOf(price)
      payMoney(server, L.sellerUuid, L.sellerName, net, '경매 낙찰 정산(수수료 ' + TA.fmtMoney(fee) + '원)')
      deliver(server, L.topUuid, L.topName, itemRec, '경매 낙찰')
      newsTo(server, L.sellerUuid, L.name + ' x' + L.count + ' 낙찰 — ' + TA.fmtMoney(net) + '원 정산', 'sold')
      newsTo(server, L.topUuid, L.name + ' x' + L.count + ' 낙찰 — 수령함에서 받으세요', 'won')
      try {
        console.info('[경매] 낙찰 #' + L.id + ' ' + L.name + ' x' + L.count + ' → ' + L.topName +
          ' / 정산 ' + net + '원 (수수료 ' + fee + ')')
      } catch (e) {}
    } else {
      deliver(server, L.sellerUuid, L.sellerName, itemRec, '유찰 반환')
      newsTo(server, L.sellerUuid, L.name + ' x' + L.count + ' 유찰 — 수령함에서 찾아가세요', 'unsold')
      try { console.info('[경매] 유찰 #' + L.id + ' ' + L.name + ' x' + L.count) } catch (e2) {}
    }
    dropListing(L.id)
    saveListings(server)
    return true
  }

  function settleDue(server) {
    ensureLoaded(server)
    var now = nowMs()
    var ids = []
    var i
    for (i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].state === 'settling') {
        // 예전에 정산 중이던 것 — 지급 여부를 알 수 없으므로 중복 지급을 피한다
        console.error('[경매] 정산 중이던 경매 #' + LISTINGS[i].id + ' 를 정리했습니다(중복 지급 방지).')
        dropListing(LISTINGS[i].id)
        i--
        continue
      }
      if (LISTINGS[i].state === A.ST_LIVE && Number(LISTINGS[i].endAt) <= now) ids.push(LISTINGS[i].id)
    }
    if (ids.length === 0) {
      saveListings(server)
      return 0
    }
    var n = 0
    for (i = 0; i < ids.length; i++) {
      var L = findListing(ids[i])
      if (!L) continue
      if (settleOne(server, L)) n++
    }
    saveListings(server)
    if (n > 0) console.info('[경매] ' + n + '건 정산 완료')
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 동작 — 등록 / 입찰 / 즉시구매 / 취소 / 수령
  // ══════════════════════════════════════════════════════════════
  function countMine(uuid) {
    var n = 0
    for (var i = 0; i < LISTINGS.length; i++) {
      if (LISTINGS[i].sellerUuid === uuid && LISTINGS[i].state === A.ST_LIVE) n++
    }
    return n
  }

  function registerListing(server, p, slot, startPrice, buyout, durId) {
    ensureLoaded(server)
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
    var dur = TA.durationOf(durId)
    var rec = takeSlot(p, slot)
    if (!rec) {
      sendState(server, p, '그 칸에 아이템이 없습니다.')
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
      state: A.ST_LIVE
    }
    LISTINGS.push(L)
    if (!saveListings(server)) {
      dropListing(L.id)
      var back = giveRec(p, rec)
      sendState(server, p, '경매 등록을 저장하지 못했습니다. 아이템은 ' + (back === 'inv' ? '가방으로' : '발밑으로') + ' 돌려드렸습니다.')
      return
    }
    sendState(server, p, rec.name + ' x' + rec.count + ' 을(를) ' + dur.label + ' 경매에 올렸습니다. (시작가 ' +
      TA.fmtMoney(L.start) + '원)')
    tell(p, '[경매] 등록 완료 — ' + rec.name + ' x' + rec.count + ' · 시작가 ' + TA.fmtMoney(L.start) + '원' +
      (L.buyout > 0 ? ' · 즉시구매 ' + TA.fmtMoney(L.buyout) + '원' : '') + ' · 마감 ' + TA.fmtDate(L.endAt))
    tell(p, '[경매] 낙찰되면 수수료 ' + A.FEE_PCT + '%를 뺀 금액이 정산됩니다.')
  }

  function doBid(server, p, id, amount) {
    ensureLoaded(server)
    var L = findListing(id)
    var meUuid = uuidOf(p)
    var me = playerName(p)
    if (!L || L.state !== A.ST_LIVE) {
      sendState(server, p, '이미 끝난 경매입니다.')
      return
    }
    if (L.sellerUuid === meUuid) {
      sendState(server, p, '내가 올린 경매에는 입찰할 수 없습니다.')
      return
    }
    if (L.buyout > 0 && amount >= L.buyout) {
      sendState(server, p, '즉시구매가 이상은 「즉시구매」를 눌러 주세요.')
      return
    }
    var v = TA.validBid(amount, L.topBid, L.start, L.buyout)
    if (!v.ok) {
      sendState(server, p, v.why)
      return
    }
    var amt = Math.floor(amount)
    if (L.topUuid === meUuid) {
      // 내가 최고 입찰자인데 금액을 올리는 경우 — 차액만 더 낸다
      var diff = amt - Math.floor(L.topBid)
      if (diff <= 0) {
        sendState(server, p, '이미 내가 최고 입찰자입니다.')
        return
      }
      if (!deductMoney(p, diff)) {
        sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(diff) + '원)')
        return
      }
      L.topBid = amt
      saveListings(server)
      sendState(server, p, '입찰가를 ' + TA.fmtMoney(amt) + '원으로 올렸습니다.')
      return
    }
    if (!deductMoney(p, amt)) {
      sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(amt) + '원)')
      return
    }
    // 이전 최고 입찰자 환불
    var prevUuid = L.topUuid
    var prevName = L.topName
    var prevAmt = Math.floor(Number(L.topBid) || 0)
    if (prevUuid && prevAmt > 0) {
      var prevP = playerByUuid(server, prevUuid)
      var refunded = false
      if (prevP) refunded = depositMoney(prevP, prevAmt)
      if (!refunded) {
        addMail(server, prevUuid, prevName, 'money', prevAmt, '입찰 환불')
        if (prevP) tell(prevP, '[경매] ' + TA.fmtMoney(prevAmt) + '원을 수령함에 보관했습니다. (/경매 → 수령함)')
      } else if (prevP) {
        tell(prevP, '[경매] 더 높은 입찰이 들어와 ' + TA.fmtMoney(prevAmt) + '원을 돌려받았습니다.')
      }
      newsTo(server, prevUuid, '상회 입찰 — ' + TA.fmtMoney(prevAmt) + '원 환불', 'outbid')
    }
    L.topBid = amt
    L.topUuid = meUuid
    L.topName = me
    if (!saveListings(server)) {
      // 저장 실패 → 돈을 되돌린다 (아이템·돈이 묶이지 않게)
      deductSafely(server, p, amt)
      L.topBid = prevAmt
      L.topUuid = prevUuid
      L.topName = prevName
      sendState(server, p, '입찰을 저장하지 못했습니다. 금액은 되돌렸습니다.')
      return
    }
    sendState(server, p, '입찰했습니다 — ' + TA.fmtMoney(amt) + '원')
    tell(p, '[경매] ' + L.name + ' x' + L.count + ' 에 ' + TA.fmtMoney(amt) + '원을 입찰했습니다.')
    var sp = playerByUuid(server, L.sellerUuid)
    if (sp) tell(sp, '[경매] ' + L.name + ' x' + L.count + ' 에 ' + me + ' 님이 ' + TA.fmtMoney(amt) + '원 입찰했습니다.')
  }

  // 저장 실패 시 입찰금을 돌려주는 보조 (실패하면 수령함에 돈으로 보관)
  function deductSafely(server, p, amt) {
    if (depositMoney(p, amt)) return true
    addMail(server, uuidOf(p), playerName(p), 'money', amt, '입찰 취소 환불')
    return false
  }

  function doBuyout(server, p, id) {
    ensureLoaded(server)
    var L = findListing(id)
    var meUuid = uuidOf(p)
    if (!L || L.state !== A.ST_LIVE) {
      sendState(server, p, '이미 끝난 경매입니다.')
      return
    }
    if (L.sellerUuid === meUuid) {
      sendState(server, p, '내가 올린 경매는 즉시구매할 수 없습니다.')
      return
    }
    if (!(L.buyout > 0)) {
      sendState(server, p, '이 경매는 즉시구매가 없습니다.')
      return
    }
    var price = Math.floor(L.buyout)
    if (!deductMoney(p, price)) {
      sendState(server, p, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(price) + '원)')
      return
    }
    // 이전 입찰자 환불
    var prevUuid = L.topUuid
    var prevAmt = Math.floor(Number(L.topBid) || 0)
    if (prevUuid && prevAmt > 0) {
      var prevP = playerByUuid(server, prevUuid)
      var okRefund = prevP ? depositMoney(prevP, prevAmt) : false
      if (!okRefund) {
        addMail(server, prevUuid, L.topName, 'money', prevAmt, '즉시구매로 인한 입찰 환불')
        if (prevP) tell(prevP, '[경매] ' + TA.fmtMoney(prevAmt) + '원을 수령함에 보관했습니다.')
      } else if (prevP) {
        tell(prevP, '[경매] 즉시구매가 발생해 ' + TA.fmtMoney(prevAmt) + '원을 돌려받았습니다.')
      }
      newsTo(server, prevUuid, '즉시구매 발생 — ' + TA.fmtMoney(prevAmt) + '원 환불', 'outbid')
    }
    L.topBid = price
    L.topUuid = meUuid
    L.topName = playerName(p)
    L.endAt = nowMs()
    var fee = TA.feeOf(price)
    var itemRec = { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
    L.state = 'settling'
    saveListings(server)
    deliver(server, meUuid, playerName(p), itemRec, '즉시구매')
    payMoney(server, L.sellerUuid, L.sellerName, TA.netOf(price), '즉시구매 정산(수수료 ' + TA.fmtMoney(fee) + '원)')
    newsTo(server, L.sellerUuid, L.name + ' x' + L.count + ' 즉시구매 — ' + TA.fmtMoney(TA.netOf(price)) + '원 정산', 'sold')
    dropListing(L.id)
    saveListings(server)
    sendState(server, p, '즉시구매 완료 — ' + L.name + ' x' + L.count + ' (수수료 ' + TA.fmtMoney(fee) + '원은 판매자 부담)')
    tell(p, '[경매] 즉시구매 완료 — ' + L.name + ' x' + L.count + ' · ' + TA.fmtMoney(price) + '원')
    try {
      console.info('[경매] 즉시구매 #' + L.id + ' ' + L.name + ' x' + L.count + ' by ' + playerName(p) + ' (' + price + '원)')
    } catch (e) {}
  }

  function doCancel(server, p, id) {
    ensureLoaded(server)
    var L = findListing(id)
    var meUuid = uuidOf(p)
    if (!L || L.state !== A.ST_LIVE) {
      sendState(server, p, '이미 끝난 경매입니다.')
      return
    }
    if (L.sellerUuid !== meUuid) {
      sendState(server, p, '내가 올린 경매만 내릴 수 있습니다.')
      return
    }
    if (Number(L.topBid) > 0) {
      sendState(server, p, '입찰이 들어온 경매는 내릴 수 없습니다. (입찰자 보호)')
      return
    }
    var rec = { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
    dropListing(L.id)
    saveListings(server)
    var r = giveRec(p, rec)
    if (r === 'fail') {
      addMail(server, meUuid, playerName(p), 'item', rec, '경매 취소 반환')
      sendState(server, p, '경매를 내렸습니다. 아이템은 수령함에 있습니다.')
      return
    }
    sendState(server, p, '경매를 내렸습니다 — ' + L.name + ' x' + L.count + (r === 'drop' ? ' (가방이 가득 차 발밑에 떨어뜨림)' : ''))
  }

  function doTake(server, p, mid) {
    ensureLoaded(server)
    var meUuid = uuidOf(p)
    var want = String(mid)
    var idx = -1
    for (var i = 0; i < MAIL.length; i++) {
      if (MAIL[i].mid === want && MAIL[i].uuid === meUuid) { idx = i; break }
    }
    if (idx < 0) {
      sendState(server, p, '수령함에서 찾지 못했습니다.')
      return
    }
    var m = MAIL[idx]
    if (m.kind === 'money') {
      if (!depositMoney(p, m.count)) {
        sendState(server, p, '돈을 넣지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
        return
      }
      MAIL.splice(idx, 1)
      saveMail(server)
      sendState(server, p, TA.fmtMoney(m.count) + '원을 계좌에 넣었습니다.')
      return
    }
    var rec = { id: m.itemId, count: m.count, comps: m.comps, name: m.name, grade: m.grade, enh: m.enh }
    var r = giveRec(p, rec)
    if (r === 'fail') {
      sendState(server, p, '가방에 넣지 못했습니다. 칸을 비우고 다시 받아 주세요.')
      return
    }
    MAIL.splice(idx, 1)
    saveMail(server)
    sendState(server, p, (m.name || m.itemId) + ' x' + m.count + ' 을(를) 받았습니다.' + (r === 'drop' ? ' (발밑에 떨어뜨림)' : ''))
  }

  function takeAll(server, p) {
    ensureLoaded(server)
    var meUuid = uuidOf(p)
    var n = 0
    var i = 0
    while (i < MAIL.length) {
      if (MAIL[i].uuid !== meUuid) { i++; continue }
      var m = MAIL[i]
      var ok = false
      if (m.kind === 'money') {
        ok = depositMoney(p, m.count)
      } else {
        var rec = { id: m.itemId, count: m.count, comps: m.comps, name: m.name, grade: m.grade, enh: m.enh }
        ok = (giveRec(p, rec) !== 'fail')
      }
      if (ok) {
        MAIL.splice(i, 1)
        n++
      } else {
        i++
      }
    }
    saveMail(server)
    sendState(server, p, n > 0 ? (n + '칸을 받았습니다.') : '받을 것이 없습니다.')
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 명령어
  // ══════════════════════════════════════════════════════════════
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands

    function adminInfo(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) {
        tell(p, '[경매] 관리자(OP) 전용입니다.')
        return 0
      }
      var server = ctx.source.server
      ensureLoaded(server)
      var live = 0
      var bids = 0
      var hold = 0
      var i
      for (i = 0; i < LISTINGS.length; i++) {
        if (LISTINGS[i].state !== A.ST_LIVE) continue
        live++
        if (Number(LISTINGS[i].topBid) > 0) {
          bids++
          hold += Number(LISTINGS[i].topBid)
        }
      }
      tell(p, '[경매 관리] 진행 중 ' + live + '건 · 입찰 ' + bids + '건 (보관 중인 입찰금 ' + TA.fmtMoney(hold) + '원)')
      tell(p, '[경매 관리] 수령함 ' + MAIL.length + '칸 · 수수료 ' + A.FEE_PCT + '%')
      tell(p, '[경매 관리] 하위 명령 — 정산 · 내리기 <번호> · 수령함비우기 <닉네임>')
      for (i = 0; i < LISTINGS.length && i < 10; i++) {
        var L = LISTINGS[i]
        if (L.state !== A.ST_LIVE) continue
        tell(p, '  #' + L.id + ' ' + L.name + ' x' + L.count + ' · 시작 ' + TA.fmtMoney(L.start) +
          ' · 입찰 ' + TA.fmtMoney(L.topBid) + ' · 마감 ' + TA.fmtDate(L.endAt) + ' · ' + L.sellerName)
      }
      return 1
    }

    function adminSettle(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) return 0
      var n = settleDue(ctx.source.server)
      tell(p, '[경매 관리] ' + n + '건을 정산했습니다.')
      return 1
    }

    function adminDrop(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) return 0
      var num = String(ctx.getArgument('번호'))
      if (num.length > 2 && num.substring(num.length - 2) === '.0') num = num.substring(0, num.length - 2)
      var server = ctx.source.server
      ensureLoaded(server)
      var L = findListing(num)
      if (!L) {
        tell(p, '[경매 관리] #' + num + ' 경매가 없습니다.')
        return 0
      }
      var rec = { id: L.itemId, count: L.count, comps: L.comps, name: L.name, grade: L.grade, enh: L.enh }
      if (Number(L.topBid) > 0 && L.topUuid) {
        var bp = playerByUuid(server, L.topUuid)
        var rf = bp ? depositMoney(bp, Number(L.topBid)) : false
        if (!rf) addMail(server, L.topUuid, L.topName, 'money', Number(L.topBid), '관리자 취소 환불')
        newsTo(server, L.topUuid, '경매 취소 — ' + TA.fmtMoney(Number(L.topBid)) + '원 환불', 'outbid')
      }
      dropListing(L.id)
      saveListings(server)
      deliver(server, L.sellerUuid, L.sellerName, rec, '관리자 취소 반환')
      tell(p, '[경매 관리] #' + num + ' 을(를) 내렸습니다. 판매자에게 돌려줬습니다.')
      return 1
    }

    function adminFlush(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) return 0
      var who = String(ctx.getArgument('닉네임'))
      var server = ctx.source.server
      var target = null
      var players = onlinePlayers(server)
      for (var i = 0; i < players.length; i++) {
        if (playerName(players[i]).toLowerCase() === who.toLowerCase()) target = players[i]
      }
      if (!target) {
        tell(p, '[경매 관리] 접속 중인 "' + who + '" 님을 찾지 못했습니다.')
        return 0
      }
      takeAll(server, target)
      tell(p, '[경매 관리] ' + who + ' 님의 수령함을 정리했습니다.')
      return 1
    }

    var admin = Commands.literal('관리').executes(adminInfo)
    admin = admin.then(Commands.literal('정산').executes(adminSettle))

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
      } catch (eN) {
        console.error('[경매] 내리기 인자를 붙이지 못했습니다: ' + eN)
      }
    }

    var nameArg = argType('STRING', '닉네임')
    if (nameArg) {
      try {
        admin = admin.then(Commands.literal('수령함비우기').then(Commands.argument('닉네임', nameArg).executes(adminFlush)))
      } catch (eN2) {
        console.error('[경매] 수령함비우기 인자를 붙이지 못했습니다: ' + eN2)
      }
    }

    event.register(
      Commands.literal('경매')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          var server = ctx.source.server
          ensureLoaded(server)
          settleDue(server)
          sendState(server, p, '')
          return 1
        })
        .then(admin)
    )
  })

  // ══════════════════════════════════════════════════════════════
  // 8. 클라이언트 요청
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(CH.AUCTION_ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var act = String(nbtStr(event.data, 'act') || '')
    if (!act) return
    if (act === 'open' || act === 'refresh') {
      ensureLoaded(server)
      settleDue(server)
      sendState(server, p, '')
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
      registerListing(server, p, slot, start, buyout, durId)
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
    if (act === 'take') {
      doTake(server, p, String(nbtStr(event.data, 'mid') || ''))
      return
    }
    if (act === 'take_all') {
      takeAll(server, p)
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 9. 시작 · 주기 정산
  // ══════════════════════════════════════════════════════════════
  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    loaded = false
    ensureLoaded(server)
    var n = settleDue(server)
    console.info('[경매] 경매장 목록 ' + LISTINGS.length + '건 · 수령함 ' + MAIL.length + '칸 로드' + (n > 0 ? ' · ' + n + '건 정산' : ''))
  }))

  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % A.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      ensureLoaded(server)
      settleDue(server)
    })
  })

  console.info('[경매] Auction_Server_v1.js 준비 완료 (' + TA.VERSION + ')')
})()
