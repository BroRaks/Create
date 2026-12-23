// kubejs/startup_scripts/Mail_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함  — 공통 상수/도구 (startup)
//
//  필요 파일
//    startup_scripts/Mail_Shared_v1.js   ← 이 파일 (상수·코덱·아이템 도구)
//    server_scripts/Mail_Server_v1.js    (/우편함 — 저장소·발송·수령)
//    client_scripts/Mail_Client_v1.js    (우편함 화면 — 받은함 / 쓰기)
//    assets/kubejs/textures/gui/mail_parchment/*.png
//
//  ⚠ startup 스크립트가 바뀌면 게임을 **재시작**해야 합니다.
//  ⚠ global 의 '키' 는 startup 에서만 만들 수 있습니다(KubeJS 1.21 규칙).
//     그래서 여기서 global.Mail 을 통째로 만들고, 서버/클라 스크립트는
//     그 객체의 '속성'(아래 srv · cli 자리)만 채웁니다.
//
//  다른 스크립트(상점·거래·경매·모루·생활)와 완전히 분리된 독립 모듈입니다.
//  화폐는 자체 '원' 지갑(global['RaksWallet'] · server.persistentData, 표시 단위 `원`)이고,
//  이 모듈의 서버 파일이 지갑을 씁니다(2026-12-23 Create: Numismatics 제거).
//
//  다른 스크립트에서 쓰는 공용 함수 (docs/mail.md 참고)
  //    global.Mail.srv.sendSystemMail(server, { toUuid, toName, fromLabel, title, body,
