// kubejs/server_scripts/Wallet_Server_v1.js
// 💰 자체 '원' 지갑 — 서버 구현 (v1 · 2026-12-23)
//
//   저장소: server.persistentData 문자열 'raks_wallet' (world persistentData)
//           한 줄 = "uuid|잔액" — UUID 는 소문자로 통일한다.
//   껍데기: startup_scripts/Wallet_Shared_v1.js 의 global['RaksWallet'].srv 를 채운다.
//
//   규칙
//     · 금액은 정수(원). 음수 불가 · 최대 MAX_BALANCE 로 클램프.
//     · 읽기(getBalance/getAll)는 persistentData 에서 매번 읽는다 —
//       서버가 여러 개인 테스트/월드 전환에서도 서로 섞이지 않는다.
//     · 쓰기(setBalance/deposit/deduct/transfer)는 맵을 한 번 읽어 고치고 한 번에 쓴다.
//       transfer 는 차감·입금을 한 번의 쓰기로 처리하므로 중간에 깨져도 반쪽만 반영되지 않는다.
//     · 잔액이 바뀌면 그 플레이어가 접속 중일 때 Life HUD/인벤토리 금액을 즉시 갱신한다
//       (global.LifeShared.pushMoneyBar — Life_Server_v6.js 가 채운다).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(() => {
  var W = global['RaksWallet']
  if (!W) {
    console.error("[Wallet] global['RaksWallet'] 이 없습니다 — kubejs/startup_scripts/Wallet_Shared_v1.js 를 넣고 게임을 \"재시작\"하세요.")
    return
  }
  var KEY = W.KEY
  var MAX_BALANCE = W.MAX_BALANCE

  // ── UUID 정규화 ────────────────────────────────────────────────
  function normUuid(uuid) {
    if (uuid === null || uuid === undefined) return ''
    var s = ''
    try { s = String(uuid) } catch (e) { return '' }
    s = s.replace(/^\s+|\s+$/g, '').toLowerCase()
    if (!s || s === '[object object]' || s === 'undefined' || s === 'null') return ''
    if (s.length > 64) return ''
    // 저장 구분자(|)와 줄바꿈은 키에 들어갈 수 없다
    if (s.indexOf('|') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0) return ''
    return s
  }

  // ── 금액 클램프 ────────────────────────────────────────────────
  // 유한한 정수로 floor → 0 미만은 0, MAX_BALANCE 초과는 MAX_BALANCE.
  function clampInt(v) {
    var n = Number(v)
    if (isNaN(n) || !isFinite(n)) return 0
    n = Math.floor(n)
    if (n < 0) return 0
    if (n > MAX_BALANCE) return MAX_BALANCE
    return n
  }

  // 양수 정수 금액만 유효. 아니면 -1.
  function parsePositive(v) {
    var n = Number(v)
    if (isNaN(n) || !isFinite(n)) return -1
    n = Math.floor(n)
    if (n <= 0) return -1
    return n
  }

  // ── 저장 읽기/쓰기 ─────────────────────────────────────────────
  function storageOf(server) {
    if (!server) return null
    try {
      var pd = server.persistentData
      if (pd) return pd
    } catch (e) {}
    return null
  }

  function readRawText(server) {
    var pd = storageOf(server)
    if (!pd) return ''
    try { return String(pd.getString(KEY) || '') } catch (e) { return '' }
  }

  function readMap(server) {
    var map = {}
    var text = readRawText(server)
    if (!text) return map
    var lines = text.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i] || '')
      if (!line) continue
      var bar = line.lastIndexOf('|')
      if (bar <= 0) continue
      var id = normUuid(line.substring(0, bar))
      if (!id) continue
      var num = Number(line.substring(bar + 1))
      if (isNaN(num) || !isFinite(num)) continue
      map[id] = clampInt(num)
    }
    return map
  }

  function writeMap(server, map) {
    var pd = storageOf(server)
    if (!pd) return false
    var lines = []
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue
      lines.push(k + '|' + clampInt(map[k]))
    }
    try {
      pd.putString(KEY, lines.join('\n'))
      return true
    } catch (e) {
      try { console.error('[Wallet] 지갑 저장 실패: ' + e) } catch (e2) {}
      return false
    }
  }

  // ── 온라인 플레이어에게 잔액 변경 알림 (Life HUD·인벤토리 금액) ──
  function onlinePlayersOf(server) {
    var out = []
    if (!server) return out
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) return out
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      } else if (typeof src.iterator === 'function') {
        var it = src.iterator()
        var guard = 0
        while (it.hasNext() && guard < 1000) { guard++; out.push(it.next()) }
      }
    } catch (e2) {}
    return out
  }

  function playerUuidOf(p) {
    if (!p) return ''
    try { if (p.uuid) return normUuid(p.uuid) } catch (e) {}
    try { return normUuid(p.getUUID()) } catch (e2) {}
    return ''
  }

  function notify(server, uuid) {
    var want = normUuid(uuid)
    if (!want) return
    try {
      var list = onlinePlayersOf(server)
      for (var i = 0; i < list.length; i++) {
        var p = list[i]
        if (!p) continue
        if (playerUuidOf(p) !== want) continue
        try {
          var L = global.LifeShared
          if (L && typeof L.pushMoneyBar === 'function') L.pushMoneyBar(p)
        } catch (e1) {}
        return
      }
    } catch (eAll) {}
  }

  function copyMap(map) {
    var out = {}
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) out[k] = map[k]
    }
    return out
  }

  // ── 공개 API ──────────────────────────────────────────────────
  function getBalance(server, uuid) {
    var id = normUuid(uuid)
    if (!id) return 0
    var map = readMap(server)
    return clampInt(map[id] || 0)
  }

  function getAll(server) {
    return copyMap(readMap(server))
  }

  function setBalance(server, uuid, amount) {
    var id = normUuid(uuid)
    if (!id || !storageOf(server)) return { ok: false, reason: 'invalid', before: 0, balance: 0 }
    var map = readMap(server)
    var before = clampInt(map[id] || 0)
    var next = clampInt(amount)
    map[id] = next
    if (!writeMap(server, map)) return { ok: false, reason: 'storage', before: before, balance: before }
    notify(server, id)
    return { ok: true, before: before, balance: next }
  }

  function deposit(server, uuid, amount) {
    var id = normUuid(uuid)
    if (!id || !storageOf(server)) return { ok: false, reason: 'invalid', before: 0, balance: 0, added: 0 }
    var add = parsePositive(amount)
    if (add < 0) {
      var cur0 = getBalance(server, id)
      return { ok: false, reason: 'invalid_amount', before: cur0, balance: cur0, added: 0 }
    }
    var map = readMap(server)
    var before = clampInt(map[id] || 0)
    var next = clampInt(before + add)
    var added = next - before
    if (added <= 0) return { ok: false, reason: 'overflow', before: before, balance: before, added: 0 }
    map[id] = next
    if (!writeMap(server, map)) return { ok: false, reason: 'storage', before: before, balance: before, added: 0 }
    notify(server, id)
    return { ok: true, before: before, balance: next, added: added }
  }

  function deduct(server, uuid, amount) {
    var id = normUuid(uuid)
    if (!id || !storageOf(server)) return { ok: false, reason: 'invalid', before: 0, balance: 0, deducted: 0 }
    var map = readMap(server)
    var before = clampInt(map[id] || 0)
    var need = parsePositive(amount)
    if (need < 0) return { ok: false, reason: 'invalid_amount', before: before, balance: before, deducted: 0 }
    if (before < need) return { ok: false, reason: 'insufficient', before: before, balance: before, deducted: 0 }
    var next = before - need
    map[id] = next
    if (!writeMap(server, map)) return { ok: false, reason: 'storage', before: before, balance: before, deducted: 0 }
    notify(server, id)
    return { ok: true, before: before, balance: next, deducted: need }
  }

  function transfer(server, fromUuid, toUuid, amount) {
    var from = normUuid(fromUuid)
    var to = normUuid(toUuid)
    var map = readMap(server)
    var fromBal = from ? clampInt(map[from] || 0) : 0
    var toBal = to ? clampInt(map[to] || 0) : 0
    if (!from || !to || !storageOf(server)) {
      return { ok: false, reason: 'invalid', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    if (from === to) {
      return { ok: false, reason: 'self', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    var need = parsePositive(amount)
    if (need < 0) {
      return { ok: false, reason: 'invalid_amount', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    if (fromBal < need) {
      return { ok: false, reason: 'insufficient', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    if (toBal + need > MAX_BALANCE) {
      return { ok: false, reason: 'target_overflow', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    // 한 번의 쓰기로 차감·입금을 함께 반영한다 (원자적)
    map[from] = fromBal - need
    map[to] = toBal + need
    if (!writeMap(server, map)) {
      return { ok: false, reason: 'storage', fromBalance: fromBal, toBalance: toBal, amount: 0 }
    }
    notify(server, from)
    if (to !== from) notify(server, to)
    return {
      ok: true, amount: need,
      fromBalance: fromBal - need, toBalance: toBal + need,
      fromBefore: fromBal, toBefore: toBal
    }
  }

  W.srv.getBalance = getBalance
  W.srv.getAll = getAll
  W.srv.setBalance = setBalance
  W.srv.deposit = deposit
  W.srv.deduct = deduct
  W.srv.transfer = transfer
  W.srv.rawText = readRawText

  console.info('[Wallet] 자체 원 지갑 서버 준비 완료 — 저장소 persistentData "' + KEY + '" (UUID|잔액 줄 목록)')
})()
