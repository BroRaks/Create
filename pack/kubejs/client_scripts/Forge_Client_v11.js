// kubejs/client_scripts/Forge_Client_v7.js
// ⚒ 모루 강화 & 마법부여대 마력 각인 — 화면(클라이언트)
//
// 필요 파일 (v7 세트로 같이 넣어 주세요)
//   kubejs/startup_scripts/Forge_Shared_v3.js   (v3 그대로 — 바뀜 없음)
//   kubejs/server_scripts/Forge_Server_v6.js    (v6 그대로 — 바뀜 없음)
//   kubejs/client_scripts/Forge_Client_v7.js   ← 이 파일
//   kubejs/assets/kubejs/...                   ← Forge_GUI_Textures.zip 안의 assets 폴더 (v2 그대로)
//   kubejs/assets/minecraft/font/default.json + maplestory.ttf ← Steampunk_Font_Maplestory_v2.zip
//   이전 버전 파일(v1~v6)은 지워 주세요. 같이 있으면 아이템이 두 번 등록되고 이벤트도 두 번 걸립니다.
//   (startup 스크립트가 바뀌었으니 넣은 뒤 게임을 한 번 재시작해야 합니다)
//
// ── v7: 좌상단을 덮던 거대 사각형 전수 수정 + 단조 성공/실패·줄어드는 원 ──
//  1) 좌상단을 덮던 거대한 베이지 사각형 (형락님 사진 1000029990)
//     GuiGraphics.fill(x1, y1, x2, y2, col) 은 **끝점 두 개**를 받는데, v6 곳곳에서
//     fill(x, y, w, h, col) 처럼 폭·높이를 넘기고 있었습니다. 이때 x2(=w) 가 x1 보다
//     작으면 fill 이 좌표를 뒤집어 (x2..x1, y2..y1) 을 칠해서, 화면 절반을 덮는
//     사각형이 됩니다. 그래서 폰트·버튼은 멀쩡한데 좌상단만 거대한 베이지 판이 덮였습니다.
//     → fillRect(g, x, y, w, h, col) 헬퍼를 만들고, 이 파일의 g.fill 호출 112곳을 전수
//       감사해 폭·높이를 넘기던 곳을 모두 fillRect(또는 올바른 끝점)로 고쳤습니다.
//       검사: 끝점이 뒤집히거나(x2<=x1 / y2<=y1) 0폭인 fill 이 하나라도 있으면 실패하는
//       엄격 모의 fill 로 모든 화면·모든 해상도를 렌더해 확인합니다.
//  2) 단조 미니게임 — '탕!/식음' → '성공!/실패!' + 줄어드는 원 타이밍
//     달궈진 지점(목표 원) 바깥에서 안쪽으로 줄어드는 원이 목표 원 판정 구간에 들어온
//     순간, 목표 원 **안쪽**을 클릭해야 성공(+1%p)입니다. 너무 이르거나(원 밖 링),
//     늦거나(링이 지나감), 목표 원 밖을 누르면 실패(+0%p). 판정 구간에서는 목표 원과
//     링이 금빛·초록빛으로 반짝이고 '지금!' 안내가 뜹니다.
//  3) 마력 각인 창 — '교체하면 기존 각인은 사라집니다' 줄이 카드 아래로 잘리지 않게
//     카드 높이에 맞춰 아이콘·슬롯 간격을 줄이고, 안내 줄을 카드 안으로 당겼습니다.
//
// ── v6: 두 가지 화면 문제 수정 + 게임이 꺼지던 크래시 수정 ──────────
//  1) 크래시 — ReferenceError: "SL" is not defined (v5 #2444)
//     render 안에서 if 블록 안에 선언한 var SL 을 다음 if 블록에서 읽어서, [강화]를 누르면
//     게임이 죽었습니다. SL 을 render 맨 위에서 var SL = null 로 미리 선언하고 블록 안에서는
//     값만 넣도록 고쳤습니다. (KubeJS Rhino 는 블록 안 var 를 블록 밖에서 못 읽습니다)
//  2) 텍스처가 뭉개지고 겹쳐 보이던 문제
//     blitTex 가 9인자 blit(rl, x, y, u, v, w, h, texW, texH) 을 써서 확대/축소가 안 됐습니다.
//     512×288 패널을 460×262 창에 깔면 텍스처 좌상단만 1:1 로 잘려 테두리가 사라지고 속살만
//     늘어나 보였습니다. 11인자 blit(rl, x, y, destW, destH, u, v, srcW, srcH, texW, texH) 로
//     텍스처 전체를 목적 사각형에 맞춰 그립니다.
//  3) 글씨가 너무 두껍고 뭉개져 알아보기 힘들던 문제
//     g.drawString(font, s, x, y, color) 5인자는 그림자(dropShadow)가 기본 ON 이라 양피지 위
//     어두운 글씨에도 검은 그림자가 겹쳤습니다. drawStr / drawCenterStr 헬퍼를 두고
//     밝은 양피지 본문 글씨는 shadow=false, 어두운 네이비 헤더·무대·버튼 위 밝은 글씨만
//     shadow=true 로 그립니다. (폰트 팩도 Steampunk_Font_Maplestory_v2.zip 으로 교체)
//
// ── v4: 바닐라 모루·인챈트 진입점 제거 ──────
//  기본 강화 창·마력 각인 창 왼쪽 아래의 [바닐라 모루] / [바닐라 인챈트] 버튼을 없앴습니다.
//  (서버 v4 는 Shift+우클릭도 바닐라로 보내지 않으므로, 바닐라 모루·인챈트 화면으로
//   들어갈 수 있는 경로가 이 화면에 없습니다)
//
// ── v3: 전용 모루 단조 스테이지 + 달궈진 지점 5군데 미니게임 ──────────
//  1) 기본 강화 창에서 [강화]를 누르면, 기본 UI를 가리고 전용 단조 무대로 전환됩니다.
//     · 어두운 대장간 · 화로 불빛 · 중앙 아래 큼직한 모루 · 모루 위에 올려진 장비
//     · 상단: 장비 이름 / +N → +N+1 / 진행(1/5~5/5) / 보너스 +N%p / ESC 안내
//  2) 모루 위 장비 주변 랜덤 위치에 달궈진 지점이 하나씩, 총 5번 뜹니다.
//     · 지점은 1.15~1.25초 동안 백황색 → 주황 → 어두운 적색으로 식어 가며 크기도 줄어듭니다.
//     · 줄어드는 원이 목표 원 판정 구간에 들어온 순간 목표 원 안쪽을 클릭하면 성공! (+1%p)
//     · 너무 이르거나 늦거나 목표 원 밖을 클릭하면 실패! (+0%p), 바로 다음 지점으로 넘어갑니다.
//  3) 5타가 끝나면 forge:enhance 패킷(key·item·보호 토글·bonus)을 보내고 0.35초 여운 뒤,
//     이 모루 무대 위에서 바로 결과 팡! (성공 황금 / 유지 은빛 / 하락 주황 / 파괴 붉은 파편).
//  4) [확인] 버튼(결과 1.5초 뒤 활성) · 스테이지 클릭 · ESC 로 기본 강화 창에 돌아옵니다.
//     재료를 쓰기 전(패킷 전)에 ESC 를 누르면 재료가 들지 않습니다.
//  5) 효과음은 전부 try/catch — 소리가 안 나도 화면·로직은 절대 멈추지 않습니다.
//  6) 마력 각인 화면은 v2 그대로 + 짧은 보라·민트 플래시(0.7초).
//
// ── v3 GUI 텍스처 (Forge_GUI_Textures.zip → kubejs/assets/kubejs/textures/gui/) ──
//  forge_stage_bg.png  : 3D 대장간 배경 (모루 위에 장비를 얹고 두드리는 무대)
//  forge_panel_bg.png  : 강화/각인 창 (다크 네이비·골드 프레임 + 양피지 본문)
//  forge_pedestal.png  : 장비 전시대 (빛나는 마법진)
//  forge_btn_orange.png / forge_btn_gold.png : 입체 광택 버튼
//  forge_tab_on.png / forge_tab_off.png      : 탭
//  → 텍스처가 없으면 전부 기존 fill() 그림으로 자동 폴백합니다 (blit 실패해도 화면은 그대로).
//
// ── 최대 강화 +20 ────────────────────────────────────────────────
//  상단 별 게이지는 20성 (5개씩 4묶음, 메이플 스타포스 스타일)으로 그립니다.
//
// ── 디자인 (메이플 스타포스 느낌) ────────────────────────────────
//  바닐라 176×166 회색 창을 쓰지 않고, 화면을 넓게 쓰는 3단 RPG 창.
//    · 상단: 현재 단계 별(★) 게이지  ─ +N → +N+1
//    · 왼쪽: 보유 장비 리스트 (아이콘·+N·잠금)
//    · 가운데: 큼직한 장비 아이콘 + 강화 전 → 후 스탯 비교 + 마력 각인
//    · 오른쪽: 성공/유지/하락/파괴 4분할 확률 바 + 원·강화석 소모
//              + [파괴 방지석] [성공률 보석] ON/OFF 카드 + 큰 오렌지 [강화] 버튼
//   · 잉크 네이비 창틀 + 크림 양피지 본문 + 청동 테두리 + 황금 구분선
//   · 모든 그림은 fill/fillGradient 사각형으로만 그립니다 → 텍스처가 없어도 똑같이 보입니다.
//     (아이템 아이콘만 게임의 renderItem 사용)
//   · 파괴 확률이 있는데 방지석이 꺼져 있으면, 버튼을 한 번 더 눌러 확인해야 강화합니다.
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Forge] kubejs/startup_scripts/Forge_Shared_v3.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  // ══════════════════════════════════════════════════════════════
  // GUI 텍스처 (Forge_GUI_Textures.zip → kubejs/assets/kubejs/textures/gui/)
  //   없으면 기존 fill() 그림으로 자동 폴백한다.
  // ══════════════════════════════════════════════════════════════
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var TEX = {
    stage: 'kubejs:textures/gui/forge_stage_bg.png',
    panel: 'kubejs:textures/gui/forge_panel_bg.png',
    pedestal: 'kubejs:textures/gui/forge_pedestal.png',
    btnOrange: 'kubejs:textures/gui/forge_btn_orange.png',
    btnGold: 'kubejs:textures/gui/forge_btn_gold.png',
    tabOn: 'kubejs:textures/gui/forge_tab_on.png',
    tabOff: 'kubejs:textures/gui/forge_tab_off.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    stage: [1024, 576],
    panel: [512, 288],
    pedestal: [256, 256],
    btnOrange: [192, 48],
    btnGold: [192, 48],
    tabOn: [96, 28],
    tabOff: [96, 28],
    money: [32, 32]
  }
  var texCache = {}

  function texRL(name) {
    try {
      var path = TEX[name]
      if (!path || !McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      return new McRL(path)
    } catch (e) { return null }
  }

  function texReady(name) {
    if (texCache[name] !== undefined) return texCache[name]
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texCache[name] = ok
    return ok
  }

  function blitTex(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    //  v6: v5 의 9인자 blit(rl, x, y, u, v, w, h, texW, texH) 은 **확대/축소가 없다.**
    //  텍스처 좌상단에서 w×h 만큼만 1:1 로 잘라 그려서, 512×288 패널을 380×250 창에 깔면
    //  테두리가 잘리고 속살만 뭉개져 보였다(형락님 사진 2장의 증상).
    //  11인자 blit(rl, x, y, destW, destH, u, v, srcW, srcH, texW, texH) 로 텍스처 **전체**를
    //  목적 사각형에 맞춰 축소/확대한다.
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {
      // 구버전 대비 폴백 — 9인자(1:1) 는 잘라 그리므로 크기가 같을 때만 쓴다
      try {
        if (w0 === tw && h0 === th) {
          g.blit(rl, x0, y0, 0, 0, w0, h0, tw, th)
          return true
        }
      } catch (e2) {}
    }
    return false
  }

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Forge] ' + label + ': ' + e) }
    return undefined
  }

  // ══════════════════════════════════════════════════════════════
  // 색 — 잉크 네이비 · 양피지 크림 · 청동 · 엠버
  // ══════════════════════════════════════════════════════════════
  var T = {
    ink: (0xFF151A24 | 0),
    inkOut: (0xFF0E1219 | 0),
    navyTop: (0xFF2C3A54 | 0),
    navyBot: (0xFF1A2331 | 0),
    navyMid: (0xFF233048 | 0),
    bronze: (0xFFB98A4B | 0),
    bronzeDark: (0xFF8A6533 | 0),
    gold: (0xFFE8C07A | 0),
    goldLine: (0xFFD9AE63 | 0),
    goldDim: (0xFF9C7A45 | 0),

    cream: (0xFFF8F1E1 | 0),
    cream2: (0xFFF1E6D1 | 0),
    cream3: (0xFFE7D9BE | 0),
    cream4: (0xFFDCCBAB | 0),
    card: (0xFFFFFBF1 | 0),
    cardLine: (0xFFDCCBA9 | 0),

    text: (0xFF2B3240 | 0),
    textDim: (0xFF6E7787 | 0),
    textFaint: (0xFF9AA2AF | 0),
    textInv: (0xFFF5EEDF | 0),
    textInvDim: (0xFFB9C2D2 | 0),

    orange: (0xFFE8890C | 0),
    orangeHi: (0xFFF7A92F | 0),
    orangeLo: (0xFFC46F08 | 0),
    red: (0xFFC0392B | 0),
    redHi: (0xFFE05A4A | 0),
    redLo: (0xFF96281C | 0),
    green: (0xFF3E9E6A | 0),
    greenHi: (0xFF61C08D | 0),
    blue: (0xFF3B6FB5 | 0),
    steel: (0xFF4B586E | 0),
    steelHi: (0xFF697A94 | 0),
    teal: (0xFF2E8B8B | 0),
    purple: (0xFF8A5FB8 | 0),

    slotIn: (0xFF2A3243 | 0),
    slotIn2: (0xFF1E2532 | 0),
    slotLine: (0xFFBFAE8D | 0),
    white: (0xFFFFFFFF | 0),
    shadow: (0x44000000 | 0),
    shadowSoft: (0x22000000 | 0)
  }

  // 연출 전용 색 (ARGB)
  var FX = {
    gold: (0xFFFFD98A | 0),
    goldRGB: 0xFFD98A,
    goldFlashRGB: 0xF3C24A,
    cyan: (0xFF7FE3FF | 0),
    cyanRGB: 0x7FE3FF,
    silver: (0xFFCFE0F2 | 0),
    silverRGB: 0xCFE0F2,
    blueRGB: 0x6FA8DE,
    violet: (0xFF9B6FE0 | 0),
    violetRGB: 0x9B6FE0,
    mint: (0xFF6FE3C8 | 0),
    mintRGB: 0x6FE3C8,
    ember: (0xFFFF7A45 | 0),
    emberRGB: 0xFF7A45,
    blood: (0xFFE03A2E | 0),
    bloodRGB: 0xE03A2E
  }

  // ══════════════════════════════════════════════════════════════
  // 기본 유틸
  // ══════════════════════════════════════════════════════════════
  function clamp(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function clampInt(v, lo, hi) { return Math.floor(clamp(v, lo, hi)) }

  function mixColor(a, b, t) {
    var aa = a | 0
    var bb = b | 0
    var aA = (aa >>> 24) & 0xFF
    var aR = (aa >>> 16) & 0xFF
    var aG = (aa >>> 8) & 0xFF
    var aB = aa & 0xFF
    var bA = (bb >>> 24) & 0xFF
    var bR = (bb >>> 16) & 0xFF
    var bG = (bb >>> 8) & 0xFF
    var bB = bb & 0xFF
    var r = Math.round(aR + (bR - aR) * t)
    var g2 = Math.round(aG + (bG - aG) * t)
    var b2 = Math.round(aB + (bB - aB) * t)
    var a2 = Math.round(aA + (bA - aA) * t)
    return ((a2 << 24) | (r << 16) | (g2 << 8) | b2) | 0
  }

  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    var step = 2
    for (var i = 0; i < h; i += step) {
      var t = h <= step ? 0 : i / h
      var band = Math.min(step, h - i)
      g.fill(x, y + i, x + w, y + i + band, mixColor(topCol, botCol, t))
    }
  }

  function hgrad(g, x, y, w, h, leftCol, rightCol) {
    if (w <= 0 || h <= 0) return
    var step = 2
    for (var i = 0; i < w; i += step) {
      var t = w <= step ? 0 : i / w
      var band = Math.min(step, w - i)
      g.fill(x + i, y, x + i + band, y + h, mixColor(leftCol, rightCol, t))
    }
  }

  // 폭·높이로 그리는 사각형 — fill 은 끝점(x1,y1,x2,y2)을 받으므로 여기서만 폭을 더한다.
  //  w/h 가 0 이하면 아무것도 그리지 않는다 (뒤집힌 거대 사각형 방지).
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    g.fill(x0, y0, x0 + ww, y0 + hh, col)
    return true
  }

  function box(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    g.fill(x, y, x + w, y + 1, col)
    g.fill(x, y + h - 1, x + w, y + h, col)
    g.fill(x, y, x + 1, y + h, col)
    g.fill(x + w - 1, y, x + w, y + h, col)
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 3) {
      g.fill(x + i, y, x + Math.min(i + 2, w), y + 1, col)
    }
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (font.width(s) <= maxW) return s
    var out = s
    while (out.length > 1 && font.width(out + '…') > maxW) {
      out = out.substring(0, out.length - 1)
    }
    return out + '…'
  }

  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      var next = cur + ch
      if (font.width(next) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
      } else {
        cur = next
      }
      if (lines.length >= maxLines) break
    }
    if (cur && lines.length < maxLines) lines.push(cur)
    if (lines.length >= maxLines && font.width(s) > maxW) {
      lines[maxLines - 1] = fitText(font, lines[maxLines - 1] + '…', maxW)
    }
    return lines
  }

  function fmtMoney(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  function pct2(v) {
    var n = Number(v) || 0
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n))
    return String(Math.round(n * 100) / 100)
  }

  // ══════════════════════════════════════════════════════════════
  // 아이템
  // ══════════════════════════════════════════════════════════════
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

  var nameCache = {}

  function itemName(itemId) {
    var key = String(itemId || '')
    if (nameCache[key]) return nameCache[key]
    var st = safeItem(key)
    var out = key
    if (st) {
      try { out = String(st.getHoverName().getString()) } catch (e) {}
    }
    nameCache[key] = out
    return out
  }

  // 화폐 아이콘 — 상점과 같은 스팀펑크 황동 동전을 쓴다
  function drawMoneyIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 16))
    if (blitTex(g, 'money', x, y, s, s)) return true
    drawItem(g, 'minecraft:gold_ingot', x, y)
    return false
  }

  function drawItem(g, itemId, x, y) {
    var st = safeItem(itemId)
    if (!st) return
    try { g.renderItem(st, x, y) } catch (e) {}
  }

  function drawItemScaled(g, itemId, cx, cy, scale) {
    var st = safeItem(itemId)
    if (!st) return
    var half = 8 * scale
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  // ── 글자 ────────────────────────────────────────────────────────
  //  v6: g.drawString(font, s, x, y, color) 5인자는 dropShadow=true 가 기본이라
  //      양피지(밝은 크림) 위의 어두운 글씨에도 검은 그림자가 덧씌워져 글자가 두껍고
  //      뭉개져 보였다("글씨 폰트가 너무 두껍다해야하나 크다해야하나 알아보기가 힘들어").
  //      그래서 그림자를 켜고 끌 수 있는 헬퍼를 하나 두고, 모든 글자를 이걸로 그린다.
  //        · 밝은 양피지 위 어두운 글씨  → shadow = false  (또렷하게)
  //        · 어두운 네이비 헤더·버튼 위 밝은 글씨 → shadow = true
  //      g.drawString(Font, String, int, int, int, boolean) 는 1.21.1 GuiGraphics 에 있다.
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh)
        return
      }
    } catch (e0) {}
    try {
      g.drawString(font, s, x0, y0, (color | 0), sh)
      return
    } catch (e1) {}
    // 아주 예전 GuiGraphics(6번째 인자 없음)만 5인자로 폴백
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }

  // 가운데 정렬 — drawCenteredString 에는 그림자 인자가 없어서 직접 x 를 계산해 drawStr 로 그린다
  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = 0
    try { w = font.width(s) } catch (eW) { w = 0 }
    drawStr(g, font, s, Math.round(cx - w / 2), y, color, shadow)
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 두근두근 연출 엔진 — 시간 · 난수 · 효과음 · 상태 전이
  // ══════════════════════════════════════════════════════════════
  var ANIM = {
    HIT_MAX: 3,            // 직접 두드리는 횟수 (쾅! 쾅! 쾅!)
    HIT_FX_MS: 320,        // 한 대 칠 때 "쾅!" 이펙트가 남는 시간
    AFTERFLOW_MS: 350,     // 3타 후 여운 — 마지막 불꽃 + 게이지가 꽉 찬 채로
    RESULT_MS: 1000,       // 결과 팡! 연출
    FLASH_MS: 700,         // 마력 각인 짧은 플래시
    WAIT_TIMEOUT_MS: 6000  // 패킷을 보낸 뒤 응답이 너무 늦으면 연출을 풀어 준다
  }

  var SysClass = null
  try { SysClass = Java.loadClass('java.lang.System') } catch (e0) { SysClass = null }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }

  // 0~1 고정 난수 (프레임마다 같은 자리에 같은 스파크가 서도록)
  function hash01(i) {
    var x = Math.sin(Number(i) * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }

  function argb(a, rgb) {
    var al = Math.round(clamp(a, 0, 255))
    return (((al & 0xFF) << 24) | (rgb & 0xFFFFFF)) | 0
  }

  // 연출이 패널 밖으로 새지 않게 자르기
  function fillClip(g, r, x, y, w, h, col) {
    var x0 = Math.max(Math.round(x), r.x + 1)
    var y0 = Math.max(Math.round(y), r.y + 1)
    var x1 = Math.min(Math.round(x + w), r.x + r.w - 1)
    var y1 = Math.min(Math.round(y + h), r.y + r.h - 1)
    if (x1 <= x0 || y1 <= y0) return
    g.fill(x0, y0, x1, y1, col)
  }

  function ringRect(g, r, cx, cy, rx, ry, col, thick) {
    var t = thick || 1
    if (rx <= 0 || ry <= 0) return
    fillClip(g, r, cx - rx, cy - ry, rx * 2, t, col)
    fillClip(g, r, cx - rx, cy + ry - t, rx * 2, t, col)
    fillClip(g, r, cx - rx, cy - ry, t, ry * 2, col)
    fillClip(g, r, cx + rx - t, cy - ry, t, ry * 2, col)
  }

  function dotStar(g, r, x, y, sz, col) {
    fillClip(g, r, x, y, sz, sz, col)
    if (sz >= 2) {
      fillClip(g, r, x - 1, y + 1, sz + 2, sz - 2, col)
      fillClip(g, r, x + 1, y - 1, sz - 2, sz + 2, col)
    }
  }

  function bannerText(g, font, text, cx, y, maxW, col) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = font.width(s)
    var scale = 1.35
    if (w > 0 && w * scale > maxW) scale = Math.max(0.72, maxW / w)
    var drawW = w * scale
    drawTextScaled(g, font, s, Math.round(cx - drawW / 2), y, scale, col, true)
    return drawW
  }

  // ── 효과음 (전부 try/catch — 소리가 안 나도 절대 멈추지 않는다) ──
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      // 1.21 일부 버전은 Holder<SoundEvent> 라서 value() 를 한 번 벗긴다
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try {
        var inner = v.value
        if (inner !== undefined && inner !== null) return inner
      } catch (e2) {}
      return v
    } catch (e3) { return null }
  }

  function playSfx(name, pitch, volume) {
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      var played = false
      // 1) 클라이언트 사운드 매니저 (권장)
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); played = true }
          }
        }
      } catch (e5) { played = false }
      // 2) 플레이어 기준 재생 (폴백)
      if (!played) {
        try {
          var pl = mc ? mc.player : null
          if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); played = true }
        } catch (e6) { played = false }
      }
      return played
    } catch (eAll) {
      return false
    }
  }

  var SFX = {
    start: [['ANVIL_USE', 1.0, 0.7], ['NOTE_BLOCK_PLING', 1.6, 0.3]],
    success: [['PLAYER_LEVELUP', 1.0, 0.9], ['AMETHYST_BLOCK_CHIME', 1.45, 0.55]],
    keep: [['ANVIL_LAND', 0.65, 0.7], ['NOTE_BLOCK_BASS', 0.7, 0.45]],
    down: [['ANVIL_LAND', 0.5, 0.8], ['ITEM_BREAK', 0.85, 0.4]],
    destroy: [['GLASS_BREAK', 0.8, 0.9], ['ITEM_BREAK', 0.6, 0.8], ['GENERIC_EXPLODE', 1.2, 0.3]],
    seal: [['ENCHANTMENT_TABLE_USE', 1.2, 0.6], ['AMETHYST_BLOCK_CHIME', 1.8, 0.4]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }

  // ── 서버 응답 문구 → 결과 종류 ────────────────────────────────
  //  (Forge_Server_v1.js 는 그대로 쓰므로 결과를 문구로 읽는다)
  function outcomeOfMsg(msg) {
    var m = String(msg === undefined || msg === null ? '' : msg)
    if (m.indexOf('파괴') >= 0) return 'destroy'
    if (m.indexOf('단계 하락') >= 0) return 'down'
    if (m.indexOf('강화 성공') >= 0) return 'success'
    if (m.indexOf('유지') >= 0) return 'keep'
    return ''
  }

  function resultTheme(out) {
    if (out === 'success') {
      return { flash: FX.goldFlashRGB, plateTop: (0xFF3A2C10 | 0), plateBot: (0xFF241B08 | 0),
        line: FX.gold, text: FX.gold, sub: (0xFFE7D6A8 | 0), spark1: FX.goldRGB, spark2: FX.cyanRGB, ring: FX.goldRGB }
    }
    if (out === 'down') {
      return { flash: FX.emberRGB, plateTop: (0xFF3A2114 | 0), plateBot: (0xFF22130B | 0),
        line: FX.ember, text: FX.ember, sub: (0xFFE7C3A8 | 0), spark1: FX.emberRGB, spark2: FX.goldRGB, ring: FX.emberRGB }
    }
    if (out === 'destroy') {
      return { flash: FX.bloodRGB, plateTop: (0xFF3C1414 | 0), plateBot: (0xFF230A0A | 0),
        line: FX.blood, text: (0xFFFF8A7A | 0), sub: (0xFFE7B0A8 | 0), spark1: FX.bloodRGB, spark2: FX.emberRGB, ring: FX.bloodRGB }
    }
    return { flash: FX.blueRGB, plateTop: (0xFF232F42 | 0), plateBot: (0xFF141C28 | 0),
      line: FX.silver, text: FX.silver, sub: (0xFFB9C2D2 | 0), spark1: FX.silverRGB, spark2: FX.cyanRGB, ring: FX.silverRGB }
  }

  function bannerOf(out, from, to, item) {
    var nm = item ? itemName(item.itemId) : '장비'
    if (out === 'success') {
      return {
        banner: '★ 강화 성공! +' + to + ' ★',
        sub: to >= F.MAX_ENH ? '★ 최고 단계 달성! ★' : ('+' + from + ' → +' + to + ' 상승!')
      }
    }
    if (out === 'keep') {
      return { banner: '단계 유지', sub: '+' + from + ' 그대로' }
    }
    if (out === 'down') {
      return { banner: '강화 하락...', sub: '+' + from + ' → +' + to }
    }
    return { banner: '장비 파괴!', sub: nm }
  }

  // ── 상태 전이 ────────────────────────────────────────────────
  function snapshotOf(sel) {
    if (!sel) return null
    return {
      key: sel.key,
      itemId: sel.itemId,
      enh: sel.enh || 0,
      lock: !!sel.lock,
      seals: (sel.seals || []).slice(0, F.MAX_SEALS),
      cat: sel.cat,
      worn: !!sel.worn
    }
  }

  // ── 단조 미니게임 상태 전이 ────────────────────────────────────
  //  intro  : 장비를 모루 위에 올리는 짧은 준비 (0.32초)
  //  aim    : 달궈진 지점 1개가 떠 있고, 식기 전에(1.15~1.25초) 클릭해야 한다
  //  gap    : 방금 타격/빗나감 글자가 남아 있는 짧은 틈 (0.26초)
  //  settle : 5타 종료 → 서버로 forge:enhance 전송, 0.35초 여운
  //  result : 이 모루 스테이지 위에서 결과 팡!
  var STAGE = {
    INTRO_MS: 320,
    GAP_MS: 260,
    SETTLE_MS: 350,
    WAIT_MAX_MS: 6000,
    POPUP_MS: 480,
    CONFIRM_MS: 1500,      // 결과 후 [확인] 버튼이 켜지는 시간
    CLICK_RETURN_MS: 1500, // 결과 후 스테이지 클릭으로 돌아갈 수 있는 시간 (확인 버튼과 동일)
    SHAKE_MS: 240
  }

  // ── 줄어드는 원(타이밍 링) ──────────────────────────────────
  //  목표 원(반지름 r)의 RING_START 배에서 시작해 창(window)이 끝날 때 0 으로 줄어드는
  //  링을 그린다. 링의 반지름이 목표 원의 ZONE_IN~ZONE_OUT 배 사이에 들어온 순간이
  //  "정확한 타이밍" 이고, 그 때 목표 원 **안쪽**을 클릭하면 성공(+1%p).
  //    · 링이 아직 바깥(너무 이름)      → 실패 (조금 빨랐다)
  //    · 링이 안쪽으로 지나가 버림       → 실패 (조금 늦었다 / 링이 지나갔다)
  //    · 목표 원 밖을 클릭               → 실패 (원 밖)
  var MG = {
    RING_START: 3.0,   // 시작 크기 (목표 반지름의 3배)
    ZONE_OUT: 1.35,    // 판정 구간 바깥 경계 (링 반지름 / 목표 반지름)
    ZONE_IN: 0.70,     // 판정 구간 안쪽 경계
    FAIL_P: 0.82       // 이 지점까지 안 누르면 '링이 지나갔다' 실패
  }

  function mgRingR(tg, p) {
    if (!tg) return 0
    return Math.max(0, Number(tg.r) * MG.RING_START * (1 - clamp(p, 0, 1)))
  }

  // 0 = 지금이 판정 구간 / -1 = 아직 이름 / 1 = 이미 지나감
  function mgZoneOf(p) {
    var pp = clamp(p, 0, 1)
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    if (pp < z0) return -1
    if (pp > z1) return 1
    return 0
  }

  // 모루 주위 좌우·상단 영역 (가운데 아이템과 겹치지 않게 넓게 배치)
  var MG_SPOTS = [
    { fx: 0.16, fy: 0.76 },
    { fx: 0.84, fy: 0.76 },
    { fx: 0.18, fy: 0.42 },
    { fx: 0.82, fy: 0.42 },
    { fx: 0.24, fy: 0.22 },
    { fx: 0.76, fy: 0.22 },
    { fx: 0.12, fy: 0.58 },
    { fx: 0.88, fy: 0.58 }
  ]

  function stageEnter(state, sel, t) {
    state.stage = {
      phase: 'intro',
      t0: t,
      round: 0,          // 끝난 타수 (0 → 5)
      grades: [],        // ['hit','miss','hit',...]
      bonus: 0,          // 지금까지 쌓인 +%p (최대 5)
      target: null,      // { x, y, r, t0, window }
      last: null,        // 최근 판정 { grade, pts, x, y, t, reason }
      lastX: 0,
      lastY: 0,
      animFrom: sel ? (sel.enh || 0) : 0,
      animTo: sel ? (sel.enh || 0) : 0,
      item: snapshotOf(sel),
      pending: null,
      outcome: '',
      banner: '',
      sub: '',
      sentAt: 0,
      shakeT: 0,
      seed: Math.floor(t % 9973)
    }
    state.confirm = false
    state.msg = ''
    state.animState = 'stage'
    playSfx('ANVIL_LAND', 0.72, 0.4)
  }

  // 타격마다 줄어드는 속도를 빠르게 랜덤하게 (0.55초 ~ 1.05초)
  function stageWindowFor(round) {
    var lo = 550
    var hi = 1050
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }

  function stageTargetRadius(L) {
    return L && L.rad ? L.rad : 12
  }

  // 이전 지점 및 가운데 아이템과 겹치지 않게 자리를 골라 하나를 뽑는다
  function stagePickSpot(sg, L) {
    var rad = stageTargetRadius(L)
    var minX = L.r.x + rad + 12
    var maxX = L.r.x + L.r.w - rad - 12
    var minY = L.hud.y + L.hud.h + rad + 10
    var maxY = L.anvil.topY - rad - 6
    var areaX = L.r.x + L.r.w * 0.14
    var areaW = L.r.w * 0.72
    var areaY = minY
    var areaH = Math.max(24, maxY - minY)
    var itemHalf = Math.round((L.iconScale || 2.5) * 8)
    var minItemDist = itemHalf + rad + 14
    var picks = []
    var start = (Math.abs(Math.floor(sg.seed || 0)) + sg.round * 3) % MG_SPOTS.length
    for (var i = 0; i < MG_SPOTS.length; i++) {
      var s = MG_SPOTS[(start + i) % MG_SPOTS.length]
      var x = clampInt(areaX + s.fx * areaW, minX, maxX)
      var y = clampInt(areaY + s.fy * areaH, minY, maxY)
      var idx0 = x - L.anvil.cx
      var idy0 = y - L.anvil.iconCy
      if (Math.sqrt(idx0 * idx0 + idy0 * idy0) < minItemDist) continue
      var far = true
      if (sg.lastX || sg.lastY) {
        var dx = x - sg.lastX
        var dy = y - sg.lastY
        if (Math.sqrt(dx * dx + dy * dy) < rad * 2.5) far = false
      }
      if (far) picks.push({ x: x, y: y })
    }
    var chosen = null
    if (picks.length > 0) {
      var idx = 0
      try { idx = Math.floor(Math.random() * picks.length) } catch (e) { idx = 0 }
      if (!(idx >= 0) || idx >= picks.length) idx = 0
      chosen = picks[idx]
    } else {
      var side = (sg.round % 2 === 0) ? -1 : 1
      chosen = {
        x: clampInt(L.anvil.cx + side * (minItemDist + 10), minX, maxX),
        y: clampInt(L.anvil.iconCy - 8, minY, maxY)
      }
    }
    return { x: chosen.x, y: chosen.y, r: rad }
  }

  function stageSpawn(state, t, L) {
    var sg = state.stage
    if (!sg) return
    var spot = stagePickSpot(sg, L)
    sg.target = { x: spot.x, y: spot.y, r: spot.r, t0: t, window: stageWindowFor(sg.round) }
    sg.phase = 'aim'
    sg.t0 = t
    playSfx('NOTE_BLOCK_PLING', 1.32, 0.22)
  }

  // 한 타 판정 — hit(+1%p) / miss(+0%p)
  //  reason: '' 성공 / 'early' 너무 이름 / 'late' 늦음 / 'passed' 링이 지나감 / 'off' 원 밖
  function stageGrade(state, grade, t, L, reason) {
    var sg = state.stage
    if (!sg || sg.phase !== 'aim') return false
    var tg = sg.target
    var g = String(grade || 'miss')
    var pts = S.mgPoints ? S.mgPoints(g) : (g === 'hit' ? 1 : 0)
    sg.grades.push(g)
    sg.bonus = S.mgBonus ? S.mgBonus(sg.grades) : Math.min((F.MG_MAX_BONUS || 5), sg.bonus + pts)
    sg.round = sg.grades.length
    sg.last = { grade: g, pts: pts, x: tg ? tg.x : 0, y: tg ? tg.y : 0, t: t, reason: String(reason || '') }
    if (tg) { sg.lastX = tg.x; sg.lastY = tg.y }
    sg.target = null
    sg.phase = 'gap'
    sg.t0 = t
    if (g === 'hit') {
      sg.shakeT = t
      playSfx('ANVIL_USE', 0.95 + 0.05 * sg.round, 0.8)
      if (sg.round >= (F.MG_ROUNDS || 5)) playSfx('ANVIL_LAND', 0.8, 0.85)
    } else {
      playSfx('ANVIL_LAND', 0.55, 0.5)
    }
    return true
  }

  // 5타 종료 → 서버로 강화 요청 (bonus 포함)
  function stageSettle(state, t) {
    var sg = state.stage
    if (!sg) return
    sg.phase = 'settle'
    sg.t0 = t
    sg.sentAt = t
    sg.target = null
    var it = sg.item
    var ok = true
    try {
      mc.player.sendData('forge:enhance', {
        key: it ? it.key : '',
        item: it ? it.itemId : '',
        protect: state.protectOn ? 1 : 0,
        downProtect: state.downProtectOn ? 1 : 0,
        luck: state.luckOn ? 1 : 0,
        bonus: sg.bonus
      })
    } catch (e) { ok = false }
    if (!ok) {
      state.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
      stageExit(state)
    }
  }

  function stageBeginResult(state, t) {
    var sg = state.stage
    if (!sg) return
    var patch = sg.pending
    sg.pending = null
    if (patch) applyPatchNow(state, patch)
    var out = outcomeOfMsg(state.msg)
    var from = sg.animFrom || 0
    var it = sg.item
    var found = it ? findItem(state, it.key) : null
    var to = from
    if (found) to = found.enh || 0
    // v7: 서버 문구가 진실이다. 아이템을 목록에서 못 찾았거나(칸 이동·정리)
    //     강화 값이 문구와 안 맞을 때 성공을 '장비 파괴'로 잘못 보여주지 않는다.
    if (out === 'success' && (to <= from || !found)) to = Math.min(F.MAX_ENH, from + 1)
    else if (out === 'down' && !found) to = Math.max(0, from - 1)
    else if (out === 'keep' && !found) to = from
    if (!out) {
      // 「금액이 부족합니다」 같은 안내만 온 경우 → 결과 연출 없이 기본 창으로
      state.animState = 'idle'
      state.stage = null
      return
    }
    if (out === 'destroy') to = from
    var b = bannerOf(out, from, to, it)
    sg.outcome = out
    sg.animTo = to
    sg.banner = b.banner
    sg.sub = b.sub
    sg.phase = 'result'
    sg.t0 = t
    playSfxSet(out)
  }

  function stageExit(state) {
    state.stage = null
    state.animState = 'idle'
    state.confirm = false
  }

  // ESC: 재료를 쓰기 전이면 그냥 취소, 이미 보냈으면 결과만 반영하고 돌아간다
  function stageEsc(state) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'settle' || sg.phase === 'result') {
      if (sg.pending) {
        var p = sg.pending
        sg.pending = null
        applyPatchNow(state, p)
      }
      stageExit(state)
      return
    }
    stageExit(state)
    state.msg = '단조를 취소했습니다. 재료는 쓰지 않았습니다.'
  }

  function tickStage(state, t, L) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'intro') {
      if (t - sg.t0 >= STAGE.INTRO_MS) stageSpawn(state, t, L)
      return
    }
    if (sg.phase === 'aim') {
      if (!sg.target) { stageSpawn(state, t, L); return }
      // 링이 판정 구간을 지나 안쪽까지 들어갔는데 안 누르면 그 타는 실패
      var ap = (t - sg.target.t0) / sg.target.window
      if (ap >= MG.FAIL_P) stageGrade(state, 'miss', t, L, 'passed')
      return
    }
    if (sg.phase === 'gap') {
      if (t - sg.t0 >= STAGE.GAP_MS) {
        if (sg.round >= (F.MG_ROUNDS || 5)) stageSettle(state, t)
        else stageSpawn(state, t, L)
      }
      return
    }
    if (sg.phase === 'settle') {
      var el = t - sg.t0
      if (el >= STAGE.SETTLE_MS) {
        if (sg.pending) stageBeginResult(state, t)
        else if (el >= STAGE.SETTLE_MS + STAGE.WAIT_MAX_MS) {
          state.msg = '서버 응답이 없어 단조를 멈췄습니다. 한 번 더 시도해 주세요.'
          stageExit(state)
        }
      }
      return
    }
  }

  // 클릭 판정 — 목표 원 안쪽 + 링이 판정 구간에 있어야 성공
  function stageMouse(state, mx, my, t, L) {
    var sg = state.stage
    if (!sg) return false
    if (sg.phase === 'aim' && sg.target) {
      var tg = sg.target
      var p = (t - tg.t0) / tg.window
      // 1) 목표 원 안쪽을 눌렀는가
      var dx = mx - tg.x
      var dy = my - tg.y
      var inside = false
      try {
        inside = S.mgHitTest ? !!S.mgHitTest(dx, dy, tg.r) : (dx * dx + dy * dy <= tg.r * tg.r)
      } catch (e) { inside = (dx * dx + dy * dy <= tg.r * tg.r) }
      if (!inside) { stageGrade(state, 'miss', t, L, 'off'); return true }
      // 2) 줄어드는 원이 판정 구간에 들어왔는가
      var zone = mgZoneOf(p)
      if (zone === 0) { stageGrade(state, 'hit', t, L, ''); return true }
      stageGrade(state, 'miss', t, L, zone < 0 ? 'early' : 'late')
      return true
    }
    if (sg.phase === 'result') {
      if (t - sg.t0 >= STAGE.CLICK_RETURN_MS) stageExit(state)
      return true
    }
    return true    // intro / gap / settle 클릭은 무시
  }

  // 아이템 컴포넌트 문자열에서 강화 값 읽기 (툴팁용)
  function tickFx(state, t) {
    if (!state) return
    if (state.flash && (t - state.flash.t0) >= ANIM.FLASH_MS) state.flash = null
  }

  function applyPatchNow(st, patch) {
    if (!st || !patch) return
    st.items = patch.items
    st.stones = patch.stones
    st.stoneSub = patch.stoneSub
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.protect = patch.protect
    st.downProtect = patch.downProtect
    st.luck = patch.luck
    st.gold = patch.gold
    st.goldIngots = patch.goldIngots
    st.goldTotal = patch.goldTotal
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.msg = patch.msg
    st.confirm = false
    ensureSelection(st)
  }

  // 구버전 공유 파일과 섞여도 화면이 죽지 않게
  function canDownRow(level) {
    try { if (typeof S.canDown === 'function') return !!S.canDown(level) } catch (e) {}
    try { if (typeof S.downRate === 'function') return S.downRate(level) > 0 } catch (e2) {}
    return false
  }

  // 단조 스테이지가 떠 있는 동안에는 기본 창의 조작을 잠근다
  function animBusy(state) {
    return !!(state && state.stage)
  }

  // ══════════════════════════════════════════════════════════════
  // 전용 모루 단조 스테이지 — 배치
  // ══════════════════════════════════════════════════════════════
  function stageLayout(sw, sh) {
    var m = clampInt(Math.min(sw, sh) * 0.018, 3, 8)
    var r = { x: m, y: m, w: sw - m * 2, h: sh - m * 2 }
    var hudH = clampInt(r.h * 0.15, 30, 40)
    var hud = { x: r.x + 5, y: r.y + 5, w: r.w - 10, h: hudH }
    var floorY = r.y + r.h - clampInt(r.h * 0.13, 20, 44)
    var bg = texReady('stage')
    var anvil = null
    var iconScale = 0
    var rad = 0
    var work = null
    if (bg) {
      // 3D 일러스트(1024×576)의 모루 위치 — 윗면 중심 0.505 / 표면 0.567
      var surfaceY = r.y + r.h * 0.567
      iconScale = clamp(sw / 110, 2.4, 4.6)
      anvil = {
        cx: r.x + r.w * 0.505,
        w: r.w * 0.55, h: r.h * 0.35,
        topY: surfaceY - 6, topH: 10,
        baseY: r.y + r.h - 6, baseH: 8,
        iconCy: surfaceY - iconScale * 8 - 1
      }
      rad = clampInt(r.w * 0.028, 10, 19)
      work = {
        x: anvil.cx - r.w * 0.17,
        y: anvil.iconCy - iconScale * 16 * 0.52,
        w: r.w * 0.34,
        h: iconScale * 16 * 0.92
      }
    } else {
      var aw = clampInt(r.w * 0.34, 96, 200)
      var ah = clampInt(r.h * 0.36, 54, 104)
      var baseH = clampInt(ah * 0.12, 5, 10)
      var topH = clampInt(ah * 0.14, 7, 13)
      var baseY = floorY + 2
      var topY = baseY - ah
      iconScale = clamp(aw / 42, 2.0, 3.4)
      anvil = {
        cx: r.x + Math.floor(r.w / 2),
        w: aw, h: ah, topY: topY, topH: topH,
        baseY: baseY, baseH: baseH,
        iconCy: topY - Math.round(iconScale * 8) - 1
      }
      rad = clampInt(aw * 0.10, 10, 18)
      work = {
        x: anvil.cx - aw * 0.45,
        y: anvil.iconCy - iconScale * 9,
        w: aw * 0.9,
        h: iconScale * 16
      }
    }
    return { sw: sw, sh: sh, r: r, hud: hud, floorY: floorY, anvil: anvil, iconScale: iconScale, bg: bg, rad: rad, work: work }
  }

  // 달궈진 정도 1(백황색) → 0(어두운 적색)
  function heatColor(heat) {
    var h = clamp(heat, 0, 1)
    var white = (0xFFFFF2C8 | 0)
    var orange = (0xFFFF8A2B | 0)
    var red = (0xFF6E1A0E | 0)
    if (h >= 0.5) return mixColor(orange, white, (h - 0.5) * 2)
    return mixColor(red, orange, h * 2)
  }

  // 원/링 (fill 만으로 그리는 진짜 원 — 과녁·충격파에 쓴다)
  function fillCircle(g, cx, cy, rad, col) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var w = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (w <= 0) continue
      g.fill(cx - w, cy + dy, cx + w, cy + dy + 1, col)
    }
  }

  function ringCircle(g, cx, cy, rad, col, thick) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    var t = Math.max(1, Math.round(thick || 1))
    var innerR = Math.max(0, rr - t)
    for (var dy = -rr; dy <= rr; dy++) {
      var outer = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (outer <= 0) continue
      var inner = 0
      if (Math.abs(dy) < innerR) inner = Math.round(Math.sqrt(Math.max(0, innerR * innerR - dy * dy)))
      if (inner <= 0) {
        g.fill(cx - outer, cy + dy, cx + outer, cy + dy + 1, col)
      } else {
        g.fill(cx - outer, cy + dy, cx - inner, cy + dy + 1, col)
        g.fill(cx + inner, cy + dy, cx + outer, cy + dy + 1, col)
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 무대 — 어두운 대장간 · 화로 불빛
  // ══════════════════════════════════════════════════════════════
  function drawStageBackdrop(g, L, t) {
    var r = L.r
    var cx = L.anvil.cx
    var fy = L.floorY
    // 3D 대장간 일러스트가 있으면 그것을 먼저 깔고, 불티·창틀만 얹는다
    if (L.bg) {
      blitTex(g, 'stage', r.x, r.y, r.w, r.h)
      drawStageEmbers(g, L, t)
      for (var vd = 0; vd < 6; vd++) {
        g.fill(r.x, r.y + vd * 3, r.x + r.w, r.y + vd * 3 + 3, argb(12 - vd * 2, 0x000000))
      }
      box(g, r.x, r.y, r.w, r.h, T.goldDim)
      box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, (0x33000000 | 0))
      return
    }
    // 대장간 어둠 (위는 잉크빛, 아래로 갈수록 붉은 열기)
    vgrad(g, 0, 0, L.sw, L.sh, (0xFF14100E | 0), (0xFF070404 | 0))
    // 화로 열기 — 모루 뒤에서 올라오는 붉은·주황 글로우
    for (var i = 0; i < 18; i++) {
      var p = i / 17
      var half = Math.round(L.anvil.w * (1.05 - p * 0.72))
      var yy = fy - Math.round(L.sh * 0.012) - Math.round((17 - i) * L.sh * 0.0125)
      var al = 6 + Math.round(20 * p * p)
      g.fill(cx - half, yy, cx + half, yy + Math.round(L.sh * 0.014) + 1, argb(al, 0xFF7A3C))
    }
    // 바닥 (돌바닥)
    var fh = r.y + r.h - fy
    vgrad(g, r.x, fy, r.w, fh, (0xFF2A1C13 | 0), (0xFF0A0705 | 0))
    for (var bx = r.x + 12; bx < r.x + r.w; bx += 38) {
      g.fill(bx, fy, bx + 1, r.y + r.h, (0x26000000 | 0))
    }
    for (var by = fy + 9; by < r.y + r.h; by += 11) {
      g.fill(r.x, by, r.x + r.w, by + 1, (0x1C000000 | 0))
    }
    // 화로(용광로) 입구 — 모루 뒤 낮은 돌 아치 + 타는 숯
    var fw = Math.round(L.anvil.w * 0.9)
    var fh2 = Math.max(12, Math.round(L.sh * 0.09))
    var fx = cx - Math.round(fw / 2)
    var fyy = fy - fh2 + 2
    vgrad(g, fx, fyy, fw, fh2, (0xFF2A211C | 0), (0xFF120C09 | 0))
    box(g, fx, fyy, fw, fh2, (0xFF0B0806 | 0))
    g.fill(fx + 2, fyy + 2, fx + fw - 2, fyy + 3, (0x30FFFFFF | 0))
    var mouthW = Math.round(fw * 0.72)
    var mouthX = cx - Math.round(mouthW / 2)
    var mouthY = fyy + 3
    var mouthH = fh2 - 5
    var pulse = 0.65 + 0.35 * Math.sin(t * 0.005)
    g.fill(mouthX, mouthY, mouthX + mouthW, mouthY + mouthH, (0xFF1A0A04 | 0))
    for (var m2 = 0; m2 < 4; m2++) {
      var mw = Math.round(mouthW * (0.9 - m2 * 0.2))
      var mh = Math.max(1, Math.round(mouthH * 0.22))
      var my = mouthY + Math.round(mouthH * 0.55) + m2 * 2
      g.fill(cx - Math.round(mw / 2), my, cx + Math.round(mw / 2), my + mh, argb(Math.round((60 + m2 * 40) * pulse), m2 < 2 ? 0xFFD98A : 0xFF7A2E))
    }
    // 화로에서 피어오르는 불티
    drawStageEmbers(g, L, t)
    // 창틀 (청동)
    box(g, r.x, r.y, r.w, r.h, T.goldDim)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, (0x33000000 | 0))
  }

  // 화로에서 떠오르는 불티 (배경 위에 공통으로 얹는다)
  function drawStageEmbers(g, L, t) {
    var cx = L.anvil.cx
    var fy = L.floorY
    for (var k = 0; k < 18; k++) {
      var ph = hash01(k * 13 + 5)
      var life = 1 - ((t * 0.00030 + ph) % 1)
      var sx = cx + (hash01(k * 7 + 3) - 0.5) * L.r.w * 0.8
      var sy = fy - life * L.sh * 0.62
      var al2 = Math.round(150 * life * life)
      if (al2 < 8) continue
      dotStar(g, L.r, Math.round(sx), Math.round(sy), life > 0.78 ? 2 : 1, argb(al2, k % 3 === 0 ? 0xFFD98A : 0xFF7A45))
    }
  }

  function drawStageAnvil(g, L, t, heat) {
    var a = L.anvil
    var cx = a.cx
    var aw = a.w
    var topH = a.topH
    var topY = a.topY
    var baseY = a.baseY
    var baseH = a.baseH
    var topW = aw
    var hornW = Math.round(aw * 0.15)
    var shoulderW = Math.round(aw * 0.58)
    var waistW = Math.round(aw * 0.36)
    var baseW = Math.round(aw * 0.76)
    var halfTop = Math.round(topW / 2)
    var waistTop = topY + topH + Math.round(a.h * 0.05)
    var waistBot = baseY - baseH
    var h2 = clamp(heat, 0, 1)
    var pulse = 0.7 + 0.3 * Math.sin(t * 0.006)

    // 바닥 그림자
    g.fill(cx - Math.round(baseW / 2) - 8, baseY - 2, cx + Math.round(baseW / 2) + 8, baseY + 6, (0x66000000 | 0))
    // 받침
    vgrad(g, cx - Math.round(baseW / 2), baseY - baseH, baseW, baseH, (0xFF454B55 | 0), (0xFF15181D | 0))
    box(g, cx - Math.round(baseW / 2), baseY - baseH, baseW, baseH, (0xFF0D0F12 | 0))
    // 받침 위 단
    var stepW = Math.round(aw * 0.62)
    var stepH = Math.max(2, Math.round(a.h * 0.05))
    vgrad(g, cx - Math.round(stepW / 2), baseY - baseH - stepH, stepW, stepH + 1, (0xFF4C535D | 0), (0xFF2A2F36 | 0))
    // 허리 (모루 몸통)
    vgrad(g, cx - Math.round(waistW / 2), waistTop, waistW, Math.max(1, waistBot - waistTop), (0xFF535B67 | 0), (0xFF23282E | 0))
    // 어깨
    var shH = Math.max(3, Math.round(a.h * 0.06))
    vgrad(g, cx - Math.round(shoulderW / 2), waistTop - shH, shoulderW, shH + 1, (0xFF5D6674 | 0), (0xFF343A43 | 0))
    // 상판
    vgrad(g, cx - halfTop, topY, topW, topH, (0xFF8C96A4 | 0), (0xFF414751 | 0))
    fillRect(g, cx - halfTop, topY, topW, 1, (0xFFBCC5D0 | 0))
    fillRect(g, cx - halfTop, topY + topH - 1, topW, 1, (0xFF13161A | 0))
    box(g, cx - halfTop, topY, topW, topH, (0xFF1A1E23 | 0))
    // 오른쪽 뿔
    for (var i = 0; i < hornW; i++) {
      var hh = Math.max(1, Math.round(topH * (1 - i / hornW)))
      fillRect(g, cx + halfTop + i, topY + Math.round((topH - hh) / 2), 1, hh, mixColor((0xFF7C8695 | 0), (0xFF2E343C | 0), i / hornW))
    }
    // 왼쪽 뿔 (짧게)
    var hornLW = Math.max(2, Math.round(hornW * 0.55))
    for (var j = 0; j < hornLW; j++) {
      var hh2 = Math.max(1, Math.round(topH * (1 - j / hornLW)))
      fillRect(g, cx - halfTop - j - 1, topY + Math.round((topH - hh2) / 2), 1, hh2, mixColor((0xFF6C7683 | 0), (0xFF2A3037 | 0), j / hornLW))
    }
    // 모루 옆면 청동 테두리
    g.fill(cx - Math.round(waistW / 2) - 1, waistTop, cx - Math.round(waistW / 2), waistBot, argb(120, 0xB98A4B))
    g.fill(cx + Math.round(waistW / 2), waistTop, cx + Math.round(waistW / 2) + 1, waistBot, (0x66000000 | 0))

    // 달궈진 모루 — 상판 가장자리와 옆면에 붉은 열
    if (h2 > 0.02) {
      var ha = Math.round(90 * h2 * pulse)
      fillRect(g, cx - halfTop, topY + topH - 2, topW, 2, argb(ha, 0xFF7A45))
      fillRect(g, cx - halfTop, topY, 1, topH, argb(Math.round(ha * 0.8), 0xFF7A45))
      fillRect(g, cx + halfTop - 1, topY, 1, topH, argb(Math.round(ha * 0.8), 0xFF7A45))
      for (var q = 0; q < 7; q++) {
        var qx = cx - Math.round(topW / 3) + q * Math.round(topW / 10)
        var qh = 5 + (q % 3) * 4
        fillRect(g, qx, topY - qh, 1, qh, argb(Math.round(34 * h2 * pulse), 0xFFB25A))
      }
    }
  }

  function drawStageItem(g, L, sg, t) {
    var a = L.anvil
    var scale = L.iconScale
    var el = sg.last ? (t - sg.last.t) : 99999
    var bump = 0
    if (sg.last && sg.last.grade === 'hit' && el >= 0 && el < 240) {
      bump = -Math.round(Math.sin((el / 240) * Math.PI) * 5)
    }
    var cx = a.cx
    var cy = a.iconCy + bump
    var half = Math.round(scale * 8)
    // 달궈진 장비 주위 붉은 열기 글로우
    var heat = 0.4 + 0.25 * Math.sin(t * 0.005)
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.5
    for (var i = 3; i >= 1; i--) {
      fillCircle(g, cx, cy, half + i * 5, argb(Math.round(10 * heat), 0xFF7A45))
    }
    // 아이콘 그림자
    g.fill(cx - half, a.topY - 5, cx + half, a.topY - 3, (0x66000000 | 0))
    if (sg.outcome === 'destroy' && sg.phase === 'result') return
    drawItemScaled(g, sg.item && sg.item.itemId ? sg.item.itemId : 'minecraft:anvil', cx, cy, scale)
  }

  // ── 목표 원 + 줄어드는 원(타이밍 링) ───────────────────────────
  //  목표 원(반지름 tg.r)은 제자리에 있고, 그 바깥 3배에서 링이 안쪽으로 줄어든다.
  //  링이 목표 원 판정 구간(ZONE_IN~ZONE_OUT 배)에 들어오면 목표 원·링이
  //  금빛·초록빛으로 반짝이고 '지금!' 이 뜬다. 그 순간 목표 원 안쪽을 클릭!
  function drawStageTarget(g, font, L, sg, t) {
    var tg = sg.target
    if (!tg) return
    var p = clamp((t - tg.t0) / tg.window, 0, 1)
    var zone = mgZoneOf(p)
    var inZone = zone === 0
    var cx = tg.x
    var cy = tg.y
    var rad = Math.max(5, Math.round(tg.r))
    var ringR = Math.round(mgRingR(tg, p))
    var pulse = 0.7 + 0.3 * Math.sin(t * 0.028)

    // 색 — 평소엔 달궈진 금빛, 판정 구간에서는 초록·금빛으로 반짝
    var hotRGB = 0xFFC46A
    var zRGB = 0x8CF5B0
    var edge = inZone ? zRGB : hotRGB
    var edgeA = inZone ? Math.round(200 + 55 * pulse) : 225

    // 1) 목표 원 밖으로 번지는 빛 (판정 구간이면 더 밝고 넓게)
    var glowN = inZone ? 3 : 2
    for (var i = 0; i < glowN; i++) {
      var gx = rad + 3 + i * 3
      var ga = inZone ? Math.round((70 - i * 18) * pulse) : 26
      if (ga > 2) ringCircle(g, cx, cy, gx, argb(ga, edge), 1)
    }

    // 2) 바깥 어두운 테두리(밝은 무대 위에서도 보이게) + 원판
    ringCircle(g, cx, cy, rad + 2, argb(110, 0x000000), 1)
    fillCircle(g, cx, cy, rad, argb(inZone ? 70 : 54, inZone ? zRGB : hotRGB))
    // 3) 목표 원 테두리 — 이 안쪽을 눌러야 한다 (판정 구간이면 초록 2겹)
    ringCircle(g, cx, cy, rad, argb(edgeA, edge), 2)
    ringCircle(g, cx, cy, Math.max(2, rad - 3), argb(inZone ? Math.round(120 * pulse) : 90, inZone ? 0xFFF6C8 : hotRGB), 1)
    // 4) 십자 표시
    fillRect(g, cx - rad - 4, cy, 4, 1, argb(170, edge))
    fillRect(g, cx + rad + 1, cy, 4, 1, argb(170, edge))
    fillRect(g, cx, cy - rad - 4, 1, 4, argb(170, edge))
    fillRect(g, cx, cy + rad + 1, 1, 4, argb(170, edge))

    // 5) 줄어드는 원 — 목표 원에 닿는 순간이 정확한 타이밍
    //    밝은 모루 위에서도 보이도록 어두운 테두리를 먼저 깔고, 금빛(가까워지면 밝은 금빛)
    //    → 판정 구간에서 초록빛으로 바뀐다. 뒤에 잔상 링 2겹으로 '줄어드는' 느낌을 준다.
    if (ringR > 0) {
      var thick = inZone ? 3 : 2
      var ringA = inZone ? 255 : Math.round(185 + 55 * (1 - p))
      // 판정 구간에서는 링을 거의 흰 민트로 — 초록 목표 원 위에서도 링이 또렷하게 보인다
      var rcol = inZone ? 0xEAFFF2 : (ringR <= rad * 1.9 ? 0xFFF0C0 : 0xFFE3B26A)
      ringCircle(g, cx, cy, ringR + 1, argb(110, 0x000000), 1)
      ringCircle(g, cx, cy, ringR + 3, argb(inZone ? 95 : 42, rcol), 1)
      ringCircle(g, cx, cy, ringR + 5, argb(inZone ? 52 : 24, rcol), 1)
      ringCircle(g, cx, cy, ringR, argb(ringA, rcol), thick)
      fillCircle(g, cx, cy, Math.max(1, Math.round(rad * 0.16)), argb(inZone ? 235 : 150, inZone ? 0xFFF6C8 : 0xFFE7C0))
    }

    // 6) 타이밍 게이지 — 초록 칸 = 판정 구간, 흰 선 = 지금 위치
    var gw = Math.max(40, rad * 2 + 18)
    var gLeft = cx - Math.round(gw / 2)
    var gy = cy + rad + 9
    var limY = L.r.y + L.r.h - 30
    if (gy > limY) gy = limY
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    fillRect(g, gLeft - 1, gy - 1, gw + 2, 6, (0x88000000 | 0))
    fillRect(g, gLeft, gy, gw, 4, (0xFF2A1A12 | 0))
    fillRect(g, gLeft + gw * z0, gy, Math.max(1, gw * (z1 - z0)), 4, (0xFF2E8B5A | 0))
    var markX = gLeft + Math.round(gw * clamp(p, 0, 1))
    fillRect(g, markX - 1, gy - 2, 3, 8, inZone ? (0xFFFFE7A0 | 0) : (0xFFFFFFFF | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 타격감 — 흰 충격파 + 모루 위로 길게 튀는 불꽃
  // ══════════════════════════════════════════════════════════════
  function drawStageStrike(g, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0) return
    var cx = last.x
    var cy = last.y

    // 실패 — 회색·붉은 얇은 파문만 남긴다 (성공 연출과 확실히 다르게)
    if (last.grade !== 'hit') {
      if (el >= 520) return
      var mp = el / 520
      ringCircle(g, cx, cy, Math.round(10 + mp * 26), argb(Math.round(120 * (1 - mp)), 0x9AA2AF), 2)
     for (var k = 0; k < 6; k++) {
        var a2 = hash01(k * 5 + 2) * 6.2832
        var d2 = 6 + mp * 20
        dotStar(g, L.r, Math.round(cx + Math.cos(a2) * d2), Math.round(cy + Math.sin(a2) * d2), 1, argb(Math.round(140 * (1 - mp)), 0xE05A4A))
      }
      return
    }
    if (el >= 620) return

    // 1) 짧은 흰색 충격파 플래시 (앞 200ms)
    if (el < 200) {
      var fp = 1 - el / 200
      var fr = Math.round(8 + (1 - fp) * 30)
      ringCircle(g, cx, cy, fr, argb(Math.round(210 * fp), 0xFFFFFF), 2)
      ringCircle(g, cx, cy, Math.round(fr * 0.55), argb(Math.round(140 * fp), 0xFFF2C8), 1)
      fillCircle(g, cx, cy, Math.round(5 + 4 * fp), argb(Math.round(120 * fp), 0xFFFFFF))
    }

    // 2) 모루 위로 길게 튀는 주황·노랑 불꽃 (잔불까지 0.9초)
    var n = 28
    for (var i = 0; i < n; i++) {
      var ang = (-Math.PI / 2) + (hash01(i * 7 + 3) - 0.5) * 2.4
      var sp = 45 + hash01(i * 11 + 1) * 110
      var vx = Math.cos(ang) * sp * 0.85
      var vy = Math.sin(ang) * sp
      var tt = el / 1000
      var px = cx + vx * tt
      var py = cy + vy * tt + 135 * tt * tt
      var fade = Math.pow(Math.max(0, 1 - el / 900), 1.1)
      var al = Math.round(250 * fade)
      if (al < 8) continue
      var sz = el < 420 ? 2 : 1
      dotStar(g, L.r, Math.round(px), Math.round(py), sz + 1, argb(Math.round(al * 0.28), 0xFF7A2E))
      dotStar(g, L.r, Math.round(px), Math.round(py), sz, argb(al, i % 3 === 0 ? 0xFFF6C85A : 0xFFB25A))
    }
    // 3) 200~420ms 에 퍼져 나가는 연기 같은 충격 링
    if (el >= 180 && el < 460) {
      var sp2 = (el - 180) / 280
      ringCircle(g, cx, cy, Math.round(14 + sp2 * 34), argb(Math.round(70 * (1 - sp2)), 0xFFD9A0), 1)
    }
  }

  function drawStageGrade(g, font, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0 || el >= STAGE.POPUP_MS) return
    var p = el / STAGE.POPUP_MS
    var rise = Math.round(12 * p)
    var alpha = Math.round(255 * (1 - p * 0.85))
    var label = ''
    var sub = ''
    var rgb = 0x8CF5B0
    if (last.grade === 'hit') { label = '성공!'; sub = '+1%p'; rgb = 0x8CF5B0 }
    else if (last.reason === 'early') { label = '실패!'; sub = '조금 빠름'; rgb = 0xE8C46A }
    else if (last.reason === 'late') { label = '실패!'; sub = '조금 느림'; rgb = 0xE8A05A }
    else if (last.reason === 'passed') { label = '실패!'; sub = ''; rgb = 0x9AA2AF }
    else { label = '실패!'; sub = '원 밖'; rgb = 0xE05A4A }
    var x = clampInt(last.x, L.r.x + 30, L.r.x + L.r.w - 30)
    var y = clampInt(last.y - 16 - rise, L.r.y + 18, L.r.y + L.r.h - 30)
    var sc = 1.5 + 0.3 * (1 - p)
    var tw = font.width(label) * sc
    drawTextScaled(g, font, label, Math.round(x - tw / 2), y, sc, argb(alpha, rgb), true)
    drawCenterStr(g, font, sub, x, y + Math.round(13 * sc), argb(alpha, rgb), true)
  }

  function stageGradeLine(sg) {
    var parts = []
    var arr = sg.grades || []
    for (var i = 0; i < arr.length; i++) parts.push(arr[i] === 'hit' ? '성공' : '실패')
    var line = parts.join(' · ')
    if (line) line += '  →  +' + (sg.bonus || 0) + '%p'
    return line || ('+' + (sg.bonus || 0) + '%p')
  }

  // ── 상단 HUD: 장비 이름 / +N → +N+1 / 5칸 진행 / 보너스 ──────────
  function drawStageHud(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var h = L.hud
    vgrad(g, h.x, h.y, h.w, h.h, (0xF2141A24 | 0), (0xF20A0E14 | 0))
    box(g, h.x, h.y, h.w, h.h, T.goldDim)
    fillRect(g, h.x + 1, h.y + 1, h.w - 2, 1, (0x30FFFFFF | 0))

    var item = sg.item
    var enh = sg.animFrom || 0
    var nm = item ? itemName(item.itemId) : '장비'
    var nameCol = enh > 0 ? S.enhColor(enh) : T.gold
    drawStr(g, font, fitText(font, nm, Math.floor(h.w * 0.32)), h.x + 8, h.y + 6, nameCol, true)
    var step = '+' + enh + '  →  +' + Math.min(F.MAX_ENH, enh + 1)
    drawStr(g, font, step, h.x + 8, h.y + 17, argb(215, 0xFFD98A), true)

    // 가운데: 5칸 진행
    var rounds = F.MG_ROUNDS || 5
    var pw = 13
    var gap = 3
    var totalW = rounds * pw + (rounds - 1) * gap
    var px0 = h.x + Math.round(h.w / 2) - Math.round(totalW / 2)
    var py = h.y + 6
    for (var i = 0; i < rounds; i++) {
      var bx = px0 + i * (pw + gap)
      var done = i < sg.round
      var grade = done ? sg.grades[i] : ''
      var cur = !done && sg.phase !== 'result' && i === sg.round
      var top = done ? (grade === 'hit' ? (0xFFFFE7A8 | 0) : (0xFF3A404D | 0)) : (0xFF1A212C | 0)
      var bot = done ? (grade === 'hit' ? T.orangeLo : (0xFF20262F | 0)) : (0xFF10161F | 0)
      vgrad(g, bx, py, pw, 8, top, bot)
      box(g, bx, py, pw, 8, done && grade === 'hit' ? FX.gold : (0xFF39435A | 0))
      if (cur) {
        var pa = 0.5 + 0.5 * Math.sin(t * 0.01)
        box(g, bx - 1, py - 1, pw + 2, 10, argb(90 + Math.round(90 * pa), 0xFF7A45))
      }
    }
    var prog = sg.round + ' / ' + rounds
    drawCenterStr(g, font, prog, h.x + Math.floor(h.w / 2), py + 10, sg.round > 0 ? FX.gold : T.textInvDim, true)

    // 오른쪽: 단조 보너스 + 지금 성공 확률
    var bonusTxt = '보너스 +' + (sg.bonus || 0) + '%p'
    drawStr(g, font, bonusTxt, h.x + h.w - 8 - font.width(bonusTxt), h.y + 6, sg.bonus > 0 ? FX.gold : T.textInvDim, true)
    var oc = null
    try { oc = S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn, sg.bonus) } catch (e) { oc = null }
    if (oc) {
      var succTxt = '성공 ' + oc.succ + '%'
      drawStr(g, font, succTxt, h.x + h.w - 8 - font.width(succTxt), h.y + 17, (0xFF9BE3B4 | 0), true)
    }
    var hint = sg.phase === 'result' ? 'ESC — 돌아가기' : 'ESC — 취소 (재료 미소모)'
    drawStr(g, font, fitText(font, hint, Math.floor(L.r.w * 0.5)), L.r.x + 8, L.r.y + L.r.h - 13, T.textInvDim, true)
  }

  // ── 결과 팡! — 모루 스테이지 위에서 ─────────────────────────────
  function drawStageResult(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var el = t - sg.t0
    var out = sg.outcome || 'keep'
    var theme = resultTheme(out)
    var p = clamp(el / 1500, 0, 1)
    var cx = L.anvil.cx
    var cy = L.anvil.iconCy

    if (el < 300) {
      var fa = Math.round(160 * (1 - el / 300))
      fillRect(g, L.r.x + 1, L.r.y + 1, L.r.w - 2, L.r.h - 2, argb(fa, theme.flash))
    }

    var n = out === 'success' ? 26 : (out === 'down' ? 14 : (out === 'destroy' ? 20 : 10))
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * 6.2832 + hash01(i * 11 + 5) * 0.6
      var sp = 30 + hash01(i * 17 + 2) * 84
      var dd = sp * Math.min(1, p * 1.2)
      var px = cx + Math.cos(ang) * dd
      var py = cy + Math.sin(ang) * dd * 0.8
      if (out === 'destroy') py += 26 * p * p
      var fade = Math.max(0, 1 - Math.max(0, p - 0.3) / 0.7)
      var al = Math.round(235 * fade)
      if (al < 8) continue
      dotStar(g, L.r, Math.round(px), Math.round(py), p < 0.45 ? 2 : 1, argb(al, i % 4 === 0 ? theme.spark2 : theme.spark1))
    }

    if (out === 'destroy') {
      for (var k = 0; k < 12; k++) {
        var ang2 = hash01(k * 9 + 4) * 6.2832
        var d2 = (10 + hash01(k * 5 + 1) * 30) * Math.min(1, p * 1.4)
        var fx = cx + Math.cos(ang2) * d2
        var fy = cy + Math.sin(ang2) * d2 * 0.8 + 22 * p * p
        var fs = (k % 3 === 0) ? 4 : 3
        var al2 = Math.round(240 * Math.max(0, 1 - p * 0.8))
        fillClip(g, L.r, Math.round(fx), Math.round(fy), fs, fs, argb(al2, 0xB9C6D6))
      }
    }

    var bw = Math.min(L.r.w - 30, 320)
    var bh = 34
    var bx = cx - Math.floor(bw / 2)
    var by = L.hud.y + L.hud.h + Math.round(Math.max(6, L.anvil.topY - L.hud.y - L.hud.h) * 0.22)
    var shake = 0
    if ((out === 'down' || out === 'destroy') && el < 420) {
      shake = Math.round(Math.sin(el * 0.11) * (out === 'destroy' ? 4 : 3) * (1 - el / 420))
    }
    fillRect(g, bx + shake + 1, by + 2, bw, bh, (0x66000000 | 0))
    vgrad(g, bx + shake, by, bw, bh, theme.plateTop, theme.plateBot)
    box(g, bx + shake, by, bw, bh, theme.line)
    fillRect(g, bx + shake + 1, by + 1, bw - 2, 1, argb(60, 0xFFFFFF))
    bannerText(g, font, sg.banner, cx + shake, by + 9, bw - 16, theme.text)
    if (sg.sub) drawCenterStr(g, font, fitText(font, sg.sub, bw - 12), cx + shake, by + bh + 5, theme.sub, true)

    var line = stageGradeLine(sg)
    drawCenterStr(g, font, fitText(font, line, L.r.w - 40), cx, by + bh + 16, T.textInvDim, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════
  function drawStage(g, font, sw, sh, state, t, mx, my, out) {
    var L = stageLayout(sw, sh)
    var sg = state.stage
    if (!sg) return
    drawStageBackdrop(g, L, t)

    var heat = 0.75
    if (sg.target) heat = 1 - clamp((t - sg.target.t0) / sg.target.window, 0, 1) * 0.75
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.9

    // 타격 순간 짧은 화면 흔들림
    var shakeX = 0
    var shakeY = 0
    if (sg.shakeT && t - sg.shakeT < STAGE.SHAKE_MS) {
      var k = 1 - (t - sg.shakeT) / STAGE.SHAKE_MS
      shakeX = Math.round(Math.sin((t - sg.shakeT) * 0.09) * 4 * k)
      shakeY = Math.round(Math.cos((t - sg.shakeT) * 0.13) * 3 * k)
    }
    var shook = false
    if (shakeX !== 0 || shakeY !== 0) {
      try { g.pose().pushPose(); g.pose().translate(shakeX, shakeY, 0); shook = true } catch (e) { shook = false }
    }

    // 일러스트가 있으면 모루는 이미 그림에 있다 — 아이템/포인트만 그 위에 얹는다
    if (!L.bg) drawStageAnvil(g, L, t, heat)
    drawStageItem(g, L, sg, t)
    if (sg.phase === 'aim' && sg.target) drawStageTarget(g, font, L, sg, t)
    drawStageStrike(g, L, sg, t)
    drawStageGrade(g, font, L, sg, t)

    if (shook) { try { g.pose().popPose() } catch (e2) {} }

    drawStageHud(g, font, L, state, t)

    var hint = ''
    var hintCol = T.textInv
    if (sg.phase === 'intro') hint = '장비를 모루 위에 올린다...'
    else if (sg.phase === 'aim') {
      var hp = sg.target ? (t - sg.target.t0) / sg.target.window : 0
      hint = '줄어드는 원이 목표 원에 닿는 순간, 원 안을 클릭!'
      hintCol = (sg.target && mgZoneOf(hp) === 0) ? (0xFF8CF5B0 | 0) : FX.gold
    } else if (sg.phase === 'settle') hint = '모루가 빛난다...'
    if (hint) drawCenterStr(g, font, hint, L.anvil.cx, L.r.y + L.r.h - 27, hintCol, true)

    if (sg.phase === 'result') {
      drawStageResult(g, font, L, state, t)
      var el = t - sg.t0
      var ready = el >= STAGE.CONFIRM_MS
      var bw = 92
      var bh = 18
      var bx = L.r.x + L.r.w - bw - 10
      var by = L.r.y + L.r.h - bh - 8
      var hov = hit(mx, my, bx, by, bw, bh)
      if (ready) {
        drawButton(g, font, bx, by, bw, bh, '확인', 'gold', true, hov, false)
      } else {
        drawButton(g, font, bx, by, bw, bh, '확인', 'ghost', false, false, false)
      }
      if (el >= STAGE.CLICK_RETURN_MS) {
        var ct = '스테이지 클릭'
        drawStr(g, font, ct, bx - 6 - font.width(ct), by + 5, T.textInvDim, true)
      }
      if (out) out.push({ x: bx, y: by, w: bw, h: bh, fn: 'confirm' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 연출 그리기 — 3) 마력 각인 플래시
  // ══════════════════════════════════════════════════════════════
  function drawEnchantFlash(g, font, L, state, t) {
    if (!state || !state.flash) return
    var el = t - state.flash.t0
    if (el < 0) return
    var p = clamp(el / ANIM.FLASH_MS, 0, 1)
    var r = L.center
    var cx = r.x + Math.floor(r.w / 2)
    var cy = r.y + 16 + Math.floor((r.h - 44) * 0.32)
    var seal = S.sealById(state.flash.seal)

    // 보라 ↔ 민트 파동
    for (var i = 0; i < 4; i++) {
      var rp = (p + i * 0.22) % 1
      var rx = Math.round(10 + rp * 56)
      var ra = Math.round(170 * (1 - rp))
      if (ra > 4) ringRect(g, r, cx, cy, rx, Math.round(rx * 0.72), argb(ra, i % 2 === 0 ? FX.violetRGB : FX.mintRGB), 1)
    }
    // 초반 플래시
    if (el < 190) {
      var fa = Math.round(140 * (1 - el / 190))
      fillClip(g, r, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(fa, FX.violetRGB))
    }
    // 룬 + 각인 이름
    drawRune(g, cx, cy, 7, argb(255, FX.mintRGB))
    if (seal) {
      drawItem(g, seal.icon, cx - 24, cy - 8)
      drawCenterStr(g, font, fitText(font, seal.name, r.w - 20), cx, cy + 13, FX.mint, true)
    }
    if (el < 560) drawCenterStr(g, font, '마력 각인 중...', cx, cy + 25, T.textInv, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 ↔ 클라이언트 값 읽기
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // KubeJS sendData 는 숫자를 DoubleTag 로 실을 수 있어서 getBoolean 만 믿으면 안 된다
  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key)) return true } catch (e) {}
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key))) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key))) return true } catch (e3) {}
    try { return Boolean(data[key]) } catch (e4) {}
    return false
  }

  // 아이템 컴포넌트 문자열에서 강화 값 읽기 (툴팁용)
  function compsOfStack(st) {
    if (!st) return ''
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e2) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }

  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return null
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ }
      else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '\"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '\"') break
      out += ch
      j++
    }
    return out
  }

  function stackState(st) {
    var out = { enh: 0, lock: false, seals: [] }
    if (!st) return out
    var txt = compsOfStack(st)
    var n = numInText(txt, F.KEY_ENH)
    if (n !== null) out.enh = S.clampInt(n, 0, F.MAX_ENH)
    var l = numInText(txt, F.KEY_LOCK)
    out.lock = l !== null && l > 0
    out.seals = S.decodeSeals(strInText(txt, F.KEY_SEAL1) + ',' + strInText(txt, F.KEY_SEAL2))
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 화면 크기에 맞춰 넓게 (3단)
  // ══════════════════════════════════════════════════════════════
  var HDR = 34
  var PAD = 10
  var GAP = 8

  function layoutOf(sw, sh) {
    var W = Math.min(482, Math.max(372, sw - 20))
    var H = Math.min(268, Math.max(228, sh - 8))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var starY = y + HDR + 4
    var starH = 20
    var bodyY = starY + starH + 5
    var bodyH = H - (bodyY - y) - 26
    var availW = W - PAD * 2
    var leftW = Math.round(availW * 0.30)
    var rightW = Math.round(availW * 0.33)
    var centerW = availW - leftW - rightW - GAP * 2
    var leftX = x + PAD
    var centerX = leftX + leftW + GAP
    var rightX = centerX + centerW + GAP
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      hdr: HDR,
      star: { x: x + 10, y: starY, w: W - 20, h: starH },
      bodyY: bodyY, bodyH: bodyH,
      left: { x: leftX, y: bodyY, w: leftW, h: bodyH },
      center: { x: centerX, y: bodyY, w: centerW, h: bodyH },
      right: { x: rightX, y: bodyY, w: rightW, h: bodyH }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ══════════════════════════════════════════════════════════════
  // 창 크롬 — 잉크 네이비 창틀 + 크림 본문 + 청동 이중 테두리
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g, sw, sh, L) {
    g.fill(0, 0, sw, sh, (0x99000000 | 0))
    // 창 그림자
    g.fill(L.x - 6, L.y + 6, L.x + L.w + 8, L.y + L.h + 12, (0x55000000 | 0))
    g.fill(L.x - 3, L.y + 3, L.x + L.w + 5, L.y + L.h + 8, (0x44000000 | 0))
  }

  function drawWindowBase(g, L) {
    // 바깥 잉크 틀
    g.fill(L.x, L.y, L.x + L.w, L.y + L.h, T.inkOut)
    g.fill(L.x + 1, L.y + 1, L.x + L.w - 1, L.y + L.h - 1, T.ink)
    // 청동 이중 테두리
    box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, T.bronzeDark)
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, T.goldLine)
    g.fill(L.x + 4, L.y + 4, L.x + L.w - 4, L.y + L.h - 4, T.ink)
    // 모서리 장식
    drawCornerOrn(g, L.x + 5, L.y + 5)
    drawCornerOrn(g, L.x + L.w - 6, L.y + 5)
    drawCornerOrn(g, L.x + 5, L.y + L.h - 6)
    drawCornerOrn(g, L.x + L.w - 6, L.y + L.h - 6)
  }

  function drawCornerOrn(g, x, y) {
    g.fill(x - 1, y - 1, x + 3, y + 3, T.goldDim)
    g.fill(x, y, x + 2, y + 2, T.ink)
    g.fill(x - 3, y, x + 4, y + 1, T.goldLine)
    g.fill(x, y - 3, x + 1, y + 4, T.goldLine)
  }

  // 본문 양피지
  function drawBody(g, L) {
    var bx = L.x + 5
    var by = L.y + HDR
    var bw = L.w - 10
    var bh = L.h - HDR - 5
    vgrad(g, bx, by, bw, bh, T.cream, T.cream2)
    g.fill(bx, by, bx + bw, by + 1, T.cream4)
    g.fill(bx, by + bh - 1, bx + bw, by + bh, T.cream4)
    // 옅은 격자 무늬 (양피지 질감)
    for (var yy = by + 6; yy < by + bh - 4; yy += 9) {
      g.fill(bx + 3, yy, bx + bw - 3, yy + 1, (0x0C8A6A32 | 0))
    }
  }

  // 헤더 — 네이비 그라데이션 + 황금 아래 선 + 제목
  function drawHeader(g, font, L, title, subtitle, glyphItem, bare) {
    var x = L.x + 5
    var y = L.y + 5
    var w = L.w - 10
    var h = HDR - 7
    if (!bare) {
      vgrad(g, x, y, w, h, T.navyTop, T.navyBot)
      g.fill(x, y, x + w, y + 1, (0xFF3E4F6E | 0))
      g.fill(x, y + h - 2, x + w, y + h - 1, T.goldDim)
      g.fill(x, y + h - 1, x + w, y + h, T.gold)
    }
    // 왼쪽 엠블럼
    g.fill(x + 6, y + 7, x + 26, y + 27, (0x33000000 | 0))
    box(g, x + 6, y + 7, 20, 20, bare ? (0xFFC9A15C | 0) : T.goldDim)
    vgrad(g, x + 7, y + 8, 18, 18, (0xFF35425C | 0), (0xFF222C3D | 0))
    if (glyphItem) drawItem(g, glyphItem, x + 8, y + 8)
    drawStr(g, font, title, x + 32, y + 6, T.gold, true)
    if (subtitle) drawStr(g, font, subtitle, x + 32 + font.width(title) + 6, y + 6, T.textInvDim, true)
    return { x: x, y: y, w: w, h: h }
  }

  // 자원 칩 (아이템 + 개수)
  function drawChip(g, font, x, y, itemId, text, col, money) {
    var tw = font.width(text)
    var w = tw + 21
    var h = 16
    g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x44000000 | 0))
    vgrad(g, x, y, w, h, (0xFF25303F | 0), (0xFF18202B | 0))
    box(g, x, y, w, h, T.goldDim)
    if (money) drawMoneyIcon(g, x + 1, y, 16)
    else drawItem(g, itemId, x + 1, y)
    drawStr(g, font, text, x + 17, y + 4, col || T.textInv, true)
    return w
  }

  // 닫기 버튼
  function drawClose(g, font, x, y, hovered) {
    if (hovered) {
      vgrad(g, x, y, 16, 16, T.redHi, T.redLo)
      box(g, x, y, 16, 16, (0xFFF0B4AC | 0))
    } else {
      vgrad(g, x, y, 16, 16, (0xFF33405A | 0), (0xFF212A39 | 0))
      box(g, x, y, 16, 16, T.goldDim)
    }
    drawCenterStr(g, font, '×', x + 8, y + 4, T.white, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 패널 · 버튼 · 게이지
  // ══════════════════════════════════════════════════════════════
  function drawColumn(g, font, r, title, sub) {
    // 카드 바탕
    g.fill(r.x + 1, r.y + 2, r.x + r.w + 2, r.y + r.h + 2, (0x22000000 | 0))
    vgrad(g, r.x, r.y, r.w, r.h, T.card, T.cream)
    box(g, r.x, r.y, r.w, r.h, T.cardLine)
    g.fill(r.x + 1, r.y + 1, r.x + r.w - 1, r.y + 2, T.white)
    // 제목 띠
    vgrad(g, r.x + 1, r.y + 1, r.w - 2, 15, (0xFFEFE2C8 | 0), (0xFFE4D4B4 | 0))
    g.fill(r.x + 1, r.y + 16, r.x + r.w - 1, r.y + 17, T.cardLine)
    drawStr(g, font, title, r.x + 6, r.y + 5, T.text, false)
    if (sub) drawStr(g, font, sub, r.x + r.w - 6 - font.width(sub), r.y + 5, T.textDim, false)
    return { x: r.x + 1, y: r.y + 18, w: r.w - 2, h: r.h - 19 }
  }

  function toneColors(tone) {
    if (tone === 'primary') return { top: T.orangeHi, bot: T.orangeLo, line: T.orangeLo, glow: T.orange, text: T.white }
    if (tone === 'danger') return { top: T.redHi, bot: T.redLo, line: T.redLo, glow: T.red, text: T.white }
    if (tone === 'gold') return { top: (0xFFF1D08A | 0), bot: T.goldDim, line: T.goldDim, glow: T.gold, text: T.ink }
    if (tone === 'steel') return { top: T.steelHi, bot: (0xFF28313F | 0), line: T.steel, glow: T.steel, text: T.textInv }
    return { top: (0xFFFFFDF7 | 0), bot: T.cream3, line: T.cardLine, glow: T.bronze, text: T.text }
  }

  function drawButton(g, font, x, y, w, h, label, tone, enabled, hovered, selected) {
    var c = toneColors(tone)
    // 입체 광택 버튼 텍스처 (주요 버튼만). 없으면 아래 그라데이션으로 그린다.
    if (enabled && !selected) {
      var texName = tone === 'primary' ? 'btnOrange' : (tone === 'gold' ? 'btnGold' : '')
      if (texName && blitTex(g, texName, x, y, w, h)) {
        if (selected) g.fill(x + 2, y + h - 3, x + w - 2, y + h - 1, c.glow)
        if (hovered) g.fill(x + 2, y + 2, x + w - 2, y + h - 2, (0x26FFFFFF | 0))
        var txT = x + Math.floor((w - font.width(label)) / 2)
        var tyT = y + Math.floor((h - 8) / 2)
        drawStr(g, font, fitText(font, label, w - 8), txT, tyT, c.text, (tone === 'gold') ? false : true)
        return
      }
    }
    var top = c.top
    var bot = c.bot
    if (!enabled) {
      top = (0xFFD9D2C4 | 0)
      bot = (0xFFC4BCAD | 0)
    } else if (hovered) {
      top = mixColor(c.top, T.white, 0.18)
      bot = mixColor(c.bot, T.white, 0.06)
    }
    // 그림자
    g.fill(x + 1, y + 2, x + w + 1, y + h + 2, (0x33000000 | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, enabled ? c.line : (0xFFA79E8E | 0))
    g.fill(x + 1, y + 1, x + w - 1, y + 2, enabled ? (0x66FFFFFF | 0) : (0x33FFFFFF | 0))
    g.fill(x + 1, y + h - 3, x + w - 1, y + h - 2, (0x33000000 | 0))
    if (selected) {
      g.fill(x + 2, y + h - 2, x + w - 2, y + h - 1, c.glow)
    }
    var tx = x + Math.floor((w - font.width(label)) / 2)
    var ty = y + Math.floor((h - 8) / 2)
    drawStr(g, font, label, tx, ty, enabled ? c.text : (0xFF8B8578 | 0), (enabled && tone && tone !== 'gold' && tone !== 'ghost') ? true : false)
    // 광택 버튼의 대각선 하이라이트
    if (enabled && (tone === 'primary' || tone === 'danger')) {
      for (var i = 0; i < Math.min(w, h); i += 1) {
        if (i < 3) continue
        g.fill(x + 3 + i, y + 3, x + 4 + i, y + 4, (0x30FFFFFF | 0))
      }
    }
  }

  function drawTabBar(g, font, x, y, tabs, activeId, mx, my, pushClick) {
    var cx = x
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var w = t.w || (font.width(t.label) + 18)
      var hov = hit(mx, my, cx, y, w, 18)
      var sel = activeId === t.id
      var col = sel ? T.gold : T.textInvDim
      // 탭 텍스처 (있으면) — 선택/비선택 두 장
      if (!blitTex(g, sel ? 'tabOn' : 'tabOff', cx, y, w, 18)) {
        var c = sel ? { top: (0xFF3B4C6B | 0), bot: (0xFF24304A | 0) } : { top: (0x32141A24 | 0), bot: (0x22141A24 | 0) }
        if (hov && !sel) { c = { top: (0x50FFFFFF | 0), bot: (0x30FFFFFF | 0) } }
        vgrad(g, cx, y, w, 18, c.top, c.bot)
        box(g, cx, y, w, 18, sel ? T.gold : (0x55D9AE63 | 0))
        if (sel) g.fill(cx + 1, y + 17, cx + w - 1, y + 18, T.gold)
      } else if (hov && !sel) {
        g.fill(cx + 1, y + 1, cx + w - 1, y + 17, (0x22FFFFFF | 0))
      }
      drawStr(g, font, t.label, cx + Math.floor((w - font.width(t.label)) / 2), y + 5, col, true)
      if (pushClick) pushClick(cx, y, w, 18, t.id)
      cx += w + 3
    }
  }

  // 확률 게이지 (칸 20개)
  function drawProbBar(g, x, y, w, h, percent) {
    var p = clamp(percent, 0, 100)
    var cols = 20
    var gap = 1
    var cw = Math.floor((w - gap * (cols - 1)) / cols)
    if (!(cw > 0) || !(h > 0)) return
    var filled = Math.round(p / 100 * cols)
    var fillTop = p >= 60 ? T.greenHi : (p >= 35 ? (0xFFE3B341 | 0) : T.redHi)
    var fillBot = p >= 60 ? (0xFF2C7B4F | 0) : (p >= 35 ? (0xFFB07E14 | 0) : (0xFF8E2A1E | 0))
    for (var i = 0; i < cols; i++) {
      var cxp = x + i * (cw + gap)
      g.fill(cxp, y, cxp + cw, y + h, T.cream3)
      if (i < filled) vgrad(g, cxp, y, cw, h, fillTop, fillBot)
      g.fill(cxp, y + h - 1, cxp + cw, y + h, (0x33000000 | 0))
    }
    box(g, x - 1, y - 1, w + 2, h + 2, T.cardLine)
  }

  // 단계 핍 (0~10)
  function drawEnhPips(g, x, y, w, level, maxLevel) {
    var n = maxLevel
    var gap = 2
    var cw = Math.floor((w - gap * (n - 1)) / n)
    if (!(cw > 0)) return
    for (var i = 0; i < n; i++) {
      var cxp = x + i * (cw + gap)
      var on = i < level
      var col = on ? S.enhColor(i + 1) : (0xFFD8CCB4 | 0)
      g.fill(cxp, y, cxp + cw, y + 3, col)
      if (on) g.fill(cxp, y, cxp + cw, y + 1, mixColor(col, T.white, 0.5))
    }
  }

  function drawRuneSlot(g, font, x, y, w, h, seal, canRemove, mx, my) {
    vgrad(g, x, y, w, h, seal ? (0xFF2B3B4E | 0) : (0xFFF3EADA | 0), seal ? (0xFF1C2634 | 0) : (0xFFE8DCC4 | 0))
    box(g, x, y, w, h, seal ? T.goldDim : T.cardLine)
    if (seal) {
      var cx = x + 12
      var cy = y + Math.floor(h / 2)
      drawRune(g, cx, cy, 5, T.gold)
      drawItem(g, seal.icon, x + 21, y + Math.floor((h - 16) / 2))
      drawStr(g, font, fitText(font, seal.name, w - 56), x + 40, y + Math.floor(h / 2) - 8, T.gold, true)
      drawStr(g, font, seal.short, x + 40, y + Math.floor(h / 2) + 2, T.textInvDim, true)
      if (canRemove) {
        var bx = x + w - 13
        var by = y + Math.floor(h / 2) - 5
        if (hit(mx, my, bx - 2, by - 2, 14, 14)) {
          g.fill(bx - 2, by - 2, bx + 12, by + 12, T.red)
        }
        drawCenterStr(g, font, '×', bx + 4, by, T.white, true)
      }
    } else {
      dashedLine(g, x + 6, y + Math.floor(h / 2), w - 12, T.cream4)
      drawStr(g, font, '빈 각인 슬롯', x + 10, y + Math.floor(h / 2) - 4, T.textFaint, false)
    }
  }

  function drawRune(g, cx, cy, r, col) {
    var rr = Math.max(1, Math.round(r))
    for (var i = 0; i < rr; i++) {
      fillRect(g, cx - i, cy - (rr - i), i * 2 + 1, 1, col)
      fillRect(g, cx - i, cy + (rr - i) - 1, i * 2 + 1, 1, col)
    }
    fillRect(g, cx - 1, cy - rr + 1, 2, Math.max(1, rr * 2 - 2), mixColor(col, T.white, 0.35))
  }

  // 상태 문구 띠
  function drawStatus(g, font, L, msg) {
    if (!msg) return
    var text = fitText(font, msg, L.w - 60)
    var tw = font.width(text)
    var w = tw + 24
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.y + L.h - 18
    g.fill(x + 1, y + 2, x + w + 1, y + 13, (0x44000000 | 0))
    vgrad(g, x, y, w, 12, (0xF2141A24 | 0), (0xF20E131C | 0))
    box(g, x, y, w, 12, T.gold)
    g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x40FFFFFF | 0))
    fillRect(g, x + 5, y + 5, 4, 4, T.gold)
    drawStr(g, font, text, x + 12, y + 2, T.textInv, true)
  }

  // 아이템 툴팁
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = font.width(String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 10
    var boxH = lines.length * 10 + 6
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    g.fill(tx - 1, ty - 1, tx + boxW + 1, ty + boxH + 1, (0x60000000 | 0))
    vgrad(g, tx, ty, boxW, boxH, (0xFF1E2634 | 0), (0xFF141A24 | 0))
    box(g, tx, ty, boxW, boxH, T.goldDim)
    for (var j = 0; j < lines.length; j++) {
      drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), true)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 장비 리스트 (왼쪽 단)
  // ══════════════════════════════════════════════════════════════
  var ROW_H = 24

  function drawItemsList(g, font, r, items, selKey, scroll, mx, my, pushClick, highlightLocked, bottomPad) {
    var area = drawColumn(g, font, r, '장비 목록', items.length + '개')
    var listH = areasListH(area) - (bottomPad || 0)
    var rowH = ROW_H
    var visible = Math.max(1, Math.floor(listH / rowH))
    var maxScroll = Math.max(0, items.length - visible)
    var sc = clampInt(scroll, 0, maxScroll)
    var tip = null
    for (var i = 0; i < visible; i++) {
      var idx = sc + i
      if (idx >= items.length) break
      var it = items[idx]
      var y = area.y + 2 + i * rowH
      var hov = hit(mx, my, area.x + 2, y, area.w - 4, rowH - 2)
      var sel = it.key === selKey
      if (sel) {
        vgrad(g, area.x + 2, y, area.w - 4, rowH - 2, (0xFFFFF3D6 | 0), (0xFFF4E3BE | 0))
        box(g, area.x + 2, y, area.w - 4, rowH - 2, T.orange)
        g.fill(area.x + 2, y, area.x + 4, y + rowH - 2, T.orange)
      } else if (hov) {
        fillRect(g, area.x + 2, y, area.w - 4, rowH - 2, (0x1A3B3122 | 0))
      }
      // 아이콘 칸
      var slotX = area.x + 6
      var slotY = y + 2
      var locked = it.lock
      drawMiniSlot(g, slotX, slotY, 20, 20, sel)
      drawItem(g, it.itemId, slotX + 2, slotY + 2)
      // 이름
      var nameW = area.w - 46
      var nm = fitText(font, itemName(it.itemId), nameW)
      var nameCol = it.enh > 0 ? S.enhColor(it.enh) : T.text
      if (highlightLocked && locked) nameCol = T.textDim
      drawStr(g, font, nm, slotX + 25, y + 1, nameCol, false)
      // 두 번째 줄: +N · 분류 · 각인 수
      var sub = []
      if (it.enh > 0) sub.push('+' + it.enh)
      sub.push(it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구'))
      if (it.seals && it.seals.length > 0) sub.push('◆' + it.seals.length)
      if (it.worn) sub.push('착용중')
      drawStr(g, font, sub.join(' · '), slotX + 25, y + 11, T.textDim, false)
      if (locked) {
        g.fill(area.x + area.w - 18, y + 6, area.x + area.w - 6, y + 17, T.bronze)
        box(g, area.x + area.w - 18, y + 6, 12, 11, T.bronzeDark)
        drawCenterStr(g, font, '잠', area.x + area.w - 12, y + 8, T.white, true)
      }
      if (pushClick) pushClick(area.x + 2, y, area.w - 4, rowH - 2, it.key)
      if (hov) {
        tip = { list: [] }
        tip.list.push({ text: itemName(it.itemId), color: nameCol })
        if (it.enh > 0) tip.list.push({ text: '강화 +' + it.enh, color: S.enhColor(it.enh) })
        if (it.seals && it.seals.length > 0) {
          for (var k = 0; k < it.seals.length; k++) {
            var sd = S.sealById(it.seals[k])
            if (sd) tip.list.push({ text: '◆ ' + sd.name, color: T.gold })
          }
        }
        tip.list.push({ text: locked ? '잠김 — 잠금 탭에서 해제' : '클릭해서 선택', color: T.textInvDim })
      }
    }
    // 스크롤 표시
    if (maxScroll > 0) {
      var trackX = area.x + area.w - 4
      var trackY = area.y + 2
      var trackH = listH - 4
      g.fill(trackX, trackY, trackX + 2, trackY + trackH, (0x22000000 | 0))
      var thumbH = Math.max(12, Math.floor(trackH * visible / items.length))
      var travel = Math.max(1, trackH - thumbH)
      var tpos = maxScroll === 0 ? 0 : sc / maxScroll
      g.fill(trackX, trackY + Math.round(travel * tpos), trackX + 2, trackY + Math.round(travel * tpos) + thumbH, T.bronze)
    }
    return { tip: tip, maxScroll: maxScroll, visible: visible }
  }

  function areasListH(area) {
    return area.h - 6
  }

  function drawMiniSlot(g, x, y, w, h, selected) {
    g.fill(x, y, x + w, y + h, selected ? (0xFF47392A | 0) : T.slotIn)
    g.fill(x + 1, y + 1, x + w - 1, y + h - 1, T.slotIn2)
    box(g, x, y, w, h, selected ? T.gold : (0xFF3A4456 | 0))
    g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x30FFFFFF | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 장비 카드
  // ══════════════════════════════════════════════════════════════
  function drawHeroCard(g, font, r, item, state) {
    var area = drawColumn(g, font, r, '장비 정보', '')
    var cx = area.x + Math.floor(area.w / 2)

    if (!item) {
      drawCenterStr(g, font, '왼쪽에서 장비를 선택하세요', cx, area.y + 34, T.textFaint, false)
      drawCenterStr(g, font, '인벤토리에 있는 장비가 여기 보입니다', cx, area.y + 46, T.textFaint, false)
      return { area: area }
    }

    var enh = item.enh || 0
    var glow = S.enhColor(enh)
    // v7: 카드가 낮으면 아이콘 칸을 줄여 아래 내용(마력 각인)이 카드 밖으로 나가지 않게
    var slotSize = area.h < 132 ? 34 : (area.h < 150 ? 42 : 52)
    var slotY = area.y + 5
    var slotX = cx - Math.floor(slotSize / 2)

    // 빛나는 마법진 전시대 (텍스처가 있으면 장비 뒤에 깔린다)
    var pedSize = Math.min(area.w - 10, Math.max(84, slotSize * 1.85))
    blitTex(g, 'pedestal', cx - pedSize / 2, slotY + slotSize / 2 - pedSize / 2 - 2, pedSize, pedSize)

    // 발광 테두리 (7강 이상)
    if (enh >= 7) {
      for (var gi = 3; gi >= 1; gi--) {
        box(g, slotX - gi, slotY - gi, slotSize + gi * 2, slotSize + gi * 2, (0x28FFFFFF | 0))
      }
    }
    g.fill(slotX - 2, slotY - 2, slotX + slotSize + 2, slotY + slotSize + 2, (0x33000000 | 0))
    vgrad(g, slotX, slotY, slotSize, slotSize, T.slotIn, T.slotIn2)
    box(g, slotX - 1, slotY - 1, slotSize + 2, slotSize + 2, enh > 0 ? glow : T.bronze)
    fillRect(g, slotX, slotY, slotSize, 1, (0x30FFFFFF | 0))
    drawItemScaled(g, item.itemId, cx, slotY + Math.floor(slotSize / 2), slotSize / 24)
    if (enh > 0) {
      var badge = '+' + enh
      var bw = font.width(badge) + 8
      fillRect(g, slotX + slotSize - bw + 2, slotY + slotSize - 12, bw, 14, (0xFF141A24 | 0))
      box(g, slotX + slotSize - bw + 2, slotY + slotSize - 12, bw, 14, glow)
      drawStr(g, font, badge, slotX + slotSize - bw + 6, slotY + slotSize - 9, glow, true)
    }

    var ty = slotY + slotSize + 6
    var name = itemName(item.itemId)
    drawCenterStr(g, font, fitText(font, name, area.w - 12), cx, ty, enh > 0 ? S.enhColor(enh) : T.text, false)
    ty += 10
    drawCenterStr(g, font, (item.cat === 'weapon' ? '무기' : (item.cat === 'armor' ? '방어구' : '도구')) + ' · ' + (item.worn ? '착용중' : '인벤토리'), cx, ty, T.textDim, false)
    ty += 11
    fillRect(g, area.x + 8, ty, area.w - 16, 1, T.cardLine)
    ty += 5

    // 강화 전 → 후 스탯 비교
    var b = S.bonusOf(item.cat, enh, item.seals)
    var nx = Math.min(F.MAX_ENH, enh + 1)
    var rows = []
    if (item.cat === 'weapon') rows.push({ k: '공격력', from: '+' + pct2(b.atk), to: '+' + pct2(nx * S.BONUS.ATK_PER) })
    else if (item.cat === 'armor') rows.push({ k: '방어력', from: '+' + pct2(b.armor), to: '+' + pct2(nx * S.BONUS.ARMOR_PER) })
    else rows.push({ k: '채굴 속도', from: '+' + Math.round(b.minePct) + '%', to: '+' + Math.round(nx * S.BONUS.MINE_PER * 100) + '%' })
    drawStr(g, font, '강화 전', area.x + 8, ty, T.textFaint, false)
    drawStr(g, font, '강화 후', area.x + area.w - 8 - font.width('강화 후'), ty, T.textFaint, false)
    ty += 10
    for (var i = 0; i < rows.length; i++) {
      drawStr(g, font, rows[i].k, area.x + 8, ty, T.textDim, false)
      var fw = font.width(rows[i].from)
      var tw = font.width(rows[i].to)
      var midX = area.x + 8 + (area.w - 16 - fw - tw) / 2
      drawStr(g, font, rows[i].from, midX, ty, T.text, false)
      drawStr(g, font, '→', midX + fw + 3, ty, T.bronze, false)
      drawStr(g, font, rows[i].to, area.x + area.w - 8 - tw, ty, S.enhColor(nx), false)
      ty += 10
    }
    ty += 2
    fillRect(g, area.x + 8, ty, area.w - 16, 1, T.cardLine)
    ty += 5

    // 각인
    drawStr(g, font, '마력 각인', area.x + 8, ty, T.textDim, false)
    ty += 10
    if (!item.seals || item.seals.length === 0) {
      drawStr(g, font, '없음 — 마법부여대에서 부여', area.x + 8, ty, T.textFaint, false)
      ty += 10
    } else {
      for (var si = 0; si < item.seals.length && si < 2; si++) {
        var seal = S.sealById(item.seals[si])
        if (!seal) continue
        drawRune(g, area.x + 12, ty + 4, 4, T.teal)
        drawStr(g, font, fitText(font, seal.name, area.w - 30), area.x + 20, ty, T.text, false)
        ty += 10
      }
    }

    if (item.lock) {
      fillRect(g, area.x + area.w - 40, area.y + 3, 24, 11, T.bronze)
      box(g, area.x + area.w - 40, area.y + 3, 24, 11, T.bronzeDark)
      drawCenterStr(g, font, '잠김', area.x + area.w - 28, area.y + 4, T.white, true)
    }
    return { area: area }
  }

  // ══════════════════════════════════════════════════════════════
  // 별 게이지 (상단) — 메이플 스타포스 느낌
  // ══════════════════════════════════════════════════════════════
  function drawStarBand(g, font, L, item) {
    var r = L.star
    vgrad(g, r.x, r.y, r.w, r.h, (0xFF243049 | 0), (0xFF141C28 | 0))
    box(g, r.x, r.y, r.w, r.h, T.goldDim)
    fillRect(g, r.x + 1, r.y + 1, r.w - 2, 1, (0x40FFFFFF | 0))
    drawStr(g, font, '강화 단계', r.x + 8, r.y + 6, T.textInvDim, true)
    var enh = item ? (item.enh || 0) : 0
    var maxLv = F.MAX_ENH
    var right = ''
    var col = T.textFaint
    if (item) {
      if (enh >= maxLv) { right = 'MAX  ★'; col = S.enhColor(maxLv) }
      else { right = '+' + enh + '  →  +' + (enh + 1); col = S.enhColor(enh) }
    }
    var rightW = item ? font.width(right) : 0
    var sx = r.x + 8 + font.width('강화 단계') + 8
    var avail = (r.x + r.w - 8 - rightW - 8) - sx
    // 5성씩 4묶음 (메이플 스타포스 스타일) — 폭에 맞춰 별 간격을 줄인다
    var groups = Math.ceil(maxLv / 5)
    var gapGroup = 6
    var spacing = Math.floor((avail - gapGroup * (groups - 1)) / Math.max(1, maxLv))
    if (spacing > 12) spacing = 12
    if (spacing < 8) spacing = 8
    for (var gr = 0; gr < groups; gr++) {
      var gx0 = sx + gr * (5 * spacing + gapGroup)
      var gw = 5 * spacing
      // 묶음 받침
      fillRect(g, gx0 - 2, r.y + 3, Math.min(gx0 + gw - 1, r.x + r.w - 10) - (gx0 - 2), r.h - 10, gr % 2 === 0 ? (0x1CFFD98A | 0) : (0x0CFFFFFF | 0))
      for (var i2 = 0; i2 < 5; i2++) {
        var idx = gr * 5 + i2
        if (idx >= maxLv) break
        var x = gx0 + i2 * spacing
        var on = idx < enh
        if (on) drawStr(g, font, '★', x, r.y + 4, (0x40FFD98A | 0), true)
        drawStr(g, font, '★', x, r.y + 5, on ? S.enhColor(idx + 1) : (0xFF39435A | 0), true)
      }
    }
    drawStr(g, font, right, r.x + r.w - 8 - rightW, r.y + 6, col, true)
    // 별 아래 진행선
    var lineY = r.y + r.h - 4
    var starsW = maxLv * spacing + (groups - 1) * gapGroup
    fillRect(g, sx, lineY, Math.max(1, starsW - 2), 1, (0xFF2C3547 | 0))
    if (enh > 0) {
      var doneW = enh * spacing + Math.floor(enh / 5) * gapGroup - 2
      fillRect(g, sx, lineY, Math.max(1, doneW), 1, S.enhColor(enh))
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4분할 확률 바 (성공/유지/하락/파괴)
  // ══════════════════════════════════════════════════════════════
  function drawOddsBar(g, x, y, w, h, o) {
    var total = o.succ + o.stay + o.down + o.destroy
    if (total <= 0) total = 100
    var segs = [
      { v: o.succ, a: (0xFF6ED49A | 0), b: (0xFF2C7B4F | 0) },
      { v: o.stay, a: (0xFFC6CEDC | 0), b: (0xFF8B95A6 | 0) },
      { v: o.down, a: (0xFFF0C04A | 0), b: (0xFFB07E14 | 0) },
      { v: o.destroy, a: (0xFFF0715E | 0), b: (0xFF8E2A1E | 0) }
    ]
    fillRect(g, x, y, w, h, (0xFF2A3243 | 0))
    var px = x
    for (var i = 0; i < segs.length; i++) {
      if (segs[i].v <= 0) continue
      var sw = (i === segs.length - 1) ? (x + w - px) : Math.round(w * segs[i].v / total)
      if (sw > 0) {
        vgrad(g, px, y, sw, h, segs[i].a, segs[i].b)
        fillRect(g, px, y, sw, 1, (0x50FFFFFF | 0))
      }
      px += sw
    }
    box(g, x - 1, y - 1, w + 2, h + 2, T.cardLine)
  }

  function drawLegendCell(g, font, x, y, w, label, value, col) {
    fillRect(g, x, y + 3, 4, 4, col)
    drawStr(g, font, label, x + 7, y, T.textDim, false)
    var t = value + '%'
    drawStr(g, font, t, x + w - font.width(t), y, col, false)
  }

  // ── 촉매 카드 (ON/OFF) — 한 줄짜리 컴팩트 카드 ──────────────────
  //  [아이콘] 이름                 2개  [ON]
  function drawToggleCard(g, font, x, y, w, h, itemId, label, count, on, hovered, disabled) {
    var top = disabled ? (0xFFEFE8D8 | 0) : (on ? (0xFF20342A | 0) : (0xFFF6EFE0 | 0))
    var bot = disabled ? (0xFFE3DBC9 | 0) : (on ? (0xFF16241C | 0) : (0xFFEBE0CB | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, on ? T.green : T.cardLine)
    var iy = y + Math.floor((h - 16) / 2)
    drawItem(g, itemId, x + 2, iy)
    var pw = 24
    var px = x + w - pw - 2
    var cnt = String(count) + '개'
    var cntW = font.width(cnt)
    var labelMax = w - 24 - pw - cntW - 8
    var ty = y + Math.floor((h - 8) / 2)
    var labelCol = disabled ? T.textFaint : (on ? T.white : T.text)
    drawStr(g, font, fitText(font, label, labelMax), x + 19, ty, labelCol, (on && !disabled) ? true : false)
    var cntCol = disabled ? T.textFaint : (count > 0 ? (on ? (0xFF9BE3B4 | 0) : T.bronze) : T.red)
    drawStr(g, font, cnt, px - cntW - 4, ty, cntCol, (on && !disabled) ? true : false)
    fillRect(g, px, y + 2, pw, h - 4, disabled ? (0xFFD5CDBC | 0) : (on ? T.green : (0xFFD8CCB4 | 0)))
    box(g, px, y + 2, pw, h - 4, on ? (0xFF2C7B4F | 0) : T.cardLine)
    drawCenterStr(g, font, on ? 'ON' : 'OFF', px + Math.floor(pw / 2), ty, on ? T.white : T.textDim, on ? true : false)
    if (hovered && !disabled) box(g, x - 1, y - 1, w + 2, h + 2, (0x66FFFFFF | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 단 — 확률 · 재료 · 보호 아이템 · 강화 버튼
  // ══════════════════════════════════════════════════════════════
  function drawAnvilRight(g, font, r, state, item, mx, my, pushClick) {
    var title = state.tab === 'disassemble' ? '분해 정보' : (state.tab === 'lock' ? '잠금' : '강화 확률')
    var area = drawColumn(g, font, r, title, '')
    var x = area.x + 5
    var w = area.w - 10
    var y = area.y + 4

    if (!item) {
      drawCenterStr(g, font, '장비를 선택하세요', area.x + Math.floor(area.w / 2), y + 24, T.textFaint, false)
      return { area: area, cta: null }
    }

    if (state.tab === 'disassemble') {
      var salvage = S.salvageList(item.itemId, item.enh, item.seals)
      drawStr(g, font, '분해하면 돌아오는 것', x, y, T.textDim, false)
      y += 12
      for (var i = 0; i < salvage.items.length && i < 6; i++) {
        var it = salvage.items[i]
        drawItem(g, it.id, x, y - 1)
        drawStr(g, font, fitText(font, itemName(it.id), w - 40), x + 19, y, T.text, false)
        var cnt = '×' + it.n
        drawStr(g, font, cnt, x + w - font.width(cnt), y, T.bronze, false)
        y += 13
      }
      if (salvage.xp > 0) drawStr(g, font, '경험치 +' + salvage.xp, x, y, T.textDim, false)
      y += 14
      var warn = wrapText(font, '분해하면 이 장비는 사라집니다. 강화·각인도 함께 사라져요.', w, 2)
      for (var wi = 0; wi < warn.length; wi++) drawStr(g, font, warn[wi], x, y + wi * 10, T.red, false)
      var by = area.y + area.h - 30
      var hov = hit(mx, my, x, by, w, 26)
      drawButton(g, font, x, by, w, 26, '분해하기', 'danger', true, hov, false)
      if (pushClick) pushClick(x, by, w, 26, 'disassemble')
      return { area: area, cta: { x: x, y: by, w: w, h: 26 }, kind: 'disassemble' }
    }

    if (state.tab === 'lock') {
      drawStr(g, font, '잠금 상태', x, y, T.textDim, false)
      y += 12
      drawStr(g, font, item.lock ? '잠김 (보호됨)' : '열림', x, y, item.lock ? T.red : T.green, false)
      y += 16
      var info = wrapText(font, item.lock ? '강화·분해에서 이 장비를 지켜 줍니다.' : '잠그면 실수로 강화하거나 분해하지 않습니다.', w, 3)
      for (var li = 0; li < info.length; li++) drawStr(g, font, info[li], x, y + li * 10, T.textDim, false)
      var by2 = area.y + area.h - 30
      var hov2 = hit(mx, my, x, by2, w, 26)
      drawButton(g, font, x, by2, w, 26, item.lock ? '잠금 해제' : '잠금 설정', 'steel', true, hov2, false)
      if (pushClick) pushClick(x, by2, w, 26, item.lock ? 'unlock' : 'lock')
      return { area: area, cta: { x: x, y: by2, w: w, h: 26 }, kind: 'lock' }
    }

    // ── 강화 탭 ──────────────────────────────────────────────
    var enh = item.enh || 0
    if (enh >= F.MAX_ENH) {
      drawCenterStr(g, font, '★ 최고 단계 ★', area.x + Math.floor(area.w / 2), y + 18, T.gold, false)
      var doneMsg = wrapText(font, '더 이상 강화할 수 없습니다. 분해하면 재료를 돌려받습니다.', w, 3)
      for (var dm = 0; dm < doneMsg.length; dm++) drawStr(g, font, doneMsg[dm], x, y + 34 + dm * 10, T.textDim, false)
      return { area: area, cta: null }
    }

    // 촉매 3종: 파괴 방지석 · 하락 방지권 · 성공률 보석
    var downPossible = canDownRow(enh)
    var o = S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn)
    var cost = S.costOf(enh)

    // v7: 창이 낮으면(area.h < 132) 확률 숫자를 조금 줄이고 범례 2줄을 접어
    //     재료·촉매·버튼이 서로 겹치지 않게 한다 (값은 확률 바와 색으로 보인다).
    var tight = area.h < 132
    var rateCol = o.succ >= 60 ? T.green : (o.succ >= 35 ? T.bronze : T.red)
    drawTextScaled(g, font, o.succ + '%', x, y - 2, tight ? 1.35 : 1.7, rateCol, false)
    if (state.luckOn) drawStr(g, font, '성공 +' + F.LUCK_BONUS + '%p', x + (tight ? 34 : 46), y + 1, (0xFF9BE3B4 | 0), false)
    y += tight ? 13 : 15
    drawOddsBar(g, x, y, w, 8, o)
    y += 10
    var half = Math.floor(w / 2)
    if (!tight) {
      drawLegendCell(g, font, x, y, half, '성공', o.succ, T.green)
      drawLegendCell(g, font, x + half, y, half, '유지', o.stay, T.textDim)
      y += 9
      drawLegendCell(g, font, x, y, half, '하락', o.down, o.down > 0 ? (0xFFD9A21B | 0) : T.textFaint)
      drawLegendCell(g, font, x + half, y, half, '파괴', o.destroy, o.destroy > 0 ? T.red : T.textFaint)
      y += 10
    } else {
      var lt = '성공 ' + o.succ + '%'
      drawStr(g, font, lt, x, y, T.green, false)
      y += 9
    }
    fillRect(g, x, y, w, 1, T.cardLine)
    y += 3

    // 재료: 원(골드) + 강화석
    var goldHave = Math.floor(state.goldTotal || 0)
    drawMoneyIcon(g, x, y - 1, 16)
    drawStr(g, font, '원', x + 18, y, T.text, false)
    var gt = S.goldText(goldHave) + ' / ' + S.goldText(cost.gold)
    // 창이 좁으면 '보유 / 필요' 가 라벨을 덮으므로 필요량만 (보유량은 위 칩에 있다)
    if (font.width(gt) > w - 40) gt = S.goldText(cost.gold)
    drawStr(g, font, gt, x + w - font.width(gt), y, goldHave >= cost.gold ? T.green : T.red, false)
    y += 11

    var haveStone = state.stones + Math.floor(state.stoneSub / F.SUB_STONE_N)
    drawItem(g, F.ITEM_STONE, x, y - 1)
    drawStr(g, font, '강화석', x + 18, y, T.text, false)
    var st = haveStone + ' / ' + cost.stones
    if (font.width(st) > w - 52) st = String(cost.stones)
    drawStr(g, font, st, x + w - font.width(st), y, haveStone >= cost.stones ? T.green : T.red, false)
    y += 11

    // 경고 / 확인
    var needConfirm = o.destroy > 0 && !state.protectOn
    if (needConfirm) {
      drawStr(g, font, fitText(font, '파괴 ' + o.destroy + '% — 방지석 없이 강화!', w), x, y, T.red, false)
      y += 9
    } else if (state.confirm) {
      drawStr(g, font, fitText(font, '한 번 더 누르면 강화합니다', w), x, y, T.bronze, false)
      y += 9
    }

    // 촉매 카드 3종 — 버튼 위에 붙여 그리고, 창이 낮아 자리가 없으면 한 줄짜리 토글로 접는다
    var btnY = area.y + area.h - 30
    var cardH = 15
    var cardsNeed = (cardH + 1) * 3
    if (y + cardsNeed > btnY - 2) { cardH = 13; cardsNeed = (cardH + 1) * 3 }
    if (y + cardsNeed > btnY - 2) { cardH = 11; cardsNeed = (cardH + 1) * 3 }
    var cardsY = y
    if (cardsY + cardsNeed <= btnY - 2) {
      y = cardsY
      var pHov = hit(mx, my, x, y, w, cardH)
      drawToggleCard(g, font, x, y, w, cardH, F.ITEM_PROTECT, '파괴 방지석', state.protect, state.protectOn, pHov, false)
      if (pushClick) pushClick(x, y, w, cardH, 'protect')
      y += cardH + 1
      var dHov = hit(mx, my, x, y, w, cardH)
      drawToggleCard(g, font, x, y, w, cardH, F.ITEM_DOWN, '하락 방지권', state.downProtect, state.downProtectOn, dHov, !downPossible)
      if (pushClick) pushClick(x, y, w, cardH, 'down')
      y += cardH + 1
      var lHov = hit(mx, my, x, y, w, cardH)
      drawToggleCard(g, font, x, y, w, cardH, F.ITEM_LUCK, '성공률 보석', state.luck, state.luckOn, lHov, false)
      if (pushClick) pushClick(x, y, w, cardH, 'luck')
      y += cardH + 1
    } else {
      // 아주 작은 창(예: 372x228) — 촉매를 한 줄 버튼 3개로 접어 겹침을 없앤다
      var compH = 11
      var compGap = 2
      var compW = Math.floor((w - compGap * 2) / 3)
      var compY = btnY - 4 - compH
      var comps = [
        { label: '방지석', on: state.protectOn, dis: false, action: 'protect' },
        { label: '하락권', on: state.downProtectOn, dis: !downPossible, action: 'down' },
        { label: '보석', on: state.luckOn, dis: false, action: 'luck' }
      ]
      for (var cc = 0; cc < comps.length; cc++) {
        var cp = comps[cc]
        var cpx = x + cc * (compW + compGap)
        var cHov = hit(mx, my, cpx, compY, compW, compH)
        drawButton(g, font, cpx, compY, compW, compH, cp.label, cp.on ? 'primary' : 'ghost', !cp.dis, cHov, cp.on)
        if (pushClick) pushClick(cpx, compY, compW, compH, cp.action)
      }
      y = compY
    }

    var can = !item.lock
    var label = '강화'
    var tone = 'primary'
    if (state.confirm && needConfirm) {
      label = '정말 강화 (파괴 ' + o.destroy + '%)'
      tone = 'danger'
    }
    var hovB = hit(mx, my, x, btnY, w, 26)
    drawButton(g, font, x, btnY, w, 26, label, tone, can, hovB, false)
    if (item.lock) drawStr(g, font, '잠긴 장비입니다', x, y <= btnY - 9 ? btnY - 9 : y, T.red, false)
    if (pushClick) pushClick(x, btnY, w, 26, 'enhance')
    return { area: area, cta: { x: x, y: btnY, w: w, h: 26 }, kind: 'enhance' }
  }

  // ══════════════════════════════════════════════════════════════
  // 모루 화면
  // ══════════════════════════════════════════════════════════════
  function newAnvilState(d) {
    return {
      mode: 'anvil',
      tab: 'enhance',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      stones: nbtNum(d, 'stones', 0),
      stoneSub: nbtNum(d, 'stoneSub', 0),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      protect: nbtNum(d, 'protect', 0),
      downProtect: nbtNum(d, 'downProtect', 0),
      luck: nbtNum(d, 'luck', 0),
      gold: nbtNum(d, 'gold', -1),
      goldIngots: nbtNum(d, 'goldIngots', 0),
      goldTotal: nbtNum(d, 'goldTotal', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      selKey: '',
      protectOn: false,
      downProtectOn: false,
      luckOn: false,
      confirm: false,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      // ── v3 연출 상태 ──
      animState: 'idle',   // idle | stage
      stage: null,         // 단조 스테이지 (stageEnter 가 채운다)
      flash: null
    }
  }

  function findItem(state, key) {
    var list = state.items || []
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i]
    }
    return null
  }

  function ensureSelection(state) {
    if (findItem(state, state.selKey)) return
    state.selKey = state.items.length > 0 ? state.items[0].key : ''
  }

  function openAnvilScreen(data, existingState) {
    var state = existingState || newAnvilState(data)
    ensureSelection(state)

    return new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var clicks = []
        var hoverTip = null
        var now = nowMs()
        tickFx(state, now)

        // ── 전용 모루 단조 스테이지 ──
        //  강화 버튼을 누르면 기본 창을 완전히 가리고 이 무대만 그린다.
        //  v6 크래시 수정: KubeJS Rhino 에서는 if 블록 안에서 선언한 var 를 블록 밖(다른 if)에서
        //  읽으면 ReferenceError: "SL" is not defined 로 게임이 죽는다(Forge_Client_v5.js#2444).
        //  그래서 SL 을 render 맨 위에서 미리 선언하고, 블록 안에서는 값만 넣는다.
        var SL = null
        if (state.stage) {
          SL = stageLayout(this.width, this.height)
          tickStage(state, now, SL)
          if (!state.stage) SL = null      // tickStage 가 무대를 끝냈으면 그리지 않는다
        }
        if (state.stage && SL) {
          drawStage(g, font, this.width, this.height, state, now, mx, my, clicks)
          this.__clicks = clicks
          this.__hammerRect = null
          this.__stageLayout = SL
          return
        }
        this.__stageLayout = null

        var L = layoutOf(this.width, this.height)

        drawBackdrop(g, this.width, this.height, L)
        // 고급 패널 텍스처 (다크 네이비·골드 프레임 + 양피지 본문). 없으면 기존 그림.
        var panelOk = blitTex(g, 'panel', L.x, L.y, L.w, L.h)
        if (!panelOk) {
          drawWindowBase(g, L)
          drawBody(g, L)
        }

        // 헤더
        var hd = drawHeader(g, font, L, '장비 강화', '모루', 'minecraft:anvil', panelOk)
        var tabs = [
          { id: 'enhance', label: '강화', w: 46 },
          { id: 'disassemble', label: '분해', w: 46 },
          { id: 'lock', label: '잠금', w: 46 }
        ]
        drawTabBar(g, font, hd.x + 108, hd.y + 8, tabs, state.tab, mx, my, function (x, y, w, h, id) {
          clicks.push({
            x: x, y: y, w: w, h: h,
            fn: function () {
              if (animBusy(state)) return
              state.tab = id
              state.msg = ''
              state.confirm = false
            }
          })
        })

        // 자원 칩 (오른쪽 정렬)
        var chipY = hd.y + 9
        var chipRight = hd.x + hd.w - 22
        var chips = [
          { id: F.ITEM_STONE, label: fmtMoney(state.stones), col: T.textInv },
          { id: F.ITEM_PROTECT, label: fmtMoney(state.protect), col: T.textInv },
          { id: F.ITEM_DOWN, label: fmtMoney(state.downProtect), col: T.textInv },
          { id: F.ITEM_LUCK, label: fmtMoney(state.luck), col: T.textInv },
          { id: 'money', money: true, label: S.goldText(state.goldTotal) + '원', col: (0xFFF3D98A | 0) }
        ]
        var cxs = []
        var totalW = 0
        for (var ci = 0; ci < chips.length; ci++) {
          var cw = font.width(chips[ci].label) + 24
          cxs.push(cw)
          totalW += cw + 3
        }
        // 탭 바와 겹치면 왼쪽 칩부터 하나씩 빼고 그린다
        var tabEnd = hd.x + 108 + tabs.length * 46 + (tabs.length - 1) * 3
        var first = 0
        while (first < chips.length - 1 && (chipRight - totalW) < tabEnd + 4) {
          totalW -= cxs[first] + 3
          first++
        }
        var drawX = chipRight - totalW
        for (var ck = first; ck < chips.length; ck++) {
          drawChip(g, font, drawX, chipY, chips[ck].id, chips[ck].label, chips[ck].col, chips[ck].money)
          drawX += cxs[ck] + 3
        }
        var closeX = hd.x + hd.w - 20
        var closeY = hd.y + 7
        var closeHov = hit(mx, my, closeX, closeY, 16, 16)
        drawClose(g, font, closeX, closeY, closeHov)
        clicks.push({ x: closeX, y: closeY, w: 16, h: 16, fn: function () { mc.setScreen(null) } })

        ensureSelection(state)
        var sel = findItem(state, state.selKey)
        var shown = sel

        // 상단 별 게이지
        drawStarBand(g, font, L, shown)

        // 왼쪽 목록 (단조 중에는 선택 잠금)
        var res = drawItemsList(g, font, L.left, state.items, state.selKey, state.listScroll, mx, my, function (x, y, w, h, key) {
          clicks.push({
            x: x, y: y, w: w, h: h,
            fn: function () {
              if (animBusy(state)) return
              state.selKey = key
              state.msg = ''
              state.confirm = false
            }
          })
        }, state.tab === 'lock', 6)
        state.listScroll = clampInt(state.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip.list

        // v4: [바닐라 모루] 버튼은 없앴습니다 (바닐라 모루 진입 차단)

        // 가운데 장비 카드 (연출 중에는 연출용 스냅샷을 그린다)
        drawHeroCard(g, font, L.center, shown, state)

        // 오른쪽 확률·재료·보호 아이템·버튼
        drawAnvilRight(g, font, L.right, state, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({
            x: x, y: y, w: w, h: h,
            fn: function () {
              if (action === 'protect') {
                if (animBusy(state)) return
                if (state.protect < 1) { state.msg = '파괴 방지석이 없습니다.'; return }
                state.protectOn = !state.protectOn
                state.confirm = false
                state.msg = state.protectOn ? ('파괴 방지석 사용 — 파괴 0% (남은 ' + state.protect + '개)') : '파괴 방지석을 껐습니다.'
                return
              }
              if (action === 'luck') {
                if (animBusy(state)) return
                if (state.luck < 1) { state.msg = '성공률 보석이 없습니다.'; return }
                state.luckOn = !state.luckOn
                state.confirm = false
                state.msg = state.luckOn ? ('성공률 보석 사용 — 성공 +' + F.LUCK_BONUS + '%p (남은 ' + state.luck + '개)') : '성공률 보석을 껐습니다.'
                return
              }
              if (action === 'down') {
                if (animBusy(state)) return
                if (!canDownRow(sel ? (sel.enh || 0) : 0)) {
                  state.msg = '이 단계(+0~+4)는 하락이 없어 하락 방지권이 필요 없습니다.'
                  return
                }
                if (state.downProtect < 1) { state.msg = '하락 방지권이 없습니다.'; return }
                state.downProtectOn = !state.downProtectOn
                state.confirm = false
                state.msg = state.downProtectOn ? ('하락 방지권 사용 — 하락 0% (남은 ' + state.downProtect + '개)') : '하락 방지권을 껐습니다.'
                return
              }
              if (action === 'enhance') {
                if (!sel) return
                if (animBusy(state)) return
                var o = S.odds(sel.enh, state.protectOn, state.luckOn, state.downProtectOn)
                if (o.destroy > 0 && !state.protectOn && !state.confirm) {
                  state.confirm = true
                  state.msg = '파괴 ' + o.destroy + '% — 한 번 더 누르면 강화합니다.'
                  return
                }
                state.confirm = false
                // 기본 창 → 전용 모루 단조 스테이지로
                stageEnter(state, sel, nowMs())
                return
              }
              if (action === 'disassemble') {
                if (!sel) return
                if (animBusy(state)) return
                try { mc.player.sendData('forge:disassemble', { key: sel.key, item: sel.itemId }) } catch (e2) {}
                return
              }
              if (action === 'lock' || action === 'unlock') {
                if (!sel) return
                if (animBusy(state)) return
                try { mc.player.sendData('forge:lock', { key: sel.key, item: sel.itemId, lock: action === 'lock' ? 1 : 0 }) } catch (e3) {}
              }
            }
          })
        })

        drawStatus(g, font, L, state.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && state.stage) {
          return stageMouse(state, mx, my, nowMs(), stageLayout(this.width, this.height))
        }
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              a.fn()
              return true
            }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        if (state.stage) return true
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          // 단조 스테이지에서는 창을 닫지 않고 기본 강화 창으로 돌아간다 (재료 미소모)
          if (state.stage) { stageEsc(state); return true }
          mc.setScreen(null)
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      isPauseScreen() { return false }
    }, Text.of('장비 강화'))
  }

  // ══════════════════════════════════════════════════════════════
  // 마력 각인 화면
  // ══════════════════════════════════════════════════════════════
  function newEnchantState(d) {
    return {
      mode: 'enchant',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      selKey: '',
      selSeal: '',
      selSlot: 0,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      sealScroll: 0,
      flash: null          // 마력 각인 플래시 { t0, seal, slot }
    }
  }

  function drawEnchantRight(g, font, r, state, item, mx, my, pushClick) {
    var area = drawColumn(g, font, r, '각인 목록', item ? (item.cat === 'weapon' ? '무기' : (item.cat === 'armor' ? '방어구' : '도구')) : '')
    var x = area.x + 4
    var w = area.w - 8
    var y = area.y + 3

    if (!item) {
      drawCenterStr(g, font, '장비를 선택하세요', area.x + Math.floor(area.w / 2), y + 30, T.textFaint, false)
      return { area: area, cta: null }
    }

    var seals = S.sealsFor(item.cat)
    var btnY = area.y + area.h - 19
    var detailH = 54
    var detailY = btnY - 6 - detailH
    var listH = detailY - 4 - y
    var rowH = 24
    var visible = Math.max(1, Math.floor(listH / rowH))
    var maxScroll = Math.max(0, seals.length - visible)
    state.sealScroll = clampInt(state.sealScroll, 0, maxScroll)
    var already = item.seals || []

    for (var i = 0; i < visible; i++) {
      var idx = state.sealScroll + i
      if (idx >= seals.length) break
      var seal = seals[idx]
      var ry = y + i * rowH
      var hov = hit(mx, my, x, ry, w, rowH - 2)
      var sel = state.selSeal === seal.id
      var owned = false
      for (var ai = 0; ai < already.length; ai++) if (already[ai] === seal.id) owned = true
      if (sel) {
        vgrad(g, x, ry, w, rowH - 2, (0xFFFFF3D6 | 0), (0xFFF3E1BC | 0))
        box(g, x, ry, w, rowH - 2, T.orange)
      } else if (hov) {
        fillRect(g, x, ry, w, rowH - 2, (0x123B3122 | 0))
      }
      drawMiniSlot(g, x + 3, ry + 3, 18, 18, sel)
      drawItem(g, seal.icon, x + 4, ry + 4)
      drawStr(g, font, fitText(font, seal.name, w - 58), x + 24, ry + 3, owned ? T.textFaint : T.text, false)
      drawStr(g, font, (owned ? '부여됨 · ' : '') + seal.crystals + '결정 · ' + seal.xp + 'Lv', x + 24, ry + 12, T.textDim, false)
      if (pushClick) pushClick(x, ry, w, rowH - 2, seal.id)
    }
    if (maxScroll > 0) {
      var moreCol = state.sealScroll < maxScroll ? T.bronze : T.textFaint
      drawStr(g, font, '▼', area.x + area.w - 12, detailY - 10, moreCol, false)
    }

    // 선택 각인 상세
    var dy = detailY
    var sealSel = S.sealById(state.selSeal) || seals[0]
    vgrad(g, x, dy, w, detailH, (0xFF1F2A3A | 0), (0xFF141B26 | 0))
    box(g, x, dy, w, detailH, T.goldDim)
    if (sealSel) {
      drawRune(g, x + 10, dy + 11, 5, T.teal)
      drawStr(g, font, fitText(font, sealSel.name, w - 22), x + 19, dy + 6, T.gold, true)
      var desc = wrapText(font, sealSel.desc, w - 12, 3)
      for (var dline = 0; dline < desc.length; dline++) {
        drawStr(g, font, desc[dline], x + 6, dy + 19 + dline * 10, T.textInvDim, true)
      }
    }
    // 각인 버튼
    var by = btnY
    var can = !!state.selSeal
    var hovB = hit(mx, my, x, by, w, 15)
    drawButton(g, font, x, by, w, 15, '각인하기', 'primary', can, hovB, false)
    if (pushClick) pushClick(x, by, w, 15, 'apply')
    return { area: area, cta: { x: x, y: by, w: w, h: 15 } }
  }

  function openEnchantScreen(data, existingState) {
    var state = existingState || newEnchantState(data)
    ensureSelection(state)

    return new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var L = layoutOf(this.width, this.height)
        var clicks = []
        var hoverTip = null
        var now = nowMs()
        tickFx(state, now)

        drawBackdrop(g, this.width, this.height, L)
        var panelOk2 = blitTex(g, 'panel', L.x, L.y, L.w, L.h)
        if (!panelOk2) {
          drawWindowBase(g, L)
          drawBody(g, L)
        }

        var hd = drawHeader(g, font, L, '마력 각인', '마법부여대', 'minecraft:enchanting_table', panelOk2)
        // 자원 칩
        var chipY = hd.y + 9
        var chipRight = hd.x + hd.w - 22
        var w1 = font.width(fmtMoney(state.crystals)) + 26
        var w2 = font.width(fmtMoney(state.xp)) + 26
        var startX = chipRight - (w1 + w2 + 3)
        drawChip(g, font, startX, chipY, F.ITEM_CRYSTAL, fmtMoney(state.crystals), T.textInv)
        drawChip(g, font, startX + w1 + 3, chipY, 'minecraft:experience_bottle', fmtMoney(state.xp), (0xFF9BE3B4 | 0))

        var closeX = hd.x + hd.w - 20
        var closeY = hd.y + 7
        var closeHov = hit(mx, my, closeX, closeY, 16, 16)
        drawClose(g, font, closeX, closeY, closeHov)
        clicks.push({ x: closeX, y: closeY, w: 16, h: 16, fn: function () { mc.setScreen(null) } })

        ensureSelection(state)
        var sel = findItem(state, state.selKey)

        // 상단 띠 (모루 화면의 별 게이지 자리) — 각인 슬롯 2칸 상태
        var band = L.star
        vgrad(g, band.x, band.y, band.w, band.h, (0xFF243049 | 0), (0xFF141C28 | 0))
        box(g, band.x, band.y, band.w, band.h, T.goldDim)
        fillRect(g, band.x + 1, band.y + 1, band.w - 2, 1, (0x40FFFFFF | 0))
        drawStr(g, font, '마력 각인', band.x + 8, band.y + 6, T.textInvDim, true)
        var bandSeals = sel ? (sel.seals || []) : []
        for (var bi = 0; bi < F.MAX_SEALS; bi++) {
          var bxx = band.x + 64 + bi * 26
          var filled = !!bandSeals[bi]
          fillRect(g, bxx, band.y + 4, 22, 13, filled ? (0xFF2E8B8B | 0) : (0xFF232B3A | 0))
          box(g, bxx, band.y + 4, 22, 13, filled ? T.goldDim : (0xFF39435A | 0))
          drawCenterStr(g, font, filled ? '◆' : '·', bxx + 11, band.y + 5, filled ? T.white : (0xFF5B657A | 0), true)
        }
        var bandRight = sel ? ('남은 슬롯 ' + (F.MAX_SEALS - bandSeals.length)) : '장비를 선택하세요'
        drawStr(g, font, bandRight, band.x + band.w - 8 - font.width(bandRight), band.y + 6, sel ? T.gold : T.textFaint, true)

        var res = drawItemsList(g, font, L.left, state.items, state.selKey, state.listScroll, mx, my, function (x, y, w, h, key) {
          clicks.push({ x: x, y: y, w: w, h: h, fn: function () { state.selKey = key; state.selSeal = ''; state.msg = '' } })
        }, false, 6)
        state.listScroll = clampInt(state.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip.list

        // 가운데 — 아이템 + 각인 2칸
        var area = drawColumn(g, font, L.center, '각인 슬롯', '')
        var cx = area.x + Math.floor(area.w / 2)
        if (!sel) {
          drawCenterStr(g, font, '왼쪽에서 장비를 선택하세요', cx, area.y + 40, T.textFaint, false)
        } else {
          // v7: 카드 높이에 맞춰 아이콘·슬롯 간격을 줄인다 — '교체하면 기존 각인은
          //     사라집니다' 안내 줄이 카드 밖으로 삐져나오지 않게 (예전엔 slotY+76 고정).
          var cardH = area.h
          var slotSize = clampInt(cardH * 0.30, 24, 44)
          var rowH2 = cardH < 158 ? 21 : 24
          var sy = area.y + 4
          var sx = cx - Math.floor(slotSize / 2)
          var ped2 = Math.min(area.w - 10, Math.max(70, slotSize * 1.8))
          blitTex(g, 'pedestal', cx - ped2 / 2, sy + slotSize / 2 - ped2 / 2 - 2, ped2, ped2)
          vgrad(g, sx, sy, slotSize, slotSize, T.slotIn, T.slotIn2)
          box(g, sx - 1, sy - 1, slotSize + 2, slotSize + 2, sel.enh > 0 ? S.enhColor(sel.enh) : T.bronze)
          drawItemScaled(g, sel.itemId, cx, sy + Math.floor(slotSize / 2), Math.max(1.2, slotSize / 23))
          var nameY = sy + slotSize + 4
          drawCenterStr(g, font, fitText(font, itemName(sel.itemId), area.w - 10), cx, nameY, sel.enh > 0 ? S.enhColor(sel.enh) : T.text, false)
          var showEnhLine = cardH >= 150
          var slotY = nameY + 12
          if (showEnhLine) {
            drawCenterStr(g, font, sel.enh > 0 ? ('+' + sel.enh + ' 강화') : '강화 없음', cx, nameY + 10, T.textDim, false)
            slotY = nameY + 22
          }

          var selSeals = sel.seals || []
          for (var si = 0; si < F.MAX_SEALS; si++) {
            var sealId = selSeals[si] || ''
            var seal = S.sealById(sealId)
            var ry = slotY + si * (rowH2 + 1)
            drawStr(g, font, '슬롯 ' + (si + 1), area.x + 5, ry + 4, T.textDim, false)
            var slotW = area.w - 47
            var isSlot = state.selSlot === si
            drawRuneSlot(g, font, area.x + 42, ry - 4, slotW, rowH2, seal, !!seal, mx, my)
            if (isSlot) {
              fillRect(g, area.x + 42, ry - 4, 2, rowH2, T.orange)
            }
            // 슬롯 선택 영역을 먼저 넣고, 해제(✕) 영역을 나중에 넣어 ✕ 가 우선하게 한다
            ;(function (idx) {
              clicks.push({
                x: area.x + 42, y: ry - 4, w: slotW, h: rowH2,
                fn: function () { state.selSlot = idx }
              })
            })(si)
            if (seal) {
              var bx = area.x + 42 + slotW - 13
              var by = ry - 4 + Math.floor(rowH2 / 2) - 1
              ;(function (sIdx) {
                clicks.push({
                  x: bx - 3, y: by - 3, w: 15, h: 15,
                  fn: function () {
                    try { mc.player.sendData('forge:unseal', { key: sel.key, item: sel.itemId, slot: sIdx }) } catch (e) {}
                  }
                })
              })(si)
            }
          }
          // 붙일 슬롯 선택 버튼 (1 / 2)
          var sbY = slotY + (rowH2 + 1) * F.MAX_SEALS + 3
          drawStr(g, font, '붙일 슬롯', area.x + 5, sbY + 3, T.textDim, false)
          var sbX = area.x + 58
          for (var sbi = 0; sbi < F.MAX_SEALS; sbi++) {
            var sbW = 30
            var sbHov = hit(mx, my, sbX, sbY, sbW, 14)
            drawButton(g, font, sbX, sbY, sbW, 14, String(sbi + 1), state.selSlot === sbi ? 'primary' : 'ghost', true, sbHov, state.selSlot === sbi)
            ;(function (idx) {
              clicks.push({ x: sbX, y: sbY, w: sbW, h: 14, fn: function () { state.selSlot = idx } })
            })(sbi)
            sbX += sbW + 3
          }
          // 안내 줄 — 카드 아래로 잘리지 않게 카드 안쪽으로 당긴다
          var warnY = Math.min(sbY + 16, area.y + cardH - 13)
          if (warnY < sbY + 15) warnY = sbY + 15
          // 카드가 좁아 긴 문장은 잘리므로 짧게 (뜻은 그대로: 교체하면 기존 각인이 사라진다)
          drawStr(g, font, fitText(font, '교체하면 기존 각인 사라짐', area.w - 10), area.x + 5, warnY, T.textFaint, false)

          // 장비 효과 요약 (카드 맨 아래 한 줄) — 자리가 남을 때만
          var sumY = area.y + cardH - 14
          if (sumY > warnY + 12) {
            fillRect(g, area.x + 8, sumY - 5, area.w - 16, 1, T.cardLine)
            var bb = S.bonusOf(sel.cat, sel.enh, sel.seals)
            var eff = []
            if (sel.cat === 'weapon' && bb.atk > 0) eff.push('공격력 +' + pct2(bb.atk))
            if (sel.cat === 'armor' && bb.armor > 0) eff.push('방어력 +' + pct2(bb.armor))
            if (sel.cat === 'tool' && bb.minePct > 0) eff.push('채굴 +' + Math.round(bb.minePct) + '%')
            for (var ss = 0; ss < sel.seals.length; ss++) {
              var sd2 = S.sealById(sel.seals[ss])
              if (sd2) eff.push(sd2.short)
            }
            var line1 = eff.length ? eff.join(' · ') : '아직 효과 없음'
            drawStr(g, font, fitText(font, line1, area.w - 12), area.x + 6, sumY, T.textFaint, false)
          }
        }

        drawEnchantRight(g, font, L.right, state, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({
            x: x, y: y, w: w, h: h,
            fn: function () {
              if (action === 'apply') {
                if (!sel || !state.selSeal) return
                // 연타해도 막지 않는다. 누를 때마다 플래시만 새로 시작한다
                state.flash = { t0: nowMs(), seal: state.selSeal, slot: state.selSlot }
                playSfxSet('seal')
                var okSeal = true
                try { mc.player.sendData('forge:seal', { key: sel.key, item: sel.itemId, seal: state.selSeal, slot: state.selSlot }) } catch (e) { okSeal = false }
                if (!okSeal) {
                  state.flash = null
                  state.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
                }
              } else {
                state.selSeal = action
              }
            }
          })
        })

        // v4: [바닐라 인챈트] 버튼은 없앴습니다 (바닐라 인챈트 진입 차단)

        // 마력 각인 플래시 (가운데 패널 위에만)
        drawEnchantFlash(g, font, L, state, now)

        drawStatus(g, font, L, state.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) { a.fn(); return true }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        if (hit(mx, my, L.right.x, L.right.y, L.right.w, L.right.h)) {
          state.sealScroll = Math.max(0, state.sealScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) { mc.setScreen(null); return true }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      isPauseScreen() { return false }
    }, Text.of('마력 각인'))
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 · 툴팁
  // ══════════════════════════════════════════════════════════════
  var activeAnvil = null
  var activeEnchant = null

  function openForgeScreen(state, data) {
    var scr = null
    if (state.mode === 'enchant') scr = openEnchantScreen(data, state)
    else scr = openAnvilScreen(data, state)
    try { scr.__forgeState = state } catch (e) {}
    try { scr.__forgeMode = state.mode } catch (e2) {}
    mc.setScreen(scr)
    if (state.mode === 'enchant') {
      activeEnchant = scr
      activeAnvil = null
    } else {
      activeAnvil = scr
      activeEnchant = null
    }
  }

  NetworkEvents.dataReceived('forge:open_anvil', event => safe('open_anvil', () => {
    var d = event.data
    if (activeAnvil && mc.screen === activeAnvil) {
      applyAnvilPatch(activeAnvil, newAnvilState(d))
      return
    }
    openForgeScreen(newAnvilState(d), d)
  }))

  NetworkEvents.dataReceived('forge:open_enchant', event => safe('open_enchant', () => {
    var d = event.data
    if (activeEnchant && mc.screen === activeEnchant) {
      applyEnchantPatch(activeEnchant, newEnchantState(d))
      return
    }
    openForgeScreen(newEnchantState(d), d)
  }))

  // state 는 클로저 안에 있으므로, 화면 객체에 붙여 둔 참조로 갱신한다
  function applyAnvilPatch(screen, patch) {
    if (!screen || !screen.__forgeState || !patch) return
    var st = screen.__forgeState
    if (st.stage) {
      // 단조 스테이지가 떠 있는 동안 온 응답은 보관했다가 결과 연출에서 공개한다
      st.stage.pending = patch
      var now = nowMs()
      if (st.stage.phase === 'settle' && (now - st.stage.t0) >= STAGE.SETTLE_MS) stageBeginResult(st, now)
      return
    }
    applyPatchNow(st, patch)
  }

  function applyEnchantPatch(screen, patch) {
    if (!screen || !screen.__forgeState) return
    var st = screen.__forgeState
    st.items = patch.items
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.msg = patch.msg
    ensureSelection(st)
  }

  // ── 아이템 툴팁: 강화 수치 + 각인 목록 ─────────────────────────
  function registerTooltip() {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', event => safe('tooltip', () => {
        var st = null
        try { st = typeof event.getItemStack === 'function' ? event.getItemStack() : event.itemStack } catch (e) { st = null }
        if (!st) return
        var state = stackState(st)
        if (state.enh <= 0 && state.seals.length === 0) return
        var lines = []
        if (state.enh > 0) {
          var cat = S.categoryOf(String(st.id))
          var b = S.bonusOf(cat, state.enh, [])
          var extra = ''
          if (cat === 'weapon') extra = '  공격력 +' + pct2(b.atk)
          else if (cat === 'armor') extra = '  방어력 +' + pct2(b.armor)
          else if (cat === 'tool') extra = '  채굴 +' + Math.round(b.minePct) + '%'
          lines.push('§6§l+ ' + state.enh + ' 강화§r§7' + extra)
        }
        for (var i = 0; i < state.seals.length; i++) {
          var seal = S.sealById(state.seals[i])
          if (seal) lines.push('§b◆ ' + seal.name + '§r §8— ' + seal.short)
        }
        if (state.lock) lines.push('§8잠김 (강화·분해 금지)')
        var list = null
        try { list = event.getToolTip() } catch (e2) { list = null }
        if (!list) return
        var at = 1
        for (var j = 0; j < lines.length; j++) {
          try { list.add(at + j, Text.of(lines[j])) } catch (e3) { break }
        }
      }))
    } catch (e) {
      console.error('[Forge] 툴팁 이벤트 등록 실패(툴팁 없이 동작): ' + e)
    }
  }
  registerTooltip()

  console.info('[Forge] 클라이언트 v7 준비 완료 (fill 좌표 전수 수정 · 단조 성공/실패·줄어드는 원 · 각인 창 클리핑 수정)')
})()