//        items: [ItemStack 또는 {id,count,comps,name,grade,enh}], money, idemKey, expireDays })
//        → { ok, id, duplicate, code, why, items, money }  (오프라인 수신 가능, 스팸 제한 예외)
//    global.Mail.srv.sendTo(server, toUuid, toName, 제목, 내용, [아이템…], 돈)
//    global.Mail.srv.sendSystem(server, toUuid, toName, 제목, 내용, [아이템…], 돈)
//    global.Mail.srv.unread(server, uuid)
// ══════════════════════════════════════════════════════════════════════
(function () {
  var VERSION = 'Mail v1 (2026-12-16)'

  // ══════════════════════════════════════════════════════════════
  // 1. 규칙 값 — 서버·클라·QA 가 같은 숫자를 본다
  // ══════════════════════════════════════════════════════════════
  var CFG = {
    MAX_ATTACH: 4,              // 한 통에 넣을 수 있는 첨부 아이템 칸
    MAX_TITLE: 40,              // 제목 최대 글자
    MAX_BODY: 300,              // 내용 최대 글자
    MAX_MONEY: 1000000000,      // 한 통에 보낼 수 있는 최대 금액 (10억)
    MAX_BOX: 60,                // 한 사람 보관함 최대 우편 수 (일반 우편)
    MAX_BOX_HARD: 300,          // 시스템(경매 정산 등) 우편까지 허용하는 절대 상한
    KEEP_DAYS: 30,              // 수령을 마친 우편을 보관하는 기간(일)
    EXPIRE_DAYS: 30,            // 미수령 일반/관리 우편 만료(일) — 시스템 정산 우편은 기본 만료 없음
    SEND_COOLDOWN_MS: 3000,     // 일반 발송 쿨다운 (시스템 발송 예외)
    SEND_DAILY_MAX: 50,         // 일반 발송 일일 한도 (시스템 발송 예외)
    ADMIN_MAX_TARGETS: 200,     // 관리 발송 1회 최대 대상
    ADMIN_MAX_MONEY_EACH: 10000000,   // 관리 발송 1인당 최대 동봉 금액
    ADMIN_MAX_MONEY_TOTAL: 100000000, // 관리 발송 1회 총 동봉 금액 상한
    ADMIN_COOLDOWN_MS: 10000,   // 관리 발송 쿨다운
    ADMIN_DAILY_MAX: 20,        // 관리 발송 일일 한도
    MAX_STACK_COUNT: 10000,     // 첨부 1칸 최대 수량 (복사·오버플로 방지)
    // ── 우편 요금 (v25 물가 연동 · 유저→유저 일반 우편만 · 시스템/관리 발송은 면제) ──
    POSTAGE_FEE: 500,           // 기본 우편 발송비 — 일반 우편 1건마다 (첨부·송금이 없어도)
    TRANSFER_FEE_THRESHOLD: 10000, // 송금 수수료 면제 기준 — 이 금액까지는 0원
    TRANSFER_FEE_RATE: 5,       // 송금 수수료율(%) — 기준 초과분에 5% · 원 단위 내림
    NAME_MAX: 16,               // 닉네임 최대 글자 (자바 한도)
    TICK_CHECK: 100,            // 5초마다 정리 점검
    CLEAN_MS: 600000,           // 정리 주기 10분
    NEW_MS: 3 * 24 * 3600 * 1000, // '새 우편' 표시 기간 3일
    FRESH_MS: 1200,             // 화면에서 '방금 도착' 반짝임 시간
    ROWS_MIN: 3,
    PAGE_STEP: 1
  }

  // 패킷 채널
  var CH = {
    STATE: 'mail:state',        // S→C : 우편함 전체 상태
    ACT: 'mail:act',            // C→S : 동작 (쓰기·수령·삭제·읽음…)
    NEWS: 'mail:news'           // S→C : 새 편지 도착 알림(소리)
  }

  // 동작 이름 — 오타를 막으려고 한 곳에 모은다
  var ACT = {
    OPEN: 'open',
    REFRESH: 'refresh',
    READ: 'read',
    CLAIM: 'claim',
    CLAIM_ALL: 'claimall',
    DELETE: 'delete',
    SEND: 'send',
    ADMIN_OPEN: 'adminopen',   // (OP) 관리 발송 화면 열기
    ADMIN_SEND: 'adminsend'    // (OP) 서버 전체 선물 발송
  }

  // 탭 이름
  var TAB = {
    INBOX: 'inbox',
    WRITE: 'write',
    ADMIN: 'admin'             // (OP 전용) 관리 발송
  }

  // 관리 발송 받는 사람 선택 — 패킷 'targets' 한 칸으로 넘긴다
  //   '*'             → 서버 전체 (접속 중 + 명부의 오프라인)
  //   'uuid1,uuid2'   → 고른 사람만
  var PICK_ALL = '*'

  // ══════════════════════════════════════════════════════════════
  // 2. 화면 색 — 8자리 색은 반드시 | 0 (부호 있는 32비트 정수)
  // ══════════════════════════════════════════════════════════════
  var C = {
    dim: (0x9E000000 | 0),        // 화면 어둡게
    dim2: (0x60000000 | 0),
    shadow: (0x80000000 | 0),

    ink: (0xFF2A1D10 | 0),        // 양피지 위 잉크
    inkSoft: (0xFF5B4728 | 0),
    inkFaint: (0xFF866F4C | 0),

    paper: (0xFFF2E3C0 | 0),      // 편지지
    paperHi: (0xFFFFF7E2 | 0),
    paperDk: (0xFFD8C097 | 0),
    line: (0xFFC9AE7C | 0),       // 편지지 괘선

    leather: (0xFF2A1E12 | 0),
    leatherHi: (0xFF4A3419 | 0),
    leatherDk: (0xFF150E07 | 0),

    gold: (0xFFE3BE72 | 0),
    goldHi: (0xFFFFEDBC | 0),
    goldLo: (0xFF8E6A2C | 0),
    brass: (0xFFB6834A | 0),

    wax: (0xFFB3362B | 0),
    waxHi: (0xFFE36B52 | 0),
    waxDk: (0xFF74201A | 0),

    green: (0xFF6FBF8B | 0),
    greenHi: (0xFFAFF0C8 | 0),
    greenDk: (0xFF2C5E41 | 0),

    red: (0xFFD9564A | 0),
    redHi: (0xFFFF9184 | 0),
    redDk: (0xFF6E241D | 0),

    blue: (0xFF7FB4E8 | 0),
    white: (0xFFFBF3E2 | 0),
    gray: (0xFF9C907A | 0),
    grayDk: (0xFF5C5344 | 0),
    slotBg: (0xB3100B06 | 0),
    slotEdge: (0xFF6E5327 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 텍스처 — assets/kubejs/textures/gui/mail_parchment/*.png
  //    TEX_SIZE 는 PNG 픽셀 크기와 **정확히** 같아야 한다 (2배 해상도).
  //    클라는 11인자 blit 으로 논리 크기(절반)에 찍는다.
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/mail_parchment/'
  var TEX = {
    window: TEX_BASE + 'window.png',            // 창 9슬라이스
    shadow: TEX_BASE + 'window_shadow.png',     // 창 뒤 그림자
    title: TEX_BASE + 'title_plate.png',        // 제목 판
    tabOn: TEX_BASE + 'tab_on.png',             // 탭 (선택)
    tabOff: TEX_BASE + 'tab_off.png',           // 탭 (보통)
    panel: TEX_BASE + 'panel.png',              // 안쪽 양피지 판
    letter: TEX_BASE + 'letter.png',            // 편지지 9슬라이스
    slot: TEX_BASE + 'slot.png',                // 첨부 칸
    slotSel: TEX_BASE + 'slot_sel.png',         // 첨부 칸 (선택·호버)
    row: TEX_BASE + 'row.png',                  // 우편 한 줄
    rowSel: TEX_BASE + 'row_sel.png',           // 우편 한 줄 (선택)
    btnGold: TEX_BASE + 'btn_gold.png',         // 기본 단추
    btnGreen: TEX_BASE + 'btn_green.png',       // 수령 단추
    btnRed: TEX_BASE + 'btn_red.png',           // 삭제 단추
    btnOff: TEX_BASE + 'btn_off.png',           // 잠긴 단추
    chip: TEX_BASE + 'chip.png',                // 작은 표찰
    close: TEX_BASE + 'close.png',              // 닫기 X
    coin: TEX_BASE + 'coin.png',                // 원화 아이콘
    seal: TEX_BASE + 'seal.png',                // 밀랍 인장
    envelope: TEX_BASE + 'envelope.png',        // 봉투 그림
    stamp: TEX_BASE + 'stamp.png',              // 우표
    badgeNew: TEX_BASE + 'badge_new.png',       // 새 우편 점
    badgeGift: TEX_BASE + 'badge_gift.png',     // 첨부 있음 표
    scroll: TEX_BASE + 'scroll_knob.png'        // 스크롤 손잡이
  }
  var TEX_SIZE = {
    window: [1440, 800],
    shadow: [1440, 800],
    title: [560, 104],
    tabOn: [200, 88],
    tabOff: [200, 88],
    panel: [384, 384],
    letter: [512, 512],
    slot: [96, 96],
    slotSel: [96, 96],
    row: [512, 88],
    rowSel: [512, 88],
    btnGold: [384, 256],
    btnGreen: [384, 256],
    btnRed: [384, 256],
    btnOff: [384, 256],
    chip: [400, 72],
    close: [64, 64],
    coin: [64, 64],
    seal: [160, 160],
    envelope: [240, 160],
    stamp: [96, 120],
    badgeNew: [40, 40],
    badgeGift: [40, 40],
    scroll: [48, 96]
  }

  // 9슬라이스 경계 (원본 픽셀 기준) — 클라 blitNine 이 쓴다
  var NINE = {
    window: 96,
    panel: 48,
    letter: 64,
    row: 32,
    chip: 24,
    tabOn: 24,
    tabOff: 24
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 숫자 · 돈 · 시간
  // ══════════════════════════════════════════════════════════════
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function numOf(raw, defVal) {
    var n = Number(raw)
    if (!isFinite(n)) {
      var d = Number(defVal)
      return isFinite(d) ? d : 0
    }
    return n
  }

  // 1234567 → '1,234,567'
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

  // 좁은 자리용 — 1.2만 / 3억 4,000만
  function fmtMoneyShort(n) {
    var v = Math.floor(Number(n) || 0)
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000)
      var man = Math.floor((v % 100000000) / 10000)
      return man > 0 ? (eok + '억 ' + fmtMoney(man) + '만') : (eok + '억')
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
    if (!out) return 0
    if (out.length > 12) return -1
    var n = Number(out)
    if (!isFinite(n)) return -1
    return Math.floor(n)
  }

  // ── 우편 요금 계산 — 서버·클라·QA 가 이 함수 하나만 쓴다 (1원도 어긋나지 않게) ──
  //   · 기본 발송비 POSTAGE_FEE : 모든 일반 우편 1건마다 (첨부·송금 없어도)
  //   · 송금 수수료 transferFeeOf(amount) : TRANSFER_FEE_THRESHOLD 초과분의 TRANSFER_FEE_RATE % (원 단위 내림)
  //       예) 10,000원 → 0원 / 50,000원 → 2,000원 / 100,000원 → 4,500원
  //   · mailFeeOf(amount) = 기본 발송비 + 송금 수수료 (보내는 사람 총 차감 = 송금액 + mailFeeOf)
  //   · 받는 사람은 송금액 그대로 받는다 (수수료는 보내는 사람 부담)
  function postageFeeOf() {
    var n = Math.floor(Number(CFG.POSTAGE_FEE))
    if (!isFinite(n) || n < 0) n = 0
    return n
  }

  function transferFeeOf(amount) {
    var amt = Number(amount)
    if (!isFinite(amt)) return 0
    amt = Math.floor(amt)
    var over = amt - CFG.TRANSFER_FEE_THRESHOLD
    if (!(over > 0)) return 0
    var fee = Math.floor(over * CFG.TRANSFER_FEE_RATE / 100)
    if (!isFinite(fee) || fee < 0) fee = 0
    return fee
  }

  function mailFeeOf(amount) {
    return postageFeeOf() + transferFeeOf(amount)
  }

  function mailTotalCost(amount) {
    var amt = Number(amount)
    if (!isFinite(amt) || amt < 0) amt = 0
    return Math.floor(amt) + mailFeeOf(amt)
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

  // epoch ms → '방금' · '12분 전' · '3시간 전' · '2일 전'
  function fmtAgo(ms, now) {
    var t = Number(ms) || 0
    var n = Number(now) || t
    var d = Math.max(0, n - t)
    var min = Math.floor(d / 60000)
    if (min < 1) return '방금'
    if (min < 60) return min + '분 전'
    var h = Math.floor(min / 60)
    if (h < 24) return h + '시간 전'
    var day = Math.floor(h / 24)
    if (day < 30) return day + '일 전'
    return fmtDate(t)
  }

  // 초 → '12:34' (남은 시간)
  function fmtClock(ms) {
    var t = Math.max(0, Math.floor(Number(ms) || 0))
    var sec = Math.floor(t / 1000)
    var m = Math.floor(sec / 60)
    var s = sec % 60
    return pad2(m) + ':' + pad2(s)
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 문자열 코덱 — '|' 로 필드, '\n' 으로 레코드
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

  // 고른 대상 UUID 목록 → 패킷 문자열 (빈 값·중복 제거)
  function joinPicks(list) {
    var out = []
    var seen = {}
    var i
    if (!list) return ''
    for (i = 0; i < list.length; i++) {
      var s = trimStr(list[i])
      if (!s || s === PICK_ALL) continue
      if (seen[s]) continue
      seen[s] = 1
      out.push(s)
    }
    return out.join(',')
  }

  // 패킷 문자열 → { all: 전체 여부, ids: UUID 목록 }
  function parsePicks(raw) {
    var s = trimStr(raw)
    if (s === PICK_ALL) return { all: true, ids: [] }
    var ids = []
    if (s) {
      var parts = s.split(',')
      var seen = {}
      var i
      for (i = 0; i < parts.length; i++) {
        var u = trimStr(parts[i])
        if (!u || u === PICK_ALL) continue
        if (seen[u]) continue
        seen[u] = 1
        ids.push(u)
      }
    }
    return { all: false, ids: ids }
  }

  function trimStr(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var a = 0
    var b = s.length
    while (a < b) {
      var ch = s.charAt(a)
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\u00a0') a++
      else break
    }
    while (b > a) {
      var ch2 = s.charAt(b - 1)
      if (ch2 === ' ' || ch2 === '\t' || ch2 === '\n' || ch2 === '\r' || ch2 === '\u00a0') b--
      else break
    }
    return s.substring(a, b)
  }

  // 줄바꿈을 공백으로 눌러 한 줄로 만든다 (목록·미리보기용)
  function oneLine(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (s.indexOf('\n') < 0 && s.indexOf('\r') < 0 && s.indexOf('\t') < 0) return s
    return s.replace(/[\n\r\t]/g, ' ')
  }

  // 글자 폭 측정 함수로 줄바꿈 (한글은 글자 단위, 영문은 띄어쓰기 우선)
  function wrapText(text, maxW, measure) {
    var out = []
    var src = String(text === undefined || text === null ? '' : text)
    var paras = src.split('\n')
    for (var pi = 0; pi < paras.length; pi++) {
      var s = paras[pi]
      if (!s) { out.push(''); continue }
      var cur = ''
      var spaceAt = -1
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i)
        var test = cur + ch
        if (cur.length > 0 && measure(test) > maxW) {
          if (spaceAt >= Math.floor(cur.length * 0.55) && ch !== ' ') {
            out.push(cur.substring(0, spaceAt))
            cur = cur.substring(spaceAt + 1) + ch
          } else {
            out.push(cur)
            cur = ch
          }
          spaceAt = -1
        } else {
          cur = test
          if (ch === ' ') spaceAt = cur.length - 1
        }
      }
      if (cur) out.push(cur)
    }
    if (out.length === 0) out.push('')
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 아이템 — 1.21.1 data component 보존
  //    item 레코드: id · count · comps · name · grade · enh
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

  // 아이템의 컴포넌트 문자열 ('[enchantments={…}]' 또는 '')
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

  // 컴포넌트 순서 차이를 없앤 비교 키
  function compsKey(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    var norm = []
    for (var i = 0; i < parts.length; i++) {
      var t = trimStr(parts[i])
      if (t) norm.push(t)
    }
    norm.sort()
    return norm.join('\u00a7')
  }

  // ── 아이템 ID 존재 검사 ─────────────────────────────────────────
  //   Item.of('없는:아이디') 는 이 Rhino 빌드에서 try/catch 로 잡히지 않는 예외를 던진다.
  //   그래서 부르기 전에 레지스트리 목록으로 먼저 거른다.
  var ITEM_ID_SET = null
  var ITEM_ID_TRIED_AT = 0

  function itemIdSet() {
    if (ITEM_ID_SET) return ITEM_ID_SET
    // 실패를 영구 캐시하지 않는다 — 레지스트리가 늦게 준비되면 다시 시도한다(5초 간격).
    var nowTry = 0
    try { nowTry = Number(Date.now()) } catch (eNow) { nowTry = 0 }
    if (ITEM_ID_TRIED_AT && nowTry && (nowTry - ITEM_ID_TRIED_AT) < 5000) return null
    ITEM_ID_TRIED_AT = nowTry || 1
    var set = {}
    try {
      var list = Item.getTypeList()
      var n = 0
      try { n = Number(list.size()) } catch (eSize) { n = 0 }
      for (var i = 0; i < n; i++) {
        var one = list.get(i)
        if (one !== null && one !== undefined) set[String(one)] = 1
      }
    } catch (eList) {
      ITEM_ID_SET = null
      console.warn('[우편함] 아이템 ID 목록을 읽지 못했습니다 — 아이템 생성을 막습니다(fail-closed): ' + eList)
      return null
    }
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
    // 목록을 못 읽으면 Item.of(없는 아이디) 의 잡히지 않는 예외를 피하려고 '없음'으로 본다(fail-closed).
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
    var n = Math.max(1, Math.min(CFG.MAX_STACK_COUNT, Math.floor(Number(count) || 1)))
    var st = null
    if (c && c !== '[]') {
      try { st = Item.of(id + c) } catch (e) { st = null }
    } else {
      try { st = Item.of(id) } catch (e2) { st = null }
    }
    if (!st) return null
    try { if (st.isEmpty()) return null } catch (e3) {}
    try { st.setCount(n) } catch (e4) {}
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

  // ── 상태 패킷용 컴포넌트 축소 ───────────────────────────────────
  //   아이콘 표시에 필요한 컴포넌트만 클라이언트로 보낸다.
  //   enchantments 를 여기서 빼지 않는다 — 클라이언트가 파싱 전에
  //   떼어 내고(makeDisplayStack) 글린트·툴팁·직접 세팅에 쓴다.
  //   빼 버리면 툴팁 인첸트 표시와 글린트가 사라진다.
  //   (상자 내용물·책 본문 같은 큰 데이터와 고유 식별자가 패킷에 실리지 않는다)
  // damage/max_damage/custom_name/item_name/unbreakable 은 호버 툴팁의
  // 내구도(수치+바)와 커스텀 이름 표시에 필요해서 함께 보낸다.
  var VISUAL_COMPS = {
    'custom_model_data': 1, 'dyed_color': 1, 'trim': 1, 'enchantments': 1,
    'stored_enchantments': 1, 'potion_contents': 1, 'banner_patterns': 1,
    'base_color': 1, 'charged_projectiles': 1, 'instrument': 1,
    'ominous_bottle_amplifier': 1, 'suspicious_stew_effects': 1,
    'damage': 1, 'max_damage': 1, 'custom_name': 1, 'item_name': 1,
    'unbreakable': 1
  }

  function visualComps(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) !== '[' || s.charAt(s.length - 1) !== ']') return ''
    var parts = splitTopLevel(s.substring(1, s.length - 1), ',')
    var keep = []
    for (var i = 0; i < parts.length; i++) {
      var t = trimStr(parts[i])
      if (!t) continue
      var eq = t.indexOf('=')
      if (eq <= 0) continue
      var key = trimStr(t.substring(0, eq))
      var colon = key.lastIndexOf(':')
      var short = colon >= 0 ? key.substring(colon + 1) : key
      if (VISUAL_COMPS[short]) keep.push(t)
    }
    return keep.length ? ('[' + keep.join(',') + ']') : ''
  }

  // ── 관리 발송 복제 시 고유 식별자 제거 (가능 범위) ───────────────
  //   여러 명에게 복제되는 아이템에 uuid/unique/serial 류 식별자가 그대로
  //   복제되지 않게 지운다. 알려지지 않은 모드 고유 키까지는 보장하지 못한다.
  function scrubUniqueComps(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return s
    var out = s
    var re = /([,{])\s*"?[A-Za-z0-9_.-]*(?:uuid|unique|instance_id|serial|owner_id)[A-Za-z0-9_.-]*"?\s*:\s*(\[[^\]]*\]|"(?:[^"\\]|\\.)*"|\{[^}]*\}|[^,}\]]+)/gi
    var prev = ''
    var guard = 0
    while (prev !== out && guard < 8) {
      prev = out
      out = out.replace(re, '$1')
      guard++
    }
    out = out.replace(/,\s*,/g, ',').replace(/\{\s*,/g, '{').replace(/,\s*\}/g, '}')
    out = out.replace(/=\{\}/g, '={}')
    // custom_data 가 비었으면 통째로 제거
    if (out.indexOf('custom_data={}') >= 0 || out.indexOf('custom_data = {}') >= 0) {
      var inner = (out.charAt(0) === '[' && out.charAt(out.length - 1) === ']') ? out.substring(1, out.length - 1) : out
      var parts = splitTopLevel(inner, ',')
      var keep = []
      for (var i = 0; i < parts.length; i++) {
        var t = trimStr(parts[i])
        if (!t) continue
        if (/custom_data\s*=\s*\{\}$/.test(t)) continue
        keep.push(t)
      }
      out = keep.length ? ('[' + keep.join(',') + ']') : ''
    }
    if (out === '[]') return ''
    return out
  }

  // 짧은 해시 (멱등 키·불투명 참조용 — 보안용 아님)
  function hashStr(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var h1 = 2166136261
    var h2 = 5381
    for (var i = 0; i < s.length; i++) {
      // Rhino 에서는 charCodeAt 이 java.lang.Character 를 돌려줘 비트 연산에서
      // 0 으로 취급된다 — 같은 길이 문자열이 전부 같은 해시가 됐다 (대상 ref 충돌).
      // codePointAt 은 숫자를 돌려준다 (전용 서버 실측: '1'->49, '2'->50).
      var ch = 0
      try { ch = Number(s.codePointAt(i)) } catch (eCh) { ch = 0 }
      if (!isFinite(ch) || ch === 0) ch = (i + 1) * 131 + s.length
      h1 = Math.imul(h1 ^ ch, 16777619)
      h2 = Math.imul(h2, 33) ^ ch
    }
    function hex(h) {
      var t = (h >>> 0).toString(16)
      while (t.length < 8) t = '0' + t
      return t
    }
    return hex(h1) + hex(h2)
  }

  // ── 등급 — Forge 쪽 NBT(fsys_grade) 를 읽되, 없으면 기본 목록 ──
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
    if (!s) return null
    var list = gradeList()
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === s) return list[i]
    }
    return null
  }

  function gradeName(id) {
    var g = gradeInfo(id)
    return g ? String(g.name) : ''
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

  // 'fsys_enh:17' 를 찾아 17 을 돌려준다 (없으면 0)
  function numInComps(comps, key) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    var i = s.indexOf(key + ':')
    if (i < 0) return 0
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ } else break
    }
    if (!out) return 0
    var n = parseInt(out, 10)
    return isNaN(n) ? 0 : n
  }

  // 'fsys_grade:"mythic"' → mythic
  function strInComps(comps, key) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '"') break
      out += ch
      j++
    }
    return out
  }

  function metaOf(comps) {
    return {
      grade: strInComps(comps, 'fsys_grade'),
      enh: numInComps(comps, 'fsys_enh')
    }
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
    var meta = metaOf(comps)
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
    return {
      id: id,
      count: Math.max(1, Math.floor(numOf(f[1], 1))),
      comps: String(f.length > 2 ? f[2] : ''),
      name: String(f.length > 3 && f[3] ? f[3] : id),
      grade: String(f.length > 4 ? f[4] : ''),
      enh: Math.floor(numOf(f.length > 5 ? f[5] : 0, 0)),
      key: id + '\u0001' + compsKey(f.length > 2 ? f[2] : '')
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
  // 7. 공개
  // ══════════════════════════════════════════════════════════════
  global.Mail = {
    VERSION: VERSION,
    CFG: CFG,
    CH: CH,
    ACT: ACT,
    TAB: TAB,
    C: C,
    NINE: NINE,
    PICK_ALL: PICK_ALL,
    TEX_BASE: TEX_BASE,
    TEX: TEX,
    TEX_SIZE: TEX_SIZE,

    // 숫자·돈·시간
    clampInt: clampInt,
    numOf: numOf,
    fmtMoney: fmtMoney,
    fmtMoneyShort: fmtMoneyShort,
    parseMoney: parseMoney,
    postageFeeOf: postageFeeOf,
    transferFeeOf: transferFeeOf,
    mailFeeOf: mailFeeOf,
    mailTotalCost: mailTotalCost,
    pad2: pad2,
    fmtDate: fmtDate,
    fmtAgo: fmtAgo,
    fmtClock: fmtClock,

    // 문자열
    esc: esc,
    unesc: unesc,
    packRec: packRec,
    unpackRec: unpackRec,
    splitLines: splitLines,
    trimStr: trimStr,
    oneLine: oneLine,
    wrapText: wrapText,
    joinPicks: joinPicks,
    parsePicks: parsePicks,

    // 아이템
    bracketPart: bracketPart,
    compsFromItemString: compsFromItemString,
    readComponents: readComponents,
    splitTopLevel: splitTopLevel,
    compsKey: compsKey,
    itemExists: itemExists,
    itemIdFormatOk: itemIdFormatOk,
    visualComps: visualComps,
    scrubUniqueComps: scrubUniqueComps,
    hashStr: hashStr,
    makeStack: makeStack,
    makeDisplayStack: makeDisplayStack,
    displayComps: displayComps,
    enchantEntries: enchantEntries,
    enchantLines: enchantLines,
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
    numInComps: numInComps,
    strInComps: strInComps,
    metaOf: metaOf,

    // 서버/클라가 채우는 런타임 자리 (startup 에서 키를 만들어 둔다)
    srv: {},
    cli: {}
  }
})()
