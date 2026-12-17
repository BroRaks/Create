// kubejs/startup_scripts/TradeAuction_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🤝 안전 거래 · 📈 서버 거래소 — 공통 상수/도구 (startup)
//     (구 경매 데이터 마이그레이션은 Exchange_Server_v1.js 가 맡는다)
//
//  필요 파일
//    startup_scripts/TradeAuction_Shared_v1.js  ← 이 파일 (상수·코덱·아이템 도구)
//    server_scripts/Trade_Server_v1.js          (/거래 — 1:1 안전 거래)
//    server_scripts/Exchange_Server_v1.js       (/거래소 · /경매 — 서버 거래소)
//    client_scripts/Trade_Client_v1.js          (거래 창)
//    client_scripts/Exchange_Client_v1.js       (거래소 창)
//    assets/kubejs/textures/gui/trade_v1/*.png, exchange_parchment/*.png
//
//  ⚠ startup 스크립트가 바뀌면 게임을 **재시작**해야 합니다.
//  ⚠ global 의 '키' 는 startup 에서만 만들 수 있습니다(KubeJS 1.21 규칙).
//     그래서 여기서 global.TradeAuction 을 통째로 만들고, 서버/클라 스크립트는
//     그 객체의 '속성' 만 채웁니다.
//
//  다른 스크립트(Shop·Forge·Life)와 완전히 분리된 독립 모듈입니다.
//  화폐는 Create: Numismatics 계좌(표시 단위 `원`)이고, 읽기/쓰기 API 는
//  Shop_Server_v12.js 가 쓰는 것과 같은 경로(dev.ithundxr.createnumismatics)를
//  이 모듈 안에서 따로 구현합니다(상점 파일을 건드리지 않는다).
// ══════════════════════════════════════════════════════════════════════
(function () {
  var VERSION = 'TradeAuction v1 (2026-12-16)'

  // ══════════════════════════════════════════════════════════════
  // 1. 거래 (1:1) 상수
  // ══════════════════════════════════════════════════════════════
  var TRADE = {
    MAX_SLOTS: 6,            // 한쪽이 올릴 수 있는 아이템 칸
    REQUEST_MS: 30000,       // 거래 신청 유효시간 30초
    IDLE_MS: 240000,         // 창을 열어 두고 4분간 아무 동작이 없으면 자동 취소
    RANGE: 12.0,             // 이 거리(블록)를 벗어나면 자동 취소
    MAX_MONEY: 1000000000,   // 한 번에 보낼 수 있는 최대 금액 (10억)
    TICK_CHECK: 20           // 1초마다 거리·시간 확인
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 거래소 카테고리
  // ══════════════════════════════════════════════════════════════
  var CATEGORIES = [
    { id: 'all', label: '전체' },
    { id: 'equip', label: '장비' },
    { id: 'material', label: '재료·강화' },
    { id: 'consume', label: '소모품' },
    { id: 'etc', label: '기타' }
  ]

  // ══════════════════════════════════════════════════════════════
  // 2-b. 거래소 상수
  // ══════════════════════════════════════════════════════════════
  var EXCHANGE = {
    FEE_PCT: 5,                 // 체결 수수료 5% (판매자 정산에서 차감)
    MIN_PRICE: 1,               // 개당 가격 최소 1원
    MAX_PRICE: 1000000000,      // 개당 가격 최대 10억
    MAX_TOTAL: 1000000000,      // 주문 총액(개당가 × 수량) 최대 10억
    MAX_QTY: 9999,              // 주문 수량 최대
    MAX_ORDERS: 20,             // 한 사람이 동시에 올릴 수 있는 주문 수
    EXPIRE_MS: 7 * 24 * 3600 * 1000, // 주문 만료 7일 (에스크로 자동 반환)
    TICK_CHECK: 100,            // 5초마다 만료·저널·보류 점검
    CATEGORIES: CATEGORIES,
    SORTS: [
      { id: 'cheap', label: '가격 낮은순' },
      { id: 'expensive', label: '가격 높은순' },
      { id: 'new', label: '최신순' },
      { id: 'end', label: '만료 임박' }
    ]
  }

  // 거래 단계
  var STAGE = {
    OPEN: 'open',       // 창 열림 (아이템·금액 고르는 중)
    READY: 'ready',     // 양쪽 모두 준비 완료
    CONFIRM: 'confirm', // 한쪽이 확정을 눌렀다 (양쪽 확정 → 교환)
    DONE: 'done',       // 교환 완료
    CANCEL: 'cancel'    // 취소·자동 취소
  }

  // 패킷 채널 — 채널 수를 줄이려고 요청은 act 한 채널로 모은다
  var CH = {
    TRADE_STATE: 'trade:state',   // S→C : 창 상태
    TRADE_ACT: 'trade:act',       // C→S : 동작
    TRADE_INVITE: 'trade:invite', // S→C : 초대 알림(소리)
    EXCHANGE_STATE: 'exchange:state', // S→C : 거래소 창 상태
    EXCHANGE_ACT: 'exchange:act',     // C→S : 동작 (open/refresh/place_sell/place_buy/fill/cancel/mailbox)
    EXCHANGE_NEWS: 'exchange:news'    // S→C : 체결/취소/만료 알림(소리)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 숫자·돈
  // ══════════════════════════════════════════════════════════════

  // 1234567 → '1,234,567'  (음수는 '-1,234')
  function fmtMoney(n) {
    var v = Math.floor(Number(n) || 0)
    var neg = false
    if (v < 0) { neg = true; v = -v }
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (neg ? '-' : '') + out
  }

  // 좁은 자리용 — 1.2만 / 3.4억
  function fmtMoneyShort(n) {
    var v = Math.floor(Number(n) || 0)
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000)
      var man = Math.floor((v % 100000000) / 10000)
      return man > 0 ? (eok + '억 ' + man + '만') : (eok + '억')
    }
    if (v >= 10000) {
      var m = Math.floor(v / 10000)
      var rest = v % 10000
      if (rest === 0) return m + '만'
      return m + '만 ' + fmtMoney(rest)
    }
    return fmtMoney(v)
  }

  // '1,200' · '1200원' · ' 1200 ' → 1200 / 잘못된 값 → -1
  function parseMoney(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch >= '0' && ch <= '9') out += ch
      else if (ch === ',' || ch === ' ' || ch === '원' || ch === '\t') continue
      else return -1
    }
    if (!out) return -1
    if (out.length > 12) return -1
    var n = Number(out)
    if (!isFinite(n)) return -1
    return Math.floor(n)
  }

  // 밀리초 → '3시간 12분' · '12분 30초' · '42초'
  function fmtDuration(ms) {
    var t = Math.max(0, Math.floor(Number(ms) || 0))
    var sec = Math.floor(t / 1000)
    var h = Math.floor(sec / 3600)
    var m = Math.floor((sec % 3600) / 60)
    var s = sec % 60
    if (h > 0) return h + '시간 ' + m + '분'
    if (m > 0) return m + '분 ' + s + '초'
    return s + '초'
  }

  // 밀리초 → 'MM:SS' (남은 시간 표시)
  function fmtClock(ms) {
    var t = Math.max(0, Math.floor(Number(ms) || 0))
    var sec = Math.floor(t / 1000)
    var h = Math.floor(sec / 3600)
    var m = Math.floor((sec % 3600) / 60)
    var s = sec % 60
    var mm = (m < 10 ? '0' : '') + m
    var ss = (s < 10 ? '0' : '') + s
    if (h > 0) return h + ':' + mm + ':' + ss
    return mm + ':' + ss
  }

  function pad2(n) {
    var v = Math.floor(Number(n) || 0)
    return (v < 10 ? '0' : '') + v
  }

  // epoch ms → '12-16 21:34'
  function fmtDate(ms) {
    try {
      var d = new Date(Math.floor(Number(ms) || 0))
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    } catch (e) {
      return '--'
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 문자열 코덱 — '|' 로 필드, '\n' 으로 레코드를 나눈다
  //    (컴포넌트 문자열에 그 글자가 들어가도 깨지지 않게 이스케이프)
  // ══════════════════════════════════════════════════════════════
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
    var raw = String(line === undefined || line === null ? '' : line)
    var parts = raw.split('|')
    var out = []
    for (var i = 0; i < parts.length; i++) out.push(unesc(parts[i]))
    return out
  }

  function numOf(raw, defVal) {
    var n = Number(raw)
    if (!isFinite(n)) {
      var d = Number(defVal)
      return isFinite(d) ? d : 0
    }
    return n
  }

  // 줄 목록 → 배열 (빈 줄 버림)
  function splitLines(text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return []
    var raw = s.split('\n')
    var out = []
    for (var i = 0; i < raw.length; i++) {
      if (String(raw[i]).length > 0) out.push(raw[i])
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 아이템 — 1.21.1 data component 보존
  //    item 레코드: id | count | comps | name | grade | enh
  // ══════════════════════════════════════════════════════════════
  function bracketPart(t) {
    var s = String(t === undefined || t === null ? '' : t)
    var idx = s.indexOf('[')
    if (idx <= 0) return ''
    if (s.charAt(s.length - 1) !== ']') return ''
    if (s.substring(0, idx).indexOf(':') < 0) return ''
    return s.substring(idx)
  }

  function compsFromItemString(stack) {
    var t = ''
    try { t = String(stack.toItemString()) } catch (e) { t = '' }
    var part = bracketPart(t)
    if (part) return part
    try { part = bracketPart(String(stack)) } catch (e2) { part = '' }
    return part
  }

  // 아이템의 컴포넌트 문자열 ('[enchantments={...},custom_data={...}]' 또는 '')
  function readComponents(stack) {
    if (!stack) return ''
    var s = ''
    try {
      var v = stack.componentString
      if (typeof v === 'function') {
        try { v = stack.componentString() } catch (e2) { v = null }
      }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') s = compsFromItemString(stack)
    if (!s || s === '[]') return ''
    return s
  }

  // 컴포넌트 순서 차이를 없앤 비교 키
  // 행 방지: 글자 단위 누적(cur += ch) 대신 구간 substring 으로 잘라낸다.
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var escCh = false
    var start = 0
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        if (escCh) escCh = false
        else if (ch === '\\') escCh = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; continue }
      if (ch === sep && depth === 0) { out.push(s.substring(start, i)); start = i + 1 }
    }
    if (start < s.length || out.length > 0) out.push(s.substring(start))
    return out
  }

  function compsKey(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    var norm = []
    for (var i = 0; i < parts.length; i++) {
      var t = String(parts[i]).trim()
      if (t) norm.push(t)
    }
    norm.sort()
    return norm.join('\u00a7')
  }

  // ── 아이템 ID 존재 검사 ─────────────────────────────────────────
  //   Item.of('없는:아이디') 는 이 Rhino 빌드에서 try/catch 로 잡히지 않는 예외를 던진다.
  //   그래서 부르기 전에 레지스트리 목록으로 먼저 거른다 (Shop v12 와 같은 방식).
  var ITEM_ID_SET = null
  var ITEM_ID_LAST_TRY = 0

  function itemIdSet() {
    if (ITEM_ID_SET) return ITEM_ID_SET
    // 실패를 영구히 래치하지 않는다 (레지스트리 준비 전 호출이면 5초 뒤 재시도)
    var now = 0
    try { now = Number(Date.now()) } catch (eNow) { now = 0 }
    if (ITEM_ID_LAST_TRY && (now - ITEM_ID_LAST_TRY) < 5000) return null
    ITEM_ID_LAST_TRY = now
    var set = {}
    var n = 0 // try 안에서 var 로 선언하면 이 Rhino 빌드에서 밖에서 안 보인다
    try {
      var list = Item.getTypeList()
      try { n = Number(list.size()) } catch (eSize) { n = 0 }
      for (var i = 0; i < n; i++) {
        var one = list.get(i)
        if (one !== null && one !== undefined) set[String(one)] = 1
      }
    } catch (eList) {
      console.warn('[거래/거래소] 아이템 ID 목록을 읽지 못했습니다 — 확인될 때까지 아이템 생성을 막습니다: ' + eList)
      return null
    }
    if (n <= 0) return null
    ITEM_ID_SET = set
    return set
  }

  function itemIdFormatOk(itemId) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId)
    // 'namespace:path' 형식만 허용 — 대괄호·공백이 섞인 문자열이 Item.of 로 흘러가지 않게 한다.
    return /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id)
  }

  function itemExists(itemId) {
    if (!itemIdFormatOk(itemId)) return false
    var set = itemIdSet()
    // 목록을 못 읽으면 fail-close — 없는 ID 로 Item.of 를 불러 잡히지 않는 예외를 내는 것보다
    // 아이템 생성을 막는 쪽이 안전하다 (목록은 5초마다 다시 읽는다)
    if (!set) return false
    return set[String(itemId)] === 1
  }

  // Item.of 1인자 규칙 — 컴포넌트가 있으면 'id[comps]' 한 덩어리로 넘긴다
  // ⚠ 서버 지급용 전용. 클라이언트 표시에는 makeDisplayStack 을 쓴다
  //   (인첸트 등 데이터팩 레지스트리 컴포넌트는 클라이언트 파싱이
  //    잡히지 않는 예외로 렌더 스레드를 죽인다 — 아래 표시용 절 참고).
  function makeStack(itemId, count, comps) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!id || id === 'minecraft:air') return null
    if (!itemExists(id)) return null
    var c = String(comps === undefined || comps === null ? '' : comps)
    if (c && c !== '[]') {
      // 컴포넌트 문자열 형식 검사 — 깨진 저장 데이터가 Item.of 파서를 터뜨리지 않게 한다.
      if (c.charAt(0) !== '[' || c.charAt(c.length - 1) !== ']' || c.indexOf('\n') >= 0 || c.length > 60000) return null
    }
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    if (c && c !== '[]') {
      try { st = Item.of(id + c) } catch (e) { st = null }
    } else {
      try { st = Item.of(id) } catch (e2) { st = null }
    }
    if (!st) return null
    try { if (st.isEmpty()) return null } catch (e3) {}
    // 만들어진 아이템이 요청한 ID 와 같은지 확인 (컴포넌트 파싱 실패 시 다른 아이템이 되는 것 방지)
    try {
      var gotId = String(st.id)
      if (gotId && gotId !== id) return null
    } catch (eId) {}
    try { st.setCount(n) } catch (e4) {}
    try {
      var gotCount = Math.floor(Number(st.getCount()))
      if (gotCount !== n) return null
    } catch (e5) {}
    return st
  }

  // ── 표시용(클라이언트) 스택 — makeStack 과 분리 ──────────────────
  //   ★ 2026-12-16 렌더 크래시 근본 원인:
  //     Item.of('minecraft:iron_pickaxe[enchantments={levels:{...}}]') 를
  //     클라이언트에서 부르면 KubeJS ItemWrapper 가 레지스트리
  //     (minecraft:enchantment, 데이터팩 레지스트리)에 접근하지 못해
  //     KubeRuntimeException 을 던지는데, 이 Rhino 빌드에서는 그 예외가
  //     try/catch 로 잡히지 않는다(없는 아이템 ID 때와 같은 경로).
  //     그래서 "실패하면 폴백"은 불가능하고, 위험한 컴포넌트 문자열을
  //     Item.of 파서에 **넣지 않는 것**만이 막는 방법이다.
  //   규칙:
  //     · makeStack      = 서버 지급용. 전체 컴포넌트 유지(서버는 레지스트리 있음).
  //                        클라이언트에서 부르지 말 것.
  //     · makeDisplayStack = 화면 표시용. 아래 허용 목록의 단순 컴포넌트만
  //                        값 형식까지 검증해 Item.of 에 넣고, 인첸트·트림·
  //                        악기·포션은 문자열 파싱 대신 컴포넌트 객체를 직접
  //                        세팅한다(registryAccess 를 넘겨받은 경우).
  //                        직접 세팅이 안 되면 enchantment_glint_override 로
  //                        글린트만 유지하고, 인첸트 목록은 enchantLines() 로
  //                        툴팁 텍스트에 표시한다.
  //     · 허용 목록 밖 컴포넌트(상자 내용물·책 본문·배너 패턴·프로필·모드
  //       컴포넌트 등)는 표시용에서 버린다 — 아이콘은 기본 모습으로 보인다.
  //   같은 comps 문자열의 해석 결과(계획)는 캐시한다. 실패한 문자열을
  //   매 프레임 다시 파싱하지 않는다(클라이언트 stackCache 와 이중 방어).
  var DISPLAY_PLAN_CACHE = {}
  var DISPLAY_PLAN_COUNT = 0
  var DISPLAY_JAVA = null
  var DISPLAY_WARNED = {}

  function displayWarnOnce(key, msg) {
    if (DISPLAY_WARNED[key]) return
    DISPLAY_WARNED[key] = 1
    try { console.warn('[표시용 아이템] ' + msg) } catch (e) {}
  }

  function compShortKey(key) {
    var k = String(key || '').trim()
    var colon = k.lastIndexOf(':')
    return colon >= 0 ? k.substring(colon + 1) : k
  }

  function compNsOk(key) {
    var k = String(key || '').trim()
    var colon = k.indexOf(':')
    if (colon < 0) return true
    return k.substring(0, colon) === 'minecraft'
  }

  function intCompVal(v, lo, hi) {
    var s = String(v === undefined || v === null ? '' : v).trim()
    if (!/^-?\d+$/.test(s)) return null
    var n = parseInt(s, 10)
    if (!(n >= lo && n <= hi)) return null
    return n
  }

  function boolCompVal(v) {
    var s = String(v === undefined || v === null ? '' : v).trim()
    if (s === 'true') return true
    if (s === 'false') return false
    return null
  }

  // custom_name/item_name 값에서 표시 텍스트만 뽑는다 (스타일은 버림)
  function nameTextOfComp(v) {
    var s = String(v === undefined || v === null ? '' : v).trim()
    if (!s || s.length > 4000) return ''
    // 실제 componentString 형식: custom_name='"멋진 검"' 또는
    // custom_name='{"text":"멋진 검","italic":false}' (작은따옴표로 감싼 JSON)
    if (s.length >= 2 && s.charAt(0) === "'" && s.charAt(s.length - 1) === "'") {
      s = s.substring(1, s.length - 1).replace(/\\'/g, "'")
    }
    var m = s.match(/"text"\s*:\s*"((?:\\.|[^"\\])*)"/)
    if (m) {
      try { return String(JSON.parse('"' + m[1] + '"')).substring(0, 200) } catch (e) { return '' }
    }
    if (s.charAt(0) === '"') {
      try {
        var parsed = JSON.parse(s)
        if (typeof parsed === 'string') return parsed.substring(0, 200)
      } catch (e2) {}
    }
    return ''
  }

  // comps 문자열 → 표시 계획 { safe, ench, trim, instrument, potion, customName, itemName }
  function displayPlanOf(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (DISPLAY_PLAN_CACHE[s] !== undefined) return DISPLAY_PLAN_CACHE[s]
    var plan = { safe: '', ench: [], trim: null, instrument: '', potion: null, customName: '', itemName: '' }
    if (s && s !== '[]' && s.charAt(0) === '[' && s.charAt(s.length - 1) === ']' && s.length <= 60000) {
      var parts = splitTopLevel(s.substring(1, s.length - 1), ',')
      var keep = []
      var seen = {}
      var glintSeen = false
      var i
      for (i = 0; i < parts.length; i++) {
        var t = String(parts[i]).trim()
        if (!t) continue
        var eq = t.indexOf('=')
        if (eq <= 0) continue
        var rawKey = t.substring(0, eq).trim()
        if (!compNsOk(rawKey)) continue
        var key = compShortKey(rawKey)
        var val = t.substring(eq + 1).trim()
        if (seen[key]) continue
        seen[key] = 1
        var n = null
        var b = null
        if (key === 'enchantments' || key === 'stored_enchantments') {
          // 문자열 파싱 금지 — 목록만 뽑아 직접 세팅/글린트/툴팁에 쓴다
          var levelsM = val.match(/levels\s*:\s*\{([^}]*)\}/)
          var body = levelsM ? levelsM[1] : val
          var re = /"([a-z0-9_.-]+:[a-z0-9_./-]+)"\s*:\s*(\d+)/g
          var m = null
          while ((m = re.exec(body)) !== null && plan.ench.length < 32) {
            var lv = parseInt(m[2], 10)
            if (lv >= 1) plan.ench.push({ id: m[1], lv: Math.min(255, lv), stored: key === 'stored_enchantments' })
          }
        } else if (key === 'trim') {
          var matM = val.match(/material\s*:\s*"([a-z0-9_.-]+:[a-z0-9_./-]+)"/)
          var patM = val.match(/pattern\s*:\s*"([a-z0-9_.-]+:[a-z0-9_./-]+)"/)
          if (matM && patM) plan.trim = { material: matM[1], pattern: patM[1] }
        } else if (key === 'instrument') {
          var instM = val.match(/^"?([a-z0-9_.-]+:[a-z0-9_./-]+)"?$/)
          if (instM) plan.instrument = instM[1]
        } else if (key === 'potion_contents') {
          var potM = val.match(/potion\s*:\s*"([a-z0-9_.-]+:[a-z0-9_./-]+)"/)
          var colM = val.match(/custom_color\s*:\s*(-?\d+)/)
          if (potM || colM) {
            plan.potion = {
              id: potM ? potM[1] : '',
              color: colM ? intCompVal(colM[1], -2147483648, 2147483647) : null
            }
          }
        } else if (key === 'custom_name') {
          plan.customName = nameTextOfComp(val)
        } else if (key === 'item_name') {
          plan.itemName = nameTextOfComp(val)
        } else if (key === 'custom_model_data' || key === 'repair_cost' || key === 'map_color') {
          n = intCompVal(val, -2147483648, 2147483647)
          if (n !== null) keep.push('minecraft:' + key + '=' + n)
        } else if (key === 'damage') {
          n = intCompVal(val, 0, 2147483647)
          if (n !== null) keep.push('minecraft:damage=' + n)
        } else if (key === 'max_damage') {
          n = intCompVal(val, 1, 2147483647)
          if (n !== null) keep.push('minecraft:max_damage=' + n)
        } else if (key === 'ominous_bottle_amplifier') {
          n = intCompVal(val, 0, 255)
          if (n !== null) keep.push('minecraft:ominous_bottle_amplifier=' + n)
        } else if (key === 'enchantment_glint_override') {
          b = boolCompVal(val)
          if (b !== null) { keep.push('minecraft:enchantment_glint_override=' + b); glintSeen = true }
        } else if (key === 'dyed_color') {
          n = intCompVal(val, -2147483648, 2147483647)
          if (n !== null) {
            keep.push('minecraft:dyed_color={rgb:' + n + '}')
          } else {
            var rgbM = val.match(/rgb\s*:\s*(-?\d+)/)
            var rgb = rgbM ? intCompVal(rgbM[1], -2147483648, 2147483647) : null
            if (rgb !== null) {
              var tipM = val.match(/show_in_tooltip\s*:\s*(true|false)/)
              keep.push('minecraft:dyed_color={rgb:' + rgb +
                (tipM ? (',show_in_tooltip:' + tipM[1]) : '') + '}')
            }
          }
        } else if (key === 'unbreakable' || key === 'hide_additional_tooltip' || key === 'hide_tooltip') {
          if (val === '{}') {
            keep.push('minecraft:' + key + '={}')
          } else {
            var ubM = val.match(/^\{\s*show_in_tooltip\s*:\s*(true|false)\s*\}$/)
            if (ubM) keep.push('minecraft:' + key + '={show_in_tooltip:' + ubM[1] + '}')
          }
        } else if (key === 'base_color') {
          var bcM = val.match(/^"?(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black)"?$/)
          if (bcM) keep.push('minecraft:base_color="' + bcM[1] + '"')
        } else if (key === 'rarity') {
          var rarM = val.match(/^"?(common|uncommon|rare|epic)"?$/)
          if (rarM) keep.push('minecraft:rarity="' + rarM[1] + '"')
        }
        // 그 외 컴포넌트는 표시용에서 버린다 (위 규칙 참고)
      }
      // 인첸트가 있는데 글린트 지정이 없으면 글린트를 켠다.
      // 직접 세팅에 성공해도 같은 결과이고, 실패하면 글린트만 남는다.
      if (plan.ench.length > 0 && !glintSeen) keep.push('minecraft:enchantment_glint_override=true')
      plan.safe = keep.length ? ('[' + keep.join(',') + ']') : ''
    }
    if (DISPLAY_PLAN_COUNT > 400) { DISPLAY_PLAN_CACHE = {}; DISPLAY_PLAN_COUNT = 0 }
    DISPLAY_PLAN_CACHE[s] = plan
    DISPLAY_PLAN_COUNT++
    return plan
  }

  // 표시용으로 Item.of 에 넣어도 되는 컴포넌트 문자열만 돌려준다
  function displayComps(comps) {
    return displayPlanOf(comps).safe
  }

  function enchantEntries(comps) {
    var src = displayPlanOf(comps).ench
    var out = []
    for (var i = 0; i < src.length; i++) out.push({ id: src[i].id, lv: src[i].lv, stored: src[i].stored })
    return out
  }

  var ENCH_NAMES_KO = {
    sharpness: '날카로움', smite: '강타', bane_of_arthropods: '살충', knockback: '밀쳐내기',
    fire_aspect: '발화', looting: '약탈', sweeping_edge: '휩쓸기', efficiency: '효율',
    silk_touch: '섬세한 손길', unbreaking: '내구성', fortune: '행운', power: '힘',
    punch: '밀어내기', flame: '화염', infinity: '무한', protection: '보호',
    fire_protection: '화염으로부터 보호', feather_falling: '가벼운 착지',
    blast_protection: '폭발로부터 보호', projectile_protection: '발사체로부터 보호',
    respiration: '호흡', aqua_affinity: '친수성', thorns: '가시', depth_strider: '물갈퀴',
    frost_walker: '차가운 걸음', binding_curse: '귀속 저주', soul_speed: '영혼 가속',
    swift_sneak: '신속한 잠행', mending: '수선', vanishing_curse: '소실 저주',
    impaling: '찌르기', riptide: '급류', loyalty: '충성', channeling: '집전',
    multishot: '다중 발사', quick_charge: '빠른 장전', piercing: '관통',
    luck_of_the_sea: '바다의 행운', lure: '미끼', density: '밀도', breach: '돌파', wind_burst: '돌풍'
  }
  var ENCH_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

  // 툴팁용 인첸트 줄 (문자열에서만 읽는다 — 스택을 만들지 않는다)
  function enchantLines(comps) {
    var entries = enchantEntries(comps)
    var out = []
    for (var i = 0; i < entries.length; i++) {
      var short = compShortKey(entries[i].id)
      var label = ENCH_NAMES_KO[short] || short.replace(/_/g, ' ')
      out.push(label + (entries[i].lv > 1 ? ' ' + (ENCH_ROMAN[entries[i].lv] || entries[i].lv) : ''))
    }
    return out
  }

  function displayJava() {
    if (DISPLAY_JAVA) return DISPLAY_JAVA
    var j = {}
    function load(name, path) {
      try { j[name] = Java.loadClass(path) } catch (e) { j[name] = null }
    }
    load('dc', 'net.minecraft.core.component.DataComponents')
    load('ie', 'net.minecraft.world.item.enchantment.ItemEnchantments')
    load('iem', 'net.minecraft.world.item.enchantment.ItemEnchantments$Mutable')
    load('regs', 'net.minecraft.core.registries.Registries')
    load('rl', 'net.minecraft.resources.ResourceLocation')
    load('component', 'net.minecraft.network.chat.Component')
    load('trim', 'net.minecraft.world.item.armortrim.ArmorTrim')
    load('potionContents', 'net.minecraft.world.item.alchemy.PotionContents')
    load('builtIn', 'net.minecraft.core.registries.BuiltInRegistries')
    load('optional', 'java.util.Optional')
    load('collections', 'java.util.Collections')
    load('integer', 'java.lang.Integer')
    DISPLAY_JAVA = j
    return j
  }

  function holderOfReg(reg, j, id) {
    if (!reg || !j.rl) return null
    var rl = null
    try { rl = j.rl.tryParse(String(id)) } catch (e) { rl = null }
    if (!rl) return null
    var opt = null
    try { opt = reg.getHolder(rl) } catch (e2) { return null }
    if (!opt) return null
    try {
      if (typeof opt.isPresent === 'function') return opt.isPresent() ? opt.get() : null
    } catch (e3) { return null }
    return opt
  }

  function holderOfAccess(registryAccess, j, regKey, id) {
    if (!registryAccess || !j.regs || !regKey) return null
    var reg = null
    try { reg = registryAccess.registryOrThrow(regKey) } catch (e) { return null }
    return holderOfReg(reg, j, id)
  }

  // 인첸트·트림·악기·포션·이름을 컴포넌트 객체로 직접 세팅한다.
  // 어느 하나가 실패해도 나머지와 아이콘 자체는 그대로 둔다.
  function attachDisplayComps(st, plan, registryAccess) {
    if (!st) return
    if (!plan.ench.length && !plan.trim && !plan.instrument && !plan.potion &&
        !plan.customName && !plan.itemName) return
    var j = displayJava()
    if (!j.dc) return
    var i
    if (plan.ench.length && registryAccess && j.ie && j.iem && j.regs) {
      for (var storedPass = 0; storedPass < 2; storedPass++) {
        var wantStored = storedPass === 1
        var mut = null
        var setCount = 0
        try {
          for (i = 0; i < plan.ench.length; i++) {
            if (!!plan.ench[i].stored !== wantStored) continue
            var holder = holderOfAccess(registryAccess, j, j.regs.ENCHANTMENT, plan.ench[i].id)
            if (!holder) continue
            if (!mut) mut = new j.iem(j.ie.EMPTY)
            mut.set(holder, plan.ench[i].lv)
            setCount++
          }
          if (mut && setCount > 0) {
            st.set(wantStored ? j.dc.STORED_ENCHANTMENTS : j.dc.ENCHANTMENTS, mut.toImmutable())
          }
        } catch (eEnch) {
          displayWarnOnce('ench', '인첸트 직접 세팅 실패 — 글린트·툴팁으로만 표시합니다: ' + eEnch)
        }
      }
    }
    if (plan.trim && registryAccess && j.trim && j.regs) {
      try {
        var mat = holderOfAccess(registryAccess, j, j.regs.TRIM_MATERIAL, plan.trim.material)
        var pat = holderOfAccess(registryAccess, j, j.regs.TRIM_PATTERN, plan.trim.pattern)
        if (mat && pat) st.set(j.dc.TRIM, new j.trim(mat, pat))
      } catch (eTrim) {
        displayWarnOnce('trim', '트림 직접 세팅 실패 — 기본 모습으로 표시합니다: ' + eTrim)
      }
    }
    if (plan.instrument && registryAccess && j.regs) {
      try {
        var inst = holderOfAccess(registryAccess, j, j.regs.INSTRUMENT, plan.instrument)
        if (inst) st.set(j.dc.INSTRUMENT, inst)
      } catch (eInst) {
        displayWarnOnce('instrument', '악기 직접 세팅 실패 — 기본 모습으로 표시합니다: ' + eInst)
      }
    }
    if (plan.potion && j.potionContents && j.builtIn && j.optional && j.collections) {
      try {
        var potOpt = j.optional.empty()
        if (plan.potion.id) {
          var potHolder = holderOfReg(j.builtIn.POTION, j, plan.potion.id)
          if (potHolder) potOpt = j.optional.of(potHolder)
        }
        var colOpt = j.optional.empty()
        if (plan.potion.color !== null && plan.potion.color !== undefined && j.integer) {
          colOpt = j.optional.of(j.integer.valueOf(plan.potion.color))
        }
        st.set(j.dc.POTION_CONTENTS, new j.potionContents(potOpt, colOpt, j.collections.emptyList()))
      } catch (ePot) {
        displayWarnOnce('potion', '포션 직접 세팅 실패 — 기본 모습으로 표시합니다: ' + ePot)
      }
    }
    if (j.component) {
      try {
        if (plan.customName) st.set(j.dc.CUSTOM_NAME, j.component.literal(plan.customName))
      } catch (eName) {
        displayWarnOnce('custom_name', '이름 직접 세팅 실패: ' + eName)
      }
      try {
        if (plan.itemName) st.set(j.dc.ITEM_NAME, j.component.literal(plan.itemName))
      } catch (eName2) {
        displayWarnOnce('item_name', '이름 직접 세팅 실패: ' + eName2)
      }
    }
  }

  // 화면 표시용 스택. registryAccess 는 클라이언트에서
  // mc.level.registryAccess() 를 넘긴다(없으면 글린트·툴팁 폴백).
  // 없는 ID·깨진 comps 여도 예외 없이 null 또는 기본 아이템을 돌려준다.
  function makeDisplayStack(itemId, count, comps, registryAccess) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!id || id === 'minecraft:air') return null
    if (!itemExists(id)) return null
    var plan = displayPlanOf(comps)
    var n = Math.max(1, Math.min(999, Math.floor(Number(count) || 1)))
    var st = null
    // plan.safe 는 허용 목록+값 검증을 통과한 것만 담는다 — 파서가
    // 레지스트리를 찾을 일이 없고, 깨진 값도 들어가지 않는다.
    try { st = Item.of(id + plan.safe) } catch (e) { st = null }
    if (!st) return null
    try { if (st.isEmpty()) return null } catch (e2) {}
    try {
      var gotId = String(st.id)
      if (gotId && gotId !== id) return null
    } catch (e3) {}
    attachDisplayComps(st, plan, registryAccess || null)
    try { st.setCount(n) } catch (e4) {}
    return st
  }

  function itemRec(stack) {
    if (!stack) return null
    var id = ''
    try { id = String(stack.id) } catch (e) { id = '' }
    if (!id || id === 'minecraft:air') return null
    var cnt = 1
    try { cnt = Math.max(1, Math.floor(Number(stack.getCount()))) } catch (e2) {}
    var comps = readComponents(stack)
    var name = ''
    try { name = String(stack.getHoverName().getString()) } catch (e3) { name = '' }
    if (!name) name = id
    var meta = metaOfStack(stack, comps)
    return {
      id: id,
      count: cnt,
      comps: comps,
      name: name,
      grade: meta.grade,
      enh: meta.enh,
      key: id + '\u0001' + compsKey(comps)
    }
  }

  function encodeItem(it) {
    if (!it) return ''
    return packRec([it.id, it.count, it.comps, it.name, it.grade, it.enh])
  }

  function decodeItem(line) {
    var f = unpackRec(line)
    if (f.length < 2) return null
    var id = String(f[0])
    if (!id) return null
    var comps = String(f.length > 2 ? f[2] : '')
    // 표시용 등급/강화는 전송된 문자열을 믿지 않고 컴포넌트(custom_data)에서 다시 읽는다
    var meta = metaOf(comps)
    return {
      id: id,
      count: Math.min(64, Math.max(1, Math.floor(numOf(f[1], 1)))),
      comps: comps,
      name: String(f.length > 3 && f[3] ? f[3] : id),
      grade: meta.grade,
      enh: meta.enh,
      key: id + '\u0001' + compsKey(comps)
    }
  }

  function encodeItems(list) {
    var out = []
    if (!list) return ''
    for (var i = 0; i < list.length; i++) {
      var rec = encodeItem(list[i])
      if (rec) out.push(rec)
    }
    return out.join('\n')
  }

  function decodeItems(text) {
    var lines = splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var it = decodeItem(lines[i])
      if (it) out.push(it)
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 등급 · 강화 단계 (Forge 쪽 NBT 키를 그대로 읽는다)
  // ══════════════════════════════════════════════════════════════
  var GRADE_FALLBACK = [
    { id: 'normal', name: '노말', color: (0xFFA8B0BE | 0), colorHi: (0xFFD8DEE9 | 0) },
    { id: 'uncommon', name: '고급', color: (0xFF63C08A | 0), colorHi: (0xFFB6F0CE | 0) },
    { id: 'rare', name: '레어', color: (0xFF6FB6FF | 0), colorHi: (0xFFC3E2FF | 0) },
    { id: 'epic', name: '에픽', color: (0xFFC77DFF | 0), colorHi: (0xFFEBD2FF | 0) },
    { id: 'unique', name: '유니크', color: (0xFFFFB23E | 0), colorHi: (0xFFFFE2A8 | 0) },
    { id: 'legendary', name: '레전드리', color: (0xFFFF8A3D | 0), colorHi: (0xFFFFD3AE | 0) },
    { id: 'mythic', name: '신화', color: (0xFFFF5470 | 0), colorHi: (0xFFFFC2CC | 0) }
  ]

  function gradeList() {
    try {
      var fs = global.ForgeShared
      if (fs && fs.GRADES && fs.GRADES.length > 0) return fs.GRADES
    } catch (e) {}
    return GRADE_FALLBACK
  }

  function gradeInfo(id) {
    var s = String(id === undefined || id === null ? '' : id).toLowerCase()
    var list = gradeList()
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === s) return list[i]
    }
    return null
  }

  function gradeName(id) {
    var g = gradeInfo(id)
    return g ? String(g.name) : '미확인'
  }

  function gradeColor(id) {
    var g = gradeInfo(id)
    if (g && g.color !== undefined) return (Number(g.color) | 0)
    return (0xFF9AA2AF | 0)
  }

  function gradeColorHi(id) {
    var g = gradeInfo(id)
    if (g && g.colorHi !== undefined) return (Number(g.colorHi) | 0)
    return (0xFFE7E9EE | 0)
  }

  // 최상위 컴포넌트 하나만 골라낸다. lore·custom_name 안에 적힌
  // 'fsys_grade:"mythic"' 같은 문자열로 등급을 위조할 수 없게 하기 위함이다.
  // 반환: 컴포넌트 값 문자열 (예: custom_data 의 '{fsys_grade:"rare",...}') 또는 ''
  function topComponent(comps, name) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    for (var i = 0; i < parts.length; i++) {
      var part = String(parts[i]).trim()
      var eq = part.indexOf('=')
      if (eq < 0) continue
      var key = part.substring(0, eq).trim()
      if (key === name || key === 'minecraft:' + name) return part.substring(eq + 1).trim()
    }
    return ''
  }

  // '{a:1,b:"x"}' 최상위 키의 원본 값 문자열
  function topKeyValue(objText, key) {
    var s = String(objText === undefined || objText === null ? '' : objText).trim()
    if (s.charAt(0) === '{' && s.charAt(s.length - 1) === '}') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    for (var i = 0; i < parts.length; i++) {
      var part = String(parts[i]).trim()
      var colon = -1
      var depth = 0
      var inStr = false
      for (var j = 0; j < part.length; j++) {
        var ch = part.charAt(j)
        if (inStr) { if (ch === '"') inStr = false; continue }
        if (ch === '"') inStr = true
        else if (ch === '{' || ch === '[') depth++
        else if (ch === '}' || ch === ']') depth--
        else if (ch === ':' && depth === 0) { colon = j; break }
      }
      if (colon < 0) continue
      var k = part.substring(0, colon).trim()
      if (k.charAt(0) === '"' && k.charAt(k.length - 1) === '"') k = k.substring(1, k.length - 1)
      if (k === key) return part.substring(colon + 1).trim()
    }
    return ''
  }

  function validGrade(raw) {
    var g = String(raw === undefined || raw === null ? '' : raw).toLowerCase()
    if (g === 'unidentified') return g
    return gradeInfo(g) ? g : ''
  }

  function validEnh(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (!(n > 0)) return 0
    return Math.min(20, n)
  }

  // 등급/강화는 minecraft:custom_data 컴포넌트 안의 fsys_grade/fsys_enh 만 인정한다
  function metaOf(comps) {
    var cd = topComponent(comps, 'custom_data')
    if (!cd) return { grade: '', enh: 0 }
    var gRaw = topKeyValue(cd, 'fsys_grade')
    if (gRaw.charAt(0) === '"' && gRaw.charAt(gRaw.length - 1) === '"') {
      try { gRaw = JSON.parse(gRaw) } catch (e) { gRaw = gRaw.substring(1, gRaw.length - 1) }
    }
    var eRaw = topKeyValue(cd, 'fsys_enh')
    return { grade: validGrade(gRaw), enh: validEnh(parseInt(eRaw, 10)) }
  }

  // 실제 스택에서는 컴포넌트 객체를 직접 읽는다 (문자열 파싱은 폴백)
  function metaOfStack(stack, comps) {
    try {
      if (stack && typeof stack.get === 'function') {
        var cd = stack.get('minecraft:custom_data')
        if (cd) {
          var tag = null
          try { tag = (typeof cd.copyTag === 'function') ? cd.copyTag() : cd } catch (eT) { tag = null }
          if (tag) {
            var g = ''
            var e = 0
            try { g = String(tag.getString('fsys_grade') || '') } catch (eG) {}
            try { e = Number(tag.getInt('fsys_enh')) } catch (eE) {
              try { e = Number(tag.getDouble('fsys_enh')) } catch (eE2) { e = 0 }
            }
            if (g || e) return { grade: validGrade(g), enh: validEnh(e) }
            return { grade: '', enh: 0 }
          }
        }
      }
    } catch (eAll) {}
    return metaOf(comps)
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 거래소 카테고리 분류
  // ══════════════════════════════════════════════════════════════
  var EQUIP_WORDS = ['sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'shears', 'bow', 'crossbow', 'trident',
    'mace', 'shield', 'helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'horse_armor',
    'fishing_rod', 'flint_and_steel', 'carrot_on_a_stick', 'warped_fungus_on_a_stick', 'brush', 'spyglass']
  var CONSUME_WORDS = ['potion', 'tipped_arrow', 'experience_bottle', 'honey_bottle', 'apple', 'bread',
    'steak', 'beef', 'porkchop', 'chicken', 'mutton', 'rabbit', 'cod', 'salmon', 'kelp', 'carrot',
    'potato', 'beetroot', 'melon', 'berries', 'berry', 'stew', 'soup', 'cookie', 'cake', 'pie',
    'chorus_fruit', 'milk_bucket', 'water_bucket', 'lava_bucket', 'totem', 'arrow', 'snowball', 'egg']
  var ENHANCE_WORDS = ['enhance_stone', 'magic_crystal', 'luck_gem', 'protect_stone', 'down_protect',
    'repair_kit', 'scroll']

  function hasWord(id, words) {
    for (var i = 0; i < words.length; i++) {
      if (id.indexOf(words[i]) >= 0) return true
    }
    return false
  }

  // 아이템 ID → 'equip' | 'consume' | 'material' | 'etc'
  function classify(itemId) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId).toLowerCase()
    if (!id) return 'etc'
    if (hasWord(id, EQUIP_WORDS)) return 'equip'
    if (hasWord(id, ENHANCE_WORDS)) return 'material'
    if (hasWord(id, CONSUME_WORDS)) return 'consume'
    if (id.indexOf('ingot') >= 0 || id.indexOf('nugget') >= 0 || id.indexOf('ore') >= 0 ||
        id.indexOf('raw_') >= 0 || id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0 ||
        id.indexOf('lapis') >= 0 || id.indexOf('quartz') >= 0 || id.indexOf('amethyst') >= 0 ||
        id.indexOf('netherite') >= 0 || id.indexOf('debris') >= 0 || id.indexOf('scrap') >= 0 ||
        id.indexOf('coal') >= 0 || id.indexOf('redstone') >= 0 || id.indexOf('copper') >= 0 ||
        id.indexOf('iron') >= 0 || id.indexOf('gold') >= 0 || id.indexOf('spur') >= 0 ||
        id.indexOf('bevel') >= 0 || id.indexOf('sprocket') >= 0 || id.indexOf('cog') >= 0 ||
        id.indexOf('crown') >= 0 || id.indexOf('stone') >= 0 || id.indexOf('dirt') >= 0 ||
        id.indexOf('sand') >= 0 || id.indexOf('gravel') >= 0 || id.indexOf('clay') >= 0 ||
        id.indexOf('log') >= 0 || id.indexOf('wood') >= 0 || id.indexOf('planks') >= 0 ||
        id.indexOf('glass') >= 0 || id.indexOf('brick') >= 0 || id.indexOf('wool') >= 0 ||
        id.indexOf('obsidian') >= 0 || id.indexOf('deepslate') >= 0 || id.indexOf('concrete') >= 0 ||
        id.indexOf('terracotta') >= 0 || id.indexOf('string') >= 0 || id.indexOf('leather') >= 0 ||
        id.indexOf('paper') >= 0 || id.indexOf('stick') >= 0 || id.indexOf('flint') >= 0 ||
        id.indexOf('bone') >= 0 || id.indexOf('slime') >= 0 || id.indexOf('gunpowder') >= 0) return 'material'
    return 'etc'
  }

  function categoryLabel(id) {
    var s = String(id === undefined || id === null ? '' : id)
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === s) return CATEGORIES[i].label
    }
    return '기타'
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 거래소 계산 — 서버·클라·QA 가 같은 식을 쓴다
  // ══════════════════════════════════════════════════════════════
  // 체결 총액 → 수수료 (거래소 수수료율 기준, 원 단위 내림)
  function feeOf(price) {
    var p = Math.max(0, Math.floor(Number(price) || 0))
    var fee = Math.floor(p * EXCHANGE.FEE_PCT / 100)
    if (fee > p) fee = p
    return fee
  }

  function netOf(price) {
    var p = Math.max(0, Math.floor(Number(price) || 0))
    return Math.max(0, p - feeOf(p))
  }

  global.TradeAuction = {
    VERSION: VERSION,
    TRADE: TRADE,
    EXCHANGE: EXCHANGE,
    STAGE: STAGE,
    CH: CH,

    // 숫자·돈
    fmtMoney: fmtMoney,
    fmtMoneyShort: fmtMoneyShort,
    parseMoney: parseMoney,
    fmtDuration: fmtDuration,
    fmtClock: fmtClock,
    fmtDate: fmtDate,

    // 코덱
    esc: esc,
    unesc: unesc,
    packRec: packRec,
    unpackRec: unpackRec,
    numOf: numOf,
    splitLines: splitLines,

    // 아이템
    compsKey: compsKey,
    splitTopLevel: splitTopLevel,
    itemExists: itemExists,
    itemIdFormatOk: itemIdFormatOk,
    makeStack: makeStack,
    makeDisplayStack: makeDisplayStack,
    displayComps: displayComps,
    enchantEntries: enchantEntries,
    enchantLines: enchantLines,
    itemRec: itemRec,
    encodeItems: encodeItems,
    decodeItems: decodeItems,

    // 등급
    gradeName: gradeName,
    gradeColor: gradeColor,
    gradeColorHi: gradeColorHi,
    topComponent: topComponent,
    topKeyValue: topKeyValue,
    metaOf: metaOf,

    // 거래소
    classify: classify,
    categoryLabel: categoryLabel,
    feeOf: feeOf,
    netOf: netOf,

    // 서버/클라가 채우는 런타임 자리 (startup 에서 키를 만들어 둔다)
    srv: {},
    cli: {}
  }
})()
