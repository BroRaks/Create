// kubejs/client_scripts/Profile_Client_v31.js
// 이전 Profile_Client_v26~v30 이 남아 있으면 지워 주세요 (v31 파일 이름 유지 · 화면만 전면 리뉴얼)
// 필요: kubejs/startup_scripts/Profile_Shared_v1.js (서버와 같은 파일)
// 텍스처: kubejs/assets/kubejs/textures/gui/life_parchment/*.png   (인벤토리와 같은 부품)
//        kubejs/assets/kubejs/textures/gui/profile_parchment/*.png (프로필 전용 — 4배 슈퍼샘플)
//
// v31 리뉴얼 (2026-12-18) — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브
//   · 왼쪽에 Life_Client_v18 과 똑같은 세로 9탭(캐릭터·상점·거래소·우편함·생활·지도·파티·출석·랭킹)을
//     창 왼쪽에 밀착 — '캐릭터' 탭이 세이지 올리브(#506B3E) 활성 + 오프화이트 글자.
//     아이콘은 life_parchment/icons.png 의 48x48 컬러 RPG 아이콘을 그대로 쓴다.
//     다른 탭을 누르면 지도 창(Map_Client_v1)과 같은 길(global.MapCore.cli.tapTab)로 이동한다.
//   · 창 크기 520x302 (생활 수첩 · 전용 지도 창과 같은 카드). 작은 화면이면 통째로 축소한다.
//   · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽선 #4A4232 · 안쪽 카드 #D0C5AF/#D6CCB7 ·
//     포인트 #506B3E 세이지 올리브 · 글자 #2E2A22.
//   · 왼쪽 카드 : 3D 플레이어 무대(실패하면 2D 종이 인형) + 생활 배지 · 닉네임(연필로 바로 편집) ·
//                착용(예정) 칭호 리본 · 채팅 미리보기 말풍선 · 색깔 2줄(채팅/닉네임) ·
//                활동(소지금 · 플레이 시간 · 파티)
//   · 칭호 색 (2026-12-30): 유저가 직접 고르는 칭호 색 줄을 없앴다. 칭호 색은 관리자가
//     칭호관리(정의)에서 정한 고정 색만 쓰고, 미리보기·도감·채팅 표시는 모두 그 색을 따른다.
//     관리 화면 '유저관리'에서도 칭호 색 고르기를 뺐다 (닉네임 색 · 채팅 색만 고른다).
//   · 오른쪽 위 : 생활 숙련 Lv/tier + 6종(채광·농사·축산·낚시·요리·사냥) 레벨/경험치 게이지
//   · 오른쪽 아래: 칭호 도감(N/M · 검색 · 전체/보유/미보유 · 3열 카드 스크롤) + 하단 상세 + 적용·저장
//   · 생활 6종·경험치·소지금은 life:bar_info(life:bar 요청)를, 플레이 시간은 클라이언트에 동기화된
//     바닐라 통계를, 파티는 FTB Teams 클라이언트 관리자(내 팀)를 읽는다. 서버 스크립트는 건드리지 않는다.
//   · 기존 기능·패킷(profile:open / save / manage_refresh / open_manage / add_title / edit_title /
//     remove_title / admin_update_player / admin_toggle_unlock)·명령어·권한 규칙은 v30 과 같다.
//   · 칭호 색 1·2 (2026-12-30 등급제 폐지): 5등급(일반·희귀·전설·신화·이벤트) 칩·배지를 없앴다.
//     관리자는 /프로필 관리 → 칭호관리(정의)에서 색1(기본 색)·색2(반짝임 색)를 고른다.
//     profile_titles 8번째 칸 color2 로 저장·전송되고(빈 값 = 단색 기본 · 예전 등급 문자열은 빈 값 폴백),
//     색2 없음 → color1 단색 기본 / 색2 있음 → color1 ↔ color2 반짝이는 칭호(채팅 그라데이션 + 1.8초 쉬머).
//     목록 타일·미리보기는 '기본(단색)' / '반짝임'(두 색)으로 구분해 보여 준다. 유저 화면의 칭호 색 직접 선택은 되살리지 않는다.
//   · 칭호 색 팔레트 확장 (2026-12-30): 기존 8색 + 빨강 유지 + 새 색 19종 = 28색 (Profile_Shared_v1.js TITLE_COLORS).
//     색1·색2 버튼을 누르면 7×4 견본 격자 팝업이 열린다 — 타일 한 번 클릭으로 지정, 색2 는 [없음·단색 기본],
//     Esc·바깥 클릭·× 로 닫힌다. 팝업이 열린 동안 입력칸(EditBox)은 숨기고 팝업 클릭만 받는다.
//   · 텍스처가 없거나 못 읽으면 모든 부품이 fill 그리기로 자동 폴백한다.
//   · 잠긴 칭호 진행률 트래커 (2026-12-31 · [10번]):
//     - 칭호 탭 머리줄: '보유 N / 전체 M · 진행 중 K' 요약 + 필터 [전체/보유/미보유/진행률]
//     - 진행률 칩 = 잠긴 칭호 트래커: 한 줄씩 [이름 · 획득 조건 · N / M · P% · 가로 진행 바], 달성에 가까운 순
//     - 카드에도 진행 바 + P% 표시. 조건 해금(cond)·낚시 도감 전종(fish)만 수치, 나머지 잠금은 '관리자 부여 전용'
//     - 히든(비밀) 칭호는 공개 전까지 조건·진행률을 보여 주지 않는다 (가짜 조건 금지)
//     - profile:open titles 한 줄의 10·11번째 칸(kind · how)을 읽는다 — 없으면 예전 9칸 규칙으로 폴백

