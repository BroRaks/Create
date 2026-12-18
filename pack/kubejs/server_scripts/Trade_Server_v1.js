// kubejs/server_scripts/Trade_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🤝 1:1 안전 거래 — 서버
//    /거래 <닉네임>   거래 신청 (상대에게 클릭 가능한 [수락] [거절], 30초 유효)
//    /거래 수락        신청 수락 → 거래창
//    /거래 거절        신청 거절
//    /거래 취소        진행 중인 거래 취소
//    /거래 관리        (OP) 진행 중인 거래 확인 · 강제 취소
//
//  ── 복사·먹튀 방지 설계 (핵심) ─────────────────────────────────
//   1) 아이템은 **거래 칸에 올리는 순간 인벤토리에서 빠져 서버가 보관**한다.
//      (내 인벤토리와 거래 칸에 동시에 존재하는 순간이 없다 → 복사 불가)
//      보관 목록은 매 변경마다 server.persistentData 에도 적어 두고,
//      세션이 사라졌는데 기록이 남아 있으면(서버 재시작·스크립트 리로드)
//      그 아이템을 주인에게 돌려준다(증발 불가).
//   2) 아이템·금액이 **조금이라도 바뀌면 양쪽 '준비 완료'가 즉시 풀린다.**
//      상대가 몰래 값을 바꿔도 확정 직전에 다시 확인해야 한다.
//   3) 최종 교환은 서버에서 한 번에 검증한다:
//      양쪽 접속 · 거리 12블록 · 양쪽 확정 · 잔액 · 가방 공간 · 아이템 실존/수량/NBT.
//      검증을 통과해야만 손을 대고, 돈은 저널(장부)을 남겨 하나라도 실패하면 전액 되돌린다.
//   4) 아이템 전달은 절대 '버리기'로 끝나지 않는다. 가방이 가득 차면 발밑에 떨구고 알린다.
//      (돈은 원자적으로: 내기→받기 실패 시 전액 환불)
//   5) 창 닫기·취소·로그아웃·거리 이탈·시간 초과 → 보관 아이템 전부 주인에게 반환.
//      접속이 끊긴 사람의 아이템은 '돌려줄 목록'에 저장해 두었다가 다음 접속 때 준다.
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · client_scripts/Trade_Client_v1.js
//        Create: Numismatics (화폐 `원`)
// ══════════════════════════════════════════════════════════════════════
(function () {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[거래] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var T = TA.TRADE
  var ST = TA.STAGE
  var CH = TA.CH

  // ══════════════════════════════════════════════════════════════
  // 0. 도구
  // ══════════════════════════════════════════════════════════════
  function nowMs() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[거래] ' + label + ' → ' + e)
      return undefined
    }
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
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

  function findOnline(server, name) {
    var want = String(name === undefined || name === null ? '' : name).replace(/^@/, '').toLowerCase()
    if (!want) return null
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      if (playerName(players[i]).toLowerCase() === want) return players[i]
    }
    return null
  }

  function isOp(p) {
    try { return Boolean(p.hasPermissions(2)) } catch (e) { return false }
  }

  function serverOf(p) {
    try { if (p.server) return p.server } catch (e) {}
    try { return p.getServer() } catch (e2) {}
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 화폐 — Create: Numismatics 계좌
  //    (상점 파일과 독립. 같은 모드 API 를 이 파일 안에서 다시 구현한다)
  // ══════════════════════════════════════════════════════════════
  var NJ = {
    numismatics: null,
    bankType: null,
    reasonHolder: null,
    bank: null,
    tried: false,
    lastTry: 0,
    cache: {},
    ready: false,
    warns: {}
  }

  function njLoad(path) {
    try { return Java.loadClass(path) } catch (e) { return null }
  }

  function njInit() {
    if (NJ.tried && NJ.bank && NJ.bankType && NJ.reasonHolder) return
    // 실패를 영구히 래치하지 않는다 — 월드 로드 전 BANK 가 비어 있어도 5초 뒤 다시 연결을 시도한다
    var now = nowMs()
    if (NJ.tried && (now - NJ.lastTry) < 5000) return
    NJ.tried = true
    NJ.lastTry = now
    NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics')
    NJ.bankType = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type')
    NJ.reasonHolder = njLoad('dev.ithundxr.createnumismatics.content.backend.ReasonHolder')
    try {
      if (NJ.numismatics) NJ.bank = NJ.numismatics.BANK
    } catch (e) { NJ.bank = null }
    NJ.ready = Boolean(NJ.bank && NJ.bankType && NJ.reasonHolder)
    if (!NJ.ready) {
      njWarn('njinit', '[거래] Create: Numismatics 은행을 연결하지 못했습니다 — 송금 기능이 잠깁니다. (아이템 거래는 가능, 5초 뒤 재시도)')
    }
  }

  function njWarn(key, text) {
    var now = nowMs()
    var last = NJ.warns[key] || 0
    if (last && (now - last) < 300000) return
    NJ.warns[key] = now
    console.error(text)
  }

  // 계좌 찾기: BANK.getAccount(uuid) → accounts.get(uuid) → 저장 데이터
  function accountOf(p) {
    njInit()
    if (!NJ.bank || !p) return null
    var uuid = null
    try { uuid = p.uuid } catch (e) { uuid = null }
    if (!uuid) return null
    var key = String(uuid)
    if (NJ.cache[key]) {
      // 캐시된 계좌가 죽었으면(월드 재로드 등) 버리고 다시 찾는다
      try { NJ.cache[key].getBalance(); return NJ.cache[key] } catch (eC) { delete NJ.cache[key] }
    }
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
        var srv = serverOf(p)
        var sd = njLoad('dev.ithundxr.createnumismatics.content.backend.BankSavedData')
        if (srv && sd) {
          var data = sd.load(srv)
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
    if (acct) NJ.cache[key] = acct
    return acct
  }

  function balanceOf(p) {
    var acct = accountOf(p)
    if (!acct) return -1
    try { return Math.floor(Number(acct.getBalance())) } catch (e) { return -1 }
  }

  function njDirty() {
    try { if (NJ.bank) NJ.bank.markBankDirty() } catch (e) {}
  }

  function acctBalance(acct) {
    try {
      var n = Number(acct.getBalance())
      return isFinite(n) ? Math.floor(n) : -1
    } catch (e) { return -1 }
  }

  // 입금 — 반환값이 없는 API 라 전후 잔액 변화가 정확히 amt 일 때만 성공으로 본다.
  // 실제 늘어난 금액(delta)을 함께 돌려줘, 부분 입금이면 저널이 그만큼만 되돌린다.
  function depositExact(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return { ok: true, delta: 0 }
    var acct = accountOf(p)
    if (!acct) {
      njWarn('noacct', '[거래] 계좌를 찾지 못해 입금할 수 없습니다. (' + playerName(p) + ')')
      return { ok: false, delta: 0 }
    }
    var before = acctBalance(acct)
    if (before < 0) return { ok: false, delta: 0 }
    try { acct.deposit(amt) } catch (e) {
      njWarn('deposit', '[거래] deposit 실패 → ' + e)
    }
    var after = acctBalance(acct)
    var delta = (after < 0) ? 0 : (after - before)
    if (delta === amt) { njDirty(); return { ok: true, delta: delta } }
    if (delta === 0 && after >= 0) {
      // 잔액이 전혀 안 변했음이 확인됐을 때만 한 번 더 시도한다 (이중 입금 불가)
      try { acct.deposit(amt) } catch (e2) {}
      after = acctBalance(acct)
      delta = (after < 0) ? 0 : (after - before)
      if (delta === amt) { njDirty(); return { ok: true, delta: delta } }
    }
    njWarn('depositdelta', '[거래] 입금 잔액 변화 불일치 (' + playerName(p) + ', 기대 +' + amt + ' 실제 +' + delta + ')')
    if (delta > 0) njDirty()
    return { ok: false, delta: Math.max(0, delta) }
  }

  function depositMoney(p, amount) {
    return depositExact(p, amount).ok
  }

  // 출금 — 팩에 든 CreateNumismatics 1.1.0 의 실제 서명은 deduct(int, ReasonHolder) 하나뿐이다.
  // 다른 서명으로 재시도하면 '실행됐는데 false' 인 경우 이중 차감이 되므로 절대 재시도하지 않고,
  // 반환값과 전후 잔액 변화(-amt)가 모두 맞을 때만 성공으로 본다.
  function deductMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    njInit()
    if (!NJ.reasonHolder) {
      njWarn('noreason', '[거래] ReasonHolder 를 불러오지 못해 출금할 수 없습니다.')
      return false
    }
    var acct = accountOf(p)
    if (!acct) return false
    var before = acctBalance(acct)
    if (before < amt) return false
    var res = null
    var threw = null
    try { res = acct.deduct(amt, NJ.reasonHolder.IGNORED) } catch (e) { threw = e }
    var after = acctBalance(acct)
    var delta = (after < 0) ? 0 : (before - after)
    if (delta === amt) { njDirty(); return true }
    if (delta > amt) {
      // 과다 차감 — 초과분만 되돌리고 성공으로 본다
      console.error('[거래] 과다 차감 감지 (' + playerName(p) + ', 기대 ' + amt + ' 실제 ' + delta + ') — 초과분 환불')
      depositMoney(p, delta - amt)
      njDirty()
      return true
    }
    if (delta > 0) {
      // 부분 차감 — 그만큼 되돌려 원상 복구한 뒤 실패로 본다
      console.error('[거래] 부분 차감 감지 (' + playerName(p) + ', 기대 ' + amt + ' 실제 ' + delta + ') — 전액 환불')
      if (!depositMoney(p, delta)) console.error('[거래] 부분 차감 환불 실패 — ' + playerName(p) + ' ' + delta + '원')
      return false
    }
    njWarn('deduct', '[거래] 출금 실패 (' + playerName(p) + ', ' + amt + '원, 반환=' + res + (threw ? ', 예외=' + threw : '') + ')')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아이템 인벤토리 도구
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

  // 내 인벤토리에서 이 칸을 꺼낸다. 실제로 꺼낸 개수를 돌려준다(클라이언트 값을 믿지 않는다).
  function takeSlot(p, slot, expectKey) {
    var inv = invOf(p)
    if (!inv) return null
    var size = invSize(inv)
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= size) return null
    var st = stackAt(inv, idx)
    if (!st) return null
    var rec = TA.itemRec(st)
    if (!rec) return null
    // 클라이언트가 본 아이템과 실제 칸 내용이 다르면(밀린 패킷·칸 이동) 꺼내지 않는다
    if (expectKey && String(expectKey) !== rec.key) return null
    // ★ inv.setItem(idx, null) 금지 — 바닐라 Inventory.setItem 이
    //   stack.isEmpty() 를 바로 호출해 null 에서 NPE 가 난다 (거래소와 동일, 2026-12-17).
    //   수량을 0 으로 줄여 빈 스택으로 만든다.
    try { st.setCount(0) } catch (e) { return null }
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e2) {}
    if (stackAt(inv, idx)) {
      // 수량 0 인데 칸이 안 비워졌으면 빈 스택 객체로 교체해 본다 (null 금지)
      var empty = null
      try { empty = Item.of('minecraft:air') } catch (e3) { empty = null }
      if (empty) {
        try { inv.setItem(idx, empty) } catch (e4) {}
        try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e5) {}
      }
    }
    if (stackAt(inv, idx)) {
      // 비우지 못했다 — 원래 수량으로 되돌리고 실패로 돌린다 (소실 방지)
      try { st.setCount(rec.count) } catch (e6) {}
      try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e7) {}
      return null
    }
    return rec
  }

  // 아이템 한 개(레코드)를 가방에 넣는다. 반환 { status:'inv'|'left', left:못 넣은 개수 }
  // 부분 전달이 일어나도 못 넣은 개수만 돌려주므로, 호출 쪽이 그만큼만
  // 우편함으로 보내거나 보관 큐에 넣으면 소실도 복제도 없다.
  // ★ 바닥 드롭 금지 — 가방이 가득 차면 호출 쪽이 우편함으로 보낸다.
  function giveRec(p, rec) {
    var total = Math.max(1, Math.floor(Number(rec && rec.count) || 1))
    if (!p || !rec) return { status: 'fail', left: total }
    if (isDead(p)) return { status: 'fail', left: total }
    var left = total
    var inv = invOf(p)
    if (inv) {
      // 1) 같은 아이템 칸에 합치기 + 빈 칸 채우기 (칸 단위로 검증 가능)
      var size = Math.min(invSize(inv), 36)
      var key = rec.key ? String(rec.key) : (String(rec.id) + '\u0001' + TA.compsKey(rec.comps))
      var max = maxStackOf(rec)
      for (var pass = 0; pass < 2 && left > 0; pass++) {
        for (var i = 0; i < size && left > 0; i++) {
          var cur = stackAt(inv, i)
          if (pass === 0) {
            if (!cur) continue
            var curRec = TA.itemRec(cur)
            if (!curRec || curRec.key !== key) continue
            var room = max - curRec.count
            if (room <= 0) continue
            var put = Math.min(room, left)
            var merged = TA.makeStack(rec.id, curRec.count + put, rec.comps)
            if (!merged) continue
            try { inv.setItem(i, merged) } catch (e1) { continue }
            var chk = stackAt(inv, i)
            var chkRec = chk ? TA.itemRec(chk) : null
            if (chkRec && chkRec.key === key && chkRec.count === curRec.count + put) left -= put
            else if (chkRec && chkRec.key === key && chkRec.count > curRec.count) left -= (chkRec.count - curRec.count)
          } else {
            if (cur) continue
            var put2 = Math.min(max, left)
            var st = TA.makeStack(rec.id, put2, rec.comps)
            if (!st) continue
            try { inv.setItem(i, st) } catch (e2) { continue }
            var chk2 = stackAt(inv, i)
            var chkRec2 = chk2 ? TA.itemRec(chk2) : null
            if (chkRec2 && chkRec2.key === key) left -= Math.min(put2, chkRec2.count)
          }
        }
      }
    }
    if (left <= 0) return { status: 'inv', left: 0 }
    return { status: 'left', left: left }
  }

  // ══════════════════════════════════════════════════════════════
  // 우편함 초과분 발송 — 바닥 드롭 대신 우편함(/우편함)으로 보낸다
  // ══════════════════════════════════════════════════════════════
  function overflowMailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  function recMailItem(it, count) {
    return {
      id: String(it.id), count: Math.max(1, Math.floor(Number(count) || 1)),
      comps: String(it.comps || ''), name: String(it.name || it.id),
      grade: String(it.grade || ''), enh: Math.floor(Number(it.enh) || 0)
    }
  }

  function sendOverflowMail(server, toUuid, toName, items, title, body, idemKey) {
    if (!items || items.length === 0) return { ok: true, duplicate: true }
    var api = overflowMailApi()
    if (!api) return { ok: false, code: 'no_mail', why: '우편함 시스템을 찾지 못했습니다.' }
    if (!server) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var res = null
    try {
      res = api.sendOverflow(server, {
        toUuid: String(toUuid || ''), toName: String(toName || ''),
        fromLabel: '거래', title: title, body: body,
        items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    return res || { ok: false, code: 'error', why: '우편 발송 중 오류가 났습니다.' }
  }

  function isDead(p) {
    if (!p) return true
    try { if (typeof p.isDeadOrDying === 'function' && p.isDeadOrDying()) return true } catch (e) {}
    try {
      var h = (typeof p.getHealth === 'function') ? Number(p.getHealth()) : Number(p.health)
      if (isFinite(h) && h <= 0) return true
    } catch (e2) {}
    return false
  }

  // 받을 공간이 있는지 미리 계산한다 (인벤토리를 건드리지 않는 시뮬레이션)
  function canFit(p, list) {
    if (!list || list.length === 0) return true
    var inv = invOf(p)
    if (!inv) return false
    var size = Math.min(invSize(inv), 36)
    var sim = []
    var i
    for (i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) { sim.push(null); continue }
      var rec = TA.itemRec(st)
      if (!rec) { sim.push(null); continue }
      sim.push({ key: rec.key, count: rec.count, max: maxStackOf(rec) })
    }
    for (var n = 0; n < list.length; n++) {
      var it = list[n]
      var left = Math.max(1, Math.floor(Number(it.count) || 1))
      var key = it.key ? String(it.key) : (String(it.id) + '\u0001' + TA.compsKey(it.comps))
      var max = maxStackOf(it)
      // 1) 같은 아이템 칸에 합치기
      for (i = 0; i < size && left > 0; i++) {
        var s = sim[i]
        if (!s || s.key !== key) continue
        var room = s.max - s.count
        if (room <= 0) continue
        var put = Math.min(room, left)
        s.count += put
        left -= put
      }
      // 2) 빈 칸 채우기
      for (i = 0; i < size && left > 0; i++) {
        if (sim[i]) continue
        var put2 = Math.min(max, left)
        sim[i] = { key: key, count: put2, max: max }
        left -= put2
      }
      if (left > 0) return false
    }
    return true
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
  // 3. 보관(에스크로) · 반환 목록 영속
  //    ta_escrow  : 플래그|세션id|uuid|이름|itemId|count|comps
  //                 플래그 L = 보관 중(주인에게 돌려줘야 함) · D = 전달 중(그냥 버린다)
  //    ta_returns : uuid|이름|itemId|count|comps   (접속이 끊긴 사람에게 다음 접속 때)
  // ══════════════════════════════════════════════════════════════
  var KEY_ESCROW = 'ta_escrow'
  var KEY_RETURNS = 'ta_returns'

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

  // 살아있는 세션의 보관 목록을 그대로 저장한다 (전달 중 표시는 따로 넘긴다)
  function saveEscrow(server, deliveringSid) {
    var lines = []
    for (var sid in SESS) {
      if (!SESS.hasOwnProperty(sid)) continue
      var s = SESS[sid]
      // 전달 단계에서는 '아직 못 받은 아이템'을 받을 사람 소유로 기록한다.
      // 한 칸씩 지급될 때마다 목록에서 빼고 다시 저장하므로, 크래시해도
      // 남은 것만 복구되고 이미 받은 것은 중복 지급되지 않는다.
      if (s.deliver) {
        var dLists = [s.deliver.toA, s.deliver.toB]
        var dOwners = [s.aUuid, s.bUuid]
        var dNames = [s.aName, s.bName]
        for (var dk = 0; dk < 2; dk++) {
          for (var di = 0; di < dLists[dk].length; di++) {
            var dit = dLists[dk][di]
            lines.push(TA.packRec(['D', sid, dOwners[dk], dNames[dk], dit.id, dit.count, dit.comps]))
          }
        }
        continue
      }
      var flag = 'L'
      var sides = [s.sideA, s.sideB]
      var owners = [s.aUuid, s.bUuid]
      var names = [s.aName, s.bName]
      for (var k = 0; k < 2; k++) {
        var side = sides[k]
        if (!side) continue
        for (var i = 0; i < side.items.length; i++) {
          var it = side.items[i]
          lines.push(TA.packRec([flag, sid, owners[k], names[k], it.id, it.count, it.comps]))
        }
      }
    }
    writeKey(server, KEY_ESCROW, lines.join('\n'))
  }

  function addReturn(server, uuid, name, rec) {
    if (!uuid || !rec) return
    var text = readKey(server, KEY_RETURNS)
    var line = TA.packRec([uuid, name, rec.id, rec.count, rec.comps])
    writeKey(server, KEY_RETURNS, text ? (text + '\n' + line) : line)
  }

  // 반환 큐를 지우지 않고 읽기만 한다 — 지급이 확인된 줄만 나중에 제거한다
  function peekReturns(server, uuid) {
    var lines = TA.splitLines(readKey(server, KEY_RETURNS))
    var mine = []
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 5) continue
      if (String(f[0]) === String(uuid)) {
        mine.push({ line: lines[i], id: f[2], count: Math.max(1, Math.floor(TA.numOf(f[3], 1))), comps: f[4] })
      }
    }
    return mine
  }

  // 지급 결과(줄별 남은 개수)를 반영해 큐를 다시 쓴다. 남은 게 있으면 줄을 유지한다.
  function settleReturns(server, uuid, results) {
    var lines = TA.splitLines(readKey(server, KEY_RETURNS))
    var keep = []
    var used = {}
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 5 || String(f[0]) !== String(uuid) || used[lines[i]]) { keep.push(lines[i]); continue }
      var left = results[lines[i]]
      if (left === undefined) { keep.push(lines[i]); continue }
      used[lines[i]] = 1
      if (left > 0) keep.push(TA.packRec([f[0], f[1], f[2], left, f[4]]))
    }
    writeKey(server, KEY_RETURNS, keep.join('\n'))
  }

  // 세션이 없는데 보관 기록이 남아 있으면 주인에게 돌려준다 (재시작·리로드·크래시 복구)
  function recoverEscrow(server) {
    var lines = TA.splitLines(readKey(server, KEY_ESCROW))
    if (lines.length === 0) return 0
    var keep = []
    var healed = 0
    var rebuild = false
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 7) { rebuild = true; continue }
      var flag = String(f[0])
      var sid = String(f[1])
      if (SESS[sid]) { keep.push(lines[i]); continue }
      rebuild = true
      // D(전달 중)도 버리지 않는다. 전달 저널은 '남은 것'만 기록하므로 여기 남은 줄은
      // 아직 못 받은 것이다 — 기록된 주인(전달 대상)에게 돌려줄 목록에 넣는다.
      addReturn(server, String(f[2]), String(f[3]), {
        id: f[4], count: Math.max(1, Math.floor(TA.numOf(f[5], 1))), comps: f[6]
      })
      healed++
    }
    if (rebuild) writeKey(server, KEY_ESCROW, keep.join('\n'))
    if (healed > 0) console.info('[거래] 남아 있던 보관 아이템 ' + healed + '개를 주인에게 돌려줄 목록에 넣었습니다.')
    return healed
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 세션
  // ══════════════════════════════════════════════════════════════
  var SESS = {}       // sid -> session
  var BY = {}         // uuid -> sid
  var INVITE = {}     // 초대 받은 uuid -> { fromUuid, fromName, at }
  var INVITE_CD = {}  // 신청자 uuid -> 마지막 신청 시각 (스팸 방지)
  var LAST_HURT = {}  // uuid -> 마지막 피해 시각 (전투 중 거래/에스크로 악용 방지)
  var ACT_LOG = {}    // uuid -> [패킷 시각...] (속도 제한)
  var COMBAT_MS = 10000
  var seq = 0

  function inCombat(p) {
    var u = uuidOf(p)
    if (!u) return false
    var at = Number(LAST_HURT[u] || 0)
    return at > 0 && (nowMs() - at) < COMBAT_MS
  }

  // 패킷 속도 제한: 일반 동작 초당 10개, refresh 는 1초에 1개까지
  function actAllowed(p, act) {
    var u = uuidOf(p)
    if (!u) return false
    var now = nowMs()
    var log = ACT_LOG[u] || []
    var keep = []
    for (var i = 0; i < log.length; i++) if ((now - log[i]) < 1000) keep.push(log[i])
    if (act === 'refresh') {
      var lastRef = Number(ACT_LOG[u + ':ref'] || 0)
      if ((now - lastRef) < 1000) { ACT_LOG[u] = keep; return false }
      ACT_LOG[u + ':ref'] = now
      ACT_LOG[u] = keep
      return true
    }
    if (keep.length >= 10) { ACT_LOG[u] = keep; return false }
    keep.push(now)
    ACT_LOG[u] = keep
    return true
  }

  function newSide() {
    return { items: [], money: 0, ready: false, confirm: false }
  }

  function sessionOf(p) {
    var u = uuidOf(p)
    if (!u) return null
    var sid = BY[u]
    if (!sid) return null
    var s = SESS[sid]
    if (!s) { delete BY[u]; return null }
    return s
  }

  function sideOf(s, p) {
    var u = uuidOf(p)
    if (!s || !u) return null
    if (s.aUuid === u) return { mine: s.sideA, other: s.sideB, mineKey: 'A', otherKey: 'B' }
    if (s.bUuid === u) return { mine: s.sideB, other: s.sideA, mineKey: 'B', otherKey: 'A' }
    return null
  }

  function otherUuidOf(s, p) {
    var u = uuidOf(p)
    if (!s) return ''
    return (u === s.aUuid) ? s.bUuid : s.aUuid
  }

  function touch(s) {
    if (s) s.tAct = nowMs()
  }

  function resetReady(s) {
    if (!s) return
    s.sideA.ready = false
    s.sideA.confirm = false
    s.sideB.ready = false
    s.sideB.confirm = false
    s.stage = ST.OPEN
  }

  function totalItems(side) {
    var n = 0
    if (!side) return 0
    for (var i = 0; i < side.items.length; i++) n += Math.max(1, Math.floor(Number(side.items[i].count) || 1))
    return n
  }

  // ── 거리 ──────────────────────────────────────────────────────
  function sameDim(pa, pb) {
    try {
      var da = String(pa.level.dimension().location())
      var db = String(pb.level.dimension().location())
      return da === db
    } catch (e) {}
    try {
      var da2 = String(pa.dimension)
      var db2 = String(pb.dimension)
      if (da2 && db2 && da2 !== 'undefined' && db2 !== 'undefined') return da2 === db2
    } catch (e2) {}
    return false   // 확인할 수 없으면 거래 불가 쪽으로 닫는다 (fail-close)
  }

  function near(pa, pb) {
    if (!pa || !pb) return false
    if (!sameDim(pa, pb)) return false
    var dx = 0
    var dy = 0
    var dz = 0
    try {
      dx = Number(pa.x) - Number(pb.x)
      dy = Number(pa.y) - Number(pb.y)
      dz = Number(pa.z) - Number(pb.z)
    } catch (e) {
      try {
        dx = Number(pa.getX()) - Number(pb.getX())
        dy = Number(pa.getY()) - Number(pb.getY())
        dz = Number(pa.getZ()) - Number(pb.getZ())
      } catch (e2) { return false }
    }
    if (!isFinite(dx) || !isFinite(dy) || !isFinite(dz)) return false
    return (dx * dx + dy * dy + dz * dz) <= (T.RANGE * T.RANGE)
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 전송
  // ══════════════════════════════════════════════════════════════
  // NBT 문자열은 writeUTF 64KB 한계가 있어 긴 텍스트를 한 필드에 넣으면
  // 패킷 인코딩 실패로 접속이 끊긴다. 거래소와 같은 방식으로 12000자
  // 조각 필드(<key>0.. + <key>Parts)로 나눠 보내고, 원래 필드는 비운다.
  function putChunked(data, key, full) {
    var s = String(full || '')
    var parts = []
    for (var ci = 0; ci < s.length && parts.length < 512; ci += 12000) {
      parts.push(s.substring(ci, ci + 12000))
    }
    if (parts.length === 0) parts.push('')
    data[key + 'Parts'] = parts.length
    for (var pi = 0; pi < parts.length; pi++) data[key + pi] = parts[pi]
    data[key] = ''
  }

  // 클라이언트가 조각으로 보낸 긴 텍스트 합치기 (구형 단일 필드 폴백)
  function joinedText(data, key) {
    var n = Math.floor(nbtNum(data, key + 'Parts', 0))
    if (!(n > 0)) return nbtStr(data, key)
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(nbtStr(data, key + i))
    return parts.join('')
  }

  function sendStateTo(server, s, sideKey, p, msg) {
    if (!p || !s) return
    var mine = (sideKey === 'A') ? s.sideA : s.sideB
    var other = (sideKey === 'A') ? s.sideB : s.sideA
    var myName = (sideKey === 'A') ? s.aName : s.bName
    var otherName = (sideKey === 'A') ? s.bName : s.aName
    var otherP = playerByUuid(server, (sideKey === 'A') ? s.bUuid : s.aUuid)
    var deadline = s.stage === ST.DONE || s.stage === ST.CANCEL ? 0 : (Number(s.tAct) + T.IDLE_MS)
    var bal = balanceOf(p)
    var payload = {
        kind: (s.stage === ST.DONE || s.stage === ST.CANCEL) ? 'end' : 'open',
        sid: String(s.id),
        stage: String(s.stage),
        side: sideKey,
        meName: TA.esc(myName),
        otherName: TA.esc(otherName),
        myItems: TA.encodeItems(mine.items),
        otherItems: TA.encodeItems(other.items),
        myMoney: Math.floor(Number(mine.money) || 0),
        otherMoney: Math.floor(Number(other.money) || 0),
        myReady: Boolean(mine.ready),
        otherReady: Boolean(other.ready),
        myConfirm: Boolean(mine.confirm),
        otherConfirm: Boolean(other.confirm),
        myBalance: bal,
        invText: encodeInv(p),
        otherOnline: Boolean(otherP),
        now: nowMs(),
        deadline: deadline,
        remainMs: deadline > 0 ? Math.max(0, deadline - nowMs()) : 0,
        msg: TA.esc(msg || '')
      }
    // 아이템 comps가 큰 인벤토리/제안은 단일 필드로 64KB를 넘을 수 있어 조각 전송
    putChunked(payload, 'myItems', payload.myItems)
    putChunked(payload, 'otherItems', payload.otherItems)
    putChunked(payload, 'invText', payload.invText)
    try {
      p.sendData(CH.TRADE_STATE, payload)
    } catch (e) {
      console.error('[거래] 상태 전송 실패 → ' + e)
    }
  }

  function sendBoth(server, s, msg) {
    if (!s) return
    var pa = playerByUuid(server, s.aUuid)
    var pb = playerByUuid(server, s.bUuid)
    if (pa) sendStateTo(server, s, 'A', pa, msg)
    if (pb) sendStateTo(server, s, 'B', pb, msg)
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 세션 정리 · 반환
  // ══════════════════════════════════════════════════════════════
  // 아이템을 주인에게 돌려준다. 접속이 없거나 전달이 실패하면 '다음 접속 때 줄 목록'에 넣는다.
  // 인벤토리가 가득 차 못 넣은 몫은 우편함으로 보낸다(실패하면 보관 큐로).
  // tag: 같은 반환을 다시 시도해도 중복 우편이 안 되게 하는 세션 식별자(있으면 멱등 키에 사용)
  function returnTo(server, p, uuid, name, items, tag) {
    var mailed = 0
    var queued = 0
    if (!items) return { mailed: 0, queued: 0 }
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      if (!p || isDead(p)) {
        addReturn(server, uuid, name, it)
        queued++
        continue
      }
      var r = null
      try { r = giveRec(p, it) } catch (e) { r = null }
      if (!r) r = { status: 'fail', left: Math.max(1, Math.floor(Number(it.count) || 1)) }
      if (r.left > 0) {
        var idem = tag ? ('trade-return:' + String(tag) + ':' + i) : ''
        var mailRes = sendOverflowMail(server, uuid, name, [recMailItem(it, r.left)],
          '거래 아이템 반환',
          '거래가 취소되어 돌려드리는 아이템입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함)',
          idem)
        if (mailRes && mailRes.ok) mailed++
        else {
          // 우편 발송도 실패하면 다음 접속에 줄 목록에 넣는다 (유실 방지)
          addReturn(server, uuid, name, { id: it.id, count: r.left, comps: it.comps })
          queued++
        }
      }
    }
    return { mailed: mailed, queued: queued }
  }

  function closeSession(server, s, stage, msg) {
    if (!s || s.closing) return
    s.closing = true
    s.stage = stage
    var pa = playerByUuid(server, s.aUuid)
    var pb = playerByUuid(server, s.bUuid)
    // 전달 단계에서 취소로 들어오면 이미 돈이 오간 뒤다 — 남은 전달분은 받을 사람에게 큐로 보낸다
    var backA
    var backB
    if (s.deliver) {
      backA = returnTo(server, pa, s.aUuid, s.aName, s.deliver.toA, s.id + ':deliver')
      backB = returnTo(server, pb, s.bUuid, s.bName, s.deliver.toB, s.id + ':deliver')
      s.deliver = null
    } else {
      backA = returnTo(server, pa, s.aUuid, s.aName, s.sideA.items, s.id + ':side')
      backB = returnTo(server, pb, s.bUuid, s.bName, s.sideB.items, s.id + ':side')
    }
    s.sideA.items = []
    s.sideB.items = []
    s.sideA.money = 0
    s.sideB.money = 0
    s.sideA.ready = false
    s.sideA.confirm = false
    s.sideB.ready = false
    s.sideB.confirm = false
    delete SESS[s.id]
    delete BY[s.aUuid]
    delete BY[s.bUuid]
    saveEscrow(server)
    if (pa) {
      sendStateTo(server, s, 'A', pa, msg || '거래가 취소되었습니다.')
      if (backA.mailed > 0) tell(pa, '[거래] 가방이 가득 차 돌려받은 아이템 ' + backA.mailed + '개를 우편함으로 보냈습니다. (/우편함)')
      if (backA.queued > 0) tell(pa, '[거래] 아이템 ' + backA.queued + '칸은 다음 접속 때 돌려드립니다.')
    }
    if (pb) {
      sendStateTo(server, s, 'B', pb, msg || '거래가 취소되었습니다.')
      if (backB.mailed > 0) tell(pb, '[거래] 가방이 가득 차 돌려받은 아이템 ' + backB.mailed + '개를 우편함으로 보냈습니다. (/우편함)')
      if (backB.queued > 0) tell(pb, '[거래] 아이템 ' + backB.queued + '칸은 다음 접속 때 돌려드립니다.')
    }
  }

  function cancelByPlayer(server, p, reason) {
    var s = sessionOf(p)
    if (!s) return false
    var other = playerByUuid(server, otherUuidOf(s, p))
    closeSession(server, s, ST.CANCEL, reason || (playerName(p) + ' 님이 거래를 취소했습니다.'))
    if (other) tell(other, '[거래] ' + (reason || (playerName(p) + ' 님이 거래를 취소했습니다.')))
    tell(p, '[거래] 거래를 취소했습니다. 내놓았던 아이템은 모두 돌아왔습니다.')
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 최종 교환 — 원자적 검증 + 저널 롤백
  // ══════════════════════════════════════════════════════════════
  function moneyRollback(journal) {
    for (var i = journal.length - 1; i >= 0; i--) {
      var j = journal[i]
      if (j.kind === 'withdraw') {
        if (!depositMoney(j.p, j.amt)) console.error('[거래] 롤백 입금 실패 — ' + playerName(j.p) + ' ' + j.amt + '원 (관리자 확인 필요)')
      } else if (j.kind === 'deposit') {
        if (!deductMoney(j.p, j.amt)) console.error('[거래] 롤백 출금 실패 — ' + playerName(j.p) + ' ' + j.amt + '원 (관리자 확인 필요)')
      }
    }
  }

  // 한 사람에게 전달 목록을 한 칸씩 주고, 줄 때마다 저널(에스크로 기록)을 갱신한다.
  // 인벤토리에 못 들어간 몫은 우편함으로 보내고, 우편 발송도 실패하면 반환 큐로 보낸다.
  // 이미 준 칸은 저널에서 빠져 복제가 없다.
  function deliverList(server, s, p, uuid, name, list) {
    var out = { mailed: 0, queued: 0 }
    var seq = 0
    while (list.length > 0) {
      var it = list[0]
      var r = null
      try { r = (p && !isDead(p)) ? giveRec(p, it) : null } catch (e) { r = null }
      if (!r) r = { status: 'fail', left: Math.max(1, Math.floor(Number(it.count) || 1)) }
      if (r.left > 0) {
        var mailRes = sendOverflowMail(server, uuid, name, [recMailItem(it, r.left)],
          '거래 아이템',
          '1:1 거래로 받은 아이템입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함)',
          'trade-deliver:' + String(s.id) + ':' + String(uuid) + ':' + seq)
        if (mailRes && mailRes.ok) out.mailed++
        else {
          addReturn(server, uuid, name, { id: it.id, count: r.left, comps: it.comps })
          out.queued++
        }
      }
      seq++
      list.splice(0, 1)
      saveEscrow(server)
    }
    return out
  }

  function execTrade(server, s) {
    var pa = playerByUuid(server, s.aUuid)
    var pb = playerByUuid(server, s.bUuid)
    function abort(msg) {
      closeSession(server, s, ST.CANCEL, msg)
      if (pa) tell(pa, '[거래] ' + msg)
      if (pb) tell(pb, '[거래] ' + msg)
      return false
    }
    if (!pa || !pb) return abort('상대가 접속을 끊어 거래를 취소했습니다.')
    if (isDead(pa) || isDead(pb)) return abort('사망 상태에서는 거래를 확정할 수 없습니다.')
    if (inCombat(pa) || inCombat(pb)) return abort('전투 중이거나 피해를 입은 직후에는 거래를 확정할 수 없습니다.')
    if (!near(pa, pb)) return abort('거리가 너무 멀어 거래를 취소했습니다.')
    if (!(s.sideA.ready && s.sideB.ready)) return abort('준비 완료 상태가 아닙니다.')
    if (!(s.sideA.confirm && s.sideB.confirm)) return abort('양쪽 확정이 아닙니다.')

    var mA = Math.max(0, Math.floor(Number(s.sideA.money) || 0))
    var mB = Math.max(0, Math.floor(Number(s.sideB.money) || 0))
    var balA = balanceOf(pa)
    var balB = balanceOf(pb)
    if (mA > 0 && balA < 0) return abort('내 은행 계좌를 확인하지 못해 거래를 취소했습니다.')
    if (mB > 0 && balB < 0) return abort('상대 은행 계좌를 확인하지 못해 거래를 취소했습니다.')
    if (mA > 0 && balA < mA) return abort('내 잔액이 부족해 거래를 취소했습니다. (보유 ' + TA.fmtMoney(balA) + '원)')
    if (mB > 0 && balB < mB) return abort('상대 잔액이 부족해 거래를 취소했습니다.')
    // 가방 공간이 부족해도 거래를 막지 않는다 — 못 받은 몫은 우편함으로 보낸다

    var fromA = describeSide(s.sideA)
    var fromB = describeSide(s.sideB)

    // ── 돈 (저널) ── 하나라도 실패하면 실제로 움직인 만큼만 되돌린다
    var journal = []
    var moneyOk = true
    try {
      if (mA > 0) {
        if (deductMoney(pa, mA)) journal.push({ kind: 'withdraw', p: pa, amt: mA })
        else moneyOk = false
      }
      if (moneyOk && mB > 0) {
        if (deductMoney(pb, mB)) journal.push({ kind: 'withdraw', p: pb, amt: mB })
        else moneyOk = false
      }
      if (moneyOk && mA > 0) {
        var depB = depositExact(pb, mA)
        if (depB.delta > 0) journal.push({ kind: 'deposit', p: pb, amt: depB.delta })
        if (!depB.ok) moneyOk = false
      }
      if (moneyOk && mB > 0) {
        var depA = depositExact(pa, mB)
        if (depA.delta > 0) journal.push({ kind: 'deposit', p: pa, amt: depA.delta })
        if (!depA.ok) moneyOk = false
      }
    } catch (eMoney) {
      console.error('[거래] 송금 중 예외 → ' + eMoney)
      moneyOk = false
    }
    if (!moneyOk) {
      moneyRollback(journal)
      return abort('송금 처리에 실패해 거래를 취소했습니다. (금액은 전액 되돌렸습니다)')
    }

    // ── 아이템 전달 ── 여기서부터는 취소로 되돌리지 않는다.
    // 남은 전달분을 받을 사람 소유로 저널에 남기고 한 칸씩 지워 나간다.
    s.deliver = { toA: s.sideB.items.slice(), toB: s.sideA.items.slice() }
    s.sideA.items = []
    s.sideB.items = []
    saveEscrow(server)
    var toA = { mailed: 0, queued: 0 }
    var toB = { mailed: 0, queued: 0 }
    try {
      toA = deliverList(server, s, pa, s.aUuid, s.aName, s.deliver.toA)
      toB = deliverList(server, s, pb, s.bUuid, s.bName, s.deliver.toB)
    } catch (eItem) {
      // 예외가 나도 남은 것은 저널에 있다 — 큐로 옮겨 소실/복제를 막는다
      console.error('[거래] 아이템 전달 중 예외 → ' + eItem)
      if (s.deliver) {
        returnTo(server, null, s.aUuid, s.aName, s.deliver.toA, s.id + ':catch')
        returnTo(server, null, s.bUuid, s.bName, s.deliver.toB, s.id + ':catch')
        s.deliver = null
      }
    }
    s.deliver = null
    s.stage = ST.DONE
    s.sideA.ready = false
    s.sideB.ready = false
    s.sideA.confirm = false
    s.sideB.confirm = false
    delete SESS[s.id]
    delete BY[s.aUuid]
    delete BY[s.bUuid]
    saveEscrow(server)

    var lineA = '[거래] 완료 — ' + s.bName + ' 님에게 ' + fromA + ' 을(를) 주고 ' + fromB + ' 을(를) 받았습니다.'
    var lineB = '[거래] 완료 — ' + s.aName + ' 님에게 ' + fromB + ' 을(를) 주고 ' + fromA + ' 을(를) 받았습니다.'
    sendStateTo(server, s, 'A', pa, '거래가 완료되었습니다.')
    sendStateTo(server, s, 'B', pb, '거래가 완료되었습니다.')
    tell(pa, lineA)
    tell(pb, lineB)
    if (mA > 0 || mB > 0) {
      tell(pa, '[거래] 송금 — 보냄 ' + TA.fmtMoney(mA) + '원 · 받음 ' + TA.fmtMoney(mB) + '원')
      tell(pb, '[거래] 송금 — 보냄 ' + TA.fmtMoney(mB) + '원 · 받음 ' + TA.fmtMoney(mA) + '원')
    }
    if (toA.mailed > 0) tell(pa, '[거래] 가방이 가득 차 받은 아이템 ' + toA.mailed + '개를 우편함으로 보냈습니다. (/우편함)')
    if (toB.mailed > 0) tell(pb, '[거래] 가방이 가득 차 받은 아이템 ' + toB.mailed + '개를 우편함으로 보냈습니다. (/우편함)')
    if (toA.queued > 0) tell(pa, '[거래] 받은 아이템 ' + toA.queued + '칸은 다음 접속 때 지급됩니다.')
    if (toB.queued > 0) tell(pb, '[거래] 받은 아이템 ' + toB.queued + '칸은 다음 접속 때 지급됩니다.')
    try {
      console.info('[거래] 성사 ' + s.aName + ' ↔ ' + s.bName + ' (A→B ' + fromA + ', B→A ' + fromB + ')')
    } catch (e) {}
    return true
  }

  function describeSide(side) {
    if (!side) return '아무것도'
    var parts = []
    if (side.items && side.items.length > 0) {
      var first = side.items[0]
      var total = totalItems(side)
      parts.push(String(first.name) + (total > Number(first.count) ? ' 외 ' + (total - Number(first.count)) + '개' : ' x' + first.count))
    }
    if (Number(side.money) > 0) parts.push(TA.fmtMoney(side.money) + '원')
    if (parts.length === 0) return '아무것도'
    return parts.join(' + ')
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 신청 · 수락 · 거절
  // ══════════════════════════════════════════════════════════════
  function inviteOf(p) {
    var u = uuidOf(p)
    if (!u) return null
    var iv = INVITE[u]
    if (!iv) return null
    if ((nowMs() - Number(iv.at)) > T.REQUEST_MS) {
      delete INVITE[u]
      return null
    }
    return iv
  }

  function clearInvitesTo(uuid) {
    if (uuid) delete INVITE[uuid]
  }

  // 클릭 가능한 버튼 — 실패하면 명령어를 그대로 적어 준다
  var McClickEvent = null
  var McClickAction = null
  var McStyle = null
  var McChatFormatting = null
  try { McClickEvent = Java.loadClass('net.minecraft.network.chat.ClickEvent') } catch (e0) { McClickEvent = null }
  try { McClickAction = Java.loadClass('net.minecraft.network.chat.ClickEvent$Action') } catch (e1) { McClickAction = null }
  try { McStyle = Java.loadClass('net.minecraft.network.chat.Style') } catch (e2) { McStyle = null }
  try { McChatFormatting = Java.loadClass('net.minecraft.network.chat.ChatFormatting') } catch (e3) { McChatFormatting = null }

  function clickPart(label, colorName, cmd) {
    try {
      if (McClickEvent && McClickAction && McStyle && McChatFormatting) {
        var fmt = McChatFormatting[colorName]
        var style = McStyle.EMPTY.withColor(fmt).withClickEvent(new McClickEvent(McClickAction.RUN_COMMAND, cmd))
        return Text.of(label).withStyle(style)
      }
    } catch (e) {}
    return null
  }

  // 누를 수 있는 [수락] [거절] — 클릭이 안 되면 명령어를 글자로 보여 준다
  function buttonPair(acceptCmd, denyCmd) {
    var out = null
    var a = clickPart('[ 수락 ]', 'GREEN', acceptCmd)
    var d = clickPart('[ 거절 ]', 'RED', denyCmd)
    try {
      out = Text.of('')
      out.append(a ? a : Text.of('[수락]'))
      out.append(Text.of('   '))
      out.append(d ? d : Text.of('[거절]'))
      if (!a || !d) out.append(Text.of('   (채팅에 직접 입력: ' + acceptCmd + ' · ' + denyCmd + ')'))
      return out
    } catch (e) {}
    return null
  }

  function sendInvite(server, from, to) {
    var fromUuid = uuidOf(from)
    var toUuid = uuidOf(to)
    if (!fromUuid || !toUuid) return false
    INVITE[toUuid] = { fromUuid: fromUuid, fromName: playerName(from), at: nowMs() }
    var head = Text.of('[거래] ').append(Text.of(playerName(from))).append(Text.of(' 님이 1:1 거래를 신청했습니다. (30초 안에)'))
    tell(to, '')
    try { to.tell(head) } catch (e) { tell(to, '[거래] ' + playerName(from) + ' 님이 1:1 거래를 신청했습니다. (30초 안에)') }
    var pair = buttonPair('/거래 수락', '/거래 거절')
    if (pair) {
      try { to.tell(pair) } catch (e2) {}
    } else {
      tell(to, '  /거래 수락   또는   /거래 거절')
    }
    try { to.sendData(CH.TRADE_INVITE, { from: TA.esc(playerName(from)) }) } catch (e3) {}
    tell(from, '[거래] ' + playerName(to) + ' 님에게 거래를 신청했습니다. 상대가 수락하면 창이 열립니다.')
    return true
  }

  function requestTrade(server, p, name) {
    if (sessionOf(p)) {
      tell(p, '[거래] 이미 거래 중입니다. (/거래 취소 로 취소)')
      return
    }
    var target = findOnline(server, name)
    if (!target) {
      tell(p, '[거래] "' + String(name) + '" 님을 찾지 못했습니다. (접속 중인 닉네임을 정확히 적어 주세요)')
      return
    }
    if (uuidOf(target) === uuidOf(p)) {
      tell(p, '[거래] 자기 자신과는 거래할 수 없습니다.')
      return
    }
    if (sessionOf(target)) {
      tell(p, '[거래] ' + playerName(target) + ' 님은 다른 거래 중입니다.')
      return
    }
    if (INVITE[uuidOf(p)]) {
      tell(p, '[거래] 먼저 ' + (INVITE[uuidOf(p)].fromName) + ' 님의 신청에 답해 주세요. (/거래 수락 · /거래 거절)')
      return
    }
    if (inviteOf(target)) {
      tell(p, '[거래] ' + playerName(target) + ' 님은 이미 다른 신청을 받았습니다. 잠시 뒤에 다시 신청해 주세요.')
      return
    }
    var cdLeft = 5000 - (nowMs() - Number(INVITE_CD[uuidOf(p)] || 0))
    if (cdLeft > 0) {
      tell(p, '[거래] 신청은 5초에 한 번만 보낼 수 있습니다. (' + Math.ceil(cdLeft / 1000) + '초 뒤)')
      return
    }
    if (inCombat(p) || inCombat(target)) {
      tell(p, '[거래] 전투 중이거나 피해를 입은 직후(10초)에는 거래를 신청할 수 없습니다.')
      return
    }
    INVITE_CD[uuidOf(p)] = nowMs()
    if (!near(p, target)) {
      tell(p, '[거래] 상대가 너무 멉니다. 가까이(12블록) 가서 신청해 주세요.')
      return
    }
    sendInvite(server, p, target)
  }

  function acceptTrade(server, p) {
    if (sessionOf(p)) {
      tell(p, '[거래] 이미 거래 중입니다.')
      return
    }
    var iv = inviteOf(p)
    if (!iv) {
      tell(p, '[거래] 받은 신청이 없거나 30초가 지났습니다.')
      return
    }
    var from = playerByUuid(server, iv.fromUuid)
    if (!from) {
      delete INVITE[uuidOf(p)]
      tell(p, '[거래] 신청한 사람이 접속을 끊었습니다.')
      return
    }
    if (sessionOf(from)) {
      tell(p, '[거래] 상대가 이미 다른 거래 중입니다.')
      return
    }
    if (!near(p, from)) {
      tell(p, '[거래] 거리가 너무 멉니다. (12블록 안)')
      return
    }
    if (inCombat(p) || inCombat(from)) {
      tell(p, '[거래] 전투 중이거나 피해를 입은 직후(10초)에는 거래를 시작할 수 없습니다.')
      return
    }
    delete INVITE[uuidOf(p)]
    seq++
    // 재시작 뒤에도 겹치지 않는 세션 ID — 옛 화면의 밀린 패킷이 새 거래에 닿지 않게 한다
    var sid = 't' + nowMs().toString(36) + '-' + seq + '-' + Math.floor(Math.random() * 1679616).toString(36)
    var s = {
      id: sid,
      aUuid: iv.fromUuid,
      aName: iv.fromName,
      bUuid: uuidOf(p),
      bName: playerName(p),
      stage: ST.OPEN,
      t0: nowMs(),
      tAct: nowMs(),
      sideA: newSide(),
      sideB: newSide()
    }
    SESS[sid] = s
    BY[s.aUuid] = sid
    BY[s.bUuid] = sid
    saveEscrow(server)
    sendBoth(server, s, '거래를 시작합니다. 아이템·금액을 올린 뒤 양쪽 모두 「준비 완료」를 누르세요.')
    tell(from, '[거래] ' + s.bName + ' 님이 거래를 수락했습니다. 거래창을 열었습니다.')
    tell(p, '[거래] 거래창을 열었습니다.')
  }

  function denyTrade(server, p) {
    var iv = inviteOf(p)
    if (!iv) {
      tell(p, '[거래] 받은 신청이 없습니다.')
      return
    }
    delete INVITE[uuidOf(p)]
    var from = playerByUuid(server, iv.fromUuid)
    tell(p, '[거래] 신청을 거절했습니다.')
    if (from) tell(from, '[거래] ' + playerName(p) + ' 님이 거래 신청을 거절했습니다.')
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 명령어
  // ══════════════════════════════════════════════════════════════
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands

    function cmdRoot(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      var s = sessionOf(p)
      if (s) {
        tell(p, '[거래] 진행 중인 거래가 있습니다. (/거래 취소)')
        sendStateTo(ctx.source.server, s, (s.aUuid === uuidOf(p)) ? 'A' : 'B', p, '')
        return 1
      }
      tell(p, '[거래] 사용법 — /거래 <닉네임> 신청 · /거래 수락 · /거래 거절 · /거래 취소')
      var iv = inviteOf(p)
      if (iv) tell(p, '[거래] ' + iv.fromName + ' 님의 신청이 기다리고 있습니다. (/거래 수락)')
      return 1
    }

    function cmdRequest(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      var who = ''
      try { who = String(ctx.getArgument('닉네임')) } catch (e) { who = '' }
      if (!who) {
        cmdRoot(ctx)
        return 1
      }
      safe('request', function () { requestTrade(ctx.source.server, p, who) })
      return 1
    }

    function cmdAccept(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      safe('accept', function () { acceptTrade(ctx.source.server, p) })
      return 1
    }

    function cmdDeny(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      safe('deny', function () { denyTrade(ctx.source.server, p) })
      return 1
    }

    function cmdCancel(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      safe('cancel', function () {
        if (!cancelByPlayer(ctx.source.server, p, '')) tell(p, '[거래] 진행 중인 거래가 없습니다.')
      })
      return 1
    }

    function cmdAdmin(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) {
        tell(p, '[거래] 관리자(OP) 전용입니다.')
        return 0
      }
      var lines = []
      var count = 0
      var sid
      for (sid in SESS) {
        if (!SESS.hasOwnProperty(sid)) continue
        count++
        var s = SESS[sid]
        lines.push(' - ' + s.aName + ' ↔ ' + s.bName + ' [' + s.stage + '] 아이템 ' +
          (s.sideA.items.length + s.sideB.items.length) + '칸 · 금액 ' +
          TA.fmtMoney(s.sideA.money) + '/' + TA.fmtMoney(s.sideB.money) + '원')
      }
      tell(p, '[거래 관리] 진행 중 ' + count + '건')
      for (var i = 0; i < lines.length; i++) tell(p, lines[i])
      tell(p, '[거래 관리] 남은 보관 기록 복구: ' + recoverEscrow(ctx.source.server) + '건')
      return 1
    }

    function cmdAdminCancelAll(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) return 0
      var n = 0
      var ids = []
      var sid
      for (sid in SESS) if (SESS.hasOwnProperty(sid)) ids.push(sid)
      for (var i = 0; i < ids.length; i++) {
        var s = SESS[ids[i]]
        if (!s) continue
        closeSession(ctx.source.server, s, ST.CANCEL, '관리자가 거래를 취소했습니다.')
        n++
      }
      tell(p, '[거래 관리] 진행 중이던 ' + n + '건을 취소하고 아이템을 돌려줬습니다.')
      return 1
    }

    var root = Commands.literal('거래').executes(cmdRoot)
    root = root.then(Commands.literal('수락').executes(cmdAccept))
    root = root.then(Commands.literal('거절').executes(cmdDeny))
    root = root.then(Commands.literal('취소').executes(cmdCancel))

    var admin = Commands.literal('관리').executes(cmdAdmin)
    admin = admin.then(Commands.literal('전체취소').executes(cmdAdminCancelAll))
    root = root.then(admin)

    // /거래 <닉네임> — 인자 타입은 KubeJS 버전마다 만드는 방법이 다르다.
    //   ① event.arguments.STRING.create(event)  (KubeJS 공식 문서 방식)
    //   ② event.arguments.createString(name)
    //   ③ Brigadier StringArgumentType.string() (마지막 수단)
    var nameArg = null
    try {
      if (event.arguments && event.arguments.STRING && typeof event.arguments.STRING.create === 'function') {
        nameArg = event.arguments.STRING.create(event)
      }
    } catch (eA1) { nameArg = null }
    if (!nameArg) {
      try { nameArg = event.arguments.createString('닉네임') } catch (eA2) { nameArg = null }
    }
    if (!nameArg) {
      try { nameArg = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType').string() } catch (eA3) { nameArg = null }
    }
    if (nameArg) {
      try {
        root = root.then(Commands.argument('닉네임', nameArg).executes(cmdRequest))
      } catch (eA4) {
        console.error('[거래] 명령어 인자를 붙이지 못했습니다 — /거래 <닉네임> 없이 동작합니다: ' + eA4)
      }
    } else {
      console.warn('[거래] 명령어 인자 타입을 만들지 못했습니다 — /거래 <닉네임> 없이 동작합니다.')
    }

    event.register(root)
  })

  // ══════════════════════════════════════════════════════════════
  // 10. 클라이언트 요청
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(CH.TRADE_ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var act = String(nbtStr(event.data, 'act') || '')
    if (!act) return
    if (!actAllowed(p, act)) return
    var s = sessionOf(p)
    if (!s) {
      tell(p, '[거래] 진행 중인 거래가 없습니다.')
      return
    }
    var side = sideOf(s, p)
    if (!side) return
    if (s.stage === ST.DONE || s.stage === ST.CANCEL) return
    if (s.deliver || s.closing) return
    // 세션 ID 대조 — 이전 거래 화면에서 밀려 온 패킷은 버리고 현재 상태를 다시 보낸다
    var reqSid = String(nbtStr(event.data, 'sid') || '')
    if (reqSid && reqSid !== String(s.id)) {
      sendStateTo(server, s, side.mineKey, p, '')
      return
    }
    // 화면이 스스로 새로고침을 요청하는 것은 '사용자 동작'이 아니다 — 무응답 자동 취소 시간을 늘리지 않는다
    if (act === 'refresh') {
      sendStateTo(server, s, side.mineKey, p, '')
      return
    }
    touch(s)
    if (act === 'cancel' || act === 'close') {
      cancelByPlayer(server, p, '')
      return
    }
    if (act === 'add') {
      var slot = Math.floor(nbtNum(event.data, 'slot', -1))
      if (slot < 0) return
      if (side.mine.items.length >= T.MAX_SLOTS) {
        sendStateTo(server, s, side.mineKey, p, '거래 칸은 ' + T.MAX_SLOTS + '칸까지입니다.')
        return
      }
      if (inCombat(p)) {
        sendStateTo(server, s, side.mineKey, p, '전투 중이거나 피해를 입은 직후(10초)에는 아이템을 올릴 수 없습니다.')
        return
      }
      var rec = takeSlot(p, slot, joinedText(event.data, 'expectKey'))
      if (!rec) {
        sendStateTo(server, s, side.mineKey, p, '그 칸에 아이템이 없습니다.')
        return
      }
      side.mine.items.push(rec)
      resetReady(s)
      saveEscrow(server)
      sendBoth(server, s, playerName(p) + ' 님이 ' + rec.name + ' x' + rec.count + ' 을(를) 올렸습니다. (준비가 풀렸습니다)')
      return
    }
    if (act === 'take') {
      var idx = Math.floor(nbtNum(event.data, 'idx', -1))
      if (idx < 0 || idx >= side.mine.items.length) return
      var item = side.mine.items[idx]
      var expectKey = joinedText(event.data, 'expectKey')
      if (expectKey && expectKey !== String(item.key || '')) {
        sendStateTo(server, s, side.mineKey, p, '')
        return
      }
      var r = giveRec(p, item)
      if (r.left > 0) {
        // 부분만 돌아온 경우 남은 개수만 거래 칸에 남긴다 (복제/소실 방지)
        item.count = r.left
        resetReady(s)
        saveEscrow(server)
        sendBoth(server, s, playerName(p) + ' 님이 아이템 일부를 내렸습니다. (준비가 풀렸습니다)')
        return
      }
      side.mine.items.splice(idx, 1)
      resetReady(s)
      saveEscrow(server)
      sendBoth(server, s, playerName(p) + ' 님이 ' + item.name + ' 을(를) 내렸습니다. (준비가 풀렸습니다)')
      return
    }
    if (act === 'money') {
      var raw = nbtNum(event.data, 'amount', -1)
      var amount = Math.floor(Number(raw))
      if (!isFinite(amount) || amount < 0) amount = 0
      if (amount > T.MAX_MONEY) amount = T.MAX_MONEY
      var bal = balanceOf(p)
      if (amount > 0 && bal < 0) {
        sendStateTo(server, s, side.mineKey, p, '은행 계좌를 확인하지 못해 송금액을 정할 수 없습니다.')
        return
      }
      if (amount > 0 && bal < amount) {
        sendStateTo(server, s, side.mineKey, p, '잔액이 부족합니다. (보유 ' + TA.fmtMoney(bal) + '원)')
        return
      }
      if (amount === Math.floor(Number(side.mine.money) || 0)) {
        sendStateTo(server, s, side.mineKey, p, '')
        return
      }
      side.mine.money = amount
      resetReady(s)
      sendBoth(server, s, playerName(p) + ' 님이 송금액을 ' + TA.fmtMoney(amount) + '원으로 바꿨습니다. (준비가 풀렸습니다)')
      return
    }
    if (act === 'ready') {
      var on = nbtBool(event.data, 'on')
      if (on) {
        // 한쪽이 빈손(선물)이어도 준비할 수 있다 — 상대가 화면에서 보고 판단한다
        var myBal = balanceOf(p)
        var needMoney = Math.floor(Number(side.mine.money) || 0)
        if (needMoney > 0 && myBal < 0) {
          sendStateTo(server, s, side.mineKey, p, '은행 계좌를 확인하지 못해 준비할 수 없습니다.')
          return
        }
        if (needMoney > 0 && myBal < needMoney) {
          sendStateTo(server, s, side.mineKey, p, '잔액이 부족해 준비할 수 없습니다.')
          return
        }
      }
      side.mine.ready = Boolean(on)
      side.mine.confirm = false
      s.sideA.confirm = false
      s.sideB.confirm = false
      s.stage = (s.sideA.ready && s.sideB.ready) ? ST.READY : ST.OPEN
      sendBoth(server, s, playerName(p) + (on ? ' 님이 준비 완료했습니다.' : ' 님이 준비를 풀었습니다.'))
      return
    }
    if (act === 'confirm') {
      if (!(s.sideA.ready && s.sideB.ready)) {
        sendStateTo(server, s, side.mineKey, p, '양쪽 모두 준비 완료해야 확정할 수 있습니다.')
        return
      }
      side.mine.confirm = true
      s.stage = ST.CONFIRM
      if (s.sideA.confirm && s.sideB.confirm) {
        var ok = false
        try { ok = execTrade(server, s) } catch (e) {
          console.error('[거래] 교환 중 예외 → ' + e)
          // 전달 단계 이후의 예외는 closeSession 이 남은 전달분을 큐로 보내므로 안전하다.
          // 이미 끝난 세션(SESS 에서 빠짐)은 건드리지 않는다.
          if (SESS[s.id]) closeSession(server, s, ST.CANCEL, '교환 중 오류가 나 거래를 정리했습니다. (남은 아이템은 돌려드립니다)')
        }
        return
      }
      sendBoth(server, s, playerName(p) + ' 님이 확정했습니다. 상대의 확정을 기다립니다.')
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 11. 접속 / 종료 / 주기 점검
  // ══════════════════════════════════════════════════════════════
  PlayerEvents.loggedOut(event => safe('logout', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var u = uuidOf(p)
    var s = sessionOf(p)
    if (s) {
      var other = playerByUuid(server, otherUuidOf(s, p))
      closeSession(server, s, ST.CANCEL, playerName(p) + ' 님이 접속을 끊어 거래가 취소되었습니다.')
      if (other) tell(other, '[거래] ' + playerName(p) + ' 님이 접속을 끊어 거래가 취소되었습니다. 아이템은 돌려받았습니다.')
    }
    delete ACT_LOG[u]
    delete ACT_LOG[u + ':ref']
    // 이 사람에게 걸린 신청도 지운다
    clearInvitesTo(u)
    for (var key in INVITE) {
      if (!INVITE.hasOwnProperty(key)) continue
      if (INVITE[key] && INVITE[key].fromUuid === u) delete INVITE[key]
    }
  }))

  PlayerEvents.loggedIn(event => safe('login', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var u = uuidOf(p)
    if (!u) return
    // 큐를 먼저 지우지 않는다 — 지급이 확인된 줄만 제거하고, 실패분은 큐에 남긴다
    var waits = peekReturns(server, u)
    if (waits.length === 0) return
    var results = {}
    var mailed = 0
    var failed = 0
    for (var i = 0; i < waits.length; i++) {
      var w = waits[i]
      var r = null
      try { r = giveRec(p, w) } catch (e) { r = null }
      if (!r) r = { status: 'fail', left: w.count }
      if (r.left > 0) {
        // 가방이 가득 차도 바닥에 떨어뜨리지 않는다 — 우편함으로 보낸다
        var mailRes = sendOverflowMail(server, u, playerName(p), [recMailItem(w, r.left)],
          '거래 아이템 반환',
          '거래 중 접속이 끊겨 보관하고 있던 아이템입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함)',
          '')
        if (mailRes && mailRes.ok) {
          results[w.line] = 0
          mailed++
        } else {
          results[w.line] = r.left
          failed++
        }
      } else {
        results[w.line] = 0
      }
    }
    settleReturns(server, u, results)
    var givenOk = waits.length - mailed - failed
    if (givenOk > 0) tell(p, '[거래] 거래 중 접속이 끊겨 보관하고 있던 아이템 ' + givenOk + '칸을 돌려드렸습니다.')
    if (mailed > 0) tell(p, '[거래] 가방이 가득 차 ' + mailed + '칸은 우편함으로 보냈습니다. (/우편함)')
    if (failed > 0) tell(p, '[거래] ' + failed + '칸은 아직 전달하지 못해 보관 중입니다. 다음 접속 때 다시 드립니다.')
  }))

  // 전투 중 에스크로(거래 칸)를 사망 보호 금고로 쓰는 악용 방지:
  // 피해를 입으면 시각을 기록하고, 공격자가 있는 전투 피해면 진행 중 거래를 취소해
  // 보관 아이템을 주인에게 되돌린다 (죽기 전에 숨겨 둘 수 없다).
  try {
    EntityEvents.beforeHurt(event => safe('hurt', () => {
      var target = null
      try { target = event.entity } catch (e0) { target = null }
      if (!target) { try { target = event.getEntity() } catch (e1) { target = null } }
      if (!target) return
      var isPlayer = false
      try { isPlayer = Boolean(target.isPlayer()) } catch (e2) { isPlayer = false }
      if (!isPlayer) return
      var dmg = 0
      try { dmg = Number(event.getDamage()) } catch (e3) { dmg = 0 }
      if (!(dmg > 0)) return
      var u = uuidOf(target)
      if (u) LAST_HURT[u] = nowMs()
      var attacker = null
      try {
        var src = event.source || (typeof event.getSource === 'function' ? event.getSource() : null)
        if (src) attacker = (typeof src.getEntity === 'function') ? src.getEntity() : null
      } catch (e4) { attacker = null }
      if (attacker && attacker !== target) {
        var au = uuidOf(attacker)
        if (au) LAST_HURT[au] = nowMs()
        var s = sessionOf(target)
        var server = serverOf(target)
        if (s && server && !s.deliver) {
          closeSession(server, s, ST.CANCEL, '전투가 시작되어 거래가 취소되었습니다. (아이템은 돌아왔습니다)')
          tell(target, '[거래] 전투가 시작되어 거래가 취소되었습니다. 아이템은 돌아왔습니다.')
        }
      }
    }))
  } catch (eHurt) {
    console.warn('[거래] 피해 감지 이벤트를 걸지 못했습니다 — 전투 중 거래 제한이 동작하지 않습니다: ' + eHurt)
  }

  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    // 스크립트 리로드/재시작으로 세션이 사라졌어도 보관 아이템은 주인에게 돌려준다
    SESS = {}
    BY = {}
    INVITE = {}
    INVITE_CD = {}
    LAST_HURT = {}
    ACT_LOG = {}
    var n = recoverEscrow(server)
    if (n > 0) console.info('[거래] 재시작 후 보관 아이템 ' + n + '개를 복구했습니다.')
  }))

  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % T.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      var now = nowMs()
      // 1) 만료된 신청
      for (var key in INVITE) {
        if (!INVITE.hasOwnProperty(key)) continue
        var iv = INVITE[key]
        if (!iv) continue
        if ((now - Number(iv.at)) > T.REQUEST_MS) {
          delete INVITE[key]
          var from = playerByUuid(server, iv.fromUuid)
          if (from) tell(from, '[거래] 신청이 30초가 지나 만료되었습니다.')
        }
      }
      // 2) 세션: 거리 이탈 · 오프라인 · 무응답
      var ids = []
      for (var sid in SESS) {
        if (SESS.hasOwnProperty(sid)) ids.push(sid)
      }
      for (var i = 0; i < ids.length; i++) {
        var s = SESS[ids[i]]
        if (!s) continue
        var pa = playerByUuid(server, s.aUuid)
        var pb = playerByUuid(server, s.bUuid)
        if (!pa || !pb) {
          var who = !pa ? s.aName : s.bName
          var left = pa || pb
          closeSession(server, s, ST.CANCEL, who + ' 님이 접속을 끊어 거래가 취소되었습니다.')
          if (left) tell(left, '[거래] ' + who + ' 님이 접속을 끊어 거래가 취소되었습니다.')
          continue
        }
        if (isDead(pa) || isDead(pb)) {
          closeSession(server, s, ST.CANCEL, '사망으로 거래가 취소되었습니다.')
          continue
        }
        if (!near(pa, pb)) {
          closeSession(server, s, ST.CANCEL, '거리가 12블록을 넘어 거래가 취소되었습니다.')
          tell(pa, '[거래] 거리가 너무 멀어 거래가 취소되었습니다. 아이템은 돌아왔습니다.')
          tell(pb, '[거래] 거리가 너무 멀어 거래가 취소되었습니다. 아이템은 돌아왔습니다.')
          continue
        }
        if ((now - Number(s.tAct)) > T.IDLE_MS) {
          closeSession(server, s, ST.CANCEL, '4분 동안 아무 동작이 없어 거래가 취소되었습니다.')
          tell(pa, '[거래] 4분 동안 아무 동작이 없어 거래가 취소되었습니다.')
          tell(pb, '[거래] 4분 동안 아무 동작이 없어 거래가 취소되었습니다.')
          continue
        }
      }
      // 3) 고아 보관 기록 복구
      recoverEscrow(server)
      // 4) 오래된 제한 기록 청소
      for (var hu in LAST_HURT) {
        if (LAST_HURT.hasOwnProperty(hu) && (now - Number(LAST_HURT[hu])) > 60000) delete LAST_HURT[hu]
      }
      for (var cu in INVITE_CD) {
        if (INVITE_CD.hasOwnProperty(cu) && (now - Number(INVITE_CD[cu])) > 60000) delete INVITE_CD[cu]
      }
    })
  })

  console.info('[거래] Trade_Server_v1.js 준비 완료 (' + TA.VERSION + ')')
})()
