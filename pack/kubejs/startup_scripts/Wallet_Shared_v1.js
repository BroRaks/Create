// kubejs/startup_scripts/Wallet_Shared_v1.js
// 💰 자체 '원' 지갑 — 공용 껍데기 (v1 · 2026-12-23)
//
//   Create: Numismatics 모드 제거에 따라 서버 화폐(`원`)를 KubeJS persistentData 로 옮긴다.
//   저장소: server.persistentData 문자열 'raks_wallet' — 한 줄에 "uuid|잔액"
//           예) "1b2c...|123450\n9f8e...|0"
//   실제 구현은 server_scripts/Wallet_Server_v1.js 가 global['RaksWallet'].srv 에 채운다.
//
//   KubeJS 1.21 규칙: global 의 새 키는 startup 스크립트에서만 만들 수 있다.
//   그래서 이 파일이 껍데기(global['RaksWallet'])를 만들고, 서버 스크립트는 속성(srv.*)만 채운다.
//
//   공개 함수 (모두 server 를 첫 인자로 받는다 — 클라이언트에는 srv 가 없어 안전한 기본값을 돌려준다)
//     getBalance(server, uuid)            → 정수(≥0) 잔액
//     getAll(server)                      → { uuid: 잔액 } 맵 사본 (랭킹용)
//     setBalance(server, uuid, amount)    → { ok, before, balance, reason? }
//     deposit(server, uuid, amount)       → { ok, before, balance, added, reason? }
//     deduct(server, uuid, amount)        → { ok, before, balance, deducted, reason? }
//     transfer(server, from, to, amount)  → { ok, fromBalance, toBalance, amount, reason? }  (원자적)
//     format(amount)                      → "123,450" (천 단위 쉼표)
//     won(amount)                         → "123,450원"
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global['RaksWallet'] = (function () {
  var VERSION = 1
  var KEY = 'raks_wallet'
  // 자바스크립트가 정확히 셀 수 있는 가장 큰 정수. 이 위로는 클램프한다.
  var MAX_BALANCE = 9007199254740991

  // Wallet_Server_v1.js 가 채운다
  var srv = {}

  function fallback(reason, extra) {
    var out = { ok: false, reason: reason, balance: 0, before: 0 }
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k]
      }
    }
    return out
  }

  function roundInt(v) {
    var n = Number(v)
    if (isNaN(n) || !isFinite(n)) return 0
    n = Math.floor(n)
    if (n < 0) return 0
    if (n > MAX_BALANCE) return MAX_BALANCE
    return n
  }

  function getBalance(server, uuid) {
    if (typeof srv.getBalance !== 'function') return 0
    try {
      var r = srv.getBalance(server, uuid)
      return roundInt(r)
    } catch (e) {
      try { console.error('[Wallet] getBalance 실패: ' + e) } catch (e2) {}
      return 0
    }
  }

  function getAll(server) {
    if (typeof srv.getAll !== 'function') return {}
    try {
      var r = srv.getAll(server)
      return (r && typeof r === 'object') ? r : {}
    } catch (e) {
      try { console.error('[Wallet] getAll 실패: ' + e) } catch (e2) {}
      return {}
    }
  }

  function setBalance(server, uuid, amount) {
    if (typeof srv.setBalance !== 'function') return fallback('unavailable')
    try {
      return srv.setBalance(server, uuid, amount) || fallback('error')
    } catch (e) {
      try { console.error('[Wallet] setBalance 실패: ' + e) } catch (e2) {}
      return fallback('error')
    }
  }

  function deposit(server, uuid, amount) {
    if (typeof srv.deposit !== 'function') return fallback('unavailable', { added: 0 })
    try {
      return srv.deposit(server, uuid, amount) || fallback('error', { added: 0 })
    } catch (e) {
      try { console.error('[Wallet] deposit 실패: ' + e) } catch (e2) {}
      return fallback('error', { added: 0 })
    }
  }

  function deduct(server, uuid, amount) {
    if (typeof srv.deduct !== 'function') return fallback('unavailable', { deducted: 0 })
    try {
      return srv.deduct(server, uuid, amount) || fallback('error', { deducted: 0 })
    } catch (e) {
      try { console.error('[Wallet] deduct 실패: ' + e) } catch (e2) {}
      return fallback('error', { deducted: 0 })
    }
  }

  function transfer(server, fromUuid, toUuid, amount) {
    if (typeof srv.transfer !== 'function') return fallback('unavailable', { fromBalance: 0, toBalance: 0 })
    try {
      return srv.transfer(server, fromUuid, toUuid, amount) ||
        fallback('error', { fromBalance: 0, toBalance: 0 })
    } catch (e) {
      try { console.error('[Wallet] transfer 실패: ' + e) } catch (e2) {}
      return fallback('error', { fromBalance: 0, toBalance: 0 })
    }
  }

  // 1234567 → "1,234,567"
  function format(amount) {
    var n = Math.floor(Number(amount))
    if (isNaN(n) || !isFinite(n)) n = 0
    var neg = n < 0
    if (neg) n = -n
    var s = String(n)
    var out = ''
    var count = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      count++
      if (count % 3 === 0 && i > 0) out = ',' + out
    }
    return (neg ? '-' : '') + out
  }

  function won(amount) {
    return format(amount) + '원'
  }

  return {
    VERSION: VERSION,
    KEY: KEY,
    MAX_BALANCE: MAX_BALANCE,
    srv: srv,
    getBalance: getBalance,
    getAll: getAll,
    setBalance: setBalance,
    deposit: deposit,
    deduct: deduct,
    transfer: transfer,
    format: format,
    won: won
  }
})()
