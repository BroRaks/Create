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
//  4) 돈은 Create: Numismatics 계좌에 바로 입금합니다. 은행을 못 쓰는 상황이면
//     금액을 attn_owed 에 적어 두고, 접속·출석·받기 때 다시 입금을 시도합니다.
//  5) 아이템은 **들어갈 자리가 있을 때만** 줍니다. 인벤토리가 가득 차면 바닥에 떨어뜨리지 않고
//     attn_pending(수령 대기)에 보관했다가, 칸을 비우고 화면의 [수령 대기 받기] 로 받게 합니다.
//  6) 창은 /출석 으로만 엽니다. 클라이언트는 결과를 패킷으로만 받습니다.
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

  function todayKey() {
    try {
      if (LocalDateC) {
        var d = KST ? LocalDateC.now(KST) : LocalDateC.now()
        return String(d.toString())
      }
    } catch (e1) {}
    return keyFromMs(Date.now())
  }

  // 오늘에서 days 만큼 앞선 날짜 (어제 = -1)
  function keyShifted(days) {
    var n = Math.floor(Number(days) || 0)
    try {
      if (LocalDateC) {
        var d0 = KST ? LocalDateC.now(KST) : LocalDateC.now()
        return String(d0.minusDays(0 - n).toString())
      }
    } catch (e1) {}
    return keyFromMs(Date.now() + n * 86400000)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. Numismatics 은행 (원 지급)
  // ══════════════════════════════════════════════════════════════
  var NJ = { tried: false, bank: null, type: null, saved: null, reason: null, cache: {}, err: '' }

  function njInit() {
    if (NJ.tried) return !!NJ.bank
    NJ.tried = true
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n.BANK
    } catch (e) { NJ.err = String(e) }
    try { NJ.saved = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e1) {}
    try { NJ.type = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type') } catch (e2) {}
    try { NJ.reason = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.ReasonHolder') } catch (e3) {}
    if (!NJ.bank) console.error('[Attendance] Numismatics BANK 을 찾지 못했습니다 — 원 보상은 수령 대기로 보관됩니다: ' + NJ.err)
    return !!NJ.bank
  }
  njInit()

  function pkey(player) {
    try { return String(player.uuid) } catch (e) {}
    try { return String(player.getName().getString()) } catch (e2) {}
    return 'unknown'
  }

  function serverOf(player) {
    try { return player.server } catch (e) {}
    try { return player.getServer() } catch (e2) {}
    return null
  }

  function accountOf(player) {
    if (!njInit() || !player) return null
    var key = pkey(player)
    if (NJ.cache[key] !== undefined) return NJ.cache[key]
    var uuid = null
    try { uuid = player.uuid } catch (e) {}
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
    }
    NJ.cache[key] = acct
    return acct
  }

  var INT_MAX = 2147483647

  // deposit 는 int 인자다 — 큰 금액은 나눠 넣는다
  function depositMoney(player, amount) {
    var left = Math.floor(Number(amount) || 0)
    if (left <= 0) return true
    var acct = accountOf(player)
    if (!acct) return false
    var guard = 0
    while (left > 0 && guard < 1000) {
      guard++
      var chunk = left > INT_MAX ? INT_MAX : left
      var ok = false
      try { acct.deposit(chunk); ok = true } catch (e) {
        try {
          var coin = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.Coin')
          if (coin && coin.SPUR) { acct.deposit(coin.SPUR, chunk); ok = true }
        } catch (e2) { ok = false }
      }
      if (!ok) return false
      left -= chunk
    }
    return left <= 0
  }

  function bankBalance(player) {
    var a = accountOf(player)
    if (!a) return -1
    try { return Math.floor(Number(a.getBalance())) } catch (e) { return -1 }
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

  // 보상 목록이 전부 들어갈 자리가 있는지 — 36칸을 복사해 하나씩 채워 본다
  function planFits(player, list) {
    var inv = invOf(player)
    if (!inv) return false
    var slots = []
    for (var i = 0; i < INV_MAIN; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { st = null }
      var id = stackIdOf(st)
      if (!id) slots.push({ id: '', count: 0 })
      else slots.push({ id: id, count: countOfStack(st) })
    }
    for (var j = 0; j < list.length; j++) {
      var wantId = String(list[j].id)
      var left = Math.floor(Number(list[j].count) || 0)
      if (left <= 0) continue
      var a = 0
      // 1) 같은 아이템이 덜 찬 칸
      for (a = 0; a < slots.length && left > 0; a++) {
        if (slots[a].id !== wantId) continue
        var room = MAX_STACK - slots[a].count
        if (room <= 0) continue
        var put = Math.min(room, left)
        slots[a].count += put
        left -= put
      }
      // 2) 빈 칸
      for (a = 0; a < slots.length && left > 0; a++) {
        if (slots[a].id !== '') continue
        var put2 = Math.min(MAX_STACK, left)
        slots[a].id = wantId
        slots[a].count = put2
        left -= put2
      }
      if (left > 0) return false
    }
    return true
  }

  // 실제로 인벤토리에 들어간 개수를 돌려준다 (0 이면 하나도 못 넣음)
  function giveId(player, id, n) {
    var want = Math.floor(Number(n) || 0)
    if (want <= 0) return 0
    var left = want
    var guard = 0
    while (left > 0 && guard < 300) {
      guard++
      var before = countId(player, id)
      var chunk = Math.min(left, MAX_STACK)
      var st = null
      try { st = Item.of(String(id)) } catch (e) { return want - left }
      if (!st) return want - left
      try { st.setCount(chunk) } catch (e2) {}
      try { player.inventory.add(st) } catch (e3) {}
      var got = countId(player, id) - before
      if (got <= 0) {
        // inventory.add 가 실패하면 give() 로 한 번 더 (그래도 바닥 드롭은 하지 않는다)
        var st2 = null
        try { st2 = Item.of(String(id)) } catch (e4) { st2 = null }
        if (st2) {
          try { st2.setCount(chunk) } catch (e5) {}
          try { player.give(st2) } catch (e6) {}
        }
        got = countId(player, id) - before
      }
      if (got <= 0) break
      left -= got
    }
    return want - left
  }

  // 목록 지급 → 못 준 것만 [{key, count}] 로 돌려준다
  function giveList(player, list) {
    var held = []
    for (var i = 0; i < list.length; i++) {
      var key = String(list[i].key)
      var want = Math.floor(Number(list[i].count) || 0)
      if (!A.ITEMS[key] || want <= 0) continue
      var got = giveId(player, A.ITEMS[key], want)
      if (got < want) held.push({ key: key, count: want - got })
    }
    return held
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
    if (st.owed < 0) st.owed = 0
    st.pending = A.encodeItems(A.decodeItems(st.pending))   // 형식이 깨진 값은 버린다
    return st
  }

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
      d.putInt(A.KEY_OWED, Math.floor(st.owed))
      d.putString(A.KEY_LAST, String(st.last || ''))
      d.putString(A.KEY_PENDING, String(st.pending || ''))
      return true
    } catch (e) {
      console.error('[Attendance] 저장 실패: ' + e)
    }
    return false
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

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 패킷
  // ══════════════════════════════════════════════════════════════
  function sendState(player, msg, extra) {
    if (!player) return
    var st = readState(player)
    var today = todayKey()
    var claimedToday = (st.last === today)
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
      todayDay: claimedToday ? st.days : day,
      pending: st.pending,
      pendingCount: A.pendingTotal(st.pending),
      owed: st.owed,
      date: today,
      todayClaimable: claimedToday ? 0 : 1,
      msg: String(msg || ''),
      outcome: '',
      claimDay: 0,
      claimMoney: 0
    }
    var ex = extra || null
    if (ex) {
      if (ex.outcome !== undefined) data.outcome = String(ex.outcome)
      if (ex.claimDay !== undefined) data.claimDay = Math.floor(Number(ex.claimDay) || 0)
      if (ex.claimMoney !== undefined) data.claimMoney = Math.floor(Number(ex.claimMoney) || 0)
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
  function claim(player) {
    var st = readState(player)
    var today = todayKey()
    if (st.last === today) {
      sendState(player, '오늘은 이미 출석했습니다 — 내일 다시 찍을 수 있어요.')
      return
    }

    // 28칸을 다 채운 상태에서 다음 출석 → 새 사이클 시작
    if (st.days >= A.CYCLE) {
      st.done += 1
      st.cycle += 1
      st.days = 0
    }

    var day = st.days + 1
    var reward = A.rewardOf(day)
    var yKey = keyShifted(-1)
    if (st.last === yKey) st.streak += 1
    else st.streak = 1
    if (st.streak > st.best) st.best = st.streak
    st.total += 1
    st.days = day
    st.last = today

    // ── 돈 ──
    var paid = 0
    var wantMoney = Math.floor(Number(reward.money) || 0)
    if (wantMoney > 0) {
      if (depositMoney(player, wantMoney)) paid = wantMoney
      else st.owed += wantMoney
    }

    // ── 아이템 ──
    var items = A.itemsOf(day)
    var held = []
    if (items.length > 0) {
      if (planFits(player, items)) held = giveList(player, items)
      else held = items
    }
    if (held.length > 0) st.pending = A.mergeItems(st.pending, held)

    writeState(player, st)
    addServerTotal(player)

    // ── 안내 문구 ──
    var lines = []
    lines.push(day + '일차 출석 완료!')
    if (paid > 0) lines.push(GA.money(paid) + '원')
    else if (wantMoney > 0) lines.push(GA.money(wantMoney) + '원은 수령 대기')
    var got = []
    for (var i = 0; i < items.length; i++) {
      var isHeld = false
      for (var h = 0; h < held.length; h++) {
        if (held[h].key === items[i].key) isHeld = true
      }
      if (!isHeld) got.push(items[i].label + ' ' + items[i].count + '개')
    }
    if (got.length > 0) lines.push(got.join(' · '))
    if (held.length > 0) lines.push('인벤토리가 가득 차 ' + A.pendingTotal(st.pending) + '개는 수령 대기로 보관했습니다.')
    if (day >= A.CYCLE) lines.push('★ 28일 완주! 다음 출석부터 새 출석부가 시작됩니다.')
    else if (reward.mile > 0) lines.push('★ ' + reward.mile + '일 완주 보상!')

    safe('claim_announce', () => {
      player.tell(Text.gold('[출석] ' + lines.join(' · ')))
    })
    sendState(player, lines.join(' · '), { outcome: 'claimed', claimDay: day, claimMoney: paid })
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 수령 대기 보상 받기
  // ══════════════════════════════════════════════════════════════
  function collect(player) {
    var st = readState(player)
    var list = A.decodeItems(st.pending)
    var msg = ''
    var given = 0

    if (list.length > 0) {
      if (!planFits(player, list)) {
        sendState(player, '인벤토리 칸이 부족합니다 — 칸을 비우고 다시 눌러 주세요. (수령 대기 ' + A.pendingTotal(st.pending) + '개)')
        return
      }
      var held = giveList(player, list)
      st.pending = A.encodeItems(held)
      for (var i = 0; i < list.length; i++) {
        var isHeld = false
        for (var h = 0; h < held.length; h++) {
          if (held[h].key === list[i].key) isHeld = true
        }
        if (!isHeld) given += list[i].count
      }
      msg = given + '개를 받았습니다.'
      if (held.length > 0) msg += ' (' + A.pendingTotal(st.pending) + '개는 아직 자리가 없어 남아 있습니다)'
    } else {
      msg = '수령 대기 중인 아이템이 없습니다.'
    }

    // 못 준 돈이 있으면 같이 다시 넣어 본다
    if (st.owed > 0) {
      if (depositMoney(player, st.owed)) {
        msg += ' 밀린 금액 ' + GA.money(st.owed) + '원도 입금했습니다.'
        st.owed = 0
      } else {
        msg += ' 밀린 금액 ' + GA.money(st.owed) + '원은 은행 연결 후 다시 시도합니다.'
      }
    }

    writeState(player, st)
    safe('collect_tell', () => { player.tell(Text.gold('[출석] ' + msg)) })
    sendState(player, msg, { outcome: 'collect' })
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 패킷 수신
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(A.PACKET.CLAIM, event => safe('claim', () => {
    claim(event.player)
  }))

  NetworkEvents.dataReceived(A.PACKET.COLLECT, event => safe('collect', () => {
    collect(event.player)
  }))

  NetworkEvents.dataReceived(A.PACKET.REFRESH, event => safe('refresh', () => {
    sendState(event.player, '')
  }))

  NetworkEvents.dataReceived(A.PACKET.CLOSE, event => safe('close', () => {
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
    if (st.owed > 0 && depositMoney(player, st.owed)) {
      safe('owed_retry', () => { player.tell(Text.gold('[출석] 밀려 있던 ' + GA.money(st.owed) + '원을 입금했습니다.')) })
      st.owed = 0
      writeState(player, st)
    }
    if (st.last !== today) {
      safe('notice_today', () => {
        player.tell(clickText('[출석] 오늘의 출석 보상을 받을 수 있습니다! ', '[/출석]', '/출석', '클릭하면 출석부가 열립니다'))
      })
    }
    if (A.pendingTotal(st.pending) > 0) {
      safe('notice_pending', () => {
        player.tell(clickText('[출석] 수령 대기 중인 보상이 ' + A.pendingTotal(st.pending) + '개 있습니다. ', '[/출석]', '/출석', '칸을 비우고 [수령 대기 받기] 를 눌러 주세요'))
      })
    }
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
    var day = claimed ? st.days : st.days + 1
    if (day > A.CYCLE) day = A.CYCLE
    player.tell(Text.gold('[출석] ' + st.cycle + '번째 출석부 · ' + st.days + '/' + A.CYCLE + '칸'))
    player.tell(Text.gray('  오늘: ' + (claimed ? '완료 (' + st.days + '일차)' : '가능 (' + day + '일차)') + ' · 연속 ' + st.streak + '일 (최고 ' + st.best + '일) · 누적 ' + st.total + '일'))
    player.tell(Text.gray('  완주한 출석부: ' + st.done + '번 · 수령 대기: ' + A.pendingTotal(st.pending) + '개 · 밀린 금액: ' + GA.money(st.owed) + '원'))
    var bank = bankBalance(player)
    player.tell(Text.gray('  계좌: ' + (bank < 0 ? '은행 연결 안 됨 (원 보상은 수령 대기로 보관)' : GA.money(bank) + '원')))
  }

  function isOp(source) {
    try { return source.hasPermission(OP_LEVEL) } catch (e) {}
    return false
  }

  function resetState(target, full) {
    var d = dataOf(target)
    if (!d) return false
    try {
      d.putInt(A.KEY_DAYS, 0)
      d.putString(A.KEY_LAST, '')
      if (full) {
        d.putInt(A.KEY_CYCLE, 1)
        d.putInt(A.KEY_TOTAL, 0)
        d.putInt(A.KEY_STREAK, 0)
        d.putInt(A.KEY_BEST, 0)
        d.putInt(A.KEY_CYCLES_DONE, 0)
        d.putString(A.KEY_PENDING, '')
        d.putInt(A.KEY_OWED, 0)
      }
      return true
    } catch (e) {
      console.error('[Attendance] 초기화 실패: ' + e)
    }
    return false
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
      sendState(p, '')
      return 1
    })

    // /출석 받기 — 수령 대기 보상 받기 (화면이 없어도 됨)
    root.then(C.literal('받기').executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      collect(p)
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
      resetState(p, true)
      p.tell(Text.gold('[출석] 내 출석부를 처음 상태로 초기화했습니다. (오늘 바로 찍을 수 있습니다)'))
      sendState(p, '')
      return 1
    })
    if (hasArgs) {
      admin.then(C.argument('target', EA.player()).executes(ctx => {
        var target = null
        try { target = EA.getPlayer(ctx, 'target') } catch (eT) { target = null }
        var p = asPlayer(ctx)
        if (!target) return 0
        resetState(target, true)
        target.tell(Text.gold('[출석] 출석부가 초기화되었습니다.'))
        if (p) p.tell(Text.gold('[출석] ' + String(target.getName().getString()) + ' 님의 출석부를 초기화했습니다.'))
        sendState(target, '출석부가 초기화되었습니다.')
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
          var st = readState(p)
          st.days = day - 1
          st.last = ''
          st.streak = Math.max(st.streak, 0)
          writeState(p, st)
          p.tell(Text.gold('[출석] 테스트: 오늘 ' + day + '일차 도장을 찍을 수 있는 상태로 맞췄습니다.'))
          sendState(p, '테스트 — ' + day + '일차')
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
