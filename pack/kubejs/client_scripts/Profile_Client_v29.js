// kubejs/client_scripts/Profile_Client_v29.js
// 이전 Profile_Client_v26.js 는 지우고 넣어 주세요.
// v29 — 메이플스토리 스타일 전체 개편 (밝은 크림 창 + 네이비 타이틀 바 + 오렌지/블루 버튼).
//   kubejs/assets/kubejs/textures/gui/maple_frame.png · maple_widgets.png 를 blit 으로 입힌다.
//   텍스처가 없거나 못 읽으면 v28 의 fill 그리기로 자동 폴백한다 (기능·패킷·동작은 v28 과 동일).
//   · 밝은 바탕에 맞춰 모든 글자색을 진한 네이비/차콜로 바꿨다 (안 보이는 흰 글자 없음).
//
// 필요: kubejs/startup_scripts/Profile_Shared_v1.js  (서버와 같은 파일)
// v27: 시각 테마만 스팀펑크(황동·브론즈·다크 아이언)로 교체 — Life_Client_v6.js / Shop_Client_v14.js 와 같은 색.
//  · 기능·네트워크 패킷(profile:open / save / manage_refresh / open_manage / add_title / edit_title /
//    remove_title / admin_update_player / admin_toggle_unlock), 명령어, 상태 변수, 탭·필터·스크롤·
//    칭호 선택·아이콘·설명·히든·진행도 툴팁·저장 동작은 v26 과 같다. 좌표/크기도 그대로다.
//  · 다크 아이언 바탕 + 황동·구리 4겹 테두리 + 양피지 크림 글자 + 황동 골드 강조
//  · 패널·리본·탭·카드·버튼·스크롤바·툴팁에 리벳·ㄱ자 못·베벨 장식을 더했다

