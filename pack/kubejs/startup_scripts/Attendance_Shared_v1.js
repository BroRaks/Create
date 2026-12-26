// kubejs/startup_scripts/Attendance_Shared_v1.js
// 📅 출석 체크 — 공통 정의 (서버·클라이언트가 함께 씀)
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   kubejs/startup_scripts/Attendance_Shared_v1.js    ← 이 파일 (상수 · 보상표 · 패킷 이름 · 텍스처 크기)
//   kubejs/server_scripts/Attendance_Server_v1.js     (출석 판정 · 보상 지급 · 명령어 /출석)
//   kubejs/client_scripts/Attendance_Client_v1.js     (28일 달력형 출석부 화면 · 도장 애니메이션)
//   kubejs/assets/kubejs/textures/gui/attendance_v1/  (출석부 PNG 12장 + 원화 아이콘은 gui/money_won.png)
//
// ── 다른 시스템과 완전히 분리되어 있습니다 ─────────────────────────
//   강화(Forge)·상점(Shop)·각인(Engrave)·감정(Appraise)의 파일을 고치지 않고,
//   따로 만든 세 파일만으로 동작합니다.
//   2026-12-26 형락님: 보상에서 아이템(강화석·파괴 방지석·하락 방지권·성공률 보석·마력 결정)을
//   전부 빼고 원(돈)만 지급합니다. 아래 ITEMS·ITEM_LABEL 표는 이미 쌓인 옛 수령 대기
//   (attn_pending)를 그대로 받아 갈 수 있게 복원용으로만 남겨 둡니다.
//
// ── 28일 출석부 ──────────────────────────────────────────────────
//   · 하루에 한 번, 실제 날짜가 바뀌면 다시 찍을 수 있습니다 (서버 날짜 기준).
//   · 도장은 1일차부터 차례대로 찍힙니다 — 하루를 빠져도 처음으로 돌아가지 않습니다.
//     (빠지면 그만큼 늦어질 뿐, 28칸을 채우면 보상은 그대로 받습니다)
//   · 28칸을 다 채우면 다음 사이클이 시작되고 1일차부터 다시 찍습니다. (사이클 번호는 계속 올라감)
//   · 7 · 14 · 21 · 28일차는 「완주 보상」 — 특별 배지와 큰 보상이 붙습니다.
//   · 연속 일수와 누적 일수는 따로 기록해서 화면에 보여 줍니다.
(() => {
  // ══════════════════════════════════════════════════════════════
  // 0. 기본 상수
  // ══════════════════════════════════════════════════════════════
  var A = {
    VERSION: 1,
    CYCLE: 28,          // 한 사이클 = 4주 × 7일
    WEEK: 7,
    OP_LEVEL: 2,        // /출석 초기화 · /출석 테스트 (OP 2 이상)
    // 저장 키 (player.persistentData / server.persistentData)
    KEY_CYCLE: 'attn_cycle',        // 지금 사이클 번호 (1부터)
    KEY_DAYS: 'attn_days',          // 이번 사이클에서 찍은 도장 수 (0~28)
    KEY_LAST: 'attn_last',          // 마지막 출석 날짜 'YYYY-MM-DD'
    KEY_TOTAL: 'attn_total',        // 누적 출석 일수 (전체 기간)
    KEY_STREAK: 'attn_streak',      // 연속 출석 일수
    KEY_BEST: 'attn_best',          // 최고 연속 기록
    KEY_PENDING: 'attn_pending',    // 옛 수령 대기 아이템 'stone:3|protect:1' (새 보상은 아이템이 없어 쌓이지 않음)
    KEY_OWED: 'attn_owed',          // 은행이 없을 때 못 준 금액
    KEY_CYCLES_DONE: 'attn_done',   // 완주한 사이클 수 (28일차 도장을 찍는 순간 +1)
    // 완주 횟수에 이미 반영한 사이클 번호 — 28일차에서 +1 하고, 다음 사이클 시작 때
    // 또 +1 하지 않기 위한 표시. 옛 데이터에는 없어서 0 으로 읽히고, 그 경우
    // days=28 인 옛 기록은 다음 출석(새 사이클 시작) 때 한 번만 반영된다.
    KEY_DONE_CYCLE: 'attn_done_cycle',
    KEY_ALL_TOTAL: 'attn_all_total' // 서버 전체 출석 수 (server.persistentData)
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 옛 보상 재료 — 지금 보상표(items)는 전부 비어 있습니다.
  //    옛 수령 대기(attn_pending) 복원·우편 이관에만 쓰는 표이고,
  //    ID 는 서버에 실제로 존재하는 그 아이템 그대로입니다.
  // ══════════════════════════════════════════════════════════════
  A.ITEMS = {
    stone: 'kubejs:enhance_stone',
    protect: 'kubejs:protect_stone',
    down: 'kubejs:down_protect',
    luck: 'kubejs:luck_gem',
    crystal: 'kubejs:magic_crystal'
  }
  A.ITEM_LABEL = {
    stone: '강화석',
    protect: '파괴 방지석',
    down: '하락 방지권',
    luck: '성공률 보석',
    crystal: '마력 결정'
  }
  // 툴팁·목록 글자색 (등급 느낌)
  A.ITEM_COLOR = {
    stone: 0xFF9FE07A | 0,
    protect: 0xFF8FD4FF | 0,
    down: 0xFFB6A8FF | 0,
    luck: 0xFFFFD36E | 0,
    crystal: 0xFFD9A6FF | 0
  }
  A.ITEM_ORDER = ['stone', 'crystal', 'down', 'protect', 'luck']

  // ══════════════════════════════════════════════════════════════
  // 2. 28일 보상표 — 원(돈)만 지급 (아이템 보상 없음)
  //    money : 원 (자체 '원' 지갑 global['RaksWallet'] 에 바로 입금)
  //    items : 위 ITEMS 의 키 → 개수 — 지금은 28일 전부 {} (아이템 보상 제거)
  //    mile  : 0 이면 일반, 7·14·21·28 이면 「완주 보상」
  //    v27 (2026-12-26 형락님): 강화석·파괴 방지석·하락 방지권·성공률 보석·마력 결정 등
  //     아이템 보상을 전부 빼고 돈만 주도록 변경. 28일 금액표도 총 1,000,000원에 맞춰
  //     계단식으로 재조정 (1주 18만 → 2주 22.5만 → 3주 27만 → 4주 32.5만, 주차 격차 1.8배 이내).
  //     1주 180,000 · 2주 225,000 · 3주 270,000 · 4주 325,000 = 28일 총 1,000,000원
  //     (하루 평균 ≈ 35,714원, 완주일 7·14·21·28일은 큰 보상).
  //     이전: 2026-12-22 v25 물가 연동 3배 — 28일 총 889,000원 + 재료.
  // ══════════════════════════════════════════════════════════════
  A.REWARDS = [
    { day: 1, money: 15000, items: {}, mile: 0 },
    { day: 2, money: 16000, items: {}, mile: 0 },
    { day: 3, money: 17000, items: {}, mile: 0 },
    { day: 4, money: 18000, items: {}, mile: 0 },
    { day: 5, money: 19000, items: {}, mile: 0 },
    { day: 6, money: 20000, items: {}, mile: 0 },
    { day: 7, money: 75000, items: {}, mile: 7 },

    { day: 8, money: 20000, items: {}, mile: 0 },
    { day: 9, money: 21000, items: {}, mile: 0 },
    { day: 10, money: 22000, items: {}, mile: 0 },
    { day: 11, money: 23000, items: {}, mile: 0 },
    { day: 12, money: 24000, items: {}, mile: 0 },
    { day: 13, money: 25000, items: {}, mile: 0 },
    { day: 14, money: 90000, items: {}, mile: 14 },

    { day: 15, money: 25000, items: {}, mile: 0 },
    { day: 16, money: 26000, items: {}, mile: 0 },
    { day: 17, money: 27000, items: {}, mile: 0 },
    { day: 18, money: 28000, items: {}, mile: 0 },
    { day: 19, money: 29000, items: {}, mile: 0 },
    { day: 20, money: 30000, items: {}, mile: 0 },
    { day: 21, money: 105000, items: {}, mile: 21 },

    { day: 22, money: 30000, items: {}, mile: 0 },
    { day: 23, money: 31000, items: {}, mile: 0 },
    { day: 24, money: 32000, items: {}, mile: 0 },
    { day: 25, money: 33000, items: {}, mile: 0 },
    { day: 26, money: 34000, items: {}, mile: 0 },
    { day: 27, money: 35000, items: {}, mile: 0 },
    { day: 28, money: 130000, items: {}, mile: 28 }
  ]

  // 완주(마일스톤) 지점 — 화면 위쪽 게이지의 4개 노드
  A.MILESTONES = [
    { day: 7, name: '첫 주 완주', short: '7일', color: 0xFFE8C87A | 0 },
    { day: 14, name: '2주 완주', short: '14일', color: 0xFF8FD4FF | 0 },
    { day: 21, name: '3주 완주', short: '21일', color: 0xFFD9A6FF | 0 },
    { day: 28, name: '한 달 완주', short: '28일', color: 0xFFFFB454 | 0 }
  ]

  // ══════════════════════════════════════════════════════════════
  // 3. 패킷 이름 (서버 ↔ 클라이언트)
  // ══════════════════════════════════════════════════════════════
  A.PACKET = {
    OPEN: 'attendance:open',        // 서버 → 클라이언트 : 출석부 상태 (창 열기/갱신)
    CLAIM: 'attendance:claim',      // 클라이언트 → 서버 : 출석 체크
    COLLECT: 'attendance:collect',  // 클라이언트 → 서버 : 수령 대기 보상 받기
    REFRESH: 'attendance:refresh',  // 클라이언트 → 서버 : 새로고침
    CLOSE: 'attendance:close'       // 클라이언트 → 서버 : 창 닫힘
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 텍스처 — kubejs/assets/kubejs/textures/gui/attendance_v1/
  //    ★ TEX_SIZE 는 PNG 실제 해상도와 반드시 같아야 합니다 (11인자 blit).
  // ══════════════════════════════════════════════════════════════
  A.TEX_BASE = 'kubejs:textures/gui/attendance_v1/'
  A.TEX = {
    window: A.TEX_BASE + 'window.png',
    page: A.TEX_BASE + 'page.png',
    cellOff: A.TEX_BASE + 'cell_off.png',
    cellOn: A.TEX_BASE + 'cell_on.png',
    cellToday: A.TEX_BASE + 'cell_today.png',
    stampGold: A.TEX_BASE + 'stamp_gold.png',
    stampRed: A.TEX_BASE + 'stamp_red.png',
    ribbon: A.TEX_BASE + 'ribbon.png',
    btnGold: A.TEX_BASE + 'btn_gold.png',
    btnOff: A.TEX_BASE + 'btn_off.png',
    chestLocked: A.TEX_BASE + 'chest_locked.png',
    chestLit: A.TEX_BASE + 'chest_lit.png',
    wax: A.TEX_BASE + 'wax_seal.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  A.TEX_SIZE = {
    window: [192, 192],
    page: [144, 144],
    cellOff: [144, 120],
    cellOn: [144, 120],
    cellToday: [144, 120],
    stampGold: [192, 192],
    stampRed: [192, 192],
    ribbon: [560, 112],
    btnGold: [192, 96],
    btnOff: [192, 96],
    chestLocked: [128, 128],
    chestLit: [128, 128],
    wax: [192, 192],
    money: [32, 32]
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 색 (0xAARRGGBB — 8자리는 반드시 | 0 으로 32비트 정수로 만듭니다)
  // ══════════════════════════════════════════════════════════════
  A.C = {
    ink: 0xFF14100A | 0,
    inkSoft: 0xFF241B10 | 0,
    leather: 0xFF2A2118 | 0,
    leatherHi: 0xFF3B2E20 | 0,
    gold: 0xFFE8C87A | 0,
    goldHi: 0xFFFFE9A8 | 0,
    goldDeep: 0xFF8A6520 | 0,
    goldDim: 0xFF9C7A45 | 0,
    parchment: 0xFFF1E2C0 | 0,
    parchment2: 0xFFE7D3A9 | 0,
    parchment3: 0xFFD8C08E | 0,
    textDark: 0xFF3A2A14 | 0,
    textSoft: 0xFF6B5636 | 0,
    textFaint: 0xFF9C8A6A | 0,
    crimson: 0xFFC0392B | 0,
    crimsonHi: 0xFFE8624E | 0,
    crimsonDeep: 0xFF7A1E16 | 0,
    green: 0xFF4E9E6A | 0,
    greenHi: 0xFF7BD88F | 0,
    silver: 0xFFB9C2D2 | 0,
    white: 0xFFFFFFFF | 0,
    black: 0xFF000000 | 0
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 도우미 함수 — 서버·클라이언트가 같은 표를 봅니다
  // ══════════════════════════════════════════════════════════════
  function clampDay(day) {
    var d = Math.floor(Number(day) || 0)
    if (d < 1) d = 1
    if (d > A.CYCLE) d = A.CYCLE
    return d
  }

  function rewardOf(day) {
    return A.REWARDS[clampDay(day) - 1]
  }

  function isMilestone(day) {
    return rewardOf(day).mile > 0
  }

  // 그날 보상 아이템을 [{key, id, label, count, color}] 로 — 표 순서(강화석 → 마력 결정 → …)를 지킨다
  // 지금 보상표는 items 가 전부 비어 있어 늘 빈 배열([])을 돌려준다
  function itemsOf(day) {
    var r = rewardOf(day)
    var out = []
    for (var i = 0; i < A.ITEM_ORDER.length; i++) {
      var k = A.ITEM_ORDER[i]
      var n = Math.floor(Number(r.items[k]) || 0)
      if (n <= 0) continue
      out.push({ key: k, id: A.ITEMS[k], label: A.ITEM_LABEL[k], count: n, color: A.ITEM_COLOR[k] })
    }
    return out
  }

  function itemCountOf(day) {
    var r = rewardOf(day)
    var n = 0
    for (var k in r.items) {
      if (Object.prototype.hasOwnProperty.call(r.items, k)) n += Math.floor(Number(r.items[k]) || 0)
    }
    return n
  }

  // 1,234,567 → '1,234,567'
  function money(n) {
    var v = Math.floor(Number(n) || 0)
    var neg = v < 0
    if (neg) v = -v
    var s = String(v)
    var out = ''
    var c = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      c++
      if (c % 3 === 0 && i > 0) out = ',' + out
    }
    return (neg ? '-' : '') + out
  }

  // 12,000 → '1만 2,000원' (좁은 칸용)
  function moneyShort(n) {
    var v = Math.floor(Number(n) || 0)
    if (v < 10000) return money(v) + '원'
    var man = Math.floor(v / 10000)
    var rest = v % 10000
    if (rest === 0) return money(man) + '만원'
    return String(man) + '만 ' + money(rest) + '원'
  }

  // 'stone:3|protect:1' ↔ [{key, count}] — 아이템을 못 받았을 때(수령 대기) 저장 형식
  // 같은 키가 여러 번 들어 있어도 하나로 합친다 (부분 수령 뒤 남은 개수를 셀 때
  // 키 단위로 비교하므로, 중복 키가 남아 있으면 지급/잔량이 어긋난다).
  var MAX_PENDING_PER_KEY = 100000

  function encodeItems(list) {
    var map = {}
    var order = []
    for (var i = 0; i < list.length; i++) {
      var k = String(list[i].key || list[i])
      var n = Math.floor(Number(list[i].count || 0))
      if (!n || n <= 0 || !A.ITEMS[k]) continue
      if (map[k] === undefined) { map[k] = 0; order.push(k) }
      map[k] = Math.min(MAX_PENDING_PER_KEY, map[k] + n)
    }
    var parts = []
    for (var j = 0; j < order.length; j++) {
      if (map[order[j]] > 0) parts.push(order[j] + ':' + map[order[j]])
    }
    return parts.join('|')
  }

  function decodeItems(text) {
    var out = []
    var byKey = {}
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var parts = s.split('|')
    for (var i = 0; i < parts.length; i++) {
      var seg = String(parts[i] || '')
      if (!seg) continue
      var idx = seg.indexOf(':')
      if (idx < 0) continue
      var k = seg.substring(0, idx)
      var n = parseInt(seg.substring(idx + 1), 10)
      if (!A.ITEMS[k] || isNaN(n) || n <= 0) continue
      if (byKey[k]) {
        byKey[k].count = Math.min(MAX_PENDING_PER_KEY, byKey[k].count + n)
      } else {
        var entry = { key: k, id: A.ITEMS[k], label: A.ITEM_LABEL[k], count: Math.min(MAX_PENDING_PER_KEY, n), color: A.ITEM_COLOR[k] }
        byKey[k] = entry
        out.push(entry)
      }
    }
    return out
  }

  // 같은 키를 합쳐서 저장 (수령 대기 누적)
  function mergeItems(text, addList) {
    var map = {}
    var order = []
    var base = decodeItems(text)
    var i = 0
    for (i = 0; i < base.length; i++) {
      if (map[base[i].key] === undefined) { map[base[i].key] = 0; order.push(base[i].key) }
      map[base[i].key] += base[i].count
    }
    for (i = 0; i < addList.length; i++) {
      var k = String(addList[i].key)
      if (!A.ITEMS[k]) continue
      if (map[k] === undefined) { map[k] = 0; order.push(k) }
      map[k] += Math.floor(Number(addList[i].count) || 0)
    }
    var out = []
    for (i = 0; i < order.length; i++) {
      out.push({ key: order[i], count: map[order[i]] })
    }
    return encodeItems(out)
  }

  function pendingTotal(text) {
    var list = decodeItems(text)
    var n = 0
    for (var i = 0; i < list.length; i++) n += list[i].count
    return n
  }

  // 같은 함수를 A(상수 묶음)에도 달아 둔다 — 서버·클라이언트가 A.xxx / GA.xxx 둘 다 쓸 수 있게
  A.rewardOf = rewardOf
  A.itemsOf = itemsOf
  A.itemCountOf = itemCountOf
  A.isMilestone = isMilestone
  A.money = money
  A.moneyShort = moneyShort
  A.encodeItems = encodeItems
  A.decodeItems = decodeItems
  A.mergeItems = mergeItems
  A.pendingTotal = pendingTotal

  global.Attendance = {
    A: A,
    rewardOf: rewardOf,
    itemsOf: itemsOf,
    itemCountOf: itemCountOf,
    isMilestone: isMilestone,
    money: money,
    moneyShort: moneyShort,
    encodeItems: encodeItems,
    decodeItems: decodeItems,
    mergeItems: mergeItems,
    pendingTotal: pendingTotal
  }

  console.info('[Attendance] 공통 정의 v' + A.VERSION + ' 준비 완료 — ' + A.CYCLE + '일 출석부 / 완주 ' +
    A.MILESTONES[0].day + '·' + A.MILESTONES[1].day + '·' + A.MILESTONES[2].day + '·' + A.MILESTONES[3].day + '일차')
})()
