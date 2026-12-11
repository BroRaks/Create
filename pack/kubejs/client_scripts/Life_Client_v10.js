// kubejs/client_scripts/Life_Client_v8.js
// 생활 숙련 화면 + 인벤토리 옆 사이드 탭 + 인벤토리 위 프로필 바 + 위치 공유 HUD
// 필요: kubejs/startup_scripts/Life_Shared_v1.js + kubejs/server_scripts/Life_Server_v1.js
//
// v9 — 메이플스토리 스타일 전체 개편 (밝은 크림 창 + 네이비 타이틀 바 + 오렌지 버튼).
//   · 인벤토리를 여유 있게 확장한 RPG 창으로 감쌈 — 좌우 +12, 위 +30(캐릭터 헤더), 아래 +10.
//     바닐라 176x166 슬롯은 1px 도 가리지 않고, 바깥 4면만 덧그린다 (ScreenEvent$Render$Post).
//   · 왼쪽 5탭을 넓은 북마크(50x36)로 키워 창 왼쪽 테두리에 0px 로 붙임.
//   · maple_frame.png · maple_widgets.png 텍스처 스킨 (없으면 v8 그리기로 폴백).
//
// v8 — 인벤토리 일체형 배치 (KubejsRPG 참고 사진 반영).
//   · 상단 프로필 바(176px)를 인벤토리 위 테두리에 틈 없이 붙임 (y = top - 18).
//   · 왼쪽 5탭을 인벤토리 왼쪽 테두리에 틈 없이 붙임 (x = left - 34, 세로 간격 0 → 165px 레일).
//   · 활성 탭(캐릭터)은 오른쪽 테두리를 지워 판과 이어 붙인 것처럼 보이게 함.
//   · 탭 아이콘은 위 2px, 한글 라벨은 2px 간격을 두고 아래에 배치 (겹침 없음).
//   · v7 의 기능·패킷·폴백은 그대로.
//
// v7 — 스팀펑크 GUI 텍스처(.png) 스킨 적용.
//   kubejs/assets/kubejs/textures/gui/steampunk_frame.png · steampunk_widgets.png 를 blit 으로 입힌다.
//   텍스처가 없거나 못 읽으면 v6 의 fill 그리기로 자동 폴백한다 (기능·패킷·탭 동작은 v6 과 동일).
//
// v2 — 스팀펑크(Steampunk) 테마. 기능·패킷·탭 동작은 v1 과 같고 색과 장식만 바뀌었다.
//   · 바탕: 묵직한 다크 아이언·브론즈 (0xFFE9EEF5 · 0xFFF3F5F9 · 0xFFEFF3F9)
//   · 테두리: 브러시드 황동·구리 이중 테두리 + 패널 모서리 리벳
//   · 글자: 따뜻한 양피지 크림 · 서브 텍스트 · 황동 골드
//   · 게이지: 구리 바 + 에메랄드 이끝(완료 시 에메랄드), 완료 단계는 에메랄드/청동, 현재 단계는 빛나는 황동
//   · v1 파일은 지우고 이 파일만 client_scripts 에 넣은 뒤 F3+T
//
// 인벤토리(서바이벌·크리에이티브) 왼쪽 세로 탭 — 캐릭터 · 생활 · 상점 · 지도 · 파티
//   캐릭터 : 인벤토리 화면 그대로
//   생활   : life:request_open 을 보내 생활 숙련 화면을 연다
//   상점   : shop:refresh 를 보내 기존 Shop 화면을 연다 (Shop_* 파일은 건드리지 않는다)
//   지도   : Xaero's World Map → Xaero 키(웨이포인트/확대) → FTB Chunks 전체 지도 → 안내 순서로 연다
//   파티   : FTB Teams GUI 를 연다 (모드가 쓰는 것과 같은 경로로 요청)
// 인벤토리 위 프로필 바 — 이름 · 생활 단계 합 · 프로필 ▶ (누르면 /프로필)
// 생활 숙련 화면 — 상단 6개 카드, 왼쪽 10단계 원형 링, 오른쪽 상세(판매 보너스·지금 할 일·승급 순서·단계 보상)
// 위치 공유 HUD — /위치 켜기 로 켜면 파티가 아니어도 공유 중인 사람의 거리·방향이 화면에 보인다
(() => {
  var S = global.LifeShared
  if (!S) {
    console.error('[Life] kubejs/startup_scripts/Life_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (e0) {
    McInventoryScreen = null
  }

  var mc = McMinecraft.getInstance()
  var logTag = '[Life] '

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error(logTag + label + ': ' + e) }
    return undefined
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // NBT StringTag 는 앞뒤에 " 가 붙어 올 수 있다
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key))
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // ══════════════════════════════════════════════
  // 색 — 스팀펑크 팔레트
  // 다크 아이언·브론즈 바탕 위에 황동·구리 테두리, 양피지 크림 글자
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
      console.error('[Life] 텍스처 blit 실패 → 기존 그리기로 전환: ' + e1)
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

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(x | 0, y | 0, (x + w) | 0, (y + h) | 0, topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    g.fill(x, y, x + w, y + h, topCol)
  }

  function drawBoxBorder(g, x, y, w, h, col) {
    var c = (col | 0)
    g.fill(x, y, x + w, y + 1, c)
    g.fill(x, y + h - 1, x + w, y + h, c)
    g.fill(x, y, x + 1, y + h, c)
    g.fill(x + w - 1, y, x + w, y + h, c)
  }

  // 원 — step 만큼 줄 간격을 띄워 fill 수를 줄인다
  function fillCircle(g, cx, cy, r, col, step) {
    var st = step || 1
    if (r <= 0) return
    for (var dy = -r; dy <= r; dy += st) {
      var dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
      g.fill(cx - dx, cy + dy, cx + dx + 1, cy + dy + st, (col | 0))
    }
  }

  function drawLine(g, x1, y1, x2, y2, col, thick) {
    var t = thick || 2
    var dx = x2 - x1
    var dy = y2 - y1
    var steps = Math.max(Math.abs(dx), Math.abs(dy))
    if (steps < 1) {
      g.fill(x1, y1, x1 + t, y1 + t, (col | 0))
      return
    }
    for (var s = 0; s <= steps; s += 2) {
      var x = Math.round(x1 + dx * s / steps)
      var y = Math.round(y1 + dy * s / steps)
      g.fill(x, y, x + t, y + t, (col | 0))
    }
  }

  // ══════════════════════════════════════════════
  // 스팀펑크 장식 — 리벳 · 모서리 못 · 판 이음매
  // ══════════════════════════════════════════════
  // 작은 황동 리벳 하나 (어두운 홈 + 황동 머리 + 왼쪽 위 광택)
  function drawRivet(g, cx, cy) {
    fillCircle(g, cx, cy, 3, (0xFFFFF6DC | 0), 1)
    fillCircle(g, cx, cy, 2, TH.brass, 1)
    g.fill(cx - 1, cy - 1, cx, cy, (0xC0FFFFFF | 0))
  }

  // 패널 네 모서리 리벳
  function drawRivets(g, x, y, w, h, inset) {
    var i = inset || 5
    drawRivet(g, x + i, y + i)
    drawRivet(g, x + w - i - 1, y + i)
    drawRivet(g, x + i, y + h - i - 1)
    drawRivet(g, x + w - i - 1, y + h - i - 1)
  }

  // 작은 모서리 ㄱ자 장식 못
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

  function drawPanel(g, x, y, w, h) {
    // 텍스처 스킨 (없으면 아래 기존 그리기로)
    if (skPanel(g, x, y, w, h, true)) return
    // 바닥 그림자
    g.fill(x + 3, y + 4, x + w + 3, y + h + 5, (0x38000000 | 0))
    // 철제 모서리 → 황동 → 구리 이중 테두리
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
    // 모서리 리벳
    drawRivets(g, x, y, w, h, 5)
  }

  function drawCloseButton(g, font, x, y, hovered) {
    if (!skClose(g, x, y, hovered, 13)) {
      vgrad(g, x, y, 13, 13, hovered ? (0xFFF25C5C | 0) : (0xFFFBFCFE | 0), hovered ? (0xFFCC3636 | 0) : (0xFFEDF1F7 | 0))
      drawBoxBorder(g, x, y, 13, 13, hovered ? (0xFFCC3636 | 0) : TH.brass)
      g.fill(x + 1, y + 1, x + 12, y + 2, hovered ? (0x50FFFFFF | 0) : (0x30E8890C | 0))
      drawCornerTicks(g, x + 2, y + 2, 9, 9, hovered ? (0xFFFFE0D8 | 0) : TH.copperDk, 2)
    }
    g.drawCenteredString(font, 'x', x + 6, y + 3, hovered ? (0xFFFFFFFF | 0) : TH.text)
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

  function drawButton(g, font, x, y, w, h, label, active, hovered, tone) {
    var kind = btnKind(label, tone, false, active)
    var top = (0xFFFBFCFE | 0)
    var bot = (0xFFEDF1F7 | 0)
    var border = TH.copper
    var text = TH.text
    if (!active) {
      top = (0xFFE9EEF5 | 0)
      bot = (0xFFDFE4ED | 0)
      border = (0xFFC3CBD9 | 0)
      text = TH.faint
    } else if (hovered) {
      top = (0xFFFFF3DF | 0)
      bot = (0xFFF0F4FA | 0)
      border = TH.brassHi
      text = TH.gold
    }
    if (tone) {
      top = hovered ? tone.hover : tone.fill
      bot = top
      border = tone.border
      text = tone.text
    }
    if (active && !tone && kind !== 'silver') text = TH.btnPrimText
    if (!skButton(g, x, y, w, h, active, false, hovered, tone, kind)) {
      vgrad(g, x, y, w, h, top, bot)
      drawBoxBorder(g, x, y, w, h, border)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, active ? TH.hi : (0x20E8BE68 | 0))
    }
    g.drawCenteredString(font, fitText(font, label, w - 4), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), text)
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (font.width(s) <= maxW) return s
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (font.width(out + s.charAt(i) + '..') > maxW) break
      out += s.charAt(i)
    }
    return out.length > 0 ? (out + '..') : ''
  }

  function wrapText(font, text, maxW) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    var words = s.split(' ')
    var line = ''
    for (var i = 0; i < words.length; i++) {
      var w = words[i]
      var test = line ? (line + ' ' + w) : w
      if (font.width(test) <= maxW) {
        line = test
        continue
      }
      if (line) out.push(line)
      while (font.width(w) > maxW) {
        var cut = 1
        while (cut < w.length && font.width(w.substring(0, cut + 1)) <= maxW) cut++
        out.push(w.substring(0, cut))
        w = w.substring(cut)
      }
      line = w
    }
    if (line) out.push(line)
    return out
  }

  // ══════════════════════════════════════════════
  // 아이템
  // ══════════════════════════════════════════════
  var stackCache = {}
  function safeItem(itemId) {
    var key = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!key) return null
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    try { st = Item.of(key) } catch (e) { st = null }
    if (st && typeof st.isEmpty === 'function' && st.isEmpty()) st = null
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, itemId, x, y) {
    var st = safeItem(itemId)
    if (!st) return
    g.renderItem(st, x, y)
  }

  // 아이템을 배율에 맞춰(픽셀아트라 크게 그려도 또렷하다)
  function drawItemScaled(g, itemId, cx, cy, scale) {
    var st = safeItem(itemId)
    if (!st) return
    var half = 8 * scale
    g.pose().pushPose()
    g.pose().translate(cx - half, cy - half, 0)
    g.pose().scale(scale, scale, 1)
    g.renderItem(st, 0, 0)
    g.pose().popPose()
  }

  function drawTextScaled(g, font, text, x, y, scale, color) {
    g.pose().pushPose()
    g.pose().translate(x, y, 0)
    g.pose().scale(scale, scale, 1)
    g.drawString(font, text, 0, 0, (color | 0))
    g.pose().popPose()
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = font.width(String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 10
    var boxH = lines.length * 9 + 6
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    if (!skTooltipBg(g, tx - 1, ty - 1, boxW + 2, boxH + 2)) {
      g.fill(tx - 1, ty - 1, tx + boxW + 1, ty + boxH + 1, (0x40000000 | 0))
      g.fill(tx, ty, tx + boxW, ty + boxH, TH.out)
      g.fill(tx + 1, ty + 1, tx + boxW - 1, ty + boxH - 1, TH.brass)
      g.fill(tx + 2, ty + 2, tx + boxW - 2, ty + boxH - 2, (0xFFF3F5F9 | 0))
      g.fill(tx + 2, ty + 2, tx + boxW - 2, ty + 3, (0x30E8890C | 0))
    }
    for (var j = 0; j < lines.length; j++) {
      g.drawString(font, String(lines[j].text), tx + 5, ty + 4 + j * 9, (lines[j].color | 0))
    }
  }

  // ══════════════════════════════════════════════
  // 사이드 탭 (5개)
  // ══════════════════════════════════════════════
  var TABS = [
    { id: 'character', label: '캐릭터', icon: 'minecraft:player_head' },
    { id: 'life', label: '생활', icon: 'minecraft:wheat' },
    { id: 'shop', label: '상점', icon: 'minecraft:chest' },
    { id: 'map', label: '지도', icon: 'minecraft:map' },
    { id: 'party', label: '파티', icon: 'minecraft:shield' }
  ]
  var TAB_W = 50
  var TAB_H = 36
  var TAB_STEP = 36                       // 탭 사이 간격 0 — 5개가 180px 레일로 이어짐
  var TAB_TOTAL = TABS.length * TAB_STEP

  // 인벤토리 왼쪽 테두리에 바로 붙는 x (틈 0)
  function tabX(px) { return px - TAB_W }

  function drawSideTab(g, font, x, y, w, h, label, itemId, sel, hov) {
    var tex = skTab(g, x, y, w, h, sel, hov)
    if (tex) {
      drawItemAt(g, itemId, x + Math.floor((w - 16) / 2), y + 3)
      g.drawCenteredString(font, label, x + Math.floor(w / 2), y + 22, sel ? TH.tabSelText : (hov ? TH.text : TH.dim))
      if (sel) joinTabToPanel(g, x, y, w, h)
      return
    }
    if (sel) {
      // 선택된 탭 — 밝은 황동 테두리 + 왼쪽 황동 띠 (빛 받는 청동판)
      vgrad(g, x, y, w, h, TH.cardSel, TH.cardSelBot)
      drawBoxBorder(g, x, y, w, h, TH.brassHi)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, TH.hi)
      g.fill(x + 1, y + 2, x + 3, y + h - 2, TH.brass)
      g.fill(x + 3, y + 2, x + 4, y + h - 2, (0x40E8890C | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x30000000 | 0))
    } else {
      vgrad(g, x, y, w, h, hov ? (0xFFFBFCFE | 0) : TH.card, hov ? (0xFFF1F5FA | 0) : TH.cardBot)
      drawBoxBorder(g, x, y, w, h, hov ? TH.brass : TH.copper)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, hov ? TH.hi : (0x28E8BE68 | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x30000000 | 0))
    }
    // 모서리 리벳 (오른쪽 위) + ㄱ자 장식 (왼쪽 아래)
    drawRivet(g, x + w - 5, y + 4)
    drawCornerTicks(g, x + 2, y + h - 6, 6, 4, sel ? TH.brassHi : TH.copperDk, 3)
    drawItemAt(g, itemId, x + 9, y + 2)
    g.drawCenteredString(font, label, x + Math.floor(w / 2), y + 20, sel ? TH.gold : (hov ? TH.text : TH.dim))
    if (sel) joinTabToPanel(g, x, y, w, h)
  }

  // 활성 탭의 오른쪽 테두리를 지워 인벤토리 판과 이어지게 한다.
  // (탭 오른쪽 2px 만 탭 몸통 색으로 덮고, 판의 테두리는 그대로 둔다 — 판을 뚫지 않는다)
  function joinTabToPanel(g, x, y, w, h) {
    // 메이플 탭 텍스처는 오른쪽 면이 평평해 창과 그대로 이어진다 (덧칠 없음)
    return
  }

  function drawTabStrip(g, font, px, py, activeId, mx, my, areas) {
    var sx = tabX(px)
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i]
      var r = { x: sx, y: py + 6 + i * TAB_STEP, w: TAB_W, h: TAB_H }
      var sel = (t.id === activeId)
      var hov = hit(mx, my, r.x, r.y, r.w, r.h)
      drawSideTab(g, font, r.x, r.y, r.w, r.h, t.label, t.icon, sel, hov)
      if (areas && !sel) {
        (function (id) {
          areas.push({ x: r.x, y: r.y, w: r.w, h: r.h, fn: function () { tapTab(id) } })
        })(t.id)
      }
    }
  }

  // ══════════════════════════════════════════════
  // 화면 전환
  // ══════════════════════════════════════════════
  function chat(text) {
    try {
      mc.player.displayClientMessage(Text.of(String(text)), false)
      return
    } catch (e) {}
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) {}
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  function openCharacterTab() {
    try {
      if (McInventoryScreen) {
        mc.setScreen(new McInventoryScreen(mc.player))
        return true
      }
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    return false
  }

  function openLifeTab() {
    try {
      mc.player.sendData('life:request_open', {})
      return true
    } catch (e) {}
    chat('[생활] 생활 화면을 열지 못했습니다. /생활 을 입력해 보세요.')
    return false
  }

  function openShopTab() {
    try {
      mc.player.sendData('shop:refresh', {})
      return true
    } catch (e) {}
    return runCommand('상점')
  }

  // 키바인딩 이름으로 키를 눌러 준다 — 이름에 parts 가 모두 들어간 첫 키
  function pressKeyByName(parts) {
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      var maps = mc.options.keyMappings
      var n = maps.length
      for (var i = 0; i < n; i++) {
        var k = maps[i]
        var nm = String(k.getName()).toLowerCase()
        var all = true
        for (var j = 0; j < parts.length; j++) {
          if (nm.indexOf(parts[j]) < 0) all = false
        }
        if (!all) continue
        var key = k.getKey()
        try {
          KeyMapping.click(key)
          return true
        } catch (e1) {
          try {
            KeyMapping.set(key, true)
            KeyMapping.set(key, false)
            return true
          } catch (e2) {}
        }
      }
    } catch (e) {}
    return false
  }

  // 지도: Xaero 우선, 없으면 FTB Chunks
  function openMapTab() {
    // ① Xaero's World Map 전체 지도
    try {
      var GuiMap = Java.loadClass('xaero.map.gui.GuiMap')
      var scr = null
      try { scr = new GuiMap(null) } catch (e1) { scr = null }
      if (!scr) { try { scr = new GuiMap(mc.screen) } catch (e2) { scr = null } }
      if (!scr) { try { scr = new GuiMap() } catch (e3) { scr = null } }
      if (scr) {
        mc.setScreen(scr)
        return true
      }
    } catch (e) {}
    // ② FTB Chunks 전체 지도 (월드 맵이 없을 때)
    try {
      var LMS = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.LargeMapScreen')
      if (LMS.openMap()) return true
    } catch (e2) {}
    // ③ Xaero 미니맵만 있는 경우 — 키바인딩으로 지도/웨이포인트/확대를 눌러 본다
    try { mc.setScreen(null) } catch (e3) {}
    if (pressKeyByName(['xaero', 'map'])) return true
    if (pressKeyByName(['xaeroworldmap'])) return true
    if (pressKeyByName(['xaero', 'waypoint'])) return true
    if (pressKeyByName(['xaero', 'enlarge'])) return true
    if (pressKeyByName(['ftbchunks', 'map'])) return true
    chat('[지도] 지도 화면을 열지 못했습니다. Xaero 지도/미니맵 모드의 단축키(M 등)를 확인해 주세요.')
    return false
  }

  // 파티: FTB Teams GUI
  function openPartyTab() {
    try {
      var OpenGUIMessage = Java.loadClass('dev.ftb.mods.ftbteams.net.OpenGUIMessage')
      OpenGUIMessage.sendToServer()
      return true
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    if (pressKeyByName(['ftbteams'])) return true
    chat('[파티] FTB Teams 창을 열지 못했습니다. FTB Teams 모드가 설치돼 있는지 확인해 주세요.')
    return false
  }

  var returnWatch = { active: false, seenSub: false, ticks: 0 }

  function armReturnToChar() {
    returnWatch.active = true
    returnWatch.seenSub = false
    returnWatch.ticks = 0
  }

  function disarmReturnToChar() {
    returnWatch.active = false
    returnWatch.seenSub = false
    returnWatch.ticks = 0
  }

  function tapTab(id) {
    if (id === 'character') { disarmReturnToChar(); return openCharacterTab() }
    if (id === 'life') { armReturnToChar(); return openLifeTab() }
    if (id === 'shop') { armReturnToChar(); return openShopTab() }
    if (id === 'map') { armReturnToChar(); return openMapTab() }
    if (id === 'party') { armReturnToChar(); return openPartyTab() }
    return false
  }

  // ══════════════════════════════════════════════
  // 인벤토리 위 프로필 바 + 왼쪽 탭
  // ══════════════════════════════════════════════
  var barInfo = null // { total: n, levelsText: '' }
  var barRequestAt = 0

  function requestBarInfo() {
    var now = Date.now()
    if (now - barRequestAt < 4000) return
    barRequestAt = now
    try { mc.player.sendData('life:bar', {}) } catch (e) {}
  }

  var loggedScreens = {}
  var loggedInitOnce = false
  var loggedRenderOnce = false

  var CuriosScreenCls = null
  try { CuriosScreenCls = Java.loadClass('top.theillusivec4.curios.client.gui.CuriosScreen') } catch (eCurios) {}

  function screenClassName(scr) {
    if (!scr) return ''
    try { return String(scr.getClass().getName()) } catch (e) {}
    try { return String(scr) } catch (e2) {}
    return ''
  }

  function isInventoryScreen(scr) {
    if (!scr) return false
    try { if (scr instanceof McInventoryScreen) return true } catch (e1) {}
    try { if (CuriosScreenCls && (scr instanceof CuriosScreenCls)) return true } catch (e2) {}
    var n = screenClassName(scr)
    return n.indexOf('InventoryScreen') >= 0 || n.indexOf('CuriosScreen') >= 0
  }

  function evScreen(event) {
    try { if (event && event.screen) return event.screen } catch (e) {}
    try { if (event && event.getScreen) return event.getScreen() } catch (e2) {}
    return (mc && mc.screen) ? mc.screen : null
  }

  function evGui(event) {
    try { if (event && event.guiGraphics) return event.guiGraphics } catch (e) {}
    try { if (event && event.getGuiGraphics) return event.getGuiGraphics() } catch (e2) {}
    return null
  }

  function evMouseX(event) {
    try { if (event && event.getMouseX) return Number(event.getMouseX()) } catch (e) {}
    try { return Number(event.mouseX) || 0 } catch (e2) {}
    return 0
  }

  function evMouseY(event) {
    try { if (event && event.getMouseY) return Number(event.getMouseY()) } catch (e) {}
    try { return Number(event.mouseY) || 0 } catch (e2) {}
    return 0
  }

  function invGeom(scr) {
    var w = 176
    var h = 166
    var left = 0
    var top = 0
    var sw = 0
    var sh = 0
    try { sw = Number(scr.width) } catch (e0) { sw = 0 }
    try { sh = Number(scr.height) } catch (e1) { sh = 0 }
    var got = false
    try {
      w = Number(scr.getXSize()) || 176
      h = Number(scr.getYSize()) || 166
      left = Number(scr.getGuiLeft())
      top = Number(scr.getGuiTop())
      got = !isNaN(left) && !isNaN(top)
    } catch (e2) { got = false }
    if (!got) {
      left = Math.floor((sw - w) / 2)
      top = Math.floor((sh - h) / 2)
    }
    return { left: left, top: top, w: w, h: h, sw: sw, sh: sh }
  }

  // 탭 레일은 인벤토리 판 위 테두리에 맞춰 시작한다 (165px = 판 높이 166px 안쪽)
  function invTabStartY(geo) {
    var sy = geo.top
    if (sy + TAB_TOTAL > geo.sh - 1) sy = geo.sh - 1 - TAB_TOTAL
    if (sy < 0) sy = 0
    return sy
  }

  function playerName() {
    try { return String(mc.player.getName().getString()) } catch (e) {}
    try { return String(mc.player.username) } catch (e2) {}
    return ''
  }

  // ══════════════════════════════════════════════
  // 확장 인벤토리 창 — 바닐라 176x166 바깥 4면만 덧그린다
  //   좌우 +12 · 위 +30(캐릭터 헤더) · 아래 +10  → 창 200 x 206
  //   슬롯(46칸)은 1px 도 가리지 않는다.
  // ══════════════════════════════════════════════
  var INV_SIDE = 12
  var INV_TOP = 30
  var INV_BOT = 10

  function invFrameGeom(geo) {
    return {
      x: geo.left - INV_SIDE,
      y: geo.top - INV_TOP,
      w: geo.w + INV_SIDE * 2,
      h: geo.h + INV_TOP + INV_BOT
    }
  }

  // 상단 캐릭터 헤더 — 이름 · 생활 Lv · 프로필 ▶ (누르면 /프로필)
  function drawInvHeader(g, font, f, hov) {
    var total = barInfo ? (Number(barInfo.total) || 0) : 0
    var cy = f.y + 11
    var x = f.x + 14
    var name = fitText(font, playerName(), 96)
    g.drawString(font, name, x, cy, TH.headText)
    var lv = '생활 Lv ' + total
    g.drawString(font, lv, x + font.width(name) + 10, cy, TH.headGold)
    var right = '프로필 >'
    var rx = f.x + f.w - 14 - font.width(right)
    g.drawString(font, right, rx, cy, hov ? TH.headText : TH.headDim)
    if (skOn()) {
      skBlit(g, SK.FR, rx - 27, f.y + 7, 16, 16, SKU.leaf[0], SKU.leaf[1], 24, 24)
    }
  }

  function drawInventoryOverlay(g, scr, mx, my) {
    var font = mc.font
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    if (!skWindow(g, f.x, f.y, f.w, f.h, INV_SIDE, INV_TOP, INV_BOT)) {
      // 폴백 — 텍스처가 없으면 크림 단색 창
      g.fill(f.x, f.y, f.x + f.w, f.y + f.h, TH.panelTop)
      drawBoxBorder(g, f.x, f.y, f.w, f.h, TH.brass)
      g.fill(f.x + 1, f.y + 1, f.x + f.w - 1, f.y + 2, TH.hi)
      g.fill(f.x + 1, f.y + 4, f.x + f.w - 1, f.y + INV_TOP - 2, TH.headerTop)
    }
    drawInvHeader(g, font, f, hit(mx, my, f.x, f.y, f.w, INV_TOP))
    // 왼쪽 5탭 — 창 왼쪽 테두리에 틈 없이
    var sx = f.x - TAB_W
    var sy = f.y + 7
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i]
      var ty = sy + i * TAB_STEP
      drawSideTab(g, font, sx, ty, TAB_W, TAB_H, t.label, t.icon, t.id === 'character', hit(mx, my, sx, ty, TAB_W, TAB_H))
    }
  }

  function invHitTest(mx, my, scr) {
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    if (hit(mx, my, f.x, f.y, f.w, INV_TOP)) return 'profile'
    var sx = f.x - TAB_W
    var sy = f.y + 7
    for (var i = 0; i < TABS.length; i++) {
      var ty = sy + i * TAB_STEP
      if (hit(mx, my, sx, ty, TAB_W, TAB_H)) return TABS[i].id
    }
    return ''
  }

  // ══════════════════════════════════════════════
  // 생활 숙련 화면
  // ══════════════════════════════════════════════
  var LS_PW = 452
  var LS_PH = 290
  var lastSkill = 'farming'

  function panelGeom(sw, sh, w, h) {
    var px = Math.floor((sw - w) / 2)
    var py = Math.floor((sh - h) / 2)
    var minX = TAB_W + 4
    if (px < minX) px = minX
    if (py < 4) py = 4
    if (py + h > sh - 4) py = sh - h - 4
    if (py < 4) py = 4
    return { px: px, py: py }
  }

  function nodePos(i, cx, cy, r) {
    var deg = 225 - i * (282 / 9)
    var rad = deg * Math.PI / 180
    return { x: Math.round(cx + r * Math.cos(rad)), y: Math.round(cy - r * Math.sin(rad)) }
  }

  function openLifeScreen(data) {
    var skills = S.parseSkills(nbtStr(data, 'levelsText'))
    var statusMsg = nbtStr(data, 'statusMsg')
    var total = S.stageSum(skills)
    var clickAreas = []
    var selected = lastSkill
    if (!S.skillById(selected)) selected = 'farming'

    function currentOf(id) {
      var c = skills[id]
      if (!c) return { level: 1, xp: 0 }
      return c
    }

    // 구리 게이지 + 이끝 에메랄드 (다 채우면 전체 에메랄드)
    function drawGauge(g, x, y, w, h, pct) {
      if (skBar(g, x, y, w, h, pct, pct >= 100 ? 2 : 0)) return
      g.fill(x, y, x + w, y + h, TH.barBg)
      drawBoxBorder(g, x, y, w, h, TH.barEdge)
      var iw = w - 2
      var fw = Math.floor(iw * pct / 100)
      if (fw <= 0) return
      if (fw > iw) fw = iw
      if (pct >= 100) {
        vgrad(g, x + 1, y + 1, fw, h - 2, (0xFF3FBF7F | 0), TH.emeraldDk)
      } else {
        vgrad(g, x + 1, y + 1, fw, h - 2, TH.barCopperHi, TH.barCopper)
        var tip = fw >= 4 ? 2 : 1
        g.fill(x + 1 + fw - tip, y + 1, x + 1 + fw, y + h - 1, TH.emerald)
      }
      g.fill(x + 1, y + 1, x + 1 + fw, y + 2, (0x50FFF4D0 | 0))
    }

    function drawCards(g, font, px, py, mx, my) {
      var y = py + 30
      var cw = 68
      var ch = 46
      for (var i = 0; i < S.SKILLS.length; i++) {
        var sk = S.SKILLS[i]
        var x = px + 12 + i * 72
        var cur = currentOf(sk.id)
        var on = (sk.id === selected)
        var hov = hit(mx, my, x, y, cw, ch)
        if (!skCard(g, x, y, cw, ch, on ? 'selected' : (hov ? 'hover' : 'normal'), 'leather')) {
          vgrad(g, x, y, cw, ch, on ? TH.cardSel : TH.card, on ? TH.cardSelBot : TH.cardBot)
          drawBoxBorder(g, x, y, cw, ch, on ? TH.cardSelB : (hov ? TH.brass : TH.cardB))
          if (on) {
            g.fill(x + 1, y + 1, x + cw - 1, y + 2, TH.hi)
            g.fill(x + 1, y + ch - 2, x + cw - 1, y + ch - 1, (0x30E8890C | 0))
          }
          drawCornerTicks(g, x + 2, y + 2, cw - 4, ch - 4, on ? TH.brassHi : TH.copperDk, 3)
        }
        drawItemAt(g, sk.icon, x + 5, y + 6)
        g.drawString(font, sk.name, x + 24, y + 5, TH.text)
        var pct = S.percentOf(sk.id, cur.level, cur.xp)
        var pctText = pct >= 100 ? 'MAX' : (pct + '%')
        g.drawString(font, pctText, x + cw - 5 - font.width(pctText), y + 5, pct >= 100 ? TH.emeraldText : (on ? TH.gold : TH.dim))
        // 10단계는 "10 절대장인" 이 카드 밖으로 넘치므로 등급만 적는다 (MAX 배지·다이얼의 10 이 단계를 보여 준다)
        var lvText = cur.level >= S.MAX_LEVEL ? S.levelName(cur.level) : (cur.level + ' ' + S.levelName(cur.level))
        g.drawString(font, fitText(font, lvText, cw - 27), x + 24, y + 18, TH.dim)
        // 진행 바 — 구리 게이지 + 에메랄드 이끝
        drawGauge(g, x + 5, y + 34, cw - 10, 5, pct);
        (function (id) {
          clickAreas.push({
            x: x, y: y, w: cw, h: ch,
            fn: function () {
              selected = id
              lastSkill = id
            }
          })
        })(sk.id)
      }
    }

    function drawRing(g, font, px, py, mx, my) {
      var sk = S.skillById(selected)
      var cur = currentOf(selected)
      var cx = px + 106
      var cy = py + 178
      var R = 66

      // 연결선 — 지나온 구간은 에메랄드, 남은 구간은 어두운 구리
      for (var i = 0; i < 9; i++) {
        var a = nodePos(i, cx, cy, R)
        var b = nodePos(i + 1, cx, cy, R)
        drawLine(g, a.x, a.y, b.x, b.y, (i < cur.level - 1) ? TH.lineOn : TH.lineOff, 3)
      }

      // 가운데 압력 게이지 다이얼 (텍스처) — 없으면 청동 링으로
      if (!skDial(g, cx, cy)) {
        fillCircle(g, cx, cy, 47, TH.out, 1)
        fillCircle(g, cx, cy, 46, TH.brass, 1)
        fillCircle(g, cx, cy, 44, (0xFFE4E9F1 | 0), 1)
        fillCircle(g, cx, cy, 43, TH.copper, 1)
        fillCircle(g, cx, cy, 41, (0xFFE7EBF2 | 0), 1)
        fillCircle(g, cx, cy, 39, (0xFFE9EEF5 | 0), 1)
        drawRivet(g, cx - 42, cy)
        drawRivet(g, cx + 42, cy)
      }

      // 아이콘 + 단계 숫자
      drawItemScaled(g, sk.icon, cx - 14, cy - 20, 1.4)
      drawTextScaled(g, font, String(cur.level), cx + 8, cy - 30, 1.8, TH.gold)

      // 단계 · 숙련치 (청동 다이얼 안 — "농사 1단계 왕초보 / 숙련치 0 / 182")
      var need = cur.level >= S.MAX_LEVEL ? 0 : S.needFor(selected, cur.level)
      var nameText = cur.level >= S.MAX_LEVEL
        ? (sk.name + ' ' + S.levelName(cur.level))
        : (sk.name + ' ' + cur.level + '단계 ' + S.levelName(cur.level))
      g.drawCenteredString(font, fitText(font, nameText, 84), cx, cy + 2, TH.text)
      var xpText = cur.level >= S.MAX_LEVEL ? '최고 단계' : ('숙련치 ' + cur.xp + '/' + need)
      g.drawCenteredString(font, xpText, cx, cy + 14, TH.dim)
      // 다이얼 아래 작은 황동 눈금
      g.fill(cx - 1, cy + 31, cx + 2, cy + 32, TH.brass)
      g.fill(cx, cy + 30, cx + 1, cy + 33, TH.brass)

      // 단계 노드 — 완료=에메랄드/청동, 현재=빛나는 황동, 미완료=다크 아이언
      for (var n = 0; n < S.MAX_LEVEL; n++) {
        var p = nodePos(n, cx, cy, R)
        var done = (n + 1) < cur.level
        var on = (n + 1) === cur.level
        var fill = on ? TH.nodeOn : (done ? TH.nodeDone : TH.nodeOff)
        var border = on ? TH.nodeOnB : (done ? TH.nodeDoneB : TH.nodeOffB)
        if (on) {
          fillCircle(g, p.x, p.y, 15, (0x30FFD166 | 0), 1)
          fillCircle(g, p.x, p.y, 13, (0x20FFD166 | 0), 1)
        }
        if (!skNode(g, p.x, p.y, on, done)) {
          fillCircle(g, p.x, p.y, 11, border, 1)
          fillCircle(g, p.x, p.y, 9, fill, 1)
          if (!on) drawCornerTicks(g, p.x - 4, p.y - 4, 8, 8, done ? (0x602E8F62 | 0) : (0x30E8890C | 0), 2)
        }
        g.drawCenteredString(font, String(n + 1), p.x, p.y - 4, on ? (0xFF2E3A4E | 0) : (done ? TH.emeraldText : TH.dim))
      }
    }

    function drawDetail(g, font, px, py, mx, my, sw, sh) {
      var sk = S.skillById(selected)
      var cur = currentOf(selected)
      var x = px + 192
      var w = 248
      var y = py + 84
      var maxLevel = S.MAX_LEVEL
      var need = cur.level >= maxLevel ? 0 : S.needFor(selected, cur.level)
      var left = need > 0 ? Math.max(0, need - cur.xp) : 0

      // 팔 때 받는 값
      g.drawString(font, '팔 때 받는 값', x, y, TH.text)
      var bonus = S.bonusPct(cur.level)
      var next = S.nextBonusPct(cur.level)
      var bonusText = cur.level >= maxLevel ? (bonus + '%') : (bonus + '% > ' + next + '%')
      g.drawString(font, bonusText, x + w - font.width(bonusText), y, TH.gold)
      y += 11
      g.fill(x, y, x + w, y + 1, TH.copper)
      g.fill(x, y + 1, x + w, y + 2, (0x30000000 | 0))
      y += 7

      // 지금 할 일 — 앰버-브론즈 상자
      g.drawString(font, '지금 할 일', x, y, TH.text)
      var rightText = cur.level >= maxLevel ? '최고 단계' : (cur.xp + ' / ' + need)
      g.drawString(font, rightText, x + w - font.width(rightText), y, TH.dim)
      y += 12

      var boxH = 26
      if (!skBox(g, x, y, w, boxH, TH.notice)) {
        g.fill(x, y, x + w, y + boxH, TH.notice)
        drawBoxBorder(g, x, y, w, boxH, TH.noticeB)
        g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x30FFD98A | 0))
        g.fill(x + 1, y + boxH - 2, x + w - 1, y + boxH - 1, (0x30000000 | 0))
        drawCornerTicks(g, x + 2, y + 2, w - 4, boxH - 4, (0x60E8890C | 0), 3)
      }
      var todo
      if (cur.level >= maxLevel) {
        todo = '10단계 절대장인입니다. 더 오를 단계가 없습니다.'
      } else if (left <= 0) {
        todo = sk.todo + ' 다음 행동에서 바로 승급합니다.'
      } else {
        todo = sk.todo + ' 한 번에 +' + sk.per + ' · ' + Math.ceil(left / sk.per) + '번 남았습니다.'
      }
      var lines = wrapText(font, todo, w - 10)
      for (var i = 0; i < 2 && i < lines.length; i++) {
        g.drawString(font, lines[i], x + 5, y + 4 + i * 10, TH.noticeText)
      }
      var noticeHover = hit(mx, my, x, y, w, boxH)
      y += boxH + 4

      // 인정되는 행동 (3줄) — 넘치는 설명은 상자에 마우스를 올리면 보인다
      var acc = wrapText(font, sk.accept, w)
      for (var j = 0; j < 3 && j < acc.length; j++) {
        g.drawString(font, acc[j], x, y + j * 9, TH.dim)
      }
      y += 3 * 9 + 4

      g.fill(x, y, x + w, y + 1, (0xFFC3CBD9 | 0))
      y += 5

      // 승급 순서
      g.drawString(font, '승급 순서', x, y, TH.text)
      var orderText = '지금은 숙련치만 채우면 됩니다'
      g.drawString(font, orderText, x + w - font.width(orderText), y, TH.faint)
      y += 11
      y += 2
      g.drawString(font, '1. 숙련치 채우기', x + 2, y, TH.dim)
      if (cur.level < maxLevel) {
        drawGauge(g, x + 2, y + 12, w - 4, 4, S.percentOf(selected, cur.level, cur.xp))
      }
      y += 19

      // 단계 보상
      var titles = S.titlesOf(selected)
      g.drawString(font, '단계 보상', x, y, TH.text)
      var owned = 0
      for (var t = 0; t < titles.length; t++) if (cur.level >= titles[t][0]) owned++
      var rewardText = owned + ' / ' + titles.length
      g.drawString(font, rewardText, x + w - font.width(rewardText), y, TH.dim)
      y += 15
      for (var k = 0; k < titles.length; k++) {
        var lv = titles[k][0]
        var have = cur.level >= lv
        var row = lv + '단계  ' + titles[k][1]
        if (have) {
          // 받은 칭호 — 황동 표식 + 골드 글자
          g.fill(x, y + k * 11 + 2, x + 3, y + k * 11 + 6, TH.brassHi)
          g.fill(x, y + k * 11 + 2, x + 1, y + k * 11 + 3, (0x80FFF6D8 | 0))
        } else {
          g.fill(x, y + k * 11 + 3, x + 2, y + k * 11 + 5, TH.copperDk)
        }
        g.drawString(font, row, x + 5, y + k * 11, have ? TH.gold : TH.faint)
      }

      if (noticeHover) {
        var full = []
        full.push({ text: sk.name + ' · 지금 할 일', color: TH.gold })
        var all = wrapText(font, todo, 190)
        for (var q = 0; q < all.length; q++) full.push({ text: all[q], color: TH.noticeText })
        full.push({ text: '', color: TH.dim })
        var accAll = wrapText(font, sk.accept, 190)
        for (var r = 0; r < accAll.length; r++) full.push({ text: accAll[r], color: TH.dim })
        drawTooltip(g, font, mx, my, sw, sh, full)
      }
    }

    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },

      renderBackground(g, mx, my, pt) {},

      render(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
        clickAreas.length = 0
        var font = this.font
        var geo = panelGeom(this.width, this.height, LS_PW, LS_PH)
        var px = geo.px
        var py = geo.py

        drawPanel(g, px, py, LS_PW, LS_PH)

        // 판 이음매 — 카드 줄 아래 가로 홈, 원형 링과 상세 사이 세로 홈
        g.fill(px + 8, py + 80, px + LS_PW - 8, py + 81, (0xFFC3CBD9 | 0))
        g.fill(px + 8, py + 81, px + LS_PW - 8, py + 82, (0x30000000 | 0))
        g.fill(px + 187, py + 34, px + 188, py + LS_PH - 10, (0x60A9B5C8 | 0))
        g.fill(px + 188, py + 34, px + 189, py + LS_PH - 10, (0x30000000 | 0))

        g.drawString(font, '생활 숙련', px + 16, py + 12, TH.headText)

        var sumText = '단계 합 ' + S.stageSum(skills) + ' / ' + (S.SKILLS.length * S.MAX_LEVEL)
        g.drawString(font, sumText, px + LS_PW - 44 - font.width(sumText), py + 12, TH.headDim)

        var closeX = px + LS_PW - 21
        var closeY = py + 7
        drawCloseButton(g, font, closeX, closeY, hit(mx, my, closeX, closeY, 13, 13))
        clickAreas.push({ x: closeX, y: closeY, w: 13, h: 13, fn: function () { mc.setScreen(null) } })

        drawCards(g, font, px, py, mx, my)
        drawRing(g, font, px, py, mx, my)
        drawDetail(g, font, px, py, mx, my, this.width, this.height)

        if (statusMsg) {
          g.drawString(font, fitText(font, statusMsg, LS_PW - 30), px + 14, py + LS_PH - 13, TH.gold)
        }

        drawTabStrip(g, font, px, py, 'life', mx, my, clickAreas)
      },

      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        for (var i = clickAreas.length - 1; i >= 0; i--) {
          var a = clickAreas[i]
          if (hit(mx, my, a.x, a.y, a.w, a.h)) {
            a.fn()
            return true
          }
        }
        return false
      },

      isPauseScreen() {
        return false
      }
    }, Text.of('생활 숙련'))
  }

  // ══════════════════════════════════════════════
  // 위치 공유 HUD (파티가 아니어도 공유)
  // ══════════════════════════════════════════════
  var sharedPos = []
  var sharedAt = 0

  var DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

  function myDim() {
    var d = ''
    try { d = String(mc.level.dimension().location()) } catch (e) { d = '' }
    return d
  }

  function myPos() {
    try { return { x: Number(mc.player.getX()), y: Number(mc.player.getY()), z: Number(mc.player.getZ()) } } catch (e) {}
    return null
  }

  function drawSharedHud(g, font) {
    if (!sharedPos.length) return
    if (Date.now() - sharedAt > 15000) {
      sharedPos = []
      return
    }
    var me = myPos()
    var dim = myDim()
    var rows = sharedPos.length > 6 ? 6 : sharedPos.length
    var x = 4
    var y = 4
    var w = 96
    var h = 13 + rows * 10
    g.fill(x, y, x + w, y + h, (0xE8F2F6FC | 0))
    drawBoxBorder(g, x, y, w, h, TH.brass)
    g.fill(x + 1, y + 1, x + w - 1, y + 2, TH.hi)
    g.fill(x + 1, y + 12, x + w - 1, y + 13, (0xFFC3CBD9 | 0))
    drawCornerTicks(g, x + 2, y + 2, w - 4, h - 4, (0x60E8890C | 0), 3)
    g.drawString(font, '공유 위치', x + 4, y + 3, TH.gold)

    for (var i = 0; i < rows; i++) {
      var e = sharedPos[i]
      var ly = y + 14 + i * 10
      var name = fitText(font, e.name, 44)
      g.drawString(font, name, x + 4, ly, TH.text)
      var info = ''
      if (me && dim && e.dim === dim) {
        var dx = e.x - me.x
        var dz = e.z - me.z
        var dist = Math.round(Math.sqrt(dx * dx + dz * dz))
        var ang = Math.atan2(dx, -dz) * 180 / Math.PI
        var idx = Math.round((ang < 0 ? ang + 360 : ang) / 45) % 8
        info = DIRS[idx] + ' ' + dist + 'm'
      } else {
        info = '다른 차원'
      }
      g.drawString(font, info, x + w - 4 - font.width(info), ly, TH.emeraldText)
    }
  }

  // ══════════════════════════════════════════════
  // 이벤트 등록
  // ══════════════════════════════════════════════
  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, event => safe(label, () => fn(event)))
      return true
    } catch (e) {
      console.error(logTag + className + ' 등록 실패: ' + e)
      return false
    }
  }

  function hideRecipeBookButton(scr) {
    try {
      var inv = invRect(scr)
      if (!inv) return
      var list = scr.renderables
      if (!list || typeof list.size !== "function") return
      for (var i = 0; i < list.size(); i++) {
        var w = list.get(i)
        if (!w) continue
        var ww = Number(typeof w.getWidth === "function" ? w.getWidth() : w.width)
        var wh = Number(typeof w.getHeight === "function" ? w.getHeight() : w.height)
        var wx = Number(typeof w.getX === "function" ? w.getX() : w.x)
        var wy = Number(typeof w.getY === "function" ? w.getY() : w.y)
        if (ww === 20 && wh === 18 &&
            Math.abs(wx - (inv.left + 104)) <= 4 &&
            Math.abs(wy - (inv.top + 61)) <= 4) {
          w.visible = false
          w.active = false
        }
      }
    } catch (e) {}
  }

  // 1) 인벤토리 — 그리기 + 클릭 + 데이터 요청
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Init$Post', 'inv_init', event => {
    var scr = evScreen(event)
    if (!loggedInitOnce) {
      loggedInitOnce = true
      console.info(logTag + 'ScreenEvent$Init$Post fired: ' + screenClassName(scr))
    }
    if (!isInventoryScreen(scr)) return
    hideRecipeBookButton(scr)
    requestBarInfo()
  })

  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', 'inv_render', event => {
    var scr = evScreen(event)
    if (!loggedRenderOnce) {
      loggedRenderOnce = true
      console.info(logTag + 'ScreenEvent$Render$Post fired: ' + screenClassName(scr))
    }
    if (!isInventoryScreen(scr)) return
    hideRecipeBookButton(scr)
    var g = evGui(event)
    if (!g) return
    var mx = evMouseX(event)
    var my = evMouseY(event)
    drawInventoryOverlay(g, scr, mx, my)
  })

  try {
    ClientEvents.tick(event => {
      if (!mc) return
      if (mc.screen) {
        var cn = screenClassName(mc.screen)
        if (cn && !loggedScreens[cn]) {
          loggedScreens[cn] = true
          console.info(logTag + 'ClientEvents.tick screen: ' + cn + ' (inv=' + isInventoryScreen(mc.screen) + ')')
        }
      }
      if (returnWatch.active) {
        returnWatch.ticks += 1
        if (mc.screen && !isInventoryScreen(mc.screen)) {
          returnWatch.seenSub = true
        } else if (!mc.screen && (returnWatch.seenSub || returnWatch.ticks >= 4)) {
          disarmReturnToChar()
          openCharacterTab()
        } else if (mc.screen && isInventoryScreen(mc.screen) && returnWatch.seenSub) {
          disarmReturnToChar()
        } else if (!returnWatch.seenSub && returnWatch.ticks > 100) {
          disarmReturnToChar()
        }
      }
    })
  } catch (eTick) {}

  onNative('net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', 'inv_click', event => {
    var scr = evScreen(event)
    if (!isInventoryScreen(scr)) return
    var button = 0
    try { button = typeof event.getButton === 'function' ? Number(event.getButton()) : Number(event.button) } catch (e1) {}
    if (button !== 0) return
    var mx = evMouseX(event)
    var my = evMouseY(event)
    var act = invHitTest(mx, my, scr)
    if (!act) return
    try { event.setCanceled(true) } catch (e3) {}
    if (act === 'profile') {
      armReturnToChar()
      runCommand('프로필')
      return
    }
    if (act === 'character') return
    tapTab(act)
  })

  // 2) 위치 공유 HUD
  onNative('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', 'hud', event => {
    var g = null
    try { g = event.getGuiGraphics() } catch (e) {}
    if (!g) return
    if (!mc || !mc.player) return
    try { if (mc.options.hideGui) return } catch (e1) {}
    if (!sharedPos.length) return
    drawSharedHud(g, mc.font)
  })

  // 3) 서버 패킷
  NetworkEvents.dataReceived('life:open', event => safe('life_open', () => {
    mc.setScreen(openLifeScreen(event.data))
  }))

  NetworkEvents.dataReceived('life:bar_info', event => safe('life_bar', () => {
    barInfo = {
      total: nbtNum(event.data, 'total', 0),
      levelsText: nbtStr(event.data, 'levelsText')
    }
  }))

  NetworkEvents.dataReceived('life:pos', event => safe('life_pos', () => {
    var text = nbtStr(event.data, 'posText')
    var out = []
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var p = line.split('|')
      if (p.length < 5) continue
      out.push({
        name: String(p[0]),
        dim: String(p[1]),
        x: Number(p[2]) || 0,
        y: Number(p[3]) || 0,
        z: Number(p[4]) || 0
      })
    }
    sharedPos = out
    sharedAt = Date.now()
  }))

  console.info(logTag + '생활 숙련 클라이언트(v9 메이플 테마 + 확장 인벤토리 창) 준비 완료 (탭 ' + TABS.length + '개)')
})()