(() => {
  var SHARED = global.ProfileShared
  if (!SHARED) {
    console.error('[Profile] kubejs/startup_scripts/Profile_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')

  var CHAT_COLORS = SHARED.CHAT_COLORS
  var MODES = SHARED.MODES
  var COND_TYPES = SHARED.COND_TYPES
  var TITLE_COLOR_IDS = CHAT_COLORS.map(c => c.id).concat(SHARED.LEGACY_TITLE_COLORS)
  var COLOR_LABELS = { red: '빨강' }
  CHAT_COLORS.forEach(c => { COLOR_LABELS[c.id] = c.label })

  // 관리 화면이 열려 있을 때 서버가 보내는 갱신 데이터를 받는 콜백
  var manageRefresh = null

  function colorHex(colorId) {
    for (var i = 0; i < CHAT_COLORS.length; i++) {
      if (CHAT_COLORS[i].id === colorId) return CHAT_COLORS[i].hex
    }
    if (colorId === 'red') return 0xFF5555
    return 0xFFAA00
  }

  function toKoreanItemName(id) {
    var full = id.indexOf(':') >= 0 ? id : `minecraft:${id}`
    try {
      var st = Item.of(full)
      if (st && !st.isEmpty()) return String(st.getHoverName().getString())
    } catch (e) {}
    return id
  }

  function toKoreanEntityName(id) {
    var full = id.indexOf(':') >= 0 ? id : `minecraft:${id}`
    var key = `entity.${full.replace(':', '.')}`
    try {
      var tr = String(Text.translate(key).getString())
      if (tr && tr !== key) return tr
    } catch (e) {}
    return id
  }

  function formatCondText(mode, cond) {
    if (mode === 'free') return '기본 해금'
    if (mode === 'locked') return '관리자 지급'
    if (!cond || cond === 'none') return '조건 해금'
    var cp = cond.split('@')
    var t = cp[0]
    var v = cp[1] || ''
    var cnt = cp[2] || '1'
    if (t === 'mine_count') return `블록 ${v}개 채굴`
    if (t === 'mine_block') return `${toKoreanItemName(v)} ${cnt}개 채굴`
    if (t === 'kill_count') return `몬스터 ${v}마리 처치`
    if (t === 'kill_entity') return `${toKoreanEntityName(v)} ${cnt}마리 처치`
    if (t === 'has_item') return `${toKoreanItemName(v)} ${cnt}개 보유`
    if (t === 'place_block') return `${toKoreanItemName(v)} ${cnt}개 설치`
    if (t === 'use_item') return `${toKoreanItemName(v)} ${cnt}회 사용`
    if (t === 'reach_level') return `경험치 ${v}레벨 달성`
    if (t === 'visit_dim') {
      if (v.indexOf('nether') >= 0) return '네더 차원 방문'
      if (v.indexOf('end') >= 0) return '엔드 차원 방문'
      return `${v} 방문`
    }
    if (t === 'advancement') return `발전과제(${v}) 달성`
    if (t === 'death_count') return `${v}회 사망`
    if (t === 'play_minutes') return `플레이 ${v}분 달성`
    if (t === 'stat_walk_m') return `${v}m 걷기 달성`
    if (t === 'stat_jump') return `점프 ${v}회 달성`
    if (t === 'stat_fish') return `낚시 ${v}회 성공`
    if (t === 'stat_breed') return `동물 교배 ${v}회`
    if (t === 'stat_trade') return `주민 거래 ${v}회`
    if (t === 'stat_custom') return `통계(${v}) ${cnt} 달성`
    return cond
  }

  function drawBoxBorder(g, x, y, w, h, col) {
    var c = (col | 0)
    g.fill(x, y, x + w, y + 1, c)
    g.fill(x, y + h - 1, x + w, y + h, c)
    g.fill(x, y, x + 1, y + h, c)
    g.fill(x + w - 1, y, x + w, y + h, c)
  }

  // ══════════════════════════════════════════════
  // 스팀펑크(황동·브론즈·다크 아이언) 팔레트 — Life_Client_v6.js 와 같은 색
  // ══════════════════════════════════════════════
    var TH = {
    out: (0xFF2B3444 | 0),
    iron: (0xFFF3F5F9 | 0),
    brass: (0xFFBFC9D9 | 0),
    brassHi: (0xFFE8890C | 0),
    copper: (0xFFA9B5C8 | 0),
    copperDk: (0xFF8A96AA | 0),
    brassDeep: (0xFF8FA0B8 | 0),
    bronze: (0xFFC3CBD9 | 0),
    bodyTop: (0xFFFBFCFE | 0),
    bodyBot: (0xFFE9EEF5 | 0),
    panelTop: (0xFFFBFCFE | 0),
    panelBot: (0xFFE9EEF5 | 0),
    headerTop: (0xFF3B62A0 | 0),
    headerBot: (0xFF2A4B80 | 0),
    titleTop: (0xFFFFE7A8 | 0),
    titleBot: (0xFFF0B23C | 0),
    titleBorder: (0xFFA8761A | 0),
    titleText: (0xFF2A3550 | 0),
    frameOut: (0xFFE8B75A | 0),
    frameGap: (0xFF2B3444 | 0),
    frameIn: (0xFFC3CBD9 | 0),
    corner: (0xFFE8B75A | 0),
    cornerWarm: (0xFFC3CBD9 | 0),
    accent: (0xFF4BA6F7 | 0),
    accentHi: (0xFF7CC0FF | 0),
    accentDim: (0xFF9FB6D4 | 0),
    hi: (0x40FFFFFF | 0),
    hiSoft: (0x24FFFFFF | 0),
    shade: (0x33000000 | 0),
    text: (0xFF242C3A | 0),
    dim: (0xFF556080 | 0),
    faint: (0xFF616E86 | 0),
    gold: (0xFFC9760E | 0),
    goldSoft: (0xFFE08C1A | 0),
    headText: (0xFFFFFFFF | 0),
    headDim: (0xFFC9D6EA | 0),
    headGold: (0xFFFFE066 | 0),
    tabSelText: (0xFFFFFFFF | 0),
    btnPrimText: (0xFFFFFFFF | 0),
    btnDangerText: (0xFFFFFFFF | 0),
    card: (0xFFFBFCFE | 0),
    cardBot: (0xFFF0F4FA | 0),
    cardB: (0xFFBFC9D9 | 0),
    cardTop: (0xFFFDFEFF | 0),
    cardBorder: (0xFFBFC9D9 | 0),
    cardHov: (0xFFFFF9EF | 0),
    cardLock: (0xFFEDF1F7 | 0),
    cardLockB: (0xFFC3CBD9 | 0),
    cardSel: (0xFFFFF3DF | 0),
    cardSelBot: (0xFFFFE3BC | 0),
    cardSelB: (0xFFE8890C | 0),
    cardSelTop: (0xFFFFF3DF | 0),
    cardSelBorder: (0xFFE8890C | 0),
    tabTop: (0xFFFDFEFF | 0),
    tabBot: (0xFFE9EEF5 | 0),
    tabBorder: (0xFFA9B5C8 | 0),
    tabSelTop: (0xFFFFD79A | 0),
    tabSelBot: (0xFFF0A32E | 0),
    tabSelBorder: (0xFFC9760E | 0),
    slot: (0xFFD7DEEA | 0),
    slotHi: (0xFFFFFFFF | 0),
    btnTop: (0xFFFDFEFF | 0),
    btnBot: (0xFFDDE4EF | 0),
    btnBorder: (0xFFA9B5C8 | 0),
    btnOnTop: (0xFFBBDCFF | 0),
    btnOnBot: (0xFF6BB2F0 | 0),
    btnOnBorder: (0xFF2677CC | 0),
    btnOffTop: (0xFFF1F4F9 | 0),
    btnOffBot: (0xFFE4E9F1 | 0),
    btnOffBorder: (0xFFC7D0DE | 0),
    btn: (0xFFFDFEFF | 0),
    btnB: (0xFFA9B5C8 | 0),
    btnHov: (0xFFFFFFFF | 0),
    btnHovBot: (0xFFEFF5FE | 0),
    btnOn: (0xFFBBDCFF | 0),
    btnOnB: (0xFF2677CC | 0),
    btnOff: (0xFFF1F4F9 | 0),
    btnOffB: (0xFFC7D0DE | 0),
    pillFill: (0xFFFFFFFF | 0),
    pillBorder: (0xFFBFC9D9 | 0),
    pillText: (0xFF3A4659 | 0),
    div: (0xFFC7D0DE | 0),
    divGold: (0x66E8890C | 0),
    selBg: (0xFFE3F0FF | 0),
    selBorder: (0xFF4BA6F7 | 0),
    selText: (0xFF1B4C8A | 0),
    modalTop: (0xFFFBFCFE | 0),
    modalBot: (0xFFE9EEF5 | 0),
    rowTop: (0xFFFFFFFF | 0),
    rowBot: (0xFFF4F7FB | 0),
    barBg: (0xFFD7DEEA | 0),
    barEdge: (0xFFA9B5C8 | 0),
    barCopper: (0xFFE8890C | 0),
    barCopperHi: (0xFFFFB44A | 0),
    emerald: (0xFF3FBF7F | 0),
    emeraldDk: (0xFFDCF2E6 | 0),
    emeraldText: (0xFF1F7A4E | 0),
    nodeOff: (0xFFF2F5FA | 0),
    nodeOffB: (0xFFA9B5C8 | 0),
    nodeDone: (0xFFDCF2E6 | 0),
    nodeDoneB: (0xFF2E8F62 | 0),
    nodeOn: (0xFFFFE9B0 | 0),
    nodeOnB: (0xFFE8890C | 0),
    lineOff: (0xFFC7D0DE | 0),
    lineOn: (0xFF3FBF7F | 0),
    notice: (0xFFFFF6DC | 0),
    noticeB: (0xFFE8B75A | 0),
    noticeText: (0xFF8A5A00 | 0),
    scrollBg: (0xFFE3E8F0 | 0),
    scrollThumb: (0xFFBFC9D9 | 0),
    info: (0xFF1F7A4E | 0),
    warn: (0xFFB5730A | 0),
    danger: (0xFFC0392B | 0),
    dangerText: (0xFF9A2F22 | 0),
    hidden: (0xFF7A3FA8 | 0),
  }

  // ══════════════════════════════════════════════════════════════
  // 메이플스토리 텍스처 스킨 (SK)
  //   kubejs/assets/kubejs/textures/gui/maple_frame.png   (512x512)
  //   kubejs/assets/kubejs/textures/gui/maple_widgets.png (512x512)
  //   · 텍스처가 없거나 읽지 못하면 skOn() 이 false → 모든 부품이 기존
  //     fill/fillGradient 그리기로 폴백한다 (게임이 깨지거나 화면이 비지 않는다)
  //   · blit 이 한 번이라도 실패하면 SK.ok=false 로 즉시 폴백한다
  // ══════════════════════════════════════════════════════════════
  var SK = { tried: false, ok: false, FR: null, WG: null, n: 0 }
  var SKU = {
    'arrow': [112, 250, 8, 8],
    'barFillBlue': [38, 222, 10, 10],
    'barFillGreen': [26, 222, 10, 10],
    'barFillOrange': [14, 222, 10, 10],
    'barHouse': [0, 222, 10, 10],
    'btnS_blue_disabled': [52, 105, 10, 10],
    'btnS_blue_hover': [13, 105, 10, 10],
    'btnS_blue_normal': [0, 105, 10, 10],
    'btnS_blue_pressed': [26, 105, 10, 10],
    'btnS_blue_selected': [39, 105, 10, 10],
    'btnS_primary_disabled': [52, 92, 10, 10],
    'btnS_primary_hover': [13, 92, 10, 10],
    'btnS_primary_normal': [0, 92, 10, 10],
    'btnS_primary_pressed': [26, 92, 10, 10],
    'btnS_primary_selected': [39, 92, 10, 10],
    'btnS_red_disabled': [52, 131, 10, 10],
    'btnS_red_hover': [13, 131, 10, 10],
    'btnS_red_normal': [0, 131, 10, 10],
    'btnS_red_pressed': [26, 131, 10, 10],
    'btnS_red_selected': [39, 131, 10, 10],
    'btnS_silver_disabled': [52, 118, 10, 10],
    'btnS_silver_hover': [13, 118, 10, 10],
    'btnS_silver_normal': [0, 118, 10, 10],
    'btnS_silver_pressed': [26, 118, 10, 10],
    'btnS_silver_selected': [39, 118, 10, 10],
    'btn_blue_disabled': [88, 22, 18, 18],
    'btn_blue_hover': [22, 22, 18, 18],
    'btn_blue_normal': [0, 22, 18, 18],
    'btn_blue_pressed': [44, 22, 18, 18],
    'btn_blue_selected': [66, 22, 18, 18],
    'btn_primary_disabled': [88, 0, 18, 18],
    'btn_primary_hover': [22, 0, 18, 18],
    'btn_primary_normal': [0, 0, 18, 18],
    'btn_primary_pressed': [44, 0, 18, 18],
    'btn_primary_selected': [66, 0, 18, 18],
    'btn_red_disabled': [88, 66, 18, 18],
    'btn_red_hover': [22, 66, 18, 18],
    'btn_red_normal': [0, 66, 18, 18],
    'btn_red_pressed': [44, 66, 18, 18],
    'btn_red_selected': [66, 66, 18, 18],
    'btn_silver_disabled': [88, 44, 18, 18],
    'btn_silver_hover': [22, 44, 18, 18],
    'btn_silver_normal': [0, 44, 18, 18],
    'btn_silver_pressed': [44, 44, 18, 18],
    'btn_silver_selected': [66, 44, 18, 18],
    'capsule': [54, 222, 20, 16],
    'capsule_caps': [0, 0, 6, 0],
    'check': [100, 250, 8, 8],
    'close0': [106, 222, 16, 16],
    'close1': [124, 222, 16, 16],
    'dial': [96, 0, 96, 96],
    'diamond': [272, 0, 12, 12],
    'frameHeavy': [0, 0, 32, 32],
    'frameMini': [72, 0, 14, 14],
    'frameSoft': [40, 0, 24, 24],
    'gauge': [200, 0, 64, 64],
    'leaf': [292, 0, 24, 24],
    'node_done': [60, 250, 26, 26],
    'node_off': [0, 250, 26, 26],
    'node_on': [30, 250, 26, 26],
    'paper': [0, 216, 96, 64],
    'paper2': [100, 216, 64, 64],
    'plate': [0, 192, 48, 16],
    'plate_caps': [0, 0, 8, 0],
    'ribbon': [0, 166, 72, 20],
    'ribbon_caps': [0, 0, 16, 0],
    'row_hover': [20, 200, 16, 16],
    'row_normal': [0, 200, 16, 16],
    'row_selected': [40, 200, 16, 16],
    'scrollThumb': [92, 222, 8, 14],
    'scrollTrack': [80, 222, 8, 24],
    'slot_hover': [21, 178, 18, 18],
    'slot_locked': [63, 178, 18, 18],
    'slot_normal': [0, 178, 18, 18],
    'slot_selected': [42, 178, 18, 18],
    'tab_disabled': [96, 146, 28, 28],
    'tab_hover': [32, 146, 28, 28],
    'tab_normal': [0, 146, 28, 28],
    'tab_selected': [64, 146, 28, 28],
    'titleBar': [0, 40, 72, 26],
    'titleBar_caps': [0, 0, 12, 0],
    'winBot': [0, 148, 72, 12],
    'winBot_caps': [0, 0, 12, 0],
    'winSideL': [0, 110, 16, 32],
    'winSideR': [18, 110, 16, 32],
    'winTop': [0, 72, 72, 30],
    'winTop_caps': [0, 0, 12, 0]
  }

  function skRl(ns, path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath(ns, path) } catch (e1) {}
      try { return RL.parse(ns + ':' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function skInit() {
    if (SK.tried) return SK.ok
    SK.tried = true
    try {
      var fr = skRl('kubejs', 'textures/gui/maple_frame.png')
      var wg = skRl('kubejs', 'textures/gui/maple_widgets.png')
      if (!fr || !wg) return false
      var mci = Java.loadClass('net.minecraft.client.Minecraft').getInstance()
      var rm = mci.getResourceManager()
      if (!rm) return false
      var hasFr = rm.getResource(fr)
      var hasWg = rm.getResource(wg)
      var okFr = !!(hasFr && (typeof hasFr.isPresent === 'function' ? hasFr.isPresent() : true))
      var okWg = !!(hasWg && (typeof hasWg.isPresent === 'function' ? hasWg.isPresent() : true))
      if (!okFr || !okWg) return false
      SK.FR = fr
      SK.WG = wg
      SK.ok = true
      return true
    } catch (e) {
      SK.ok = false
      return false
    }
  }

  function skOn() {
    if (!SK.tried) skInit()
    return SK.ok
  }

  // 텍스처 한 조각(sw x sh)을 (dx,dy) 에 dw x dh 로 그린다 (UV 는 512 기준 픽셀)
  function skBlit(g, rl, dx, dy, dw, dh, sx, sy, sw, sh) {
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, sx, sy, sw, sh, 512, 512)
      SK.n++
      return true
    } catch (e1) {
      try {
        if (dw === sw && dh === sh) {
          g.blit(rl, dx, dy, sx, sy, dw, dh)
          SK.n++
          return true
        }
      } catch (e2) {}
      SK.ok = false
      console.error('[Profile] 텍스처 blit 실패 → 기존 그리기로 전환: ' + e1)
      return false
    }
  }

  // 9조각 — reg:[bx,by,bw,bh], c=모서리, e=변
  function skNine(g, rl, x, y, w, h, reg, c, e) {
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (!reg) return false
    var bx = reg[0], by = reg[1]
    if (w < 2 * c + 1 || h < 2 * c + 1) {
      return skBlit(g, rl, x, y, w, h, bx, by, 2 * c + e, 2 * c + e)
    }
    var mw = w - 2 * c, mh = h - 2 * c
    if (!skBlit(g, rl, x, y, c, c, bx, by, c, c)) return false
    if (!skBlit(g, rl, x + w - c, y, c, c, bx + c + e, by, c, c)) return false
    if (!skBlit(g, rl, x, y + h - c, c, c, bx, by + c + e, c, c)) return false
    if (!skBlit(g, rl, x + w - c, y + h - c, c, c, bx + c + e, by + c + e, c, c)) return false
    if (!skBlit(g, rl, x + c, y, mw, c, bx + c, by, e, c)) return false
    if (!skBlit(g, rl, x + c, y + h - c, mw, c, bx + c, by + c + e, e, c)) return false
    if (!skBlit(g, rl, x, y + c, c, mh, bx, by + c, c, e)) return false
    if (!skBlit(g, rl, x + w - c, y + c, c, mh, bx + c + e, by + c, c, e)) return false
    if (!skBlit(g, rl, x + c, y + c, mw, mh, bx + c, by + c, e, e)) return false
    return true
  }

  // 가로 3조각 (좌우 캡 고정 · 가운데 늘림)
  function skThree(g, rl, x, y, w, h, reg, cap) {
    if (!reg) return false
    var bx = reg[0], by = reg[1], bw = reg[2], bh = reg[3]
    w = Math.round(w); h = Math.round(h)
    if (w < 2 * cap + 1) return skBlit(g, rl, x, y, w, h, bx, by, bw, bh)
    if (!skBlit(g, rl, x, y, cap, h, bx, by, cap, bh)) return false
    if (!skBlit(g, rl, x + w - cap, y, cap, h, bx + bw - cap, by, cap, bh)) return false
    if (!skBlit(g, rl, x + cap, y, w - 2 * cap, h, bx + cap, by, bw - 2 * cap, bh)) return false
    return true
  }

  // 1:1 타일로 영역 채우기 (늘리지 않아 결이 뭉개지지 않는다)
  function skTile(g, rl, x, y, w, h, reg) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], tw = reg[2], th = reg[3]
    var yy = 0
    while (yy < h) {
      var ch = Math.min(th, h - yy)
      var xx = 0
      while (xx < w) {
        var cw = Math.min(tw, w - xx)
        if (!skBlit(g, rl, x + xx, y + yy, cw, ch, sx, sy, cw, ch)) return false
        xx += cw
      }
      yy += ch
    }
    return true
  }

  // 세로 띠 (16px 폭 스프라이트의 왼쪽 w 만 사용)
  function skSideBand(g, x, y, w, h, reg) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], th = reg[3]
    var yy = 0
    while (yy < h) {
      var ch = Math.min(th, h - yy)
      if (!skBlit(g, SK.FR, x, y + yy, w, ch, sx, sy, w, ch)) return false
      yy += ch
    }
    return true
  }

  // 예전 톱니바퀴 장식 — 메이플 테마에서는 쓰지 않는다 (호출부 유지용)
  function skGears(g, x, y, w, h) {
    return true
  }

  // ── 메인 패널: 크림 창 + 네이비 타이틀 바 ─────────────────────
  function skPanel(g, x, y, w, h, header) {
    if (!skOn()) return false
    try {
      g.fill(x - 2, y + 3, x + w + 2, y + h + 4, (0x33000000 | 0))
      g.fill(x - 1, y + 2, x + w + 1, y + h + 2, (0x22000000 | 0))
    } catch (e0) {}
    if (!skNine(g, SK.FR, x, y, w, h, SKU.frameHeavy, 10, 12)) return false
    if (!skTile(g, SK.FR, x + 10, y + 10, w - 20, h - 20, SKU.paper)) return false
    if (header) {
      if (!skThree(g, SK.FR, x + 4, y + 4, w - 8, 26, SKU.titleBar, 12)) return false
    }
    return true
  }

  // ── 네이비 타이틀 바 ─────────────────────────────────────────
  function skHeader(g, x, y, w, h) {
    if (!skOn()) return false
    var hh = h || 26
    if (hh > 26) hh = 26
    return skThree(g, SK.FR, x, y, w, hh, SKU.titleBar, 12)
  }

  // ── 골드 리본 명판 (제목) ────────────────────────────────────
  function skRibbon(g, x, y, w) {
    if (!skOn()) return false
    var ww = Math.max(24, Math.round(w))
    return skThree(g, SK.FR, x - 1, y - 3, ww, 20, SKU.ribbon, 16)
  }

  // ── 확장 인벤토리 창 (바닐라 176x166 바깥을 감싸는 여백) ──────
  function skWindow(g, x, y, w, h, side, top, bot) {
    if (!skOn()) return false
    // 그림자는 창 '바깥'에만 — 안쪽(바닐라 176x166 슬롯판)은 절대 덮지 않는다
    try {
      g.fill(x - 2, y - 2, x + w + 2, y, (0x40000000 | 0))
      g.fill(x - 2, y + h, x + w + 2, y + h + 4, (0x40000000 | 0))
      g.fill(x - 2, y, x, y + h, (0x30000000 | 0))
      g.fill(x + w, y, x + w + 2, y + h, (0x30000000 | 0))
    } catch (e0) {}
    if (!skThree(g, SK.FR, x, y, w, top, SKU.winTop, 12)) return false
    if (!skThree(g, SK.FR, x, y + h - bot, w, bot, SKU.winBot, 12)) return false
    if (!skSideBand(g, x, y + top, side, h - top - bot, SKU.winSideL)) return false
    if (!skSideBand(g, x + w - side, y + top, side, h - top - bot, SKU.winSideR)) return false
    return true
  }

  // ── 버튼 (kind: primary / blue / silver / red) ───────────────
  function skButton(g, x, y, w, h, active, selected, hovered, tone, kind) {
    if (!skOn()) return false
    var st = !active ? 'disabled' : (selected ? 'selected' : (hovered ? 'hover' : 'normal'))
    var k = kind || 'silver'
    if (!active) k = 'silver'
    else if (selected && k === 'silver') k = 'blue'
    var small = (h <= 12)
    var pre = small ? 'btnS_' : 'btn_'
    var reg = SKU[pre + k + '_' + st] || SKU[pre + 'silver_' + st]
    var c = small ? 3 : 5
    var e = small ? 4 : 8
    return skNine(g, SK.WG, x, y, w, h, reg, c, e)
  }

  // ── 사이드 탭 (북마크) ──────────────────────────────────────
  function skTab(g, x, y, w, h, selected, hovered) {
    if (!skOn()) return false
    var st = selected ? 'selected' : (hovered ? 'hover' : 'normal')
    return skNine(g, SK.WG, x, y, w, h, SKU['tab_' + st], 8, 12)
  }

  // ── 슬롯 (아이템 칸) ────────────────────────────────────────
  function skSlot(g, x, y, w, h, state) {
    if (!skOn()) return false
    var st = 'normal'
    if (state === 'hover') st = 'hover'
    else if (state === 'selected' || state === 'sel') st = 'selected'
    else if (state === 'locked') st = 'locked'
    return skNine(g, SK.WG, x, y, w, h, SKU['slot_' + st], 5, 8)
  }

  // ── 리스트 행 ───────────────────────────────────────────────
  function skRow(g, x, y, w, h, state) {
    if (!skOn()) return false
    var st = state === 'selected' ? 'selected' : (state === 'hover' ? 'hover' : 'normal')
    return skNine(g, SK.WG, x, y, w, h, SKU['row_' + st], 4, 8)
  }

  // ── 카드 (흰 카드 + 얇은 테) ────────────────────────────────
  function skCard(g, x, y, w, h, state, skin) {
    if (!skOn()) return false
    if (!skNine(g, SK.FR, x, y, w, h, SKU.frameMini, 4, 6)) return false
    if (!skTile(g, SK.FR, x + 4, y + 4, w - 8, h - 8, SKU.paper2)) return false
    if (state === 'selected') {
      try {
        g.fill(x, y, x + w, y + 1, (0xFFE8890C | 0))
        g.fill(x, y + h - 1, x + w, y + h, (0xFFC9760E | 0))
        g.fill(x, y, x + 1, y + h, (0xFFE8890C | 0))
        g.fill(x + w - 1, y, x + w, y + h, (0xFFC9760E | 0))
      } catch (e1) {}
    } else if (state === 'hover') {
      try {
        g.fill(x, y, x + w, y + 1, (0xFF4BA6F7 | 0))
        g.fill(x, y, x + 1, y + h, (0xFF4BA6F7 | 0))
        g.fill(x + w - 1, y, x + w, y + h, (0xFF2677CC | 0))
        g.fill(x, y + h - 1, x + w, y + h, (0xFF2677CC | 0))
      } catch (e2) {}
    } else if (state === 'locked') {
      try { g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x40A9B5C8 | 0)) } catch (eL) {}
    }
    return true
  }

  // ── 게이지 바 kind: 0=오렌지, 1=코랄, 2=에메랄드 ─────────────
  function skBar(g, x, y, w, h, pct, kind) {
    if (!skOn()) return false
    if (!skNine(g, SK.WG, x, y, w, h, SKU.barHouse, 3, 4)) return false
    var p = Number(pct)
    if (isNaN(p)) p = 0
    if (p < 0) p = 0
    if (p > 100) p = 100
    var iw = w - 4
    var fw = Math.floor(iw * p / 100)
    if (h < 11) {
      // 얇은 바 — 캡슐이 뭉개지지 않게 단색 + 흰 윗선으로 그린다
      try {
        g.fill(x, y, x + w, y + h, (0xFFD7DEEA | 0))
        g.fill(x, y, x + w, y + 1, (0xFFA9B5C8 | 0))
        g.fill(x, y + h - 1, x + w, y + h, (0xFFFFFFFF | 0))
      } catch (e0) {}
      if (fw <= 0) return true
      var col0 = (kind === 2) ? (0xFF3FBF7F | 0) : ((kind === 1) ? (0xFFD9534F | 0) : (0xFFE8890C | 0))
      try {
        g.fill(x + 1, y + 1, x + 1 + fw, y + h - 1, col0)
        g.fill(x + 1, y + 1, x + 1 + fw, y + 2, (0x60FFFFFF | 0))
      } catch (e1) {}
      return true
    }
    if (fw <= 0) return true
    var reg = (kind === 2) ? SKU.barFillGreen : ((kind === 1) ? SKU.barFillRed : SKU.barFillOrange)
    if (h >= 11) return skThree(g, SK.WG, x + 2, y + 2, fw, h - 5, reg, 3)
    // 얇은 바 — 캡슐이 뭉개지지 않게 단색으로
    var col = (kind === 2) ? (0xFF3FBF7F | 0) : ((kind === 1) ? (0xFFD9534F | 0) : (0xFFE8890C | 0))
    try {
      g.fill(x + 2, y + 1, x + 2 + fw, y + h - 1, col)
      g.fill(x + 2, y + 1, x + 2 + fw, y + 2, (0x60FFFFFF | 0))
    } catch (e) {}
    return true
  }

  // ── 캡슐(알약) 판 ───────────────────────────────────────────
  function skCapsule(g, x, y, w, h) {
    if (!skOn()) return false
    return skThree(g, SK.WG, x, y, w, h, SKU.capsule, 6)
  }

  // ── 닫기 버튼 ───────────────────────────────────────────────
  function skClose(g, x, y, hovered, size) {
    if (!skOn()) return false
    var s = size || 16
    var reg = hovered ? SKU.close1 : SKU.close0
    return skBlit(g, SK.WG, x, y, s, s, reg[0], reg[1], 16, 16)
  }

  // ── 스크롤바 ────────────────────────────────────────────────
  function skScroll(g, x, y, h, scroll, maxScroll, w) {
    if (!skOn()) return false
    var ww = w || 6
    if (!skTile(g, SK.WG, x, y, ww, h, SKU.scrollTrack)) return false
    var thumbH = Math.max(14, Math.min(h, Math.floor(h * h / (h + Math.max(1, maxScroll)))))
    var travel = h - thumbH
    if (travel < 1) travel = 1
    var t = 0
    if (maxScroll > 0) t = Math.max(0, Math.min(1, Number(scroll) / Number(maxScroll)))
    return skBlit(g, SK.WG, x, y + Math.round(travel * t), ww, thumbH, SKU.scrollThumb[0], SKU.scrollThumb[1], 8, 14)
  }

  // ── 툴팁 배경 ───────────────────────────────────────────────
  function skTooltipBg(g, x, y, w, h) {
    if (!skOn()) return false
    try { g.fill(x + 1, y + 2, x + w + 1, y + h + 2, (0x38000000 | 0)) } catch (e0) {}
    if (!skNine(g, SK.FR, x, y, w, h, SKU.frameMini, 4, 6)) return false
    if (!skTile(g, SK.FR, x + 4, y + 4, w - 8, h - 8, SKU.paper)) return false
    return true
  }

  // ── 모달 틀 ─────────────────────────────────────────────────
  function skModal(g, x, y, w, h) {
    if (!skOn()) return false
    try {
      g.fill(x - 2, y + 3, x + w + 2, y + h + 4, (0x44000000 | 0))
    } catch (e0) {}
    if (!skNine(g, SK.FR, x, y, w, h, SKU.frameSoft, 8, 8)) return false
    if (!skTile(g, SK.FR, x + 8, y + 8, w - 16, h - 16, SKU.paper)) return false
    return true
  }

  // ── 생활 링 중앙 다이얼 ─────────────────────────────────────
  function skDial(g, cx, cy) {
    if (!skOn()) return false
    return skBlit(g, SK.FR, cx - 48, cy - 48, 96, 96, SKU.dial[0], SKU.dial[1], 96, 96)
  }

  // ── 단계 노드 (생활 링) ─────────────────────────────────────
  function skNode(g, cx, cy, on, done) {
    if (!skOn()) return false
    var reg = on ? SKU.node_on : (done ? SKU.node_done : SKU.node_off)
    return skBlit(g, SK.WG, cx - 13, cy - 13, 26, 26, reg[0], reg[1], 26, 26)
  }

  // ── 색을 살짝 입힌 상자 (알림·주의 박스) ─────────────────────
  function skBox(g, x, y, w, h, tint) {
    if (!skOn()) return false
    if (!skNine(g, SK.FR, x, y, w, h, SKU.frameMini, 4, 6)) return false
    if (!skTile(g, SK.FR, x + 4, y + 4, w - 8, h - 8, SKU.paper2)) return false
    try {
      if (tint) g.fill(x + 2, y + 2, x + w - 2, y + h - 2, ((((tint | 0) & 0x00FFFFFF) | 0x55000000) | 0))
    } catch (e) {}
    try {
      g.fill(x + 2, y, x + w - 2, y + 1, (0xFFE8B75A | 0))
      g.fill(x + 2, y + h - 1, x + w - 2, y + h, (0xFFC99A3A | 0))
    } catch (e2) {}
    return true
  }

  // ── 작은 원형 게이지 ────────────────────────────────────────
  function skGauge(g, x, y, size) {
    if (!skOn()) return false
    var s = size || 64
    return skBlit(g, SK.FR, x, y, s, s, SKU.gauge[0], SKU.gauge[1], 64, 64)
  }

  // fillGradient(x1,y1,x2,y2,위색,아래색) — 모드에서 못 쓰면 단색으로 대체한다
  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(x | 0, y | 0, (x + w) | 0, (y + h) | 0, topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error('[Profile] fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    g.fill(x, y, x + w, y + h, topCol)
  }

  // ══ 스팀펑크 장식 — 리벳 · 모서리 ㄱ자 못 ══════
  function fillCircle(g, cx, cy, r, col, step) {
    var st = step || 1
    if (r <= 0) return
    for (var dy = -r; dy <= r; dy += st) {
      var dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
      g.fill(cx - dx, cy + dy, cx + dx + 1, cy + dy + st, (col | 0))
    }
  }

  function drawRivet(g, cx, cy) {
    fillCircle(g, cx, cy, 3, (0xFFFFF6DC | 0), 1)
    fillCircle(g, cx, cy, 2, TH.brass, 1)
    g.fill(cx - 1, cy - 1, cx, cy, (0xC0FFFFFF | 0))
  }

  function drawRivets(g, x, y, w, h, inset) {
    var i = inset || 5
    drawRivet(g, x + i, y + i)
    drawRivet(g, x + w - i - 1, y + i)
    drawRivet(g, x + i, y + h - i - 1)
    drawRivet(g, x + w - i - 1, y + h - i - 1)
  }

  function drawCornerTicks(g, x, y, w, h, col, len) {
    var c = (col | 0)
    var L = len || 3
    g.fill(x, y, x + L, y + 1, c)
    g.fill(x, y, x + 1, y + L, c)
    g.fill(x + w - L, y, x + w, y + 1, c)
    g.fill(x + w - 1, y, x + w, y + L, c)
    g.fill(x, y + h - 1, x + L, y + h, c)
    g.fill(x, y + h - L, x + 1, y + h, c)
    g.fill(x + w - L, y + h - 1, x + w, y + h, c)
    g.fill(x + w - 1, y + h - L, x + w, y + h, c)
  }

  // 패널 — 철제 모서리 → 황동 → 구리 → 아이언 홈 4겹 테두리 + 브론즈 헤더 띠 + 네 귀퉁이 리벳
  function drawRpgPanel(g, x, y, w, h) {
    // 텍스처 스킨 (없으면 아래 기존 그리기로)
    if (skPanel(g, x, y, w, h, true)) return
    g.fill(x - 3, y - 2, x + w + 3, y + h + 5, (0x402B3444 | 0))
    g.fill(x - 2, y - 1, x + w + 2, y + h + 3, (0x3C000000 | 0))
    g.fill(x, y, x + w, y + h, TH.out)
    g.fill(x + 1, y + 1, x + w - 1, y + h - 1, TH.brass)
    g.fill(x + 2, y + 2, x + w - 2, y + h - 2, TH.copper)
    g.fill(x + 3, y + 3, x + w - 3, y + h - 3, TH.iron)
    vgrad(g, x + 4, y + 4, w - 8, h - 8, TH.bodyTop, TH.bodyBot)
    g.fill(x + 4, y + 4, x + w - 4, y + 5, TH.hi)
    g.fill(x + 4, y + h - 5, x + w - 4, y + h - 4, TH.shade)
    // 헤더 띠 (브론즈 판)
    vgrad(g, x + 4, y + 4, w - 8, 22, TH.headerTop, TH.headerBot)
    g.fill(x + 4, y + 26, x + w - 4, y + 27, TH.copper)
    g.fill(x + 4, y + 27, x + w - 4, y + 28, TH.brass)
    drawRivets(g, x, y, w, h, 5)
  }

  // 황동 명판 리본 (제목) — 양 끝 리벳
  function drawRibbonTitle(g, font, x, y, text) {
    var tw = font.width(text) + 22
    if (!skRibbon(g, x, y, tw)) {
      g.fill(x + 1, y + 2, x + tw + 1, y + 16, (0x3A000000 | 0))
      vgrad(g, x, y, tw, 14, TH.titleTop, TH.titleBot)
      drawBoxBorder(g, x, y, tw, 14, TH.brass)
      g.fill(x + 1, y + 1, x + tw - 1, y + 2, (0x60FFFFFF | 0))
      g.fill(x, y + 13, x + tw, y + 14, (0x38000000 | 0))
      drawRivet(g, x + 4, y + 7)
      drawRivet(g, x + tw - 5, y + 7)
    }
    g.drawString(font, text, x + 11, y + 3, TH.text)
  }

  // 글자가 칸을 넘치면 잘라서 ".." 로 표시 (한글은 폭이 넓어서 필요)
  function fitText(font, text, maxW) {
    text = String(text)
    try {
      if (font.width(text) <= maxW) return text
      var cut = String(font.plainSubstrByWidth(text, Math.max(0, maxW - font.width('..'))))
      return cut + '..'
    } catch (e) {
      return text.length > 6 ? text.substring(0, 5) + '..' : text
    }
  }

  // 청동 버튼 — 베벨 + 황동 테두리. selected = 빛 받는 황동, tone 색은 그대로 살린다
  function lightSafe(col) {
    var c = col | 0
    var r = (c >> 16) & 0xFF, gg = (c >> 8) & 0xFF, b = c & 0xFF
    var L = (0.299 * r + 0.587 * gg + 0.114 * b) / 255
    if (L <= 0.60) return c
    var f = 0.42
    return (((c & 0xFF000000) | ((Math.round(r * f) & 0xFF) << 16) | ((Math.round(gg * f) & 0xFF) << 8) | (Math.round(b * f) & 0xFF)) | 0)
  }

  // 버튼 톤 판별 — 주 동작은 오렌지, 삭제는 코랄, 선택된 필터는 블루
  function btnKind(label, tone, selected, active) {
    if (!active) return 'silver'
    var s = String(label === undefined || label === null ? '' : label)
    if (!tone && /구매|결제|저장|적용|등록|추가|넣기|사용|확인|판매|충전|입찰|보내기|열기/.test(s)) return 'primary'
    if (selected) return 'blue'
    if (tone) return 'silver'
    if (/삭제|빼기|비우기|초기화|거절|버리기|내리기/.test(s)) return 'red'
    return 'silver'
  }

  function drawRpgButton(g, font, x, y, w, h, label, active, selected, hovered, color) {
    var kind = btnKind(label, null, selected, active)
    var top = TH.btn
    var bot = TH.btnBot
    var border = TH.btnB
    var textCol = (0xFF242C3A | 0)
    if (!active) {
      top = TH.btnOff
      bot = TH.btnOffBot
      border = TH.btnOffB
      textCol = (0xFF66738A | 0)
    } else if (selected) {
      top = TH.btnOn
      bot = TH.btnOnBot
      border = TH.btnOnB
      textCol = (color || TH.goldSoft) | 0
    } else if (hovered) {
      top = TH.btnHov
      bot = TH.btnHovBot
      border = TH.brassHi
      textCol = (color || TH.gold) | 0
    } else if (color) {
      textCol = (color | 0)
    }
    if (active && (selected || kind === 'primary' || kind === 'red')) textCol = TH.btnPrimText
    if (!skButton(g, x, y, w, h, active, selected, hovered, null, kind)) {
      g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x34000000 | 0))
      vgrad(g, x, y, w, h, top, bot)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, active ? TH.hiSoft : (0x14E8890C | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x38000000 | 0))
      drawBoxBorder(g, x, y, w, h, border)
    }
    g.drawCenteredString(font, fitText(font, label, w - 4), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), textCol)
  }

  // 인벤토리식 사이드 탭 — 선택 시 왼쪽 황동 띠 + 리벳 + 안쪽 발광
  function drawSideTab(g, font, x, y, w, h, label, itemId, selected, hovered) {
    if (skTab(g, x, y, w, h, selected, hovered)) {
      try {
        g.renderItem(Item.of(itemId), x + Math.floor((w - 16) / 2), y + 4)
      } catch (e) {}
      g.drawCenteredString(font, label, x + Math.floor(w / 2), y + 23, selected ? TH.tabSelText : (hovered ? TH.text : TH.dim))
      return
    }
    if (selected) {
      vgrad(g, x, y, w, h, TH.cardSel, TH.cardSelBot)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, TH.hi)
      g.fill(x + 1, y + 2, x + 3, y + h - 2, TH.brass)
      g.fill(x + 3, y + 2, x + 4, y + h - 2, (0x40E8890C | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x30000000 | 0))
      drawBoxBorder(g, x, y, w, h, TH.cardSelB)
      var gx2 = x + Math.floor(w / 2)
      var gy2 = y + 12
      g.fill(gx2 - 11, gy2 - 10, gx2 + 11, gy2 + 10, (0x14E8890C | 0))
      g.fill(gx2 - 7, gy2 - 7, gx2 + 7, gy2 + 7, (0x22E8890C | 0))
    } else {
      vgrad(g, x, y, w, h, hovered ? TH.cardHov : TH.card, hovered ? (0xFFF1F5FA | 0) : TH.cardBot)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, hovered ? TH.hi : (0x28E8BE68 | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x30000000 | 0))
      drawBoxBorder(g, x, y, w, h, hovered ? TH.brass : TH.cardB)
    }
    drawRivet(g, x + w - 5, y + 4)
    drawCornerTicks(g, x + 2, y + h - 6, 6, 4, selected ? TH.brassHi : TH.copperDk, 3)
    try {
      g.renderItem(Item.of(itemId), x + Math.floor((w - 16) / 2), y + 4)
    } catch (e) {}
    g.drawCenteredString(font, label, x + Math.floor(w / 2), y + 23, selected ? TH.gold : (hovered ? TH.text : TH.dim))
  }

  // 황동 테두리 툴팁
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = font.width(lines[i].text)
      if (w > maxW) maxW = w
    }
    var tw = maxW + 14
    var th = lines.length * 11 + 8
    var tx = mx + 10
    var ty = my - 6
    if (tx + tw > sw - 4) tx = mx - tw - 8
    if (ty + th > sh - 4) ty = sh - th - 4
    if (ty < 4) ty = 4
    g.pose().pushPose()
    g.pose().translate(0, 0, 400)
    if (!skTooltipBg(g, tx - 1, ty - 1, tw + 2, th + 2)) {
      g.fill(tx - 1, ty - 1, tx + tw + 1, ty + th + 1, (0xF52B3444 | 0))
      g.fill(tx, ty, tx + tw, ty + th, TH.brass)
      g.fill(tx + 1, ty + 1, tx + tw - 1, ty + th - 1, TH.iron)
      g.fill(tx + 2, ty + 2, tx + tw - 2, ty + th - 2, (0xFFF3F5F9 | 0))
      g.fill(tx + 2, ty + 2, tx + tw - 2, ty + 3, (0x30E8890C | 0))
    }
    for (var j = 0; j < lines.length; j++) {
      g.drawString(font, lines[j].text, tx + 7, ty + 5 + j * 11, (lines[j].color | 0))
    }
    g.pose().popPose()
  }

  // 황동 스크롤바 (아이언 홈 위 청동 손잡이)
  function drawScrollbar(g, x, y, h, scroll, maxScroll) {
    if (maxScroll <= 0) return
    if (skScroll(g, x, y, h, scroll, maxScroll, 4)) return
    g.fill(x, y, x + 4, y + h, TH.scrollBg)
    drawBoxBorder(g, x, y, 4, h, (0xFFFFF3DF | 0))
    var thumbH = Math.max(16, Math.floor(h * h / (h + maxScroll)))
    var thumbY = y + Math.floor((h - thumbH) * scroll / maxScroll)
    vgrad(g, x + 1, thumbY + 1, 2, thumbH - 2, TH.brassHi, TH.scrollThumb)
    g.fill(x + 1, thumbY + 1, x + 3, thumbY + 2, (0x80FFFFFF | 0))
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx <= x + w && my >= y && my <= y + h
  }

  // ═══════════════════════════════════════════════
  // 1) /프로필  — 유저용 화면 (칭호 선택 + 닉네임·색상)
  // ═══════════════════════════════════════════════
  NetworkEvents.dataReceived('profile:open', event => {
    var mc = McMinecraft.getInstance()
    var selectedTitle = String(event.data.getString('title') || '없음')
    var currentNick = String(event.data.getString('nickname') || '')
    var selectedChatColor = String(event.data.getString('chatColor') || 'white')
    var selectedNickColor = String(event.data.getString('nickColor') || 'white')
    var selectedTitleColor = String(event.data.getString('titleColor') || '')   // '' = 칭호 자체 색(유저가 색을 고르기 전)
    var nickCdAtOpen = event.data.getInt('nickCd')
    var openedAt = Date.now()

    var rawTitles = event.data.getList('titles', 8)
    var titles = []
    var tParts
    for (var i = 0; i < rawTitles.size(); i++) {
      tParts = String(rawTitles.getString(i)).split('|')
      titles.push({
        name: tParts[0] || '없음',
        color: tParts[1] || 'gold',
        mode: tParts[2] || 'free',
        cond: tParts[3] || 'none',
        unlocked: tParts[4] === '1',
        progress: tParts[5] || '',
        icon: tParts[6] || '',
        desc: tParts[7] || '',
        hidden: tParts[8] === '1'
      })
    }

    var activeTab = 'titles'
    var titleScroll = 0
    var titleMaxScroll = 0
    var titleFilter = 'all'   // all | owned | locked
    var nickBox = null
    var clickAreas = []

    function effTitleColor() {
      if (selectedTitleColor) return selectedTitleColor
      var to = titles.find(t => t.name === selectedTitle)
      return to ? to.color : 'gold'
    }

    function openProfileScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          var pw = 336
          var px = Math.floor((this.width - pw) / 2)
          var py = Math.floor((this.height - 216) / 2)

          nickBox = new McEditBox(this.font, px + 72, py + 46, 160, 16, Text.of('닉네임'))
          nickBox.setMaxLength(16)
          nickBox.setValue(currentNick)
          nickBox.visible = (activeTab === 'style')
          this.addRenderableWidget(nickBox)
        },

        renderBackground(g, mx, my, partialTick) {},

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          clickAreas.length = 0
          if (nickBox) currentNick = String(nickBox.getValue() || '')

          var pw = 336
          var ph = 216
          var px = Math.floor((this.width - pw) / 2)
          var py = Math.floor((this.height - ph) / 2)

          drawRpgPanel(g, px, py, pw, ph)
          drawRibbonTitle(g, this.font, px + 10, py + 6, '프로필')

          // 상단 미리보기: [칭호] 닉네임 : 안녕!
          var titlePart = (selectedTitle !== '없음' ? `[${selectedTitle}] ` : '')
          var nickPart = currentNick
          var colonPart = ' : '
          var chatPart = '안녕!'
          var totalW = this.font.width(titlePart) + this.font.width(nickPart) + this.font.width(colonPart) + this.font.width(chatPart)
          var curX = px + pw - 26 - totalW
          if (!skCapsule(g, curX - 6, py + 4, totalW + 12, 17)) {
            g.fill(curX - 6, py + 4, curX + totalW + 6, py + 21, TH.pillFill)
            drawBoxBorder(g, curX - 6, py + 4, curX + totalW + 6, py + 21, TH.pillBorder)
          }
          if (titlePart) {
            g.drawString(this.font, titlePart, curX, py + 9, lightSafe(colorHex(effTitleColor())))
            curX += this.font.width(titlePart)
          }
          g.drawString(this.font, nickPart, curX, py + 9, lightSafe(colorHex(selectedNickColor)))
          curX += this.font.width(nickPart)
          g.drawString(this.font, colonPart, curX, py + 9, (0xFF5C667A | 0))
          curX += this.font.width(colonPart)
          g.drawString(this.font, chatPart, curX, py + 9, lightSafe(colorHex(selectedChatColor)))

          var closeX = px + pw - 20
          var closeY = py + 6
          drawRpgButton(g, this.font, closeX, closeY, 14, 14, '✕', true, false, hit(mx, my, closeX, closeY, 14, 14), 0xFFC0392B)
          clickAreas.push({ x: closeX, y: closeY, w: 14, h: 14, fn: () => mc.setScreen(null) })

          var tabX = px + 10
          var t1Y = py + 34
          var t2Y = py + 74
          drawSideTab(g, this.font, tabX, t1Y, 48, 34, '칭호', 'minecraft:gold_ingot', activeTab === 'titles', hit(mx, my, tabX, t1Y, 48, 34))
          clickAreas.push({
            x: tabX, y: t1Y, w: 48, h: 34,
            fn: () => {
              activeTab = 'titles'
              if (nickBox) nickBox.visible = false
            }
          })

          drawSideTab(g, this.font, tabX, t2Y, 48, 34, '닉·채팅', 'minecraft:name_tag', activeTab === 'style', hit(mx, my, tabX, t2Y, 48, 34))
          clickAreas.push({
            x: tabX, y: t2Y, w: 48, h: 34,
            fn: () => {
              activeTab = 'style'
              if (nickBox) nickBox.visible = true
            }
          })

          var cx = px + 66
          var cy = py + 32
          g.fill(cx - 4, cy, cx - 3, py + ph - 10, (0xFFC3CBD9 | 0))

          var hoveredTooltip = null

          if (activeTab === 'titles') {
            g.drawString(this.font, '칭호 선택', cx + 2, cy + 2, (0xFF242C3A | 0))
            var filterLabel = titleFilter === 'all' ? '전체 보기' : (titleFilter === 'owned' ? '보유만' : '잠김만')
            drawRpgButton(g, this.font, cx + 190, cy - 1, 66, 13, filterLabel, true, titleFilter !== 'all', hit(mx, my, cx + 190, cy - 1, 66, 13))
            clickAreas.push({
              x: cx + 190, y: cy - 1, w: 66, h: 13,
              fn: () => {
                titleFilter = titleFilter === 'all' ? 'owned' : (titleFilter === 'owned' ? 'locked' : 'all')
                titleScroll = 0
              }
            })
            var shownTitles = titles.filter(t => titleFilter === 'all' || (titleFilter === 'owned' ? t.unlocked : !t.unlocked))

            var cardW = 59
            var cardH = 60
            var gapX = 4
            var gapY = 5
            var gridY = cy + 15
            var viewH = 136
            var totalRows = Math.ceil(shownTitles.length / 4)
            var contentH = totalRows * (cardH + gapY)
            titleMaxScroll = Math.max(0, contentH - viewH)
            if (titleScroll > titleMaxScroll) titleScroll = titleMaxScroll
            if (titleScroll < 0) titleScroll = 0

            if (shownTitles.length === 0) {
              g.drawString(this.font, '해당하는 칭호가 없어요.', cx + 6, gridY + 6, (0xFF616E86 | 0))
            }
            g.enableScissor(cx, gridY, cx + 258, gridY + viewH)
            shownTitles.forEach((t, idx) => {
              var col = idx % 4
              var row = Math.floor(idx / 4)
              var bx = cx + 2 + col * (cardW + gapX)
              var by = gridY + row * (cardH + gapY) - titleScroll
              if (by + cardH < gridY || by > gridY + viewH) return
              var isSel = (t.name === selectedTitle)
              var inView = (my >= gridY && my <= gridY + viewH)
              var isHov = inView && hit(mx, my, bx, by, cardW, cardH)

              // 카드 — 청동판 그라데이션 + 위쪽 빛 + 모서리 ㄱ자 못 (잠긴 칭호는 더 어두운 아이언)
              var bgTop = !t.unlocked ? TH.cardLock : (isSel ? TH.cardSel : (isHov ? TH.cardHov : TH.card))
              var bgBot = !t.unlocked ? (0xFFE4E9F1 | 0) : (isSel ? TH.cardSelBot : TH.cardBot)
              var bd = !t.unlocked ? TH.cardLockB : (isSel ? TH.cardSelB : (isHov ? TH.brass : TH.cardB))
              if (!skCard(g, bx, by, cardW, cardH,
                          isSel ? 'selected' : (!t.unlocked ? 'locked' : (isHov ? 'hover' : 'normal')),
                          t.unlocked ? 'leather' : 'iron')) {
                vgrad(g, bx, by, cardW, cardH, bgTop, bgBot)
                g.fill(bx + 1, by + 1, bx + cardW - 1, by + 2, t.unlocked ? TH.hi : (0x18E8BE68 | 0))
                g.fill(bx + 1, by + cardH - 2, bx + cardW - 1, by + cardH - 1, (0x30000000 | 0))
                drawBoxBorder(g, bx, by, cardW, cardH, bd)
                drawCornerTicks(g, bx + 2, by + 2, cardW - 4, cardH - 4, isSel ? TH.brassHi : (0x40E8890C | 0), 3)
              }

              var badge = !t.unlocked ? (t.hidden ? '비밀' : '잠김') : (isSel ? '착용중' : '보유')
              var badgeCol = !t.unlocked ? (t.hidden ? (0xFF7A3FA8 | 0) : (0xFF66738A | 0)) : (isSel ? (0xFFB5730A | 0) : (0xFF1F7A4E | 0))
              g.drawCenteredString(this.font, badge, bx + Math.floor(cardW / 2), by + 4, badgeCol)

              var iconId = !t.unlocked ? (t.hidden ? 'minecraft:ender_eye' : 'minecraft:iron_bars') : (t.icon ? t.icon : (t.name === '없음' ? 'minecraft:barrier' : 'minecraft:enchanted_book'))
              // 아이콘 받침 — 꺼진 아이언 홈
              if (!skSlot(g, bx + 19, by + 14, 21, 21, isSel ? 'selected' : 'normal')) {
                g.fill(bx + 19, by + 14, bx + 40, by + 35, TH.slot)
                g.fill(bx + 19, by + 14, bx + 40, by + 15, (0x22E8890C | 0))
                drawBoxBorder(g, bx + 19, by + 14, 21, 21, TH.slotHi)
              }
              try {
                g.renderItem(Item.of(iconId), bx + Math.floor((cardW - 16) / 2), by + 17)
              } catch (e) {}

              var nameCol = !t.unlocked ? (0xFF66738A | 0) : (t.name === '없음' ? (0xFF242C3A | 0) : lightSafe(colorHex(t.color)))
              g.drawCenteredString(this.font, fitText(this.font, t.name, cardW - 4), bx + Math.floor(cardW / 2), by + 38, nameCol)

              if (!t.unlocked) {
                var sub = t.mode === 'cond' ? (t.progress || '조건 해금') : '지급 필요'
                g.drawCenteredString(this.font, fitText(this.font, sub, cardW - 4), bx + Math.floor(cardW / 2), by + 49, (0xFF616E86 | 0))
              }

              if (isHov) {
                if (!t.unlocked && t.hidden) {
                  hoveredTooltip = [
                    { text: '???', color: 0xFF7A3FA8 },
                    { text: '비밀 칭호 · 조건 미공개', color: 0xFF616E86 },
                    { text: '비밀 조건을 달성하면 공개됩니다.', color: 0xFF242C3A }
                  ]
                } else {
                  hoveredTooltip = [
                    { text: t.name + (t.hidden ? ' [히든]' : ''), color: (t.name === '없음' ? 0xFF242C3A : colorHex(t.color)) }
                  ]
                  if (t.desc) hoveredTooltip.push({ text: t.desc, color: 0xFF242C3A })
                  hoveredTooltip.push({ text: `상태: ${!t.unlocked ? '잠김' : (isSel ? '착용중' : '보유함')}`, color: (!t.unlocked ? 0xFF616E86 : 0xFF1F7A4E) })
                  hoveredTooltip.push({ text: `조건: ${formatCondText(t.mode, t.cond)}`, color: 0xFFB5730A })
                  if (!t.unlocked && t.progress) {
                    hoveredTooltip.push({ text: `진행도: ${t.progress}`, color: 0xFF2E8F62 })
                  }
                }
              }

              if (t.unlocked && inView) {
                clickAreas.push({
                  x: bx, y: Math.max(gridY, by), w: cardW, h: Math.min(gridY + viewH, by + cardH) - Math.max(gridY, by),
                  fn: () => { selectedTitle = t.name }
                })
              }
            })
            g.disableScissor()
            drawScrollbar(g, cx + 255, gridY, viewH, titleScroll, titleMaxScroll)
          } else {
            g.drawString(this.font, '닉네임 변경 (최대 16자)', cx + 6, cy + 2, (0xFF242C3A | 0))

            g.drawString(this.font, '칭호 색깔', cx + 6, cy + 36, (0xFF242C3A | 0))
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 6 + idx * 32
              var by = cy + 46
              var isSel = (c.id === selectedTitleColor)
              drawRpgButton(g, this.font, bx, by, 30, 15, c.label, true, isSel, hit(mx, my, bx, by, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: by, w: 30, h: 15, fn: () => { selectedTitleColor = c.id } })
            })

            g.drawString(this.font, '닉네임 색깔', cx + 6, cy + 68, (0xFF242C3A | 0))
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 6 + idx * 32
              var by = cy + 78
              var isSel = (c.id === selectedNickColor)
              drawRpgButton(g, this.font, bx, by, 30, 15, c.label, true, isSel, hit(mx, my, bx, by, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: by, w: 30, h: 15, fn: () => { selectedNickColor = c.id } })
            })

            g.drawString(this.font, '채팅 색깔', cx + 6, cy + 100, (0xFF242C3A | 0))
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 6 + idx * 32
              var by = cy + 110
              var isSel = (c.id === selectedChatColor)
              drawRpgButton(g, this.font, bx, by, 30, 15, c.label, true, isSel, hit(mx, my, bx, by, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: by, w: 30, h: 15, fn: () => { selectedChatColor = c.id } })
            })

            g.drawString(this.font, fitText(this.font, '닉네임: 한글/영문/숫자/_ (1~16자) · 중복·일부 단어 불가', pw - 84), cx + 6, cy + 132, (0xFF616E86 | 0))
            var cdLeft = nickCdAtOpen - Math.floor((Date.now() - openedAt) / 1000)
            if (cdLeft > 0) {
              g.drawString(this.font, `닉네임은 ${cdLeft}초 뒤에 바꿀 수 있어요 (다른 항목은 저장 가능)`, cx + 6, cy + 144, (0xFFB5443A | 0))
            }
          }

          var saveX = px + pw - 78
          var saveY = py + ph - 26
          drawRpgButton(g, this.font, saveX, saveY, 68, 16, '저장 적용', true, true, hit(mx, my, saveX, saveY, 68, 16), 0xFFB5730A)
          clickAreas.push({
            x: saveX, y: saveY, w: 68, h: 16,
            fn: () => {
              mc.player.sendData('profile:save', {
                title: selectedTitle,
                nickname: currentNick,
                chatColor: selectedChatColor,
                nickColor: selectedNickColor,
                titleColor: selectedTitleColor
              })
              mc.setScreen(null)
            }
          })

          this.super$render(g, mx, my, partialTick)
          if (hoveredTooltip) {
            drawTooltip(g, this.font, mx, my, this.width, this.height, hoveredTooltip)
          }
        },

        mouseScrolled(mx, my, sx, sy) {
          if (activeTab === 'titles' && titleMaxScroll > 0) {
            titleScroll = Math.max(0, Math.min(titleMaxScroll, titleScroll - Math.floor(sy * 22)))
            return true
          }
          return false
        },

        mouseClicked(mx, my, button) {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button === 0) {
            for (var i = 0; i < clickAreas.length; i++) {
              var a = clickAreas[i]
              if (hit(mx, my, a.x, a.y, a.w, a.h)) {
                a.fn()
                return true
              }
            }
          }
          return false
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('프로필 설정'))
    }

    mc.setScreen(openProfileScreen())
  })

  // ═══════════════════════════════════════════════
  // 2) /프로필 관리  — 관리자용 화면 (OP 전용, 서버에서도 권한 재검사)
  // ═══════════════════════════════════════════════
  NetworkEvents.dataReceived('profile:manage_refresh', event => {
    if (manageRefresh) manageRefresh(event.data)
  })

  NetworkEvents.dataReceived('profile:open_manage', event => {
    var mc = McMinecraft.getInstance()

    var titles = []
    var players = []

    var activeTab = 'titles'
    var clickAreas = []
    var listRect = null

    // ── 칭호 관리 탭 상태 ──
    var newTitleText = ''
    var newTitleColor = 'gold'
    var newTitleMode = 'free'
    var newCondTypeIdx = 0
    var newTargetText = COND_TYPES[0].defaultTarget
    var newCountText = COND_TYPES[0].defaultCount
    var newIconText = ''
    var newDescText = ''
    var newTitleHidden = false
    var presetIdx = 0
    var editingName = null          // null 이면 "추가", 값이 있으면 "수정"
    var listMode = 'delete'         // delete | edit
    var confirmDeleteName = null
    var manageScroll = 0
    var manageMaxScroll = 0

    // ── 유저 관리 탭 상태 ──
    var selectedUser = null         // username
    var userFilterText = ''
    var onlineOnly = false
    var userPage = 0
    var filterSig = ''
    var targetNick = ''
    var targetTitle = '없음'
    var targetChatColor = 'white'
    var targetNickColor = 'white'
    var targetTitleColor = ''
    var uScroll = 0
    var uMaxScroll = 0

    var newTitleBox = null
    var newCondTargetBox = null
    var newCondCountBox = null
    var newIconBox = null
    var newDescBox = null
    var targetNickBox = null
    var userFilterBox = null

    // ── 도우미 ──
    function titleByName(name) {
      return titles.find(t => t.name === name) || null
    }

    function effColor(titleName, colorId) {
      if (colorId) return colorId
      var t = titleByName(titleName)
      return t ? t.color : 'gold'
    }

    function findPlayer(name) {
      return players.find(p => p.username === name) || null
    }

    // 그 유저가 지금 쓸 수 있는 칭호 이름 목록 (없음 + 기본해금 + 보유)
    function usableTitleNames(p) {
      return titles
        .filter(t => t.name === '없음' || t.mode === 'free' || p.unlocked.indexOf(t.name) >= 0)
        .map(t => t.name)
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
      targetTitleColor = p.titleColor
      if (targetNickBox) targetNickBox.setValue(targetNick)
    }

    function cancelEdit() {
      editingName = null
      newTitleText = ''
      newIconText = ''
      newDescText = ''
      newTitleHidden = false
      if (newTitleBox) {
        newTitleBox.setEditable(true)
        newTitleBox.setValue('')
      }
      if (newIconBox) newIconBox.setValue('')
      if (newDescBox) newDescBox.setValue('')
                  newTitleHidden = false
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
      if (newIconBox) newIconBox.setValue(newIconText)
      if (newDescBox) newDescBox.setValue(newDescText)
      if (newCondTargetBox) newCondTargetBox.setValue(newTargetText)
      if (newCondCountBox) newCondCountBox.setValue(newCountText)
      refreshCondBoxes()
    }

    function parseData(d, first) {
      var rawTitles = d.getList('titles', 8)
      var newTitles = []
      var i
      var p
      for (i = 0; i < rawTitles.size(); i++) {
        p = String(rawTitles.getString(i)).split('|')
        newTitles.push({ name: p[0] || '없음', color: p[1] || 'gold', mode: p[2] || 'free', cond: p[3] || 'none', icon: p[4] || '', desc: p[5] || '', hidden: p[6] === '1' })
      }
      titles = newTitles

      var rawPlayers = d.getList('players', 8)
      var newPlayers = []
      for (i = 0; i < rawPlayers.size(); i++) {
        p = String(rawPlayers.getString(i)).split('|')
        newPlayers.push({
          username: p[0] || '?',
          title: p[1] || '없음',
          nickname: p[2] || p[0] || '?',
          chatColor: p[3] || 'white',
          nickColor: p[4] || 'white',
          titleColor: p[5] || '',
          unlocked: p[6] ? p[6].split(',') : ['없음'],
          online: p[7] === '1'
        })
      }
      players = newPlayers

      // 선택된 유저가 없거나 사라졌으면 첫 유저를 선택 (편집 중인 값은 새로고침으로 덮어쓰지 않음)
      var cur = selectedUser ? findPlayer(selectedUser) : null
      if (!cur && players.length > 0) syncTarget(players[0])
      if (first && cur) syncTarget(cur)

      if (editingName && !titleByName(editingName)) cancelEdit()
      if (confirmDeleteName && !titleByName(confirmDeleteName)) confirmDeleteName = null
    }

    parseData(event.data, true)
    manageRefresh = d => parseData(d, false)

    function openManageScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          var pw = 348
          var ph = 292
          var px = Math.floor((this.width - pw) / 2)
          var py = Math.floor((this.height - ph) / 2)
          var cx = px + 66

          newTitleBox = new McEditBox(this.font, cx + 4, py + 42, 130, 16, Text.of('새 칭호'))
          newTitleBox.setMaxLength(12)
          newTitleBox.setValue(newTitleText)
          newTitleBox.setEditable(!editingName)
          this.addRenderableWidget(newTitleBox)

          newCondTargetBox = new McEditBox(this.font, cx + 96, py + 106, 78, 16, Text.of('대상 ID'))
          newCondTargetBox.setMaxLength(48)
          newCondTargetBox.setValue(newTargetText)
          this.addRenderableWidget(newCondTargetBox)

          newCondCountBox = new McEditBox(this.font, cx + 228, py + 106, 38, 16, Text.of('수량'))
          newCondCountBox.setMaxLength(7)
          newCondCountBox.setValue(newCountText)
          this.addRenderableWidget(newCondCountBox)

          newIconBox = new McEditBox(this.font, cx + 52, py + 141, 66, 15, Text.of('아이콘 ID'))
          newIconBox.setMaxLength(48)
          newIconBox.setValue(newIconText)
          this.addRenderableWidget(newIconBox)

          newDescBox = new McEditBox(this.font, cx + 190, py + 141, 80, 15, Text.of('한 줄 설명'))
          newDescBox.setMaxLength(40)
          newDescBox.setValue(newDescText)
          this.addRenderableWidget(newDescBox)

          targetNickBox = new McEditBox(this.font, cx + 4, py + 74, 110, 16, Text.of('닉네임'))
          targetNickBox.setMaxLength(16)
          targetNickBox.setValue(targetNick)
          this.addRenderableWidget(targetNickBox)

          userFilterBox = new McEditBox(this.font, cx + 50, py + 26, 76, 14, Text.of('검색'))
          userFilterBox.setMaxLength(16)
          userFilterBox.setValue(userFilterText)
          this.addRenderableWidget(userFilterBox)

          refreshCondBoxes()
          refreshTabWidgets()
        },

        renderBackground(g, mx, my, partialTick) {},

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          clickAreas.length = 0
          listRect = null

          if (newTitleBox) newTitleText = String(newTitleBox.getValue() || '')
          if (newCondTargetBox) newTargetText = String(newCondTargetBox.getValue() || '')
          if (newCondCountBox) newCountText = String(newCondCountBox.getValue() || '')
          if (newIconBox) newIconText = String(newIconBox.getValue() || '')
          if (newDescBox) newDescText = String(newDescBox.getValue() || '')
          if (targetNickBox) targetNick = String(targetNickBox.getValue() || '')
          if (userFilterBox) userFilterText = String(userFilterBox.getValue() || '')

          var pw = 348
          var ph = 292
          var px = Math.floor((this.width - pw) / 2)
          var py = Math.floor((this.height - ph) / 2)
          var cx = px + 66

          drawRpgPanel(g, px, py, pw, ph)
          drawRibbonTitle(g, this.font, px + 10, py + 6, '프로필 관리 (OP)')

          var closeX = px + pw - 20
          var closeY = py + 6
          drawRpgButton(g, this.font, closeX, closeY, 14, 14, '✕', true, false, hit(mx, my, closeX, closeY, 14, 14), 0xFFC0392B)
          clickAreas.push({ x: closeX, y: closeY, w: 14, h: 14, fn: () => { manageRefresh = null; mc.setScreen(null) } })

          var tabX = px + 10
          var t1Y = py + 34
          var t2Y = py + 74
          drawSideTab(g, this.font, tabX, t1Y, 48, 34, '칭호관리', 'minecraft:enchanted_book', activeTab === 'titles', hit(mx, my, tabX, t1Y, 48, 34))
          clickAreas.push({ x: tabX, y: t1Y, w: 48, h: 34, fn: () => { activeTab = 'titles'; refreshTabWidgets() } })
          drawSideTab(g, this.font, tabX, t2Y, 48, 34, '유저관리', 'minecraft:player_head', activeTab === 'users', hit(mx, my, tabX, t2Y, 48, 34))
          clickAreas.push({ x: tabX, y: t2Y, w: 48, h: 34, fn: () => { activeTab = 'users'; refreshTabWidgets() } })

          g.fill(cx - 4, py + 24, cx - 3, py + ph - 10, (0xFFC3CBD9 | 0))

          var hoveredTooltip = null

          // ───────────── 칭호 관리 탭 ─────────────
          if (activeTab === 'titles') {
            var ct = COND_TYPES[newCondTypeIdx]

            if (editingName) {
              g.drawString(this.font, `수정 중: [${editingName}] (이름은 바꿀 수 없어요)`, cx + 4, py + 30, (0xFFB5730A | 0))
            } else {
              g.drawString(this.font, '새 칭호 이름', cx + 4, py + 30, (0xFF242C3A | 0))
            }

            // 새 칭호 색
            var colX = cx + 140
            drawRpgButton(g, this.font, colX, py + 42, 44, 16, COLOR_LABELS[newTitleColor] || newTitleColor, true, false, hit(mx, my, colX, py + 42, 44, 16), colorHex(newTitleColor))
            clickAreas.push({
              x: colX, y: py + 42, w: 44, h: 16,
              fn: () => {
                var idx = TITLE_COLOR_IDS.indexOf(newTitleColor)
                newTitleColor = TITLE_COLOR_IDS[(idx + 1) % TITLE_COLOR_IDS.length]
              }
            })

            // 추가 / 수정 저장
            var subX = cx + 188
            drawRpgButton(g, this.font, subX, py + 42, 78, 16, editingName ? '✔ 수정 저장' : '+ 추가', true, true, hit(mx, my, subX, py + 42, 78, 16), 0xFFB5730A)
            clickAreas.push({
              x: subX, y: py + 42, w: 78, h: 16,
              fn: () => {
                var cleanIcon = String(newIconText || '').split('|').join('').trim()
                var cleanDesc = String(newDescText || '').split('|').join('').trim()
                if (editingName) {
                  mc.player.sendData('profile:edit_title', { name: editingName, color: newTitleColor, mode: newTitleMode, cond: buildCondStr(), icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0' })
                  cancelEdit()
                } else {
                  var tName = cleanName(newTitleBox.getValue())
                  if (!tName) return
                  if (titles.some(t => t.name === tName)) return
                  mc.player.sendData('profile:add_title', { name: tName, color: newTitleColor, mode: newTitleMode, cond: buildCondStr(), icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0' })
                  newTitleBox.setValue('')
                  if (newIconBox) newIconBox.setValue('')
                  if (newDescBox) newDescBox.setValue('')
                  newTitleHidden = false
                }
              }
            })

            // 해금 방식 + 히든 토글
            g.drawString(this.font, '해금 방식', cx + 4, py + 63, (0xFF242C3A | 0))
            drawRpgButton(g, this.font, cx + 188, py + 60, 78, 12, newTitleHidden ? '히든: ON' : '히든: OFF', true, newTitleHidden, hit(mx, my, cx + 188, py + 60, 78, 12), newTitleHidden ? 0xFF7A3FA8 : 0xFF616E86)
            clickAreas.push({ x: cx + 188, y: py + 60, w: 78, h: 12, fn: () => { newTitleHidden = !newTitleHidden } })
            MODES.forEach((m, idx) => {
              var bx = cx + 4 + idx * 88
              var by = py + 74
              drawRpgButton(g, this.font, bx, by, 84, 16, m.label, true, newTitleMode === m.id, hit(mx, my, bx, by, 84, 16))
              clickAreas.push({ x: bx, y: by, w: 84, h: 16, fn: () => { newTitleMode = m.id; refreshCondBoxes() } })
            })

            // 조건
            var condActive = (newTitleMode === 'cond')
            g.drawString(this.font, '조건 (조건해금일 때) — 종류 / 대상 ID / 수량', cx + 4, py + 95, condActive ? (0xFF242C3A | 0) : (0xFF616E86 | 0))
            drawRpgButton(g, this.font, cx + 4, py + 106, 88, 16, ct.label, condActive, false, hit(mx, my, cx + 4, py + 106, 88, 16))
            if (condActive) {
              clickAreas.push({
                x: cx + 4, y: py + 106, w: 88, h: 16,
                fn: () => {
                  newCondTypeIdx = (newCondTypeIdx + 1) % COND_TYPES.length
                  var nct = COND_TYPES[newCondTypeIdx]
                  presetIdx = 0
                  newCondTargetBox.setValue(nct.defaultTarget)
                  newCondCountBox.setValue(nct.defaultCount)
                  refreshCondBoxes()
                }
              })
            }

            var hasPreset = condActive && ct.needsTarget && ct.presets.length > 0
            drawRpgButton(g, this.font, cx + 178, py + 106, 46, 16, '프리셋', hasPreset, false, hit(mx, my, cx + 178, py + 106, 46, 16))
            if (hasPreset) {
              clickAreas.push({
                x: cx + 178, y: py + 106, w: 46, h: 16,
                fn: () => {
                  presetIdx = (presetIdx + 1) % ct.presets.length
                  newCondTargetBox.setValue(ct.presets[presetIdx].id)
                }
              })
            }

            var preview = condActive ? formatCondText('cond', buildCondStr()) : '(조건 없음)'
            g.drawString(this.font, fitText(this.font, preview, 188), cx + 4, py + 128, (0xFF616E86 | 0))

            var heldOk = condActive && (ct.id === 'mine_block' || ct.id === 'has_item' || ct.id === 'place_block' || ct.id === 'use_item')
            drawRpgButton(g, this.font, cx + 196, py + 124, 70, 14, '손 아이템', heldOk, false, hit(mx, my, cx + 196, py + 124, 70, 14))
            if (heldOk) {
              clickAreas.push({
                x: cx + 196, y: py + 124, w: 70, h: 14,
                fn: () => {
                  try {
                    var held = String(mc.player.getMainHandItem().id)
                    if (held && held !== 'minecraft:air') {
                      newCondTargetBox.setValue(held.indexOf('minecraft:') === 0 ? held.substring(10) : held)
                    }
                  } catch (e) {}
                }
              })
            }

            // 아이콘 & 한 줄 설명
            g.drawString(this.font, '아이콘', cx + 4, py + 145, (0xFF242C3A | 0))
            var prevIcon = String(newIconText || '').trim()
            if (prevIcon && prevIcon.indexOf(':') < 0) prevIcon = 'minecraft:' + prevIcon
            try { g.renderItem(Item.of(prevIcon || 'minecraft:enchanted_book'), cx + 34, py + 140) } catch (e) {}
            drawRpgButton(g, this.font, cx + 120, py + 141, 44, 15, '손아이템', true, false, hit(mx, my, cx + 120, py + 141, 44, 15))
            clickAreas.push({
              x: cx + 120, y: py + 141, w: 44, h: 15,
              fn: () => {
                try {
                  var held = String(mc.player.getMainHandItem().id)
                  if (held && held !== 'minecraft:air') {
                    var shortId = held.indexOf('minecraft:') === 0 ? held.substring(10) : held
                    if (newIconBox) newIconBox.setValue(shortId)
                  }
                } catch (e) {}
              }
            })
            g.drawString(this.font, '설명', cx + 168, py + 145, (0xFF242C3A | 0))

            // 목록
            var listY = py + 178
            var viewH = 102
            if (confirmDeleteName) {
              g.drawString(this.font, `정말 [${confirmDeleteName}] 칭호를 삭제할까요?`, cx + 4, listY - 11, (0xFFB5443A | 0))
              g.drawString(this.font, '이 칭호를 가진 유저는 칭호가 해제돼요.', cx + 4, listY + 6, (0xFF616E86 | 0))
              drawRpgButton(g, this.font, cx + 4, listY + 24, 90, 16, '삭제 확정', true, false, hit(mx, my, cx + 4, listY + 24, 90, 16), 0xFFC0392B)
              clickAreas.push({
                x: cx + 4, y: listY + 24, w: 90, h: 16,
                fn: () => {
                  mc.player.sendData('profile:remove_title', { name: confirmDeleteName })
                  confirmDeleteName = null
                }
              })
              drawRpgButton(g, this.font, cx + 100, listY + 24, 90, 16, '취소', true, false, hit(mx, my, cx + 100, listY + 24, 90, 16))
              clickAreas.push({ x: cx + 100, y: listY + 24, w: 90, h: 16, fn: () => { confirmDeleteName = null } })
            } else {
              var listTitle = listMode === 'edit' ? '기존 칭호 (클릭: 수정)' : '기존 칭호 (클릭: 삭제)'
              g.drawString(this.font, listTitle, cx + 4, listY - 11, (0xFF242C3A | 0))
              var modeLabel = editingName ? '수정 취소' : (listMode === 'edit' ? '삭제 모드로' : '수정 모드로')
              drawRpgButton(g, this.font, cx + 190, listY - 13, 76, 11, modeLabel, true, !!editingName, hit(mx, my, cx + 190, listY - 13, 76, 11), editingName ? 0xFFB5730A : null)
              clickAreas.push({
                x: cx + 190, y: listY - 13, w: 76, h: 11,
                fn: () => {
                  if (editingName) { cancelEdit(); return }
                  listMode = (listMode === 'edit') ? 'delete' : 'edit'
                }
              })

              var removable = titles.filter(t => t.name !== '없음')
              var rows = Math.ceil(removable.length / 3)
              manageMaxScroll = Math.max(0, rows * 22 - viewH)
              if (manageScroll > manageMaxScroll) manageScroll = manageMaxScroll
              listRect = { x: cx, y: listY, w: 270, h: viewH, tab: 'titles' }

              g.enableScissor(cx, listY, cx + 266, listY + viewH)
              removable.forEach((t, idx) => {
                var bx = cx + 4 + (idx % 3) * 88
                var by = listY + Math.floor(idx / 3) * 22 - manageScroll
                if (by + 18 < listY || by > listY + viewH) return
                var inView = (my >= listY && my <= listY + viewH)
                var hov = inView && hit(mx, my, bx, by, 84, 18)
                var label = (listMode === 'edit' ? '[~] ' : '[-] ') + t.name
                drawRpgButton(g, this.font, bx, by, 84, 18, label, true, editingName === t.name, hov, colorHex(t.color))
                if (hov) {
                  hoveredTooltip = [
                    { text: t.name, color: colorHex(t.color) },
                    { text: `조건: ${formatCondText(t.mode, t.cond)}`, color: 0xFFB5730A }
                  ]
                }
                if (inView) {
                  clickAreas.push({
                    x: bx, y: Math.max(listY, by), w: 84, h: Math.min(listY + viewH, by + 18) - Math.max(listY, by),
                    fn: () => {
                      if (listMode === 'edit') beginEdit(t)
                      else confirmDeleteName = t.name
                    }
                  })
                }
              })
              g.disableScissor()
              drawScrollbar(g, cx + 267, listY, viewH, manageScroll, manageMaxScroll)
            }
          } else {
            // ───────────── 유저 관리 탭 ─────────────
            var curPlayer = findPlayer(selectedUser)
            var usableNames = curPlayer ? usableTitleNames(curPlayer) : []
            // 회수 등으로 지금 쓸 수 없게 된 칭호가 선택돼 있으면 현재 착용 칭호(또는 없음)로 되돌림
            if (curPlayer && usableNames.indexOf(targetTitle) < 0) {
              targetTitle = usableNames.indexOf(curPlayer.title) >= 0 ? curPlayer.title : '없음'
            }

            g.drawString(this.font, '유저 검색', cx + 4, py + 30, (0xFF242C3A | 0))

            drawRpgButton(g, this.font, cx + 130, py + 26, 60, 14, onlineOnly ? '온라인만' : '전체', true, onlineOnly, hit(mx, my, cx + 130, py + 26, 60, 14))
            clickAreas.push({ x: cx + 130, y: py + 26, w: 60, h: 14, fn: () => { onlineOnly = !onlineOnly } })

            var q = userFilterText.trim().toLowerCase()
            var shown = players.filter(p => (!onlineOnly || p.online) && (q === '' || p.username.toLowerCase().indexOf(q) >= 0 || p.nickname.toLowerCase().indexOf(q) >= 0))
            var sig = q + '|' + onlineOnly
            if (sig !== filterSig) { filterSig = sig; userPage = 0 }
            var totalPages = Math.max(1, Math.ceil(shown.length / 3))
            if (userPage > totalPages - 1) userPage = totalPages - 1

            drawRpgButton(g, this.font, cx + 194, py + 26, 16, 14, '◀', userPage > 0, false, hit(mx, my, cx + 194, py + 26, 16, 14))
            if (userPage > 0) clickAreas.push({ x: cx + 194, y: py + 26, w: 16, h: 14, fn: () => { userPage-- } })
            g.drawCenteredString(this.font, `${userPage + 1}/${totalPages}`, cx + 228, py + 29, (0xFF242C3A | 0))
            drawRpgButton(g, this.font, cx + 246, py + 26, 16, 14, '▶', userPage < totalPages - 1, false, hit(mx, my, cx + 246, py + 26, 16, 14))
            if (userPage < totalPages - 1) clickAreas.push({ x: cx + 246, y: py + 26, w: 16, h: 14, fn: () => { userPage++ } })

            var pageList = shown.slice(userPage * 3, userPage * 3 + 3)
            if (pageList.length === 0) {
              g.drawString(this.font, '표시할 유저가 없어요.', cx + 4, py + 46, (0xFF616E86 | 0))
            }
            pageList.forEach((p, idx) => {
              var bx = cx + 4 + idx * 88
              var by = py + 42
              var isSel = (p.username === selectedUser)
              drawRpgButton(g, this.font, bx, by, 84, 16, p.username, true, isSel, hit(mx, my, bx, by, 84, 16), p.online ? 0xFF1F7A4E : 0xFF616E86)
              clickAreas.push({ x: bx, y: by, w: 84, h: 16, fn: () => { syncTarget(p) } })
            })

            g.drawString(this.font, '닉네임', cx + 4, py + 63, (0xFF242C3A | 0))
            g.drawString(this.font, '강제 착용 (보유 칭호 순환)', cx + 118, py + 63, (0xFF242C3A | 0))
            var titleBtnCol = colorHex(effColor(targetTitle, targetTitleColor))
            drawRpgButton(g, this.font, cx + 118, py + 74, 148, 16, `[${targetTitle}]`, !!curPlayer, false, hit(mx, my, cx + 118, py + 74, 148, 16), titleBtnCol)
            if (curPlayer) {
              clickAreas.push({
                x: cx + 118, y: py + 74, w: 148, h: 16,
                fn: () => {
                  if (usableNames.length === 0) return
                  var ti = usableNames.indexOf(targetTitle)
                  targetTitle = usableNames[(ti + 1) % usableNames.length]
                }
              })
            }

            g.drawString(this.font, '칭호 색', cx + 4, py + 95, (0xFF242C3A | 0))
            if (curPlayer && !curPlayer.online) {
              g.drawString(this.font, '※ 오프라인: 접속 시 적용', cx + 118, py + 95, (0xFFB5730A | 0))
            }
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 4 + idx * 32
              drawRpgButton(g, this.font, bx, py + 105, 30, 15, c.label, true, c.id === targetTitleColor, hit(mx, my, bx, py + 105, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: py + 105, w: 30, h: 15, fn: () => { targetTitleColor = c.id } })
            })

            g.drawString(this.font, '닉네임 색', cx + 4, py + 123, (0xFF242C3A | 0))
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 4 + idx * 32
              drawRpgButton(g, this.font, bx, py + 133, 30, 15, c.label, true, c.id === targetNickColor, hit(mx, my, bx, py + 133, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: py + 133, w: 30, h: 15, fn: () => { targetNickColor = c.id } })
            })

            g.drawString(this.font, '채팅 색', cx + 4, py + 151, (0xFF242C3A | 0))
            CHAT_COLORS.forEach((c, idx) => {
              var bx = cx + 4 + idx * 32
              drawRpgButton(g, this.font, bx, py + 161, 30, 15, c.label, true, c.id === targetChatColor, hit(mx, my, bx, py + 161, 30, 15), c.hex)
              clickAreas.push({ x: bx, y: py + 161, w: 30, h: 15, fn: () => { targetChatColor = c.id } })
            })

            // 전체 저장 (상단 우측)
            var saveX = px + pw - 92
            var saveY = py + 6
            drawRpgButton(g, this.font, saveX, saveY, 66, 14, '전체 저장', !!curPlayer, true, hit(mx, my, saveX, saveY, 66, 14), 0xFFB5730A)
            if (curPlayer) {
              clickAreas.push({
                x: saveX, y: saveY, w: 66, h: 14,
                fn: () => {
                  try {
                    mc.player.sendData('profile:admin_update_player', {
                      targetName: String(selectedUser || ''),
                      title: String(targetTitle || '없음'),
                      nickname: String(targetNick || ''),
                      chatColor: String(targetChatColor || 'white'),
                      nickColor: String(targetNickColor || 'white'),
                      titleColor: String(targetTitleColor || '')
                    })
                  } catch (e) {
                    mc.player.tell(Text.red('저장 패킷 전송 오류: ' + e))
                  }
                }
              })
            }

            var resetX = px + pw - 160
            drawRpgButton(g, this.font, resetX, saveY, 60, 14, '초기화', !!curPlayer, false, hit(mx, my, resetX, saveY, 60, 14), 0xFFB5730A)
            if (curPlayer) {
              clickAreas.push({
                x: resetX, y: saveY, w: 60, h: 14,
                fn: () => {
                  targetNick = curPlayer.username
                  if (targetNickBox) targetNickBox.setValue(targetNick)
                  targetTitle = '없음'
                  targetChatColor = 'white'
                  targetNickColor = 'white'
                  targetTitleColor = ''
                }
              })
            }

            // 칭호 지급/회수 목록
            var ulY = py + 193
            var uViewH = 88
            g.drawString(this.font, curPlayer ? `${curPlayer.username} 님 칭호 지급/회수 (클릭)` : '칭호 지급/회수', cx + 4, ulY - 12, (0xFF242C3A | 0))

            var grantable = titles.filter(t => t.name !== '없음')
            var uRows = Math.ceil(grantable.length / 3)
            uMaxScroll = Math.max(0, uRows * 22 - uViewH)
            if (uScroll > uMaxScroll) uScroll = uMaxScroll
            listRect = { x: cx, y: ulY, w: 270, h: uViewH, tab: 'users' }

            g.enableScissor(cx, ulY, cx + 266, ulY + uViewH)
            grantable.forEach((t, idx) => {
              var bx = cx + 4 + (idx % 3) * 88
              var by = ulY + Math.floor(idx / 3) * 22 - uScroll
              if (by + 18 < ulY || by > ulY + uViewH) return
              var inView = (my >= ulY && my <= ulY + uViewH)
              var isFree = (t.mode === 'free')
              var isUnl = curPlayer ? (isFree || curPlayer.unlocked.indexOf(t.name) >= 0) : false
              var hov = inView && hit(mx, my, bx, by, 84, 18)
              var prefix = isFree ? '[기본] ' : (isUnl ? '[해금] ' : '[잠김] ')
              var col = isFree ? 0xFF1F7A4E : (isUnl ? 0xFF1F7A4E : 0xFF616E86)
              drawRpgButton(g, this.font, bx, by, 84, 18, prefix + t.name, !!curPlayer && !isFree, false, hov, col)
              if (hov) {
                hoveredTooltip = [
                  { text: t.name, color: colorHex(t.color) },
                  { text: `조건: ${formatCondText(t.mode, t.cond)}`, color: 0xFFB5730A }
                ]
              }
              if (curPlayer && !isFree && inView) {
                clickAreas.push({
                  x: bx, y: Math.max(ulY, by), w: 84, h: Math.min(ulY + uViewH, by + 18) - Math.max(ulY, by),
                  fn: () => {
                    mc.player.sendData('profile:admin_toggle_unlock', { targetName: curPlayer.username, titleName: t.name, grant: !isUnl })
                  }
                })
              }
            })
            g.disableScissor()
            drawScrollbar(g, cx + 267, ulY, uViewH, uScroll, uMaxScroll)
          }

          this.super$render(g, mx, my, partialTick)
          if (hoveredTooltip) {
            drawTooltip(g, this.font, mx, my, this.width, this.height, hoveredTooltip)
          }
        },

        mouseScrolled(mx, my, sx, sy) {
          if (!listRect) return false
          if (!hit(mx, my, listRect.x, listRect.y, listRect.w, listRect.h)) return false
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

        mouseClicked(mx, my, button) {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button === 0) {
            for (var i = 0; i < clickAreas.length; i++) {
              var a = clickAreas[i]
              if (hit(mx, my, a.x, a.y, a.w, a.h)) {
                a.fn()
                return true
              }
            }
          }
          return false
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('프로필 관리'))
    }

    mc.setScreen(openManageScreen())
  })
})()
