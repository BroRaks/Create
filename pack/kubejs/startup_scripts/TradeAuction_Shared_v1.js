// kubejs/startup_scripts/TradeAuction_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🤝 안전 거래 · 📈 서버 거래소 — 공통 상수/도구 (startup)
//     (구 경매장 상수/채널은 레거시 마이그레이션·호환용으로 남겨 둔다)
//
//  필요 파일
//    startup_scripts/TradeAuction_Shared_v1.js  ← 이 파일 (상수·코덱·아이템 도구)
//    server_scripts/Trade_Server_v1.js          (/거래 — 1:1 안전 거래)
//    server_scripts/Exchange_Server_v1.js       (/거래소 · /경매 — 서버 거래소)
//    client_scripts/Trade_Client_v1.js          (거래 창)
//    client_scripts/Exchange_Client_v1.js       (거래소 창)
//    assets/kubejs/textures/gui/trade_v1/*.png, auction_v1/*.png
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
    MIN_MONEY_STEP: 1,       // 금액 단위 1원
    TICK_CHECK: 20,          // 1초마다 거리·시간 확인
    REQ_KEEP_MS: 5000        // 처리된 거래창 상태를 메모리에 남기는 시간(중복 클릭 방지)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 경매장 상수
  // ══════════════════════════════════════════════════════════════
  var AUCTION = {
    FEE_PCT: 5,                 // 낙찰 수수료 5% (판매자 정산에서 차감)
    MIN_PRICE: 100,             // 시작가 최소 100원
    MAX_PRICE: 1000000000,      // 시작가·즉시구매가 최대 10억
    BUYOUT_MIN_PCT: 120,        // 즉시구매가는 시작가의 120% 이상 (실수 방지)
    BID_STEP_PCT: 5,            // 최소 입찰 상승폭 5%
    MAX_LISTINGS: 8,            // 한 사람이 동시에 올릴 수 있는 경매 수
    MAX_MAIL: 40,               // 수령함 최대 칸
    TICK_CHECK: 100,            // 5초마다 만료 정산
    PAGE_SIZE: 5,
    DURATIONS: [
      { id: '12h', label: '12시간', ms: 12 * 3600 * 1000, short: '12h' },
      { id: '24h', label: '24시간', ms: 24 * 3600 * 1000, short: '1일' },
      { id: '48h', label: '48시간', ms: 48 * 3600 * 1000, short: '2일' }
    ],
    DEFAULT_DURATION: '12h',
    CATEGORIES: [
      { id: 'all', label: '전체' },
      { id: 'equip', label: '장비' },
      { id: 'material', label: '재료·강화' },
      { id: 'consume', label: '소모품' },
      { id: 'etc', label: '기타' }
    ],
    SORTS: [
      { id: 'end', label: '마감 임박' },
      { id: 'cheap', label: '최저가' },
      { id: 'expensive', label: '최고가' },
      { id: 'new', label: '최신' }
    ],
    // 경매 상태
    ST_LIVE: 'live',
    ST_SOLD: 'sold',
    ST_UNSOLD: 'unsold',
    ST_CANCELLED: 'cancelled'
  }

  // ══════════════════════════════════════════════════════════════
  // 2-b. 거래소 상수 (구 경매장을 대체 — AUCTION 은 마이그레이션용으로 유지)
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
    CATEGORIES: AUCTION.CATEGORIES,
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
    AUCTION_STATE: 'auction:state',
    AUCTION_ACT: 'auction:act',
    AUCTION_NEWS: 'auction:news', // S→C : 낙찰/유찰 알림(소리) — 레거시
    EXCHANGE_STATE: 'exchange:state', // S→C : 거래소 창 상태
    EXCHANGE_ACT: 'exchange:act',     // C→S : 동작 (open/refresh/place_sell/place_buy/fill/cancel/mailbox)
    EXCHANGE_NEWS: 'exchange:news'    // S→C : 체결/취소/만료 알림(소리)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 숫자·돈
  // ══════════════════════════════════════════════════════════════
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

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
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '%') out += '%25'
      else if (ch === '|') out += '%7C'
      else if (ch === '\n') out += '%0A'
      else if (ch === '\r') out += '%0D'
      else out += ch
    }
    return out
  }

  function unesc(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (s.indexOf('%') < 0) return s
    var out = ''
    var i = 0
    while (i < s.length) {
      var ch = s.charAt(i)
      if (ch === '%' && i + 2 < s.length) {
        var code = s.substring(i + 1, i + 3).toUpperCase()
        if (code === '25') { out += '%'; i += 3; continue }
        if (code === '7C') { out += '|'; i += 3; continue }
        if (code === '0A') { out += '\n'; i += 3; continue }
        if (code === '0D') { out += '\r'; i += 3; continue }
      }
      out += ch
      i++
    }
    return out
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
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var escCh = false
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        cur += ch
        if (escCh) escCh = false
        else if (ch === '\\') escCh = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; cur += ch; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; cur += ch; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; cur += ch; continue }
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue }
      cur += ch
    }
    if (cur.length > 0 || out.length > 0) out.push(cur)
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
      console.warn('[거래/경매] 아이템 ID 목록을 읽지 못했습니다 — 확인될 때까지 아이템 생성을 막습니다: ' + eList)
      return null
    }
    if (n <= 0) return null
    ITEM_ID_SET = set
    return set
  }

  function itemExists(itemId) {
    var set = itemIdSet()
    // 목록을 못 읽으면 fail-close — 없는 ID 로 Item.of 를 불러 잡히지 않는 예외를 내는 것보다
    // 아이템 생성을 막는 쪽이 안전하다 (목록은 5초마다 다시 읽는다)
    if (!set) return false
    return set[String(itemId)] === 1
  }

  // Item.of 1인자 규칙 — 컴포넌트가 있으면 'id[comps]' 한 덩어리로 넘긴다
  function makeStack(itemId, count, comps) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!id || id === 'minecraft:air') return null
    if (!itemExists(id)) return null
    var c = String(comps === undefined || comps === null ? '' : comps)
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
  // 7. 경매 카테고리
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
    for (var i = 0; i < AUCTION.CATEGORIES.length; i++) {
      if (AUCTION.CATEGORIES[i].id === s) return AUCTION.CATEGORIES[i].label
    }
    return '기타'
  }

  function sortLabel(id) {
    var s = String(id === undefined || id === null ? '' : id)
    for (var i = 0; i < EXCHANGE.SORTS.length; i++) {
      if (EXCHANGE.SORTS[i].id === s) return EXCHANGE.SORTS[i].label
    }
    for (var j = 0; j < AUCTION.SORTS.length; j++) {
      if (AUCTION.SORTS[j].id === s) return AUCTION.SORTS[j].label
    }
    return EXCHANGE.SORTS[0].label
  }

  function durationOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    for (var i = 0; i < AUCTION.DURATIONS.length; i++) {
      if (AUCTION.DURATIONS[i].id === s) return AUCTION.DURATIONS[i]
    }
    return AUCTION.DURATIONS[0]
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 거래소/경매 계산 — 서버·클라·QA 가 같은 식을 쓴다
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

  // 다음 입찰 최소 금액 — 현재가의 5% (최소 1원), 첫 입찰은 시작가
  function minNextBid(topBid, startPrice) {
    var top = Math.max(0, Math.floor(Number(topBid) || 0))
    var start = Math.max(0, Math.floor(Number(startPrice) || 0))
    if (top <= 0) return start
    var step = Math.ceil(top * AUCTION.BID_STEP_PCT / 100)
    if (step < 1) step = 1
    return top + step
  }

  function validBid(amount, topBid, startPrice, buyout) {
    var a = Math.floor(Number(amount) || 0)
    if (a <= 0) return { ok: false, why: '금액을 입력해 주세요.' }
    if (a > AUCTION.MAX_PRICE) return { ok: false, why: '금액이 너무 큽니다.' }
    var min = minNextBid(topBid, startPrice)
    if (a < min) return { ok: false, why: '최소 ' + fmtMoney(min) + '원 이상 입찰해야 합니다.' }
    if (buyout > 0 && a >= buyout) return { ok: false, why: '즉시구매가(' + fmtMoney(buyout) + '원) 이상은 「즉시구매」로 사세요.' }
    return { ok: true, why: '' }
  }

  global.TradeAuction = {
    VERSION: VERSION,
    TRADE: TRADE,
    AUCTION: AUCTION,
    EXCHANGE: EXCHANGE,
    STAGE: STAGE,
    CH: CH,

    // 숫자·돈
    clampInt: clampInt,
    fmtMoney: fmtMoney,
    fmtMoneyShort: fmtMoneyShort,
    parseMoney: parseMoney,
    fmtDuration: fmtDuration,
    fmtClock: fmtClock,
    fmtDate: fmtDate,
    pad2: pad2,

    // 코덱
    esc: esc,
    unesc: unesc,
    packRec: packRec,
    unpackRec: unpackRec,
    numOf: numOf,
    splitLines: splitLines,

    // 아이템
    bracketPart: bracketPart,
    compsFromItemString: compsFromItemString,
    readComponents: readComponents,
    compsKey: compsKey,
    splitTopLevel: splitTopLevel,
    itemExists: itemExists,
    makeStack: makeStack,
    itemRec: itemRec,
    encodeItem: encodeItem,
    decodeItem: decodeItem,
    encodeItems: encodeItems,
    decodeItems: decodeItems,

    // 등급
    GRADE_FALLBACK: GRADE_FALLBACK,
    gradeList: gradeList,
    gradeInfo: gradeInfo,
    gradeName: gradeName,
    gradeColor: gradeColor,
    gradeColorHi: gradeColorHi,
    // 구버전 호환용 — 이제 custom_data 안에서만 찾는다 (로어 위조 방지)
    numInComps: function (comps, key) {
      var cd = topComponent(comps, 'custom_data')
      return cd ? (parseInt(topKeyValue(cd, key), 10) || 0) : 0
    },
    strInComps: function (comps, key) {
      var cd = topComponent(comps, 'custom_data')
      if (!cd) return ''
      var v = topKeyValue(cd, key)
      if (v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') {
        try { return String(JSON.parse(v)) } catch (e) { return v.substring(1, v.length - 1) }
      }
      return v
    },
    topComponent: topComponent,
    topKeyValue: topKeyValue,
    metaOf: metaOf,
    metaOfStack: metaOfStack,

    // 경매
    classify: classify,
    categoryLabel: categoryLabel,
    sortLabel: sortLabel,
    durationOf: durationOf,
    feeOf: feeOf,
    netOf: netOf,
    minNextBid: minNextBid,
    validBid: validBid,

    // 서버/클라가 채우는 런타임 자리 (startup 에서 키를 만들어 둔다)
    srv: {},
    cli: {}
  }
})()
