// kubejs/server_scripts/Mail_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함 — 서버
//    /우편함            우편함 열기 (받은함 / 우편 쓰기)
//    /우편              위와 같음 (짧은 이름)
//    /우편함 관리        (OP) 보관 현황 · 오래된 우편 정리 · 미전달 복구 + 관리 발송 UI 열기
//                       (OP 전용: 서버 전체에게 선물 우편 — 가방·계좌에서 차감하지 않고 지급)
//    /우편함 전체발송 <제목> <내용>          (OP) 모든 플레이어에게 시스템 편지
//    /우편함 전체지급 <아이템ID> <수량> [제목] (OP) 모든 플레이어에게 아이템 우편
//
//  ── 복사·증발 방지 설계 (핵심) ─────────────────────────────────
//   1) 편지의 첨부 아이템·돈은 **발송하는 순간 보낸 사람에게서 빠져 서버가 보관**한다.
//      (같은 아이템이 내 가방과 편지에 동시에 있는 순간이 없다 → 복사 불가)
//      가방에서 빼기 전에 '보내는 중(mail_hold)' 기록을 먼저 남기고,
//      서버가 꺼지거나 스크립트가 리로드되면 그 기록을 보고 보낸 사람에게 돌려준다(증발 없음).
//   2) 수령은 **한 번만** 된다.  `claimed` 를 먼저 잠그고(저장) 넘겨줄 목록(mail_outbox)을
//      남긴 뒤 지급한다.  지급 도중 서버가 꺼져도 다음 접속 때 목록에서 이어서 준다.
//      가방 공간이 모자라면 **아무것도 잠그지 않고** "가방 공간이 부족합니다" 로 보류한다.
//   3) 아이템은 id + data component(NBT) 를 문자열로 그대로 옮긴다 → 인챈트·이름·강화·각인 보존.
//   4) 남의 편지는 수령·삭제할 수 없다(서버가 toUuid 를 확인한다). 클라이언트 값을 믿지 않는다.
//   5) 돈은 계좌(Create: Numismatics)에서 발송 시 차감, 수령 시 입금. 저널을 남겨
//      하나라도 실패하면 전액 되돌린다(수수료 0원).
//
//  필요: startup_scripts/Mail_Shared_v1.js · client_scripts/Mail_Client_v1.js
//        Create: Numismatics (화폐 `원`)
// ══════════════════════════════════════════════════════════════════════
(function () {
  var Mail = global.Mail
  if (!Mail) {
    console.error('[우편함] startup_scripts/Mail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CFG = Mail.CFG
  var CH = Mail.CH
  var ACT = Mail.ACT

  // ══════════════════════════════════════════════════════════════
  // 0. 도구
  // ══════════════════════════════════════════════════════════════
  function nowMs() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[우편함] ' + label + ' → ' + e)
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
    var want = String(uuid)
    if (!want) return null
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      if (uuidOf(players[i]) === want) return players[i]
    }
    return null
  }

  function isOp(p) {
    if (!p) return false
    try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e0) {}
    try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e1) {}
    return false
  }

  // 명령 소스(CommandSourceStack)와 플레이어 어느 쪽이든 OP(권한 2)인지 확인한다.
  // 관리자 기능은 클라이언트 값을 믿지 않고 서버에서 이 함수로 다시 검증한다.
  function sourceIsOp(source) {
    if (!source) return false
    try {
      if (typeof source.hasPermission === 'function') return Boolean(source.hasPermission(2))
    } catch (e0) {}
    try {
      if (typeof source.hasPermissions === 'function') return Boolean(source.hasPermissions(2))
    } catch (e1) {}
    return false
  }

  function serverOf(p) {
    try { if (p.server) return p.server } catch (e) {}
    try { return p.getServer() } catch (e2) {}
    try { return Utils.getServer() } catch (e3) {}
    return null
  }

  // 클릭하면 명령어가 실행되는 채팅 조각 — 실패하면 null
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

  // 여러 조각을 한 줄로 — 클릭이 안 되면 명령어를 글자로 보여 준다
  function clickLine(parts) {
    var out = null
    var ok = true
    var i
    try {
      out = Text.of('')
      for (i = 0; i < parts.length; i++) {
        var part = parts[i]
        var t = null
        if (part.cmd) {
          t = clickPart(part.text, part.color || 'GOLD', part.cmd)
          if (!t) ok = false
        }
        out.append(t ? t : Text.of(part.text))
      }
      if (!ok) out.append(Text.of('  (' + parts[parts.length - 1].cmd + ' 를 채팅에 입력)'))
      return out
    } catch (e) {
      return null
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 저장소 (server.persistentData)
  //    mail_box   : V|1|seq / M|… (편지) / A|… (첨부)
  //    mail_out  : OB|…  (수령 중 — 넘겨줄 목록, 지급 후 지운다)
  //    mail_hold : HL|…  (발송 중 — 가방에서 뺀 아이템·돈, 발송 완료 후 지운다)
  //    mail_people: P|uuid|이름|마지막접속
  // ══════════════════════════════════════════════════════════════
  var KEY_BOX = 'mail_box'
  var KEY_OUT = 'mail_out'
  var KEY_HOLD = 'mail_hold'
  var KEY_PEOPLE = 'mail_people'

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

  function newMailRec() {
    return {
      id: '',
      hid: '',
      toUuid: '',
      toName: '',
      fromUuid: '',
      fromName: '',
      sentAt: 0,
      read: false,
      claimed: false,
      title: '',
      body: '',
      money: 0,
      items: []
    }
  }

  function loadBox(server) {
    var box = { seq: 0, mails: [], byId: {} }
    var lines = Mail.splitLines(readKey(server, KEY_BOX))
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 1) continue
      var tag = String(f[0])
      if (tag === 'V') {
        box.seq = Math.floor(Mail.numOf(f.length > 2 ? f[2] : 0, 0))
        continue
      }
      if (tag === 'M' && f.length >= 13) {
        var m = newMailRec()
        m.id = String(f[1])
        m.hid = String(f[2])
        m.toUuid = String(f[3])
        m.toName = String(f[4])
        m.fromUuid = String(f[5])
        m.fromName = String(f[6])
        m.sentAt = Math.floor(Mail.numOf(f[7], 0))
        m.read = String(f[8]) === '1'
        m.claimed = String(f[9]) === '1'
        m.title = String(f[10])
        m.body = String(f[11])
        m.money = Math.max(0, Math.floor(Mail.numOf(f[12], 0)))
        if (m.id) {
          box.mails.push(m)
          box.byId[m.id] = m
        }
        continue
      }
      if (tag === 'A' && f.length >= 9) {
        var owner = box.byId[String(f[1])]
        if (!owner) continue
        var it = {
          idx: Math.floor(Mail.numOf(f[2], 0)),
          id: String(f[3]),
          count: Math.max(1, Math.floor(Mail.numOf(f[4], 1))),
          comps: String(f[5]),
          name: String(f[6] || f[3]),
          grade: String(f[7]),
          enh: Math.floor(Mail.numOf(f[8], 0))
        }
        it.key = it.id + '\u0001' + Mail.compsKey(it.comps)
        owner.items.push(it)
        continue
      }
    }
    return box
  }

  function saveBox(server, box) {
    var lines = ['V|1|' + Math.floor(Mail.numOf(box.seq, 0))]
    var i
    var k
    for (i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      lines.push(Mail.packRec([
        'M', m.id, m.hid, m.toUuid, m.toName, m.fromUuid, m.fromName,
        Math.floor(Mail.numOf(m.sentAt, 0)), m.read ? 1 : 0, m.claimed ? 1 : 0,
        m.title, m.body, Math.max(0, Math.floor(Mail.numOf(m.money, 0)))
      ]))
      for (k = 0; k < m.items.length; k++) {
        var it = m.items[k]
        lines.push(Mail.packRec([
          'A', m.id, k, it.id, it.count, it.comps, it.name, it.grade, it.enh
        ]))
      }
    }
    return writeKey(server, KEY_BOX, lines.join('\n'))
  }

  function mailsFor(box, uuid) {
    var out = []
    var i
    var u = String(uuid)
    for (i = 0; i < box.mails.length; i++) {
      if (String(box.mails[i].toUuid) === u) out.push(box.mails[i])
    }
    return out
  }

  function unreadOf(box, uuid) {
    var list = mailsFor(box, uuid)
    var n = 0
    var i
    for (i = 0; i < list.length; i++) {
      if (!list[i].read) n++
    }
    return n
  }

  function hasAttach(m) {
    if (!m) return false
    if (m.items && m.items.length > 0) return true
    return Math.floor(Mail.numOf(m.money, 0)) > 0
  }

  function nextMailId(box) {
    box.seq = Math.floor(Mail.numOf(box.seq, 0)) + 1
    return 'm' + box.seq
  }

  function mailWithHid(box, hid) {
    var i
    var h = String(hid)
    if (!h) return null
    for (i = 0; i < box.mails.length; i++) {
      if (String(box.mails[i].hid) === h) return box.mails[i]
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아는 플레이어 명부 (오프라인에게도 보낼 수 있게)
  // ══════════════════════════════════════════════════════════════
  function readPeople(server) {
    var lines = Mail.splitLines(readKey(server, KEY_PEOPLE))
    var out = []
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) !== 'P' || f.length < 4) continue
      out.push({ uuid: String(f[1]), name: String(f[2]), lastSeen: Math.floor(Mail.numOf(f[3], 0)) })
    }
    return out
  }

  function writePeople(server, list) {
    var lines = []
    var i
    for (i = 0; i < list.length; i++) {
      lines.push(Mail.packRec(['P', list[i].uuid, list[i].name, Math.floor(Mail.numOf(list[i].lastSeen, 0))]))
    }
    return writeKey(server, KEY_PEOPLE, lines.join('\n'))
  }

  function rememberPlayer(server, p) {
    var u = uuidOf(p)
    if (!u) return
    var name = playerName(p)
    var list = readPeople(server)
    var found = false
    var i
    for (i = 0; i < list.length; i++) {
      if (String(list[i].uuid) === u) {
        list[i].name = name
        list[i].lastSeen = nowMs()
        found = true
        break
      }
    }
    if (!found) list.push({ uuid: u, name: name, lastSeen: nowMs() })
    writePeople(server, list)
  }

  // 서버 전체 대상 — 접속 중인 유저 + 과거에 접속한 모든 오프라인 유저(명부)
  function allTargets(server) {
    var targets = {}
    var list = []
    var online = onlinePlayers(server)
    var i
    for (i = 0; i < online.length; i++) {
      var u = uuidOf(online[i])
      if (!u || targets[u]) continue
      targets[u] = 1
      list.push({ uuid: u, name: playerName(online[i]), online: true })
    }
    var people = readPeople(server)
    for (i = 0; i < people.length; i++) {
      var pu = String(people[i].uuid)
      if (!pu || targets[pu]) continue
      targets[pu] = 1
      list.push({ uuid: pu, name: String(people[i].name), online: false })
    }
    return list
  }

  // 받는 사람 찾기 — 접속 중이면 그 사람, 아니면 명부에서
  function findRecipient(server, name) {
    var want = Mail.trimStr(Mail.oneLine(name))
    if (want.charAt(0) === '@') want = want.substring(1)
    if (!want) return null
    var low = want.toLowerCase()
    var online = onlinePlayers(server)
    var i
    for (i = 0; i < online.length; i++) {
      if (playerName(online[i]).toLowerCase() === low) {
        return { uuid: uuidOf(online[i]), name: playerName(online[i]), online: true }
      }
    }
    var people = readPeople(server)
    for (i = 0; i < people.length; i++) {
      if (String(people[i].name).toLowerCase() === low) {
        return { uuid: String(people[i].uuid), name: String(people[i].name), online: false }
      }
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 화폐 — Create: Numismatics 계좌 (다른 스크립트와 독립 구현)
  // ══════════════════════════════════════════════════════════════
  var NJ = {
    numismatics: null,
    bankType: null,
    reasonHolder: null,
    bank: null,
    tried: false,
    cache: {},
    ready: false,
    warns: {}
  }

  function njLoad(path) {
    try { return Java.loadClass(path) } catch (e) { return null }
  }

  function njInit() {
    if (NJ.tried) return
    NJ.tried = true
    NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics')
    NJ.bankType = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type')
    NJ.reasonHolder = njLoad('dev.ithundxr.createnumismatics.content.backend.ReasonHolder')
    try {
      if (NJ.numismatics) NJ.bank = NJ.numismatics.BANK
    } catch (e) { NJ.bank = null }
    NJ.ready = Boolean(NJ.bank && NJ.bankType)
    if (!NJ.ready) {
      console.error('[우편함] Create: Numismatics 은행을 연결하지 못했습니다 — 송금이 잠깁니다. (아이템 우편은 정상)')
    }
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

  function depositMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var acct = accountOf(p)
    if (!acct) {
      njWarn('noacct', '[우편함] 계좌를 찾지 못해 입금할 수 없습니다. (' + playerName(p) + ')')
      return false
    }
    try {
      acct.deposit(amt)
      njDirty()
      return true
    } catch (e) {
      njWarn('deposit', '[우편함] deposit 실패 → ' + e)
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
        var res = tries[i]()
        if (res === true) {
          njDirty()
          return true
        }
      } catch (e) {}
    }
    njWarn('deduct', '[우편함] 출금 실패 (' + playerName(p) + ', ' + amt + '원)')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 아이템·가방 도구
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
    return 0
  }

  var MAXSTACK_CACHE = {}

  function maxStackOf(rec) {
    var k = String(rec.id) + '\u0001' + Mail.compsKey(rec.comps)
    if (MAXSTACK_CACHE[k] !== undefined) return MAXSTACK_CACHE[k]
    var n = 64
    var st = Mail.makeStack(rec.id, 1, rec.comps)
    if (st) {
      try {
        var ms = Math.floor(Number(st.getMaxStackSize()))
        if (ms >= 1) n = ms
      } catch (e) {}
    }
    MAXSTACK_CACHE[k] = n
    return n
  }

  // 내 가방의 이 칸을 꺼낸다. 실제로 꺼냈는지 확인하고 레코드를 돌려준다.
  function takeSlot(p, slot) {
    var inv = invOf(p)
    if (!inv) return null
    var size = invSize(inv)
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= size) return null
    var st = stackAt(inv, idx)
    if (!st) return null
    var rec = Mail.itemRec(st)
    if (!rec) return null
    try { inv.setItem(idx, null) } catch (e) { return null }
    if (stackAt(inv, idx)) return null
    return rec
  }

  // 아이템 하나(레코드)를 준다. 반환: 'inv' | 'drop' | 'fail'
  function giveRec(p, rec) {
    if (!p || !rec) return 'fail'
    var st = Mail.makeStack(rec.id, rec.count, rec.comps)
    if (!st) return 'fail'
    var inv = invOf(p)
    if (inv) {
      try {
        var ok = inv.add(st)
        if (ok === true) return 'inv'
      } catch (e) {}
    }
    var left = stackCount(st)
    if (left <= 0) return 'inv'
    try {
      p.drop(st, false)
      return 'drop'
    } catch (e2) {}
    try {
      p.give(st)
      return 'inv'
    } catch (e3) {}
    return 'fail'
  }

  // 받을 공간이 있는지 미리 계산 (가방을 건드리지 않는 시뮬레이션)
  function canFit(p, list) {
    if (!list || list.length === 0) return true
    var inv = invOf(p)
    if (!inv) return false
    var size = invSize(inv)
    var sim = []
    var i
    for (i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) { sim.push(null); continue }
      var rec = Mail.itemRec(st)
      if (!rec) { sim.push(null); continue }
      sim.push({ key: rec.key, count: rec.count, max: maxStackOf(rec) })
    }
    for (var n = 0; n < list.length; n++) {
      var it = list[n]
      var left = Math.max(1, Math.floor(Number(it.count) || 1))
      var key = it.key ? String(it.key) : (String(it.id) + '\u0001' + Mail.compsKey(it.comps))
      var max = maxStackOf(it)
      for (i = 0; i < size && left > 0; i++) {
        var s = sim[i]
        if (!s || s.key !== key) continue
        var room = s.max - s.count
        if (room <= 0) continue
        var put = Math.min(room, left)
        s.count += put
        left -= put
      }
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
      var rec = Mail.itemRec(st)
      if (!rec) continue
      out.push(Mail.packRec([i, rec.id, rec.count, rec.comps, rec.name, rec.grade, rec.enh]))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 수령 넘김 목록 (mail_out) — 지급 전에 먼저 기록한다
  // ══════════════════════════════════════════════════════════════
  function outboxLines(server) {
    return Mail.splitLines(readKey(server, KEY_OUT))
  }

  function saveOutboxLines(server, lines) {
    var keep = []
    var i
    for (i = 0; i < lines.length; i++) {
      if (String(lines[i]).length > 0) keep.push(lines[i])
    }
    return writeKey(server, KEY_OUT, keep.join('\n'))
  }

  function pushOutbox(server, uuid, name, items, money) {
    var lines = outboxLines(server)
    var i
    var stamp = nowMs()
    for (i = 0; i < items.length; i++) {
      var it = items[i]
      lines.push(Mail.packRec(['OB', uuid, name, 'item', it.id, it.count, it.comps, it.name, it.grade, it.enh, stamp]))
    }
    if (money > 0) {
      lines.push(Mail.packRec(['OB', uuid, name, 'money', money, '', '', '', '', '', stamp]))
    }
    return saveOutboxLines(server, lines)
  }

  function outboxCount(server, uuid) {
    var lines = outboxLines(server)
    var u = String(uuid)
    var n = 0
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) !== 'OB' || f.length < 4) continue
      if (String(f[1]) === u) n++
    }
    return n
  }

  // 넘겨줄 목록을 실제로 지급한다. 접속이 없으면 아무것도 하지 않는다.
  function deliverOutbox(server, p) {
    var res = { given: 0, dropped: 0, failed: 0, money: 0, left: 0 }
    if (!p) return res
    var u = uuidOf(p)
    if (!u) return res
    var lines = outboxLines(server)
    if (lines.length === 0) return res
    var i
    for (i = 0; i < lines.length; i++) {
      var raw = String(lines[i])
      if (!raw) continue
      var f = Mail.unpackRec(raw)
      if (String(f[0]) !== 'OB' || f.length < 4) { lines[i] = ''; continue }
      if (String(f[1]) !== u) continue
      var kind = String(f[3])
      if (kind === 'money') {
        var amt = Math.max(0, Math.floor(Mail.numOf(f[4], 0)))
        if (amt > 0) {
          if (!depositMoney(p, amt)) { res.failed++; continue }
          res.money += amt
        }
        lines[i] = ''
        saveOutboxLines(server, lines)
        continue
      }
      var rec = {
        id: String(f[4]),
        count: Math.max(1, Math.floor(Mail.numOf(f[5], 1))),
        comps: String(f[6]),
        name: String(f[7] || f[4]),
        grade: String(f[8]),
        enh: Math.floor(Mail.numOf(f[9], 0))
      }
      var r = giveRec(p, rec)
      if (r === 'fail') { res.failed++; continue }
      if (r === 'drop') res.dropped++
      res.given++
      lines[i] = ''
      saveOutboxLines(server, lines)
    }
    for (i = 0; i < lines.length; i++) {
      if (String(lines[i]).length > 0) {
        var f2 = Mail.unpackRec(lines[i])
        if (String(f2[0]) === 'OB' && String(f2[1]) === u) res.left++
      }
    }
    return res
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 발송 중 표시 (mail_hold) — 가방에서 빼기 전에 남긴다
  // ══════════════════════════════════════════════════════════════
  var holdSeq = 0

  function newHoldId() {
    holdSeq++
    return 'h' + nowMs() + '-' + holdSeq
  }

  function holdLines(server) {
    return Mail.splitLines(readKey(server, KEY_HOLD))
  }

  function holdWrite(server, hid, uuid, name, items, money) {
    var lines = holdLines(server)
    var i
    for (i = 0; i < items.length; i++) {
      var it = items[i]
      lines.push(Mail.packRec(['HL', hid, uuid, name, 'item', it.id, it.count, it.comps, it.name, it.grade, it.enh]))
    }
    if (money > 0) {
      lines.push(Mail.packRec(['HL', hid, uuid, name, 'money', money, '', '', '', '', '']))
    }
    return writeKey(server, KEY_HOLD, lines.join('\n'))
  }

  function holdClear(server, hid) {
    var lines = holdLines(server)
    var keep = []
    var h = String(hid)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) === 'HL' && String(f[1]) === h) continue
      keep.push(lines[i])
    }
    return writeKey(server, KEY_HOLD, keep.join('\n'))
  }

  // 서버가 꺼졌다 켜졌을 때: 편지가 이미 들어갔으면 그냥 지우고,
  // 아직이면 보낸 사람에게 돌려줄 목록(mail_out)에 넣는다.
  function recoverHold(server) {
    var lines = holdLines(server)
    if (lines.length === 0) return 0
    var box = loadBox(server)
    var groups = {}
    var order = []
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) !== 'HL' || f.length < 6) continue
      var hid = String(f[1])
      if (!groups[hid]) { groups[hid] = []; order.push(hid) }
      groups[hid].push(f)
    }
    var healed = 0
    for (i = 0; i < order.length; i++) {
      var h = order[i]
      var rows = groups[h]
      if (mailWithHid(box, h)) continue
      var uuid = String(rows[0][2])
      var name = String(rows[0][3])
      var items = []
      var money = 0
      for (var k = 0; k < rows.length; k++) {
        var r = rows[k]
        if (String(r[4]) === 'money') { money += Math.max(0, Math.floor(Mail.numOf(r[5], 0))); continue }
        items.push({
          id: String(r[5]),
          count: Math.max(1, Math.floor(Mail.numOf(r[6], 1))),
          comps: String(r[7]),
          name: String(r[8] || r[5]),
          grade: String(r[9]),
          enh: Math.floor(Mail.numOf(r[10], 0))
        })
      }
      pushOutbox(server, uuid, name, items, money)
      healed++
    }
    writeKey(server, KEY_HOLD, '')
    if (healed > 0) console.info('[우편함] 발송 도중 끊긴 우편 ' + healed + '건을 보낸 사람에게 돌려줄 목록에 넣었습니다.')
    return healed
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 상태 전송 (화면)
  // ══════════════════════════════════════════════════════════════
  function encodeMails(list) {
    var out = []
    var i
    for (i = 0; i < list.length; i++) {
      var m = list[i]
      out.push(Mail.packRec([
        m.id, m.fromName, Math.floor(Mail.numOf(m.sentAt, 0)),
        m.read ? 1 : 0, m.claimed ? 1 : 0,
        m.title, m.body, Math.max(0, Math.floor(Mail.numOf(m.money, 0))),
        m.items.length
      ]))
    }
    return out.join('\n')
  }

  function encodeAtts(list) {
    var out = []
    var i
    var k
    for (i = 0; i < list.length; i++) {
      var m = list[i]
      for (k = 0; k < m.items.length; k++) {
        var it = m.items[k]
        out.push(Mail.packRec([m.id, k, it.id, it.count, it.comps, it.name, it.grade, it.enh]))
      }
    }
    return out.join('\n')
  }

  function encodePeople(server, p) {
    var me = uuidOf(p)
    var out = []
    var seen = {}
    var online = onlinePlayers(server)
    var i
    for (i = 0; i < online.length; i++) {
      var u = uuidOf(online[i])
      if (!u || u === me || seen[u]) continue
      seen[u] = 1
      out.push(Mail.packRec([u, playerName(online[i]), 1]))
    }
    var people = readPeople(server)
    for (i = 0; i < people.length; i++) {
      var pu = String(people[i].uuid)
      if (!pu || pu === me || seen[pu]) continue
      seen[pu] = 1
      out.push(Mail.packRec([pu, people[i].name, 0]))
    }
    return out.join('\n')
  }

  // 관리 발송 대상 목록 — 'uuid|이름|온라인(1/0)' 줄
  //   클라이언트가 고른 사람의 UUID 를 그대로 돌려보낼 수 있어야 하므로 UUID 가 첫 칸이다.
  function encodeTargets(list) {
    var out = []
    var i
    for (i = 0; i < list.length; i++) {
      out.push(Mail.packRec([String(list[i].uuid || ''), list[i].name, list[i].online ? 1 : 0]))
    }
    return out.join('\n')
  }

  function sendStateTo(server, p, msg, extra) {
    if (!p) return
    var u = uuidOf(p)
    var box = loadBox(server)
    var mine = mailsFor(box, u)
    var opFlag = isOp(p)
    var targets = opFlag ? allTargets(server) : []
    var onlineN = 0
    var ti
    for (ti = 0; ti < targets.length; ti++) {
      if (targets[ti].online) onlineN++
    }
    var data = {
      kind: (extra && extra.kind) ? String(extra.kind) : 'open',
      meName: Mail.esc(playerName(p)),
      mailCount: mine.length,
      unread: unreadOf(box, u),
      balance: balanceOf(p),
      mails: encodeMails(mine),
      atts: encodeAtts(mine),
      people: encodePeople(server, p),
      inv: encodeInv(p),
      msg: Mail.esc(msg || ''),
      sentOk: (extra && extra.sentOk) ? 1 : 0,
      adminOk: (extra && extra.adminOk) ? 1 : 0,
      pending: outboxCount(server, u),
      isOp: opFlag ? 1 : 0,
      adminCount: opFlag ? targets.length : 0,
      adminOnline: opFlag ? onlineN : 0,
      adminList: opFlag ? encodeTargets(targets) : '',
      now: nowMs()
    }
    try {
      p.sendData(CH.STATE, data)
    } catch (e) {
      console.error('[우편함] 상태 전송 실패 → ' + e)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 우편함 열기 · 읽음
  // ══════════════════════════════════════════════════════════════
  function openFor(server, p, msg, kind) {
    if (!p) return
    rememberPlayer(server, p)
    cleanup(server, false)
    var res = deliverOutbox(server, p)
    var extra = {}
    if (kind) extra.kind = String(kind)
    if (res.given > 0 || res.money > 0) {
      sendStateTo(server, p, msg || ('[우편함] 남아 있던 첨부를 받았습니다. (아이템 ' + res.given + '칸' +
        (res.money > 0 ? ' · ' + Mail.fmtMoney(res.money) + '원' : '') + ')'), extra)
      return
    }
    sendStateTo(server, p, msg || '', extra)
  }

  function markRead(server, p, mailId) {
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return false
    if (String(m.toUuid) !== uuidOf(p)) return false
    if (m.read) return false
    m.read = true
    saveBox(server, box)
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 발송
  // ══════════════════════════════════════════════════════════════
  function cleanSlots(slots) {
    var out = []
    var seen = {}
    var i
    if (!slots) return out
    for (i = 0; i < slots.length; i++) {
      var n = Math.floor(Number(slots[i]))
      if (!(n >= 0)) continue
      if (seen[n]) continue
      seen[n] = 1
      out.push(n)
      if (out.length >= CFG.MAX_ATTACH) break
    }
    return out
  }

  function returnItems(p, items) {
    var dropped = 0
    var failed = 0
    var i
    for (i = 0; i < items.length; i++) {
      var r = giveRec(p, items[i])
      if (r === 'drop') dropped++
      if (r === 'fail') failed++
    }
    return { dropped: dropped, failed: failed }
  }

  // 보낸 사람의 가방 → 편지.  하나라도 실패하면 전부 되돌린다.
  function sendMail(server, p, toName, title, body, slots, money) {
    if (!p || !server) return { ok: false, why: '보낼 수 없습니다.' }
    var t = Mail.trimStr(Mail.oneLine(title))
    if (!t) return { ok: false, why: '제목을 적어 주세요.' }
    if (t.length > CFG.MAX_TITLE) return { ok: false, why: '제목은 ' + CFG.MAX_TITLE + '자까지입니다.' }
    var b = String(body === undefined || body === null ? '' : body)
    if (b.length > CFG.MAX_BODY) b = b.substring(0, CFG.MAX_BODY)
    var amt = Math.max(0, Math.min(CFG.MAX_MONEY, Math.floor(Mail.numOf(money, 0))))
    var rc = findRecipient(server, toName)
    if (!rc) return { ok: false, why: '받는 사람 "' + Mail.trimStr(Mail.oneLine(toName)) + '" 을(를) 찾지 못했습니다.' }
    if (String(rc.uuid) === uuidOf(p)) return { ok: false, why: '자기 자신에게는 보낼 수 없습니다.' }

    var box = loadBox(server)
    if (mailsFor(box, rc.uuid).length >= CFG.MAX_BOX) {
      return { ok: false, why: rc.name + ' 님의 우편함이 가득 찼습니다. (최대 ' + CFG.MAX_BOX + '통)' }
    }

    var picks = cleanSlots(slots)
    var recs = []
    var i
    for (i = 0; i < picks.length; i++) {
      var st = stackAt(invOf(p), picks[i])
      if (!st) return { ok: false, why: '첨부 ' + (i + 1) + '번째 칸에 아이템이 없습니다. 다시 골라 주세요.' }
      var rec = Mail.itemRec(st)
      if (!rec) return { ok: false, why: '첨부할 수 없는 아이템입니다.' }
      recs.push(rec)
    }
    if (recs.length === 0 && amt <= 0 && !b) {
      return { ok: false, why: '내용이나 첨부를 하나는 넣어 주세요.' }
    }

    var bal = balanceOf(p)
    if (amt > 0) {
      if (bal < 0) return { ok: false, why: '계좌를 찾지 못해 송금할 수 없습니다.' }
      if (bal < amt) return { ok: false, why: '잔액이 부족합니다. (보유 ' + Mail.fmtMoney(bal) + '원)' }
    }

    // ── ① 보내는 중 표시를 먼저 남긴다 (여기서 서버가 꺼져도 아이템·돈은 돌아온다) ──
    var hid = newHoldId()
    holdWrite(server, hid, uuidOf(p), playerName(p), recs, amt)

    // ── ② 가방에서 꺼낸다 ─────────────────────────────────────
    var taken = []
    var failWhy = ''
    for (i = 0; i < picks.length; i++) {
      var rec2 = takeSlot(p, picks[i])
      if (!rec2) { failWhy = '가방에서 아이템을 꺼내지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; break }
      taken.push(rec2)
    }
    if (failWhy) {
      returnItems(p, taken)
      holdClear(server, hid)
      return { ok: false, why: failWhy }
    }

    // ── ③ 돈 (저널) ─────────────────────────────────────────
    if (amt > 0 && !deductMoney(p, amt)) {
      returnItems(p, taken)
      holdClear(server, hid)
      return { ok: false, why: '송금 처리에 실패했습니다. 아이템·금액은 그대로입니다.' }
    }

    // ── ④ 편지 넣기 ─────────────────────────────────────────
    var id = nextMailId(box)
    var m = newMailRec()
    m.id = id
    m.hid = hid
    m.toUuid = String(rc.uuid)
    m.toName = String(rc.name)
    m.fromUuid = uuidOf(p)
    m.fromName = playerName(p)
    m.sentAt = nowMs()
    m.read = false
    m.claimed = false
    m.title = t
    m.body = b
    m.money = amt
    for (i = 0; i < taken.length; i++) {
      var it = taken[i]
      it.idx = i
      m.items.push(it)
    }
    box.mails.push(m)
    box.byId[m.id] = m
    if (!saveBox(server, box)) {
      // 저장 실패 — 편지를 되돌리고 아이템·돈을 돌려준다
      var idx = box.mails.length - 1
      if (idx >= 0 && box.mails[idx] === m) box.mails.splice(idx, 1)
      delete box.byId[m.id]
      returnItems(p, taken)
      if (amt > 0) depositMoney(p, amt)
      holdClear(server, hid)
      return { ok: false, why: '우편함 저장에 실패했습니다. 아이템·금액은 그대로입니다.' }
    }

    // ── ⑤ 완료 ──────────────────────────────────────────────
    holdClear(server, hid)

    var target = playerByUuid(server, rc.uuid)
    if (target) {
      var notice = clickLine([
        { text: '[우편함] ', color: 'GOLD' },
        { text: playerName(p) + ' 님에게서 편지가 도착했습니다. ', color: 'WHITE' },
        { text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' }
      ])
      if (notice) {
        try { target.tell(notice) } catch (eN) {}
      }
      try { target.sendData(CH.NEWS, { from: Mail.esc(playerName(p)) }) } catch (eNS) {}
    }
    console.info('[우편함] 발송 ' + playerName(p) + ' → ' + rc.name + ' (' + id + ', ' + taken.length + '칸, ' + Mail.fmtMoney(amt) + '원)')
    return { ok: true, id: id, toName: rc.name, online: rc.online, items: taken.length, money: amt }
  }

  // 다른 스크립트에서 부르는 발송 (가방 대신 스택 목록을 넘긴다)
  function sendStacks(server, toUuid, toName, title, body, stacks, money, hidIn, fromLabel) {
    var t = Mail.trimStr(Mail.oneLine(title))
    if (!t) t = '알림'
    var b = String(body === undefined || body === null ? '' : body)
    if (b.length > CFG.MAX_BODY) b = b.substring(0, CFG.MAX_BODY)
    var amt = Math.max(0, Math.min(CFG.MAX_MONEY, Math.floor(Mail.numOf(money, 0))))
    var box = loadBox(server)
    if (String(toUuid) && mailsFor(box, toUuid).length >= CFG.MAX_BOX) return { ok: false, why: '우편함이 가득 찼습니다.' }
    var id = nextMailId(box)
    var m = newMailRec()
    m.id = id
    m.hid = String(hidIn || '')
    m.toUuid = String(toUuid || '')
    m.toName = String(toName || '')
    m.fromUuid = 'system'
    m.fromName = String(fromLabel || '서버')
    m.sentAt = nowMs()
    m.read = false
    m.claimed = false
    m.title = t
    m.body = b
    m.money = amt
    var i
    var n = 0
    if (stacks) {
      for (i = 0; i < stacks.length && n < CFG.MAX_ATTACH; i++) {
        var rec = Mail.itemRec(stacks[i])
        if (!rec) continue
        rec.idx = n
        m.items.push(rec)
        n++
      }
    }
    box.mails.push(m)
    box.byId[m.id] = m
    if (!saveBox(server, box)) return { ok: false, why: '저장 실패' }
    var p2 = playerByUuid(server, toUuid)
    if (p2) {
      try { p2.sendData(CH.NEWS, { from: Mail.esc(m.fromName) }) } catch (e) {}
      var line = clickLine([
        { text: '[우편함] ', color: 'GOLD' },
        { text: '새 우편이 도착했습니다. ', color: 'WHITE' },
        { text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' }
      ])
      if (line) { try { p2.tell(line) } catch (e2) {} }
    }
    return { ok: true, id: id, items: n }
  }

  // 시스템 우편 (OP 전체발송·전체지급·다른 스크립트 보상)
  function sendSystem(server, toUuid, toName, title, body, stacks, money) {
    return sendStacks(server, toUuid, toName, title, body, stacks, money, '', '서버')
  }

  // ══════════════════════════════════════════════════════════════
  // 9-b. (OP 전용) 관리 전체 선물 발송
  //   · 서버 전체(온라인 + 과거 접속한 오프라인)에게 한 번에 우편을 넣는다.
  //   · 첨부 아이템은 관리자 가방에서 "복제"해서 나눠 준다 — 가방 차감 없음.
  //   · 동봉 금액은 계좌에서 빼지 않고 서버가 지급한다 — 계좌 차감 없음.
  //   · 권한은 서버에서 다시 확인한다(클라이언트 값을 믿지 않는다).
  // ══════════════════════════════════════════════════════════════
  function cloneRec(rec, idx) {
    return {
      idx: idx,
      id: String(rec.id),
      count: Math.max(1, Math.floor(Mail.numOf(rec.count, 1))),
      comps: String(rec.comps === undefined || rec.comps === null ? '' : rec.comps),
      name: String(rec.name || rec.id),
      grade: String(rec.grade === undefined || rec.grade === null ? '' : rec.grade),
      enh: Math.floor(Mail.numOf(rec.enh, 0)),
      key: String(rec.id) + '\u0001' + Mail.compsKey(rec.comps)
    }
  }

  function adminSend(server, p, fromLabel, title, body, slots, money, whoRaw) {
    if (!server || !p) return { ok: false, why: '보낼 수 없습니다.' }
    if (!sourceIsOp(p) || !isOp(p)) return { ok: false, why: '관리자(OP) 전용입니다.' }
    var t = Mail.trimStr(Mail.oneLine(title))
    if (!t) return { ok: false, why: '제목을 적어 주세요.' }
    if (t.length > CFG.MAX_TITLE) return { ok: false, why: '제목은 ' + CFG.MAX_TITLE + '자까지입니다.' }
    var b = String(body === undefined || body === null ? '' : body)
    if (b.length > CFG.MAX_BODY) b = b.substring(0, CFG.MAX_BODY)
    var amt = Math.max(0, Math.min(CFG.MAX_MONEY, Math.floor(Mail.numOf(money, 0))))
    var label = Mail.trimStr(Mail.oneLine(fromLabel))
    if (!label) label = '서버'
    if (label.length > CFG.NAME_MAX) label = label.substring(0, CFG.NAME_MAX)

    // 가방에서 고른 칸의 아이템을 "읽기만" 한다 (꺼내지 않는다 → 차감 없음)
    var picks = cleanSlots(slots)
    var recs = []
    var i
    var k
    for (i = 0; i < picks.length; i++) {
      var st = stackAt(invOf(p), picks[i])
      if (!st) return { ok: false, why: '선물 ' + (i + 1) + '번째 칸에 아이템이 없습니다. 다시 골라 주세요.' }
      var rec = Mail.itemRec(st)
      if (!rec) return { ok: false, why: '선물로 넣을 수 없는 아이템입니다.' }
      recs.push(rec)
    }

    var targets = allTargets(server)
    if (targets.length === 0) return { ok: false, why: '보낼 대상이 없습니다.' }
    // 고른 사람만 보내기 — 클라이언트가 보낸 UUID 는 서버 명단과 대조해서 유효한 대상만 남긴다
    var pick = Mail.parsePicks(whoRaw)
    var chosen = null
    if (pick.all) {
      chosen = targets
    } else {
      if (pick.ids.length === 0) return { ok: false, why: '받는 사람을 한 명 이상 골라 주세요.' }
      var byUuid = {}
      for (i = 0; i < targets.length; i++) byUuid[String(targets[i].uuid)] = targets[i]
      chosen = []
      for (i = 0; i < pick.ids.length; i++) {
        var one = byUuid[String(pick.ids[i])]
        if (one) chosen.push(one)
      }
      if (chosen.length === 0) {
        return { ok: false, why: '고른 받는 사람을 명단에서 찾지 못했습니다. 명단을 새로 받은 뒤 다시 골라 주세요.' }
      }
    }
    var box = loadBox(server)
    var sentList = []
    var skipped = 0
    var stamp = nowMs()
    for (i = 0; i < chosen.length; i++) {
      var tg = chosen[i]
      if (!tg.uuid) continue
      if (mailsFor(box, tg.uuid).length >= CFG.MAX_BOX) { skipped++; continue }
      var id = nextMailId(box)
      var m = newMailRec()
      m.id = id
      m.hid = ''
      m.toUuid = String(tg.uuid)
      m.toName = String(tg.name)
      m.fromUuid = 'admin'
      m.fromName = label
      m.sentAt = stamp
      m.read = false
      m.claimed = false
      m.title = t
      m.body = b
      m.money = amt
      for (k = 0; k < recs.length && k < CFG.MAX_ATTACH; k++) {
        m.items.push(cloneRec(recs[k], k))
      }
      box.mails.push(m)
      box.byId[m.id] = m
      sentList.push({ uuid: tg.uuid, name: tg.name, online: tg.online })
    }
    if (sentList.length === 0) {
      return { ok: false, why: (pick.all ? '모든 플레이어' : '고른 사람들의') + ' 우편함이 가득 차 보내지 못했습니다.' }
    }
    // 가방·계좌에서 아무것도 빠지지 않았으므로 저장이 실패하면 이번 편지는 통째로 버린다
    if (!saveBox(server, box)) {
      return { ok: false, why: '우편함 저장에 실패했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }

    // 접속 중인 유저에게 즉시 알림 (소리 + 채팅 + 클릭 명령)
    for (i = 0; i < sentList.length; i++) {
      var target = playerByUuid(server, sentList[i].uuid)
      if (!target) continue
      try { target.sendData(CH.NEWS, { from: Mail.esc(label) }) } catch (eN) {}
      var line = clickLine([
        { text: '[우편함] ', color: 'GOLD' },
        { text: label + ' 선물 우편이 도착했습니다. ', color: 'WHITE' },
        { text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' }
      ])
      if (line) { try { target.tell(line) } catch (eT) {} }
    }
    var why = (pick.all ? '전체 발송 완료' : '선택 발송 완료') + ' — ' + sentList.length + '명에게 보냈습니다.'
    if (skipped > 0) why = why + ' (우편함 가득 ' + skipped + '명 건너뜀)'
    console.info('[우편함] 관리 ' + (pick.all ? '전체' : '선택') + '발송 "' + t + '" → ' + sentList.length + '명 (' + label + ', ' +
      recs.length + '칸, ' + Mail.fmtMoney(amt) + '원, ' + playerName(p) + ')')
    return { ok: true, why: why, sent: sentList.length, skipped: skipped, items: recs.length, money: amt }
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 수령 · 삭제
  // ══════════════════════════════════════════════════════════════
  function describeAttach(items, money) {
    var parts = []
    if (items && items.length > 0) {
      var first = items[0]
      if (items.length === 1) parts.push(String(first.name) + ' x' + first.count)
      else parts.push(String(first.name) + ' 외 ' + (items.length - 1) + '종')
    }
    var mny = Math.floor(Mail.numOf(money, 0))
    if (mny > 0) parts.push(Mail.fmtMoney(mny) + '원')
    if (parts.length === 0) return '없음'
    return parts.join(' + ')
  }

  function claimOne(server, p, mailId) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return { ok: false, why: '우편을 찾지 못했습니다. (이미 삭제되었을 수 있습니다)' }
    if (String(m.toUuid) !== u) return { ok: false, why: '내 우편이 아닙니다.' }
    if (m.claimed) return { ok: false, why: '이미 수령한 우편입니다.' }
    var money = Math.max(0, Math.floor(Mail.numOf(m.money, 0)))
    if (m.items.length === 0 && money === 0) {
      m.claimed = true
      m.read = true
      saveBox(server, box)
      return { ok: true, empty: true, why: '첨부가 없는 편지입니다.' }
    }
    if (!canFit(p, m.items)) {
      return { ok: false, why: '가방 공간이 부족합니다. 칸을 비우고 다시 시도해 주세요.' }
    }

    // ① 넘겨줄 목록을 먼저 저장 (여기서 꺼져도 다음 접속 때 준다)
    var beforeOut = outboxLines(server).length
    if (!pushOutbox(server, u, m.toName, m.items, money)) {
      return { ok: false, why: '수령 기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }
    // ② 편지 잠금 (같은 편지를 두 번 받을 수 없게)
    var items = m.items
    m.items = []
    m.money = 0
    m.claimed = true
    m.read = true
    if (!saveBox(server, box)) {
      // 저장 실패 → 편지를 되돌린다 (넘겨줄 목록도 이번에 붙인 줄만 지운다)
      m.items = items
      m.money = money
      m.claimed = false
      var lines2 = outboxLines(server)
      var keep2 = []
      for (var q = 0; q < beforeOut && q < lines2.length; q++) keep2.push(lines2[q])
      saveOutboxLines(server, keep2)
      return { ok: false, why: '수령 기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }
    // ③ 실제 지급
    var res = deliverOutbox(server, p)
    var summary = describeAttach(items, money)
    var why = '첨부를 받았습니다 — ' + summary
    if (res.dropped > 0) why = why + ' (가방이 가득 차 ' + res.dropped + '칸은 발밑에 떨어뜨렸습니다)'
    if (res.failed > 0) why = why + ' (일부를 받지 못했습니다. 다시 열면 이어서 받습니다)'
    return { ok: true, why: why, given: res.given, money: money, dropped: res.dropped, failed: res.failed }
  }

  function claimAll(server, p) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    var box = loadBox(server)
    var mine = mailsFor(box, u)
    var targets = []
    var all = []
    var i
    var k
    for (i = 0; i < mine.length; i++) {
      var m = mine[i]
      if (m.claimed) continue
      if (m.items.length === 0 && Math.floor(Mail.numOf(m.money, 0)) === 0) {
        targets.push(m)
        continue
      }
      targets.push(m)
      for (k = 0; k < m.items.length; k++) all.push(m.items[k])
    }
    if (targets.length === 0) return { ok: false, why: '받을 첨부가 없습니다.' }
    if (all.length > 0 && !canFit(p, all)) {
      return { ok: false, why: '가방 공간이 부족해 모두 받기를 보류했습니다. 칸을 비우고 다시 시도해 주세요.' }
    }
    var given = 0
    var dropped = 0
    var money = 0
    var done = 0
    var failed = 0
    var sub = null
    for (i = 0; i < targets.length; i++) {
      sub = claimOne(server, p, targets[i].id)
      if (sub && sub.ok) {
        done++
        given += Math.floor(Mail.numOf(sub.given, 0))
        dropped += Math.floor(Mail.numOf(sub.dropped, 0))
        money += Math.floor(Mail.numOf(sub.money, 0))
        if (sub.failed > 0) failed += sub.failed
      } else {
        failed++
      }
    }
    if (done === 0) {
      return { ok: false, why: '받지 못했습니다. 가방 공간을 확인하고 다시 시도해 주세요.' }
    }
    var why = done + '통의 첨부를 받았습니다 — 아이템 ' + given + '칸' +
      (money > 0 ? ' · ' + Mail.fmtMoney(money) + '원' : '')
    if (dropped > 0) why = why + ' (가방이 가득 차 ' + dropped + '칸은 발밑에)'
    if (failed > 0) why = why + ' (' + failed + '통은 받지 못했습니다)'
    return { ok: true, why: why, done: done, given: given, money: money }
  }

  function deleteMail(server, p, mailId, confirm) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return { ok: false, why: '우편을 찾지 못했습니다.' }
    if (String(m.toUuid) !== u) return { ok: false, why: '내 우편이 아닙니다.' }
    if (!m.claimed && hasAttach(m) && !confirm) {
      return { ok: false, armed: true, why: '미수령 첨부가 있습니다. 한 번 더 누르면 함께 삭제됩니다.' }
    }
    var i
    for (i = 0; i < box.mails.length; i++) {
      if (box.mails[i] === m) {
        box.mails.splice(i, 1)
        break
      }
    }
    delete box.byId[m.id]
    saveBox(server, box)
    return { ok: true, why: '우편을 삭제했습니다.' }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 보관 기간 정리 — 수령을 마친 우편만 지운다 (첨부는 건드리지 않는다)
  // ══════════════════════════════════════════════════════════════
  var lastClean = 0

  function cleanup(server, force) {
    if (!server) return 0
    var now = nowMs()
    if (!force && lastClean && (now - lastClean) < CFG.CLEAN_MS) return 0
    lastClean = now
    var box = loadBox(server)
    var keep = []
    var removed = 0
    var limit = CFG.KEEP_DAYS * 86400000
    var i
    for (i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      if (m.claimed && (now - Math.floor(Mail.numOf(m.sentAt, 0))) > limit) {
        removed++
        continue
      }
      keep.push(m)
    }
    if (removed === 0) return 0
    box.mails = keep
    box.byId = {}
    for (i = 0; i < keep.length; i++) box.byId[keep[i].id] = keep[i]
    saveBox(server, box)
    console.info('[우편함] 보관 기간(' + CFG.KEEP_DAYS + '일)이 지난 우편 ' + removed + '통을 정리했습니다.')
    return removed
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 접속 알림
  // ══════════════════════════════════════════════════════════════
  function notifyUnread(server, p) {
    if (!p) return
    var box = loadBox(server)
    var u = uuidOf(p)
    var unread = unreadOf(box, u)
    var pending = outboxCount(server, u)
    if (unread <= 0 && pending <= 0) return
    var parts = []
    if (unread > 0) {
      parts.push({ text: '[우편함] ', color: 'GOLD' })
      parts.push({ text: '읽지 않은 우편 ' + unread + '통이 있습니다! ', color: 'WHITE' })
      parts.push({ text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' })
    } else {
      parts.push({ text: '[우편함] ', color: 'GOLD' })
      parts.push({ text: '아직 받지 않은 첨부가 있습니다. ', color: 'WHITE' })
      parts.push({ text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' })
    }
    var line = clickLine(parts)
    if (line) {
      try { p.tell(line) } catch (e) {}
    } else {
      tell(p, '[우편함] ' + (unread > 0 ? ('읽지 않은 우편 ' + unread + '통이 있습니다! (/우편함)') : '아직 받지 않은 첨부가 있습니다. (/우편함)'))
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 명령어
  // ══════════════════════════════════════════════════════════════
  function strArg(event, name) {
    var arg = null
    try {
      if (event.arguments && event.arguments.STRING && typeof event.arguments.STRING.create === 'function') {
        arg = event.arguments.STRING.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = event.arguments.createString(name) } catch (e2) { arg = null }
    }
    if (!arg) {
      try { arg = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType').string() } catch (e3) { arg = null }
    }
    return arg
  }

  function greedyArg(event) {
    var arg = null
    try {
      if (event.arguments && event.arguments.GREEDY_STRING && typeof event.arguments.GREEDY_STRING.create === 'function') {
        arg = event.arguments.GREEDY_STRING.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType').greedyString() } catch (e2) { arg = null }
    }
    if (!arg) arg = strArg(event, '내용')
    return arg
  }

  function intArg(event, min) {
    var arg = null
    try {
      if (event.arguments && event.arguments.INTEGER && typeof event.arguments.INTEGER.create === 'function') {
        arg = event.arguments.INTEGER.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = Java.loadClass('net.minecraft.commands.arguments.IntegerArgumentType').integer(min) } catch (e2) { arg = null }
    }
    return arg
  }

  function cmdArg(ctx, name) {
    try { return String(ctx.getArgument(name)) } catch (e) { return '' }
  }

  function cmdArgInt(ctx, name, defVal) {
    try { return Math.floor(Number(ctx.getArgument(name))) } catch (e) { return defVal }
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    if (!Commands) {
      console.error('[우편함] 명령어 등록기를 찾지 못했습니다.')
      return
    }

    function cmdOpen(ctx) {
      var p = ctx.source.player
      if (!p) {
        tell(ctx.source, '[우편함] 인게임에서만 열 수 있습니다.')
        return 0
      }
      safe('open', function () { openFor(ctx.source.server, p, '') })
      return 1
    }

    function cmdAdmin(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var box = loadBox(ctx.source.server)
      var people = readPeople(ctx.source.server)
      var unclaimed = 0
      var i
      for (i = 0; i < box.mails.length; i++) if (!box.mails[i].claimed) unclaimed++
      tell(p, '[우편함 관리] 편지 ' + box.mails.length + '통 (미수령 ' + unclaimed + '통) · 아는 플레이어 ' + people.length + '명')
      tell(p, '[우편함 관리] 넘겨줄 목록 ' + outboxLines(ctx.source.server).length + '줄 · 발송 중 표시 ' + holdLines(ctx.source.server).length + '줄')
      var n = cleanup(ctx.source.server, true)
      tell(p, '[우편함 관리] 보관 기간 지난 우편 정리: ' + n + '통')
      var h = recoverHold(ctx.source.server)
      if (h > 0) tell(p, '[우편함 관리] 발송 도중 끊긴 우편 ' + h + '건을 보낸 사람에게 돌려줄 목록에 넣었습니다.')
      tell(p, '[우편함 관리] 사용법 — /우편함 전체발송 <제목> <내용> · /우편함 전체지급 <아이템ID> <수량> [제목]')
      // 관리 발송 UI 열기 (상태 패킷 kind='admin' → 클라이언트가 관리 탭으로 연다)
      openFor(ctx.source.server, p, '', 'admin')
      return 1
    }

    function cmdBroadcast(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var title = Mail.trimStr(cmdArg(ctx, '제목'))
      var body = String(cmdArg(ctx, '내용'))
      if (!title) {
        tell(p, '[우편함] 제목을 적어 주세요.')
        return 0
      }
      var server = ctx.source.server
      var list = allTargets(server)
      var sent = 0
      var skipped = 0
      var i
      for (i = 0; i < list.length; i++) {
        var res = sendSystem(server, list[i].uuid, list[i].name, title, body, null, 0)
        if (res && res.ok) sent++
        else skipped++
      }
      tell(p, '[우편함] 전체발송 — ' + sent + '명에게 보냈습니다.' + (skipped > 0 ? (' (' + skipped + '명은 우편함이 가득 차 건너뜀)') : ''))
      console.info('[우편함] 전체발송 "' + title + '" → ' + sent + '명 (' + playerName(p) + ')')
      return 1
    }

    function cmdGive(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var itemId = Mail.trimStr(cmdArg(ctx, '아이템'))
      var count = Math.max(1, Math.min(64, cmdArgInt(ctx, '수량', 1)))
      var title = Mail.trimStr(cmdArg(ctx, '제목'))
      if (!title) title = '운영자 선물'
      if (!itemId) {
        tell(p, '[우편함] 아이템 ID를 적어 주세요. (예: minecraft:diamond)')
        return 0
      }
      var st = Mail.makeStack(itemId, count, '')
      if (!st) {
        tell(p, '[우편함] "' + itemId + '" 아이템을 찾지 못했습니다.')
        return 0
      }
      var stacks = [st]
      var server = ctx.source.server
      var list = allTargets(server)
      var sent = 0
      var i
      for (i = 0; i < list.length; i++) {
        var res = sendSystem(server, list[i].uuid, list[i].name, title, itemId + ' x' + count + ' 지급', stacks, 0)
        if (res && res.ok) sent++
      }
      tell(p, '[우편함] 전체지급 — ' + itemId + ' x' + count + ' 을(를) ' + sent + '명에게 보냈습니다.')
      return 1
    }

    var root = Commands.literal('우편함').executes(cmdOpen)
    var admin = Commands.literal('관리').executes(cmdAdmin)
    root = root.then(admin)

    var broad = Commands.literal('전체발송')
    var titleArg = strArg(event, '제목')
    var bodyArg = greedyArg(event)
    if (titleArg && bodyArg) {
      try {
        broad = broad.then(Commands.argument('제목', titleArg)
          .then(Commands.argument('내용', bodyArg).executes(cmdBroadcast)))
      } catch (eB) {
        console.error('[우편함] 전체발송 인자를 붙이지 못했습니다: ' + eB)
      }
    }
    root = root.then(broad)

    var give = Commands.literal('전체지급')
    var itemArg = strArg(event, '아이템')
    var cntArg = intArg(event, 1)
    if (itemArg && cntArg) {
      try {
        var withCount = Commands.argument('수량', cntArg).executes(cmdGive)
        try {
          var titleArg2 = strArg(event, '제목')
          if (titleArg2) withCount = withCount.then(Commands.argument('제목', titleArg2).executes(cmdGive))
        } catch (eT2) {}
        give = give.then(Commands.argument('아이템', itemArg).then(withCount))
      } catch (eG) {
        console.error('[우편함] 전체지급 인자를 붙이지 못했습니다: ' + eG)
      }
    }
    root = root.then(give)

    event.register(root)

    // /우편 — 같은 동작 (짧은 이름)
    var short = Commands.literal('우편').executes(cmdOpen)
    event.register(short)
  })

  // ══════════════════════════════════════════════════════════════
  // 14. 클라이언트 요청
  // ══════════════════════════════════════════════════════════════
  function parseSlots(rawSlots) {
    var slots = []
    var raw = String(rawSlots || '')
    if (!raw) return slots
    var parts = raw.split(',')
    var i
    for (i = 0; i < parts.length; i++) {
      var n = Math.floor(Mail.numOf(parts[i], -1))
      if (n >= 0) slots.push(n)
    }
    return slots
  }

  NetworkEvents.dataReceived(CH.ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p) return
    var data = event.data
    var act = String(nbtStr(data, 'act') || '')
    if (!act) return
    if (act === ACT.OPEN || act === ACT.REFRESH) {
      openFor(server, p, '')
      return
    }
    if (act === ACT.ADMIN_OPEN) {
      // OP가 아니면 즉시 차단 — 관리 상태·대상 명단을 보내지 않는다
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      openFor(server, p, '', 'admin')
      return
    }
    if (act === ACT.ADMIN_SEND) {
      // 클라이언트 버튼을 믿지 않고 서버에서 다시 OP(권한 2)를 확인한다
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      var resAdmin = adminSend(
        server, p,
        nbtStr(data, 'from'),
        nbtStr(data, 'title'),
        nbtStr(data, 'body'),
        parseSlots(nbtStr(data, 'slots')),
        nbtNum(data, 'money', 0),
        nbtStr(data, 'targets')
      )
      var adminExtra = { kind: 'admin', adminOk: !!(resAdmin && resAdmin.ok) }
      var adminMsg = resAdmin && resAdmin.why ? resAdmin.why : ''
      sendStateTo(server, p, adminMsg, adminExtra)
      return
    }
    if (act === ACT.READ) {
      markRead(server, p, nbtStr(data, 'mailId'))
      sendStateTo(server, p, '', null)
      return
    }
    if (act === ACT.CLAIM) {
      var res = claimOne(server, p, nbtStr(data, 'mailId'))
      sendStateTo(server, p, res && res.why ? res.why : '', null)
      return
    }
    if (act === ACT.CLAIM_ALL) {
      var resAll = claimAll(server, p)
      sendStateTo(server, p, resAll && resAll.why ? resAll.why : '', null)
      return
    }
    if (act === ACT.DELETE) {
      var resDel = deleteMail(server, p, nbtStr(data, 'mailId'), nbtBool(data, 'confirm'))
      sendStateTo(server, p, resDel && resDel.why ? resDel.why : '', null)
      return
    }
    if (act === ACT.SEND) {
      var resSend = sendMail(
        server, p,
        nbtStr(data, 'to'),
        nbtStr(data, 'title'),
        nbtStr(data, 'body'),
        parseSlots(nbtStr(data, 'slots')),
        nbtNum(data, 'money', 0)
      )
      var extra = { sentOk: !!(resSend && resSend.ok) }
      var msg = resSend && resSend.why ? resSend.why : ''
      if (resSend && resSend.ok) {
        msg = resSend.toName + ' 님에게 우편을 보냈습니다. (수수료 ' + Mail.fmtMoney(CFG.FEE) + '원)'
      }
      sendStateTo(server, p, msg, extra)
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 15. 접속 · 시작 · 주기 점검
  // ══════════════════════════════════════════════════════════════
  PlayerEvents.loggedIn(event => safe('login', () => {
    var p = event.player
    var server = event.server
    if (!p || !server) return
    rememberPlayer(server, p)
    // 발송 도중 끊겨 남은 것이 있으면 먼저 돌려준다
    var res = deliverOutbox(server, p)
    if (res.given > 0 || res.money > 0) {
      tell(p, '[우편함] 남아 있던 첨부를 받았습니다. (아이템 ' + res.given + '칸' +
        (res.money > 0 ? (' · ' + Mail.fmtMoney(res.money) + '원') : '') + ')')
    }
    if (res.failed > 0) tell(p, '[우편함] 일부 첨부를 받지 못했습니다. 가방을 비우고 /우편함 을 열어 주세요.')
    notifyUnread(server, p)
  }))

  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    if (!server) return
    var h = recoverHold(server)
    cleanup(server, true)
    if (h > 0) console.info('[우편함] 재시작 후 발송 도중이던 우편 ' + h + '건을 복구했습니다.')
  }))

  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % CFG.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      cleanup(server, false)
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 16. 다른 스크립트에서 쓰는 공용 함수
  // ══════════════════════════════════════════════════════════════
  Mail.srv = {
    // 우편 보내기 (가방 대신 스택 목록) — fromLabel 로 보낸 사람 이름을 정할 수 있다
    sendTo: function (server, toUuid, toName, title, body, stacks, money, fromLabel) {
      return sendStacks(server, toUuid, toName, title, body, stacks, money, '', fromLabel)
    },
    // 시스템(서버) 이름으로 보내기
    sendSystem: sendSystem,
    // 플레이어가 직접 보내기 (인벤토리 칸 지정)
    send: sendMail,
    // 읽지 않은 우편 수
    unread: function (server, uuid) {
      return unreadOf(loadBox(server), uuid)
    },
    // 우편함 열기 (다른 스크립트에서 화면을 띄울 때)
    open: openFor,
    // 수령
    claim: claimOne,
    claimAll: claimAll,
    delete: deleteMail,
    // 보관 현황
    stats: function (server) {
      var box = loadBox(server)
      var unclaimed = 0
      var i
      for (i = 0; i < box.mails.length; i++) if (!box.mails[i].claimed) unclaimed++
      return { total: box.mails.length, unclaimed: unclaimed, outbox: outboxLines(server).length }
    },
    // 저장 키 (다른 스크립트가 참고만 하도록)
    KEYS: { BOX: KEY_BOX, OUT: KEY_OUT, HOLD: KEY_HOLD, PEOPLE: KEY_PEOPLE }
  }

  console.info('[우편함] Mail_Server_v1.js 준비 완료 (' + Mail.VERSION + ')')
})()
