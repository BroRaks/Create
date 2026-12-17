// kubejs/startup_scripts/InvSee_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
//  인벤토리 조회·수정 — 공통 (startup)
//  필요: server_scripts/InvSee_Server_v1.js · client_scripts/InvSee_Client_v1.js
//        표시용 아이템은 Mail_Shared_v1.js 의 makeDisplayStack 을 쓴다.
//  ⚠ startup 변경 시 게임 재시작 필요. global 키는 startup 에서만 만든다.
// ══════════════════════════════════════════════════════════════════════
(function () {
  var CH = {
    STATE: 'invsee:state',   // S→C 전체 상태
    ACT: 'invsee:act'        // C→S move/quick/refresh/close
  }
  var CURIO_NAME = {
    necklace: '목걸이', ring: '반지', belt: '허리띠', charm: '부적', back: '등',
    head: '머리', hands: '손', feet: '발', body: '몸', bracelet: '팔찌',
    curio: '장신구', trinket: '장신구', bank_meter: '은행', card: '카드'
  }
  var CURIO_ORDER = ['necklace', 'ring', 'bracelet', 'belt', 'charm', 'back',
    'head', 'body', 'hands', 'feet', 'curio']

  function esc(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    // 행 방지: 글자 단위 문자열 누적(out += ch)은 Rhino ConsString 평탄화가
    // 반복돼 큰 문자열에서 제곱 시간으로 느려진다. 배열에 모아 join 한다.
    if (s.indexOf('%') < 0 && s.indexOf('|') < 0 &&
        s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s
    var out = []
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '%') out.push('%25')
      else if (ch === '|') out.push('%7C')
      else if (ch === '\n') out.push('%0A')
      else if (ch === '\r') out.push('%0D')
      else out.push(ch)
    }
    return out.join('')
  }
  function unesc(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (s.indexOf('%') < 0) return s
    // 행 방지: 글자 단위 문자열 누적(out += ch)은 Rhino ConsString 평탄화가
    // 반복돼 큰 문자열에서 제곱 시간으로 느려진다. 배열에 모아 join 한다.
    var out = []
    var i = 0
    while (i < s.length) {
      var ch = s.charAt(i)
      if (ch === '%' && i + 2 < s.length) {
        var code = s.substring(i + 1, i + 3).toUpperCase()
        if (code === '25') { out.push('%'); i += 3; continue }
        if (code === '7C') { out.push('|'); i += 3; continue }
        if (code === '0A') { out.push('\n'); i += 3; continue }
        if (code === '0D') { out.push('\r'); i += 3; continue }
      }
      out.push(ch)
      i++
    }
    return out.join('')
  }
  function packRec(fields) {
    var out = []
    for (var i = 0; i < fields.length; i++) out.push(esc(fields[i]))
    return out.join('|')
  }
  function unpackRec(line) {
    var parts = String(line === undefined || line === null ? '' : line).split('|')
    var out = []
    for (var i = 0; i < parts.length; i++) out.push(unesc(parts[i]))
    return out
  }
  function splitLines(text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return []
    var raw = s.split('\n')
    var out = []
    for (var i = 0; i < raw.length; i++) if (raw[i].length > 0) out.push(raw[i])
    return out
  }
  function numOf(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function trimStr(s) {
    return String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '')
  }
  function curioLabel(type) {
    var t = String(type || '').toLowerCase()
    return CURIO_NAME[t] || t
  }
  function curioSort(types) {
    var out = types.slice()
    out.sort(function (a, b) {
      var ia = CURIO_ORDER.indexOf(String(a).toLowerCase())
      var ib = CURIO_ORDER.indexOf(String(b).toLowerCase())
      if (ia < 0) ia = 99
      if (ib < 0) ib = 99
      if (ia !== ib) return ia - ib
      return String(a) < String(b) ? -1 : 1
    })
    return out
  }

  global.InvSee = {
    VERSION: 'InvSee v1 (2026-12-17)',
    CH: CH,
    CURIO_NAME: CURIO_NAME,
    esc: esc, unesc: unesc, packRec: packRec, unpackRec: unpackRec,
    splitLines: splitLines, numOf: numOf, trimStr: trimStr,
    curioLabel: curioLabel, curioSort: curioSort,
    srv: {}, cli: {}
  }
})()
