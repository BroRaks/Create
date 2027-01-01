// kubejs/startup_scripts/Menu_Shared_v1.js
// 🧭 메뉴 · 8탭 공용 정의 (v1.1 · 2026-12-22)
//
//   · 왼쪽 8탭 사이드 독(캐릭터 · 능력치 · 스킬 · 생활 · 상점 · 파티 · 도감 · 메뉴)의 순서·라벨·아이콘
//     (2026-12-22 형락님: "인벤토리 사이드에 능력치 아래에 스킬탭 만들자" → 능력치 아래 '스킬' 추가)
//   · 메뉴 화면 왼쪽 아이콘 카드(분류별 4열)의 목록
//   · 메뉴 화면 오른쪽 '켜고 끄기' 설정 정의 · 기본값 · 저장 파일 키
//   · 클라 ↔ 서버 채널 : menu:pref(설정 동기화) · menu:open(/메뉴 명령)
//   · client_scripts 가 채우는 다리 그릇 : global.MenuCore.cli · global.MenuCore.cfg
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   startup_scripts/Menu_Shared_v1.js    ← 이 파일 (탭 · 카드 · 설정 정의 · 채널)
//   server_scripts/Menu_Server_v1.js     (/메뉴 명령 · 설정 동기화 · 청소 알림음 설정 저장)
//   client_scripts/Menu_Client_v1.js     (메뉴 · 능력치 · 도감 · 안내 화면 · 설정 파일 저장)
global.MenuCore = (function () {
  var VERSION = 1

  // ── 왼쪽 8탭 사이드 독 ─────────────────────────────────────
  //   9탭(캐릭터·상점·거래소·우편함·생활·지도·파티·출석·랭킹)을 7탭으로 줄이고
  //   출석·랭킹·거래소·우편함·지도는 새 '메뉴' 화면 안으로 옮겼다 (2026-12-20 형락님).
  //   2026-12-22 — '능력치' 아래에 전용 '스킬' 탭(SkillTab_Client_v1.js)을 더해 8탭.
  //   glyph 는 life_parchment/icons.png 48x48 셀의 이름.
  //   'skill' 글리프 = 아틀라스 빈 칸(288,192)에 새로 그린 금테 두른 남보라 마력 별 문장.
  var TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  // 서브 화면(출석 · 랭킹 · 거래소 · 우편함 · 그룹 보이스 · 메뉴 메인)은 왼쪽 독에서
  //   '메뉴' 탭이 활성으로 보인다.
  var MENU_TAB = 'menu'
  // 2026-12-28 형락님 — 인벤토리 사이드 탭을 월드(차원)별로 분리:
  //   · 생활 월드(그 밖): 캐릭터 · 생활 · 상점 · 낚시 · 파티 · 도감 · 메뉴  (7탭 — 능력치·스킬 숨김)
  //   · 모험(kubejs:rrpg)·보스(kubejs:rrpg_boss) 월드: 캐릭터 · 능력치 · 스킬 · 생활 · 모험상점 · 파티 · 도감 · 메뉴 (8탭 — 상점·낚시 숨김)
  //   2027-01-01 형락님 — 상인 NPC 3명을 없애고 모험/보스 월드 독에 「모험상점」 탭(통합 모험 상점 RS-A)을 더했다.
  //   (생활 월드는 기존 7탭 그대로 — 서로 격리)
  var FISHING_TAB = { id: 'fishing', label: '낚시', glyph: 'fishing' }
  var ADVENTURE_SHOP_TAB = { id: 'adventureshop', label: '모험상점', glyph: 'coinbag' }
  var ADVENTURE_DIMS = { 'kubejs:rrpg': 1, 'kubejs:rrpg_boss': 1 }
  // 차원 표기 정리 — 'kubejs:rrpg' · 'ResourceKey[minecraft:dimension / kubejs:rrpg]' · ResourceLocation 모두 'namespace:path' 로
  function normalizeDim(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    return s.replace(/^\s+|\s+$/g, '')
  }
  function isAdventureDim(dim) {
    var d = normalizeDim(dim)
    return ADVENTURE_DIMS[d] === 1
  }
  // 차원(dim)에 맞는 인벤토리 사이드 탭 목록 (각 탭 객체는 TABS 의 원본 참조 — 새 배열만 반환)
  function tabsForDim(dim) {
    var adv = isAdventureDim(dim)
    var out = []
    out.push(TABS[0])                         // 캐릭터
    if (adv) { out.push(TABS[1]); out.push(TABS[2]) }   // 능력치 · 스킬 (모험/보스만)
    out.push(TABS[3])                         // 생활
    if (adv) out.push(ADVENTURE_SHOP_TAB)     // 모험상점 (모험/보스 월드만)
    if (!adv) { out.push(TABS[4]); out.push(FISHING_TAB) }   // 상점 · 낚시 (생활 월드만)
    out.push(TABS[5]); out.push(TABS[6]); out.push(TABS[7])   // 파티 · 도감 · 메뉴
    return out
  }
  // 이 차원에서 탭이 숨겨지는지 (숨긴 탭을 여는 클릭/단축 경로를 막을 때 쓴다)
  function isTabHiddenInDim(id, dim) {
    var adv = isAdventureDim(dim)
    if (adv) return id === 'shop' || id === 'fishing'
    return id === 'stats' || id === 'skill' || id === 'adventureshop'
  }

  // ── 왼쪽 7탭 독 세로 배치 (2026-12-20 형락님) ─────────────
  //   "이거 사이드도 맨위에 부터 시작하고 메뉴만 제일아래로"
  //   위 6탭(캐릭터·능력치·생활·상점·파티·도감)은 창 맨 위에서 시작하고,
  //   마지막 '메뉴' 탭 1개만 창 맨 아래에 고정한다.
  //     탭 한 칸 48×28 · 간격 2(step 30) · 위/아래 여백 14px
  //     302 창: 14..192 (6탭) · 260..288 (메뉴)   ← 도감↔메뉴 사이 68px
  //     316 창: 14..192 (6탭) · 274..302 (메뉴)   ← 도감↔메뉴 사이 82px
  //     340 창: 14..192 (6탭) · 298..326 (메뉴)   ← 도감↔메뉴 사이 106px
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_TAB_W = 48
  var DOCK_TAB_H = 28
  var DOCK_GAP = 2
  var DOCK_STEP = DOCK_TAB_H + DOCK_GAP   // 30

  // index번째 탭의 창 기준 세로 위치
  //   h = 창 높이 · count = 탭 수(기본 7) · tabH/step = 짧은 화면용 compact 값
  function dockTabY(index, h, count, tabH, step) {
    var n = (count && count > 0) ? count : TABS.length
    var th = (tabH && tabH > 0) ? tabH : DOCK_TAB_H
    var st = (step && step > 0) ? step : (th + DOCK_GAP)
    if (n > 0 && index >= n - 1) return Math.round(h - DOCK_BOTTOM - th)
    return DOCK_TOP + Math.round(index * st)
  }

  // 7탭 전체 사각형 (창 기준 x=0 · w=48)
  function dockTabRects(h, count, tabH, step) {
    var n = (count && count > 0) ? count : TABS.length
    var th = (tabH && tabH > 0) ? tabH : DOCK_TAB_H
    var out = []
    for (var i = 0; i < n; i++) {
      out.push({ x: 0, y: dockTabY(i, h, n, th, step), w: DOCK_TAB_W, h: th })
    }
    return out
  }

  // ── 메뉴 왼쪽 아이콘 카드 ──────────────────────────────────
  //   icon 은 life_parchment/icons.png 아이콘 이름, voiceIcons 쪽은 atlas:'voice'.
  //   mic(마이크 설정) = Plasmo Voice 음성 설정 화면(예전 C 단축키) — 2026-12-21 형락님
  //   실제 서버에 있는 기능만 — 누르면 바로 그 화면이 열린다.
  var CATEGORIES = [
    {
      label: '소통 · 경제',
      items: [
        { id: 'mail', label: '우편함', icon: 'mail' },
        { id: 'attendance', label: '출석', icon: 'calendar' },
        { id: 'exchange', label: '거래소', icon: 'scales' },
        { id: 'ranking', label: '랭킹', icon: 'crown' },
        { id: 'fishsale', label: '낚시', icon: 'coin' }
      ]
    },
    {
      label: '이동 · 모험',
      items: [
        { id: 'map', label: '지도', icon: 'map' },
        { id: 'chunk', label: '영토 보호', icon: 'shield' },
        { id: 'voice', label: '그룹 보이스', icon: 'mic', atlas: 'voice' },
        { id: 'rename', label: '이름변경', icon: 'sort_name' }
      ]
    },
    {
      label: '안내 · 기타',
      items: [
        { id: 'rules', label: '서버 안내', icon: 'book' },
        { id: 'keys', label: '조작 안내', icon: 'check' },
        { id: 'pause', label: 'ESC 메뉴', icon: 'gear' },
        { id: 'mic', label: '마이크 설정', icon: 'wave', atlas: 'voice' }
      ]
    }
  ]

  // ── 오른쪽 '켜고 끄기' 설정 ────────────────────────────────
  //   실제로 동작하는 클라이언트 설정만 둔다 (더미 토글 금지).
  //     cleanupSound  청소 알림음      — 서버 ItemCleanup_Server 가 player persistentData 로 확인
  //     cleanupBanner 청소 배너        — ItemCleanup_Client 가 그리기 전에 확인
  //     chatTab       채팅 기본 탭     — Chat_Client 탭 [전체·파티·귀속말·시스템] 중 기본
  //     hotkeyFix     겹친 키 자동 정리 — HotkeyLayout_Client 가 접속 시 1회 정리할지
  //     jeiAutoHide   JEI 자동 숨김     — JeiToggle_Client 가 월드 입장 시 JEI 를 끌지
  var SETTINGS = [
    { id: 'cleanupSound', label: '청소 알림음', kind: 'toggle', def: 1 },
    { id: 'cleanupBanner', label: '청소 배너', kind: 'toggle', def: 1 },
    { id: 'chatTab', label: '채팅 기본 탭', kind: 'cycle', values: ['전체', '파티', '시스템'], def: 0 },
    { id: 'hotkeyFix', label: '겹친 키 자동 정리', kind: 'toggle', def: 1 },
    { id: 'jeiAutoHide', label: 'JEI 자동 숨김', kind: 'toggle', def: 1 }
  ]
  // 채팅 기본 탭 순환값(0 전체 · 1 파티 · 2 시스템) → Chat_Client 탭 번호
  //   Chat_Client 탭 5종: 전체0 · 일반1 · 파티2 · 귓속말3 · 시스템4 (2026-12-20 일반 탭 추가)
  var CHAT_TAB_IDS = [0, 2, 4]

  // ── 채널 (클라 ↔ 서버) ─────────────────────────────────────
  var CH = {
    PREF: 'menu:pref',   // 클라 → 서버 { key, value }  설정 동기화 (서버가 확인하는 설정)
    OPEN: 'menu:open'    // 서버 → 클라 {}  /메뉴 명령으로 메뉴 열기
  }

  // ── 클라이언트 설정 파일 ───────────────────────────────────
  //   게임 폴더/config/.raks-menu-v1.txt  (패처 보존 영역 config/** 안)
  //   "key=value" 한 줄씩.
  var CFG_DIR = 'config'
  var CFG_FILE = '.raks-menu-v1.txt'

  // 서버가 저장해 두고 읽는 설정 키 (Menu_Server → player.persistentData)
  var PREF_KEYS = { cleanupSound: true }
  function isPrefKey(key) { return !!PREF_KEYS[String(key || '')] }
  function prefStoreKey(key) { return 'raks_menu_' + String(key || '') }

  // 클라이언트 메모리 설정 — Menu_Client 가 파일에서 읽어 채운다 (기본값은 여기서)
  var cfg = {}
  function settingById(id) {
    for (var i = 0; i < SETTINGS.length; i++) {
      if (SETTINGS[i].id === id) return SETTINGS[i]
    }
    return null
  }
  function defaultCfg() {
    var out = {}
    for (var i = 0; i < SETTINGS.length; i++) out[SETTINGS[i].id] = SETTINGS[i].def
    return out
  }
  cfg = defaultCfg()

  // 설정 정수값 — 범위를 벗어나면 기본값 (실제 스크립트들이 그대로 불러 쓴다)
  function cfgInt(id) {
    var def = settingById(id)
    var d = def ? def.def : 0
    var v = 0
    try { v = cfg[id] } catch (e) { v = d }
    v = Number(v)
    if (isNaN(v)) v = d
    v = Math.floor(v)
    if (def && def.kind === 'toggle') return v ? 1 : 0
    if (def && def.kind === 'cycle') {
      if (v < 0 || v >= def.values.length) v = d
      return v
    }
    return v
  }
  function cfgReset() {
    var d = defaultCfg()
    for (var k in d) cfg[k] = d[k]
    return cfg
  }

  // ── 탭 전환 표시 (개선 7 · 사이드 탭 깜빡임/중복 소리 줄이기) ─────────
  //   탭을 누를 때 각 화면이 MenuCore.markTabSwitch() 를 불러 두면,
  //   이어서 열리는 화면(Menu_Client · SkillTab_Client)이 '열림' 소리를 건너뛰고
  //   같은 종류의 화면은 새로 만들지 않고 그 자리에서 종류만 바꾼다.
  //   (Codex_Client 는 자기 열림 소리를 그대로 내지만, 탭 클릭 소리와 겹치지 않게
  //    450ms 안의 전환으로 표시해 둔다)
  var tabSwitchAt = 0
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }
  function markTabSwitch() { tabSwitchAt = nowMs(); return tabSwitchAt }
  function isTabSwitch() { var n = nowMs(); return n > 0 && tabSwitchAt > 0 && (n - tabSwitchAt) >= 0 && (n - tabSwitchAt) < 450 }
  function takeTabSwitch() { var on = isTabSwitch(); tabSwitchAt = 0; return on }
  function clearTabSwitch() { tabSwitchAt = 0 }

  // 다리 그릇 — client 스크립트가 채운다:
  //   cli.openTab(id)     Menu_Client  (menu | stats | skill | codex | character | life | shop | party)
  //   cli.openMenu()      Menu_Client
  //   cli.chatSetTab(i)   Chat_Client   (0 전체 · 1 파티 · 3 시스템)
  //   cli.chatGetTab()    Chat_Client
  var cli = {}

  return {
    VERSION: VERSION,
    TABS: TABS,
    FISHING_TAB: FISHING_TAB,
    ADVENTURE_SHOP_TAB: ADVENTURE_SHOP_TAB,
    ADVENTURE_DIMS: ADVENTURE_DIMS,
    normalizeDim: normalizeDim,
    isAdventureDim: isAdventureDim,
    tabsForDim: tabsForDim,
    isTabHiddenInDim: isTabHiddenInDim,
    MENU_TAB: MENU_TAB,
    DOCK_TOP: DOCK_TOP,
    DOCK_BOTTOM: DOCK_BOTTOM,
    DOCK_TAB_W: DOCK_TAB_W,
    DOCK_TAB_H: DOCK_TAB_H,
    DOCK_GAP: DOCK_GAP,
    DOCK_STEP: DOCK_STEP,
    dockTabY: dockTabY,
    dockTabRects: dockTabRects,
    markTabSwitch: markTabSwitch,
    isTabSwitch: isTabSwitch,
    takeTabSwitch: takeTabSwitch,
    clearTabSwitch: clearTabSwitch,
    CATEGORIES: CATEGORIES,
    SETTINGS: SETTINGS,
    CHAT_TAB_IDS: CHAT_TAB_IDS,
    CH: CH,
    CFG_DIR: CFG_DIR,
    CFG_FILE: CFG_FILE,
    isPrefKey: isPrefKey,
    prefStoreKey: prefStoreKey,
    cfg: cfg,
    cfgInt: cfgInt,
    cfgReset: cfgReset,
    defaultCfg: defaultCfg,
    settingById: settingById,
    cli: cli
  }
})()
