// kubejs/server_scripts/Attendance_Server_v1.js
// 📅 출석 체크 — 서버 (날짜 판정 · 중복 방지 · 보상 지급 · /출석 명령어)
//
// 필요 파일
//   kubejs/startup_scripts/Attendance_Shared_v1.js   (28일 보상표 · 패킷 이름 · 저장 키)
//   kubejs/server_scripts/Attendance_Server_v1.js    ← 이 파일
//   kubejs/client_scripts/Attendance_Client_v1.js    (출석부 화면)
//   kubejs/assets/kubejs/textures/gui/attendance_v1/
//
// ── 규칙 ────────────────────────────────────────────────────────
//  1) 하루에 한 번만 찍을 수 있습니다. 기준은 **서버 날짜**(Asia/Seoul)이고,
//     자정이 지나면 새 날짜로 다시 찍을 수 있습니다. (날짜 문자열 'YYYY-MM-DD' 비교)
//  2) 도장은 1일차부터 차례대로 — 빠진 날이 있어도 처음으로 돌아가지 않습니다.
//  3) 28칸을 다 채우면 다음 날 첫 출석에서 새 사이클(1일차)이 시작됩니다.
//     완주 횟수는 28일차 도장을 찍는 순간 오릅니다 (다음 사이클까지 기다리지 않음).
//  3-1) 출석 기록(last/days)과 받을 돈·아이템(owed/pending)을 persistentData 에
//     먼저 쓰고 읽어 확인한 뒤에야 지급합니다. 지급 후에는 차감해서 다시 씁니다.
//     서버를 껐다 켜도 같은 날(KST) 재수령은 last 기록으로 막힙니다.
//  4) 돈은 Create: Numismatics 계좌에 바로 입금합니다. 은행을 못 쓰는 상황이면
//     금액을 attn_owed 에 적어 두고, 접속·출석·받기 때 다시 입금을 시도합니다.
//  5) 아이템은 **들어갈 자리가 있을 때만** 줍니다. 인벤토리가 가득 차면 바닥에 떨어뜨리지 않고
//     attn_pending(수령 대기)에 보관했다가, 칸을 비우고 화면의 [수령 대기 받기] 로 받게 합니다.
//  6) 창은 /출석 으로만 엽니다. 출석/수령/새로고침 결과 패킷은 열린 창만 갱신하고,
//     닫은 창을 다시 열지 않습니다 (open 플래그).
(() => {
  var GA = global.Attendance
  if (!GA) {
    console.error('[Attendance] kubejs/startup_scripts/Attendance_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var A = GA.A
  var OP_LEVEL = A.OP_LEVEL
  var INV_MAIN = 36      // 인벤토리 0~35 (핫바 + 가방)
  var MAX_STACK = 64

  function safe(label, fn) {
    try { fn() } catch (e) {
      console.error('[Attendance] ' + label + ' 오류: ' + e)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 날짜 — 서버 날짜(Asia/Seoul). java.time 이 없으면 시스템 시각으로 폴백.
  // ══════════════════════════════════════════════════════════════
  var LocalDateC = null
  var ZoneIdC = null
  var KST = null
  try {
    LocalDateC = Java.loadClass('java.time.LocalDate')
    ZoneIdC = Java.loadClass('java.time.ZoneId')
    KST = ZoneIdC.of('Asia/Seoul')
  } catch (eTz) {
    KST = null
  }

  function pad2(n) {
    var v = Math.floor(Number(n) || 0)
    return (v < 10 ? '0' : '') + v
  }

  // 시스템 시각 → KST 기준 'YYYY-MM-DD' (java.time 폴백)
  function keyFromMs(ms) {
    var t = new Date(Math.floor(Number(ms) || 0) + 9 * 3600 * 1000)
    var y = t.getUTCFullYear()
    var m = t.getUTCMonth() + 1
    var d = t.getUTCDate()
    return String(y) + '-' + pad2(m) + '-' + pad2(d)
  }

  // 날짜는 서버 타임존과 무관하게 항상 Asia/Seoul 자정 기준이다.
  // java.time 을 쓸 때도 KST 존을 명시하고, 존을 못 읽으면 UTC+9 고정 오프셋으로
  // 계산한다. (서버 로컬 날짜로 폴백하면 타임존이 다른 서버에서 하루 경계가 어긋난다)
  function todayKey() {
    try {
      if (LocalDateC && KST) return String(LocalDateC.now(KST).toString())
    } catch (e1) {}
    return keyFromMs(Date.now())
  }

  function isDateKey(s) {
    var v = String(s || '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
    var m = Math.floor(Number(v.substring(5, 7)))
    var d = Math.floor(Number(v.substring(8, 10)))
    return m >= 1 && m <= 12 && d >= 1 && d <= 31
  }

  // 날짜 키를 days 만큼 이동 ('YYYY-MM-DD' 기준, 자정 경계에서 다시 now 를 읽지 않음)
  function shiftKey(key, days) {
    var v = String(key || '')
    if (!isDateKey(v)) return ''
    var y = Math.floor(Number(v.substring(0, 4)))
    var m = Math.floor(Number(v.substring(5, 7)))
    var d = Math.floor(Number(v.substring(8, 10)))
    var t = new Date(Date.UTC(y, m - 1, d) + Math.floor(Number(days) || 0) * 86400000)
    return String(t.getUTCFullYear()) + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate())
  }

  // ══════════════════════════════════════════════════════════════
  // 2. Numismatics 은행 (원 지급)
  // ══════════════════════════════════════════════════════════════
  // cache 에는 찾은 계좌만 넣는다. 못 찾은 결과(null)를 캐시하면 은행이 뒤늦게
  // 준비돼도 영영 못 찾아 owed 만 쌓인다 — 실패는 짧게만 쉬고 다시 찾는다.
  // depositMode: 잔액 증가로 확인된 입금 서명 하나만 계속 쓴다 ('int' | 'coin').
  var NJ = { bank: null, type: null, saved: null, coin: null, cache: {}, err: '', lastTryAt: 0, lastFailAt: 0, depositMode: '' }
  var NJ_RETRY_MS = 5000
  var NJ_FAIL_COOLDOWN_MS = 3000

  function njInit(force) {
    if (NJ.bank && NJ.type) return true
    var now = Date.now()
    if (!force && NJ.lastTryAt && now - NJ.lastTryAt < NJ_RETRY_MS) return !!NJ.bank
    NJ.lastTryAt = now
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n.BANK
    } catch (e) { NJ.err = String(e) }
    if (!NJ.saved) { try { NJ.saved = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e1) {} }
    if (!NJ.type) { try { NJ.type = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type') } catch (e2) {} }
    if (!NJ.coin) { try { NJ.coin = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.Coin') } catch (e3) {} }
    if (!NJ.bank) console.error('[Attendance] Numismatics BANK 을 찾지 못했습니다 — 원 보상은 수령 대기로 보관하고 다시 시도합니다: ' + NJ.err)
    return !!NJ.bank
  }
  njInit(true)

  function pkey(player) {
    try { return String(player.uuid) } catch (e) {}
    try { return String(player.getName().getString()) } catch (e2) {}
    return 'unknown'
  }

  function playerName(player) {
    try { return String(player.getName().getString()) } catch (e) {}
    try { return String(player.username) } catch (e2) {}
    return pkey(player)
  }

  function serverOf(player) {
    try { return player.server } catch (e) {}
    try { return player.getServer() } catch (e2) {}
    return null
  }

  function njDirty() {
    if (!NJ.bank) return
    try { NJ.bank.markBankDirty() } catch (e) {}
  }

  // 캐시한 계좌가 지금 은행 맵에 등록된 그 계좌인지 확인한다.
  // 월드 재로드 등으로 계좌 객체가 교체됐는데 옛 객체에 입금하면 돈이 사라진다.
  function accountStillRegistered(acct, uuid) {
    if (!acct || !uuid || !NJ.bank) return false
    var map = null
    try { map = NJ.bank.accounts } catch (e) { map = null }
    if (!map) return true   // 맵을 볼 수 없으면 캐시를 믿는다
    var cur = null
    try { cur = map.get(uuid) } catch (e2) { return true }
    if (!cur) return false
    return cur === acct
  }

  function accountOf(player) {
    if (!player) return null
    if (!njInit(false)) return null
    var key = pkey(player)
    var uuid = null
    try { uuid = player.uuid } catch (e) {}
    var cached = NJ.cache[key]
    if (cached) {
      if (accountStillRegistered(cached, uuid)) return cached
      delete NJ.cache[key]
    }
    // 방금 찾기에 실패했으면 잠깐 쉰다 (패킷 연타로 은행 조회를 반복하지 않게)
    if (NJ.lastFailAt && Date.now() - NJ.lastFailAt < NJ_FAIL_COOLDOWN_MS) return null
    var acct = null
    try { acct = NJ.bank.getAccount(player) } catch (e1) {}
    if (!acct && uuid) { try { acct = NJ.bank.getAccount(uuid) } catch (e2) {} }
    if (!acct && uuid) { try { acct = NJ.bank.accounts.get(uuid) } catch (e3) {} }
    if (!acct && uuid && NJ.saved) {
      try {
        var srv = serverOf(player)
        if (srv) acct = NJ.saved.load(srv).getAccounts().get(uuid)
      } catch (e4) {}
    }
    if (!acct && uuid && NJ.type) {
      try { acct = NJ.bank.getOrCreateAccount(uuid, NJ.type.PLAYER) } catch (e5) {}
      if (acct) njDirty()
    }
    if (acct) {
      NJ.cache[key] = acct
      NJ.lastFailAt = 0
    } else {
      NJ.lastFailAt = Date.now()   // null 은 캐시하지 않는다 — 다음 시도에서 다시 찾는다
    }
    return acct
  }

  function evictAccount(player) {
    try { delete NJ.cache[pkey(player)] } catch (e) {}
    NJ.lastFailAt = 0
  }

  var INT_MAX = 2147483647

  function balanceOfAcct(acct) {
    if (!acct) return -1
    try {
      var n = Number(acct.getBalance())
      if (!isNaN(n)) return Math.floor(n)
    } catch (e) {}
    return -1
  }

  // 입금 한 번 — 서명은 하나만 시도하고, 실제 잔액 증가분으로 성공을 검증한다.
  // deposit(int) 가 입금까지 해 놓고 예외를 던지는 경우(동기화 오류 등)에
  // deposit(Coin,int) 로 재시도하면 이중 입금이 된다. 그래서:
  //   · 이미 확인된 서명(depositMode)이 있으면 그것만 쓴다.
  //   · 처음에는 int 서명을 시도하고, 예외가 나도 잔액이 늘었으면 성공으로 본다.
  //   · 잔액이 그대로일 때만 다른 서명을 한 번 시도한다.
  //   · 잔액을 읽을 수 없으면 재시도하지 않는다 (이중 입금보다 owed 보류가 안전).
  // 돌려주는 값은 실제로 늘어난 잔액(검증된 입금액)이다.
  function depositChunk(acct, chunk) {
    var before = balanceOfAcct(acct)
    if (before < 0) return 0
    var modes = NJ.depositMode ? [NJ.depositMode] : ['int', 'coin']
    for (var i = 0; i < modes.length; i++) {
      var mode = modes[i]
      if (mode === 'coin' && !(NJ.coin && NJ.coin.SPUR)) continue
      try {
        if (mode === 'int') acct.deposit(chunk)
        else acct.deposit(NJ.coin.SPUR, chunk)
      } catch (e) {
        var afterErr = balanceOfAcct(acct)
        if (afterErr > before) {
          NJ.depositMode = mode
          return Math.min(chunk, afterErr - before)
        }
        if (afterErr < 0) return 0   // 입금됐는지 알 수 없음 — 다른 서명으로 재시도 금지
        continue   // 잔액 그대로 = 이 서명은 먹히지 않음, 다음 서명 시도
      }
      var after = balanceOfAcct(acct)
      if (after < 0) return 0
      var delta = after - before
      if (delta > 0) NJ.depositMode = mode
      return Math.max(0, Math.min(chunk, delta))
    }
    return 0
  }

  // amount 중 실제로 입금·검증된 금액을 돌려준다 (0 ~ amount).
  // 못 넣은 나머지는 호출자가 owed 에 남긴다.
  function depositMoney(player, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (want <= 0) return 0
    var acct = accountOf(player)
    if (!acct) return 0
    var paid = 0
    var guard = 0
    while (paid < want && guard < 1000) {
      guard++
      var chunk = Math.min(want - paid, INT_MAX)
      var got = depositChunk(acct, chunk)
      if (got <= 0) break
      paid += got
      if (got < chunk) break   // 부분 입금 — 나머지는 owed 로 남긴다
    }
    if (paid > 0) njDirty()
    if (paid < want) evictAccount(player)   // 다음 시도에서 계좌를 새로 찾는다
    return paid
  }

  function bankBalance(player) {
    return balanceOfAcct(accountOf(player))
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 인벤토리 — 자리 계산 · 지급 (바닥 드롭 금지)
  // ══════════════════════════════════════════════════════════════
  function invOf(player) {
    try { return player.inventory } catch (e) {}
    return null
  }

  function stackIdOf(stack) {
    if (!stack) return ''
    try {
      if (stack.isEmpty()) return ''
      return String(stack.id)
    } catch (e) {}
    try { return String(stack.getId()) } catch (e2) {}
    return ''
  }

  function countOfStack(stack) {
    if (!stack) return 0
    try { return Math.floor(Number(stack.count)) } catch (e) {}
    try { return Math.floor(Number(stack.getCount())) } catch (e2) {}
    return 0
  }

  function countId(player, id) {
    var inv = invOf(player)
    if (!inv) return 0
    var want = String(id)
    var total = 0
    for (var i = 0; i < INV_MAIN; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (!st || stackIdOf(st) !== want) continue
      total += countOfStack(st)
    }
    return total
  }

  var maxStackCache = {}

  function maxStackOfId(id) {
    var key = String(id)
    if (maxStackCache[key] !== undefined) return maxStackCache[key]
    var n = MAX_STACK
    try {
      var st = Item.of(key)
      if (st) {
        var m = Math.floor(Number(st.getMaxStackSize()))
        if (m >= 1) n = Math.min(MAX_STACK, m)
      }
    } catch (e) {}
    maxStackCache[key] = n
    return n
  }

  function stackMaxOf(stack, id) {
    var n = maxStackOfId(id)
    try {
      var m = Math.floor(Number(stack.getMaxStackSize()))
      if (m >= 1) n = Math.min(n, m)
    } catch (e) {}
    return n
  }

  // 보상 목록이 전부 들어갈 자리가 있는지 — 메인 인벤토리 0~35칸만 본다.
  // 갑옷(36~39)·보조손(40) 칸은 세지 않는다: inventory.add 는 그 칸에 넣지 않으므로,
  // 그 칸까지 자리로 치면 "들어간다"고 판단해 놓고 실제로는 못 주는 일이 생긴다.
  // (부분 수령이 가능하므로 이 함수는 안내 문구 판단용이고, 지급 자체는
  //  giveList 가 실제로 늘어난 개수를 세어 나머지를 pending 으로 남긴다)
  function canFit(player, list) {
    var inv = invOf(player)
    if (!inv) return false
    var slots = []
    for (var i = 0; i < INV_MAIN; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { st = null }
      var id = stackIdOf(st)
      if (!id) slots.push({ id: '', count: 0, max: MAX_STACK })
      else slots.push({ id: id, count: countOfStack(st), max: stackMaxOf(st, id) })
    }
    for (var j = 0; j < list.length; j++) {
      var wantId = String(list[j].id)
      var wantMax = maxStackOfId(wantId)
      var left = Math.floor(Number(list[j].count) || 0)
      if (left <= 0) continue
      var a = 0
      // 1) 같은 아이템이 덜 찬 칸
      for (a = 0; a < slots.length && left > 0; a++) {
        if (slots[a].id !== wantId) continue
        var room = Math.min(slots[a].max, wantMax) - slots[a].count
        if (room <= 0) continue
        var put = Math.min(room, left)
        slots[a].count += put
        left -= put
      }
      // 2) 빈 칸
      for (a = 0; a < slots.length && left > 0; a++) {
        if (slots[a].id !== '') continue
        var put2 = Math.min(wantMax, left)
        slots[a].id = wantId
        slots[a].count = put2
        slots[a].max = wantMax
        left -= put2
      }
      if (left > 0) return false
    }
    return true
  }

  // 실제로 인벤토리에 들어간 개수를 돌려준다 (0 이면 하나도 못 넣음).
  // inventory.add 만 쓴다 — player.give() 는 못 들어간 나머지를 발밑에 떨어뜨리므로
  // 쓰지 않는다. (드롭된 아이템 + pending 보류가 겹치면 이중 지급이 된다)
  // 못 들어간 나머지는 호출자가 pending 에 남긴다.
  function giveId(player, id, n) {
    var want = Math.floor(Number(n) || 0)
    if (want <= 0) return 0
    var inv = invOf(player)
    if (!inv) return 0
    var left = want
    var guard = 0
    while (left > 0 && guard < 300) {
      guard++
      var before = countId(player, id)
      var chunk = Math.min(left, maxStackOfId(id))
      var st = null
      try { st = Item.of(String(id)) } catch (e) { return want - left }
      if (!st) return want - left
      try { st.setCount(chunk) } catch (e2) {}
      try { inv.add(st) } catch (e3) {}
      var got = countId(player, id) - before
      if (got <= 0) break   // 자리 없음 — 나머지는 pending 으로
      if (got > left) got = left
      left -= got
    }
    return want - left
  }

  // 목록 지급 → 못 준 것만 [{key, count}] 로 돌려준다.
  // 들어갈 만큼만 부분 지급한다 (전부 아니면 전무가 아니다).
  // 지급 도중 예외가 나도 전후 개수를 세어 실제로 준 만큼만 차감한다.
  function giveList(player, list) {
    var held = []
    for (var i = 0; i < list.length; i++) {
      var key = String(list[i].key)
      var want = Math.floor(Number(list[i].count) || 0)
      if (!A.ITEMS[key] || want <= 0) continue
      var id = A.ITEMS[key]
      var before = countId(player, id)
      var got = 0
      try { got = giveId(player, id, want) } catch (e) { got = 0 }
      var actual = countId(player, id) - before
      if (actual > got) got = actual
      if (got < 0) got = 0
      if (got > want) got = want
      if (got < want) held.push({ key: key, count: want - got })
    }
    return held
  }

  // 지급 결과 요약: 준 개수 합계
  function givenTotal(list, held) {
    var want = 0
    var left = 0
    var i = 0
    for (i = 0; i < list.length; i++) want += Math.floor(Number(list[i].count) || 0)
    for (i = 0; i < held.length; i++) left += Math.floor(Number(held[i].count) || 0)
    return Math.max(0, want - left)
  }

  // ══════════════════════════════════════════════════════════════
  // 3-1. 인벤토리 초과분 → 우편함 (/우편함) 자동 발송
  //   인벤토리가 가득 차 못 받은 보상은 수령 대기(attn_pending)에 쌓지 않고
  //   우편함으로 바로 보낸다. 우편함 스크립트가 없거나 발송이 실패하면
  //   호출자가 기존 수령 대기로 보관해 유실을 막는다.
  // ══════════════════════════════════════════════════════════════
  function mailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  function uuidOfP(player) {
    try { var u = player.uuid; if (u) return String(u) } catch (e) {}
    try { var u2 = player.getUUID(); if (u2) return String(u2) } catch (e2) {}
    return pkey(player)
  }

  function heldToMailItems(held) {
    var out = []
    for (var i = 0; i < held.length; i++) {
      var id = A.ITEMS[held[i].key]
      var n = Math.floor(Number(held[i].count) || 0)
      if (!id || n <= 0) continue
      out.push({ id: id, count: n, name: A.ITEM_LABEL[held[i].key] || id })
    }
    return out
  }

  function heldTotal(held) {
    var n = 0
    for (var i = 0; i < held.length; i++) n += Math.floor(Number(held[i].count) || 0)
    return n
  }

  // 반환: { ok, count } — ok 일 때만 held 를 우편함에 맡긴 것
  function mailHeld(player, held, title, body, idemKey) {
    if (!held || held.length === 0) return { ok: false, count: 0 }
    var api = mailApi()
    if (!api) return { ok: false, count: 0 }
    var srv = serverOf(player)
    if (!srv) return { ok: false, count: 0 }
    var items = heldToMailItems(held)
    if (items.length === 0) return { ok: false, count: 0 }
    var res = null
    try {
      res = api.sendOverflow(srv, {
        toUuid: uuidOfP(player), toName: playerName(player),
        fromLabel: '출석 보상', title: title, body: body,
        items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    if (res && res.ok) return { ok: true, count: heldTotal(held) }
    try {
      console.error('[Attendance] 우편함으로 보내지 못해 수령 대기에 보관합니다 (' + playerName(player) + '): ' +
        (res && res.why ? res.why : 'unknown'))
    } catch (e2) {}
    return { ok: false, count: 0 }
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 저장 값 읽기/쓰기
  // ══════════════════════════════════════════════════════════════
  function dataOf(player) {
    try { return player.persistentData } catch (e) {}
    return null
  }

  function getInt(d, key, def) {
    if (!d) return def
    try {
      var v = Number(d.getInt(key))
      if (!isNaN(v)) return v
    } catch (e) {}
    return def
  }

  function getText(d, key, def) {
    if (!d) return def
    try {
      var s = String(d.getString(key))
      if (s === undefined || s === null || s === 'undefined' || s === 'null') return def
      return s
    } catch (e) {}
    return def
  }

  function readState(player) {
    var d = dataOf(player)
    var st = {
      cycle: getInt(d, A.KEY_CYCLE, 1),
      days: getInt(d, A.KEY_DAYS, 0),
      total: getInt(d, A.KEY_TOTAL, 0),
      streak: getInt(d, A.KEY_STREAK, 0),
      best: getInt(d, A.KEY_BEST, 0),
      done: getInt(d, A.KEY_CYCLES_DONE, 0),
      doneCycle: getInt(d, A.KEY_DONE_CYCLE, 0),
      owed: getInt(d, A.KEY_OWED, 0),
      last: String(getText(d, A.KEY_LAST, '') || ''),
      pending: String(getText(d, A.KEY_PENDING, '') || '')
    }
    if (st.cycle < 1) st.cycle = 1
    if (st.days < 0) st.days = 0
    if (st.days > A.CYCLE) st.days = A.CYCLE
    if (st.total < 0) st.total = 0
    if (st.streak < 0) st.streak = 0
    if (st.best < st.streak) st.best = st.streak
    if (st.done < 0) st.done = 0
    if (st.doneCycle < 0) st.doneCycle = 0
    if (st.owed < 0) st.owed = 0
    if (st.owed > INT_MAX) st.owed = INT_MAX
    if (!isDateKey(st.last)) st.last = ''   // 형식이 깨진 날짜는 없는 것으로 본다
    st.pending = A.encodeItems(A.decodeItems(st.pending))   // 형식이 깨진 값은 버리고 중복 키는 합친다
    return st
  }

  // persistentData 에 쓰고, 쓴 값을 다시 읽어 일치하는지 확인한다.
  // 출석 기록은 이 확인을 통과한 뒤에만 지급으로 넘어간다 — 기록이 안 남았는데
  // 보상만 나가면 재접속·재시작 뒤 같은 날 또 받을 수 있기 때문이다.
  function writeState(player, st) {
    var d = dataOf(player)
    if (!d) return false
    try {
      d.putInt(A.KEY_CYCLE, Math.floor(st.cycle))
      d.putInt(A.KEY_DAYS, Math.floor(st.days))
      d.putInt(A.KEY_TOTAL, Math.floor(st.total))
      d.putInt(A.KEY_STREAK, Math.floor(st.streak))
      d.putInt(A.KEY_BEST, Math.floor(st.best))
      d.putInt(A.KEY_CYCLES_DONE, Math.floor(st.done))
      d.putInt(A.KEY_DONE_CYCLE, Math.floor(st.doneCycle || 0))
      d.putInt(A.KEY_OWED, Math.floor(st.owed))
      d.putString(A.KEY_LAST, String(st.last || ''))
      d.putString(A.KEY_PENDING, String(st.pending || ''))
    } catch (e) {
      console.error('[Attendance] 저장 실패: ' + e)
      return false
    }
    var back = readState(player)
    var ok = back.cycle === Math.floor(st.cycle) &&
      back.days === Math.floor(st.days) &&
      back.total === Math.floor(st.total) &&
      back.done === Math.floor(st.done) &&
      back.doneCycle === Math.floor(st.doneCycle || 0) &&
      back.owed === Math.floor(st.owed) &&
      back.last === String(st.last || '') &&
      back.pending === A.encodeItems(A.decodeItems(String(st.pending || '')))
    if (!ok) console.error('[Attendance] 저장 검증 실패 (' + playerName(player) + '): 쓴 값과 읽은 값이 다릅니다')
    return ok
  }

  // 플레이어 데이터 파일(playerdata .dat)로 지금 바로 저장해 본다 (best-effort).
  // persistentData 는 원래 로그아웃·자동저장·정상 종료 때 파일에 기록되므로,
  // 정상 재시작에서는 이 호출이 없어도 기록이 남는다. 이 호출은 강제 종료 등
  // 비정상 종료에서도 출석 기록이 먼저 남도록 앞당기는 보조 장치다.
  var flushLogDone = false
  function flushPlayerData(player) {
    var srv = serverOf(player)
    if (!srv) return false
    var list = null
    try { list = srv.playerList } catch (e) { list = null }
    if (!list) { try { list = srv.getPlayerList() } catch (e2) { list = null } }
    if (!list || typeof list.save !== 'function') return false
    var candidates = []
    try { if (player.minecraftPlayer) candidates.push(player.minecraftPlayer) } catch (e3) {}
    try { if (player.minecraftEntity) candidates.push(player.minecraftEntity) } catch (e4) {}
    candidates.push(player)
    for (var i = 0; i < candidates.length; i++) {
      try {
        list.save(candidates[i])
        if (!flushLogDone) {
          flushLogDone = true
          console.info('[Attendance] 플레이어 데이터 즉시 저장 가능 (출석 기록을 파일에 바로 남깁니다)')
        }
        return true
      } catch (e5) {}
    }
    if (!flushLogDone) {
      flushLogDone = true
      console.info('[Attendance] 플레이어 데이터 즉시 저장 API 를 찾지 못했습니다 — 기록은 자동저장·정상 종료 때 파일에 남습니다')
    }
    return false
  }

  // 지급했는데 차감 기록을 못 쓴 경우의 세션 가드.
  // 같은 owed/pending 을 다시 지급하지 않도록 막는다 (서버 재시작 시 초기화됨).
  var unrecordedPay = {}

  function guardUnrecorded(player, st, quiet) {
    unrecordedPay[pkey(player)] = { owed: Math.floor(st.owed), pending: String(st.pending || '') }
    if (quiet) return
    console.error('[Attendance] 지급 후 차감 기록 실패 (' + playerName(player) +
      ') — 이중 지급 방지를 위해 이번 세션에서는 같은 owed/pending 을 다시 지급하지 않습니다. owed=' +
      st.owed + ' pending=' + st.pending)
  }

  function isGuarded(player, st) {
    var g = unrecordedPay[pkey(player)]
    if (!g) return false
    return g.owed === Math.floor(st.owed) && g.pending === String(st.pending || '')
  }

  function clearGuard(player) {
    try { delete unrecordedPay[pkey(player)] } catch (e) {}
  }

  // 지급 후 차감 기록: 한 번 더 써 보고, 그래도 실패하면 세션 가드를 건다.
  function writeAfterPay(player, st) {
    if (writeState(player, st)) return true
    if (writeState(player, st)) return true
    guardUnrecorded(player, readState(player))
    return false
  }

  function stateSummary(st) {
    return 'cycle=' + st.cycle + ' days=' + st.days + '/' + A.CYCLE + ' last=' + (st.last || '-') +
      ' total=' + st.total + ' streak=' + st.streak + ' done=' + st.done +
      ' owed=' + st.owed + ' pending=' + (st.pending || '-')
  }

  // OP 조작 감사 로그 — 누가 누구에게 무엇을 했는지 콘솔에 남긴다.
  function auditLog(action, actor, target, before, after) {
    var actorText = actor ? (playerName(actor) + '(' + pkey(actor) + ')') : 'console'
    var targetText = target ? (playerName(target) + '(' + pkey(target) + ')') : '-'
    console.info('[Attendance][AUDIT] ' + action + ' actor=' + actorText + ' target=' + targetText +
      ' date(KST)=' + todayKey() + ' before[' + stateSummary(before) + '] after[' + stateSummary(after) + ']')
  }

  function addServerTotal(player) {
    try {
      var srv = serverOf(player)
      if (!srv) return
      var d = srv.persistentData
      var n = getInt(d, A.KEY_ALL_TOTAL, 0) + 1
      d.putInt(A.KEY_ALL_TOTAL, n)
    } catch (e) {}
  }

  // 밀린 금액(owed) 입금 시도 — 검증된 입금액만큼만 차감하고 기록한다.
  // 인벤토리 상태와 무관하게 시도한다 (돈은 인벤토리 칸이 필요 없다).
  function settleOwed(player, st) {
    if (!st || st.owed <= 0) return 0
    if (isGuarded(player, st)) return 0
    var paid = depositMoney(player, st.owed)
    if (paid <= 0) return 0
    st.owed -= paid
    writeAfterPay(player, st)
    flushPlayerData(player)
    return paid
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 패킷
  // ══════════════════════════════════════════════════════════════
  // extra.open 이 1 일 때만 클라이언트가 창을 연다. 출석/수령/새로고침 결과는
  // open=0 으로 보내 열린 창만 갱신한다 — 응답이 늦게 도착해도 닫은 창이 다시 뜨지 않는다.
  function sendState(player, msg, extra) {
    if (!player) return
    var st = readState(player)
    var today = todayKey()
    var claimedToday = (st.last === today)
    // 시계 역행 가드: 마지막 출석일이 오늘보다 미래면, 시계가 되돌아온 것으로 보고
    // 그 날짜에 닿을 때까지 출석을 막는다 (같은 날 중복 수령 방지).
    var futureBlocked = !!(st.last && st.last > today)
    // 28칸을 다 채웠으면 다음 출석은 새 출석부 1일차 — 미리보기도 1일차 보상으로 보여 준다
    var day = st.days + 1
    if (day > A.CYCLE) day = 1
    var data = {
      cycle: st.cycle,
      days: st.days,
      total: st.total,
      streak: st.streak,
      best: st.best,
      done: st.done,
      claimedToday: claimedToday ? 1 : 0,
      futureBlocked: futureBlocked ? 1 : 0,
      todayDay: (claimedToday || futureBlocked) ? Math.max(1, st.days) : day,
      pending: st.pending,
      pendingCount: A.pendingTotal(st.pending),
      owed: st.owed,
      date: today,
      todayClaimable: (claimedToday || futureBlocked) ? 0 : 1,
      msg: String(msg || ''),
      outcome: '',
      claimDay: 0,
      claimMoney: 0,
      open: 0
    }
    var ex = extra || null
    if (ex) {
      if (ex.outcome !== undefined) data.outcome = String(ex.outcome)
      if (ex.claimDay !== undefined) data.claimDay = Math.floor(Number(ex.claimDay) || 0)
      if (ex.claimMoney !== undefined) data.claimMoney = Math.floor(Number(ex.claimMoney) || 0)
      if (ex.open !== undefined) data.open = ex.open ? 1 : 0
    }
    try {
      player.sendData(A.PACKET.OPEN, data)
    } catch (e) {
      console.error('[Attendance] 상태 전송 실패: ' + e)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 출석 체크
  // ══════════════════════════════════════════════════════════════
  // 순서가 중요하다: ① 출석 기록 + 받을 돈/아이템 전액을 owed/pending 에 먼저 기록
  // ② 기록 확인 후 지급 ③ 지급된 만큼 owed/pending 에서 차감해 다시 기록.
  // 지급 도중 서버가 꺼져도 기록이 먼저 남아 있어 같은 날 재수령이 막히고,
  // 못 받은 몫은 owed/pending 에 남아 다음 접속·수령 때 다시 시도한다.
  function claim(player) {
    var st = readState(player)
    var wasGuarded = isGuarded(player, st)
    var today = todayKey()
    if (st.last === today) {
      sendState(player, '오늘은 이미 출석했습니다 — 내일 다시 찍을 수 있어요.')
      return
    }
    if (st.last && st.last > today) {
      console.error('[Attendance] 미래 날짜 출석 기록 감지 (' + playerName(player) + '): last=' + st.last +
        ' today(KST)=' + today + ' — 시계 역행으로 보고 출석을 막습니다')
      sendState(player, '마지막 출석 기록(' + st.last + ')이 오늘보다 미래입니다 — 날짜가 닿으면 다시 찍을 수 있어요.')
      return
    }

    // 28칸을 다 채운 상태에서 다음 출석 → 새 사이클 시작.
    // 옛 데이터는 완주 횟수가 아직 반영 안 됐을 수 있어 여기서 한 번만 반영한다
    // (새 데이터는 28일차 도장 때 이미 반영되고 doneCycle 이 표시돼 있다).
    if (st.days >= A.CYCLE) {
      if (st.doneCycle !== st.cycle) {
        st.done += 1
        st.doneCycle = st.cycle
      }
      st.cycle += 1
      st.days = 0
    }

    var day = st.days + 1
    var reward = A.rewardOf(day)
    var yKey = shiftKey(today, -1)
    if (st.last === yKey) st.streak += 1
    else st.streak = 1
    if (st.streak > st.best) st.best = st.streak
    st.total += 1
    st.days = day
    st.last = today
    // 완주 횟수는 28일차 도장을 찍는 순간 올린다
    if (day >= A.CYCLE && st.doneCycle !== st.cycle) {
      st.done += 1
      st.doneCycle = st.cycle
    }

    var wantMoney = Math.floor(Number(reward.money) || 0)
    var items = A.itemsOf(day)
    var pendingBefore = st.pending
    // ① 기록 먼저: 오늘 몫까지 owed/pending 에 얹어 저장한다
    st.owed += wantMoney
    if (items.length > 0) st.pending = A.mergeItems(st.pending, items)
    if (!writeState(player, st)) {
      // 기록이 안 남으면 지급하지 않는다 (중복 수령 방지)
      safe('claim_save_fail', () => {
        player.tell(Text.gold('[출석] 출석 기록 저장에 실패했습니다 — 잠시 뒤 다시 눌러 주세요.'))
      })
      sendState(player, '출석 기록 저장에 실패했습니다 — 잠시 뒤 다시 눌러 주세요.')
      return
    }
    flushPlayerData(player)
    addServerTotal(player)

    // ② 지급: 밀린 금액까지 함께 입금 시도, 아이템은 들어갈 만큼만 부분 지급.
    // 차감 기록 실패 가드가 걸린 옛 owed 는 다시 지급하지 않고 오늘 몫만 입금한다.
    var paidTotal = depositMoney(player, wasGuarded ? wantMoney : st.owed)
    var paidToday = Math.max(0, Math.min(wantMoney, paidTotal))
    var paidOld = Math.max(0, paidTotal - paidToday)
    var held = items.length > 0 ? giveList(player, items) : []
    var notGivenByKey = {}
    var nh = 0
    for (nh = 0; nh < held.length; nh++) notGivenByKey[held[nh].key] = held[nh].count
    // 인벤토리에 못 들어간 몫은 우편함으로 바로 발송한다(성공한 만큼만 pending 에서 뺀다)
    var mailed = 0
    if (held.length > 0) {
      var mailRes = mailHeld(player, held, day + '일차 출석 보상',
        day + '일차 출석 보상입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함 에서 받아 주세요)',
        'attn-claim:' + uuidOfP(player) + ':' + today)
      if (mailRes.ok) { mailed = mailRes.count; held = [] }
    }

    // ③ 차감 기록
    st.owed -= paidTotal
    st.pending = A.mergeItems(pendingBefore, held)
    writeAfterPay(player, st)
    if (wasGuarded) guardUnrecorded(player, readState(player), true)
    flushPlayerData(player)

    // ── 안내 문구 ──
    var lines = []
    lines.push(day + '일차 출석 완료!')
    if (paidToday > 0) lines.push(GA.money(paidToday) + '원')
    else if (wantMoney > 0) lines.push(GA.money(wantMoney) + '원은 수령 대기')
    if (paidOld > 0) lines.push('밀린 금액 ' + GA.money(paidOld) + '원 입금')
    var got = []
    for (var i = 0; i < items.length; i++) {
      var remain = Math.floor(Number(notGivenByKey[items[i].key]) || 0)
      var givenN = items[i].count - remain
      if (givenN > 0) got.push(items[i].label + ' ' + givenN + '개')
    }
    if (got.length > 0) lines.push(got.join(' · '))
    if (mailed > 0) lines.push('인벤토리가 가득 차 ' + mailed + '개는 우편함으로 보냈습니다. (/우편함)')
    if (held.length > 0) lines.push('인벤토리가 가득 차 ' + givenTotal(held, []) + '개는 수령 대기로 보관했습니다.')
    if (day >= A.CYCLE) lines.push('★ 28일 완주! 다음 출석부터 새 출석부가 시작됩니다.')
    else if (reward.mile > 0) lines.push('★ ' + reward.mile + '일 완주 보상!')

    safe('claim_announce', () => {
      player.tell(Text.gold('[출석] ' + lines.join(' · ')))
    })
    sendState(player, lines.join(' · '), { outcome: 'claimed', claimDay: day, claimMoney: paidToday, open: 0 })
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 수령 대기 보상 받기
  // ══════════════════════════════════════════════════════════════
  // 아이템은 들어갈 만큼만 부분 수령하고, 칸이 부족해 못 넣은 몫은 우편함으로 보낸다.
  // 우편함 발송도 실패하면 기존 수령 대기(pending)에 남겨 유실을 막는다.
  // 인벤토리가 가득 차 아이템을 하나도 못 받아도, owed 돈 입금은 따로 시도한다.
  function collect(player, openAfter) {
    var st = readState(player)
    var list = A.decodeItems(st.pending)
    var guarded = isGuarded(player, st)
    var held = list
    var given = 0
    var mailed = 0
    var fitsAll = list.length > 0 ? canFit(player, list) : true

    if (list.length > 0 && !guarded) {
      held = giveList(player, list)
      given = givenTotal(list, held)
      if (held.length > 0) {
        var mailRes = mailHeld(player, held, '출석 보상 (수령 대기)',
          '수령 대기 중이던 출석 보상입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함 에서 받아 주세요)',
          'attn-pending:' + uuidOfP(player) + ':' + String(st.last || '') + ':' + String(st.pending || ''))
        if (mailRes.ok) { mailed = mailRes.count; held = [] }
      }
      st.pending = A.encodeItems(held)
    }

    // 못 준 돈은 인벤토리와 무관하게 같이 다시 넣어 본다
    var owedBefore = st.owed
    var owedPaid = 0
    if (st.owed > 0 && !guarded) {
      owedPaid = depositMoney(player, st.owed)
      st.owed -= owedPaid
    }

    if (given > 0 || owedPaid > 0 || mailed > 0) {
      writeAfterPay(player, st)
      flushPlayerData(player)
    }

    var parts = []
    if (given > 0) parts.push(given + '개를 받았습니다.')
    if (mailed > 0) parts.push('칸이 부족해 ' + mailed + '개는 우편함으로 보냈습니다. (/우편함)')
    if (held.length > 0 && list.length > 0) {
      parts.push(fitsAll
        ? '수령 대기 ' + A.pendingTotal(st.pending) + '개는 받지 못해 남아 있습니다 — 다시 눌러 주세요.'
        : '수령 대기 ' + A.pendingTotal(st.pending) + '개는 칸이 부족해 남아 있습니다 — 칸을 비우고 다시 눌러 주세요.')
    }
    if (owedPaid > 0) parts.push('밀린 금액 ' + GA.money(owedPaid) + '원도 입금했습니다.')
    else if (owedBefore > 0) parts.push('밀린 금액 ' + GA.money(owedBefore) + '원은 은행 연결 후 다시 시도합니다.')
    if (guarded) parts.push('저장 기록 문제로 이번 세션에서는 다시 지급하지 않습니다 — 관리자에게 알려 주세요.')
    if (parts.length === 0) parts.push('수령 대기 중인 보상이 없습니다.')
    var msg = parts.join(' ')

    safe('collect_tell', () => { player.tell(Text.gold('[출석] ' + msg)) })
    sendState(player, msg, { outcome: 'collect', open: openAfter ? 1 : 0 })
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 패킷 수신 — 플레이어·채널별 속도 제한
  // ══════════════════════════════════════════════════════════════
  // 연타·패킷 스팸으로 지급/은행 조회/상태 전송이 반복되지 않게 막는다.
  // 제한에 걸린 패킷은 조용히 버린다 (첫 요청의 응답이 창을 갱신한다).
  var packetLastAt = {}
  var packetLastCount = 0
  var PACKET_MIN_MS = { claim: 1000, collect: 750, refresh: 1000, close: 250 }

  function packetAllowed(player, kind) {
    if (!player) return false
    var now = Date.now()
    var k = pkey(player) + '|' + kind
    var prev = packetLastAt[k] || 0
    if (now - prev < (PACKET_MIN_MS[kind] || 1000)) return false
    packetLastAt[k] = now
    packetLastCount++
    if (packetLastCount > 512) {
      // 오래된 기록 정리 (맵이 무한히 커지지 않게)
      for (var key in packetLastAt) {
        if (Object.prototype.hasOwnProperty.call(packetLastAt, key) && now - packetLastAt[key] > 60000) {
          delete packetLastAt[key]
        }
      }
      packetLastCount = 0
    }
    return true
  }

  NetworkEvents.dataReceived(A.PACKET.CLAIM, event => safe('claim', () => {
    if (!packetAllowed(event.player, 'claim')) return
    claim(event.player)
  }))

  NetworkEvents.dataReceived(A.PACKET.COLLECT, event => safe('collect', () => {
    if (!packetAllowed(event.player, 'collect')) return
    collect(event.player, false)
  }))

  NetworkEvents.dataReceived(A.PACKET.REFRESH, event => safe('refresh', () => {
    if (!packetAllowed(event.player, 'refresh')) return
    // 자정 갱신·은행 복구 시점: 밀린 금액 입금을 다시 시도하고 최신 상태를 보낸다.
    // open=0 이라 창이 닫혀 있으면 다시 열지 않는다.
    var st = readState(event.player)
    settleOwed(event.player, st)
    sendState(event.player, '', { open: 0 })
  }))

  NetworkEvents.dataReceived(A.PACKET.CLOSE, event => safe('close', () => {
    if (!packetAllowed(event.player, 'close')) return
    // 닫을 때 할 일은 없습니다 (서버에 남는 상태가 없음) — 기록만 남기지 않습니다
  }))

  // ══════════════════════════════════════════════════════════════
  // 9. 채팅 클릭 안내 (클릭하면 /출석 실행)
  // ══════════════════════════════════════════════════════════════
  var ClickEventC = null
  var ClickActionC = null
  var StyleC = null
  var CompC = null
  var HoverEventC = null
  var HoverActionC = null

  function clickText(head, btn, cmd, hover) {
    var plain = Text.of(String(head) + String(btn))
    try {
      if (!ClickEventC) {
        ClickEventC = Java.loadClass('net.minecraft.network.chat.ClickEvent')
        ClickActionC = Java.loadClass('net.minecraft.network.chat.ClickEvent$Action')
        StyleC = Java.loadClass('net.minecraft.network.chat.Style')
        CompC = Java.loadClass('net.minecraft.network.chat.Component')
      }
      var style = StyleC.EMPTY.withColor(0xFFD98A | 0)
      style = style.withClickEvent(new ClickEventC(ClickActionC.RUN_COMMAND, String(cmd)))
      if (hover) {
        try {
          if (!HoverEventC) {
            HoverEventC = Java.loadClass('net.minecraft.network.chat.HoverEvent')
            HoverActionC = Java.loadClass('net.minecraft.network.chat.HoverEvent$Action')
          }
          style = style.withHoverEvent(new HoverEventC(HoverActionC.SHOW_TEXT, CompC.literal(String(hover))))
        } catch (eHover) {}
      }
      var line = Text.of(String(head))
      var b = CompC.literal(String(btn))
      b.setStyle(style)
      line.append(b)
      return line
    } catch (e) {
      return plain
    }
  }

  function notifyToday(player) {
    var st = readState(player)
    var today = todayKey()
    var paid = settleOwed(player, st)
    if (paid > 0) {
      safe('owed_retry', () => { player.tell(Text.gold('[출석] 밀려 있던 ' + GA.money(paid) + '원을 입금했습니다.')) })
      st = readState(player)
    }
    if (st.last && st.last > today) {
      safe('notice_future', () => {
        player.tell(Text.gold('[출석] 마지막 출석 기록(' + st.last + ')이 오늘보다 미래입니다 — 날짜가 닿으면 다시 찍을 수 있어요.'))
      })
    } else if (st.last !== today) {
      safe('notice_today', () => {
        player.tell(clickText('[출석] 오늘의 출석 보상을 받을 수 있습니다! ', '[/출석]', '/출석', '클릭하면 출석부가 열립니다'))
      })
    }
    // 옛 수령 대기(attn_pending)가 남아 있으면 우편함으로 이관한다 — 유실 방지
    if (A.pendingTotal(st.pending) > 0) {
      var moved = migratePendingToMail(player)
      if (moved > 0) {
        st = readState(player)
        safe('notice_mail_pending', () => {
          player.tell(clickText('[출석] 수령 대기 중이던 보상 ' + moved + '개를 우편함으로 보냈습니다. ', '[/우편함]', '/우편함', '클릭하면 우편함이 열립니다'))
        })
      }
    }
    if (A.pendingTotal(st.pending) > 0) {
      safe('notice_pending', () => {
        player.tell(clickText('[출석] 수령 대기 중인 보상이 ' + A.pendingTotal(st.pending) + '개 있습니다. ', '[/출석]', '/출석', '칸을 비우고 [수령 대기 받기] 를 눌러 주세요'))
      })
    }
  }

  // 옛 수령 대기(attn_pending)를 우편함으로 이관한다. 반환: 보낸 개수
  function migratePendingToMail(player) {
    var st = readState(player)
    if (isGuarded(player, st)) return 0
    var list = A.decodeItems(st.pending)
    if (list.length === 0) return 0
    var res = mailHeld(player, list, '출석 보상 (수령 대기)',
      '수령 대기 중이던 출석 보상입니다.\n인벤토리가 가득 차 우편함으로 보냈습니다. (/우편함 에서 받아 주세요)',
      'attn-pending:' + uuidOfP(player) + ':' + String(st.last || '') + ':' + String(st.pending || ''))
    if (!res.ok) return 0
    st.pending = ''
    if (writeState(player, st)) flushPlayerData(player)
    return res.count
  }

  PlayerEvents.loggedIn(event => safe('login', () => {
    if (!event.player) return
    notifyToday(event.player)
  }))

  // ══════════════════════════════════════════════════════════════
  // 10. 명령어
  // ══════════════════════════════════════════════════════════════
  function statusLines(player) {
    var st = readState(player)
    var today = todayKey()
    var claimed = (st.last === today)
    var future = !!(st.last && st.last > today)
    var day = claimed ? st.days : st.days + 1
    if (day > A.CYCLE) day = A.CYCLE
    var todayText = claimed ? '완료 (' + st.days + '일차)'
      : future ? '미래 기록(' + st.last + ') — 날짜가 닿을 때까지 불가'
      : '가능 (' + day + '일차)'
    player.tell(Text.gold('[출석] ' + st.cycle + '번째 출석부 · ' + st.days + '/' + A.CYCLE + '칸 · 오늘(KST) ' + today))
    player.tell(Text.gray('  오늘: ' + todayText + ' · 연속 ' + st.streak + '일 (최고 ' + st.best + '일) · 누적 ' + st.total + '일'))
    player.tell(Text.gray('  완주한 출석부: ' + st.done + '번 · 수령 대기: ' + A.pendingTotal(st.pending) + '개 · 밀린 금액: ' + GA.money(st.owed) + '원'))
    var bank = bankBalance(player)
    player.tell(Text.gray('  계좌: ' + (bank < 0 ? '은행 연결 안 됨 (원 보상은 수령 대기로 보관)' : GA.money(bank) + '원')))
  }

  function isOp(source) {
    try { return source.hasPermission(OP_LEVEL) } catch (e) {}
    return false
  }

  // 초기화도 writeState 로 쓰고 검증한다. 성공 여부를 돌려준다.
  function resetState(target, full) {
    var st = readState(target)
    st.days = 0
    st.last = ''
    if (full) {
      st.cycle = 1
      st.total = 0
      st.streak = 0
      st.best = 0
      st.done = 0
      st.doneCycle = 0
      st.pending = ''
      st.owed = 0
    }
    if (!writeState(target, st)) return false
    clearGuard(target)
    flushPlayerData(target)
    return true
  }

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    var EA = null
    var IArg = null
    try { EA = Java.loadClass('net.minecraft.commands.arguments.EntityArgument') } catch (eA) { EA = null }
    try { IArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (eI) { IArg = null }
    var hasArgs = !!(EA && IArg)

    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }

    var root = C.literal('출석')
    root.executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      settleOwed(p, readState(p))
      sendState(p, '', { open: 1 })
      return 1
    })

    // /출석 받기 — 수령 대기 보상 받기 (화면이 없어도 됨)
    root.then(C.literal('받기').executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      collect(p, true)
      return 1
    }))

    // /출석 현황 — 내 기록 보기
    root.then(C.literal('현황').executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      statusLines(p)
      return 1
    }))

    // ── OP 전용 ──────────────────────────────────────────────
    var admin = C.literal('초기화')
    admin.requires(source => isOp(source))
    admin.executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      var before = readState(p)
      if (!resetState(p, true)) {
        auditLog('reset-self-FAILED', p, p, before, readState(p))
        p.tell(Text.gold('[출석] 초기화에 실패했습니다 — 저장 기록을 확인해 주세요.'))
        return 1
      }
      auditLog('reset-self', p, p, before, readState(p))
      p.tell(Text.gold('[출석] 내 출석부를 처음 상태로 초기화했습니다. (오늘 바로 찍을 수 있습니다)'))
      sendState(p, '', { open: 1 })
      return 1
    })
    if (hasArgs) {
      admin.then(C.argument('target', EA.player()).executes(ctx => {
        var target = null
        try { target = EA.getPlayer(ctx, 'target') } catch (eT) { target = null }
        var p = asPlayer(ctx)
        if (!target) return 0
        var beforeT = readState(target)
        if (!resetState(target, true)) {
          auditLog('reset-target-FAILED', p, target, beforeT, readState(target))
          if (p) p.tell(Text.gold('[출석] 초기화에 실패했습니다 — 저장 기록을 확인해 주세요.'))
          return 1
        }
        auditLog('reset-target', p, target, beforeT, readState(target))
        target.tell(Text.gold('[출석] 출석부가 초기화되었습니다.'))
        if (p) p.tell(Text.gold('[출석] ' + playerName(target) + ' 님의 출석부를 초기화했습니다.'))
        // 대상 창을 강제로 열지 않는다 — 열려 있으면 갱신만 한다
        sendState(target, '출석부가 초기화되었습니다.', { open: 0 })
        return 1
      }))
      root.then(admin)

      // /출석 테스트 <일차> — OP 테스트용: 그 일차 직전까지 찍힌 상태로 만든다 (오늘 바로 찍기 가능)
      root.then(C.literal('테스트').requires(source => isOp(source))
        .then(C.argument('day', IArg.integer(1, A.CYCLE)).executes(ctx => {
          var p = asPlayer(ctx)
          if (!p) return 0
          var day = 1
          try { day = Math.floor(Number(IArg.getInteger(ctx, 'day'))) } catch (eG) {
            try { day = Math.floor(Number(ctx.getArgument('day', 0))) } catch (eG2) { day = 1 }
          }
          if (!(day >= 1) || day > A.CYCLE) day = 1
          var beforeTest = readState(p)
          var st = readState(p)
          st.days = day - 1
          st.last = ''
          st.streak = Math.max(st.streak, 0)
          if (!writeState(p, st)) {
            auditLog('test-FAILED day=' + day, p, p, beforeTest, readState(p))
            p.tell(Text.gold('[출석] 테스트 상태 저장에 실패했습니다.'))
            return 1
          }
          flushPlayerData(p)
          auditLog('test day=' + day, p, p, beforeTest, readState(p))
          p.tell(Text.gold('[출석] 테스트: 오늘 ' + day + '일차 도장을 찍을 수 있는 상태로 맞췄습니다.'))
          sendState(p, '테스트 — ' + day + '일차', { open: 1 })
          return 1
        })))
    } else {
      root.then(admin)
    }

    root.then(C.literal('관리').requires(source => isOp(source)).executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      p.tell(Text.gold('[출석] 관리 명령'))
      p.tell(Text.gray('  /출석 · /출석 받기 · /출석 현황'))
      p.tell(Text.gray('  /출석 초기화 [플레이어] · /출석 테스트 <1~' + A.CYCLE + '>'))
      statusLines(p)
      return 1
    }))

    try { event.register(root) } catch (eReg) {
      console.error('[Attendance] 명령어 등록 실패: ' + eReg)
    }
  })

  console.info('[Attendance] 서버 v1 준비 완료 — ' + A.CYCLE + '일 출석부 / 하루 1회 / 원·재료 보상')
})()
