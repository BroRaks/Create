// kubejs/server_scripts/ServerMonitor_Server_v1.js
// 📡 서버 모니터 HTTP API — 서버 (v1 · 2026-12-26)
//
// 필요: kubejs/startup_scripts/ServerMonitor_Shared_v1.js (global.ServerMonitorShared)
//       없으면 /reload 때 이전 서버 핸들을 찾지 못한다 (콘솔 경고 후 계속 진행).
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   경량 HTTP API. 폰(피클 미니앱 app.py)이 실시간 접속자와
//   채팅/입퇴장 로그를 읽고(GET), 채팅 메시지를 게임 안 전체 채팅으로 보낸다(POST /api/chat).
//   새 모드·jar 없이 KubeJS 안에 들어 있는 HTTP
//   라이브러리(dev.latvian.apps.tinyserver — KubeJS 자체 로컬 웹서버가 쓰는 라이브러리)로
//   전용 스레드에서만 응답한다. 게임 상태는 메인 스레드가 만들어 둔 스냅샷으로만 읽고
//   HTTP 응답 조립에는 게임 객체를 건드리지 않는다 (메인 틱 비차단). 발송 메시지는 큐에 넣고
//   다음 ServerEvents.tick 에서 메인 스레드가 꺼내 전체 방송한다.
//
// ── 왜 com.sun.net.httpserver 가 아닌가 ──────────────────────────
//   KubeJS 클래스 필터(kubejs.classfilter.txt)가 `- com.sun` · `- java.net` ·
//   `- java.io` · `- java.nio` 를 막아 Java.loadClass('com.sun.net.httpserver.HttpServer')
//   가 "Class is not allowed by class filter!" 로 실패한다 (필터는 모드 jar 안 파일로만
//   정해지고 kubejs/config 로는 바꿀 수 없다).
//   → KubeJS(2101.7.2)에 jarjar 로 동봉된 tiny-java-server 를 쓴다. 기능(라우팅·헤더·상태코드)은
//     같은 HTTP/1.1 서버이고, HTTPHandler·Supplier 구현은 JavaAdapter 로 한다.
//   → 주의: 이 라이브러리의 accept 루프는 바쁜 대기(spin) 방식이라 전용 스레드 1개가
//     CPU 한 코어를 계속 쓴다 (KubeJS 자체 로컬 웹서버도 같은 라이브러리·같은 특성).
//     설정의 enabled=false 로 완전히 끌 수 있다.
//   → 파일 읽기·쓰기도 KubeJS 필터에 막힌 java.io/java.nio 대신 마인크래프트 동봉
//     commons-io 의 FileUtils 를 쓴다 (EconAudit_Server_v1.js 와 같은 방식).
//
// ── 엔드포인트 (전부 토큰 필수 · UTF-8 JSON · Cache-Control: no-store) ──
//   GET /health                       → {"ok":true}
//   GET /status                       → { ok, serverTime, online, maxPlayers,
//                                          players:[{ name, uuid, dim, ping, joinedAt }] }
//   GET /chat?since=<id>&limit=<n>    → { ok, serverTime, lastId,
//                                          messages:[{ id, ts, type, player, text }] }
//                                       type = chat | join | leave · id 1씩 증가
//                                       링 버퍼 maxChat 건 · since(있으면 id > since)
//                                       limit 기본 100 · 최대 200 · 결과는 오래된 순
//                                       (since 없이 limit 보다 많으면 가장 최근 limit 건)
//   POST /api/chat  본문 { "message": "...", "sender": "형락"(선택) }
//                                       또는 { "text": "..." } · Content-Type: application/json
//                                    → 200 { ok:true, queued:true, sender, message }
//                                       앞뒤 공백 정리 · 제어문자/줄바꿈/§ 제거 · 1~200자
//                                       (sender 생략 시 "모니터" · 최대 16자)
//                                       다음 틱에 전체 방송: §b[<sender>] §f<message>
//                                       + 채팅 로그 버퍼에 type "chat" 으로 기록
//                                       rate limit 0.5초 1건 → 503 {"ok":false,"error":"rate_limited","retryAfterMs":...}
//                                       큐 64건 이상 쌓임 → 503 {"ok":false,"error":"busy"}
//                                       빈 메시지 → 400 {"ok":false,"error":"empty_message","field":"message"}
//                                       200자 초과 → 400 {"ok":false,"error":"too_long","field":"message","max":200}
//                                       본문 아님/JSON 아님 → 400 {"ok":false,"error":"bad_request","field":"body"}
//                                       본문 4096바이트 초과 → 413 {"ok":false,"error":"payload_too_large","max":4096}
//   인증: ?token=<토큰> 쿼리 또는 Authorization: Bearer <토큰>
//         불일치·누락 → 401 {"ok":false,"error":"unauthorized"}
//   GET 경로(/health·/status·/chat)의 POST·PUT·PATCH·DELETE → 405 + Allow: GET, HEAD
//   POST 경로(/api/chat)의 GET·PUT·PATCH·DELETE → 405 + Allow: POST
//           HEAD 는 라이브러리가 GET 결과에서 본문만 빼고 응답,
//           OPTIONS 는 라이브러리가 204 + Allow 로 자동 응답,
//           TRACE·CONNECT 는 라이브러리가 처리하지 않고 연결을 닫는다.
//   없는 경로 → 404 (라이브러리 기본 응답 text/plain "Not Found")
//   잘못된 since·limit(숫자가 아님) → 400 {"ok":false,"error":"bad_request","field":"since|limit"}
//
// ── 설정 파일: <서버 폴더>/config/raks_monitor.json (없으면 자동 생성) ──
//   { "enabled": true, "port": 25580, "bind": "0.0.0.0",
//     "token": "<SecureRandom 24바이트 hex 48자>", "maxChat": 200 }
//   · 토큰은 서버에서만 무작위 생성되고 Git 저장소에는 커밋하지 않는다.
//   · enabled=false 면 서버를 띄우지 않는다.
//   · 파일이 있는데 JSON 을 읽지 못하면 덮어쓰지 않고 서버를 시작하지 않는다 (콘솔 오류).
//
// ── 채팅 캡처 ─────────────────────────────────────────────────────
//   Profile_Server_v18.js 의 PlayerEvents.chat 이 채팅 포맷을 바꾸고 event.cancel() 을 부른다.
//   KubeJS 이벤트 버스는 cancel(EventExit) 뒤의 KubeJS 핸들러를 이어서 부르지 않으므로,
//   KubeJS 보다 먼저 도는 네오포지 ServerChatEvent 리스너(NativeEvents, NORMAL —
//   KubeJS chatReceived 는 LOW)로 원문을 먼저 캡처한다. Profile 스크립트는 건드리지 않는다.
//   입·퇴장은 PlayerEvents.loggedIn / loggedOut.
//
// ── 스레드 규칙 ──────────────────────────────────────────────────
//   HTTP 핸들러는 전용 스레드에서 실행된다. 공유 상태는 java.util.concurrent 객체
//   (AtomicLong · AtomicReference · Collections.synchronizedList)에만 두고,
//   HTTP 쪽은 미리 만든 JSON 문자열과 그 사본만 읽는다. 게임 객체는 메인 스레드에서만 접근.
//
// ── Rhino 규칙: var 만 · 화살표 함수/템플릿/for-of/구조분해 금지 · 문자열은 join ──
(function () {
  var TAG = '[RaksMonitor] '
  var CONFIG_REL = 'config/raks_monitor.json'
  var CFG_DIR_PARTS = ['config']
  var CFG_FILE_PARTS = ['config', 'raks_monitor.json']
  var HOLDER_KEY = 'http'
  var DEFAULT_PORT = 25580
  var DEFAULT_BIND = '0.0.0.0'
  var DEFAULT_MAX_CHAT = 200
  var MAX_CHAT_CAP = 2000
  var DEFAULT_LIMIT = 100
  var MAX_LIMIT = 200
  var TOKEN_BYTES = 24
  var JOIN_TEXT = '접속했습니다.'
  var LEAVE_TEXT = '퇴장했습니다.'
  var CLIENT_ERROR = '{"ok":false,"error":"internal"}'
  var UNAUTHORIZED_BODY = '{"ok":false,"error":"unauthorized"}'
  var NOT_ALLOWED_BODY = '{"ok":false,"error":"method_not_allowed"}'
  var INT_RE = /^-?[0-9]+$/
  var DIGITS_RE = /^[0-9]+$/
  // POST /api/chat (채팅 전송)
  var SEND_PATH = '/api/chat'
  var MAX_MESSAGE_LEN = 200
  var MAX_SENDER_LEN = 16
  var DEFAULT_SENDER = '모니터'
  var MAX_BODY_BYTES = 4096
  var RATE_LIMIT_MS = 500
  var MAX_PENDING = 64
  var MAX_DRAIN_PER_TICK = 20
  var SEP_CHAR = String.fromCharCode(1)
  var CTRL_RE = /[\u0000-\u001f\u007f]/g
  var SECTION_RE = /§.?/g
  var BRACKET_RE = /[\[\]]/g
  var MULTI_SPACE_RE = / {2,}/g

  // ───────────────────────── 공용 ─────────────────────────
  function safe(label, fn) {
    try { return fn() } catch (e) {
      try { console.error(TAG + label + ': ' + e) } catch (e2) {}
    }
    return undefined
  }

  // 민감한 값(토큰)을 '===' 로만 비교하지 않고 같은 길이 전체를 훑는다
  function cteq(a, b) {
    var x = String(a === undefined || a === null ? '' : a)
    var y = String(b === undefined || b === null ? '' : b)
    if (!x || !y) return false
    if (x.length !== y.length) return false
    var diff = 0
    for (var i = 0; i < x.length; i++) {
      if (x.charAt(i) !== y.charAt(i)) diff = 1
    }
    return diff === 0
  }

  // JSON 이스케이프에 쓰는 문자들 — KubeJS Rhino(2101.2.7)는 String.prototype.charCodeAt 이
  // 숫자 코드가 아니라 글자(charAt 과 같음)를 돌려주는 함정이 있어 코드값 대신 문자 비교·표로 처리한다.
  var CH_QUOTE = String.fromCharCode(34)
  var CH_BACKSLASH = String.fromCharCode(92)
  var CH_BS = String.fromCharCode(8)
  var CH_FF = String.fromCharCode(12)
  var CH_LF = String.fromCharCode(10)
  var CH_CR = String.fromCharCode(13)
  var CH_TAB = String.fromCharCode(9)
  var HEX_DIGITS = '0123456789abcdef'
  var CTRL_CHARS = (function () {
    var list = []
    for (var k = 0; k < 32; k++) list.push(String.fromCharCode(k))
    list.push(String.fromCharCode(127))
    return list.join('')
  })()

  // JSON 문자열 값 하나를 이스케이프해 따옴표째 돌려준다 (한글·따옴표·줄바꿈·제어문자)
  function jstr(s) {
    var t = String(s === undefined || s === null ? '' : s)
    var out = ['"']
    var start = 0
    var i = 0
    var ch = ''
    var esc = null
    var ci = -1
    var code = 0
    for (i = 0; i < t.length; i++) {
      ch = t.charAt(i)
      esc = null
      if (ch === CH_QUOTE) esc = '\\"'
      else if (ch === CH_BACKSLASH) esc = '\\\\'
      else if (ch === CH_BS) esc = '\\b'
      else if (ch === CH_FF) esc = '\\f'
      else if (ch === CH_LF) esc = '\\n'
      else if (ch === CH_CR) esc = '\\r'
      else if (ch === CH_TAB) esc = '\\t'
      if (esc !== null) {
        if (i > start) out.push(t.substring(start, i))
        out.push(esc)
        start = i + 1
      } else {
        ci = CTRL_CHARS.indexOf(ch)
        if (ci >= 0) {
          if (i > start) out.push(t.substring(start, i))
          code = (ci === 32) ? 127 : ci
          out.push('\\u00' + HEX_DIGITS.charAt(code >> 4) + HEX_DIGITS.charAt(code & 15))
          start = i + 1
        }
      }
    }
    if (start < t.length) out.push(t.substring(start))
    out.push('"')
    return out.join('')
  }

  // ───────────────────────── 보관 그릇 (reload 생존) ─────────────────────────
  var holder = null
  try {
    if (typeof global !== 'undefined' && global && global.ServerMonitorShared && typeof global.ServerMonitorShared === 'object') holder = global.ServerMonitorShared
  } catch (eHolder) { holder = null }
  if (!holder) {
    try { console.warn(TAG + ' global.ServerMonitorShared 가 없습니다 (startup_scripts/ServerMonitor_Shared_v1.js · 게임 재시작 필요). /reload 때 이전 HTTP 서버를 멈추지 못할 수 있습니다.') } catch (eHW) {}
  }

  // ───────────────────────── Java 클래스 ─────────────────────────
  var FileUtilsCls = null
  var SecureRandomCls = null
  var ArrayListCls = null
  var CollectionsCls = null
  var AtomicLongCls = null
  var AtomicReferenceCls = null
  var TimeUnitCls = null
  var HttpServerCls = null
  var HttpRequestCls = null
  var HttpHandlerCls = null
  var HttpMethodCls = null
  var HttpStatusCls = null
  var SupplierCls = null
  var ConcurrentLinkedQueueCls = null
  var classError = ''
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eC1) { classError = 'FileUtils: ' + eC1 }
  try { SecureRandomCls = Java.loadClass('java.security.SecureRandom') } catch (eC2) { classError = 'SecureRandom: ' + eC2 }
  try { ArrayListCls = Java.loadClass('java.util.ArrayList') } catch (eC3) { classError = 'ArrayList: ' + eC3 }
  try { CollectionsCls = Java.loadClass('java.util.Collections') } catch (eC4) { classError = 'Collections: ' + eC4 }
  try { AtomicLongCls = Java.loadClass('java.util.concurrent.atomic.AtomicLong') } catch (eC5) { classError = 'AtomicLong: ' + eC5 }
  try { AtomicReferenceCls = Java.loadClass('java.util.concurrent.atomic.AtomicReference') } catch (eC6) { classError = 'AtomicReference: ' + eC6 }
  try { TimeUnitCls = Java.loadClass('java.util.concurrent.TimeUnit') } catch (eC7) { classError = 'TimeUnit: ' + eC7 }
  try { HttpServerCls = Java.loadClass('dev.latvian.apps.tinyserver.HTTPServer') } catch (eC8) { classError = 'HTTPServer: ' + eC8 }
  try { HttpRequestCls = Java.loadClass('dev.latvian.apps.tinyserver.http.HTTPRequest') } catch (eC9) { classError = 'HTTPRequest: ' + eC9 }
  try { HttpHandlerCls = Java.loadClass('dev.latvian.apps.tinyserver.http.HTTPHandler') } catch (eC10) { classError = 'HTTPHandler: ' + eC10 }
  try { HttpMethodCls = Java.loadClass('dev.latvian.apps.tinyserver.http.HTTPMethod') } catch (eC11) { classError = 'HTTPMethod: ' + eC11 }
  try { HttpStatusCls = Java.loadClass('dev.latvian.apps.tinyserver.http.response.HTTPStatus') } catch (eC12) { classError = 'HTTPStatus: ' + eC12 }
  try { SupplierCls = Java.loadClass('java.util.function.Supplier') } catch (eC13) { classError = 'Supplier: ' + eC13 }
  try { ConcurrentLinkedQueueCls = Java.loadClass('java.util.concurrent.ConcurrentLinkedQueue') } catch (eC14) { classError = 'ConcurrentLinkedQueue: ' + eC14 }
  if (classError !== '') {
    try { console.error(TAG + ' 필요한 Java 클래스를 불러오지 못해 HTTP 서버를 시작하지 않습니다 — ' + classError) } catch (eCE) {}
    return
  }

  // ───────────────────────── 설정 파일 ─────────────────────────
  function fileOf(parts) {
    // 오버로드 모호성 때문에 시그니처 명시: getFile(String...) 확정
    return FileUtilsCls['getFile(java.lang.String[])'](parts)
  }

  function hex8(n) {
    var u = Number(n) >>> 0
    var s = u.toString(16)
    while (s.length < 8) s = '0' + s
    return s
  }

  // SecureRandom 24바이트 → hex 48자 (nextInt 6번 = 192비트, double 정밀도 손실 없음)
  function randomToken() {
    var sr = new SecureRandomCls()
    var parts = []
    var count = Math.ceil((TOKEN_BYTES * 8) / 32)
    for (var i = 0; i < count; i++) parts.push(hex8(sr.nextInt()))
    return parts.join('').toLowerCase()
  }

  function configText(cfg) {
    return ['{',
      '\n  "enabled": ' + (cfg.enabled ? 'true' : 'false') + ',',
      '\n  "port": ' + String(cfg.port) + ',',
      '\n  "bind": ' + jstr(cfg.bind) + ',',
      '\n  "token": ' + jstr(cfg.token) + ',',
      '\n  "maxChat": ' + String(cfg.maxChat),
      '\n}\n'].join('')
  }

  function writeConfig(cfg) {
    try {
      var dir = fileOf(CFG_DIR_PARTS)
      if (!dir.exists()) FileUtilsCls.forceMkdir(dir)
      var file = fileOf(CFG_FILE_PARTS)
      FileUtilsCls['writeStringToFile(java.io.File,java.lang.String,java.lang.String,boolean)'](file, configText(cfg), 'UTF-8', false)
      return true
    } catch (eW) {
      try { console.error(TAG + ' 설정 파일 쓰기 실패 (' + CONFIG_REL + '): ' + eW) } catch (eW2) {}
      return false
    }
  }

  function normalizeConfig(obj) {
    var src = obj || {}
    var cfg = {}
    var changed = false
    var p = 0
    var b = ''
    var tk = ''
    var mc = 0
    if (typeof src.enabled === 'boolean') cfg.enabled = src.enabled
    else { cfg.enabled = true; changed = true }
    p = Number(src.port)
    if (src.port !== undefined && src.port !== null && src.port !== '' && isFinite(p) && Math.floor(p) === p && p >= 1 && p <= 65535) cfg.port = Math.floor(p)
    else { cfg.port = DEFAULT_PORT; changed = true }
    b = (src.bind === undefined || src.bind === null) ? '' : String(src.bind).trim()
    if (b !== '') cfg.bind = b
    else { cfg.bind = DEFAULT_BIND; changed = true }
    tk = (src.token === undefined || src.token === null) ? '' : String(src.token).trim()
    if (tk.length >= 16) cfg.token = tk
    else { cfg.token = randomToken(); changed = true }
    mc = Number(src.maxChat)
    if (src.maxChat !== undefined && src.maxChat !== null && src.maxChat !== '' && isFinite(mc) && mc >= 10) {
      mc = Math.floor(mc)
      if (mc > MAX_CHAT_CAP) mc = MAX_CHAT_CAP
      cfg.maxChat = mc
    } else { cfg.maxChat = DEFAULT_MAX_CHAT; changed = true }
    return { cfg: cfg, changed: changed }
  }

  function loadConfig() {
    var file = null
    var exists = false
    var text = ''
    var obj = null
    var norm = null
    try {
      file = fileOf(CFG_FILE_PARTS)
      exists = !!file.exists() && !!file.isFile()
    } catch (e1) { exists = false }
    if (exists) {
      try { text = String(FileUtilsCls['readFileToString(java.io.File,java.lang.String)'](file, 'UTF-8')) } catch (e2) { text = '' }
      if (text && text.trim() !== '') {
        try { obj = JSON.parse(text) } catch (e3) { obj = null }
      }
      if (!obj || typeof obj !== 'object') {
        try { console.error(TAG + ' 설정 파일을 읽지 못했습니다 (' + CONFIG_REL + ') — JSON 형식을 확인하거나 파일을 지우면 새로 만듭니다. HTTP 서버를 시작하지 않습니다.') } catch (e4) {}
        return { ok: false }
      }
    } else {
      obj = null
    }
    norm = normalizeConfig(obj)
    if (!exists || norm.changed) writeConfig(norm.cfg)
    return { ok: true, cfg: norm.cfg, created: !exists }
  }

  var cfgInfo = loadConfig()
  if (!cfgInfo.ok) return
  var CFG = cfgInfo.cfg
  var PORT = Number(CFG.port)
  var BIND = String(CFG.bind)
  var TOKEN = String(CFG.token)
  var MAX_CHAT = Number(CFG.maxChat)

  if (!CFG.enabled) {
    try { console.info(TAG + ' 꺼져 있음 (enabled=false · config: ' + CONFIG_REL + ')') } catch (eDis) {}
    return
  }

  // ───────────────────────── 상태 (HTTP 스레드와 공유) ─────────────────────────
  var chatList = null
  var lastIdRef = null
  var statusRef = null
  var joinedMap = null
  var outQueue = null       // java.util.concurrent.ConcurrentLinkedQueue — HTTP 스레드가 넣고 메인 틱이 꺼낸다
  var lastSendRef = null    // AtomicLong — 마지막 발송 시각(ms) · rate limit
  var lastIdVal = 0
  var liveServer = null
  var tickCount = 19 // 첫 틱에 바로 스냅샷을 만들고(20), 그 뒤 20틱(약 1초)마다 갱신

  if (holder && holder.chat) {
    try { chatList = holder.chat } catch (eS1) { chatList = null }
  }
  if (!chatList) chatList = CollectionsCls.synchronizedList(new ArrayListCls())
  if (holder && typeof holder.lastId === 'number' && isFinite(holder.lastId) && holder.lastId > 0) lastIdVal = Math.floor(holder.lastId)
  if (holder && holder.joined && typeof holder.joined === 'object') joinedMap = holder.joined
  if (!joinedMap) joinedMap = {}
  if (holder && holder.outQueue) {
    try { outQueue = holder.outQueue } catch (eQ1) { outQueue = null }
  }
  if (!outQueue) outQueue = new ConcurrentLinkedQueueCls()
  if (holder && holder.lastSendRef) {
    try { lastSendRef = holder.lastSendRef } catch (eQ2) { lastSendRef = null }
  }
  if (!lastSendRef) lastSendRef = new AtomicLongCls(0)
  lastIdRef = new AtomicLongCls(Number(lastIdVal))
  statusRef = new AtomicReferenceCls(null)
  if (holder) {
    try {
      holder.chat = chatList
      holder.lastId = lastIdVal
      holder.joined = joinedMap
      holder.outQueue = outQueue
      holder.lastSendRef = lastSendRef
    } catch (eS2) {}
  }

  // ───────────────────────── 플레이어 읽기 ─────────────────────────
  function usernameOf(p) {
    if (!p) return ''
    try { var u = p.username; if (u !== undefined && u !== null && String(u) !== '') return String(u) } catch (e1) {}
    try { var n = p.getName(); if (n) return String(n.getString ? n.getString() : n) } catch (e2) {}
    try { var g = p.getGameProfile(); if (g) return String(g.getName()) } catch (e3) {}
    return ''
  }

  function uuidOf(p) {
    if (!p) return ''
    try { var a = p.getUUID(); if (a) return String(a) } catch (e1) {}
    try { var b = p.uuid; if (b) return String(b) } catch (e2) {}
    return ''
  }

  function dimOf(p) {
    if (!p) return ''
    try {
      var lv = p.level()
      if (lv) {
        var d = lv.dimension()
        if (d) {
          var loc = d.location()
          if (loc) return String(loc)
        }
      }
    } catch (e1) {}
    try {
      var lv2 = p.level
      if (lv2) {
        var d2 = lv2.dimension
        if (d2) {
          var dd = (typeof d2 === 'function') ? d2.call(lv2) : d2
          if (dd) {
            var loc2 = (typeof dd.location === 'function') ? dd.location() : dd.location
            if (loc2) return String(loc2)
          }
        }
      }
    } catch (e2) {}
    try {
      var d3 = p.dimension()
      if (d3) {
        var loc3 = d3.location()
        if (loc3) return String(loc3)
      }
    } catch (e3) {}
    try { return String(p.dimension) } catch (e4) {}
    return ''
  }

  function pingOf(p) {
    if (!p) return null
    try {
      var v = p.latency
      if (v !== undefined && v !== null) {
        var n = Number(v)
        if (!isNaN(n) && isFinite(n)) return Math.floor(n)
      }
    } catch (e1) {}
    try {
      var v2 = p.getLatency()
      if (v2 !== undefined && v2 !== null) {
        var n2 = Number(v2)
        if (!isNaN(n2) && isFinite(n2)) return Math.floor(n2)
      }
    } catch (e2) {}
    try {
      var pc = p.connection
      if (pc) {
        var v3 = pc.latency()
        var n3 = Number(v3)
        if (!isNaN(n3) && isFinite(n3)) return Math.floor(n3)
      }
    } catch (e3) {}
    return null
  }

  function joinedAtOf(key, now) {
    if (!key) return now
    var j = joinedMap[key]
    if (typeof j !== 'number' || !isFinite(j) || j <= 0) {
      j = now
      joinedMap[key] = j
    }
    return j
  }

  // ───────────────────────── 채팅·입퇴장 버퍼 ─────────────────────────
  function pushMessage(type, player, text) {
    var now = Date.now()
    var frag = ''
    lastIdVal = lastIdVal + 1
    frag = ['{"id":', String(lastIdVal), ',"ts":', String(now), ',"type":', jstr(type), ',"player":', jstr(player), ',"text":', jstr(text), '}'].join('')
    try { chatList.add(frag) } catch (eA) {}
    try {
      while (chatList.size() > MAX_CHAT) chatList.remove(0)
    } catch (eT) {}
    try { lastIdRef.set(Number(lastIdVal)) } catch (eL) {}
    if (holder) { try { holder.lastId = lastIdVal } catch (eS) {} }
  }

  function fragmentId(frag) {
    try {
      var s = String(frag)
      var c = s.indexOf(',')
      if (c < 7) return 0
      return Number(s.substring(6, c))
    } catch (e) { return 0 }
  }

  function onChatEvent(event) {
    if (!event) return
    var p = null
    var text = ''
    try { p = event.getPlayer() } catch (e1) {}
    if (!p) { try { p = event.player } catch (e2) {} }
    if (!p) return
    try { text = String(event.getRawText()) } catch (e3) {
      try { text = String(event.getMessage()) } catch (e4) { text = '' }
    }
    pushMessage('chat', usernameOf(p), text)
  }

  function onJoinEvent(event) {
    var p = null
    var nm = ''
    var uu = ''
    try { p = event.player } catch (e1) {}
    if (!p) return
    nm = usernameOf(p)
    uu = uuidOf(p)
    if (uu) joinedMap[uu] = Date.now()
    pushMessage('join', nm, JOIN_TEXT)
  }

  function onLeaveEvent(event) {
    var p = null
    try { p = event.player } catch (e1) {}
    if (!p) return
    pushMessage('leave', usernameOf(p), LEAVE_TEXT)
  }

  // ───────────────────────── /status 스냅샷 (메인 스레드) ─────────────────────────
  function refreshStatus(server) {
    if (!server) return
    var pieces = []
    var now = Date.now()
    var online = 0
    var arr = null
    var n = 0
    var i = 0
    var p = null
    var nm = ''
    var uu = ''
    var dm = ''
    var pg = null
    var ja = 0
    var mp = 0
    var mpv = null
    var mpn = 0
    var body = ''
    try { arr = server.players } catch (eP) { arr = null }
    if (arr) {
      try { n = Number(arr.size()) } catch (eS) { n = 0 }
      if (isNaN(n) || n < 0) n = 0
      for (i = 0; i < n; i++) {
        p = null
        try { p = arr.get(i) } catch (eG) { p = null }
        if (!p) continue
        nm = usernameOf(p)
        uu = uuidOf(p)
        dm = dimOf(p)
        pg = pingOf(p)
        ja = joinedAtOf(uu || nm, now)
        pieces.push(['{"name":', jstr(nm), ',"uuid":', jstr(uu), ',"dim":', jstr(dm), ',"ping":', (pg === null ? 'null' : String(pg)), ',"joinedAt":', String(ja), '}'].join(''))
        online++
      }
    }
    try {
      mpv = server.maxPlayers
      mpn = Number(mpv)
      if (!isNaN(mpn) && mpn > 0) mp = Math.floor(mpn)
    } catch (eM1) {}
    if (mp === 0) {
      try {
        mpv = server.getMaxPlayers()
        mpn = Number(mpv)
        if (!isNaN(mpn) && mpn > 0) mp = Math.floor(mpn)
      } catch (eM2) {}
    }
    body = ['{"ok":true,"serverTime":', String(now), ',"online":', String(online), ',"maxPlayers":', String(mp), ',"players":[', pieces.join(','), ']}'].join('')
    try { statusRef.set(body) } catch (eR) {}
  }

  // ───────────────────────── 모니터 채팅 발송 큐 (HTTP → 메인 틱) ─────────────────────────
  //   HTTP 핸들러 스레드는 outQueue 에 "sender\u0001message" 문자열만 넣는다.
  //   메인 스레드의 tickHandler 가 매 틱 꺼내 전체 방송(server.tell) + 채팅 버퍼에 기록한다.
  function drainOutbox(srv) {
    if (!srv || !outQueue) return
    var n = 0
    var item = null
    while (n < MAX_DRAIN_PER_TICK) {
      item = null
      try { item = outQueue.poll() } catch (e1) { break }
      if (item === null) break
      deliverOutboxItem(srv, String(item))
      n++
    }
  }

  function deliverOutboxItem(srv, raw) {
    var pos = raw.indexOf(SEP_CHAR)
    var sender = pos >= 0 ? raw.substring(0, pos) : DEFAULT_SENDER
    var message = pos >= 0 ? raw.substring(pos + 1) : raw
    if (message === '') return
    var line = '§b[' + sender + '] §f' + message
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') srv.tell(Text.of(line))
      else srv.tell(line)
    } catch (e1) {
      try { console.error(TAG + ' 채팅 방송 실패: ' + e1) } catch (e2) {}
    }
    try { pushMessage('chat', sender, message) } catch (e3) {}
  }

  function tickHandler(event) {
    var srv = null
    tickCount++
    try { srv = event.server } catch (e1) { srv = null }
    if (!srv) return
    safe('outbox', function () { drainOutbox(srv) })
    if (tickCount % 20 !== 0) return
    safe('status', function () { refreshStatus(srv) })
  }

  // ───────────────────────── HTTP 핸들러 (전용 스레드) ─────────────────────────
  function tokenFromRequest(req) {
    var qt = ''
    var auth = ''
    var low = ''
    try { qt = String(req.query('token').asString()) } catch (e1) { qt = '' }
    if (qt) return qt
    try { auth = String(req.header('Authorization').asString()) } catch (e2) { auth = '' }
    if (!auth) return ''
    low = auth.toLowerCase()
    if (low.indexOf('bearer ') === 0) return auth.substring(7).trim()
    return ''
  }

  function jsonResp(status, body) {
    return status.json(String(body)).header('Cache-Control', 'no-store')
  }

  function handleHealth(req) {
    try {
      if (!cteq(tokenFromRequest(req), TOKEN)) return jsonResp(HttpStatusCls.UNAUTHORIZED, '{"ok":false,"error":"unauthorized"}')
      return jsonResp(HttpStatusCls.OK, '{"ok":true}')
    } catch (e) {
      try { console.error(TAG + ' /health 처리 오류: ' + e) } catch (e2) {}
      return jsonResp(HttpStatusCls.INTERNAL_ERROR, CLIENT_ERROR)
    }
  }

  function handleStatus(req) {
    var body = null
    try {
      if (!cteq(tokenFromRequest(req), TOKEN)) return jsonResp(HttpStatusCls.UNAUTHORIZED, '{"ok":false,"error":"unauthorized"}')
      try { body = statusRef.get() } catch (eS) { body = null }
      if (!body) return jsonResp(HttpStatusCls.SERVICE_UNAVAILABLE, '{"ok":false,"error":"starting"}')
      return jsonResp(HttpStatusCls.OK, String(body))
    } catch (e) {
      try { console.error(TAG + ' /status 처리 오류: ' + e) } catch (e2) {}
      return jsonResp(HttpStatusCls.INTERNAL_ERROR, CLIENT_ERROR)
    }
  }

  function handleChat(req) {
    var sinceTxt = ''
    var limitTxt = ''
    var hasSince = false
    var since = 0
    var limit = DEFAULT_LIMIT
    var lastIdNow = 0
    var snap = null
    var pieces = []
    var total = 0
    var start = 0
    var from = 0
    var i = 0
    var j = 0
    var body = ''
    try {
      if (!cteq(tokenFromRequest(req), TOKEN)) return jsonResp(HttpStatusCls.UNAUTHORIZED, '{"ok":false,"error":"unauthorized"}')
      try { sinceTxt = String(req.query('since').asString()) } catch (e1) { sinceTxt = '' }
      try { limitTxt = String(req.query('limit').asString()) } catch (e2) { limitTxt = '' }
      sinceTxt = sinceTxt.trim()
      limitTxt = limitTxt.trim()
      if (sinceTxt !== '') {
        if (!INT_RE.test(sinceTxt)) return jsonResp(HttpStatusCls.BAD_REQUEST, '{"ok":false,"error":"bad_request","field":"since"}')
        since = Number(sinceTxt)
        hasSince = true
      }
      if (limitTxt !== '') {
        if (!DIGITS_RE.test(limitTxt)) return jsonResp(HttpStatusCls.BAD_REQUEST, '{"ok":false,"error":"bad_request","field":"limit"}')
        limit = Number(limitTxt)
        if (isNaN(limit)) limit = DEFAULT_LIMIT
        limit = Math.floor(limit)
        if (limit > MAX_LIMIT) limit = MAX_LIMIT
      }
      try { lastIdNow = Number(lastIdRef.get()) } catch (e3) { lastIdNow = 0 }
      if (isNaN(lastIdNow)) lastIdNow = 0
      try { snap = chatList.toArray() } catch (e4) { snap = null }
      if (snap && limit > 0) {
        total = Number(snap.length)
        start = hasSince ? total : 0
        if (hasSince) {
          for (i = 0; i < total; i++) {
            if (fragmentId(snap[i]) > since) { start = i; break }
          }
        }
        from = start
        if (total - from > limit) from = total - limit
        for (j = from; j < total; j++) pieces.push(String(snap[j]))
      }
      body = ['{"ok":true,"serverTime":', String(Date.now()), ',"lastId":', String(lastIdNow), ',"messages":[', pieces.join(','), ']}'].join('')
      return jsonResp(HttpStatusCls.OK, body)
    } catch (e) {
      try { console.error(TAG + ' /chat 처리 오류: ' + e) } catch (e2) {}
      return jsonResp(HttpStatusCls.INTERNAL_ERROR, CLIENT_ERROR)
    }
  }

  // ───────────────────────── POST /api/chat — 모니터에서 채팅 보내기 ─────────────────────────
  //   HTTP 스레드는 검증·정리만 하고 서버 상태를 직접 바꾸지 않는다.
  //   "sender\u0001message" 문자열을 outQueue 에 넣으면 다음 틱에 메인 스레드가 방송·기록한다.
  function cleanChatText(s) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(CTRL_RE, ' ')
    t = t.replace(SECTION_RE, '')
    t = t.replace(MULTI_SPACE_RE, ' ')
    return t.trim()
  }

  function cleanSender(s) {
    if (typeof s !== 'string') return DEFAULT_SENDER
    var t = String(s)
    t = t.replace(CTRL_RE, ' ')
    t = t.replace(SECTION_RE, '')
    t = t.replace(BRACKET_RE, '')
    t = t.replace(MULTI_SPACE_RE, ' ')
    t = t.trim()
    if (t.length > MAX_SENDER_LEN) t = t.substring(0, MAX_SENDER_LEN).trim()
    if (t === '') return DEFAULT_SENDER
    return t
  }

  function badRequestResp(field) {
    return jsonResp(HttpStatusCls.BAD_REQUEST, ['{"ok":false,"error":"bad_request","field":', jstr(field), '}'].join(''))
  }

  function rateLimitedResp(waitMs) {
    var w = Math.floor(Number(waitMs))
    if (isNaN(w) || w < 1) w = 1
    return jsonResp(HttpStatusCls.SERVICE_UNAVAILABLE,
      ['{"ok":false,"error":"rate_limited","retryAfterMs":', String(w), '}'].join('')).header('Retry-After', '1')
  }

  function handleChatSend(req) {
    var cl = -1
    var rawBody = ''
    var readOk = false
    var obj = null
    var msgRaw = null
    var message = ''
    var sender = DEFAULT_SENDER
    var now = 0
    var prev = 0
    var delta = 0
    var pending = 0
    var mb = null
    var body = ''
    try {
      try { cl = Number(req.header('Content-Length').asLong(-1)) } catch (e0) { cl = -1 }
      if (isNaN(cl)) cl = -1
      // 본문을 먼저 읽어 둔다 — 401 등으로 일찍 끝나도 keep-alive 연결에 본문이 남지 않게
      if (cl >= 0 && cl <= MAX_BODY_BYTES) {
        try {
          mb = req.mainBody()
          if (mb) rawBody = String(mb.text())
          readOk = true
        } catch (e1) { readOk = false }
      }
      if (!cteq(tokenFromRequest(req), TOKEN)) return jsonResp(HttpStatusCls.UNAUTHORIZED, UNAUTHORIZED_BODY)
      if (cl < 0) return badRequestResp('body')
      if (cl > MAX_BODY_BYTES) {
        return jsonResp(HttpStatusCls.CONTENT_TOO_LARGE,
          ['{"ok":false,"error":"payload_too_large","max":', String(MAX_BODY_BYTES), '}'].join(''))
      }
      if (!readOk) return badRequestResp('body')
      try { obj = JSON.parse(rawBody) } catch (e2) { obj = null }
      if (!obj || typeof obj !== 'object') return badRequestResp('body')
      if (typeof obj.message === 'string') msgRaw = obj.message
      else if (typeof obj.text === 'string') msgRaw = obj.text
      if (msgRaw === null) return badRequestResp('message')
      message = cleanChatText(msgRaw)
      if (message === '') return jsonResp(HttpStatusCls.BAD_REQUEST, '{"ok":false,"error":"empty_message","field":"message"}')
      if (message.length > MAX_MESSAGE_LEN) {
        return jsonResp(HttpStatusCls.BAD_REQUEST,
          ['{"ok":false,"error":"too_long","field":"message","max":', String(MAX_MESSAGE_LEN), '}'].join(''))
      }
      sender = cleanSender(obj.sender)

      // rate limit — 0.5초에 1건 · AtomicLong CAS 로 동시 요청 중 하나만 통과
      now = Date.now()
      try { prev = Number(lastSendRef.get()) } catch (e3) { prev = 0 }
      delta = now - prev
      if (delta >= 0 && delta < RATE_LIMIT_MS) return rateLimitedResp(RATE_LIMIT_MS - delta)
      try {
        if (!lastSendRef.compareAndSet(prev, now)) return rateLimitedResp(RATE_LIMIT_MS)
      } catch (e4) {}

      try { pending = Number(outQueue.size()) } catch (e5) { pending = 0 }
      if (pending >= MAX_PENDING) {
        return jsonResp(HttpStatusCls.SERVICE_UNAVAILABLE, '{"ok":false,"error":"busy"}').header('Retry-After', '1')
      }
      try { outQueue.add(String(sender) + SEP_CHAR + String(message)) } catch (e6) {
        try { console.error(TAG + ' 모니터 채팅 큐 적재 실패: ' + e6) } catch (e7) {}
        return jsonResp(HttpStatusCls.INTERNAL_ERROR, CLIENT_ERROR)
      }
      body = ['{"ok":true,"queued":true,"sender":', jstr(sender), ',"message":', jstr(message), '}'].join('')
      return jsonResp(HttpStatusCls.OK, body)
    } catch (e) {
      try { console.error(TAG + ' /api/chat 처리 오류: ' + e) } catch (e2) {}
      return jsonResp(HttpStatusCls.INTERNAL_ERROR, CLIENT_ERROR)
    }
  }

  function notAllowedResp(allow) {
    try {
      return HttpStatusCls.METHOD_NOT_ALLOWED.json(NOT_ALLOWED_BODY).header('Cache-Control', 'no-store').header('Allow', allow)
    } catch (e) {
      try { console.error(TAG + ' 405 처리 오류: ' + e) } catch (e2) {}
      return jsonResp(HttpStatusCls.METHOD_NOT_ALLOWED, NOT_ALLOWED_BODY)
    }
  }

  function handleNotAllowed(req) {
    return notAllowedResp('GET, HEAD')
  }

  function handleNotAllowedPostOnly(req) {
    return notAllowedResp('POST')
  }

  // ───────────────────────── HTTP 서버 기동/정지 ─────────────────────────
  function sleepMs(ms) {
    try { TimeUnitCls.MILLISECONDS.sleep(ms) } catch (e) {}
  }

  function stopServer() {
    var prev = null
    if (holder) { try { prev = holder[HOLDER_KEY] } catch (e1) { prev = null } }
    if (!prev) prev = liveServer
    if (prev) {
      try { prev.stop() } catch (e2) {
        try { console.error(TAG + ' HTTP 서버 중지 실패: ' + e2) } catch (e3) {}
      }
    }
    if (holder) { try { holder[HOLDER_KEY] = null } catch (e4) {} }
    liveServer = null
    return prev !== null
  }

  function createServer() {
    var srv = new HttpServerCls(new JavaAdapter(SupplierCls, { get: function () { return new HttpRequestCls() } }))
    srv.setServerName('RaksMonitor')
    srv.setAddress(BIND)
    srv.setPort(PORT)
    srv.setDaemon(true)
    var hHealth = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleHealth(req) } })
    var hStatus = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleStatus(req) } })
    var hChat = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleChat(req) } })
    var hSend = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleChatSend(req) } })
    var hNa = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleNotAllowed(req) } })
    var hNaPost = new JavaAdapter(HttpHandlerCls, { handle: function (req) { return handleNotAllowedPostOnly(req) } })
    var GET = HttpMethodCls.GET
    var POST = HttpMethodCls.POST
    var naMethods = [HttpMethodCls.POST, HttpMethodCls.PUT, HttpMethodCls.PATCH, HttpMethodCls.DELETE]
    var postNaMethods = [HttpMethodCls.GET, HttpMethodCls.PUT, HttpMethodCls.PATCH, HttpMethodCls.DELETE]
    var paths = ['/status', '/chat', '/health']
    var mi = 0
    var pi = 0
    srv.http(GET, '/health', hHealth)
    srv.http(GET, '/status', hStatus)
    srv.http(GET, '/chat', hChat)
    srv.http(POST, SEND_PATH, hSend)
    for (mi = 0; mi < naMethods.length; mi++) {
      for (pi = 0; pi < paths.length; pi++) {
        srv.http(naMethods[mi], paths[pi], hNa)
      }
    }
    for (mi = 0; mi < postNaMethods.length; mi++) {
      srv.http(postNaMethods[mi], SEND_PATH, hNaPost)
    }
    return srv
  }

  function startServer() {
    var hadPrev = stopServer()
    var attempts = hadPrev ? 12 : 3
    var a = 0
    var srv = null
    var got = 0
    var lastErr = ''
    for (a = 0; a < attempts; a++) {
      try {
        srv = createServer()
        got = Number(srv.start())
        if (!isNaN(got) && got > 0) {
          liveServer = srv
          if (holder) { try { holder[HOLDER_KEY] = srv } catch (eH) {} }
          return { ok: true, port: got, attempts: a + 1 }
        }
        lastErr = 'port=' + got
      } catch (eStart) {
        lastErr = String(eStart)
      }
      srv = null
      if (a < attempts - 1) sleepMs(60)
    }
    return { ok: false, error: lastErr, attempts: attempts }
  }

  // ───────────────────────── 이벤트 등록 ─────────────────────────
  function registerEvents() {
    try {
      if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
        // KubeJS PlayerEvents.chat(LOW) 보다 먼저 도는 네오포지 채팅 이벤트 (NORMAL)
        NativeEvents.onEvent('NORMAL', 'net.neoforged.neoforge.event.ServerChatEvent', function (event) {
          safe('chat', function () { onChatEvent(event) })
        })
      } else {
        try { console.warn(TAG + ' NativeEvents 가 없어 채팅 캡처를 등록하지 못했습니다.') } catch (eN) {}
      }
    } catch (eChatReg) { try { console.error(TAG + ' 채팅 이벤트 등록 실패: ' + eChatReg) } catch (e1) {} }
    try { PlayerEvents.loggedIn(function (event) { safe('join', function () { onJoinEvent(event) }) }) } catch (eJ) { try { console.error(TAG + ' loggedIn 등록 실패: ' + eJ) } catch (e2) {} }
    try { PlayerEvents.loggedOut(function (event) { safe('leave', function () { onLeaveEvent(event) }) }) } catch (eL) { try { console.error(TAG + ' loggedOut 등록 실패: ' + eL) } catch (e3) {} }
    try { ServerEvents.tick(function (event) { tickHandler(event) }) } catch (eT) { try { console.error(TAG + ' tick 등록 실패: ' + eT) } catch (e4) {} }
    try { ServerEvents.loaded(function (event) { safe('loaded', function () { refreshStatus(event.server) }) }) } catch (eLo) { try { console.error(TAG + ' loaded 등록 실패: ' + eLo) } catch (e5) {} }
    try { ServerEvents.unloaded(function (event) { safe('unloaded', function () { stopServer() }) }) } catch (eUn) { try { console.error(TAG + ' unloaded 등록 실패: ' + eUn) } catch (e6) {} }
  }

  // ───────────────────────── 시작 ─────────────────────────
  var startResult = startServer()
  if (!startResult.ok) {
    try { console.error(TAG + ' HTTP 서버를 시작하지 못했습니다 (' + BIND + ':' + PORT + '): ' + startResult.error) } catch (eSR) {}
    return
  }
  registerEvents()
  try {
    console.info(TAG + ' HTTP listening on ' + BIND + ':' + startResult.port + ' (config: ' + CONFIG_REL + ' — token 은 이 파일의 token 값)'
      + (startResult.attempts > 1 ? ' [재시도 ' + startResult.attempts + ']' : ''))
  } catch (eLog) {}
})()