(() => {
  var SHARED = global.ProfileShared
  if (!SHARED) {
    console.error('[Profile] kubejs/startup_scripts/Profile_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { McInventoryScreen = null }

  var CHAT_COLORS = SHARED.CHAT_COLORS
  // 칭호 색 팔레트 (2026-12-30 확장 — 28색 · 7×4 격자) — startup Profile_Shared_v1.js TITLE_COLORS 가 원본
  var TITLE_COLORS = (SHARED.TITLE_COLORS && SHARED.TITLE_COLORS.length) ? SHARED.TITLE_COLORS : CHAT_COLORS
  var MODES = SHARED.MODES
  var COND_TYPES = SHARED.COND_TYPES
  var TITLE_COLOR_IDS = TITLE_COLORS.map(function (c) { return c.id })
  if (SHARED.LEGACY_TITLE_COLORS) {
    SHARED.LEGACY_TITLE_COLORS.forEach(function (id) { if (TITLE_COLOR_IDS.indexOf(id) < 0) TITLE_COLOR_IDS.push(id) })
  }
  var COLOR_LABELS = { red: '빨강' }
  CHAT_COLORS.forEach(function (c) { COLOR_LABELS[c.id] = c.label })
  TITLE_COLORS.forEach(function (c) { COLOR_LABELS[c.id] = c.label })

  // 관리 화면이 열려 있을 때 서버가 보내는 갱신 데이터를 받는 콜백
  var manageRefresh = null

  // ═══════════════════════════════════════════════════════════════
  // 색 도우미
  // ═══════════════════════════════════════════════════════════════
  function colorHex(colorId) {
    var k = String(colorId === undefined || colorId === null ? '' : colorId)
    for (var t = 0; t < TITLE_COLORS.length; t++) {
      if (TITLE_COLORS[t].id === k) return TITLE_COLORS[t].hex
    }
    for (var i = 0; i < CHAT_COLORS.length; i++) {
      if (CHAT_COLORS[i].id === k) return CHAT_COLORS[i].hex
    }
    if (k === 'red') return 0xFF5555
    return 0xFFAA00
  }

  // '#RRGGBB' 표기 (팔레트 팝업 툴팁용)
  function colorHexText(colorId) {
    var h = (colorHex(colorId) | 0) & 0xFFFFFF
    var s = h.toString(16).toUpperCase()
    while (s.length < 6) s = '0' + s
    return '#' + s
  }

  function colorInt(colorId) {
    return (0xFF000000 | (colorHex(colorId) | 0)) | 0
  }

  // 베이지 위에서 읽히게 어두운 색은 그대로, 밝은 색은 살짝 눌러 준다
  function inkSafe(col) {
    var c = col | 0
    var r = (c >> 16) & 0xFF
    var g2 = (c >> 8) & 0xFF
    var b = c & 0xFF
    var L = (0.299 * r + 0.587 * g2 + 0.114 * b) / 255
    if (L <= 0.62) return c
    var f = 0.46
    return (((c & 0xFF000000) | ((Math.round(r * f) & 0xFF) << 16) | ((Math.round(g2 * f) & 0xFF) << 8) | (Math.round(b * f) & 0xFF)) | 0)
  }

  function mixCol(a, b) {
    a = a | 0
    b = b | 0
    var aa = (a >>> 24) & 0xFF
    var ba = (b >>> 24) & 0xFF
    return ((((aa + ba) >> 1) << 24) |
      (((((a >> 16) & 0xFF) + ((b >> 16) & 0xFF)) >> 1) << 16) |
      (((((a >> 8) & 0xFF) + ((b >> 8) & 0xFF)) >> 1) << 8) |
      (((a & 0xFF) + (b & 0xFF)) >> 1)) | 0
  }

  function withAlpha(col, a) {
    return ((((col | 0) & 0x00FFFFFF) | ((a & 0xFF) << 24)) | 0)
  }

  // 닉네임 규칙 — 서버 Profile_Server_v17 의 NICK_REGEX 와 같다
  var NICK_RE = /^[가-힣a-zA-Z0-9_ ]{1,16}$/

  // ═══════════════════════════════════════════════════════════════
  // 칭호 조건 → 한글
  // ═══════════════════════════════════════════════════════════════
  // ⚠ Item.of 직접 호출 금지 — 없는 ID(특히 관리 화면에 직접 입력한 아이콘 ID)는
  //   잡히지 않는 예외로 렌더를 죽인다. 존재 검사를 거치는 표시용 메이커만 쓴다.
  var iconStackCache = {}
  function displayStackOf(itemId) {
    var key = String(itemId || '')
    if (iconStackCache[key] !== undefined) return iconStackCache[key]
    var TA = null
    try { TA = global.TradeAuction } catch (eTA) { TA = null }
    var st = null
    try { st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(key, 1, '', null) : null } catch (e) { st = null }
    if (Object.keys(iconStackCache).length > 200) iconStackCache = {}
    iconStackCache[key] = st
    return st
  }

  function toKoreanItemName(id) {
    var full = id.indexOf(':') >= 0 ? id : 'minecraft:' + id
    try {
      var st = displayStackOf(full)
      if (st && !st.isEmpty()) return String(st.getHoverName().getString())
    } catch (e) { }
    return id
  }

  function toKoreanEntityName(id) {
    var full = id.indexOf(':') >= 0 ? id : 'minecraft:' + id
    var key = 'entity.' + full.replace(':', '.')
    try {
      var tr = String(Text.translate(key).getString())
      if (tr && tr !== key) return tr
    } catch (e) { }
    return id
  }

  function formatCondText(mode, cond) {
    if (mode === 'free') return '기본 해금'
    if (mode === 'locked') return '관리자 지급'
    if (!cond || cond === 'none') return '조건 해금'
    var cp = String(cond).split('@')
    var t = cp[0]
    var v = cp[1] || ''
    var cnt = cp[2] || '1'
    if (t === 'mine_count') return '블록 ' + v + '개 채굴'
    if (t === 'mine_block') return toKoreanItemName(v) + ' ' + cnt + '개 채굴'
    if (t === 'kill_count') return '몬스터 ' + v + '마리 처치'
    if (t === 'kill_entity') return toKoreanEntityName(v) + ' ' + cnt + '마리 처치'
    if (t === 'has_item') return toKoreanItemName(v) + ' ' + cnt + '개 보유'
    if (t === 'place_block') return toKoreanItemName(v) + ' ' + cnt + '개 설치'
    if (t === 'use_item') return toKoreanItemName(v) + ' ' + cnt + '회 사용'
    if (t === 'reach_level') return '경험치 ' + v + '레벨 달성'
    if (t === 'visit_dim') {
      if (String(v).indexOf('nether') >= 0) return '네더 차원 방문'
      if (String(v).indexOf('end') >= 0) return '엔드 차원 방문'
      return v + ' 방문'
    }
    if (t === 'advancement') return '발전과제(' + v + ') 달성'
    if (t === 'death_count') return v + '회 사망'
    if (t === 'play_minutes') return '플레이 ' + v + '분 달성'
    if (t === 'stat_walk_m') return v + 'm 걷기 달성'
    if (t === 'stat_jump') return '점프 ' + v + '회 달성'
    if (t === 'stat_fish') return '낚시 ' + v + '회 성공'
    if (t === 'stat_breed') return '동물 교배 ' + v + '회'
    if (t === 'stat_trade') return '주민 거래 ' + v + '회'
    if (t === 'stat_custom') return '통계(' + v + ') ' + cnt + ' 달성'
    return cond
  }

  // ═══════════════════════════════════════════════════════════════
  // 팔레트 — 우편함톤 2번 '차분한 다크 베이지' (Life_Client_v18 · Map_Shared_v1 과 같은 값)
  // ═══════════════════════════════════════════════════════════════
  var TH = {
    mat: (0xFFC5B9A1 | 0), matHi: (0xFFD6CCB7 | 0), matDk: (0xFFB3A68D | 0),
    edge: (0xFF4A4232 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD6CCB7 | 0),
    paper: (0xFFC8BCA4 | 0), paperHi: (0xFFD2C8B3 | 0), paper2: (0xFFBEB29A | 0), paperDk: (0xFFAFA38B | 0),
    paperEdge: (0xFF6E6654 | 0),
    slot: (0xFFBEB39C | 0), slotS: (0xFF9C9079 | 0),
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0), inkGold: (0xFF6E5A2C | 0),
    inkRed: (0xFF9E4238 | 0), inkGreen: (0xFF3F5B36 | 0), inkBlue: (0xFF48617A | 0), inkPurple: (0xFF6E5482 | 0),
    sage: (0xFF506B3E | 0), sageDk: (0xFF33462A | 0), sageHi: (0xFF92B27A | 0),
    emerald: (0xFF4E6E42 | 0), emeraldDk: (0xFF3F5B36 | 0), emeraldHi: (0xFFB5CC9E | 0),
    offwhite: (0xFFF4F1EA | 0),
    ruby: (0xFFC0524A | 0), rubyHi: (0xFFE89089 | 0),
    brass: (0xFF8C7A54 | 0), brassHi: (0xFFCDBE9C | 0), brassMd: (0xFF7A6743 | 0), brassDk: (0xFF5E523E | 0), brassDeep: (0xFF3F382B | 0),
    cream: (0xFF2E2A22 | 0), creamHi: (0xFF2E2A22 | 0), creamDim: (0xFF57503F | 0), creamGold: (0xFF6E5A2C | 0), creamRed: (0xFF9E2B1E | 0),
    // 구 이름 호환 (관리 화면 · 공용 부품)
    wood: (0xFFC5B9A1 | 0), woodDark: (0xFF6E6654 | 0), woodLine: (0xFF6E6654 | 0), woodHi: (0xFFD6CCB7 | 0),
    paperShade: (0xFFBEB29A | 0), shade: (0x331A1812 | 0), green: (0xFF4E6E42 | 0), greenBg: (0xFFB5CC9E | 0),
    grey: (0xFF8E8674 | 0), greyBg: (0xFFC6BCA8 | 0), redBg: (0xFFE4C3BC | 0),
    purple: (0xFF6E5482 | 0), purpleBg: (0xFFD3C8D8 | 0), gold: (0xFF8C7A54 | 0), danger: (0xFF9E4238 | 0),
    slotBg: (0xFFBEB39C | 0), barBg: (0xFF9C9079 | 0), barFill: (0xFF4E6E42 | 0), barFillHi: (0xFFB5CC9E | 0)
  }
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint
  TH.headText = TH.ink
  TH.headDim = TH.inkSoft
  TH.tabSelText = TH.ink

  // ═══════════════════════════════════════════════════════════════
  // 칭호 색 1·2 — 2026-12-30 등급제 폐지 (color1 = 기본 색 · color2 = 보조 색, 선택)
  //   profile_titles 8번째 칸 = color2
  //     · color2 없음('' · 없음 · 예전 등급 문자열) → color1 단색 기본 칭호 (그라데이션·쉬머 없음)
  //     · color2 있음 → color1 ↔ color2 반짝이는 칭호 (채팅 그라데이션 + 1.8초 흰빛 쉬머)
  //   관리자 칭호관리(정의) 탭 전용 — 유저 화면의 칭호 색 직접 선택은 없다.
  // ═══════════════════════════════════════════════════════════════
  function isTitleColorId(id) { return TITLE_COLOR_IDS.indexOf(String(id || '')) >= 0 }
  function normTitleColor2(v) {
    var s = String(v === undefined || v === null ? '' : v).replace(/^\s+|\s+$/g, '').toLowerCase()
    if (!s || !isTitleColorId(s)) return ''
    return s
  }
  function titleColorLabel(id) { return COLOR_LABELS[id] || String(id || '') }
  function deepInk(hex) {
    var c = hex | 0
    var r = (c >> 16) & 0xFF
    var g2 = (c >> 8) & 0xFF
    var b = c & 0xFF
    var f = 0.42
    return (0xFF000000 | ((Math.round(r * f) & 0xFF) << 16) | ((Math.round(g2 * f) & 0xFF) << 8) | (Math.round(b * f) & 0xFF)) | 0
  }
  function lerpCol(a, b, t) {
    a = a | 0
    b = b | 0
    var aa = (a >>> 24) & 0xFF
    var ba = (b >>> 24) & 0xFF
    var ar = (a >> 16) & 0xFF
    var br = (b >> 16) & 0xFF
    var ag = (a >> 8) & 0xFF
    var bg = (b >> 8) & 0xFF
    var ab = a & 0xFF
    var bb = b & 0xFF
    return (((Math.round(aa + (ba - aa) * t) & 0xFF) << 24) |
      ((Math.round(ar + (br - ar) * t) & 0xFF) << 16) |
      ((Math.round(ag + (bg - ag) * t) & 0xFF) << 8) |
      (Math.round(ab + (bb - ab) * t) & 0xFF)) | 0
  }

  // ═══════════════════════════════════════════════════════════════
  // 텍스처
  //   · frame/widgets/icons = life_parchment (인벤토리와 100% 같은 부품)
  //   · pframe/glyph        = profile_parchment (프로필 전용 · 4배 슈퍼샘플)
  //   · 하나라도 없으면 그 부분만 fill 그리기로 폴백한다
  //   · blit 은 반드시 11인자 (x, y, 목적W, 목적H, u, v, 소스W, 소스H, 텍스처W, 텍스처H)
  // ═══════════════════════════════════════════════════════════════
  var TEX = {
    frame: 'kubejs:textures/gui/life_parchment/frame.png',
    widgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    icons: 'kubejs:textures/gui/life_parchment/icons.png',
    pframe: 'kubejs:textures/gui/profile_parchment/frame.png',
    glyph: 'kubejs:textures/gui/profile_parchment/glyphs.png'
  }
  var TEX_SIZE = {
    frame: [256, 256],
    widgets: [256, 128],
    icons: [384, 240],
    pframe: [256, 128],
    glyph: [192, 32]
  }
  // life frame.png — 9조각 [x, y, 모서리c, 변e]
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    well: [100, 0, 4, 6],
    wellHot: [118, 0, 4, 6],
    chip: [136, 0, 5, 6],
    shadow: [156, 0, 14, 8]
  }
  // life widgets.png — 9조각 [x, y, c, e] · 고정 [x, y, w, h]
  var W = {
    btn_mint_normal: [0, 0, 4, 6], btn_mint_hover: [16, 0, 4, 6], btn_mint_disabled: [32, 0, 4, 6],
    btn_glass_normal: [0, 16, 4, 6], btn_glass_hover: [16, 16, 4, 6], btn_glass_disabled: [32, 16, 4, 6],
    btn_ghost_normal: [0, 32, 4, 6], btn_ghost_hover: [16, 32, 4, 6], btn_ghost_disabled: [32, 32, 4, 6],
    chip: [48, 0, 5, 6], chipMint: [66, 0, 5, 6], chipDark: [84, 0, 5, 6],
    barTrack: [48, 18, 2, 6], barMint: [60, 18, 2, 6], barGold: [72, 18, 2, 6], barRed: [84, 18, 2, 6],
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  // life icons.png — 48x48 셀 · 8열 x 5행
  var ICON_CELL = 48
  var IC = {
    knight: [0, 192, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48], map: [144, 0, 48, 48],
    party: [192, 0, 48, 48], crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], coin: [336, 0, 48, 48],
    lock: [96, 96, 48, 48], check: [144, 96, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48], mail: [0, 144, 48, 48], arrow: [48, 96, 48, 48],
    head: [240, 48, 48, 48]
  }
  // profile frame.png — 9조각 [x, y, c, e] · 고정 스프라이트 [x, y, w, h]
  var P9 = {
    hero: [0, 0, 14, 16],
    bubble: [0, 48, 6, 8],
    cardSel: [24, 48, 8, 8],
    cardOn: [52, 48, 8, 8]
  }
  var PREG = {
    medal: [48, 0, 64, 64], medalOn: [112, 0, 64, 64], ribbon: [176, 0, 64, 24],
    swatch: [0, 72, 48, 48], swatchOn: [48, 72, 48, 48]
  }
  var RIBBON_CAP = 14
  // profile glyphs.png — 32x32 셀
  var GLYPH_CELL = 32
  var GL = {
    search: [0, 0, 32, 32], pencil: [32, 0, 32, 32], coin: [64, 0, 32, 32],
    clock: [96, 0, 32, 32], users: [128, 0, 32, 32], star: [160, 0, 32, 32]
  }

  var TX = { tried: false, ok: false, map: {}, n: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) { }
      try { return RL.parse('kubejs:' + path) } catch (e2) { }
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return TX.ok
    TX.tried = true
    try {
      var mci = McMinecraft.getInstance()
      var rm = mci.getResourceManager()
      if (!rm) { TX.tried = false; return false }
      var any = false
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) {
            TX.map[k] = rl
            any = true
          }
        } catch (e1) { }
      }
      TX.ok = any
      if (!any) console.error('[Profile] GUI 텍스처를 찾지 못했습니다 (기본 그리기로 표시)')
      return any
    } catch (e) {
      TX.ok = false
      return false
    }
  }

  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, sz[0], sz[1])
      TX.n++
      return true
    } catch (e) {
      TX.ok = false
      delete TX.map[key]
      console.error('[Profile] 텍스처 blit 실패(11인자, ' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 9조각 — reg [x, y, 모서리c, 변e] (Map_Client·Life_Client 와 같은 구현)
  function txNineScale(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlit(g, key, x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlit(g, key, x, y, c, c, sx, sy, c, c)) return false
    if (!txBlit(g, key, x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlit(g, key, x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlit(g, key, x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlit(g, key, x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlit(g, key, x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!txBlit(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }

  function txNineWScale(g, reg, x, y, w, h) {
    if (!reg) return false
    return txNineScale(g, 'widgets', reg, x, y, w, h)
  }

  // 3조각 — reg [sx, sy, sw, sh] 고정 스프라이트의 좌우 캡(cap)은 1:1, 가운데만 늘림
  function txThree(g, key, reg, x, y, w, h, cap) {
    if (!reg) return false
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var sx = reg[0], sy = reg[1], sw = reg[2], sh = reg[3]
    var cd = Math.min(cap, Math.floor(w / 2) - 1)
    if (cd < 1) cd = 1
    if (w < 2 * cd + 3) return txBlit(g, key, x, y, w, h, sx, sy, sw, sh)
    if (!txBlit(g, key, x, y, cd, h, sx, sy, cap, sh)) return false
    if (!txBlit(g, key, x + w - cd, y, cd, h, sx + sw - cap, sy, cap, sh)) return false
    return txBlit(g, key, x + cd, y, w - 2 * cd, h, sx + cap, sy, sw - 2 * cap, sh)
  }

  function txSprite(g, key, reg, x, y, w, h) {
    if (!reg) return false
    return txBlit(g, key, x, y, w, h, reg[0], reg[1], reg[2], reg[3])
  }

  function txIcon(g, name, x, y, size) {
    var reg = IC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], ICON_CELL, ICON_CELL)
  }

  function txGlyph(g, name, x, y, size) {
    var reg = GL[name]
    if (!reg) return false
    var s = size || 10
    return txBlit(g, 'glyph', x, y, s, s, reg[0], reg[1], GLYPH_CELL, GLYPH_CELL)
  }

  // ═══════════════════════════════════════════════════════════════
  // 글씨 — 항상 6인자 (그림자 on/off 를 직접 정한다)
  // ═══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) { }
    try {
      g.drawString(font, s, x0, y0, c, sh)
      return
    } catch (e2) { }
    try { g.drawString(font, s, x0, y0, c) } catch (e3) { }
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(cx - font.width(s) / 2), y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(right - font.width(s)), y, color, shadow)
  }

  function textWidth(font, s) {
    try { return font.width(String(s)) } catch (e) { return String(s).length * 6 }
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (textWidth(font, s) <= maxW) return s
    var dots = '..'
    var dw = textWidth(font, dots)
    if (maxW <= dw) return ''
    try {
      var cut = String(font.plainSubstrByWidth(s, Math.max(0, maxW - dw)))
      return cut + dots
    } catch (e) {
      var n = Math.max(1, Math.floor(s.length * maxW / Math.max(1, textWidth(font, s))))
      return s.substring(0, n) + dots
    }
  }

  // 폭에 맞춰 줄바꿈 (칭호 설명용)
  function wrapLines(font, text, maxW, maxLines) {
    var out = []
    var src = String(text === undefined || text === null ? '' : text)
    if (!src) return out
    var rows = src.split('\n')
    for (var i = 0; i < rows.length && out.length < maxLines; i++) {
      var rest = String(rows[i])
      while (rest.length > 0 && out.length < maxLines) {
        if (textWidth(font, rest) <= maxW) {
          out.push(rest)
          break
        }
        var cut = Math.max(1, Math.floor(rest.length * maxW / Math.max(1, textWidth(font, rest))))
        while (cut > 1 && textWidth(font, rest.substring(0, cut)) > maxW) cut--
        out.push(rest.substring(0, cut))
        rest = rest.substring(cut)
      }
    }
    return out
  }

  // ═══════════════════════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 실수를 막으려고 fillRect 만 쓴다
  // ═══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try {
      g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0)
    } catch (e) { }
  }

  function boxBorder(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function drawBorder(g, x, y, w, h, col, t) {
    var th = t || 1
    fillRect(g, x, y, w, th, col)
    fillRect(g, x, y + h - th, w, th, col)
    fillRect(g, x, y, th, h, col)
    fillRect(g, x + w - th, y, th, h, col)
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (!(w > 0) || !(h > 0)) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x) | 0, Math.round(y) | 0, Math.round(x + w) | 0, Math.round(y + h) | 0, topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error('[Profile] fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    fillRect(g, x, y, w, h, mixCol(topCol, botCol))
  }

  function fillCircle(g, cx, cy, r, col) {
    var rr = Math.round(r)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var dx = Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      fillRect(g, cx - dx, cy + dy, dx * 2 + 1, 1, col)
    }
  }

  function ringCircle(g, cx, cy, rOut, rIn, col) {
    var ro = Math.round(rOut)
    var ri = Math.round(rIn)
    if (ro <= 0) return
    for (var dy = -ro; dy <= ro; dy++) {
      var dxo = Math.floor(Math.sqrt(Math.max(0, ro * ro - dy * dy)))
      var dxi = (Math.abs(dy) < ri) ? Math.floor(Math.sqrt(Math.max(0, ri * ri - dy * dy))) : 0
      if (dxi <= 0) {
        fillRect(g, cx - dxo, cy + dy, dxo * 2 + 1, 1, col)
      } else {
        fillRect(g, cx - dxo, cy + dy, dxo - dxi, 1, col)
        fillRect(g, cx + dxi + 1, cy + dy, dxo - dxi, 1, col)
      }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx <= x + w && my >= y && my <= y + h
  }

  // ═══════════════════════════════════════════════════════════════
  // 부품 — 인벤토리(life_parchment)와 같은 모양
  // ═══════════════════════════════════════════════════════════════
  // 판 — tone: win / card / cardHi / well / wellHot / chip / hero / bubble / cardSel / cardOn
  function drawPanel(g, x, y, w, h, tone) {
    var t = (tone === undefined || tone === null) ? 'card' : String(tone)
    if (t === 'hero') {
      if (txNineScale(g, 'pframe', P9.hero, x, y, w, h)) return true
      vgrad(g, x, y, w, h, (0xFFB4A78E | 0), (0xFFCDBFAA | 0))
      boxBorder(g, x, y, w, h, TH.paperEdge)
      return false
    }
    if (t === 'bubble') {
      if (txNineScale(g, 'pframe', P9.bubble, x, y, w, h)) return true
      fillRect(g, x, y, w, h, (0xFF322D25 | 0))
      boxBorder(g, x, y, w, h, TH.sage)
      return false
    }
    if (t === 'cardSel' || t === 'cardOn') {
      var pr = P9[t]
      if (txNineScale(g, 'pframe', pr, x, y, w, h)) return true
      vgrad(g, x, y, w, h, (0xFFDDD3BE | 0), (0xFFC9BEA8 | 0))
      boxBorder(g, x, y, w, h, TH.sage)
      if (t === 'cardSel') boxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.sageHi)
      return false
    }
    var reg = N9[t] ? N9[t] : N9.card
    if (txNineScale(g, 'frame', reg, x, y, w, h)) return true
    if (t === 'win') {
      vgrad(g, x, y, w, h, TH.matHi, TH.mat)
      boxBorder(g, x, y, w, h, TH.edge)
    } else if (t === 'well' || t === 'wellHot') {
      fillRect(g, x, y, w, h, t === 'wellHot' ? TH.slotS : TH.slot)
      boxBorder(g, x, y, w, h, TH.paperEdge)
    } else {
      vgrad(g, x, y, w, h, (0xFFD3C8B3 | 0), (0xFFC2B69E | 0))
      boxBorder(g, x, y, w, h, TH.paperEdge)
    }
    return false
  }

  // 창 전체 (관리 화면용) — 바깥 그림자 + 매트 판
  function drawWindow(g, x, y, w, h) {
    try { txNineScale(g, 'frame', N9.shadow, x - 5, y - 4, w + 10, h + 12) } catch (e0) { }
    drawPanel(g, x, y, w, h, 'win')
  }

  // 안쪽 판 (관리 화면 양피지) — 예전 이름 호환
  function drawSoft(g, x, y, w, h, tint) {
    if (!(w > 0) || !(h > 0)) return
    drawPanel(g, x, y, w, h, 'card')
    if (tint) fillRect(g, x + 2, y + 2, w - 4, h - 4, withAlpha(tint, 46))
  }

  // 제목 명판
  function drawPlate(g, font, x, y, w, h, text) {
    if (!txNineScale(g, 'frame', N9.chip, x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFFD5C9B2 | 0), (0xFFBEB29A | 0))
      boxBorder(g, x, y, w, h, TH.paperEdge)
    }
    fillRect(g, x + 3, y + 3, 3, h - 6, TH.sage)
    fillRect(g, x + 4, y + 4, 1, h - 8, TH.sageHi)
    drawStr(g, font, fitText(font, text, w - 12), x + 9, y + Math.floor((h - 8) / 2), TH.ink, false)
  }

  // 버튼 — kind: gold(세이지 올리브) / wood(베이지) / red(붉은 경고)
  function drawBtn(g, font, x, y, w, h, label, o) {
    var opt = o || {}
    var kind = opt.kind || 'wood'
    var active = opt.active === false ? false : true
    var hovered = !!opt.hovered && active
    var col = opt.color !== undefined && opt.color !== null ? (opt.color | 0) : undefined
    var shadow = opt.shadow === true
    var txt
    if (kind === 'red') {
      vgrad(g, x, y, w, h, hovered ? (0xFFD06A60 | 0) : (0xFFBD5A50 | 0), hovered ? (0xFF9E3E36 | 0) : (0xFF8A342D | 0))
      boxBorder(g, x, y, w, h, (0xFF6E2A24 | 0))
      fillRect(g, x + 1, y + 1, w - 2, 1, (0x40FFFFFF | 0))
      txt = col !== undefined ? col : TH.offwhite
      shadow = true
    } else {
      var base = (kind === 'gold') ? 'mint' : 'glass'
      var st = !active ? 'disabled' : (hovered ? 'hover' : 'normal')
      var reg = W['btn_' + base + '_' + st]
      var ok = false
      if (reg) ok = txNineWScale(g, reg, x, y, w, h)
      if (!ok) {
        if (base === 'mint') vgrad(g, x, y, w, h, active ? (0xFF668951 | 0) : (0xFFA6A394 | 0), active ? (0xFF3D562F | 0) : (0xFF928E80 | 0))
        else vgrad(g, x, y, w, h, active ? (0xFFD5C9B2 | 0) : (0xFFC8C0AE | 0), active ? (0xFFBEB29A | 0) : (0xFFB5AE9C | 0))
        boxBorder(g, x, y, w, h, base === 'mint' ? TH.sageDk : TH.paperEdge)
      }
      if (base === 'mint') {
        txt = active ? TH.offwhite : TH.inkFaint
        shadow = active && opt.shadow !== false
      } else {
        txt = active ? TH.ink : TH.inkFaint
        if (hovered) txt = TH.inkGold
        if (opt.selected && active) txt = TH.inkGold
      }
      if (col !== undefined && active) txt = col
    }
    var ty = y + Math.floor((h - 8) / 2)
    var label2 = fitText(font, label, w - 4)
    if (opt.align === 'left') drawStr(g, font, label2, x + 5, ty, txt, shadow)
    else if (opt.align === 'right') drawRightStr(g, font, label2, x + w - 5, ty, txt, shadow)
    else drawCenterStr(g, font, label2, x + Math.floor(w / 2), ty, txt, shadow)
  }

  // 작은 알약 — tone: 'mint' (세이지 · 오프화이트 글자) / 'plain' (베이지) / 'dark' (진한 베이지)
  function drawPill(g, font, x, y, w, h, text, tone, textCol) {
    var reg = tone === 'mint' ? W.chipMint : (tone === 'dark' ? W.chipDark : W.chip)
    if (!txNineWScale(g, reg, x, y, w, h)) {
      if (tone === 'mint') { vgrad(g, x, y, w, h, (0xFF668951 | 0), (0xFF3D562F | 0)); boxBorder(g, x, y, w, h, TH.sageDk) }
      else { vgrad(g, x, y, w, h, (0xFFD5C9B2 | 0), (0xFFBEB29A | 0)); boxBorder(g, x, y, w, h, TH.paperEdge) }
    }
    var tc = textCol !== undefined && textCol !== null ? (textCol | 0) : (tone === 'mint' ? TH.offwhite : TH.inkSoft)
    drawCenterStr(g, font, fitText(font, text, w - 4), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), tc, false)
  }

  // 예전 이름 호환 (관리 화면 · 안내 칩)
  function drawChip(g, font, x, y, w, h, text, fillCol, textCol) {
    if (!txNineWScale(g, W.chip, x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFFD5C9B2 | 0), (0xFFBEB29A | 0))
      boxBorder(g, x, y, w, h, TH.paperEdge)
    }
    if (fillCol) fillRect(g, x + 2, y + 1, w - 4, h - 2, withAlpha(fillCol, 150))
    drawCenterStr(g, font, fitText(font, text, w - 4), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), textCol || TH.inkSoft, false)
  }

  // 칭호 스타일 배지 — 양피지 위에서 읽히는 작은 칩 (관리 화면 목록 타일)
  //   · color2 없음 → '기본(단색)' + color1 견본
  //   · color2 있음 → '반짝임' + color1·color2 견본 두 개
  function titleStyleLabel(c2id) { return c2id ? '반짝임' : '기본(단색)' }
  function titleStyleBadgeW(font, c2id) {
    var bw = textWidth(font, titleStyleLabel(c2id)) + 8
    bw += c2id ? 15 : 8
    return bw < 24 ? 24 : bw
  }
  function drawTitleStyleBadge(g, font, x, y, w, h, c1id, c2id) {
    var c1 = colorInt(c1id)
    var c2 = c2id ? colorInt(c2id) : 0
    fillRect(g, x, y, w, h, c2id ? lerpCol(TH.paperHi, c1, 0.18) : lerpCol(TH.paperHi, c1, 0.08))
    if (c2id) fillRect(g, x + Math.floor(w / 2), y + 1, Math.ceil(w / 2) - 1, h - 2, withAlpha(c2, 46))
    boxBorder(g, x, y, w, h, c2id ? deepInk(colorHex(c2id)) : withAlpha(TH.paperEdge, 210))
    fillRect(g, x + 1, y + 1, w - 2, 1, withAlpha(0xFFFFFFFF, 70))
    var sx = x + 4
    var sy = y + Math.floor((h - 5) / 2)
    fillRect(g, sx, sy, 5, 5, c1)
    boxBorder(g, sx, sy, 5, 5, TH.paperEdge)
    var tx = sx + 8
    if (c2id) {
      fillRect(g, sx + 7, sy, 5, 5, c2)
      boxBorder(g, sx + 7, sy, 5, 5, TH.paperEdge)
      tx = sx + 15
    }
    var label = fitText(font, titleStyleLabel(c2id), Math.max(0, x + w - tx - 3))
    drawStr(g, font, label, tx, y + Math.floor((h - 8) / 2), deepInk(colorHex(c2id || c1id)), false)
  }

  // 칭호 미리보기 — 어두운 판 위에 실제 채팅처럼 (단색 color1 / 2색이면 color1↔color2 가로 그라데이션)
  function drawTitlePreview(g, font, x, y, w, h, text, c1id, c2id) {
    fillRect(g, x, y, w, h, (0xFF2E2A22 | 0))
    boxBorder(g, x, y, w, h, TH.paperEdge)
    var label = fitText(font, '[' + String(text || '칭호') + ']', w - 6)
    var tw = textWidth(font, label)
    var sx = x + Math.max(2, Math.floor((w - tw) / 2))
    var ty = y + Math.floor((h - 8) / 2)
    var c1 = (0xFF000000 | (colorHex(c1id) | 0)) | 0
    if (!c2id) {
      drawStr(g, font, label, sx, ty, c1, true)
      return
    }
    var c2 = (0xFF000000 | (colorHex(c2id) | 0)) | 0
    var dx = 0
    for (var i = 0; i < label.length; i++) {
      var ch = label.charAt(i)
      var cw = textWidth(font, ch)
      var t = tw > 0 ? (dx + cw / 2) / tw : 0
      drawStr(g, font, ch, sx + dx, ty, lerpCol(c1, c2, t), true)
      dx += cw
    }
  }

  // 양피지 위 칭호 이름 — 2색이면 글자마다 color1↔color2 보간 (목록 타일용)
  function drawTitleGradStr(g, font, text, x, y, c1id, c2id, shadow) {
    var s = String(text || '')
    if (!s) return
    var c1 = inkSafe(colorInt(c1id))
    if (!c2id) { drawStr(g, font, s, x, y, c1, shadow); return }
    var c2 = inkSafe(colorInt(c2id))
    var tot = textWidth(font, s)
    var dx = 0
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      var cw = textWidth(font, ch)
      var t = tot > 0 ? (dx + cw / 2) / tot : 0
      drawStr(g, font, ch, x + dx, y, lerpCol(c1, c2, t), shadow)
      dx += cw
    }
  }

  // 색 순환 버튼 — 색 견본 + 색 이름 (withNone 이면 빈 값 = '없음')
  function drawColorCycleBtn(g, font, x, y, w, h, colorId, withNone, hovered) {
    var none = withNone && !colorId
    drawBtn(g, font, x, y, w, h, '', { kind: none ? 'wood' : 'gold', hovered: hovered })
    var label = none ? '없음' : titleColorLabel(colorId)
    var tw = textWidth(font, label)
    var contentW = 5 + 3 + tw
    var sx = x + Math.floor((w - contentW) / 2)
    var ty = y + Math.floor((h - 8) / 2)
    var cy = y + Math.floor(h / 2)
    if (none) fillRect(g, sx, cy - 2, 5, 5, TH.slot)
    else fillRect(g, sx, cy - 2, 5, 5, (0xFF000000 | (colorHex(colorId) | 0)) | 0)
    boxBorder(g, sx, cy - 2, 5, 5, TH.paperEdge)
    drawStr(g, font, fitText(font, label, w - 12), sx + 8, ty, none ? TH.inkSoft : TH.ink, false)
  }

  // 착용 칭호 리본 (세이지 올리브 띠 + 오프화이트 글자)
  function drawRibbon(g, font, x, y, w, h, text) {
    var drew = txThree(g, 'pframe', PREG.ribbon, x, y, w, h, RIBBON_CAP)
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFF668951 | 0), (0xFF3D562F | 0))
      boxBorder(g, x, y, w, h, TH.sageDk)
    }
    drawCenterStr(g, font, fitText(font, text, w - 12), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), TH.offwhite, true)
  }

  // 칭호 아이콘 메달 — state: '' | 'selected' | 'equipped' | 'locked' | 'hidden'
  function drawMedal(g, cx, cy, d, itemId, state) {
    var r = d / 2
    var on = (state === 'selected' || state === 'equipped')
    var drew = txSprite(g, 'pframe', on ? PREG.medalOn : PREG.medal, cx - r, cy - r, d, d)
    if (!drew) {
      fillCircle(g, cx, cy, r, (0xFFD2C8B3 | 0))
      ringCircle(g, cx, cy, r, r - Math.max(1, d * 0.10), on ? TH.sage : TH.brass)
    }
    if (state === 'locked') {
      fillCircle(g, cx, cy, r * 0.70, withAlpha(0xFF2E2A22, 96))
    } else if (state === 'hidden') {
      fillCircle(g, cx, cy, r * 0.72, withAlpha(0xFF231F19, 190))
    } else if (state === 'selected') {
      ringCircle(g, cx, cy, r + 1.5, r, TH.sageHi)
    }
    var s = Math.max(8, Math.round(d * 0.56))
    var ix = cx - Math.floor(s / 2)
    var iy = cy - Math.floor(s / 2)
    try {
      g.pose().pushPose()
      g.pose().translate(ix, iy, 60)
      g.pose().scale(s / 16, s / 16, 1)
      var iconSt = displayStackOf(itemId)
      if (iconSt) g.renderItem(iconSt, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { var iconSt2 = displayStackOf(itemId); if (iconSt2) g.renderItem(iconSt2, cx - 8, cy - 8) } catch (e2) { }
    }
  }

  // 게이지 — kind: 'mint' (기본) | 'red'
  function drawBar(g, x, y, w, h, pct, kind) {
    if (!(w > 0) || !(h > 0)) return
    var p = Number(pct)
    if (isNaN(p)) p = 0
    if (p < 0) p = 0
    if (p > 100) p = 100
    if (!txNineWScale(g, W.barTrack, x, y, w, h)) {
      fillRect(g, x, y, w, h, (0xFFD6CEB9 | 0))
      boxBorder(g, x, y, w, h, (0x806E6654 | 0))
    }
    var fw = Math.round(w * p / 100)
    if (fw <= 2) return
    var reg = (kind === 'red') ? W.barRed : W.barMint
    if (!txNineWScale(g, reg, x, y, fw, h)) {
      fillRect(g, x + 1, y + 1, fw - 2, h - 2, kind === 'red' ? TH.ruby : TH.emerald)
    }
  }

  // 색 견본 (동그라미)
  function drawSwatch(g, cx, cy, d, hex, selected, hovered, enabled) {
    var r = d / 2
    fillCircle(g, cx, cy, r * 0.80, (0xFF000000 | (hex | 0)) | 0)
    fillCircle(g, cx - r * 0.24, cy - r * 0.26, Math.max(1, r * 0.20), (0x55FFFFFF | 0))
    var drew = txSprite(g, 'pframe', selected ? PREG.swatchOn : PREG.swatch, cx - r, cy - r, d, d)
    if (!drew) {
      ringCircle(g, cx, cy, r, r - Math.max(1, d * 0.16), selected ? TH.sage : TH.paperEdge)
    }
    if (hovered && !selected) ringCircle(g, cx, cy, r + 1, r, (0xAAF4F1EA | 0))
    if (enabled === false) fillCircle(g, cx, cy, r, (0x778E8674 | 0))
  }

  // 자물쇠 (비밀 칭호) — life icons 의 자물쇠
  function drawLock(g, cx, cy, size) {
    var s = Math.max(8, Math.round(size))
    if (txIcon(g, 'lock', cx - s / 2, cy - s / 2, s)) return
    var w = s * 0.52
    fillRect(g, cx - w / 2, cy - s * 0.06, w, s * 0.40, TH.brassDk)
    ringCircle(g, cx, cy - s * 0.14, s * 0.20, s * 0.13, TH.brassHi)
    boxBorder(g, cx - w / 2, cy - s * 0.06, w, s * 0.40, TH.paperEdge)
  }

  // 닫기 버튼 — life widgets 의 close0/close1 (14x14)
  function drawClose(g, x, y, s, hovered) {
    var reg = hovered ? W.close1 : W.close0
    x = Math.round(x); y = Math.round(y); s = Math.max(8, Math.round(s))
    if (txBlit(g, 'widgets', x, y, s, s, reg[0], reg[1], 14, 14)) return
    vgrad(g, x, y, s, s, hovered ? (0xFFD06A60 | 0) : (0xFFD5C9B2 | 0), hovered ? (0xFF9E3E36 | 0) : (0xFFBEB29A | 0))
    boxBorder(g, x, y, s, s, TH.paperEdge)
    var pad = Math.max(2, Math.floor(s / 4))
    var x0 = x + pad, y0 = y + pad, x1 = x + s - pad - 1, y1 = y + s - pad - 1
    var c = hovered ? TH.offwhite : TH.ink
    var n = x1 - x0
    for (var i = 0; i <= n; i++) {
      var yy = Math.round(y0 + (y1 - y0) * (n === 0 ? 0 : i / n))
      fillRect(g, x0 + i, yy, 1, 1, c)
      fillRect(g, x0 + i, y1 - (yy - y0), 1, 1, c)
    }
  }

  // 작은 삼각형 (◀ ▶ 대신)
  function drawTri(g, x, y, s, dir, col) {
    var size = Math.max(3, s | 0)
    for (var i = 0; i < size; i++) {
      if (dir === 'left') fillRect(g, x + i, y + i, 1, size - i * 2, col)
      else if (dir === 'right') fillRect(g, x + size - 1 - i, y + i, 1, size - i * 2, col)
      else if (dir === 'up') fillRect(g, x + i, y + i, size - i * 2, 1, col)
      else fillRect(g, x + i, y + size - 1 - i, size - i * 2, 1, col)
    }
  }

  // 작은 마름모 (✦ 대신)
  function drawSparkle(g, cx, cy, s, col) {
    var r = Math.max(1, s)
    fillRect(g, cx - r, cy, r * 2 + 1, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2 + 1, col)
    fillRect(g, cx - 1, cy - 1, 3, 3, col)
  }

  // 스크롤바 — life widgets 의 게이지 부품
  function drawScroll(g, x, y, h, scroll, maxScroll, w) {
    var ww = w || 3
    if (h <= 0) return
    if (!txNineWScale(g, W.barTrack, x, y, ww, h)) {
      fillRect(g, x, y, ww, h, (0x55958569 | 0))
      boxBorder(g, x, y, ww, h, withAlpha(TH.paperEdge, 170))
    }
    var thumbH = Math.max(12, Math.floor(h * h / (h + Math.max(1, maxScroll))))
    if (thumbH > h) thumbH = h
    var travel = h - thumbH
    var t = 0
    if (maxScroll > 0) t = Math.max(0, Math.min(1, Number(scroll) / Number(maxScroll)))
    var ty = y + Math.round(travel * t)
    if (!txNineWScale(g, W.barMint, x, ty, ww, thumbH)) {
      vgrad(g, x + 1, ty + 1, ww - 2, thumbH - 2, TH.sageHi, TH.sage)
    }
  }

  // 툴팁 (베이지 카드)
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length < 1) return
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w0 = textWidth(font, lines[i].text)
      if (w0 > maxW) maxW = w0
    }
    var tw = maxW + 12
    var th = lines.length * 11 + 7
    var tx = mx + 10
    var ty = my - 6
    if (tx + tw > sw - 4) tx = mx - tw - 8
    if (ty + th > sh - 4) ty = sh - th - 4
    if (ty < 4) ty = 4
    if (tx < 4) tx = 4
    try {
      g.pose().pushPose()
      g.pose().translate(0, 0, 400)
      fillRect(g, tx + 1, ty + 2, tw, th, (0x50000000 | 0))
      drawPanel(g, tx, ty, tw, th, 'cardHi')
      boxBorder(g, tx, ty, tw, th, TH.paperEdge)
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, fitText(font, lines[j].text, 230), tx + 6, ty + 4 + j * 11, (lines[j].color | 0), false)
      }
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) { }
    }
  }

  // 구분선 + 가운데 제목
  function drawSectionLabel(g, font, x, y, w, text) {
    var tw = textWidth(font, text)
    var lineW = Math.max(0, (w - tw - 16) / 2)
    fillRect(g, x, y + 4, lineW, 1, withAlpha(TH.paperEdge, 120))
    fillRect(g, x + w - lineW, y + 4, lineW, 1, withAlpha(TH.paperEdge, 120))
    drawSparkle(g, x + lineW + 4, y + 4, 2, TH.brass)
    drawCenterStr(g, font, text, x + w / 2, y + 1, TH.inkSoft, false)
    drawSparkle(g, x + w - lineW - 4, y + 4, 2, TH.brass)
  }

  // ═══════════════════════════════════════════════════════════════
  // 캐릭터 — 3D 플레이어 모델 (실패하면 내 스킨 종이 인형 → 실루엣)
  // ═══════════════════════════════════════════════════════════════
  var SKIN = { tried: false, rl: null, ok: false }
  var FIG_OK = true

  function skinTexture(mc) {
    if (SKIN.tried) return SKIN.ok ? SKIN.rl : null
    SKIN.tried = true
    try {
      var p = mc.player
      if (!p) return null
      var rl = null
      try { rl = p.getSkinTextureLocation() } catch (e1) { }
      if (!rl) {
        try {
          var sk = p.getSkin()
          if (sk && typeof sk.texture === 'function') rl = sk.texture()
          else if (sk && typeof sk.body === 'function') rl = sk.body()
        } catch (e2) { }
      }
      if (!rl) return null
      SKIN.rl = rl
      SKIN.ok = true
      return rl
    } catch (e) {
      return null
    }
  }

  function skinBlit(g, rl, dx, dy, dw, dh, u, v, sw, sh) {
    if (!(dw > 0) || !(dh > 0)) return true
    try {
      g.blit(rl, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh), u, v, sw, sh, 64, 64)
      return true
    } catch (e) {
      return false
    }
  }

  // 2D 종이 인형 — 구조: 머리(8×8) 위에 몸통(8×12)+팔(4×12)×2+다리(4×12)×2 → 전체 16×32
  function drawFigure(g, mc, x, y, w, h) {
    var glowY = y + h * 0.54
    var gr = Math.min(w, h) * 0.44
    fillCircle(g, x + w * 0.5, glowY, gr, (0x12F7EAD2 | 0))
    fillCircle(g, x + w * 0.5, glowY, gr * 0.68, (0x14F7EAD2 | 0))
    fillCircle(g, x + w * 0.5, glowY, gr * 0.38, (0x18F7EDDC | 0))
    if (FIG_OK) {
      var rl = skinTexture(mc)
      if (rl) {
        var unit = Math.min(w / 18.0, h / 34.0)
        if (unit > 0.4) {
          var originX = x + (w - 16 * unit) / 2
          var originY = y + (h - 32 * unit) / 2 + unit * 1.5
          var ok = true
          var oc = (0x55938469 | 0)
          fillRect(g, originX + 4 * unit, originY + 8 * unit, 8 * unit, 12 * unit, oc)
          fillRect(g, originX, originY + 8 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 12 * unit, originY + 8 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 4 * unit, originY + 20 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 8 * unit, originY + 20 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 4 * unit, originY, 8 * unit, 8 * unit, oc)
          var b = Math.max(1, Math.round(unit * 0.22))
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + b, 8 * unit - b * 2, 8 * unit - b * 2, 8, 8, 8, 8) && ok
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + b, 8 * unit - b * 2, 8 * unit - b * 2, 40, 8, 8, 8) && ok
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + 8 * unit + b, 8 * unit - b * 2, 12 * unit - b, 20, 20, 8, 12) && ok
          ok = skinBlit(g, rl, originX + b, originY + 8 * unit + b, 4 * unit - b * 2, 12 * unit - b, 44, 20, 4, 12) && ok
          ok = skinBlit(g, rl, originX + 12 * unit + b, originY + 8 * unit + b, 4 * unit - b * 2, 12 * unit - b, 36, 52, 4, 12) && ok
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + 20 * unit + b, 4 * unit - b * 2, 12 * unit - b, 4, 20, 4, 12) && ok
          ok = skinBlit(g, rl, originX + 8 * unit + b, originY + 20 * unit + b, 4 * unit - b * 2, 12 * unit - b, 20, 52, 4, 12) && ok
          if (ok) {
            for (var i = 0; i < 4; i++) {
              fillRect(g, originX + 2 * unit - i, originY + 32 * unit + i, 12 * unit + i * 2, 1, (0x33000000 | 0))
            }
            return true
          }
          FIG_OK = false
        }
      } else {
        FIG_OK = false
      }
    }
    // 폴백 — 후드 쓴 모험가 실루엣
    var cx = x + w * 0.5
    var bh = h * 0.52
    var bw = Math.min(w * 0.62, h * 0.42)
    var by = y + h * 0.90 - bh
    var steps = Math.max(3, Math.round(bh))
    for (var r = 0; r < steps; r++) {
      var t = r / steps
      var ww = bw * (0.42 + 0.58 * t)
      fillRect(g, cx - ww / 2, by + r, ww, 1, mixCol((0xFF586778 | 0), (0xFF30373F | 0)))
    }
    fillRect(g, cx - bw * 0.10, by - bh * 0.05, bw * 0.20, bh * 0.12, (0xFFC26B62 | 0))
    fillCircle(g, cx, by - bh * 0.20, Math.max(3, bw * 0.20), (0xFFE6DBC6 | 0))
    fillCircle(g, cx, by - bh * 0.24, Math.max(3, bw * 0.21), (0xFFB5A68E | 0))
    fillCircle(g, cx, by - bh * 0.17, Math.max(2, bw * 0.17), (0xFFE6DBC6 | 0))
    return false
  }

  // 무대 안의 아바타 — 바닐라 3D 플레이어 모델(마우스 따라 회전) · 안 되면 2D 인형
  function drawAvatar(g, mc, hx, hy, hw, hh, mx, my) {
    var drawn = false
    if (McInventoryScreen && mc && mc.player) {
      var cxm = hx + Math.round(hw / 2)
      var x0 = cxm - 35
      var x1 = cxm + 35
      var y0 = hy + 2
      var y1 = hy + hh - 28
      try {
        McInventoryScreen.renderEntityInInventoryFollowsMouse(g, x0, y0, x1, y1, 32, 0.0625, mx, my, mc.player)
        drawn = true
      } catch (e3d) {
        drawn = false
      }
    }
    if (!drawn) drawFigure(g, mc, hx + 38, hy + 2, hw - 76, hh - 32)
  }

  // ═══════════════════════════════════════════════════════════════
  // 곁들인 데이터 — 서버 스크립트를 건드리지 않고 이미 있는 것만 읽는다
  //   · life:bar  → life:bar_info { total, levelsText('id:level:xp\n...'), money }
  //   · 플레이 시간 → 클라이언트에 동기화된 바닐라 통계(play_time)에서 직접 읽는다
  //   · 파티        → FTB Teams 클라이언트 관리자(내 팀) → 없으면 Party_Client 가 받아 둔 상태
  // ═══════════════════════════════════════════════════════════════
  var EXTRA = { on: false, total: -1, money: -1, lifeText: '', at: 0 }

  var McStats = null
  try { McStats = Java.loadClass('net.minecraft.stats.Stats') } catch (eStat) { McStats = null }
  var FTBApiCls = null
  try { FTBApiCls = Java.loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI') } catch (eFtb) { FTBApiCls = null }

  function cStr(d, k, def) {
    try {
      var s = String(d.getString(k) || '')
      if (s) return s
    } catch (e) { }
    return def !== undefined ? def : ''
  }

  function cNum(d, k, def) {
    try {
      if (d.contains && !d.contains(k)) return def
      var v = Number(d.getDouble(k))
      if (!isNaN(v)) return v
    } catch (e) { }
    return def
  }

  function ownName() {
    var mc0 = McMinecraft.getInstance()
    var n = ''
    try { n = String(mc0.player.getName().getString()) } catch (e1) { n = '' }
    if (!n) { try { n = String(mc0.player.username || '') } catch (e2) { n = '' } }
    return n
  }

  function requestExtras() {
    var mc0 = McMinecraft.getInstance()
    EXTRA.at = Date.now()
    try { mc0.player.sendData('life:bar', {}) } catch (e1) { }
  }

  NetworkEvents.dataReceived('life:bar_info', event => {
    var d = event.data
    EXTRA.total = cNum(d, 'total', -1)
    EXTRA.money = cNum(d, 'money', -1)
    EXTRA.lifeText = cStr(d, 'levelsText')
  })

  function lifeSkillDefs() {
    var defs = null
    try {
      var LS = global.LifeShared
      if (LS && LS.SKILLS && LS.SKILLS.length > 0) defs = LS.SKILLS
    } catch (e0) { defs = null }
    if (!defs) {
      defs = [
        { id: 'mining', name: '채광', icon: 'minecraft:iron_pickaxe', color: 0xFF3F6FA8 | 0 },
        { id: 'farming', name: '농사', icon: 'minecraft:carrot', color: 0xFF4E8A3C | 0 },
        { id: 'husbandry', name: '축산', icon: 'minecraft:leather', color: 0xFF8A5A2B | 0 },
        { id: 'fishing', name: '낚시', icon: 'minecraft:fishing_rod', color: 0xFF2E7F92 | 0 },
        { id: 'cooking', name: '요리', icon: 'minecraft:cooked_beef', color: 0xFFB0662A | 0 },
        { id: 'hunting', name: '사냥', icon: 'minecraft:iron_sword', color: 0xFF8E3B4E | 0 }
      ]
    }
    return defs
  }

  // levelsText('id:level:xp\n...') → [{ id, name, icon, level, xp, need, pct, known }]
  function lifeSkillsList() {
    var defs = lifeSkillDefs()
    var lines = String(EXTRA.lifeText || '').split('\n')
    var map = {}
    var i = 0
    for (i = 0; i < lines.length; i++) {
      var ln = String(lines[i]).replace(/^\s+|\s+$/g, '')
      if (!ln) continue
      var f = ln.split(':')
      if (f.length >= 2) map[String(f[0])] = { level: Math.max(1, Math.floor(Number(f[1]) || 1)), xp: Math.max(0, Math.floor(Number(f[2]) || 0)) }
    }
    var out = []
    for (i = 0; i < defs.length; i++) {
      var d = defs[i]
      var cur = map[String(d.id)]
      var lv = cur ? cur.level : 1
      var xp = cur ? cur.xp : 0
      var need = 0
      try {
        var LS2 = global.LifeShared
        if (LS2 && typeof LS2.needFor === 'function') need = Math.floor(Number(LS2.needFor(d.id, lv)) || 0)
      } catch (e2) { need = 0 }
      var pct = 0
      if (cur) pct = need > 0 ? Math.max(0, Math.min(100, Math.round(xp * 100 / need))) : 100
      out.push({ id: String(d.id), name: String(d.name), icon: String(d.icon), level: lv, xp: xp, need: need, pct: pct, known: !!cur })
    }
    return out
  }

  function lifeTotal() {
    if (EXTRA.total >= 0) return Math.floor(EXTRA.total)
    if (EXTRA.lifeText) {
      var list = lifeSkillsList()
      var s = 0
      var any = false
      for (var i = 0; i < list.length; i++) {
        if (list[i].known) { s += list[i].level; any = true }
      }
      if (any) return s
    }
    return -1
  }

  function lifeTier() {
    var t = lifeTotal()
    if (t >= 0) {
      try {
        var LS = global.LifeShared
        if (LS && LS.SKILLS && LS.SKILLS.length > 0 && typeof LS.tierName === 'function') {
          return String(LS.tierName(Math.round(t / LS.SKILLS.length)) || '')
        }
      } catch (e) { }
    }
    return ''
  }

  function commaInt(n) {
    var s = String(Math.max(0, Math.floor(Number(n) || 0)))
    var out = ''
    var c = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      c++
      if (c % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  function moneyLabel() {
    if (EXTRA.money < 0) return '—'
    return commaInt(EXTRA.money) + '원'
  }

  // 플레이 시간(분) — 클라이언트에 동기화된 바닐라 통계에서 (Chat_Server playMinutes 와 같은 식)
  function playMinutesClient() {
    if (!McStats) return -1
    try {
      var m0 = McMinecraft.getInstance()
      if (!m0 || !m0.player) return -1
      var st0 = m0.player.getStats()
      if (!st0) return -1
      var ticks = Number(st0.getValue(McStats.CUSTOM.get(McStats.PLAY_TIME)))
      if (isNaN(ticks) || ticks < 0) return -1
      return Math.floor(ticks / 1200)
    } catch (e) { return -1 }
  }

  function playLabel() {
    var m = Math.floor(Number(playMinutesClient()))
    if (isNaN(m) || m < 0) return '—'
    if (m < 60) return m + '분'
    var h = Math.floor(m / 60)
    var mm = m % 60
    if (h >= 24) {
      var d = Math.floor(h / 24)
      return d + '일 ' + (h % 24) + '시간'
    }
    return h + '시간' + (mm > 0 ? ' ' + mm + '분' : '')
  }

  // 내 파티 — { name, count } · 파티 없음 { name:'', count:0 } · 알 수 없음 null
  function partyInfo() {
    try {
      if (FTBApiCls) {
        var api = FTBApiCls.api()
        if (api && api.isClientManagerLoaded()) {
          var cm = api.getClientManager()
          if (cm) {
            var team = cm.selfTeam()
            if (team) {
              var isParty = false
              try { isParty = !!team.isPartyTeam() } catch (eP0) { isParty = false }
              if (isParty) {
                var nm = ''
                try { nm = String(team.getName().getString()) } catch (eN0) { nm = '' }
                if (!nm) { try { nm = String(team.getShortName()) } catch (eN1) { nm = '파티' } }
                var cnt = 0
                try { cnt = Number(team.getMembers().size()) } catch (eC0) { cnt = 0 }
                return { name: nm || '파티', count: Math.floor(cnt) || 0 }
              }
              return { name: '', count: 0 }
            }
          }
        }
      }
    } catch (e1) { }
    try {
      // 파티 화면이 이번 접속에 받아 둔 상태 (Party_Client_v2 → PartyShared.cli.state)
      var ps = global.PartyShared
      var stt = ps && ps.cli ? ps.cli.state : null
      if (stt && stt.loaded) {
        if (stt.hasParty) return { name: String(stt.name || '파티'), count: Math.floor(Number(stt.count) || 0) }
        return { name: '', count: 0 }
      }
    } catch (e2) { }
    return null
  }

  function partyLabel() {
    var pi = partyInfo()
    if (pi === null) return '—'
    if (!pi.name) return '없음'
    return pi.name + (pi.count > 0 ? ' · ' + pi.count + '명' : '')
  }

  function lifeBadgeText() {
    var tot = lifeTotal()
    if (tot < 0) return '생활 Lv.—'
    var tr = lifeTier()
    return '생활 Lv.' + tot + (tr ? ' · ' + tr : '')
  }

  // ═══════════════════════════════════════════════════════════════
  // 창 자리 (GUI 단위 · 전용 지도 창과 같은 520x302)
  // ═══════════════════════════════════════════════════════════════
  var WIN_W = 520
  var WIN_H = 302
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  // 7탭 (2026-12-20 개편) — 캐릭터 · 능력치 · 생활 · 상점 · 파티 · 도감 · 메뉴
  var TAB_COUNT = 9
  var TAB_STRIP_H = (TAB_COUNT - 1) * TAB_STEP + TAB_H   // 208 (참고값 — 실제 배치는 아래 DOCK_TOP/BOTTOM · 탭 수는 차원별)
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  // 2026-12-29 — 사이드 독 탭을 차원별로 통일 (생활 7탭 · 모험/보스 7탭). 고정 TABS 대신 global.MenuCore.tabsForDim(dimIdNow())
  //   차원 읽기 3중 안전화: ① mc.level.dimension() ② mc.player.level().dimension() ③ Client.level + 'namespace:path' 정규화
  //   ('ResourceKey[minecraft:dimension / kubejs:rrpg]' 표기도 kubejs:rrpg 로 뽑는다)
  var SIDE_BASE_TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'fishing', label: '낚시', glyph: 'fishing' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  function dimNorm(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    return (m && m.length > 0) ? m[m.length - 1] : ''
  }
  function dimReadOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
      } else if (d) {
        try { out = dimNorm(d.location()) } catch (eL2) { out = '' }
        if (!out) out = dimNorm(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = dimNorm(lv.dimension()) } catch (e3) {} }
    return out
  }
  function dimIdNow() {
    var mci = null
    try { if (typeof mc !== 'undefined' && mc) mci = mc } catch (eM0) {}
    if (!mci) { try { mci = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eM1) { mci = null } }
    var out = ''
    try { out = dimReadOf(mci ? mci.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mci ? mci.player : null
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = dimReadOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  function sideTabsNow() {
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return SIDE_BASE_TABS
  }

  // 왼쪽 카드
  var LC_X = 10, LC_Y = 28, LC_W = 172, LC_H = 266
  var HERO_X = 16, HERO_Y = 34, HERO_W = 160, HERO_H = 106
  var NAME_Y = 142
  var RIB_Y = 158, RIB_H = 12
  var BUB_Y = 172, BUB_H = 16
  var CLBL_Y = 196
  var CROW_Y = 206, CROW_STEP = 13, CROW_H = 11
  var ALBL_Y = 239
  var AROW_Y = 250, AROW_STEP = 11
  // 오른쪽
  var RX = 190, RW = 320
  var LIFE_Y = 28, LIFE_H = 72
  var BOOK_Y = 104, BOOK_H = 190
  var GX = 196, GY = 145, GW = 304, GH = 88
  var CARD_W = 98, CARD_H = 28, CARD_GAP_Y = 2, CARD_STEP_X = 102
  var DX = 196, DY = 236, DW = 308, DH = 52

  function pLayout(sw, sh) {
    var totalW = TAB_W + WIN_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    var ox = 0
    var oy = 0
    if (totalW > availW || WIN_H > availH) {
      k = Math.min(availW / totalW, availH / WIN_H)
      if (k < 0.5) k = 0.5
    }
    ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
    oy = Math.round((sh - WIN_H * k) / 2)
    return { k: k, ox: ox, oy: oy, w: totalW * k, h: WIN_H * k }
  }

  // 화면 좌표 변환 (스크린 영역 · EditBox 자리) — 그리는 동안의 마지막 배치
  var LZ = { k: 1, ox: 0, oy: 0 }

  function runCmd(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    var m0 = McMinecraft.getInstance()
    try { m0.player.connection.sendCommand(c); return true } catch (e) { }
    try { m0.player.connection.sendUnsignedCommand(c); return true } catch (e2) { }
    return false
  }

  // ═══════════════════════════════════════════════════════════════
  // 1) /프로필 — 유저 화면
  // ═══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('profile:open', event => {
    var d = event.data
    var mc = McMinecraft.getInstance()

    var serverMode = false
    try { serverMode = !!(d.contains && d.contains('displayMode')) } catch (eC) { }

    var rawTitles = d.getList('titles', 8)
    var state = {
      title: String(d.getString('title') || '없음'),
      nick: String(d.getString('nickname') || ''),
      nickOrig: String(d.getString('nickname') || ''),
      chatColor: String(d.getString('chatColor') || 'white'),
      nickColor: String(d.getString('nickColor') || 'white'),
      serverMode: serverMode,
      displayMode: serverMode ? String(d.getString('displayMode') || 'bracket') : 'bracket',
      nickCd: d.getInt('nickCd') || 0,
      openedAt: Date.now(),
      titles: [],
      filter: 'all',
      search: '',
      scroll: 0,
      maxScroll: 0,
      view: '없음',
      pending: '없음',
      editing: false,
      editErr: '',
      note: '',
      noteAt: 0
    }
    for (var ti = 0; ti < rawTitles.size(); ti++) {
      var tp = String(rawTitles.getString(ti)).split('|')
      state.titles.push({
        name: tp[0] || '없음',
        color: tp[1] || 'gold',
        mode: tp[2] || 'free',
        cond: tp[3] || 'none',
        unlocked: tp[4] === '1',
        progress: tp[5] || '',
        icon: tp[6] || '',
        desc: tp[7] || '',
        hidden: tp[8] === '1',
        // 10번째 칸 = 트래커 종류(cond · fish · admin) · 11번째 칸 = 받은 안내 문구(fish) — 예전 서버면 빈 값
        kind: tp[9] || '',
        how: tp[10] || '',
        // 8번째 칸 color2 (2색 반짝임 — 없으면 '' = 단색 기본) · 12번째 칸 c2
        color2: tp[11] || ''
      })
    }
    state.pending = state.title
    state.view = state.title
    if (!findTitle(state.pending)) state.pending = '없음'

    var clickAreas = []
    var hoverTip = null
    var nickBox = null
    var searchBox = null
    var statusMsg = ''
    var editRect = null
    var editSlot = null

    // 곁들인 데이터 새로 요청 — 생활/소지금(life:bar)
    EXTRA.total = -1
    EXTRA.money = -1
    EXTRA.lifeText = ''
    EXTRA.on = true
    requestExtras()

    function findTitle(name) {
      for (var i = 0; i < state.titles.length; i++) {
        if (state.titles[i].name === name) return state.titles[i]
      }
      return null
    }

    function isOwned(t) {
      if (!t) return false
      return t.name === '없음' || t.unlocked
    }

    // 칭호 색은 관리자가 칭호 정의에서 정한 고정 색만 쓴다 (유저 선택 색 없음)
    function effTitleColor(name) {
      var t = findTitle(name)
      return t ? t.color : 'gold'
    }
    function effTitleColor2(name) {
      var t = findTitle(name)
      return (t && t.color2) ? t.color2 : ''
    }

    // 진행률 문자열 '현재/목표' → { cur, need, pct } (없거나 이상하면 null)
    function progressInfo(t) {
      if (!t) return null
      var p = String(t.progress || '')
      var m = p.split('/')
      if (m.length < 2) return null
      var a = Number(m[0])
      var b = Number(m[1])
      if (isNaN(a) || isNaN(b) || !(b > 0)) return null
      if (a < 0) a = 0
      if (a > b) a = b
      return { cur: a, need: b, pct: Math.round(a * 100 / b) }
    }

    function progressPct(t) {
      var d = progressInfo(t)
      return d ? Math.max(0, Math.min(100, d.pct)) : 0
    }

    // 예: '12 / 16 · 75%'
    function progressLabel(t) {
      var d = progressInfo(t)
      if (!d) return ''
      return d.cur + ' / ' + d.need + ' · ' + d.pct + '%'
    }

    // ═══════════════════════════════════════════════════════════════
    // 잠긴 칭호 진행률 트래커
    //   · cond   : 조건 해금(자동) — 서버 progressText
    //   · fish   : 낚시 도감 전종 완성 자동 지급 [낚시왕]
    //   · admin  : '관리자 부여 전용'
    //   · hidden : 비밀 칭호 — 공개 전까지 조건·진행률을 숨긴다
    // ═══════════════════════════════════════════════════════════════
    function trackKind(t) {
      if (!t || isOwned(t)) return ''
      if (t.hidden) return 'hidden'
      if (t.kind === 'fish') return 'fish'
      if (t.progress) return 'cond'
      if (t.kind === 'cond') return 'cond'
      if (t.kind === 'admin') return 'admin'
      return (t.mode === 'cond') ? 'cond' : 'admin'
    }

    function isTrackable(t) {
      var k = trackKind(t)
      return (k === 'cond' || k === 'fish') && !!progressInfo(t)
    }

    function howText(t) {
      var k = trackKind(t)
      if (k === 'admin') return '관리자 부여 전용'
      if (k === 'hidden') return '비밀 칭호 · 조건 비공개'
      if (k === 'fish') return t.how || '낚시 도감 전종 완성'
      if (k === 'cond') return formatCondText(t.mode, t.cond)
      return ''
    }

    function rowHow(t) {
      var k = trackKind(t)
      if (k === 'admin') return '직접 획득 조건이 없는 칭호예요'
      if (k === 'hidden') return '조건을 달성하면 공개됩니다'
      return howText(t)
    }

    function counts() {
      var owned = 0
      var total = 0
      var track = 0
      for (var i = 0; i < state.titles.length; i++) {
        var t = state.titles[i]
        if (t.name === '없음') continue
        total++
        if (t.unlocked) owned++
        else if (isTrackable(t)) track++
      }
      return { owned: owned, total: total, track: track }
    }

    function visibleTitles() {
      var q = String(state.search || '').replace(/^\s+|\s+$/g, '').toLowerCase()
      var out = []
      for (var i = 0; i < state.titles.length; i++) {
        var t = state.titles[i]
        if (state.filter === 'owned' && !isOwned(t)) continue
        if (state.filter === 'locked' && isOwned(t)) continue
        if (q) {
          if (t.hidden && !t.unlocked) continue
          if (String(t.name).toLowerCase().indexOf(q) < 0) continue
        }
        out.push(t)
      }
      return out
    }

    // 진행률 트래커 목록 — 잠긴 칭호를 '지금 달성에 가까운 순'으로
    function trackerList() {
      var q = String(state.search || '').replace(/^\s+|\s+$/g, '').toLowerCase()
      var out = []
      for (var i = 0; i < state.titles.length; i++) {
        var t = state.titles[i]
        if (t.name === '없음' || isOwned(t)) continue
        if (q) {
          if (t.hidden) continue
          if (String(t.name).toLowerCase().indexOf(q) < 0) continue
        }
        out.push({ t: t, i: i })
      }
      function rank(o) {
        var k = trackKind(o.t)
        if (k === 'hidden') return 3
        if (k === 'admin') return 2
        return isTrackable(o.t) ? 0 : 1
      }
      out.sort(function (a, b) {
        var ra = rank(a)
        var rb = rank(b)
        if (ra !== rb) return ra - rb
        if (ra === 0) {
          var pa = progressPct(a.t)
          var pb = progressPct(b.t)
          if (pb !== pa) return pb - pa
        }
        return a.i - b.i
      })
      var res = []
      for (var j = 0; j < out.length; j++) res.push(out[j].t)
      return res
    }

    function setNote(msg) {
      state.note = String(msg)
      state.noteAt = Date.now()
      statusMsg = state.note
    }

    // ═══════════════════════════════════════════════════════════════
    // PF-C · 모노 다크 글래스 키트 — 논리 1600×900 · 외부 PNG(profile_pfc/)
    // ═══════════════════════════════════════════════════════════════
    function pfCol(r, g, b) { return (0xFF000000 | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0 }
    function pfAlpha(col, a) {
      var c = col | 0
      var aa = Math.max(0, Math.min(255, Math.round(a * 255)))
      return (((aa << 24) | (c & 0xFFFFFF)) | 0)
    }
    function pfRgb(col) {
      var c = col | 0
      return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
    }

    var PF_WHITE = pfCol(245, 247, 250)
    var PF_MUTED = pfCol(178, 186, 202)
    var PF_DIM = pfCol(134, 142, 160)
    var PF_GOLD = pfCol(242, 200, 121)
    var PF_GOLD_HI = pfCol(255, 226, 156)
    var PF_MINT = pfCol(110, 231, 183)
    var PF_MINT_HI = pfCol(206, 255, 234)
    var PF_VIOLET = pfCol(183, 148, 255)
    var PF_PURPLE = pfCol(200, 162, 255)
    var PF_SOFT_RED = pfCol(255, 156, 156)
    var PF_AQUA = pfCol(85, 255, 255)
    var PF_DARK = pfCol(12, 14, 22)
    var PF_INK = pfCol(26, 19, 8)

    // ── 텍스처 ── 대단위 blit 은 죄다 pfRaw 하나를 거친다 ──
    var PF_DIR = 'textures/gui/profile_pfc/'
    var PF_TEXX = {
      backdrop: { path: PF_DIR + 'backdrop.png', size: [800, 450] },
      glow: { path: PF_DIR + 'glow.png', size: [128, 128] },
      icons: { path: PF_DIR + 'icons.png', size: [3904, 64] },
      disc: { path: PF_DIR + 'disc.png', size: [64, 64] },
      ringc: { path: PF_DIR + 'ringc.png', size: [64, 64] }
    }
    // icons.png 칸 순서 — art/build_textures.py 의 ICONS 와 같아야 한다
    var PF_ICON_ORDER = [
      'crown-simple-fill', 'seal-check-fill', 'pencil-simple-fill', 'chat-circle-dots-fill',
      'user-circle-fill', 'plant-fill', 'storefront-fill', 'fish-fill',
      'users-three-fill', 'book-open-fill', 'squares-four-fill', 'star-fill',
      'magnifying-glass-fill', 'coins-fill', 'clock-fill', 'x-fill',
      'compass-fill', 'sword-fill', 'diamond-fill', 'crown-fill',
      'hammer-fill', 'sparkle-fill', 'buildings-fill', 'question-fill',
      'map-trifold-fill', 'flask-fill', 'prohibit-fill', 'lock-simple-fill',
      'medal-fill', 'check-fill', 'plus-fill', 'minus-fill',
      'paw-print-fill', 'cooking-pot-fill', 'target-fill',
      'chart-bar-fill', 'lightning-fill', 'shield-check-fill', 'crosshair-fill',
      'fire-fill', 'heart-fill', 'arrows-out-cardinal-fill', 'drop-fill',
      'arrows-clockwise-fill', 'footprints-fill', 'wind-fill', 'list-checks-fill',
      'gauge-fill', 'barbell-fill', 'clover-fill', 'arrow-u-up-left-fill',
      'shield-fill', 't-shirt-fill', 'pants-fill', 'boot-fill',
      'eye-fill', 'eye-slash-fill', 'caret-right-fill', 'caret-down-fill',
      'arrow-right-fill', 'gift-fill'
    ]
    var PF_ICON_IDX = {}
    for (var pfI0 = 0; pfI0 < PF_ICON_ORDER.length; pfI0++) PF_ICON_IDX[PF_ICON_ORDER[pfI0]] = pfI0
    var PF_CELL = 64

    var pfRS = null
    try { pfRS = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (ePfRs) { pfRS = null }

    var pfTx = { tried: false, map: {} }
    var pfLogged = {}
    function pfLogOnce(what, err) {
      var k = what + ':' + String(err)
      if (pfLogged[k]) return
      pfLogged[k] = true
      try { console.error('[Profile] ' + what + ': ' + err) } catch (e0) { }
    }
    function pfRl(path) {
      try {
        var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
        try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) { }
        try { return RL.parse('kubejs:' + path) } catch (e2) { }
        return null
      } catch (e3) { return null }
    }
    function pfTxInit() {
      if (pfTx.tried) return
      pfTx.tried = true
      try {
        var mci = McMinecraft.getInstance()
        var rm = mci ? mci.getResourceManager() : null
        if (!rm) { pfTx.tried = false; return }
        for (var k in PF_TEXX) {
          if (!Object.prototype.hasOwnProperty.call(PF_TEXX, k)) continue
          try {
            var rl = pfRl(PF_TEXX[k].path)
            if (!rl) continue
            var res = rm.getResource(rl)
            var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
            if (present) pfTx.map[k] = rl
          } catch (e1) { }
        }
      } catch (e2) { pfLogged['txinit'] = true }
    }

    var pfBlendPrev = null
    function pfBlendBegin() {
      pfBlendPrev = null
      if (!pfRS) return
      try {
        var c = pfRS.getShaderColor()
        if (c && c.length >= 4) pfBlendPrev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
      } catch (eC) { pfBlendPrev = null }
      try { pfRS.enableBlend() } catch (eB) { pfLogOnce('blend', eB) }
      try { pfRS.defaultBlendFunc() } catch (eF) { }
      try { pfRS.setShaderColor(1, 1, 1, 1) } catch (eS) { }
    }
    function pfBlendEnd() {
      if (!pfRS) return
      try {
        if (pfBlendPrev && pfBlendPrev.length >= 4) pfRS.setShaderColor(pfBlendPrev[0], pfBlendPrev[1], pfBlendPrev[2], pfBlendPrev[3])
        else pfRS.setShaderColor(1, 1, 1, 1)
      } catch (e0) { }
      try { pfRS.enableBlend() } catch (e1) { }
      try { pfRS.defaultBlendFunc() } catch (e2) { }
    }
    // 11인자 blit + 틴트 — 전후 블렌드·셰이더 색 강제, finally 로 복원
    function pfRaw(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
      if (!rl) return false
      dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
      if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
      pfBlendBegin()
      try {
        if (pfRS && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
          pfRS.setShaderColor(tr, tg, tb, ta)
        }
        g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
        return true
      } catch (e) {
        pfLogOnce('blit', e)
        return false
      } finally {
        pfBlendEnd()
      }
    }
    function pfTxFull(g, key, x, y, w, h, tr, tg, tb, ta) {
      if (!pfTx.tried) pfTxInit()
      var rl = pfTx.map[key]
      var def = PF_TEXX[key]
      if (!rl || !def) return false
      return pfRaw(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
        tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
    }
    // 글로우 — 중심 (cx,cy), 반지름 (rw,rh) 타원형. col 은 0xRRGGBB(알파 무시), am 은 0..1
    function pfGlow(g, cx, cy, rw, rh, col, am) {
      var c = pfRgb(col | 0xFF000000)
      var a = Math.max(0, Math.min(1, am === undefined ? 1 : am))
      if (a <= 0.01 || rw <= 0 || rh <= 0) return
      pfTxFull(g, 'glow', cx - rw, cy - rh, rw * 2, rh * 2, c.r / 255, c.g / 255, c.b / 255, a)
    }
    function pfDisc(g, cx, cy, d, col, am) {
      var c = pfRgb(col | 0xFF000000)
      var baseA = ((col | 0) >>> 24) & 0xFF
      var a = (baseA / 255) * (am === undefined ? 1 : am)
      if (a <= 0.01 || d <= 0) return
      pfTxFull(g, 'disc', cx - d / 2, cy - d / 2, d, d, c.r / 255, c.g / 255, c.b / 255, a)
    }
    function pfRingC(g, cx, cy, d, col, am) {
      var c = pfRgb(col | 0xFF000000)
      var baseA = ((col | 0) >>> 24) & 0xFF
      var a = (baseA / 255) * (am === undefined ? 1 : am)
      if (a <= 0.01 || d <= 0) return
      pfTxFull(g, 'ringc', cx - d / 2, cy - d / 2, d, d, c.r / 255, c.g / 255, c.b / 255, a)
    }
    // 아이콘 — 가운데(cx,cy) 기준 size 정사각형. col 은 0xAARRGGBB
    function pfIcon(g, name, cx, cy, size, col, am) {
      var idx = PF_ICON_IDX[name]
      if (idx === undefined) return false
      if (!pfTx.tried) pfTxInit()
      var rl = pfTx.map.icons
      if (!rl) return false
      var c = pfRgb(col | 0xFF000000)
      var baseA = ((col | 0) >>> 24) & 0xFF
      var a = (baseA / 255) * (am === undefined ? 1 : am)
      return pfRaw(g, rl, cx - size / 2, cy - size / 2, size, size, idx * PF_CELL, 0,
        PF_CELL, PF_CELL, PF_CELL * PF_ICON_ORDER.length, PF_CELL, c.r / 255, c.g / 255, c.b / 255, a)
    }

    // ── 그리기 기본 — g.fill 은 끝점 두 개 → fillRect 헬퍼만 ──
    function pfFR(g, x, y, w, h, col) {
      if (!(w > 0) || !(h > 0)) return
      try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) { pfLogOnce('fill', e) }
    }
    function pfRowInset(i, h, r) {
      if (r <= 0) return 0
      var rr = Math.min(r, h / 2)
      var dy = 0
      if (i < rr) dy = rr - (i + 0.5)
      else if (i >= h - rr) dy = (i + 0.5) - (h - rr)
      else return 0
      var t = rr * rr - dy * dy
      if (t <= 0) return rr
      return rr - Math.sqrt(t)
    }
    function pfRound(g, x, y, w, h, r, col) {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
      if (w <= 0 || h <= 0) return
      var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
      if (rad < 0.75) { pfFR(g, x, y, w, h, col); return }
      for (var i = 0; i < h; i++) {
        var ins = Math.round(pfRowInset(i, h, rad))
        if (w - ins * 2 <= 0) continue
        pfFR(g, x + ins, y + i, w - ins * 2, 1, col)
      }
    }
    function pfRing(g, x, y, w, h, r, t, col) {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
      if (w <= 0 || h <= 0) return
      var th = Math.max(1, Math.round(Number(t) || 1))
      var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
      if (rad < 0.75) {
        pfFR(g, x, y, w, th, col); pfFR(g, x, y + h - th, w, th, col)
        pfFR(g, x, y, th, h, col); pfFR(g, x + w - th, y, th, h, col)
        return
      }
      var ih = h - th * 2
      var iw = w - th * 2
      var irad = Math.max(0, rad - th)
      for (var i = 0; i < h; i++) {
        var o = Math.round(pfRowInset(i, h, rad))
        var j = i - th
        var hasIn = (j >= 0 && j < ih && iw > 0)
        var a0 = x + o
        var a1 = x + w - o
        if (!hasIn) { pfFR(g, a0, y + i, a1 - a0, 1, col); continue }
        var oi = Math.round(pfRowInset(j, ih, irad))
        var b0 = x + th + oi
        var b1 = x + w - th - oi
        if (b0 > a0) pfFR(g, a0, y + i, b0 - a0, 1, col)
        if (a1 > b1) pfFR(g, b1, y + i, a1 - b1, 1, col)
      }
    }
    function pfRingCircle(g, cx, cy, rad, thick, col) {
      var rr = Math.round(rad)
      if (rr <= 0) return
      var tw = Math.max(1, Math.round(thick || 1))
      var innerR = Math.max(0, rad - tw)
      for (var dy = -rr; dy <= rr; dy++) {
        var t1 = rad * rad - dy * dy
        if (t1 < 0) continue
        var outer = Math.round(Math.sqrt(t1))
        if (outer <= 0) continue
        var t2 = innerR * innerR - dy * dy
        var inner = t2 > 0 ? Math.round(Math.sqrt(t2)) : 0
        if (inner <= 0) {
          pfFR(g, cx - outer, cy + dy, outer * 2 + 1, 1, col)
        } else {
          pfFR(g, cx - outer, cy + dy, outer - inner, 1, col)
          pfFR(g, cx + inner, cy + dy, outer - inner, 1, col)
        }
      }
    }
    function pfBar(g, x, y, w, h, pct, col, glow) {
      if (w <= 0 || h <= 0) return
      var p0 = Math.max(0, Math.min(100, Number(pct) || 0)) / 100
      pfRound(g, x, y, w, h, h / 2, pfAlpha(PF_WHITE, 0.10))
      var fw = w * p0
      if (fw <= 0.5) return
      if (fw < h) fw = Math.min(w, h)
      if (glow) pfGlow(g, x + fw / 2, y + h / 2, fw / 2 + h, h * 1.6, col, 0.28)
      pfRound(g, x, y, fw, h, h / 2, col)
      if (fw > h * 1.4) pfRound(g, x + h * 0.45, y + Math.max(0.5, h * 0.14), fw - h * 0.9, Math.max(1, h * 0.3), h * 0.15, pfAlpha(PF_WHITE, 0.30))
    }

    // ── 글자 — 논리 em px → 포즈 배율 em×0.112 (ESC-A · 출석부 AT-B v2 와 같은 규칙) ──
    function pfTS(em) { return Number(em) * 0.112 }
    function pfW(font, text, em) { return textWidth(font, String(text === undefined || text === null ? '' : text)) * pfTS(em) }
    function pfScaleStr(g, font, s, x, y, sc, col, shadow) {
      if (!s) return
      if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, col, shadow); return }
      try {
        g.pose().pushPose()
        g.pose().translate(x, y, 0)
        g.pose().scale(sc, sc, 1)
        drawStr(g, font, s, 0, 0, col, shadow)
        g.pose().popPose()
      } catch (e) {
        try { g.pose().popPose() } catch (e2) { }
        drawStr(g, font, s, x, y, col, shadow)
      }
    }
    // 왼쪽 · 세로 가운데 정렬 (cy)
    function pfL(g, font, text, x, cy, em, col, shadow) {
      var s = String(text === undefined || text === null ? '' : text)
      if (!s) return 0
      var sc = pfTS(em)
      pfScaleStr(g, font, s, x, cy - 4 * sc, sc, col, shadow)
      return textWidth(font, s) * sc
    }
    function pfR(g, font, text, right, cy, em, col, shadow) {
      var s = String(text === undefined || text === null ? '' : text)
      if (!s) return 0
      var sc = pfTS(em)
      var w = textWidth(font, s) * sc
      pfScaleStr(g, font, s, right - w, cy - 4 * sc, sc, col, shadow)
      return w
    }
    function pfC(g, font, text, cx, cy, em, col, shadow) {
      var s = String(text === undefined || text === null ? '' : text)
      if (!s) return 0
      var sc = pfTS(em)
      var w = textWidth(font, s) * sc
      pfScaleStr(g, font, s, cx - w / 2, cy - 4 * sc, sc, col, shadow)
      return w
    }
    function pfFitEm(font, text, maxW, em) {
      var w = pfW(font, text, em)
      if (w <= maxW || w <= 0) return em
      return Math.max(7.5, em * (maxW / w))
    }
    function pfFit(font, text, maxW, em) {
      var s = String(text === undefined || text === null ? '' : text)
      var sc = pfTS(em)
      var maxRaw = sc > 0 ? maxW / sc : maxW
      if (textWidth(font, s) <= maxRaw) return s
      return fitText(font, s, maxRaw)
    }
    function pfLerpCol(a, b, t) {
      a = a | 0
      b = b | 0
      var tt = Math.max(0, Math.min(1, t))
      var r = Math.round(((a >> 16) & 0xFF) * (1 - tt) + ((b >> 16) & 0xFF) * tt)
      var gg = Math.round(((a >> 8) & 0xFF) * (1 - tt) + ((b >> 8) & 0xFF) * tt)
      var bb = Math.round((a & 0xFF) * (1 - tt) + (b & 0xFF) * tt)
      return (0xFF000000 | (r << 16) | (gg << 8) | bb) | 0
    }
    // 2색 칭호 그라데이션 글자 + 반짝 밴드 (color1 ↔ color2 · 1.8초 주기)
    function pfGrad(g, font, text, x, cy, em, c1id, c2id, align, shadow, shimmerOn) {
      var s = String(text === undefined || text === null ? '' : text)
      if (!s) return 0
      var sc = pfTS(em)
      var tot = textWidth(font, s)
      var tw = tot * sc
      var sx = x
      if (align === 'c') sx = x - tw / 2
      else if (align === 'r') sx = x - tw
      var c1 = colorInt(c1id)
      var c2 = c2id ? colorInt(c2id) : 0
      var phase = (Date.now() % 1800) / 1800
      var dx = 0
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i)
        var cw = textWidth(font, ch)
        var frac = tot > 0 ? (dx + cw / 2) / tot : 0
        var col = c2 ? pfLerpCol(c1, c2, frac) : c1
        if (shimmerOn && c2) {
          var dph = Math.abs(frac - phase)
          if (dph > 0.5) dph = 1 - dph
          var band = Math.exp(-(dph * dph) / (2 * 0.075 * 0.075))
          if (band > 0.02) col = pfLerpCol(col, 0xFFFFFF, band * 0.62)
        }
        pfScaleStr(g, font, ch, sx + dx * sc, cy - 4 * sc, sc, col, shadow)
        dx += cw
      }
      return tw
    }

    // 유리 판 — 어두운 틴트 + 1px 테두리 + 윗면 광택
    function pfGlass(g, x, y, w, h, r, tintCol, alpha, borderCol, borderA, borderW, sheen) {
      if (w <= 0 || h <= 0) return
      pfRound(g, x, y, w, h, r, pfAlpha(pfCol((tintCol >> 16) & 0xFF, (tintCol >> 8) & 0xFF, tintCol & 0xFF), alpha))
      if (sheen) {
        var ins = Math.max(4, Math.min(r, w / 2 - 1))
        pfRound(g, x + ins, y + 1.5, w - ins * 2, 1.4, 0.7, pfAlpha(PF_WHITE, 0.16))
      }
      if (borderA > 0) pfRing(g, x, y, w, h, r, borderW || 1, pfAlpha(borderCol, borderA))
    }

    // 툴팁 (다크 글래스)
    function pfTooltip(g, font, mx, my, lines) {
      if (!lines || lines.length < 1) return
      var em = 12.5
      var maxW = 0
      for (var i = 0; i < lines.length; i++) {
        var w0 = pfW(font, lines[i].text, em)
        if (w0 > maxW) maxW = w0
      }
      var tw = Math.min(420, maxW + 28)
      var th = lines.length * 19 + 14
      var tx = mx + 16
      var ty = my + 10
      if (tx + tw > 1592) tx = mx - tw - 12
      if (ty + th > 892) ty = my - th - 10
      if (tx < 8) tx = 8
      if (ty < 8) ty = 8
      try { g.pose().pushPose(); g.pose().translate(0, 0, 300) } catch (eZ) { }
      pfGlow(g, tx + tw / 2, ty + th / 2, tw * 0.6, th * 0.8, 0x000000, 0.55)
      pfGlass(g, tx, ty, tw, th, 12, pfCol(10, 12, 18), 0.94, PF_WHITE, 0.20, 1, true)
      for (var j = 0; j < lines.length; j++) {
        pfL(g, font, pfFit(font, lines[j].text, tw - 24, em), tx + 12, ty + 14 + j * 19, em, lines[j].color | 0, false)
      }
      try { g.pose().popPose() } catch (eZ2) { }
    }

    // ── 배치 (논리 1600×900 · 확정 시안 build_pfc.py 좌표 그대로) ──
    var PFG = {
      W: 1600, H: 900,
      WX0: 72, WY0: 96, WX1: 1528, WY1: 844,
      RAIL_X: 96, RAIL_Y: 198, RAIL_W: 94, RAIL_TH: 46, RAIL_STEP: 52, RAIL_BOTTOM: 816,
      CX0: 210, CY0: 192, CX1: 690, CY1: 820,
      SX0: 708, SY0: 192, SX1: 1496, SY1: 312,
      KX0: 708, KY0: 328, KX1: 1496, KY1: 696,
      DX0: 708, DY0: 712, DX1: 1496, DY1: 820,
      GX: 728, GY: 414, GW: 768, GH: 262, GTW: 379, GTH: 44, GSTEP: 51, GGAP: 10,
      FOOT_Y: 872
    }
    var PF_TAB_GLYPH = {
      character: 'user-circle-fill', stats: 'chart-bar-fill', skill: 'sparkle-fill', life: 'plant-fill',
      shop: 'storefront-fill', fishing: 'fish-fill', party: 'users-three-fill', codex: 'book-open-fill',
      menu: 'squares-four-fill', trade: 'coins-fill', mail: 'chat-circle-dots-fill', attendance: 'seal-check-fill',
      ranking: 'star-fill', map: 'map-trifold-fill', adventureshop: 'storefront-fill'
    }
    var PF_TITLE_GLYPH = {
      '없음': 'prohibit-fill', '모험가': 'compass-fill', '건축가': 'buildings-fill', '광부': 'diamond-fill',
      '사냥꾼': 'sword-fill', '낚시꾼': 'fish-fill', '낚시왕': 'crown-fill', '대장장이': 'hammer-fill',
      '마법사': 'sparkle-fill', '상인': 'coins-fill', '탐험가': 'map-trifold-fill', '연금술사': 'flask-fill'
    }
    var PF_LIFE_GLYPH = {
      mining: 'diamond-fill', farming: 'plant-fill', husbandry: 'paw-print-fill',
      fishing: 'fish-fill', cooking: 'cooking-pot-fill', hunting: 'target-fill'
    }
    var PF_LIFE_COL = {
      mining: pfCol(124, 184, 255), farming: pfCol(143, 224, 122), husbandry: pfCol(231, 179, 122),
      fishing: pfCol(111, 227, 232), cooking: pfCol(255, 184, 107), hunting: pfCol(255, 143, 158)
    }
    var PF_LIFE_ORDER = ['mining', 'farming', 'husbandry', 'fishing', 'cooking', 'hunting']

    var PF_LAY = { k: 1, ox: 0, oy: 0, vw: 1600, vh: 900 }
    function pfLayout(sw, sh) {
      var k = Math.min(Number(sw) / PFG.W, Number(sh) / PFG.H)
      if (!(k > 0.05)) k = 0.05
      PF_LAY.k = k
      PF_LAY.ox = Math.round((Number(sw) - PFG.W * k) / 2)
      PF_LAY.oy = Math.round((Number(sh) - PFG.H * k) / 2)
      PF_LAY.vw = Number(sw) / k
      PF_LAY.vh = Number(sh) / k
      return PF_LAY
    }

    // ── 칭호 표시 도우미 ──
    function titleGlyph(t) {
      if (!t) return 'medal-fill'
      if (t.hidden && !isOwned(t)) return 'question-fill'
      var g0 = PF_TITLE_GLYPH[t.name]
      if (g0) return g0
      return 'medal-fill'
    }
    function titleRingCol(t) {
      if (!t || t.name === '없음') return pfCol(150, 158, 170)
      if (t.hidden && !isOwned(t)) return pfCol(183, 124, 255)
      return colorInt(t.color) | 0
    }
    function titleStatus(t) {
      var tk = trackKind(t)
      if (t.name === '없음') return { text: (t.name === state.pending) ? '장착 중' : '기본', col: PF_MUTED }
      if (t.hidden && !isOwned(t)) return { text: '비밀', col: PF_PURPLE }
      if (isOwned(t)) return { text: (state.pending === t.name) ? '장착 중' : '보유', col: (state.pending === t.name) ? PF_GOLD : PF_MINT }
      if (tk === 'admin') return { text: '관리자 부여', col: PF_MUTED }
      return { text: '미보유', col: PF_MUTED }
    }
    function titleNameCol(t) {
      if (!t || t.name === '없음') return PF_WHITE
      if (t.hidden && !isOwned(t)) return PF_PURPLE
      if (!isOwned(t) && trackKind(t) === 'admin') return pfCol(150, 200, 210)
      return colorInt(t.color) | 0
    }

    // 메달 — 원판(ring color) + 안쪽 어두운 판 + 글리프. hidden 이면 자물쇠
    function pfMedal(g, cx, cy, d, t, glowOn, hiddenForce, ringOverride) {
      var hidden = hiddenForce !== undefined ? hiddenForce : (t && t.hidden && !isOwned(t))
      var owned = t ? isOwned(t) : false
      var dim = t ? ((!owned) && (hidden || trackKind(t) === 'admin')) : false
      var ring = ringOverride ? (ringOverride | 0) : titleRingCol(t)
      var r = d / 2
      if (glowOn) pfGlow(g, cx, cy, r * 1.9, r * 1.9, ring, 0.36)
      pfGlow(g, cx, cy + d * 0.05, r * 1.25, r * 1.25, 0x000000, 0.42)
      pfDisc(g, cx, cy, d, ring, dim ? 0.42 : 1)
      var inset = Math.max(1.6, d * 0.09)
      pfDisc(g, cx, cy, d - inset * 2, hidden ? pfCol(38, 30, 52) : pfCol(22, 25, 32), 1)
      // 유리 광택
      pfRound(g, cx - r * 0.70, cy - r * 0.80, r * 1.40, r * 0.66, r * 0.33, pfAlpha(PF_WHITE, dim ? 0.03 : 0.07))
      var icomp = hidden ? pfCol(240, 234, 251) : (dim ? pfCol(128, 134, 148) : ring)
      // 글리프 그림자
      pfIcon(g, titleGlyph(t), cx + d * 0.015, cy + d * 0.035, d * 0.50, 0x66000000, 0.9)
      pfIcon(g, titleGlyph(t), cx, cy, d * 0.50, icomp, dim ? 0.66 : 1)
      if (hidden) pfIcon(g, 'lock-simple-fill', cx + r * 0.46, cy + r * 0.46, d * 0.40, pfCol(240, 234, 251), 0.96)
    }

    // 왼쪽 카드의 착용(예정) 제목 — 메달 + 2색 그라데이션 칭호 + 스타일 칩
    function pfPendingTitle(t) {
      if (t && t.name !== '없음') return t
      return null
    }

    // 3D 플레이어 모델 — 바닐라 renderEntityInInventoryFollowsMouse, 실패 시 2D 인형
    function pfAvatar3D(g, ccx, topY, botY, mx, my) {
      var drawn = false
      if (McInventoryScreen && mc && mc.player) {
        try {
          McInventoryScreen.renderEntityInInventoryFollowsMouse(g, ccx - 55, topY, ccx + 55, botY, 62, 0.0625, mx, my, mc.player)
          drawn = true
        } catch (e3d) { drawn = false }
      }
      if (!drawn) drawFigure(g, mc, ccx - 55, topY + 10, 110, botY - topY - 8)
    }

    // 채팅 미리보기 얼굴 (스킨 머리 2D)
    function pfFace(g, x, y, s) {
      var rl = null
      try { rl = skinTexture(mc) } catch (eSk) { rl = null }
      var drew = false
      if (rl) {
        try {
          skinBlit(g, rl, x, y, s, s, 8, 8, 8, 8)
          skinBlit(g, rl, x, y, s, s, 40, 8, 8, 8)
          drew = true
        } catch (eBl) { drew = false }
      }
      if (!drew) pfRound(g, x, y, s, s, s * 0.28, pfCol(214, 160, 118))
    }

    function pfSwitchTab(id) {
      if (id === 'character') return true
      var cli = null
      try { var core = global.MapCore; cli = core ? core.cli : null } catch (e0) { cli = null }
      if (cli && typeof cli.tapTab === 'function') {
        try { if (cli.tapTab(id)) return true } catch (e1) { }
      }
      if (id === 'shop') {
        try { try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) { }; mc.player.sendData('shop:refresh', {}); return true } catch (e3) { }
        return runCmd('상점')
      }
      if (id === 'trade') return runCmd('경매')
      if (id === 'mail') return runCmd('우편함')
      if (id === 'life') {
        try { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL2) { }; mc.player.sendData('life:request_open', {}); return true } catch (e4) { }
        return runCmd('생활')
      }
      if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
        try {
          var mc0 = global.MenuCore
          if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function') { if (mc0.cli.openTab(id)) return true }
        } catch (eM) { }
        if (id === 'menu') return runCmd('메뉴')
        return false
      }
      if (id === 'map') {
        try {
          var rw = global.RRPGWorld
          if (rw && rw.cli && typeof rw.cli.open === 'function') { if (rw.cli.open()) return true }
        } catch (eR) { }
        return runCmd('대륙지도')
      }
      if (id === 'party') {
        try {
          var ps = global.PartyShared
          var pc = ps ? ps.cli : null
          if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
        } catch (e6) { }
        return runCmd('파티')
      }
      if (id === 'attendance') return runCmd('출석')
      if (id === 'ranking') return runCmd('랭킹')
      return false
    }

    function openManage() {
      try { mc.setScreen(null) } catch (e0) { }
      var sent = false
      try {
        if (mc.player && mc.player.connection && typeof mc.player.connection.sendCommand === 'function') {
          mc.player.connection.sendCommand('프로필 관리')
          sent = true
        }
      } catch (e1) { }
      if (!sent) {
        try {
          mc.player.connection.sendUnsignedCommand('프로필 관리')
          sent = true
        } catch (e2) { }
      }
      if (!sent) {
        setNote('칭호 관리는 /프로필 관리 로 열 수 있어요 (OP 전용)')
        try { mc.setScreen(screen) } catch (e3) { }
      }
    }

    // ── 화면 그리기 ────────────────────────────────────────────────
    function pfBackdrop(g) {
      var vx = -PF_LAY.ox / PF_LAY.k
      var vy = -PF_LAY.oy / PF_LAY.k
      if (!pfTxFull(g, 'backdrop', vx, vy, PF_LAY.vw, PF_LAY.vh, 1, 1, 1, 1)) {
        pfFR(g, vx, vy, PF_LAY.vw, PF_LAY.vh, pfAlpha(pfCol(10, 10, 20), 0.80))
      }
    }

    function pfBrand(g, font) {
      var x = 56, y = 40, w = 248, h = 48
      pfGlass(g, x, y, w, h, h / 2, pfCol(18, 21, 26), 0.52, PF_WHITE, 0.16, 1, false)
      var cy = y + h / 2
      pfRound(g, x + 20, cy - 4.5, 9, 9, 4.5, pfAlpha(PF_WHITE, 0.92))
      var w1 = pfL(g, font, 'RAKS CREATE', x + 40, cy - 0.6, 15.5, pfCol(238, 242, 248), false)
      var x2 = x + 40 + w1 + 14
      pfRound(g, x2, cy - 8, 1.2, 16, 0.6, pfAlpha(PF_WHITE, 0.22))
      pfL(g, font, '프로필', x2 + 12, cy - 0.4, 14, PF_MUTED, false)
    }

    function pfCloseBtn(g, mx, my) {
      var cx = 1520, cy = 64, r = 23
      var hov = hit(mx, my, cx - r, cy - r, r * 2, r * 2)
      if (hov) pfGlow(g, cx, cy, r * 1.5, r * 1.5, PF_WHITE, 0.18)
      pfGlass(g, cx - r, cy - r, r * 2, r * 2, r, pfCol(20, 23, 28), hov ? 0.72 : 0.52, PF_WHITE, hov ? 0.36 : 0.20, 1.1, false)
      pfIcon(g, 'x-fill', cx, cy, 20, PF_WHITE, 0.95)
      clickAreas.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, fn: function () { try { mc.setScreen(null) } catch (e) { } } })
    }

    function pfWindow(g) {
      var x0 = PFG.WX0, y0 = PFG.WY0, x1 = PFG.WX1, y1 = PFG.WY1
      pfGlow(g, 800, 470, 820, 430, pfCol(180, 150, 240), 0.14)
      pfGlow(g, 800, 480, 760, 400, 0x000000, 0.40)
      pfGlass(g, x0, y0, x1 - x0, y1 - y0, 26, pfCol(13, 12, 24), 0.58, PF_WHITE, 0.16, 1.1, true)
    }

    function pfHeader(g, font, mx, my) {
      pfIcon(g, 'crown-simple-fill', 118, 142, 28, PF_GOLD, 1)
      pfL(g, font, '프로필', 142, 140.5, 27, PF_WHITE, true)
      var tw0 = pfW(font, '프로필', 27)
      var dvx = 142 + tw0 + 18
      pfRound(g, dvx, 126, 1.2, 30, 0.6, pfAlpha(PF_WHITE, 0.20))
      var nx = dvx + 18
      var nickTxt = pfFit(font, state.nick || '???', 150, 18)
      var nw = pfL(g, font, nickTxt, nx, 140.5, 18, pfCol(224, 228, 244), false)
      // 착용 예정 칭호 칩 (2색이면 그라데이션)
      var pt = findTitle(state.pending)
      var label = ''
      if (pt && pt.name !== '없음') {
        label = (state.serverMode && state.displayMode === 'plain') ? pt.name : ('[' + pt.name + ']')
      } else {
        label = '[칭호 없음]'
      }
      var lw = pfW(font, label, 13) + 26
      var px0 = nx + nw + 12
      pfRound(g, px0, 128, lw, 24, 12, pfAlpha(PF_GOLD, 0.10))
      pfRing(g, px0, 128, lw, 24, 12, 1, pfAlpha(PF_GOLD, 0.40))
      if (pt && pt.name !== '없음') {
        if (pt.color2) pfGrad(g, font, label, px0 + lw / 2, 139.5, 13, pt.color, pt.color2, 'c', false, true)
        else pfC(g, font, label, px0 + lw / 2, 139.5, 13, colorInt(pt.color) | 0, false)
      } else {
        pfC(g, font, label, px0 + lw / 2, 139.5, 13, PF_DIM, false)
      }
      pfL(g, font, '캐릭터 명함 · 칭호 도감 · 채팅 미리보기', 142, 168, 12.5, pfCol(142, 146, 170), false)

      // 칭호 관리 (OP)
      var mw = 124, mh = 38
      var mx0 = PFG.WX1 - 24 - mw
      var my0 = 142 - mh / 2
      var mHov = hit(mx, my, mx0, my0, mw, mh)
      pfGlass(g, mx0, my0, mw, mh, mh / 2, pfCol(30, 28, 44), mHov ? 0.78 : 0.60, PF_WHITE, mHov ? 0.40 : 0.22, 1.1, false)
      pfIcon(g, 'seal-check-fill', mx0 + 24, my0 + mh / 2, 15, PF_WHITE, 0.86)
      pfL(g, font, '칭호 관리', mx0 + 38, my0 + mh / 2 - 0.5, 13, pfCol(232, 232, 246), false)
      if (mHov) hoverTip = [{ text: '칭호 관리 (OP 전용)', color: PF_GOLD_HI }]
      if (!state.editing) clickAreas.push({ x: mx0, y: my0, w: mw, h: mh, fn: openManage })
    }

    function pfDock(g, font, mx, my) {
      var tabs = sideTabsNow()
      var n = tabs.length
      var x0 = PFG.RAIL_X, w = PFG.RAIL_W, th = PFG.RAIL_TH
      var ys = []
      for (var i = 0; i < n; i++) ys.push((i === n - 1) ? (PFG.RAIL_BOTTOM - th) : (PFG.RAIL_Y + i * PFG.RAIL_STEP))
      var hovIdx = -1
      for (var k = 0; k < n; k++) {
        var y = ys[k]
        var sel = (tabs[k].id === 'character')
        var hov = !sel && !state.editing && hit(mx, my, x0, y, w, th)
        if (hov) hovIdx = k
        if (sel) {
          pfGlow(g, x0 + w / 2, y + th / 2, w * 0.85, th * 0.95, PF_GOLD, 0.26)
          pfGlass(g, x0, y, w, th, 14, pfCol(46, 36, 24), 0.80, PF_GOLD, 0.62, 1.2, true)
          pfRound(g, x0 + 3.5, y + 12, 2.3, th - 24, 1.15, pfAlpha(PF_GOLD_HI, 0.98))
        } else {
          pfGlass(g, x0, y, w, th, 14, pfCol(22, 20, 32), hov ? 0.62 : 0.45, PF_WHITE, hov ? 0.22 : 0.09, 1, false)
        }
        var ic = PF_TAB_GLYPH[tabs[k].id] || 'star-fill'
        pfIcon(g, ic, x0 + 26, y + th / 2, 20, sel ? pfCol(255, 233, 184) : pfCol(198, 198, 220), sel ? 1 : (hov ? 0.95 : 0.72))
        var lbl = pfFit(font, tabs[k].label, w - 45 - 4, 12.5)
        pfL(g, font, lbl, x0 + 45, y + th / 2 - 0.4, 12.5, sel ? PF_GOLD_HI : PF_MUTED, false)
      }
      if (state.editing) return
      for (var j = 0; j < n; j++) {
        if (tabs[j].id === 'character') continue
        clickAreas.push({
          x: x0, y: ys[j], w: w, h: th,
          fn: (function (tid) { return function () { pfSwitchTab(tid) } })(tabs[j].id)
        })
      }
    }

    // ── 왼쪽 명함 카드 (PF-C 핵심) ──────────────────────────────────
    function pfNameCard(g, font, mx, my) {
      var X0 = PFG.CX0, Y0 = PFG.CY0, X1 = PFG.CX1, Y1 = PFG.CY1
      var ccx = (X0 + X1) / 2
      // 카드 판 + 금장 테두리
      pfGlow(g, ccx, (Y0 + Y1) / 2, 250, 330, pfCol(170, 130, 230), 0.16)
      pfGlow(g, ccx, (Y0 + Y1) / 2, 250, 322, 0x000000, 0.34)
      pfGlass(g, X0, Y0, X1 - X0, Y1 - Y0, 24, pfCol(20, 17, 31), 0.64, PF_GOLD, 0.48, 1.3, true)
      pfRing(g, X0 + 8, Y0 + 8, X1 - X0 - 16, Y1 - Y0 - 16, 17, 1, pfAlpha(PF_GOLD, 0.16))

      // 펜던트 메달 + 착용(예정) 칭호
      var pt = pfPendingTitle(findTitle(state.pending))
      if (pt) {
        pfGlow(g, ccx, 220, 42, 42, PF_GOLD, 0.40)
        pfMedal(g, ccx, 214, 58, pt, false, undefined, PF_GOLD)
        var tl = (state.serverMode && state.displayMode === 'plain') ? pt.name : ('[' + pt.name + ']')
        if (pt.color2) pfGrad(g, font, tl, ccx, 259, 26, pt.color, pt.color2, 'c', true, true)
        else pfC(g, font, tl, ccx, 259, 26, colorInt(pt.color) | 0, true)
        // 스타일 칩 — 2색 반짝임 / 기본(단색)
        var chipTxt = pt.color2 ? '2색 반짝임' : '기본(단색)'
        var chipW = 22 + pfW(font, chipTxt, 10.5) + 20
        var cx0 = ccx - chipW / 2
        pfRound(g, cx0, 285, chipW, 22, 11, pfAlpha(PF_WHITE, 0.055))
        pfRing(g, cx0, 285, chipW, 22, 11, 1, pt.color2 ? pfAlpha(PF_GOLD, 0.32) : pfAlpha(PF_WHITE, 0.16))
        pfRound(g, cx0 + 8, 292.5, 7, 7, 3.5, colorInt(pt.color) | 0)
        if (pt.color2) pfRound(g, cx0 + 16, 292.5, 7, 7, 3.5, colorInt(pt.color2) | 0)
        pfL(g, font, chipTxt, cx0 + (pt.color2 ? 28 : 21), 296, 10.5, pt.color2 ? PF_GOLD_HI : PF_MUTED, false)
      } else if (state.editing && editSlot) {
        // 편집 중에는 무대 자리를 편집판이 덮는다
      }

      // 무대 — 발광 링 · 좌대 · 3D 캐릭터
      if (!state.editing) {
        pfGlow(g, ccx, 440, 110, 108, PF_VIOLET, 0.20)
        pfRingCircle(g, ccx, 468, 92, 1.4, pfAlpha(PF_GOLD, 0.15))
        pfRingCircle(g, ccx, 468, 122, 1.2, pfAlpha(PF_VIOLET, 0.10))
        pfRound(g, ccx - 78, 574, 156, 16, 8, 0x99000000)
        pfRound(g, ccx - 96, 578, 192, 6, 3, pfAlpha(PF_GOLD, 0.28))
        pfRound(g, ccx - 60, 570, 120, 4, 2, pfAlpha(PF_GOLD_HI, 0.30))
        pfAvatar3D(g, ccx, 338, 590, mx, my)
      } else {
        editSlot = { x: ccx - 132, y: 384, w: 264, h: 168 }
      }

      // 닉네임 + 연필 버튼
      var ny = 616
      var nickTxt = state.nick || '???'
      var emN = pfFitEm(font, nickTxt, 260, 32)
      var nw = pfW(font, nickTxt, emN)
      var pb = 26
      var gx = ccx - (nw + 10 + pb) / 2
      pfL(g, font, nickTxt, gx, ny - 1, emN, pfCol(250, 251, 254), true)
      var pcx = gx + nw + 10 + pb / 2
      var pHov = !state.editing && hit(mx, my, pcx - pb / 2, ny - pb / 2, pb, pb)
      pfGlass(g, pcx - pb / 2, ny - pb / 2, pb, pb, pb / 2, pfCol(36, 32, 44), state.editing ? 0.9 : (pHov ? 0.86 : 0.66),
        state.editing ? PF_GOLD_HI : PF_GOLD, state.editing ? 0.8 : (pHov ? 0.66 : 0.35), 1, false)
      pfIcon(g, 'pencil-simple-fill', pcx, ny, 13, pfCol(255, 233, 184), 0.92)
      if (pHov) hoverTip = [{ text: '닉네임 바꾸기', color: PF_GOLD_HI }]
      if (!state.editing) clickAreas.push({ x: pcx - pb / 2, y: ny - pb / 2, w: pb, h: pb, fn: openNickEditor })

      // 생활 배지
      var tot = lifeTotal()
      var tier = lifeTier()
      var badge = (tot >= 0) ? ('생활 Lv.' + tot + (tier ? ' · ' + tier : '')) : '생활 Lv.—'
      var bw = pfW(font, badge, 11.5) + 42
      var bx = ccx - bw / 2
      var by = 637
      pfRound(g, bx, by, bw, 22, 11, pfAlpha(pfCol(10, 34, 27), 0.86))
      pfRing(g, bx, by, bw, 22, 11, 1, pfAlpha(PF_MINT, 0.42))
      pfIcon(g, 'plant-fill', bx + 16, by + 11, 11, PF_MINT, 1)
      pfL(g, font, badge, bx + 26, by + 10.6, 11.5, PF_MINT_HI, false)

      // 채팅 미리보기 캡션 + 한 줄
      pfIcon(g, 'chat-circle-dots-fill', 234, 671, 11, PF_WHITE, 0.55)
      pfL(g, font, '채팅 미리보기', 245, 670.5, 10.5, pfCol(150, 158, 176), false)
      pfR(g, font, '[얼굴] → [칭호] → 닉네임 → 본문', 670, 670.5, 10, pfCol(128, 136, 154), false)
      var BX0 = 230, BY0 = 681, BX1 = 670, BY1 = 719
      pfRound(g, BX0, BY0, BX1 - BX0, BY1 - BY0, 14, pfAlpha(pfCol(8, 10, 16), 0.82))
      pfRing(g, BX0, BY0, BX1 - BX0, BY1 - BY0, 14, 1, pfAlpha(PF_GOLD, 0.22))
      var cyb = (BY0 + BY1) / 2
      var fs = 22
      pfFace(g, BX0 + 15, cyb - fs / 2, fs)
      // 조각 폭 계산
      var titlePart = ''
      var tcol = null
      var tcol2 = ''
      if (pt && state.displayMode !== 'none') {
        titlePart = (state.displayMode === 'plain') ? (pt.name + ' ') : ('[' + pt.name + '] ')
        tcol = pt.color
        tcol2 = pt.color2 || ''
      }
      var nickPart = state.nick || '???'
      var sepPart = ' : '
      var msgPart = '안녕하세요!'
      var availW = BX1 - 12 - (BX0 + 15 + fs + 8)
      var emS = 14.5
      var wNeed = pfW(font, titlePart, emS) + pfW(font, nickPart, emS) + pfW(font, sepPart, emS) + pfW(font, msgPart, emS)
      if (wNeed > availW && wNeed > 0) emS = Math.max(8.5, emS * availW / wNeed)
      var cur = BX0 + 15 + fs + 8
      if (titlePart) {
        if (tcol2) cur += pfGrad(g, font, titlePart, cur, cyb - 0.5, emS, tcol, tcol2, 'l', false, true) + 0
        else cur += pfL(g, font, titlePart, cur, cyb - 0.5, emS, colorInt(tcol) | 0, false)
      }
      cur += pfL(g, font, pfFit(font, nickPart, Math.max(20, availW), emS), cur, cyb - 0.5, emS, pfCol(250, 251, 253), false)
      cur += pfL(g, font, sepPart, cur, cyb - 0.5, emS, pfCol(165, 175, 190), false)
      pfL(g, font, pfFit(font, msgPart, Math.max(20, BX1 - 8 - cur), emS), cur, cyb - 0.5, emS, colorInt(state.chatColor) | 0, false)

      // 활동 3줄
      var rows = [
        ['coins-fill', '소지금', moneyLabel(), PF_WHITE, 0.55],
        ['clock-fill', '플레이', playLabel(), PF_WHITE, 0.55],
        ['users-three-fill', '파티', partyLabel(), 0.95, 0.55]
      ]
      var pinfo = null
      try { pinfo = partyInfo() } catch (ePi) { pinfo = null }
      for (var i = 0; i < rows.length; i++) {
        var ry = 740 + i * 20.5
        pfIcon(g, rows[i][0], 238, ry, 12.5, PF_WHITE, rows[i][4])
        pfL(g, font, rows[i][1], 252, ry - 0.5, 12, pfCol(150, 158, 176), false)
        var vcol = (i === 2 && !(pinfo && pinfo.name)) ? PF_DIM : pfCol(238, 242, 250)
        pfR(g, font, pfFit(font, rows[i][2], 300, 12.5), 670, ry - 0.5, 12.5, vcol, false)
        if (i < 2) pfRound(g, 230, ry + 10, 440, 1, 0.5, pfAlpha(PF_WHITE, 0.055))
      }
    }

    // ── 오른쪽 위 — 생활 숙련 + 색깔 ────────────────────────────────
    function pfSettingsStrip(g, font, mx, my) {
      var X0 = PFG.SX0, Y0 = PFG.SY0, X1 = PFG.SX1, Y1 = PFG.SY1
      pfGlass(g, X0, Y0, X1 - X0, Y1 - Y0, 20, pfCol(16, 15, 26), 0.58, PF_WHITE, 0.13, 1, true)
      // 생활 숙련
      pfIcon(g, 'plant-fill', X0 + 28, Y0 + 22, 15, PF_MINT, 1)
      var w0 = pfL(g, font, '생활 숙련', X0 + 41, Y0 + 21.5, 14.5, PF_WHITE, false)
      var lx = X0 + 41 + w0 + 8
      var tot = lifeTotal()
      var lvTxt = tot >= 0 ? ('Lv.' + tot) : 'Lv.—'
      var lw = pfL(g, font, lvTxt, lx, Y0 + 21.5, 14.5, PF_GOLD_HI, false)
      var tr = lifeTier()
      if (tr) {
        var tw = pfW(font, tr, 11) + 22
        var tx = lx + lw + 8
        pfRound(g, tx, Y0 + 11.5, tw, 21, 10.5, pfAlpha(PF_MINT, 0.14))
        pfRing(g, tx, Y0 + 11.5, tw, 21, 10.5, 1, pfAlpha(PF_MINT, 0.38))
        pfC(g, font, tr, tx + tw / 2, Y0 + 21.6, 11, PF_MINT_HI, false)
      }
      var list = lifeSkillsList()
      var byId = {}
      for (var li = 0; li < list.length; li++) byId[String(list[li].id)] = list[li]
      var cellW = 128, gap = 6
      for (var i = 0; i < 6; i++) {
        var sid = PF_LIFE_ORDER[i]
        var sk = byId[sid] ? byId[sid] : list[i]
        var cidx = i % 3
        var ridx = Math.floor(i / 3)
        var x0 = X0 + 20 + cidx * (cellW + gap)
        var y0 = Y0 + 48 + ridx * 34
        var col = PF_LIFE_COL[sid] || PF_MINT
        var gl = PF_LIFE_GLYPH[sid] || 'plant-fill'
        pfIcon(g, gl, x0 + 8, y0 + 9, 13, col, 0.95)
        var nm = sk ? sk.name : sid
        pfL(g, font, pfFit(font, nm, 78, 11.5), x0 + 20, y0 + 8.5, 11.5, pfCol(206, 213, 228), false)
        var lvS = (sk && sk.known) ? ('Lv.' + sk.level) : 'Lv.—'
        pfR(g, font, lvS, x0 + cellW, y0 + 8.5, 11.5, PF_WHITE, false)
        var pct = (sk && sk.known) ? sk.pct : 0
        pfBar(g, x0 + 6, y0 + 20, cellW - 6, 4, pct, col, false)
      }
      // 구분선
      pfRound(g, 1142, Y0 + 16, 1, Y1 - Y0 - 32, 0.5, pfAlpha(PF_WHITE, 0.09))
      // 색깔
      var kx = 1160
      pfL(g, font, '색깔', kx, Y0 + 21.5, 11.5, pfCol(150, 158, 176), false)
      var swD = 20, swGap = 7
      var defs = [['채팅', state.chatColor, function (id) { state.chatColor = id }], ['닉네임', state.nickColor, function (id) { state.nickColor = id }]]
      for (var ri = 0; ri < 2; ri++) {
        var ry = Y0 + 54 + ri * 32
        pfL(g, font, defs[ri][0], kx, ry - 0.5, 12, pfCol(196, 206, 220), false)
        var sx0 = kx + 46
        for (var ci = 0; ci < CHAT_COLORS.length; ci++) {
          var colId = CHAT_COLORS[ci].id
          var cxi = sx0 + swD / 2 + ci * (swD + swGap)
          var sel = (defs[ri][1] === colId)
          var hov = !state.editing && hit(mx, my, cxi - swD / 2, ry - swD / 2, swD, swD)
          var cc = colorInt(colId) | 0
          if (sel) {
            pfGlow(g, cxi, ry, swD * 0.95, swD * 0.95, cc, 0.55)
            pfDisc(g, cxi, ry, swD + 4.8, PF_WHITE, 0.95)
            pfDisc(g, cxi, ry, swD + 1.2, pfCol(14, 17, 22), 1)
          } else if (hov) {
            pfDisc(g, cxi, ry, swD + 4, PF_WHITE, 0.32)
          }
          pfDisc(g, cxi, ry, swD, cc, state.editing ? 0.45 : 1)
          // 스페큘러 점
          pfDisc(g, cxi - swD * 0.16, ry - swD * 0.18, swD * 0.26, PF_WHITE, 0.32)
          if (hov) hoverTip = [{ text: defs[ri][0] + ' 색: ' + CHAT_COLORS[ci].label, color: cc }]
          if (!state.editing) {
            clickAreas.push({
              x: cxi - swD / 2, y: ry - swD / 2, w: swD, h: swD,
              fn: (function (fn, id) { return function () { fn(id) } })(defs[ri][2], colId)
            })
          }
        }
      }
    }

    // ── 오른쪽 가운데 — 칭호 도감 ──────────────────────────────────
    function pfTrackerTip(t) {
      var tk = trackKind(t)
      if (tk === 'hidden') {
        return [{ text: '???', color: PF_PURPLE }, { text: '비밀 칭호 · 조건 미공개', color: PF_MUTED },
        { text: '조건을 달성하면 공개됩니다', color: PF_WHITE }]
      }
      var tip = [{ text: t.name + (t.hidden ? ' [비밀]' : ''), color: titleNameCol(t) }]
      if (t.desc) tip.push({ text: t.desc, color: PF_WHITE })
      tip.push({ text: '상태: 미보유', color: PF_DIM })
      if (isTrackable(t)) {
        var d0 = progressInfo(t)
        tip.push({ text: '조건: ' + howText(t), color: PF_GOLD_HI })
        tip.push({ text: '진행도: ' + progressLabel(t), color: PF_MINT })
        tip.push({ text: '남은 양: ' + Math.max(0, d0.need - d0.cur), color: PF_MUTED })
      } else if (tk === 'admin') {
        tip.push({ text: '관리자 부여 전용', color: PF_GOLD_HI })
        tip.push({ text: '직접 획득 조건이 없는 칭호예요', color: PF_MUTED })
      } else {
        tip.push({ text: '조건: ' + howText(t), color: PF_GOLD_HI })
      }
      return tip
    }

    function pfTitleCard(g, font, t, bx, by, mx, my) {
      var w = PFG.GTW, h = PFG.GTH
      var owned = isOwned(t)
      var sel = (t.name === state.view)
      var equipped = (t.name === state.pending)
      var inView = my >= PFG.GY && my <= PFG.GY + PFG.GH && mx >= PFG.GX && mx <= PFG.GX + PFG.GW
      var hov = !state.editing && inView && hit(mx, my, bx, by, w, h)
      if (sel || equipped) {
        pfGlow(g, bx + w / 2, by + h / 2, w * 0.5, h * 0.85, PF_GOLD, sel ? 0.22 : 0.14)
        pfGlass(g, bx, by, w, h, 14, pfCol(36, 30, 22), hov ? 0.76 : 0.66, PF_GOLD, sel ? 0.80 : 0.52, 1.2, true)
      } else {
        pfGlass(g, bx, by, w, h, 14, pfCol(26, 22, 36), hov ? 0.68 : 0.55, PF_WHITE, hov ? 0.24 : 0.09, 1, false)
      }
      var hidden = (t.hidden && !owned)
      pfMedal(g, bx + 25, by + h / 2, 32, t, sel, hidden)
      var tx = bx + 48
      var tw = bx + w - 12 - tx
      var nm = hidden ? '???' : t.name
      var nmW = tw
      if (t.color2 && !hidden) pfGrad(g, font, nm, tx, by + 13.5, 14.5, t.color, t.color2, 'l', true, isTrackable(t) ? false : true)
      else pfL(g, font, pfFit(font, nm, nmW, 14.5), tx, by + 13, 14.5, titleNameCol(t), true)
      var sti = titleStatus(t)
      var sc = sti.col
      pfRound(g, tx + 1, by + 27.5, 5.2, 5.2, 2.6, pfAlpha(sc, 0.95))
      pfL(g, font, sti.text, tx + 11.5, by + 30, 10.5, sc, false)
      if (isTrackable(t)) {
        var pct = progressPct(t)
        pfR(g, font, pct + '%', bx + w - 12, by + 13, 12.5, PF_GOLD_HI, false)
        var barX = tx + 120
        pfBar(g, barX, by + 26.5, (bx + w - 12) - barX, 5, pct, PF_GOLD, true)
      }
      if (hov) {
        if (hidden) hoverTip = pfTrackerTip(t)
        else if (!owned) hoverTip = pfTrackerTip(t)
        else {
          var tip = [{ text: t.name + (t.hidden ? ' [비밀]' : ''), color: titleNameCol(t) }]
          if (t.desc) tip.push({ text: t.desc, color: PF_WHITE })
          tip.push({ text: '상태: ' + (equipped ? '착용중' : '보유함'), color: PF_MINT })
          tip.push({ text: '조건: ' + formatCondText(t.mode, t.cond), color: PF_GOLD_HI })
          hoverTip = tip
        }
      }
      if (!state.editing) {
        clickAreas.push({
          x: bx, y: Math.max(PFG.GY, by), w: w, h: Math.min(PFG.GY + PFG.GH, by + h) - Math.max(PFG.GY, by),
          fn: (function (item) {
            return function () {
              state.view = item.name
              if (isOwned(item)) state.pending = item.name
            }
          })(t)
        })
      }
    }

    // 진행률 필터 — 잠긴 칭호 트래커 한 줄 (전체 너비 카드)
    function pfTrackerRow(g, font, t, bx, by, mx, my) {
      var w = PFG.GW, h = PFG.GTH
      var sel = (t.name === state.view)
      var inView = my >= PFG.GY && my <= PFG.GY + PFG.GH && mx >= PFG.GX && mx <= PFG.GX + PFG.GW
      var hov = !state.editing && inView && hit(mx, my, bx, by, w, h)
      if (sel) {
        pfGlow(g, bx + w / 2, by + h / 2, w * 0.5, h * 0.85, PF_GOLD, 0.20)
        pfGlass(g, bx, by, w, h, 14, pfCol(36, 30, 22), 0.66, PF_GOLD, 0.78, 1.2, true)
      } else {
        pfGlass(g, bx, by, w, h, 14, pfCol(26, 22, 36), hov ? 0.68 : 0.55, PF_WHITE, hov ? 0.24 : 0.09, 1, false)
      }
      var tk = trackKind(t)
      var trk = isTrackable(t)
      var hidden = (tk === 'hidden')
      pfMedal(g, bx + 25, by + h / 2, 32, t, sel, hidden)
      var tx = bx + 48
      var right = bx + w - 12
      var rightTxt = ''
      var rightCol = PF_GOLD_HI
      if (hidden) { rightTxt = '비밀 칭호'; rightCol = PF_PURPLE }
      else if (trk) { rightTxt = progressLabel(t); rightCol = PF_GOLD_HI }
      else if (tk === 'admin') { rightTxt = '관리자 부여 전용'; rightCol = PF_MUTED }
      var rw = rightTxt ? pfW(font, rightTxt, 12.5) : 0
      var nmW = right - rw - (rw > 0 ? 8 : 0) - tx
      pfL(g, font, pfFit(font, hidden ? '???' : t.name, nmW, 14.5), tx, by + 13, 14.5, titleNameCol(t), true)
      if (rightTxt) pfR(g, font, rightTxt, right, by + 13, 12.5, rightCol, false)
      var howCol = (tk === 'cond' || tk === 'fish') ? PF_MUTED : PF_DIM
      pfL(g, font, pfFit(font, rowHow(t), right - tx, 11), tx, by + 29, 11, howCol, false)
      if (trk) {
        var barX = tx + 160
        var bw = right - barX
        if (bw > 80) pfBar(g, barX, by + 26.5, bw, 5, progressPct(t), PF_GOLD, true)
        else pfBar(g, tx, by + 37, right - tx, 4, progressPct(t), PF_GOLD, false)
      }
      if (hov) hoverTip = pfTrackerTip(t)
      if (!state.editing) {
        clickAreas.push({
          x: bx, y: Math.max(PFG.GY, by), w: w, h: Math.min(PFG.GY + PFG.GH, by + h) - Math.max(PFG.GY, by),
          fn: (function (item) { return function () { state.view = item.name } })(t)
        })
      }
    }

    function pfDetail(g, font, mx, my) {
      var X0 = PFG.DX0, Y0 = PFG.DY0, X1 = PFG.DX1, Y1 = PFG.DY1
      pfGlass(g, X0, Y0, X1 - X0, Y1 - Y0, 20, pfCol(16, 15, 26), 0.62, PF_WHITE, 0.13, 1, true)
      var t = findTitle(state.view) || findTitle('없음')
      var owned = isOwned(t)
      var md = 56
      var mcx = X0 + 42
      var mcy = (Y0 + Y1) / 2
      var hidden = !!(t && t.hidden && !owned)
      pfMedal(g, mcx, mcy, md, t, false, hidden)

      var bW = 120, bH = 38
      var bX = X1 - 20 - bW
      var bY = mcy - bH / 2
      var saveHov = !state.editing && hit(mx, my, bX, bY, bW, bH)
      // 금장 버튼
      pfGlow(g, bX + bW / 2, bY + bH / 2, bW * 0.62, bH * 0.95, PF_GOLD, saveHov ? 0.42 : 0.30)
      pfRound(g, bX, bY + 2, bW, bH, bH / 2, 0x4D000000)
      pfRound(g, bX, bY, bW, bH, bH / 2, pfCol(236, 190, 108))
      pfRound(g, bX + 10, bY + 2, bW - 20, bH * 0.46, bH * 0.22, pfAlpha(pfCol(255, 245, 220), 0.42))
      pfRing(g, bX, bY, bW, bH, bH / 2, 1, pfAlpha(pfCol(255, 240, 200), 0.55))
      var btxt = '적용·저장'
      var btw = pfW(font, btxt, 13.5)
      var bix = bX + (bW - (btw + 22)) / 2
      pfIcon(g, 'check-fill', bix + 7, bY + bH / 2, 15, PF_INK, 0.95)
      pfL(g, font, btxt, bix + 20, bY + bH / 2 - 0.5, 13.5, PF_INK, false)
      if (saveHov) hoverTip = [{ text: '착용할 칭호를 저장하고 창을 닫습니다', color: PF_MUTED }]
      if (!state.editing) clickAreas.push({ x: bX, y: bY, w: bW, h: bH, fn: saveAndClose })

      var tx = X0 + 86
      var tw = bX - 18 - tx
      var tk = trackKind(t)
      var trk = isTrackable(t)
      var y1 = Y0 + 34
      var nmTxt = (t.hidden && !owned) ? '??? (비밀 칭호)' : t.name
      var rightTxt = trk ? progressLabel(t) : ''
      var rw = rightTxt ? pfW(font, rightTxt, 13) : 0
      if (rightTxt) pfR(g, font, rightTxt, bX - 18, y1, 13, PF_GOLD_HI, false)
      if (t && t.color2 && !(t.hidden && !owned)) pfGrad(g, font, pfFit(font, nmTxt, tw - rw - 8, 18), tx, y1 - 0.5, 18, t.color, t.color2, 'l', true, isTrackable(t) ? false : true)
      else pfL(g, font, pfFit(font, nmTxt, tw - rw - 8, 18), tx, y1 - 0.5, 18, t ? titleNameCol(t) : PF_WHITE, true)

      // 상태 알약
      var stateTxt = ''
      var scCol = PF_MUTED
      var scBg = pfCol(255, 120, 120)
      var scRing = pfCol(255, 130, 130)
      if (!t || t.name === '없음') {
        stateTxt = '칭호 없이 표시'
        scCol = PF_MUTED; scBg = PF_WHITE; scRing = PF_WHITE
      } else if (owned) {
        if (t.name === state.pending) { stateTxt = '착용 중'; scCol = PF_GOLD_HI; scBg = PF_GOLD; scRing = PF_GOLD }
        else { stateTxt = '보유 중'; scCol = PF_MINT; scBg = PF_MINT; scRing = PF_MINT }
      } else if (tk === 'hidden') { stateTxt = '미보유 · 비밀 칭호'; scCol = PF_PURPLE; scBg = PF_VIOLET; scRing = PF_VIOLET }
      else if (tk === 'admin') { stateTxt = '미보유 · 관리자 부여 전용'; scCol = PF_SOFT_RED }
      else if (trk) { stateTxt = '미보유 · 조건 달성 시 자동 해금'; scCol = PF_SOFT_RED }
      else { stateTxt = '미보유 · 적용할 수 없습니다'; scCol = PF_SOFT_RED }
      var sw2 = pfW(font, stateTxt, 10.5) + 22
      var px0 = Math.min(bX - 18 - sw2, tx + pfW(font, nmTxt, 18) + 10)
      if (px0 > bX - 18 - sw2) px0 = bX - 18 - sw2
      pfRound(g, px0, y1 - 11, sw2, 22, 11, pfAlpha(scBg, 0.12))
      pfRing(g, px0, y1 - 11, sw2, 22, 11, 1, pfAlpha(scRing, 0.36))
      pfC(g, font, stateTxt, px0 + sw2 / 2, y1 - 0.4, 10.5, scCol, false)

      // 둘째 줄 — 조건/설명 + 진행 바
      if (t) {
        var y2 = Y0 + 64
        var line = ''
        if (trk) {
          line = '조건: ' + howText(t)
          var cw2 = pfL(g, font, pfFit(font, line, tw, 12.5), tx, y2 - 0.5, 12.5, pfCol(196, 204, 220), false)
          var bx0 = tx + cw2 + 18
          var bx1 = bX - 18
          if (bx1 - bx0 > 70) pfBar(g, bx0, y2 - 3, bx1 - bx0, 6, progressPct(t), PF_GOLD, true)
        } else if (tk === 'admin') {
          pfL(g, font, pfFit(font, '관리자가 직접 지급하는 칭호예요', tw, 12.5), tx, y2 - 0.5, 12.5, PF_MUTED, false)
        } else if (tk === 'hidden') {
          pfL(g, font, pfFit(font, '조건을 달성하면 공개됩니다', tw, 12.5), tx, y2 - 0.5, 12.5, PF_MUTED, false)
        } else if (!owned) {
          pfL(g, font, pfFit(font, '조건: ' + formatCondText(t.mode, t.cond), tw, 12.5), tx, y2 - 0.5, 12.5, PF_MUTED, false)
        } else if (t.desc) {
          var lines = wrapLines(font, t.desc, tw / pfTS(12.5), 2)
          for (var i = 0; i < lines.length; i++) pfL(g, font, lines[i], tx, y2 - 0.5 + i * 16, 12.5, PF_MUTED, false)
        }
      }
    }

    function pfCodex(g, font, mx, my) {
      var X0 = PFG.KX0, Y0 = PFG.KY0, X1 = PFG.KX1, Y1 = PFG.KY1
      pfGlass(g, X0, Y0, X1 - X0, Y1 - Y0, 20, pfCol(16, 15, 26), 0.58, PF_WHITE, 0.13, 1, true)
      var cnt = counts()
      var cx = X0 + 20
      var cy = Y0 + 22
      pfIcon(g, 'star-fill', cx + 8, cy, 16, PF_GOLD, 1)
      var wTitle = pfL(g, font, '칭호 도감', cx + 22, cy - 0.5, 16.5, PF_WHITE, false)
      var sx = cx + 22 + wTitle + 12
      var s1 = '보유 ' + cnt.owned + ' / 전체 ' + cnt.total
      var w1 = pfL(g, font, s1, sx, cy - 0.5, 12.5, PF_GOLD_HI, false)
      pfRound(g, sx + w1 + 7, cy - 1.5, 2.4, 3, 1.2, pfAlpha(PF_MUTED, 0.65))
      pfL(g, font, '진행 중 ' + cnt.track, sx + w1 + 16, cy - 0.5, 12.5, PF_MUTED, false)

      // 검색칸
      var sfW = 176, sfH = 30
      var sfX = X1 - 20 - sfW
      var sfY = cy - sfH / 2
      pfRound(g, sfX, sfY, sfW, sfH, sfH / 2, pfAlpha(PF_WHITE, 0.055))
      pfRing(g, sfX, sfY, sfW, sfH, sfH / 2, 1, pfAlpha(PF_WHITE, 0.16))
      pfIcon(g, 'magnifying-glass-fill', sfX + 17, cy, 13, PF_WHITE, 0.62)
      if (searchBox) {
        try {
          searchBox.setX(Math.round(PF_LAY.ox + (sfX + 30) * PF_LAY.k))
          searchBox.setY(Math.round(PF_LAY.oy + (sfY + 7) * PF_LAY.k))
          searchBox.setWidth(Math.max(20, Math.round((sfW - 40) * PF_LAY.k)))
          searchBox.setHeight(Math.max(8, Math.round(16 * PF_LAY.k)))
        } catch (eS) { }
      }
      if (!state.search) pfL(g, font, '칭호 검색', sfX + 30, cy - 0.4, 12, PF_DIM, false)

      // 필터 칩
      var fl = ['전체', '보유', '미보유', '진행률']
      var fv = ['all', 'owned', 'locked', 'track']
      var fw = [58, 58, 66, 74]
      var fy = Y0 + 46
      var fh = 25
      var fx = cx
      for (var i = 0; i < fl.length; i++) {
        var on = (state.filter === fv[i])
        var hov = !state.editing && hit(mx, my, fx, fy, fw[i], fh)
        if (on) {
          pfRound(g, fx, fy, fw[i], fh, fh / 2, pfAlpha(PF_GOLD, 0.95))
          pfC(g, font, fl[i], fx + fw[i] / 2, fy + fh / 2 - 0.5, 12, PF_INK, false)
        } else {
          pfRound(g, fx, fy, fw[i], fh, fh / 2, pfAlpha(PF_WHITE, hov ? 0.11 : 0.045))
          pfRing(g, fx, fy, fw[i], fh, fh / 2, 1, pfAlpha(PF_WHITE, hov ? 0.28 : 0.14))
          pfC(g, font, fl[i], fx + fw[i] / 2, fy + fh / 2 - 0.5, 12, pfCol(205, 210, 228), false)
        }
        if (!state.editing) {
          clickAreas.push({
            x: fx, y: fy, w: fw[i], h: fh,
            fn: (function (v) { return function () { state.filter = v; state.scroll = 0 } })(fv[i])
          })
        }
        if (hov && fv[i] === 'track') hoverTip = [{ text: '잠긴 칭호 진행률 트래커', color: PF_GOLD_HI }, { text: '획득 조건 · 현재 진행률 · 진행 바', color: PF_MUTED }, { text: '관리자 지급 칭호는 관리자 부여 전용으로 표시', color: PF_MUTED }]
        fx += fw[i] + 8
      }

      // 목록
      var isTrack = (state.filter === 'track')
      var list = isTrack ? trackerList() : visibleTitles()
      var cols = isTrack ? 1 : 2
      var rows = Math.ceil(list.length / cols)
      var contentH = rows > 0 ? (rows * PFG.GSTEP - (PFG.GSTEP - PFG.GTH)) : 0
      state.maxScroll = Math.max(0, contentH - PFG.GH)
      if (state.scroll > state.maxScroll) state.scroll = state.maxScroll
      if (state.scroll < 0) state.scroll = 0
      if (list.length === 0) {
        var emptyTxt = state.search ? '검색 결과가 없어요.' : (isTrack ? '모든 칭호를 보유 중이에요.' : '해당하는 칭호가 없어요.')
        pfL(g, font, emptyTxt, PFG.GX + 4, PFG.GY + 14, 12.5, PF_DIM, false)
      }
      var sc0x = Math.round(PF_LAY.ox + PFG.GX * PF_LAY.k)
      var sc0y = Math.round(PF_LAY.oy + PFG.GY * PF_LAY.k)
      var sc1x = Math.round(PF_LAY.ox + (PFG.GX + PFG.GW) * PF_LAY.k)
      var sc1y = Math.round(PF_LAY.oy + (PFG.GY + PFG.GH) * PF_LAY.k)
      var clipped = false
      try { g.enableScissor(sc0x, sc0y, sc1x, sc1y); clipped = true } catch (eSc) { clipped = false }
      try {
        for (var j = 0; j < list.length; j++) {
          if (isTrack) {
            var ry = PFG.GY + j * PFG.GSTEP - state.scroll
            if (ry + PFG.GTH < PFG.GY || ry > PFG.GY + PFG.GH) continue
            pfTrackerRow(g, font, list[j], PFG.GX, ry, mx, my)
          } else {
            var col = j % 2
            var row = Math.floor(j / 2)
            var cx2 = PFG.GX + col * (PFG.GTW + PFG.GGAP)
            var cy2 = PFG.GY + row * PFG.GSTEP - state.scroll
            if (cy2 + PFG.GTH < PFG.GY || cy2 > PFG.GY + PFG.GH) continue
            pfTitleCard(g, font, list[j], cx2, cy2, mx, my)
          }
        }
      } finally {
        if (clipped) { try { g.disableScissor() } catch (eSc2) { } }
      }
      // 스크롤바
      var sbx = X1 - 11
      pfRound(g, sbx, PFG.GY, 3, PFG.GH, 1.5, pfAlpha(PF_WHITE, 0.07))
      var thumbH = Math.max(24, Math.floor(PFG.GH * PFG.GH / Math.max(PFG.GH, contentH)))
      if (thumbH > PFG.GH) thumbH = PFG.GH
      var travel = PFG.GH - thumbH
      var t0 = state.maxScroll > 0 ? Math.max(0, Math.min(1, state.scroll / state.maxScroll)) : 0
      pfRound(g, sbx, PFG.GY + travel * t0, 3, thumbH, 1.5, pfAlpha(PF_WHITE, 0.30))
    }

    function pfFooter(g, font) {
      var key = 'ESC'
      var kw = pfW(font, key, 13) + 24
      var ky = PFG.FOOT_Y - 14
      pfRound(g, 56, ky, kw, 28, 14, pfAlpha(pfCol(30, 34, 40), 0.60))
      pfRing(g, 56, ky, kw, 28, 14, 1, pfAlpha(PF_WHITE, 0.20))
      pfC(g, font, key, 56 + kw / 2, PFG.FOOT_Y - 0.5, 13, pfCol(235, 240, 246), false)
      pfL(g, font, '닫기   ·   칭호 카드 클릭 → 아래 상세 보기   ·   [적용·저장] 으로 저장 후 창 닫기', 56 + kw + 14, PFG.FOOT_Y - 0.6, 14.5, PF_MUTED, false)
      pfR(g, font, 'RAKS CREATE · 프로필', 1544, PFG.FOOT_Y, 12.5, pfCol(150, 156, 178), false)
    }

    // ── 닉네임 편집 (연필 버튼) ────────────────────────────────────
    function nickCdLeft() {
      return Math.max(0, state.nickCd - Math.floor((Date.now() - state.openedAt) / 1000))
    }

    function openNickEditor() {
      state.editing = true
      state.editErr = ''
      state.nickOrig = state.nick
      if (nickBox) {
        try {
          nickBox.setValue(state.nick)
          nickBox.visible = true
          nickBox.setFocused(true)
        } catch (e) { }
      }
      try { if (screen) screen.setFocused(nickBox) } catch (e2) { }
    }

    function closeNickEditor(restore) {
      state.editing = false
      state.editErr = ''
      if (restore) state.nick = state.nickOrig
      if (nickBox) {
        try {
          nickBox.setValue(state.nick)
          nickBox.visible = false
          nickBox.setFocused(false)
        } catch (e) { }
      }
    }

    function saveNickEdit() {
      var raw = String(nickBox ? nickBox.getValue() : state.nick)
      var v = raw.replace(/\s+/g, ' ').replace(/^ +| +$/g, '')
      if (!NICK_RE.test(v)) {
        state.editErr = '한글/영문/숫자/_/공백 1~16자'
        return
      }
      var cd = nickCdLeft()
      if (cd > 0 && v !== state.nickOrig) {
        state.editErr = cd + '초 뒤에 바꿀 수 있어요'
        return
      }
      state.nick = v
      var changed = (v !== state.nickOrig)
      closeNickEditor(false)
      if (changed) saveAndClose()
    }

    function pfNickEditor(g, font, S, mx, my) {
      var P = { x: Math.round(S.x), y: Math.round(S.y), w: Math.round(S.w), h: Math.round(S.h) }
      editRect = P
      pfGlow(g, P.x + P.w / 2, P.y + P.h / 2, P.w * 0.62, P.h * 0.9, 0x000000, 0.55)
      pfGlass(g, P.x, P.y, P.w, P.h, 16, pfCol(18, 16, 28), 0.94, PF_GOLD, 0.42, 1.2, true)

      var padW = 16
      var ix = P.x + padW
      var iw = P.w - padW * 2
      var cy = P.y + 22
      pfL(g, font, '닉네임 변경', ix, cy, 14, PF_GOLD_HI, false)
      var cntTxt = String(state.nick).length + '/16'
      pfR(g, font, cntTxt, ix + iw, cy, 11, String(state.nick).length > 16 ? PF_SOFT_RED : PF_DIM, false)
      cy += 22

      // 입력칸 판
      pfRound(g, ix, cy, iw, 26, 8, pfAlpha(pfCol(8, 10, 16), 0.85))
      pfRing(g, ix, cy, iw, 26, 8, 1, pfAlpha(PF_GOLD, 0.36))
      if (nickBox) {
        try {
          nickBox.setX(Math.round(PF_LAY.ox + (ix + 8) * PF_LAY.k))
          nickBox.setY(Math.round(PF_LAY.oy + (cy + 8) * PF_LAY.k))
          nickBox.setWidth(Math.max(24, Math.round((iw - 16) * PF_LAY.k)))
          nickBox.setHeight(Math.max(8, Math.round(16 * PF_LAY.k)))
          nickBox.visible = true
        } catch (e) { }
      }
      cy += 38

      var cd = nickCdLeft()
      var hint = state.editErr ? state.editErr : (cd > 0 ? (cd + '초 뒤에 바꿀 수 있어요') : '한글/영문/숫자/_/공백 1~16자')
      var hcol = state.editErr ? PF_SOFT_RED : (cd > 0 ? PF_SOFT_RED : PF_DIM)
      pfL(g, font, pfFit(font, hint, iw, 11.5), ix, cy, 11.5, hcol, false)
      cy += 20

      var canSave = cd <= 0
      var btnH = 30
      var bw = Math.floor((iw - 8) / 2)
      var cHov = hit(mx, my, ix, cy, bw, btnH)
      var sHov = hit(mx, my, ix + bw + 8, cy, iw - bw - 8, btnH)
      pfGlass(g, ix, cy, bw, btnH, btnH / 2, pfCol(30, 34, 40), cHov ? 0.82 : 0.62, PF_WHITE, cHov ? 0.36 : 0.22, 1, false)
      pfC(g, font, '취소', ix + bw / 2, cy + btnH / 2 - 0.5, 12, pfCol(232, 238, 246), false)
      clickAreas.push({ x: ix, y: cy, w: bw, h: btnH, fn: function () { closeNickEditor(true) } })
      if (canSave) {
        pfGlow(g, ix + bw + 8 + (iw - bw - 8) / 2, cy + btnH / 2, (iw - bw - 8) * 0.5, btnH * 0.9, PF_GOLD, sHov ? 0.42 : 0.28)
        pfRound(g, ix + bw + 8, cy, iw - bw - 8, btnH, btnH / 2, pfCol(236, 190, 108))
        pfRound(g, ix + bw + 18, cy + 2, iw - bw - 28, btnH * 0.44, btnH * 0.22, pfAlpha(pfCol(255, 245, 220), 0.42))
        pfC(g, font, '저장', ix + bw + 8 + (iw - bw - 8) / 2, cy + btnH / 2 - 0.5, 12.5, PF_INK, false)
        clickAreas.push({ x: ix + bw + 8, y: cy, w: iw - bw - 8, h: btnH, fn: saveNickEdit })
      } else {
        pfRound(g, ix + bw + 8, cy, iw - bw - 8, btnH, btnH / 2, pfAlpha(PF_WHITE, 0.06))
        pfRing(g, ix + bw + 8, cy, iw - bw - 8, btnH, btnH / 2, 1, pfAlpha(PF_WHITE, 0.14))
        pfC(g, font, '저장', ix + bw + 8 + (iw - bw - 8) / 2, cy + btnH / 2 - 0.5, 12.5, PF_DIM, false)
        hoverTip = [{ text: cd + '초 뒤에 닉네임을 바꿀 수 있어요', color: PF_SOFT_RED }]
      }
    }

    function saveAndClose() {
      var sendTitle = state.pending
      if (!findTitle(sendTitle) || !isOwned(findTitle(sendTitle))) sendTitle = '없음'
      var payload = {
        title: String(sendTitle),
        nickname: String(state.nick || ''),
        chatColor: String(state.chatColor || 'white'),
        nickColor: String(state.nickColor || 'white')
      }
      if (state.serverMode) payload.displayMode = String(state.displayMode || 'bracket')
      try {
        mc.player.sendData('profile:save', payload)
      } catch (e) {
        statusMsg = '저장 패킷을 보내지 못했습니다: ' + e
        return
      }
      mc.setScreen(null)
    }

    // ── 화면 ───────────────────────────────────────────────────────
    var screen = null

    function openProfileScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          var L = pfLayout(this.width, this.height)
          searchBox = new McEditBox(this.font, Math.round(L.ox + 1330 * L.k), Math.round(L.oy + 342 * L.k), Math.max(20, Math.round(136 * L.k)), 12, Text.of(''))
          searchBox.setMaxLength(16)
          searchBox.setValue(String(state.search || ''))
          try { searchBox.setBordered(false) } catch (eB0) { }
          try { searchBox.setHint(Text.of('')) } catch (eH) { }
          try { searchBox.setTextColor((0xFFE8ECF6 | 0)) } catch (eT) { }
          this.addRenderableWidget(searchBox)

          nickBox = new McEditBox(this.font, Math.round(L.ox + 330 * L.k), Math.round(L.oy + 420 * L.k), Math.max(40, Math.round(232 * L.k)), 12, Text.of(''))
          nickBox.setMaxLength(16)
          nickBox.setValue(state.nick)
          nickBox.visible = false
          try { nickBox.setBordered(false) } catch (eB1) { }
          try { nickBox.setHint(Text.of('')) } catch (eH2) { }
          try { nickBox.setTextColor((0xFFE8ECF6 | 0)) } catch (eT2) { }
          this.addRenderableWidget(nickBox)
        },

        renderBackground(g, mx, my, partialTick) { },

        removed() {
          EXTRA.on = false
          try { this.super$removed() } catch (eR) { }
        },

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          var sw = 0
          var sh = 0
          try { sw = Number(this.width) } catch (eW) { sw = 0 }
          try { sh = Number(this.height) } catch (eH) { sh = 0 }
          if (!sw || !sh) { try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) { } }
          if (!sw || !sh) return
          var L = pfLayout(sw, sh)
          LZ.k = L.k
          LZ.ox = L.ox
          LZ.oy = L.oy
          var vmx = (mx - L.ox) / L.k
          var vmy = (my - L.oy) / L.k
          clickAreas.length = 0
          hoverTip = null
          editRect = null
          editSlot = null
          if (searchBox) {
            state.search = String(searchBox.getValue() || '')
            searchBox.visible = !state.editing
          }
          if (nickBox) {
            state.nick = state.editing ? String(nickBox.getValue() || '') : state.nick
            nickBox.visible = state.editing
          }
          var pushed = false
          try {
            g.pose().pushPose()
            pushed = true
            g.pose().translate(L.ox, L.oy, 0)
            if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
          } catch (eP) {
            pushed = false
          }
          try {
            pfBackdrop(g)
            pfWindow(g)
            pfBrand(g, this.font)
            pfCloseBtn(g, vmx, vmy)
            pfHeader(g, this.font, vmx, vmy)
            pfDock(g, this.font, vmx, vmy)
            pfNameCard(g, this.font, vmx, vmy)
            pfSettingsStrip(g, this.font, vmx, vmy)
            pfCodex(g, this.font, vmx, vmy)
            pfDetail(g, this.font, vmx, vmy)
            pfFooter(g, this.font)
            if (state.editing && editSlot) pfNickEditor(g, this.font, editSlot, vmx, vmy)
            if (state.note && Date.now() - state.noteAt < 3600) {
              var msg = pfFit(this.font, state.note, 700, 13)
              var mw = pfW(this.font, msg, 13) + 28
              var mx0 = Math.floor((PFG.W - mw) / 2)
              pfRound(g, mx0, PFG.H - 44, mw, 26, 13, pfAlpha(pfCol(10, 12, 18), 0.90))
              pfRing(g, mx0, PFG.H - 44, mw, 26, 13, 1, pfAlpha(PF_SOFT_RED, 0.45))
              pfC(this.font, msg, mx0 + mw / 2, PFG.H - 31, 13, PF_SOFT_RED, false)
            }
            if (hoverTip) pfTooltip(g, this.font, vmx, vmy, hoverTip)
          } catch (eD) {
            console.error('[Profile] 그리기 오류: ' + eD)
          }
          if (pushed) {
            try { g.pose().popPose() } catch (ePop) { }
          }

          this.super$render(g, mx, my, partialTick)
        },

        mouseScrolled(mx, my, sx, sy) {
          if (state.editing) return true
          var L = pfLayout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (!hit(vx, vy, PFG.GX, PFG.GY, PFG.GW, PFG.GH)) return false
          if (state.maxScroll <= 0) return false
          state.scroll = Math.max(0, Math.min(state.maxScroll, state.scroll - Math.floor(sy * 26)))
          return true
        },

        mouseClicked(mx, my, button) {
          try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) { }
          if (button !== 0) return false
          var L = pfLayout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          for (var i = clickAreas.length - 1; i >= 0; i--) {
            var a = clickAreas[i]
            if (hit(vx, vy, a.x, a.y, a.w, a.h)) {
              a.fn()
              return true
            }
          }
          if (state.editing) {
            if (editRect && hit(vx, vy, editRect.x, editRect.y, editRect.w, editRect.h)) return true
            closeNickEditor(true)
            return true
          }
          return false
        },

        keyPressed(keyCode, scanCode, modifiers) {
          if (state.editing) {
            if (keyCode === 256 || keyCode === 1) { closeNickEditor(true); return true }
            if (keyCode === 257 || keyCode === 335) { saveNickEdit(); return true }
          }
          try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('프로필 설정'))
    }

    searchBox = null
    nickBox = null
    screen = openProfileScreen()
    mc.setScreen(screen)
  })

  // ═══════════════════════════════════════════════════════════════
  // 2) /프로필 관리 — OP 화면 (서버에서도 권한 재검사)
  // ═══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('profile:manage_refresh', event => {
    if (manageRefresh) manageRefresh(event.data)
  })

  NetworkEvents.dataReceived('profile:open_manage', event => {
    var mc = McMinecraft.getInstance()
    var MU_W = 348
    var MU_H = 310

    var titles = []
    var players = []
    var activeTab = 'titles'
    var clickAreas = []
    var listRect = null

    var newTitleText = ''
    var newTitleColor = 'gold'
    var newTitleColor2 = ''
    var newTitleMode = 'free'
    var newCondTypeIdx = 0
    var newTargetText = COND_TYPES[0].defaultTarget
    var newCountText = COND_TYPES[0].defaultCount
    var newIconText = ''
    var newDescText = ''
    var newTitleHidden = false
    var presetIdx = 0
    var editingName = null
    var listMode = 'delete'
    var confirmDeleteName = null
    var manageScroll = 0
    var manageMaxScroll = 0

    var selectedUser = null
    var userFilterText = ''
    var onlineOnly = false
    var userPage = 0
    var filterSig = ''
    var targetNick = ''
    var targetTitle = '없음'
    var targetChatColor = 'white'
    var targetNickColor = 'white'
    var uScroll = 0
    var uMaxScroll = 0

    var newTitleBox = null
    var newCondTargetBox = null
    var newCondCountBox = null
    var newIconBox = null
    var newDescBox = null
    var targetNickBox = null
    var userFilterBox = null
    var hoverTip = null
    var MG = { s: 1, x: 0, y: 0 }

    // ── 색1·색2 견본 격자 팝업 (2026-12-30 · 확장 팔레트 28색 = 7×4) ──
    //   paletteWhich: '' 닫힘 · 'c1' 색1 고르기 · 'c2' 색2 고르기
    //   팝업은 관리 창 로컬 좌표(348×310) 안에 들어가서 작은 해상도에서도 창과 함께 축소된다.
    var PAL_C = 7
    var PAL_R = 4
    var PAL_TW = 44
    var PAL_TH = 40
    var PAL_GAP = 2
    var PAL_W = PAL_C * PAL_TW + (PAL_C - 1) * PAL_GAP + 16
    var PAL_H = 36 + PAL_R * PAL_TH + (PAL_R - 1) * PAL_GAP + 8 + 16 + 8
    var PAL_X = Math.floor((MU_W - PAL_W) / 2)
    var PAL_Y = Math.floor((MU_H - PAL_H) / 2)
    var paletteWhich = ''
    var paletteAreas = []
    var paletteRect = null
    var manageScreenRef = null

    function hideWidgetsForPopup() {
      var boxes = [newTitleBox, newCondTargetBox, newCondCountBox, newIconBox, newDescBox, targetNickBox, userFilterBox]
      for (var i = 0; i < boxes.length; i++) {
        if (boxes[i]) { try { boxes[i].visible = false } catch (e) { } }
      }
      // 입력칸 포커스도 뺏아 팝업 중 타자를 쳐도 숨긴 입력칸에 글자가 들어가지 않게
      try { if (manageScreenRef) manageScreenRef.setFocused(null) } catch (eF) { }
    }

    function openPalette(which) {
      paletteWhich = which
      hoverTip = null
      hideWidgetsForPopup()
    }

    function closePalette() {
      if (!paletteWhich) return
      paletteWhich = ''
      paletteAreas = []
      refreshTabWidgets()
    }

    // 견본 타일 한 칸 — 색 칸(위) + 한글 이름(아래). 고른 색은 세이지 바탕 + 오프화이트 이름
    function drawPaletteTile(g, font, x, y, col, sel, hov) {
      var colInt = colorInt(col.id)
      drawBtn(g, font, x, y, PAL_TW, PAL_TH, '', { kind: sel ? 'gold' : 'wood', hovered: hov, selected: sel })
      var sx = x + 3
      var sy = y + 3
      var sw = PAL_TW - 6
      var shh = 22
      fillRect(g, sx, sy, sw, shh, colInt)
      fillRect(g, sx + 1, sy + 1, sw - 2, 1, withAlpha(0xFFFFFFFF, 64))
      fillRect(g, sx + 1, sy + shh - 2, sw - 2, 1, withAlpha(0xFF000000, 44))
      boxBorder(g, sx, sy, sw, shh, deepInk(colorHex(col.id)))
      if (sel) boxBorder(g, sx - 1, sy - 1, sw + 2, shh + 2, TH.offwhite)
      else if (hov) boxBorder(g, sx - 1, sy - 1, sw + 2, shh + 2, TH.inkGold)
      var lbl = fitText(font, col.label, PAL_TW - 2)
      drawCenterStr(g, font, lbl, x + Math.floor(PAL_TW / 2), y + 28, sel ? TH.offwhite : inkSafe(colInt), false)
    }

    // 팔레트 팝업 — 관리 창 위에 어둡게 깔고 가운데 판을 그린다
    function drawPalette(g, font, mx, my) {
      paletteAreas = []
      var which = paletteWhich
      var isC2 = (which === 'c2')
      var cur = isC2 ? newTitleColor2 : newTitleColor
      fillRect(g, 0, 0, MU_W, MU_H, withAlpha((0xFF17140F | 0), 168))
      try { txNineScale(g, 'frame', N9.shadow, PAL_X - 5, PAL_Y - 4, PAL_W + 10, PAL_H + 12) } catch (e0) { }
      drawPanel(g, PAL_X, PAL_Y, PAL_W, PAL_H, 'win')
      drawPanel(g, PAL_X + 4, PAL_Y + 4, PAL_W - 8, PAL_H - 8, 'card')
      paletteRect = { x: PAL_X, y: PAL_Y, w: PAL_W, h: PAL_H }

      drawPlate(g, font, PAL_X + 8, PAL_Y + 6, 136, 16, isC2 ? '색2 고르기 · 반짝임 색' : '색1 고르기 · 기본 색')
      var curTxt = isC2 ? ('지금: ' + (cur ? titleColorLabel(cur) : '없음 (단색 기본)')) : ('지금: ' + titleColorLabel(cur))
      drawRightStr(g, font, fitText(font, curTxt, 108), PAL_X + PAL_W - 26, PAL_Y + 10, TH.inkSoft, false)

      var cs = 12
      var cxx = PAL_X + PAL_W - 19
      var cyy = PAL_Y + 8
      var closeHov = hit(mx, my, cxx, cyy, cs, cs)
      drawClose(g, cxx, cyy, cs, closeHov)
      if (closeHov) hoverTip = [{ text: '닫기 (Esc)', color: TH.inkGold }]
      paletteAreas.push({ x: cxx, y: cyy, w: cs, h: cs, fn: function () { closePalette() } })

      var sub = isC2
        ? '색1 ↔ 고른 색 가로 그라데이션 + 1.8초 흰빛 쉬머 · 아래 [없음] = 단색 기본'
        : '한 번 클릭하면 바로 적용돼요 · 칭호관리에서 칭호별 고정 색'
      drawStr(g, font, fitText(font, sub, PAL_W - 16), PAL_X + 8, PAL_Y + 25, TH.inkFaint, false)

      var gx0 = PAL_X + 8
      var gy0 = PAL_Y + 36
      var limit = PAL_C * PAL_R
      for (var i = 0; i < TITLE_COLORS.length && i < limit; i++) {
        var col = TITLE_COLORS[i]
        var tx = gx0 + (i % PAL_C) * (PAL_TW + PAL_GAP)
        var ty = gy0 + Math.floor(i / PAL_C) * (PAL_TH + PAL_GAP)
        var sel = (cur === col.id)
        var hov = hit(mx, my, tx, ty, PAL_TW, PAL_TH)
        drawPaletteTile(g, font, tx, ty, col, sel, hov)
        if (hov) {
          hoverTip = [
            { text: (isC2 ? '색2' : '색1') + ' · ' + col.label + '  ' + colorHexText(col.id), color: inkSafe(colorInt(col.id)) },
            { text: sel ? '지금 고른 색이에요' : ('클릭: ' + (isC2 ? '색2(반짝임 색)' : '색1(기본 색)') + '으로 지정'), color: TH.inkSoft }
          ]
        }
        paletteAreas.push({
          x: tx, y: ty, w: PAL_TW, h: PAL_TH,
          fn: (function (id) {
            return function () {
              if (paletteWhich === 'c2') newTitleColor2 = id
              else newTitleColor = id
              closePalette()
            }
          })(col.id)
        })
      }

      var by = gy0 + PAL_R * PAL_TH + (PAL_R - 1) * PAL_GAP + 8
      if (isC2) {
        var nw = 150
        var nx = PAL_X + Math.floor((PAL_W - nw) / 2)
        var nhov = hit(mx, my, nx, by, nw, 16)
        drawBtn(g, font, nx, by, nw, 16, '없음 · 단색 기본', { kind: cur ? 'wood' : 'gold', hovered: nhov, selected: !cur, color: cur ? null : TH.ink, shadow: false })
        if (nhov) hoverTip = [{ text: '색2 없음 — 단색 기본 칭호(쉬머 없음)로 되돌려요', color: TH.inkGold }]
        paletteAreas.push({ x: nx, y: by, w: nw, h: 16, fn: function () { newTitleColor2 = ''; closePalette() } })
      } else {
        drawCenterStr(g, font, '견본 ' + TITLE_COLORS.length + '색 · 7×4 · Esc 또는 바깥 클릭으로 닫기', PAL_X + Math.floor(PAL_W / 2), by + 4, TH.inkFaint, false)
      }
    }

    function titleByName(name) {
      for (var i = 0; i < titles.length; i++) if (titles[i].name === name) return titles[i]
      return null
    }

    // 칭호 색 — 관리자가 칭호 정의에서 정한 고정 색
    function effColor(titleName) {
      var t = titleByName(titleName)
      return t ? t.color : 'gold'
    }

    function findPlayer(name) {
      for (var i = 0; i < players.length; i++) if (players[i].username === name) return players[i]
      return null
    }

    function usableTitleNames(p) {
      var out = []
      for (var i = 0; i < titles.length; i++) {
        var t = titles[i]
        if (t.name === '없음' || t.mode === 'free' || p.unlocked.indexOf(t.name) >= 0) out.push(t.name)
      }
      return out
    }

    function cleanName(raw) {
      return String(raw || '').split('|').join('').split(',').join('').split('@').join('').trim()
    }

    function buildCondStr() {
      if (newTitleMode !== 'cond') return 'none'
      var ct = COND_TYPES[newCondTypeIdx]
      var cnt = String(newCondCountBox ? newCondCountBox.getValue() : newCountText).trim() || ct.defaultCount
      if (ct.needsTarget) {
        var tgt = String(newCondTargetBox ? newCondTargetBox.getValue() : newTargetText).trim() || ct.defaultTarget
        return ct.id + '@' + tgt + '@' + cnt
      }
      return ct.id + '@' + cnt
    }

    function refreshCondBoxes() {
      var ct = COND_TYPES[newCondTypeIdx]
      if (newCondTargetBox) newCondTargetBox.setEditable(newTitleMode === 'cond' && ct.needsTarget)
      if (newCondCountBox) newCondCountBox.setEditable(newTitleMode === 'cond')
    }

    function refreshTabWidgets() {
      var isTitles = (activeTab === 'titles')
      if (newTitleBox) newTitleBox.visible = isTitles
      if (newCondTargetBox) newCondTargetBox.visible = isTitles
      if (newCondCountBox) newCondCountBox.visible = isTitles
      if (newIconBox) newIconBox.visible = isTitles
      if (newDescBox) newDescBox.visible = isTitles
      if (targetNickBox) targetNickBox.visible = !isTitles
      if (userFilterBox) userFilterBox.visible = !isTitles
    }

    function syncTarget(p) {
      if (!p) return
      selectedUser = p.username
      targetNick = p.nickname
      targetTitle = p.title
      targetChatColor = p.chatColor
      targetNickColor = p.nickColor
      if (targetNickBox) targetNickBox.setValue(targetNick)
    }

    function cancelEdit() {
      editingName = null
      newTitleText = ''
      newIconText = ''
      newDescText = ''
      newTitleHidden = false
      newTitleColor2 = ''
      if (newTitleBox) {
        newTitleBox.setEditable(true)
        newTitleBox.setValue('')
      }
      if (newIconBox) newIconBox.setValue('')
      if (newDescBox) newDescBox.setValue('')
    }

    function beginEdit(t) {
      editingName = t.name
      newTitleText = t.name
      newTitleColor = t.color
      newTitleMode = t.mode
      newCondTypeIdx = 0
      newTargetText = COND_TYPES[0].defaultTarget
      newCountText = COND_TYPES[0].defaultCount
      if (t.mode === 'cond') {
        var cp = String(t.cond).split('@')
        for (var i = 0; i < COND_TYPES.length; i++) {
          if (COND_TYPES[i].id === cp[0]) {
            newCondTypeIdx = i
            if (COND_TYPES[i].needsTarget) {
              newTargetText = cp[1] || COND_TYPES[i].defaultTarget
              newCountText = cp[2] || COND_TYPES[i].defaultCount
            } else {
              newTargetText = ''
              newCountText = cp[1] || COND_TYPES[i].defaultCount
            }
            break
          }
        }
      }
      presetIdx = 0
      if (newTitleBox) {
        newTitleBox.setValue(t.name)
        newTitleBox.setEditable(false)
      }
      newIconText = t.icon || ''
      newDescText = t.desc || ''
      newTitleHidden = !!t.hidden
      newTitleColor2 = normTitleColor2(t.color2)
      if (newIconBox) newIconBox.setValue(newIconText)
      if (newDescBox) newDescBox.setValue(newDescText)
      if (newCondTargetBox) newCondTargetBox.setValue(newTargetText)
      if (newCondCountBox) newCondCountBox.setValue(newCountText)
      refreshCondBoxes()
    }

    function parseData(dd, first) {
      var rawTitles = dd.getList('titles', 8)
      var nt = []
      var i
      var p
      for (i = 0; i < rawTitles.size(); i++) {
        p = String(rawTitles.getString(i)).split('|')
        nt.push({ name: p[0] || '없음', color: p[1] || 'gold', mode: p[2] || 'free', cond: p[3] || 'none', icon: p[4] || '', desc: p[5] || '', hidden: p[6] === '1', color2: normTitleColor2(p[7]) })
      }
      titles = nt
      var rawPlayers = dd.getList('players', 8)
      var np = []
      for (i = 0; i < rawPlayers.size(); i++) {
        p = String(rawPlayers.getString(i)).split('|')
        np.push({
          username: p[0] || '?',
          title: p[1] || '없음',
          nickname: p[2] || p[0] || '?',
          chatColor: p[3] || 'white',
          nickColor: p[4] || 'white',
          unlocked: p[5] ? p[5].split(',') : ['없음'],
          online: p[6] === '1'
        })
      }
      players = np
      var cur = selectedUser ? findPlayer(selectedUser) : null
      if (!cur && players.length > 0) syncTarget(players[0])
      if (first && cur) syncTarget(cur)
      if (editingName && !titleByName(editingName)) cancelEdit()
      if (confirmDeleteName && !titleByName(confirmDeleteName)) confirmDeleteName = null
    }

    parseData(event.data, true)
    manageRefresh = function (dd) { parseData(dd, false) }

    function geom(width, height) {
      var s = Math.min(1.2, (width - 6) / MU_W, (height - 6) / MU_H)
      if (!(s > 0.2)) s = 0.2
      var w = Math.round(MU_W * s)
      var h = Math.round(MU_H * s)
      return { s: s, w: w, h: h, x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2) }
    }

    // 로컬 좌표 → 화면 좌표 (위젯·스크롤 클립용)
    function sxOf(G, lx) { return Math.round(G.x + lx * G.s) }
    function syOf(G, ly) { return Math.round(G.y + ly * G.s) }

    function openManageScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          manageScreenRef = this
          var G = geom(this.width, this.height)
          MG = G
          function put(box, lx, ly, lw, lh) {
            try {
              box.setX(sxOf(G, lx))
              box.setY(syOf(G, ly))
              box.setWidth(Math.max(16, Math.round(lw * G.s)))
            } catch (e) { }
          }

          newTitleBox = new McEditBox(this.font, 0, 0, 100, 12, Text.of('새 칭호'))
          newTitleBox.setMaxLength(12)
          newTitleBox.setValue(newTitleText)
          newTitleBox.setEditable(!editingName)
          put(newTitleBox, 70, 42, 122, 16)
          this.addRenderableWidget(newTitleBox)

          newCondTargetBox = new McEditBox(this.font, 0, 0, 78, 16, Text.of('대상 ID'))
          newCondTargetBox.setMaxLength(48)
          newCondTargetBox.setValue(newTargetText)
          put(newCondTargetBox, 162, 124, 78, 16)
          this.addRenderableWidget(newCondTargetBox)

          newCondCountBox = new McEditBox(this.font, 0, 0, 38, 16, Text.of('수량'))
          newCondCountBox.setMaxLength(7)
          newCondCountBox.setValue(newCountText)
          put(newCondCountBox, 294, 124, 38, 16)
          this.addRenderableWidget(newCondCountBox)

          newIconBox = new McEditBox(this.font, 0, 0, 66, 15, Text.of('아이콘 ID'))
          newIconBox.setMaxLength(48)
          newIconBox.setValue(newIconText)
          put(newIconBox, 118, 159, 66, 15)
          this.addRenderableWidget(newIconBox)

          newDescBox = new McEditBox(this.font, 0, 0, 80, 15, Text.of('한 줄 설명'))
          newDescBox.setMaxLength(40)
          newDescBox.setValue(newDescText)
          put(newDescBox, 256, 159, 80, 15)
          this.addRenderableWidget(newDescBox)

          targetNickBox = new McEditBox(this.font, 0, 0, 110, 16, Text.of('닉네임'))
          targetNickBox.setMaxLength(16)
          targetNickBox.setValue(targetNick)
          put(targetNickBox, 70, 74, 110, 16)
          this.addRenderableWidget(targetNickBox)

          userFilterBox = new McEditBox(this.font, 0, 0, 76, 14, Text.of('검색'))
          userFilterBox.setMaxLength(16)
          userFilterBox.setValue(userFilterText)
          put(userFilterBox, 116, 26, 76, 14)
          this.addRenderableWidget(userFilterBox)

          refreshCondBoxes()
          refreshTabWidgets()
        },

        renderBackground(g, mx, my, partialTick) { },

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          clickAreas.length = 0
          listRect = null
          hoverTip = null

          var G = geom(this.width, this.height)
          MG = G
          var lmx = (mx - G.x) / G.s
          var lmy = (my - G.y) / G.s

          if (newTitleBox) newTitleText = String(newTitleBox.getValue() || '')
          if (newCondTargetBox) newTargetText = String(newCondTargetBox.getValue() || '')
          if (newCondCountBox) newCountText = String(newCondCountBox.getValue() || '')
          if (newIconBox) newIconText = String(newIconBox.getValue() || '')
          if (newDescBox) newDescText = String(newDescBox.getValue() || '')
          if (targetNickBox) targetNick = String(targetNickBox.getValue() || '')
          if (userFilterBox) userFilterText = String(userFilterBox.getValue() || '')

          try {
            g.pose().pushPose()
            g.pose().translate(G.x, G.y, 0)
            g.pose().scale(G.s, G.s, 1)
            drawManage(g, this.font, lmx, lmy)
            g.pose().popPose()
          } catch (e) {
            try { g.pose().popPose() } catch (e2) { }
            console.error('[Profile] 관리 화면 그리기 오류: ' + e)
          }

          this.super$render(g, mx, my, partialTick)
          if (hoverTip) drawTooltip(g, this.font, mx, my, this.width, this.height, hoverTip)
        },

        mouseScrolled(mx, my, sx, sy) {
          if (paletteWhich) return false
          if (!listRect) return false
          var lmx = (mx - MG.x) / MG.s
          var lmy = (my - MG.y) / MG.s
          if (!hit(lmx, lmy, listRect.x, listRect.y, listRect.w, listRect.h)) return false
          if (listRect.tab === 'titles' && !confirmDeleteName && manageMaxScroll > 0) {
            manageScroll = Math.max(0, Math.min(manageMaxScroll, manageScroll - Math.floor(sy * 22)))
            return true
          }
          if (listRect.tab === 'users' && uMaxScroll > 0) {
            uScroll = Math.max(0, Math.min(uMaxScroll, uScroll - Math.floor(sy * 22)))
            return true
          }
          return false
        },

        removed() {
          manageRefresh = null
          manageScreenRef = null
          try { this.super$removed() } catch (e) { }
        },

        mouseClicked(mx, my, button) {
          // 색 견본 격자 팝업이 열려 있으면 팝업만 받는다 (바깥 클릭 = 닫기)
          if (paletteWhich) {
            if (button !== 0) return true
            if (this.super$mouseClicked(mx, my, button)) return true
            var plx = (mx - MG.x) / MG.s
            var ply = (my - MG.y) / MG.s
            for (var pi = paletteAreas.length - 1; pi >= 0; pi--) {
              var pa = paletteAreas[pi]
              if (hit(plx, ply, pa.x, pa.y, pa.w, pa.h)) {
                pa.fn()
                return true
              }
            }
            if (paletteRect && hit(plx, ply, paletteRect.x, paletteRect.y, paletteRect.w, paletteRect.h)) return true
            closePalette()
            return true
          }
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var lmx = (mx - MG.x) / MG.s
          var lmy = (my - MG.y) / MG.s
          for (var i = clickAreas.length - 1; i >= 0; i--) {
            var a = clickAreas[i]
            if (hit(lmx, lmy, a.x, a.y, a.w, a.h)) {
              a.fn()
              return true
            }
          }
          return false
        },

        keyPressed(keyCode, scanCode, modifiers) {
          if (paletteWhich) {
            if (keyCode === 256 || keyCode === 1) closePalette()
            return true
          }
          try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('프로필 관리'))
    }

    function drawManage(g, font, mx, my) {
      var pw = MU_W
      var ph = MU_H
      var px = 0
      var py = 0
      var cx = 66

      drawWindow(g, px, py, pw, ph)
      // 내용 판 (양피지) — 나무 위에서는 글씨가 안 보여서 안쪽에 종이를 깐다
      drawSoft(g, cx - 7, py + 22, pw - cx - 2, ph - 30, 0x00000000)
      drawPlate(g, font, 10, 6, 110, 18, '프로필 관리 (OP)')

      var closeS = 13
      var closeX = px + pw - 8 - closeS
      var closeY = py + 7
      drawClose(g, closeX, closeY, closeS, hit(mx, my, closeX, closeY, closeS, closeS))
      clickAreas.push({ x: closeX, y: closeY, w: closeS, h: closeS, fn: function () { manageRefresh = null; mc.setScreen(null) } })

      // 좌측 탭
      drawSideTab(g, font, px + 6, py + 34, 52, 34, '칭호관리', 'minecraft:enchanted_book', activeTab === 'titles', hit(mx, my, px + 6, py + 34, 52, 34))
      clickAreas.push({ x: px + 6, y: py + 34, w: 52, h: 34, fn: function () { activeTab = 'titles'; refreshTabWidgets() } })
      drawSideTab(g, font, px + 6, py + 74, 52, 34, '유저관리', 'minecraft:player_head', activeTab === 'users', hit(mx, my, px + 6, py + 74, 52, 34))
      clickAreas.push({ x: px + 6, y: py + 74, w: 52, h: 34, fn: function () { activeTab = 'users'; refreshTabWidgets() } })
      fillRect(g, cx - 8, py + 24, 1, ph - 34, withAlpha(TH.paperEdge, 120))

      if (activeTab === 'titles') drawManageTitles(g, font, mx, my, px, py, cx)
      else drawManageUsers(g, font, mx, my, px, py, cx)

      // 색 견본 격자 팝업이 열려 있으면 맨 위에 그린다 (뒤 화면 툴팁·클릭은 막힌다)
      if (paletteWhich && activeTab === 'titles') {
        hoverTip = null
        drawPalette(g, font, mx, my)
      }
    }

    function drawManageTitles(g, font, mx, my, px, py, cx) {
      var ct = COND_TYPES[newCondTypeIdx]
      if (editingName) {
        drawStr(g, font, fitText(font, '수정 중: [' + editingName + '] (이름은 못 바꿔요)', 250), cx + 4, py + 30, TH.inkGold, false)
      } else {
        drawStr(g, font, '새 칭호 이름', cx + 4, py + 30, TH.ink, false)
      }

      // 이름 입력칸 옆 — 실제 채팅처럼 색1(단색) 또는 색1↔색2 그라데이션 미리보기
      var pvX = cx + 130
      var prevName = editingName || cleanName(newTitleBox ? newTitleBox.getValue() : '')
      drawTitlePreview(g, font, pvX, py + 42, 54, 16, prevName || '칭호', newTitleColor, newTitleColor2)
      if (hit(mx, my, pvX, py + 42, 54, 16)) {
        hoverTip = newTitleColor2
          ? [
            { text: '미리보기 · 반짝임', color: TH.inkGold },
            { text: titleColorLabel(newTitleColor) + ' ↔ ' + titleColorLabel(newTitleColor2) + ' · 채팅에서 1.8초마다 흰빛이 쓸어가요', color: TH.inkSoft }
          ]
          : [
            { text: '미리보기 · 기본(단색)', color: TH.inkGold },
            { text: titleColorLabel(newTitleColor) + ' 하나 · 쉬머 없이 차분하게 보여요', color: TH.inkSoft }
          ]
      }

      var subX = cx + 188
      drawBtn(g, font, subX, py + 42, 78, 16, editingName ? '✔ 수정 저장' : '+ 추가',
        { kind: 'gold', hovered: hit(mx, my, subX, py + 42, 78, 16), color: TH.ink, shadow: false })
      clickAreas.push({
        x: subX, y: py + 42, w: 78, h: 16,
        fn: function () {
          var cleanIcon = String(newIconText || '').split('|').join('').trim()
          var cleanDesc = String(newDescText || '').split('|').join('').trim()
          if (editingName) {
            mc.player.sendData('profile:edit_title', {
              name: editingName, color: newTitleColor, color2: newTitleColor2, mode: newTitleMode, cond: buildCondStr(),
              icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0'
            })
            cancelEdit()
          } else {
            var tName = cleanName(newTitleBox ? newTitleBox.getValue() : '')
            if (!tName) return
            if (titleByName(tName)) return
            mc.player.sendData('profile:add_title', {
              name: tName, color: newTitleColor, color2: newTitleColor2, mode: newTitleMode, cond: buildCondStr(),
              icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0'
            })
            if (newTitleBox) newTitleBox.setValue('')
            if (newIconBox) newIconBox.setValue('')
            if (newDescBox) newDescBox.setValue('')
            newTitleHidden = false
            newTitleColor2 = ''
          }
        }
      })

      drawStr(g, font, '해금 방식', cx + 4, py + 63, TH.ink, false)
      drawBtn(g, font, cx + 188, py + 60, 78, 12, newTitleHidden ? '히든: ON' : '히든: OFF',
        { kind: 'gold', hovered: hit(mx, my, cx + 188, py + 60, 78, 12), selected: newTitleHidden, color: TH.ink, shadow: false })
      clickAreas.push({ x: cx + 188, y: py + 60, w: 78, h: 12, fn: function () { newTitleHidden = !newTitleHidden } })

      for (var mi = 0; mi < MODES.length; mi++) {
        var bx = cx + 4 + mi * 88
        var by = py + 74
        drawBtn(g, font, bx, by, 84, 16, MODES[mi].label,
          { kind: 'wood', hovered: hit(mx, my, bx, by, 84, 16), selected: newTitleMode === MODES[mi].id })
        clickAreas.push({
          x: bx, y: by, w: 84, h: 16,
          fn: (function (id) { return function () { newTitleMode = id; refreshCondBoxes() } })(MODES[mi].id)
        })
      }

      // 색 줄 — 색1(기본 색) + 색2(반짝임 색 · 없음 = 단색 기본). 5등급 칩은 없앴다
      //   버튼을 누르면 아래 색 견본 격자 팝업(28색 · 7×4)이 열려 한 번의 클릭으로 고른다.
      drawStr(g, font, '색1', cx + 4, py + 98, TH.ink, false)
      var c1x = cx + 28
      var c1y = py + 94
      var c1Hov = hit(mx, my, c1x, c1y, 60, 16) && !paletteWhich
      drawColorCycleBtn(g, font, c1x, c1y, 60, 16, newTitleColor, false, c1Hov)
      if (c1Hov) {
        hoverTip = [
          { text: '색1 (기본 색) · ' + titleColorLabel(newTitleColor), color: TH.inkGold },
          { text: newTitleColor2 ? '색2와 함께 반짝이는 칭호가 돼요' : '이 색 하나면 단색 기본 칭호예요', color: TH.inkSoft },
          { text: '클릭: 색 견본 ' + TITLE_COLOR_IDS.length + '색 중에서 고르기', color: TH.inkFaint }
        ]
      }
      clickAreas.push({
        x: c1x, y: c1y, w: 60, h: 16,
        fn: function () { openPalette('c1') }
      })

      drawStr(g, font, '색2', cx + 94, py + 98, TH.ink, false)
      var c2x = cx + 118
      var c2Hov = hit(mx, my, c2x, c1y, 74, 16) && !paletteWhich
      drawColorCycleBtn(g, font, c2x, c1y, 74, 16, newTitleColor2, true, c2Hov)
      if (c2Hov) {
        hoverTip = [
          { text: '색2 (반짝임 색) · ' + (newTitleColor2 ? titleColorLabel(newTitleColor2) : '없음'), color: newTitleColor2 ? deepInk(colorHex(newTitleColor2)) : TH.inkGold },
          { text: newTitleColor2 ? '색1 ↔ 색2 그라데이션 + 흰빛 쉬머 (반짝이는 칭호)' : '없음 = 단색 기본 칭호 (쉬머 없음)', color: TH.inkSoft },
          { text: '클릭: 색 견본 ' + TITLE_COLOR_IDS.length + '색 중에서 고르기', color: TH.inkFaint }
        ]
      }
      clickAreas.push({
        x: c2x, y: c1y, w: 74, h: 16,
        fn: function () { openPalette('c2') }
      })

      var noneX = cx + 196
      var noneHov = hit(mx, my, noneX, c1y, 38, 16)
      drawBtn(g, font, noneX, c1y, 38, 16, '없음',
        { kind: newTitleColor2 ? 'wood' : 'gold', hovered: noneHov, selected: !newTitleColor2, color: newTitleColor2 ? null : TH.ink, shadow: false })
      if (noneHov) hoverTip = [{ text: '색2 없음 — 단색 기본 칭호로 되돌려요', color: TH.inkGold }]
      clickAreas.push({ x: noneX, y: c1y, w: 38, h: 16, fn: function () { newTitleColor2 = '' } })

      var condActive = (newTitleMode === 'cond')
      drawStr(g, font, '조건 (조건해금일 때)  종류 / 대상 / 수량', cx + 4, py + 113, condActive ? TH.ink : TH.inkFaint, false)
      drawBtn(g, font, cx + 4, py + 124, 88, 16, ct.label,
        { kind: condActive ? 'gold' : 'wood', active: condActive, hovered: hit(mx, my, cx + 4, py + 124, 88, 16), color: condActive ? TH.ink : null, shadow: false })
      if (condActive) {
        clickAreas.push({
          x: cx + 4, y: py + 124, w: 88, h: 16,
          fn: function () {
            newCondTypeIdx = (newCondTypeIdx + 1) % COND_TYPES.length
            var nct = COND_TYPES[newCondTypeIdx]
            presetIdx = 0
            if (newCondTargetBox) newCondTargetBox.setValue(nct.defaultTarget)
            if (newCondCountBox) newCondCountBox.setValue(nct.defaultCount)
            refreshCondBoxes()
          }
        })
      }

      var hasPreset = condActive && ct.needsTarget && ct.presets.length > 0
      drawBtn(g, font, cx + 178, py + 124, 46, 16, '프리셋',
        { kind: 'wood', active: hasPreset, hovered: hit(mx, my, cx + 178, py + 124, 46, 16) })
      if (hasPreset) {
        clickAreas.push({
          x: cx + 178, y: py + 124, w: 46, h: 16,
          fn: function () {
            presetIdx = (presetIdx + 1) % ct.presets.length
            if (newCondTargetBox) newCondTargetBox.setValue(ct.presets[presetIdx].id)
          }
        })
      }

      var preview = condActive ? formatCondText('cond', buildCondStr()) : '(조건 없음)'
      drawStr(g, font, fitText(font, preview, 186), cx + 4, py + 146, TH.inkFaint, false)

      var heldOk = condActive && (ct.id === 'mine_block' || ct.id === 'has_item' || ct.id === 'place_block' || ct.id === 'use_item')
      drawBtn(g, font, cx + 196, py + 142, 70, 14, '손 아이템',
        { kind: 'wood', active: heldOk, hovered: hit(mx, my, cx + 196, py + 142, 70, 14) })
      if (heldOk) {
        clickAreas.push({
          x: cx + 196, y: py + 142, w: 70, h: 14,
          fn: function () {
            try {
              var held = String(mc.player.getMainHandItem().id)
              if (held && held !== 'minecraft:air') {
                if (newCondTargetBox) newCondTargetBox.setValue(held.indexOf('minecraft:') === 0 ? held.substring(10) : held)
              }
            } catch (e) { }
          }
        })
      }

      drawStr(g, font, '아이콘', cx + 4, py + 163, TH.ink, false)
      var prevIcon = String(newIconText || '').trim()
      if (prevIcon && prevIcon.indexOf(':') < 0) prevIcon = 'minecraft:' + prevIcon
      try { var prevSt = displayStackOf(prevIcon || 'minecraft:enchanted_book'); if (prevSt) g.renderItem(prevSt, cx + 34, py + 158) } catch (e) { }
      drawBtn(g, font, cx + 120, py + 159, 44, 15, '손아이템',
        { kind: 'wood', hovered: hit(mx, my, cx + 120, py + 159, 44, 15) })
      clickAreas.push({
        x: cx + 120, y: py + 159, w: 44, h: 15,
        fn: function () {
          try {
            var held = String(mc.player.getMainHandItem().id)
            if (held && held !== 'minecraft:air') {
              var shortId = held.indexOf('minecraft:') === 0 ? held.substring(10) : held
              if (newIconBox) newIconBox.setValue(shortId)
            }
          } catch (e) { }
        }
      })
      drawStr(g, font, '설명', cx + 170, py + 163, TH.ink, false)

      var listY = py + 196
      var viewH = 100
      if (confirmDeleteName) {
        drawStr(g, font, fitText(font, '정말 [' + confirmDeleteName + '] 칭호를 삭제할까요?', 262), cx + 4, listY - 11, TH.danger, false)
        drawStr(g, font, '이 칭호를 가진 유저는 칭호가 해제돼요.', cx + 4, listY + 6, TH.inkFaint, false)
        drawBtn(g, font, cx + 4, listY + 24, 90, 16, '삭제 확정',
          { kind: 'red', hovered: hit(mx, my, cx + 4, listY + 24, 90, 16) })
        clickAreas.push({
          x: cx + 4, y: listY + 24, w: 90, h: 16,
          fn: function () {
            mc.player.sendData('profile:remove_title', { name: confirmDeleteName })
            confirmDeleteName = null
          }
        })
        drawBtn(g, font, cx + 100, listY + 24, 90, 16, '취소', { kind: 'wood', hovered: hit(mx, my, cx + 100, listY + 24, 90, 16) })
        clickAreas.push({ x: cx + 100, y: listY + 24, w: 90, h: 16, fn: function () { confirmDeleteName = null } })
      } else {
        drawStr(g, font, listMode === 'edit' ? '기존 칭호 (클릭: 수정)' : '기존 칭호 (클릭: 삭제)', cx + 4, listY - 11, TH.ink, false)
        var modeLabel = editingName ? '수정 취소' : (listMode === 'edit' ? '삭제 모드로' : '수정 모드로')
        drawBtn(g, font, cx + 190, listY - 13, 76, 11, modeLabel,
          { kind: 'wood', hovered: hit(mx, my, cx + 190, listY - 13, 76, 11), selected: !!editingName })
        clickAreas.push({
          x: cx + 190, y: listY - 13, w: 76, h: 11,
          fn: function () {
            if (editingName) { cancelEdit(); return }
            listMode = (listMode === 'edit') ? 'delete' : 'edit'
          }
        })

        var removable = []
        for (var i2 = 0; i2 < titles.length; i2++) if (titles[i2].name !== '없음') removable.push(titles[i2])
        var rows = removable.length
        manageMaxScroll = Math.max(0, rows * 22 - viewH)
        if (manageScroll > manageMaxScroll) manageScroll = manageMaxScroll
        listRect = { x: cx, y: listY, w: 268, h: viewH, tab: 'titles' }

        g.enableScissor(sxOf(MG, cx), syOf(MG, listY), sxOf(MG, cx + 266), syOf(MG, listY + viewH))
        try {
          for (var i3 = 0; i3 < removable.length; i3++) {
            var t = removable[i3]
            // 한 줄 전체 타일 — 왼쪽에 스타일 배지('기본(단색)' / '반짝임' + 색 견본), 오른쪽에 관리자 색 칭호 이름
            var tbw = 258
            var bx2 = cx + 4
            var by2 = listY + i3 * 22 - manageScroll
            if (by2 + 18 < listY || by2 > listY + viewH) continue
            var inView = (my >= listY && my <= listY + viewH)
            var hov = inView && hit(mx, my, bx2, by2, tbw, 18)
            var selTile = (editingName === t.name)
            drawBtn(g, font, bx2, by2, tbw, 18, '', { kind: 'wood', hovered: hov, selected: selTile })
            if (selTile) drawBorder(g, bx2, by2, tbw, 18, TH.sage, 1)
            var gw2 = titleStyleBadgeW(font, t.color2)
            drawTitleStyleBadge(g, font, bx2 + 4, by2 + 4, gw2, 11, t.color, t.color2)
            var tx2 = bx2 + 4 + gw2 + 4
            var label = (listMode === 'edit' ? '[~] ' : '[-] ') + t.name
            drawTitleGradStr(g, font, fitText(font, label, bx2 + tbw - tx2 - 3), tx2, by2 + 5, t.color, t.color2, false)
            if (hov) {
              hoverTip = [
                { text: t.name, color: inkSafe(colorInt(t.color)) },
                { text: t.color2 ? ('스타일: 반짝임 (' + titleColorLabel(t.color) + ' ↔ ' + titleColorLabel(t.color2) + ')') : ('스타일: 기본(단색) · ' + titleColorLabel(t.color)), color: t.color2 ? deepInk(colorHex(t.color2)) : TH.inkGold },
                { text: '조건: ' + formatCondText(t.mode, t.cond), color: TH.inkGold }
              ]
            }
            if (inView) {
              clickAreas.push({
                x: bx2, y: Math.max(listY, by2), w: tbw, h: Math.min(listY + viewH, by2 + 18) - Math.max(listY, by2),
                fn: (function (item) {
                  return function () {
                    if (listMode === 'edit') beginEdit(item)
                    else confirmDeleteName = item.name
                  }
                })(t)
              })
            }
          }
        } finally {
          g.disableScissor()
        }
        drawScroll(g, cx + 267, listY, viewH, manageScroll, manageMaxScroll, 3)
      }
    }

    function drawManageUsers(g, font, mx, my, px, py, cx) {
      var curPlayer = findPlayer(selectedUser)
      var usableNames = curPlayer ? usableTitleNames(curPlayer) : []
      if (curPlayer && usableNames.indexOf(targetTitle) < 0) {
        targetTitle = usableNames.indexOf(curPlayer.title) >= 0 ? curPlayer.title : '없음'
      }

      drawStr(g, font, '유저 검색', cx + 4, py + 30, TH.ink, false)
      drawBtn(g, font, cx + 130, py + 26, 60, 14, onlineOnly ? '온라인만' : '전체',
        { kind: 'wood', hovered: hit(mx, my, cx + 130, py + 26, 60, 14), selected: onlineOnly })
      clickAreas.push({ x: cx + 130, y: py + 26, w: 60, h: 14, fn: function () { onlineOnly = !onlineOnly } })

      var q = userFilterText.trim().toLowerCase()
      var shown = []
      for (var i = 0; i < players.length; i++) {
        var p = players[i]
        if (onlineOnly && !p.online) continue
        if (q !== '' && p.username.toLowerCase().indexOf(q) < 0 && p.nickname.toLowerCase().indexOf(q) < 0) continue
        shown.push(p)
      }
      var sig = q + '|' + onlineOnly
      if (sig !== filterSig) { filterSig = sig; userPage = 0 }
      var totalPages = Math.max(1, Math.ceil(shown.length / 3))
      if (userPage > totalPages - 1) userPage = totalPages - 1

      drawTri(g, cx + 196, py + 29, 8, 'left', userPage > 0 ? TH.ink : TH.inkFaint)
      if (userPage > 0) clickAreas.push({ x: cx + 194, y: py + 26, w: 12, h: 14, fn: function () { userPage-- } })
      drawCenterStr(g, font, (userPage + 1) + '/' + totalPages, cx + 222, py + 29, TH.ink, false)
      drawTri(g, cx + 246, py + 29, 8, 'right', userPage < totalPages - 1 ? TH.ink : TH.inkFaint)
      if (userPage < totalPages - 1) clickAreas.push({ x: cx + 246, y: py + 26, w: 12, h: 14, fn: function () { userPage++ } })

      var pageList = shown.slice(userPage * 3, userPage * 3 + 3)
      if (pageList.length === 0) drawStr(g, font, '표시할 유저가 없어요.', cx + 4, py + 46, TH.inkFaint, false)
      for (var j = 0; j < pageList.length; j++) {
        var bp = pageList[j]
        var bx = cx + 4 + j * 88
        var by = py + 42
        drawBtn(g, font, bx, by, 84, 16, bp.username,
          { kind: 'wood', hovered: hit(mx, my, bx, by, 84, 16), selected: bp.username === selectedUser, color: bp.online ? TH.creamGold : TH.creamDim })
        clickAreas.push({ x: bx, y: by, w: 84, h: 16, fn: (function (pl) { return function () { syncTarget(pl) } })(bp) })
      }

      drawStr(g, font, '닉네임', cx + 4, py + 63, TH.ink, false)
      drawStr(g, font, '강제 착용 (보유 칭호 순환)', cx + 118, py + 63, TH.ink, false)
      var tBtnW = 148
      var tbh = 16
      var thb = py + 74
      drawBtn(g, font, cx + 118, thb, tBtnW, tbh, '[' + targetTitle + ']',
        { kind: 'wood', active: !!curPlayer, hovered: hit(mx, my, cx + 118, thb, tBtnW, tbh), color: inkSafe(colorInt(effColor(targetTitle))) })
      if (curPlayer) {
        clickAreas.push({
          x: cx + 118, y: thb, w: tBtnW, h: tbh,
          fn: function () {
            if (usableNames.length === 0) return
            var ti2 = usableNames.indexOf(targetTitle)
            targetTitle = usableNames[(ti2 + 1) % usableNames.length]
          }
        })
      }

      // 칭호 색은 칭호별 고정(관리자 정의) — 여기서 고르지 않는다. 닉네임 색 · 채팅 색만 고른다
      drawStr(g, font, '칭호 색', cx + 4, py + 95, TH.ink, false)
      drawStr(g, font, fitText(font, '칭호관리에서 칭호별 고정', 140), cx + 52, py + 95, TH.inkFaint, false)
      drawStr(g, font, '닉네임 색', cx + 4, py + 113, TH.ink, false)
      if (curPlayer && !curPlayer.online) drawStr(g, font, '※ 오프라인: 접속 시 적용', cx + 118, py + 113, TH.inkGold, false)
      drawColorRow(g, font, cx, py + 123, 'nick', mx, my)
      drawStr(g, font, '채팅 색', cx + 4, py + 141, TH.ink, false)
      drawColorRow(g, font, cx, py + 151, 'chat', mx, my)

      var saveX = px + 348 - 92
      var saveY = py + 7
      drawBtn(g, font, saveX, saveY, 66, 14, '전체 저장',
        { kind: 'gold', active: !!curPlayer, hovered: hit(mx, my, saveX, saveY, 66, 14), color: TH.ink, shadow: false })
      if (curPlayer) {
        clickAreas.push({
          x: saveX, y: saveY, w: 66, h: 14,
          fn: function () {
            try {
              mc.player.sendData('profile:admin_update_player', {
                targetName: String(selectedUser || ''),
                title: String(targetTitle || '없음'),
                nickname: String(targetNick || ''),
                chatColor: String(targetChatColor || 'white'),
                nickColor: String(targetNickColor || 'white')
              })
            } catch (e) {
              try { mc.player.tell(Text.red('저장 패킷 전송 오류: ' + e)) } catch (e2) { }
            }
          }
        })
      }

      var resetX = px + 348 - 160
      drawBtn(g, font, resetX, saveY, 60, 14, '초기화',
        { kind: 'wood', active: !!curPlayer, hovered: hit(mx, my, resetX, saveY, 60, 14) })
      if (curPlayer) {
        clickAreas.push({
          x: resetX, y: saveY, w: 60, h: 14,
          fn: function () {
            targetNick = curPlayer.username
            if (targetNickBox) targetNickBox.setValue(targetNick)
            targetTitle = '없음'
            targetChatColor = 'white'
            targetNickColor = 'white'
          }
        })
      }

      var ulY = py + 193
      var uViewH = MU_H - 206
      drawStr(g, font, curPlayer ? (curPlayer.username + ' 님 칭호 지급/회수 (클릭)') : '칭호 지급/회수', cx + 4, ulY - 12, TH.ink, false)

      var grantable = []
      for (var i2 = 0; i2 < titles.length; i2++) if (titles[i2].name !== '없음') grantable.push(titles[i2])
      var uRows = Math.ceil(grantable.length / 3)
      uMaxScroll = Math.max(0, uRows * 22 - uViewH)
      if (uScroll > uMaxScroll) uScroll = uMaxScroll
      listRect = { x: cx, y: ulY, w: 268, h: uViewH, tab: 'users' }

      g.enableScissor(sxOf(MG, cx), syOf(MG, ulY), sxOf(MG, cx + 266), syOf(MG, ulY + uViewH))
      try {
        for (var i3 = 0; i3 < grantable.length; i3++) {
          var t = grantable[i3]
          var bx2 = cx + 4 + (i3 % 3) * 88
          var by2 = ulY + Math.floor(i3 / 3) * 22 - uScroll
          if (by2 + 18 < ulY || by2 > ulY + uViewH) continue
          var inView = (my >= ulY && my <= ulY + uViewH)
          var isFree = (t.mode === 'free')
          var isUnl = curPlayer ? (isFree || curPlayer.unlocked.indexOf(t.name) >= 0) : false
          var hov = inView && hit(mx, my, bx2, by2, 84, 18)
          var prefix = isFree ? '[기본] ' : (isUnl ? '[해금] ' : '[잠김] ')
          var col = isFree ? TH.green : (isUnl ? TH.green : TH.grey)
          drawBtn(g, font, bx2, by2, 84, 18, prefix + t.name,
            { kind: 'wood', active: !!curPlayer && !isFree, hovered: hov, color: curPlayer && !isFree ? TH.creamGold : TH.creamDim })
          // 칭호 스타일 띠 — 색2 없음: color1 한 줄 / 색2 있음: color1·color2 두 칸 (반짝임)
          if (t.color2) {
            fillRect(g, bx2 + 3, by2 + 16, 39, 2, colorInt(t.color))
            fillRect(g, bx2 + 42, by2 + 16, 39, 2, colorInt(t.color2))
          } else {
            fillRect(g, bx2 + 3, by2 + 16, 78, 2, colorInt(t.color))
          }
          if (hov) {
            hoverTip = [
              { text: t.name, color: inkSafe(colorInt(t.color)) },
              { text: t.color2 ? ('스타일: 반짝임 (' + titleColorLabel(t.color) + ' ↔ ' + titleColorLabel(t.color2) + ')') : ('스타일: 기본(단색) · ' + titleColorLabel(t.color)), color: t.color2 ? deepInk(colorHex(t.color2)) : TH.inkGold },
              { text: '조건: ' + formatCondText(t.mode, t.cond), color: TH.inkGold },
              { text: isUnl ? '클릭: 회수' : '클릭: 지급', color: col }
            ]
          }
          if (curPlayer && !isFree && inView) {
            clickAreas.push({
              x: bx2, y: Math.max(ulY, by2), w: 84, h: Math.min(ulY + uViewH, by2 + 18) - Math.max(ulY, by2),
              fn: (function (item, unl) {
                return function () {
                  mc.player.sendData('profile:admin_toggle_unlock', { targetName: curPlayer.username, titleName: item.name, grant: !unl })
                }
              })(t, isUnl)
            })
          }
        }
      } finally {
        g.disableScissor()
      }
      drawScroll(g, cx + 267, ulY, uViewH, uScroll, uMaxScroll, 3)
    }

    // 유저관리 색 행 (닉네임/채팅) — 칭호 색은 관리자 정의 고정이라 여기서 고르지 않는다
    function drawColorRow(g, font, cx, y, which, mx, my) {
      for (var i = 0; i < CHAT_COLORS.length; i++) {
        var bx = cx + 4 + i * 32
        var cur = which === 'nick' ? targetNickColor : targetChatColor
        var sel = (cur === CHAT_COLORS[i].id)
        var dsw = 13
        var cxp = bx + 6
        var cyp = y + 6
        var hov = hit(mx, my, bx, y, 30, 15)
        drawSwatch(g, cxp, cyp, dsw, CHAT_COLORS[i].hex, sel, hov, true)
        if (hov) hoverTip = [{ text: CHAT_COLORS[i].label, color: inkSafe(colorInt(CHAT_COLORS[i].id)) }]
        clickAreas.push({
          x: bx, y: y, w: 30, h: 15,
          fn: (function (id, wc) {
            return function () {
              if (wc === 'nick') targetNickColor = id
              else targetChatColor = id
            }
          })(CHAT_COLORS[i].id, which)
        })
      }
    }

    mc.setScreen(openManageScreen())
  })

  // ═══════════════════════════════════════════════════════════════
  // 좌측 사이드 탭 (관리 화면) — 인벤토리(life_parchment) 탭 부품
  // ═══════════════════════════════════════════════════════════════
  function drawSideTab(g, font, x, y, w, h, label, itemId, selected, hovered) {
    var reg = selected ? W.tab_on : (hovered ? W.tab_hover : W.tab_off)
    if (!txNineWScale(g, reg, x, y, w, h)) {
      fillRect(g, x, y, w, h, selected ? TH.sage : TH.paperHi)
      boxBorder(g, x, y, w, h, selected ? TH.sageDk : TH.paperEdge)
    }
    try { var tabSt = displayStackOf(itemId); if (tabSt) g.renderItem(tabSt, x + Math.floor((w - 16) / 2), y + 4) } catch (e) { }
    drawCenterStr(g, font, fitText(font, label, w - 4), x + Math.floor(w / 2), y + h - 12, selected ? TH.offwhite : (hovered ? TH.ink : TH.inkSoft), false)
  }
})()
