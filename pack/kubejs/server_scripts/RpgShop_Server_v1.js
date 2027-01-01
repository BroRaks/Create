// kubejs/server_scripts/RpgShop_Server_v1.js
// 🏪 모험 상점 RS-A (통합 모험 상점) — 서버 (v2 · 2027-01-01)
//   필요: startup_scripts/RpgShop_Shared_v1.js · client_scripts/RpgShop_Client_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   모험/보스 월드 인벤토리 사이드 독의 「모험상점」 탭에서 여는 통합 모험 상점(136종 — 무기 24 · 방어구 100 · 잡화 12)의 거래를 처리한다.
//   생활 월드 상점(Shop_Server_v12.js)과 완전히 분리 — '원' 지갑(global.RaksWallet)만 같이 쓴다.
//
//   · 클라 → 서버  'rpgshop:req' {}                  상점 열기 요청 (탭 클릭) → 세션 생성 + rpgshop:open
//   · 클라 → 서버  'rpgshop:buy' { id, qty }
//   · 서버 검증   ① 상점 세션 ② 차원 kubejs:rrpg 또는 kubejs:rrpg_boss
//                 (2027-01-01 — 상인 NPC 3명 제거로 NPC 주변 12칸 거리 제한을 해제했다. 모험/보스 월드 어디서든 거래)
//                 ③ 그 상품이 통합 카탈로그 품목인지 ④ 수량(정수 1~10 · 무기·갑옷은 1) ⑤ 잔액
//                 ⑥ 지갑 차감(전후 델타 확인) ⑦ 인벤 지급(실제 늘어난 개수 확인)
//                 → 남으면 우편함(Mail.srv.sendOverflow) → 실패 시 회수 + 전액 환불
//   · 서버 → 클라  'rpgshop:open' { shop, balance, msg } · 'rpgshop:sync' { shop, balance, msg, ok }
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · cancel 은 try/catch 밖에서 · global 새 키 대입 없음.
(function () {
  'use strict'

  var CORE = null
  try { CORE = (typeof global !== 'undefined' && global) ? global.RpgShop : null } catch (e0) { CORE = null }
  if (!CORE) {
    console.error('[RRPG상점] kubejs/startup_scripts/RpgShop_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 \"재시작\"하세요.')
    return
  }
  var TAG = '[RRPG상점] '
  var DIM = String(CORE.DIM)
  var SHOP_KEY = String(CORE.SHOP_KEY || 'adventure')
  var CH = CORE.CH

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── NBT 읽기 ──────────────────────────────────────────────────
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e1) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') s = s.substring(1, s.length - 1)
    return s
  }
  function nbtNum(data, key) {
    if (!data) return 0
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e1) {}
    try { if (typeof data.getInt === 'function') return Number(data.getInt(key)) } catch (e2) {}
    try { var n = Number(data[key]); if (isFinite(n)) return n } catch (e3) {}
    return 0
  }

  // ── 플레이어 · 차원 · 서버 ────────────────────────────────────
  function uuidOf(p) {
    if (!p) return ''
    try { var u = p.uuid; if (u) return String(u) } catch (e1) {}
    try { var u2 = p.getUUID(); if (u2) return String(u2) } catch (e2) {}
    return ''
  }
  function nameOf(p) {
    if (!p) return ''
    try { return String(p.getName().getString()) } catch (e1) {}
    try { return String(p.username || '') } catch (e2) {}
    return ''
  }
  function serverOf(p) {
    if (!p) return null
    try { var s = p.server; if (s) return s } catch (e1) {}
    try { var s2 = p.getServer(); if (s2) return s2 } catch (e2) {}
    return null
  }
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function playerDimId(p) {
    if (!p) return ''
    var d = ''
    try { d = levelDimId(p.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(p.getLevel()) } catch (e2) {}
    if (d) return d
    try { d = String(p.dimension) } catch (e3) {}
    return d
  }
  // 모험(kubejs:rrpg) · 보스(kubejs:rrpg_boss) 월드만 — 생활 월드는 차단
  function isAdventureDim(p) {
    var d = playerDimId(p)
    try { if (typeof CORE.isAdventureDim === 'function') return !!CORE.isAdventureDim(d) } catch (e0) {}
    return d === DIM || d === 'kubejs:rrpg_boss'
  }

  // ── 지갑 (global.RaksWallet 공유) ─────────────────────────────
  function wallet() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }
  function balanceOf(server, uuid) {
    var W = wallet()
    if (!W || typeof W.getBalance !== 'function') return -1
    try {
      var n = Math.floor(Number(W.getBalance(server, uuid)))
      if (!isFinite(n) || n < 0) return -1
      return n
    } catch (e) { return -1 }
  }
  function deductMoney(server, uuid, amount) {
    var W = wallet()
    if (!W || typeof W.deduct !== 'function') return { ok: false, reason: 'no_wallet' }
    var before = balanceOf(server, uuid)
    var res = null
    try { res = W.deduct(server, uuid, amount) } catch (e) { res = null }
    if (!res || !res.ok) return { ok: false, reason: (res && res.reason) ? String(res.reason) : 'failed' }
    var after = balanceOf(server, uuid)
    if (before >= 0 && after >= 0 && (before - after) !== amount) {
      // 델타가 맞지 않으면 되돌린다 (부분/과다 차감 방지)
      try { W.deposit(server, uuid, before - after > 0 ? (before - after) : 0) } catch (e2) {}
      return { ok: false, reason: 'delta' }
    }
    return { ok: true, balance: after }
  }
  function refundMoney(server, uuid, amount) {
    var W = wallet()
    if (!W || typeof W.deposit !== 'function') return false
    try {
      var res = W.deposit(server, uuid, amount)
      return !!(res && res.ok)
    } catch (e) { return false }
  }

  // ── 인벤토리 지급 · 회수 ──────────────────────────────────────
  function countId(p, itemId) {
    var n = 0
    if (!p || !p.inventory) return 0
    try {
      for (var i = 0; i < 36; i++) {
        var st = p.inventory.getItem(i)
        if (!st) continue
        try { if (typeof st.isEmpty === 'function' && st.isEmpty()) continue } catch (e0) {}
        if (String(st.id) === String(itemId)) n += Number(st.count) || 0
      }
    } catch (e1) {}
    return n
  }
  function maxStackOf(id) {
    try {
      var probe = Item.of(String(id))
      if (probe) {
        var n = Number(probe.getMaxStackSize())
        if (n > 0) return n
      }
    } catch (e1) {}
    return 64
  }
  // 실제로 늘어난 개수를 돌려준다
  function giveItems(p, itemId, count) {
    var want = Math.floor(Number(count) || 0)
    if (want <= 0) return 0
    var before = countId(p, itemId)
    var ms = maxStackOf(itemId)
    if (!(ms > 0)) ms = 64
    var left = want
    var guard = 0
    while (left > 0 && guard < 200) {
      guard++
      var chunk = Math.min(left, ms)
      var stack = null
      try {
        stack = Item.of(String(itemId))
        if (stack && typeof stack.setCount === 'function') stack.setCount(chunk)
      } catch (e1) { stack = null }
      if (!stack) break
      try { if (typeof stack.isEmpty === 'function' && stack.isEmpty()) break } catch (e2) {}
      var haveNow = countId(p, itemId)
      try { p.inventory.add(stack) } catch (e3) {}
      var got = Math.max(0, countId(p, itemId) - haveNow)
      if (got <= 0) break
      left -= got
    }
    return Math.max(0, Math.min(want, countId(p, itemId) - before))
  }
  // 지급 롤백 — 방금 넣은 만큼만 회수
  function removeItems(p, itemId, count) {
    var want = Math.floor(Number(count) || 0)
    if (want <= 0) return 0
    var removed = 0
    try {
      for (var i = 0; i < 36 && removed < want; i++) {
        var st = p.inventory.getItem(i)
        if (!st) continue
        try { if (typeof st.isEmpty === 'function' && st.isEmpty()) continue } catch (e0) {}
        if (String(st.id) !== String(itemId)) continue
        var have = Number(st.count) || 0
        var take = Math.min(have, want - removed)
        if (take <= 0) continue
        try {
          if (typeof st.shrink === 'function') st.shrink(take)
          else if (typeof st.setCount === 'function') st.setCount(have - take)
        } catch (e1) {}
        removed += take
      }
    } catch (e2) {}
    return removed
  }

  // ── 우편함 초과분 발송 (Mail.srv.sendOverflow) ────────────────
  function sendOverflowMail(p, entry, count, idemKey) {
    var m = null
    try { m = (typeof global !== 'undefined' && global) ? global.Mail : null } catch (e0) { m = null }
    if (!m || !m.srv || typeof m.srv.sendOverflow !== 'function') {
      return { ok: false, why: '우편함 시스템을 찾지 못했습니다.' }
    }
    var server = serverOf(p)
    var uuid = uuidOf(p)
    if (!server) return { ok: false, why: '서버를 찾지 못했습니다.' }
    var rec = { id: String(entry.id), count: count, comps: '', name: String(entry.name), grade: '', enh: 0 }
    var res = null
    try {
      res = m.srv.sendOverflow(server, {
        toUuid: uuid, toName: nameOf(p), fromLabel: '모험 상점',
        title: '구매한 상품 (' + entry.name + ')',
        body: '인벤토리가 가득 차 우편함으로 보낸 구매 상품입니다.\n' + entry.name + ' ×' + count + '\n/우편함 에서 받아 주세요.',
        items: [rec], money: 0, idemKey: idemKey
      })
    } catch (e1) { res = null }
    if (!res) return { ok: false, why: '우편 발송 중 오류가 났습니다.' }
    return res
  }

  // ── 세션 · 속도 제한 · 같은 틱 중복 ───────────────────────────
  var SESSION = {}       // uuid → { shop, at }
  var RATE = {}          // uuid|bucket → ms
  var DUP = {}           // uuid|key → tick
  var REQ_N = 0

  function rateLimited(p, bucket, ms) {
    var uuid = uuidOf(p)
    var now = Date.now()
    var k = uuid + '|' + bucket
    var prev = Number(RATE[k] || 0)
    if (prev > 0 && now - prev < ms) return true
    RATE[k] = now
    REQ_N++
    if (REQ_N > 2000) {
      var kept = {}
      for (var key in RATE) {
        if (Object.prototype.hasOwnProperty.call(RATE, key) && now - Number(RATE[key]) < 60000) kept[key] = RATE[key]
      }
      RATE = kept
      REQ_N = 1
    }
    return false
  }
  function dupRequest(server, p, key) {
    var tick = 0
    try { tick = Math.floor(Number(server.tickCount)) } catch (e0) { tick = 0 }
    if (!(tick > 0)) tick = Math.floor(Date.now() / 50)
    var k = uuidOf(p) + '|' + String(key)
    var prev = DUP[k]
    DUP[k] = tick
    return prev === tick
  }

  function sendOpen(p, shopKey, msg) {
    var server = serverOf(p)
    var bal = server ? balanceOf(server, uuidOf(p)) : -1
    var payload = { shop: String(shopKey), balance: bal < 0 ? 0 : bal, msg: String(msg || '') }
    try { p.sendData(CH.OPEN, payload); return true } catch (e) { warnOnce('sendOpen', e); return false }
  }
  function sendSync(p, shopKey, msg, ok) {
    var server = serverOf(p)
    var bal = server ? balanceOf(server, uuidOf(p)) : -1
    var payload = { shop: String(shopKey || ''), balance: bal < 0 ? 0 : bal, msg: String(msg || ''), ok: ok ? 1 : 0 }
    try { p.sendData(CH.SYNC, payload); return true } catch (e) { warnOnce('sendSync', e); return false }
  }

  // ── 상점 열기 — 탭 클릭(rpgshop:req) 또는 외부 호출 ─────────────
  //   2027-01-01: 상인 NPC 3명 제거 · NPC 12칸 거리 제한 해제 — 모험/보스 월드면 어디서든 연다.
  function openShop(player, shopKey) {
    if (!player) return false
    var meta = CORE.shopOf(String(shopKey || SHOP_KEY))
    if (!meta) return false
    if (rateLimited(player, 'open', 300)) return true
    var uuid = uuidOf(player)
    if (!uuid) return false
    if (!isAdventureDim(player)) {
      SESSION[uuid] = null
      delete SESSION[uuid]
      sendSync(player, meta.key, '모험 차원에서만 이용할 수 있습니다.', false)
      return false
    }
    SESSION[uuid] = { shop: meta.key, at: Date.now() }
    return sendOpen(player, meta.key, '')
  }

  function parseQty(raw) {
    var n = Number(raw)
    if (!isFinite(n)) return 0
    if (n !== Math.floor(n)) return 0
    if (n < 1) return 0
    return n
  }

  // ── 구매 요청 처리 ────────────────────────────────────────────
  function handleBuy(player, server, data) {
    if (!player || !server) return
    var uuid = uuidOf(player)
    if (!uuid) return
    if (rateLimited(player, 'buy', 200)) return
    var itemId = nbtStr(data, 'id')
    var rawQty = nbtNum(data, 'qty')
    if (!itemId) { sendSync(player, '', '구매할 상품을 찾지 못했습니다.', false); return }
    if (dupRequest(server, player, itemId + ':' + rawQty)) return

    var sess = SESSION[uuid]
    if (!sess || !CORE.shopOf(sess.shop)) {
      sendSync(player, '', '상점을 다시 열어 주세요.', false)
      return
    }
    var shopKey = String(sess.shop)
    if (!CORE.shopOf(shopKey)) shopKey = SHOP_KEY

    // ② 차원 검증 — 모험(kubejs:rrpg) · 보스(kubejs:rrpg_boss) 월드에서만 (거리 제한 없음)
    if (!isAdventureDim(player)) {
      sendSync(player, shopKey, '모험 차원에서만 이용할 수 있습니다.', false)
      return
    }
    // ③ 그 상품이 통합 카탈로그 품목인지
    var entry = CORE.findItem(shopKey, itemId)
    if (!entry) {
      sendSync(player, shopKey, '이 상점에서 판매하지 않는 상품입니다.', false)
      return
    }
    // ④ 수량 검증
    var qty = parseQty(rawQty)
    var maxQty = Math.max(1, Math.floor(Number(entry.qtyMax) || 1))
    if (qty < 1 || qty > maxQty) {
      sendSync(player, shopKey, (maxQty <= 1 ? '이 상품은 1개씩만 구매할 수 있습니다.' : ('수량이 올바르지 않습니다. (1~' + maxQty + '개)')), false)
      return
    }
    var total = Math.floor(Number(entry.price) || 0) * qty
    if (!(total > 0) || !isFinite(total)) {
      sendSync(player, shopKey, '상품 가격이 올바르지 않습니다.', false)
      return
    }
    // ⑤ 잔액 검증
    var bal = balanceOf(server, uuid)
    if (bal < 0) {
      sendSync(player, shopKey, '지갑을 확인하지 못했습니다. (관리자에게 알려 주세요)', false)
      return
    }
    if (bal < total) {
      sendSync(player, shopKey, '잔액이 부족합니다. (필요: ' + CORE.won(total) + ' / 보유: ' + CORE.won(bal) + ')', false)
      return
    }
    // 지급 전 스택 생성 가능 확인
    try {
      var probe = Item.of(String(entry.id))
      if (!probe || (typeof probe.isEmpty === 'function' && probe.isEmpty())) {
        sendSync(player, shopKey, '이 상품을 지급할 수 없습니다. (관리자에게 알려 주세요)', false)
        return
      }
    } catch (eP) {
      sendSync(player, shopKey, '이 상품을 지급할 수 없습니다. (관리자에게 알려 주세요)', false)
      return
    }

    // ⑥ 지갑 차감
    var pay = deductMoney(server, uuid, total)
    if (!pay.ok) {
      sendSync(player, shopKey, '지갑 결제에 실패했습니다.', false)
      return
    }

    // ⑦ 인벤 지급 → 남으면 우편함 → 실패 시 회수 + 환불
    var added = giveItems(player, entry.id, qty)
    var overflow = Math.max(0, qty - added)
    var mailOk = true
    var mailWhy = ''
    if (overflow > 0) {
      var idem = 'rpgshop-buy:' + uuid + ':' + String(Date.now()) + ':' + String(entry.id) + ':' + String(overflow)
      var mailRes = sendOverflowMail(player, entry, overflow, idem)
      mailOk = !!(mailRes && mailRes.ok)
      if (!mailOk) mailWhy = (mailRes && mailRes.why) ? String(mailRes.why) : ''
    }
    if (!mailOk) {
      var taken = added > 0 ? removeItems(player, entry.id, added) : 0
      var refund = refundMoney(server, uuid, total)
      if (refund && taken >= added) {
        sendSync(player, shopKey, '우편함 저장에 실패해 구매를 취소했습니다.' + (mailWhy ? (' (' + mailWhy + ')') : ''), false)
      } else {
        sendSync(player, shopKey, '구매 취소 중 환불에 문제가 생겼습니다. 관리자에게 알려 주세요.', false)
      }
      return
    }

    var mailNote = overflow > 0 ? (' (인벤토리 초과분 ' + overflow + '개는 우편함으로 발송)') : ''
    var qtyText = qty > 1 ? (' ×' + qty) : ''
    sendSync(player, shopKey, '구매 완료! ' + entry.name + qtyText + ' (-' + CORE.won(total) + ')' + mailNote, true)
  }

  // ── 수신기 ────────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH.REQ, function (event) {
      try {
        var p0 = null
        try { p0 = event.player } catch (e0) { p0 = null }
        if (!p0) return
        openShop(p0, SHOP_KEY)
      } catch (errR) { warnOnce('req', errR) }
    })
  } catch (eRegReq) { console.error(TAG + CH.REQ + ' 수신기 등록 실패: ' + eRegReq) }

  try {
    NetworkEvents.dataReceived(CH.BUY, function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        var s = null
        try { s = event.server } catch (e1) { s = null }
        if (!s) s = serverOf(p)
        var d = null
        try { d = event.data } catch (e2) { d = null }
        handleBuy(p, s, d)
      } catch (err) { warnOnce('buy', err) }
    })
  } catch (eReg) { console.error(TAG + CH.BUY + ' 수신기 등록 실패: ' + eReg) }

  try {
    PlayerEvents.loggedOut(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        var u = uuidOf(p)
        if (u) { delete SESSION[u] }
      } catch (e1) {}
    })
  } catch (eRegOut) {}

  // ── QA · 다른 스크립트용 참조 ─────────────────────────────────
  CORE.srv = {
    openShop: openShop,
    handleBuy: handleBuy,
    sendOpen: sendOpen,
    sendSync: sendSync,
    isAdventureDim: isAdventureDim,
    balanceOf: balanceOf,
    giveItems: giveItems,
    removeItems: removeItems,
    countId: countId,
    parseQty: parseQty,
    SESSION: SESSION,
    resetState: function () {
      var k
      for (k in SESSION) { if (Object.prototype.hasOwnProperty.call(SESSION, k)) delete SESSION[k] }
      for (k in RATE) { if (Object.prototype.hasOwnProperty.call(RATE, k)) delete RATE[k] }
      for (k in DUP) { if (Object.prototype.hasOwnProperty.call(DUP, k)) delete DUP[k] }
    }
  }

  console.info(TAG + '로드 완료 — 통합 모험 상점 RS-A(무기 ' + CORE.catalogOf('weapon').length + '종 · 방어구 ' +
    CORE.catalogOf('armor').length + '종 · 잡화 ' + CORE.catalogOf('general').length +
    '종 · 총 ' + CORE.catalogOf('adventure').length + '종) · 모험/보스 차원 어디서든(거리 제한 해제) · 지갑·인벤·우편 초과분 검증')
})()
