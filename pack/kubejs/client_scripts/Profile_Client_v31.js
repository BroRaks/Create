// kubejs/client_scripts/Profile_Client_v31.js
// 이전 Profile_Client_v30.js (또는 v26~v29) 는 지우고 넣어 주세요.
// 필요: kubejs/startup_scripts/Profile_Shared_v1.js (서버와 같은 파일)
// 필요: kubejs/assets/kubejs/textures/gui/profile_rpg/*.png  (Profile_GUI_Textures.zip, v30 과 동일)
//
// v31 — v30 판타지 RPG "좌측 캐릭터 카드형" 에서 세 가지를 고쳤다.
//   1) '표시 모드' 영역(라벨 + 표시 안 함/[칭호]/칭호 버튼)을 통째로 지웠다.
//      서버가 displayMode 를 보내 오면 그 값은 그대로 저장·미리보기에 쓴다(UI 만 없앰).
//   2) 닉네임 변경을 왼쪽 카드의 '닉네임 옆 연필 버튼' 으로 옮겼다. 누르면 캐릭터 액자 자리에
//      입력칸 + 취소/저장이 열리고, 타이핑하는 동안 말풍선에 바로 반영된다. (팝업은 없앰)
//   3) 채팅·닉네임·칭호 색을 왼쪽 카드에 바로 놓아, 견본을 누르는 즉시
//      말풍선 "[모험가] 닉네임 : 안녕하세요!" 에 실시간으로 색이 입혀진다.
//   · 짙은 호두나무 + 금장 프레임 / 양피지 카드 / 금색 베벨 버튼 / 붉은 리본
//   · 오른쪽: 칭호 도감(N/M) · 검색 · 전체/보유/미보유 필터 · 3열 카드(스크롤) ·
//             하단 상세(아이콘·이름·설명·진행도) + 적용·저장
//   · 기능·패킷(profile:open / save / manage_refresh / open_manage / add_title / edit_title /
//     remove_title / admin_update_player / admin_toggle_unlock)·명령어·권한 규칙은 v30 과 같다.
//   · 텍스처가 없거나 못 읽으면 모든 부품이 fill 그리기로 자동 폴백한다.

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
  var TITLE_COLOR_IDS = CHAT_COLORS.map(function (c) { return c.id }).concat(SHARED.LEGACY_TITLE_COLORS)
  var COLOR_LABELS = { red: '빨강' }
  CHAT_COLORS.forEach(function (c) { COLOR_LABELS[c.id] = c.label })

  // 관리 화면이 열려 있을 때 서버가 보내는 갱신 데이터를 받는 콜백
  var manageRefresh = null

  // ═══════════════════════════════════════════════════════════════
  // 색 도우미
  // ═══════════════════════════════════════════════════════════════
  function colorHex(colorId) {
    for (var i = 0; i < CHAT_COLORS.length; i++) {
      if (CHAT_COLORS[i].id === colorId) return CHAT_COLORS[i].hex
    }
    if (colorId === 'red') return 0xFF5555
    return 0xFFAA00
  }

  function colorInt(colorId) {
    return (0xFF000000 | (colorHex(colorId) | 0)) | 0
  }

  // 양피지 위에서 읽히게 어두운 색은 그대로, 밝은 색은 살짝 눌러 준다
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
  // 팔레트 — 상점 v21 과 같은 재질
  // ═══════════════════════════════════════════════════════════════
  var TH = {
    // 양피지 위 잉크
    ink: (0xFF453D33 | 0),
    inkSoft: (0xFF5A5044 | 0),
    inkFaint: (0xFF7A6F5F | 0),
    inkGold: (0xFF8A6420 | 0),
    inkGoldHi: (0xFFA8842C | 0),
    inkGreen: (0xFF416B56 | 0),
    inkRed: (0xFF9E4238 | 0),
    inkBlue: (0xFF48617A | 0),
    inkPurple: (0xFF6E5482 | 0),
    // 어두운 목재·금색 버튼 위 크림
    cream: (0xFF453D33 | 0),
    creamHi: (0xFF453D33 | 0),
    creamDim: (0xFF7A6F5F | 0),
    creamGold: (0xFF8A6420 | 0),
    creamRed: (0xFF9E2B1E | 0),
    // 재질
    wood: (0xFFB7A98F | 0),
    woodDark: (0xFF8A7F6C | 0),
    woodLine: (0xFF8A7F6C | 0),
    brass: (0xFFA8842C | 0),
    brassHi: (0xFFD8CDB8 | 0),
    brassDark: (0xFF8A7F6C | 0),
    paper: (0xFFE6DCC8 | 0),
    paperEdge: (0xFF8A7F6C | 0),
    paperShade: (0xFFD8CDB8 | 0),
    shade: (0x55000000 | 0),
    // 상태색
    green: (0xFF487A62 | 0),
    greenBg: (0xFFBAC7BE | 0),
    grey: (0xFFB7B3AC | 0),
    greyBg: (0xFFE6E3DC | 0),
    redBg: (0xFFF0D2CB | 0),
    purple: (0xFF7D6294 | 0),
    purpleBg: (0xFFC1B9C7 | 0),
    gold: (0xFFA8842C | 0),
    danger: (0xFFB05245 | 0),
    slotBg: (0xFFA99B84 | 0),
    barBg: (0xFFB7A98F | 0),
    barFill: (0xFFA8842C | 0),
    barFillHi: (0xFFC4B59A | 0)
  }
  // v29 관리 화면 코드 호환용 이름
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint
  TH.headText = TH.cream
  TH.headDim = TH.creamDim
  TH.tabSelText = TH.ink
  TH.brassHi = TH.brassHi

  // ═══════════════════════════════════════════════════════════════
  // 텍스처 — kubejs/assets/kubejs/textures/gui/profile_rpg/*.png
  //   · 하나라도 없으면 그 부분만 fill 그리기로 폴백한다
  //   · blit 은 반드시 11인자 (x, y, 목적W, 목적H, u, v, 소스W, 소스H, 텍스처W, 텍스처H)
  // ═══════════════════════════════════════════════════════════════
  var TEX = {
    panel: 'kubejs:textures/gui/profile_rpg/panel_bg.png',
    soft: 'kubejs:textures/gui/profile_rpg/soft_bg.png',
    card: 'kubejs:textures/gui/profile_rpg/card_bg.png',
    btnGold: 'kubejs:textures/gui/profile_rpg/btn_gold.png',
    btnWood: 'kubejs:textures/gui/profile_rpg/btn_wood.png',
    btnRed: 'kubejs:textures/gui/profile_rpg/btn_red.png',
    chip: 'kubejs:textures/gui/profile_rpg/chip.png',
    ribbon: 'kubejs:textures/gui/profile_rpg/ribbon.png',
    title: 'kubejs:textures/gui/profile_rpg/title_plate.png',
    tabOn: 'kubejs:textures/gui/profile_rpg/tab_on.png',
    tabOff: 'kubejs:textures/gui/profile_rpg/tab_off.png',
    arch: 'kubejs:textures/gui/profile_rpg/arch.png',
    archBg: 'kubejs:textures/gui/profile_rpg/arch_bg.png',
    medal: 'kubejs:textures/gui/profile_rpg/medal.png',
    swatch: 'kubejs:textures/gui/profile_rpg/swatch.png',
    swatchOn: 'kubejs:textures/gui/profile_rpg/swatch_on.png',
    bar: 'kubejs:textures/gui/profile_rpg/bar.png',
    lock: 'kubejs:textures/gui/profile_rpg/lock.png'
  }
  var TEX_SIZE = {
    panel: [512, 288],
    soft: [128, 128],
    card: [192, 88],
    btnGold: [240, 48],
    btnWood: [240, 48],
    btnRed: [240, 48],
    chip: [96, 32],
    ribbon: [240, 40],
    title: [240, 56],
    tabOn: [200, 48],
    tabOff: [200, 48],
    arch: [256, 220],
    archBg: [192, 160],
    medal: [64, 64],
    swatch: [48, 48],
    swatchOn: [48, 48],
    bar: [160, 20],
    lock: [32, 32]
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
      if (!rm) return false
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
      if (!any) console.error('[Profile] v30 GUI 텍스처를 찾지 못했습니다 (기본 그리기로 표시)')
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
      TX.map = {}
      console.error('[Profile] 텍스처 blit 실패(11인자) → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 9조각 — 모서리 소스 cs → 목적 cd
  function txNine(g, key, x, y, w, h, cs, cd) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0]
    var th = sz[1]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var c = Math.min(cs, Math.floor(tw / 2), Math.floor(th / 2))
    var d = Math.min(cd, Math.floor(w / 2) - 1, Math.floor(h / 2) - 1)
    if (d < 1) d = 1
    if (w < 2 * d + 3 || h < 2 * d + 3) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, d, d, 0, 0, c, c)) return false
    if (!txBlit(g, key, x + w - d, y, d, d, tw - c, 0, c, c)) return false
    if (!txBlit(g, key, x, y + h - d, d, d, 0, th - c, c, c)) return false
    if (!txBlit(g, key, x + w - d, y + h - d, d, d, tw - c, th - c, c, c)) return false
    if (!txBlit(g, key, x + d, y, w - 2 * d, d, c, 0, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x + d, y + h - d, w - 2 * d, d, c, th - c, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x, y + d, d, h - 2 * d, 0, c, c, th - 2 * c)) return false
    if (!txBlit(g, key, x + w - d, y + d, d, h - 2 * d, tw - c, c, c, th - 2 * c)) return false
    return txBlit(g, key, x + d, y + d, w - 2 * d, h - 2 * d, c, c, tw - 2 * c, th - 2 * c)
  }

  // 3조각 — 좌우 캡 고정, 가운데만 늘림
  function txThree(g, key, x, y, w, h, capSrc, capDst) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0]
    var th = sz[1]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var cs = Math.min(capSrc, Math.floor(tw / 2))
    var cd = Math.min(capDst, Math.floor(w / 2) - 1)
    if (cd < 1) cd = 1
    if (w < 2 * cd + 3) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, cd, h, 0, 0, cs, th)) return false
    if (!txBlit(g, key, x + w - cd, y, cd, h, tw - cs, 0, cs, th)) return false
    return txBlit(g, key, x + cd, y, w - 2 * cd, h, cs, 0, tw - 2 * cs, th)
  }

  // ═══════════════════════════════════════════════════════════════
  // 글씨 — 항상 6인자 (그림자 on/off 를 직접 정한다)
  //   Rhino 는 6인자 drawString 의 int/float 오버로드를 구분하지 못해 죽을 수 있어
  //   시그니처를 명시하고, 안 되면 5인자로 내려간다.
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
  // 부품
  // ═══════════════════════════════════════════════════════════════

  // 창 전체 — 호두나무 + 금장 프레임 (텍스처 512×288 = 16:9)
  function drawWindow(g, x, y, w, h) {
    try {
      fillRect(g, x + 2, y + 3, w, h, (0x55000000 | 0))
    } catch (e0) { }
    if (txBlit(g, 'panel', x, y, w, h, 0, 0, TEX_SIZE.panel[0], TEX_SIZE.panel[1])) return
    vgrad(g, x, y, w, h, (0xFFAD9E84 | 0), (0xFF988971 | 0))
    drawBorder(g, x, y, w, h, TH.woodDark, 2)
    drawBorder(g, x + 2, y + 2, w - 4, h - 4, TH.brass, 1)
    drawBorder(g, x + 5, y + 5, w - 10, h - 10, TH.brassDark, 1)
  }

  // 양피지 판 (9조각) — 카드·상세·말풍선·팝업 바탕
  function drawSoft(g, x, y, w, h, tint) {
    if (!(w > 0) || !(h > 0)) return
    var drew = txNine(g, 'soft', x, y, w, h, 14, Math.max(2, Math.min(8, Math.floor(Math.min(w, h) / 6))))
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFF4F0E7 | 0), (0xFFEDE5D7 | 0))
      drawBorder(g, x, y, w, h, TH.paperEdge, 1)
    }
    if (tint) {
      fillRect(g, x + 2, y + 2, w - 4, h - 4, withAlpha(tint, 46))
    }
  }

  // 금장 명판 (제목)
  function drawPlate(g, font, x, y, w, h, text) {
    var drew = txThree(g, 'title', x, y, w, h, 26, Math.min(14, Math.floor(w / 2) - 1))
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFF7EBD4 | 0), (0xFFDBC297 | 0))
      drawBorder(g, x, y, w, h, TH.woodDark, 1)
      drawBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brassHi, 1)
    }
    drawCenterStr(g, font, fitText(font, text, w - 12), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), TH.ink, false)
  }

  // 버튼 — kind: gold / wood / red
  function drawBtn(g, font, x, y, w, h, label, o) {
    var opt = o || {}
    var kind = opt.kind || 'wood'
    var active = opt.active === false ? false : true
    var hovered = !!opt.hovered && active
    var key = kind === 'gold' ? 'btnGold' : (kind === 'red' ? 'btnRed' : 'btnWood')
    var capSrc = 16
    var capDst = Math.max(2, Math.min(9, Math.round(h * 0.42)))
    var drew = txThree(g, key, x, y, w, h, capSrc, capDst)
    if (!drew) {
      var top = kind === 'gold' ? (0xFFF7EBD4 | 0) : (kind === 'red' ? (0xFFA85045 | 0) : (0xFFA69982 | 0))
      var bot = kind === 'gold' ? (0xFFDBC297 | 0) : (kind === 'red' ? (0xFF4E1E1B | 0) : (0xFF94856A | 0))
      vgrad(g, x, y, w, h, top, bot)
      drawBorder(g, x, y, w, h, TH.woodDark, 1)
      fillRect(g, x + 1, y + 1, w - 2, 1, (0x40FFFFFF | 0))
    }
    if (!active) {
      fillRect(g, x, y, w, h, (0x888E826D | 0))
    } else if (hovered) {
      fillRect(g, x, y, w, h, (0x22FFFFFF | 0))
      fillRect(g, x, y, w, 1, (0x66FFFFFF | 0))
    } else if (opt.selected) {
      fillRect(g, x + 1, y + 1, w - 2, h - 2, (0x33F7EDDA | 0))
    }
    var light = (kind === 'gold')
    var col = opt.color !== undefined && opt.color !== null ? (opt.color | 0) : (light ? TH.ink : TH.cream)
    var shadow = opt.shadow !== undefined && opt.shadow !== null ? !!opt.shadow : !light
    if (!active) {
      col = light ? (0xFF9A9283 | 0) : (0xFF5A5044 | 0)
      shadow = false
    }
    if (opt.selected && active && !light) col = TH.creamGold
    var ty = y + Math.floor((h - 8) / 2)
    var txt = fitText(font, label, w - 4)
    if (opt.align === 'left') drawStr(g, font, txt, x + 6, ty, col, shadow)
    else if (opt.align === 'right') drawRightStr(g, font, txt, x + w - 5, ty, col, shadow)
    else drawCenterStr(g, font, txt, x + Math.floor(w / 2), ty, col, shadow)
  }

  // 작은 알약 배지 (보유 / 미보유 / 비밀 / 적용 예정)
  function drawChip(g, font, x, y, w, h, text, fillCol, textCol) {
    var cap = Math.max(2, Math.floor(h / 2))
    var drew = txThree(g, 'chip', x, y, w, h, 14, cap)
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFF7F3ED | 0), (0xFFEBE1D1 | 0))
      drawBorder(g, x, y, w, h, TH.paperEdge, 1)
    }
    if (fillCol) fillRect(g, x + 2, y + 1, w - 4, h - 2, withAlpha(fillCol, 150))
    drawCenterStr(g, font, fitText(font, text, w - 4), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), textCol || TH.inkSoft, false)
  }

  // 붉은 리본 (착용 칭호)
  function drawRibbon(g, font, x, y, w, h, text) {
    var drew = txThree(g, 'ribbon', x, y, w, h, 16, Math.max(3, Math.min(10, Math.floor(w / 2) - 1)))
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFB05046 | 0), (0xFF5A2420 | 0))
      drawBorder(g, x, y, w, h, TH.woodDark, 1)
    }
    drawCenterStr(g, font, fitText(font, text, w - 7), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), (0xFFF7EBD4 | 0), true)
  }

  // 아이콘 메달 (금장 테 + 아이템)
  function drawMedal(g, cx, cy, d, itemId, state) {
    var r = d / 2
    var drew = txBlit(g, 'medal', cx - r, cy - r, d, d, 0, 0, TEX_SIZE.medal[0], TEX_SIZE.medal[1])
    if (!drew) {
      fillCircle(g, cx, cy, r, (0xFF988971 | 0))
      ringCircle(g, cx, cy, r, r - Math.max(1, d * 0.07), TH.brass)
    }
    if (state === 'locked') {
      fillCircle(g, cx, cy, r * 0.86, withAlpha(0xFF3F3F46, 150))
    } else if (state === 'hidden') {
      fillCircle(g, cx, cy, r * 0.86, withAlpha(0xFF28252E, 210))
    } else if (state === 'selected') {
      ringCircle(g, cx, cy, r + 1, r, (0xFFF7EBD4 | 0))
    }
    var s = Math.max(8, Math.round(d * 0.58))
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

  // 게이지 바
  function drawBar(g, x, y, w, h, pct, kind) {
    if (!(w > 0) || !(h > 0)) return
    var drew = txThree(g, 'bar', x, y, w, h, 12, Math.max(2, Math.floor(h / 2)))
    if (!drew) {
      fillRect(g, x, y, w, h, TH.barBg)
      drawBorder(g, x, y, w, h, TH.brass, 1)
    }
    var p = Number(pct)
    if (isNaN(p)) p = 0
    if (p < 0) p = 0
    if (p > 100) p = 100
    var pad = Math.max(2, Math.round(h * 0.26))
    var inner = w - pad * 2
    var fw = Math.floor(inner * p / 100)
    if (fw <= 0) return
    var fh = h - pad * 2
    var c = (kind === 2) ? (0xFF81BFA0 | 0) : ((kind === 1) ? (0xFFDFCBA9 | 0) : TH.barFill)
    fillRect(g, x + pad, y + pad, fw, fh, c)
    fillRect(g, x + pad, y + pad, fw, Math.max(1, Math.round(fh * 0.34)), withAlpha(TH.barFillHi, 150))
  }

  // 색 견본 (동그라미)
  function drawSwatch(g, cx, cy, d, hex, selected, hovered, enabled) {
    var r = d / 2
    fillCircle(g, cx, cy, r - Math.max(1, d * 0.07), (0xFF000000 | (hex | 0)) | 0)
    fillCircle(g, cx - r * 0.28, cy - r * 0.30, Math.max(1, r * 0.28), (0x44FFFFFF | 0))
    var key = selected ? 'swatchOn' : 'swatch'
    var drew = txBlit(g, key, cx - r, cy - r, d, d, 0, 0, 48, 48)
    if (!drew) {
      ringCircle(g, cx, cy, r, r - Math.max(1, d * 0.10), selected ? (0xFFF7EBD4 | 0) : TH.brass)
    }
    if (hovered && !selected) ringCircle(g, cx, cy, r + 1, r, (0xAAF7EDDA | 0))
    if (enabled === false) fillCircle(g, cx, cy, r, (0x778E826D | 0))
  }

  // 자물쇠 (비밀 칭호)
  function drawLock(g, cx, cy, size) {
    var s = Math.max(10, size)
    var drew = txBlit(g, 'lock', cx - s / 2, cy - s / 2, s, s, 0, 0, 32, 32)
    if (drew) return
    var w = s * 0.52
    fillRect(g, cx - w / 2, cy - s * 0.06, w, s * 0.40, TH.brassDark)
    ringCircle(g, cx, cy - s * 0.14, s * 0.20, s * 0.13, TH.brassHi)
    drawBorder(g, cx - w / 2, cy - s * 0.06, w, s * 0.40, TH.woodDark, 1)
  }

  // 닫기 버튼 (✕ 글리프 대신 두 줄)
  function drawClose(g, x, y, s, hovered) {
    if (hovered) vgrad(g, x, y, s, s, (0xFFD4C1A1 | 0), (0xFF7A3A2C | 0))
    else vgrad(g, x, y, s, s, (0xFFA69982 | 0), (0xFF94856A | 0))
    drawBorder(g, x, y, s, s, hovered ? TH.brassHi : TH.brassDark, 1)
    var pad = Math.max(2, Math.floor(s / 4))
    var x0 = x + pad, y0 = y + pad, x1 = x + s - pad - 1, y1 = y + s - pad - 1
    var c = hovered ? TH.creamHi : TH.creamDim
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

  // 반짝이 (✦ 대신) — 네 갈래 별
  function drawSparkle(g, cx, cy, s, col) {
    var r = Math.max(2, s)
    fillRect(g, cx - r, cy, r * 2 + 1, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2 + 1, col)
    fillRect(g, cx - 1, cy - 1, 3, 3, col)
  }

  // 스크롤바
  function drawScroll(g, x, y, h, scroll, maxScroll, w) {
    var ww = w || 4
    fillRect(g, x, y, ww, h, (0x66958569 | 0))
    drawBorder(g, x, y, ww, h, withAlpha(TH.brassDark, 170), 1)
    var thumbH = Math.max(12, Math.floor(h * h / (h + Math.max(1, maxScroll))))
    if (thumbH > h) thumbH = h
    var travel = h - thumbH
    var t = 0
    if (maxScroll > 0) t = Math.max(0, Math.min(1, Number(scroll) / Number(maxScroll)))
    vgrad(g, x + 1, y + Math.round(travel * t) + 1, ww - 2, thumbH - 2, TH.brassHi, TH.brass)
  }

  // 툴팁 (양피지)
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
      if (!drawSoft(g, tx, ty, tw, th, 0x00000000)) { }
      drawBorder(g, tx, ty, tw, th, TH.brassDark, 1)
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, fitText(font, lines[j].text, 220), tx + 6, ty + 4 + j * 11, (lines[j].color | 0), false)
      }
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) { }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 캐릭터 — 내 스킨으로 만든 종이 인형 (실패하면 실루엣)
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

  // 구조: 머리(8×8) 위에 몸통(8×12)+팔(4×12)×2+다리(4×12)×2 → 전체 16×32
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
          // 몸통 테두리(스티커 느낌) — 부품 사이 경계를 살린다
          fillRect(g, originX + 4 * unit, originY + 8 * unit, 8 * unit, 12 * unit, oc)
          fillRect(g, originX, originY + 8 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 12 * unit, originY + 8 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 4 * unit, originY + 20 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 8 * unit, originY + 20 * unit, 4 * unit, 12 * unit, oc)
          fillRect(g, originX + 4 * unit, originY, 8 * unit, 8 * unit, oc)
          var b = Math.max(1, Math.round(unit * 0.22))
          // 머리 + 모자 레이어
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + b, 8 * unit - b * 2, 8 * unit - b * 2, 8, 8, 8, 8) && ok
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + b, 8 * unit - b * 2, 8 * unit - b * 2, 40, 8, 8, 8) && ok
          // 몸통
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + 8 * unit + b, 8 * unit - b * 2, 12 * unit - b, 20, 20, 8, 12) && ok
          // 오른팔 · 왼팔
          ok = skinBlit(g, rl, originX + b, originY + 8 * unit + b, 4 * unit - b * 2, 12 * unit - b, 44, 20, 4, 12) && ok
          ok = skinBlit(g, rl, originX + 12 * unit + b, originY + 8 * unit + b, 4 * unit - b * 2, 12 * unit - b, 36, 52, 4, 12) && ok
          // 오른다리 · 왼다리
          ok = skinBlit(g, rl, originX + 4 * unit + b, originY + 20 * unit + b, 4 * unit - b * 2, 12 * unit - b, 4, 20, 4, 12) && ok
          ok = skinBlit(g, rl, originX + 8 * unit + b, originY + 20 * unit + b, 4 * unit - b * 2, 12 * unit - b, 20, 52, 4, 12) && ok
          if (ok) {
            // 발밑 그림자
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

  // 금장 아치 액자 + 안쪽 배경
  function drawArchFrame(g, x, y, w, h, mc) {
    // 안쪽 배경
    var inset = Math.max(2, Math.round(w * 0.0664))
    txBlit(g, 'archBg', x + inset - 2, y + inset - 2, w - inset * 2 + 4, h - inset * 2 + 4,
      0, 0, TEX_SIZE.archBg[0], TEX_SIZE.archBg[1])
    // 캐릭터
    drawFigure(g, mc, x + inset, y + inset + Math.round(h * 0.06), w - inset * 2, h - inset * 2 - Math.round(h * 0.06))
    // 액자
    if (!txBlit(g, 'arch', x, y, w, h, 0, 0, TEX_SIZE.arch[0], TEX_SIZE.arch[1])) {
      var t = Math.max(2, Math.round(w * 0.07))
      ringCircle(g, x + w / 2, y + w / 2, w / 2, w / 2 - t, TH.brass)
      fillRect(g, x, y + w / 2, t, h - w / 2, TH.brass)
      fillRect(g, x + w - t, y + w / 2, t, h - w / 2, TH.brass)
      fillRect(g, x, y + h - t, w, t, TH.brass)
    }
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
      titleColor: String(d.getString('titleColor') || ''),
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
        hidden: tp[8] === '1'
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

    // 칭호 자체 색 (유저가 칠한 색이 있으면 그 색)
    function effTitleColor(name) {
      if (state.titleColor) return state.titleColor
      var t = findTitle(name)
      return t ? t.color : 'gold'
    }

    function iconOf(t) {
      if (!t) return 'minecraft:barrier'
      if (t.name === '없음') return 'minecraft:barrier'
      if (!isOwned(t)) return t.hidden ? 'minecraft:ender_eye' : 'minecraft:iron_bars'
      return t.icon ? t.icon : 'minecraft:enchanted_book'
    }

    function progressPct(t) {
      if (!t) return 0
      var p = String(t.progress || '')
      var m = p.split('/')
      if (m.length < 2) return 0
      var a = Number(m[0])
      var b = Number(m[1])
      if (!(b > 0) || isNaN(a)) return 0
      return Math.max(0, Math.min(100, Math.round(a * 100 / b)))
    }

    function progressLabel(t) {
      var p = String(t.progress || '')
      if (!p) return ''
      return p.replace('/', ' / ')
    }

    function counts() {
      var owned = 0
      var total = 0
      for (var i = 0; i < state.titles.length; i++) {
        var t = state.titles[i]
        if (t.name === '없음') continue
        total++
        if (t.unlocked) owned++
      }
      return { owned: owned, total: total }
    }

    function visibleTitles() {
      var q = String(state.search || '').trim().toLowerCase()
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

    function setNote(msg) {
      state.note = String(msg)
      state.noteAt = Date.now()
      statusMsg = state.note
    }

    // ── 레이아웃 ────────────────────────────────────────────────
    function layoutOf(width, height) {
      var pw = Math.min(760, width - 6, Math.round((height - 6) * 1.777))
      if (!(pw > 120)) pw = Math.max(150, width - 4)
      var ph = Math.round(pw / 1.777)
      if (ph > height - 4) {
        ph = Math.max(110, height - 4)
        pw = Math.round(ph * 1.777)
      }
      var px = Math.floor((width - pw) / 2)
      var py = Math.floor((height - ph) / 2)
      var pad = Math.max(3, Math.round(pw * 0.008))
      var headerH = Math.max(14, Math.min(24, Math.round(ph * 0.098)))
      var bodyTop = py + headerH + pad - 1
      var bodyBot = py + ph - pad - 1
      var bodyH = bodyBot - bodyTop

      var tight = pw < 430
      var closeS = Math.max(11, Math.min(16, Math.round(ph * 0.055)))
      var closeX = px + pw - pad - 2 - closeS
      var closeY = py + Math.floor((headerH - closeS) / 2) + 1
      var mgH = Math.max(11, Math.min(16, headerH - 6))
      var mgW = tight ? Math.max(30, Math.round(pw * 0.10)) : Math.min(66, Math.round(pw * 0.095))
      var mgX = closeX - 4 - mgW
      var fH = mgH
      var fY = py + Math.floor((headerH - fH) / 2) + 1
      var titleW = Math.max(42, Math.min(84, Math.round(pw * 0.105)))
      var titleX = px + pad + 2
      var titleH = Math.max(12, Math.min(20, headerH - 6))
      var titleY = py + Math.floor((headerH - titleH) / 2) + 1
      var searchH = Math.max(10, Math.min(15, headerH - 7))
      var searchY = py + Math.floor((headerH - searchH) / 2) + 1
      // 가운데(검색 + 필터)는 남는 폭을 나눠 쓴다
      var midX = titleX + titleW + 5
      var midW = mgX - 5 - midX
      if (midW < 60) midW = Math.max(40, mgX - 5 - midX)
      var searchW = Math.round(midW * 0.42)
      if (searchW < 40) searchW = Math.max(30, Math.min(40, Math.round(midW * 0.5)))
      if (searchW > 150) searchW = 150
      var tabsW = midW - searchW - 4
      var fW = Math.floor((tabsW - 4) / 3)
      if (fW > 52) fW = 52
      if (fW < 22) fW = 22
      var tabsX = mgX - 4 - (fW * 3 + 4)
      var searchX = midX
      if (searchX + searchW > tabsX - 4) searchW = Math.max(28, tabsX - 4 - searchX)

      var lx = px + pad + 2
      var lw = Math.max(70, Math.round(pw * 0.30))
      var ly = bodyTop
      var lh = bodyH
      var rx = px + Math.round(pw * 0.337)
      var rw = px + pw - pad - 2 - rx
      var ry = bodyTop
      var rh = bodyH

      var rpad = Math.max(3, Math.round(rw * 0.012))
      var hdrH = Math.max(11, Math.min(18, Math.round(rh * 0.048)))
      var detH = Math.max(50, Math.min(88, Math.round(rh * 0.205)))
      var gapX = Math.max(3, Math.min(8, Math.round(rw * 0.014)))
      var cardW = Math.max(24, Math.floor((rw - rpad * 2 - gapX * 2) / 3))
      var cardH = Math.max(26, Math.min(72, Math.round(cardW * 0.40)))
      var gapY = Math.max(3, Math.min(7, Math.round(cardH * 0.12)))
      var gridX = rx + rpad
      var gridW = rw - rpad * 2
      var gridY = ry + hdrH + 3
      var gridBot = ry + rh - detH - 4
      var viewH = Math.max(24, gridBot - gridY)

      return {
        width: width, height: height,
        px: px, py: py, pw: pw, ph: ph, pad: pad, headerH: headerH, tight: tight,
        bodyTop: bodyTop, bodyBot: bodyBot,
        closeS: closeS, closeX: closeX, closeY: closeY,
        mgX: mgX, mgY: fY, mgW: mgW, mgH: mgH,
        fW: fW, fH: fH, fY: fY, tabsX: tabsX,
        titleX: titleX, titleY: titleY, titleW: titleW, titleH: titleH,
        searchX: searchX, searchY: searchY, searchW: searchW, searchH: searchH,
        lx: lx, ly: ly, lw: lw, lh: lh,
        rx: rx, ry: ry, rw: rw, rh: rh,
        rpad: rpad, hdrH: hdrH, detH: detH,
        cardW: cardW, cardH: cardH, gapX: gapX, gapY: gapY,
        gridX: gridX, gridY: gridY, gridW: gridW, viewH: viewH,
        dx: rx + rpad, dy: ry + rh - detH, dw: rw - rpad * 2, dh: detH - 2
      }
    }

    // ── 상단 바 ─────────────────────────────────────────────────
    function drawTopBar(g, font, L, mx, my) {
      drawPlate(g, font, L.titleX, L.titleY, L.titleW, L.titleH, '프로필')

      // 검색칸 홈 (EditBox 위젯이 그 위에 그려진다)
      if (searchBox) {
        try {
          searchBox.setX(L.searchX)
          searchBox.setY(L.searchY)
          searchBox.visible = !state.editing
        } catch (eS) { }
        fillRect(g, L.searchX - 2, L.searchY - 2, L.searchW + 4, L.searchH + 4, (0x66000000 | 0))
        fillRect(g, L.searchX - 1, L.searchY - 1, L.searchW + 2, L.searchH + 2, (0xFF988971 | 0))
        drawBorder(g, L.searchX - 2, L.searchY - 2, L.searchW + 4, L.searchH + 4, TH.brassDark, 1)
      }

      // 필터 탭
      var fl = ['전체', '보유', '미보유']
      var fv = ['all', 'owned', 'locked']
      for (var i = 0; i < 3; i++) {
        var bx = L.tabsX + i * (L.fW + 2)
        var on = (state.filter === fv[i])
        var key = on ? 'tabOn' : 'tabOff'
        var drew = txThree(g, key, bx, L.fY, L.fW, L.fH, 14, Math.max(2, Math.min(8, Math.floor(L.fW / 2) - 1)))
        if (!drew) {
          vgrad(g, bx, L.fY, L.fW, L.fH, on ? (0xFFF7EBD6 | 0) : (0xFFAC9C82 | 0), on ? (0xFFDFC599 | 0) : (0xFF988970 | 0))
          drawBorder(g, bx, L.fY, L.fW, L.fH, on ? TH.woodDark : TH.brassDark, 1)
        }
        if (hit(mx, my, bx, L.fY, L.fW, L.fH) && !on) fillRect(g, bx + 1, L.fY + 1, L.fW - 2, L.fH - 2, (0x1AFFFFFF | 0))
        drawCenterStr(g, font, fitText(font, fl[i], L.fW - 3), bx + Math.floor(L.fW / 2), L.fY + Math.floor((L.fH - 8) / 2), on ? TH.ink : TH.creamDim, false)
        if (!state.editing) {
          clickAreas.push({
            x: bx, y: L.fY, w: L.fW, h: L.fH,
            fn: (function (v) {
              return function () {
                state.filter = v
                state.scroll = 0
              }
            })(fv[i])
          })
        }
      }

      // 칭호 관리 (OP) — 서버가 권한을 다시 검사한다
      var mgHov = hit(mx, my, L.mgX, L.mgY, L.mgW, L.mgH)
      drawBtn(g, font, L.mgX, L.mgY, L.mgW, L.mgH, (L.mgW < 46 ? '관리' : '칭호 관리'), { kind: 'wood', hovered: mgHov })
      if (mgHov) hoverTip = [{ text: '칭호 관리 (OP 전용)', color: TH.inkGold }]
      if (!state.editing) {
        clickAreas.push({
          x: L.mgX, y: L.mgY, w: L.mgW, h: L.mgH,
          fn: function () {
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
        })
      }

      // 닫기
      var closeHov = hit(mx, my, L.closeX, L.closeY, L.closeS, L.closeS)
      drawClose(g, L.closeX, L.closeY, L.closeS, closeHov)
      clickAreas.push({ x: L.closeX, y: L.closeY, w: L.closeS, h: L.closeS, fn: function () { mc.setScreen(null) } })
    }

    // ── 왼쪽 캐릭터 카드 ────────────────────────────────────────
    function previewParts(font, trueColor) {
      var out = []
      var t = state.pending
      var fix = function (id) { return trueColor ? colorInt(id) : inkSafe(colorInt(id)) }
      if (t && t !== '없음' && state.displayMode !== 'none') {
        var pre = (state.displayMode === 'plain') ? (t + ' ') : ('[' + t + '] ')
        out.push({ s: pre, c: fix(effTitleColor(t)) })
      }
      out.push({ s: state.nick, c: fix(state.nickColor) })
      out.push({ s: ': ', c: (0xFFD8CDBA | 0) })
      out.push({ s: '안녕하세요!', c: fix(state.chatColor) })
      return out
    }

    function partsWidth(font, parts) {
      var w = 0
      for (var i = 0; i < parts.length; i++) w += textWidth(font, parts[i].s)
      return w
    }

    function drawBubble(g, font, x, y, w, h) {
      fillRect(g, x + 1, y + 2, w, h, (0x30000000 | 0))
      fillRect(g, x, y, w, h, (0xFFF6F3ED | 0))
      drawBorder(g, x, y, w, h, withAlpha(TH.paperEdge, 210), 1)
      fillRect(g, x + 1, y + 1, w - 2, 1, (0x88FFFFFF | 0))
      // 꼬리 (계단 삼각형)
      fillRect(g, x + 9, y + h, 7, 1, (0xFFF6F3ED | 0))
      fillRect(g, x + 10, y + h + 1, 5, 1, (0xFFF6F3ED | 0))
      fillRect(g, x + 11, y + h + 2, 3, 1, (0xFFF6F3ED | 0))
      fillRect(g, x + 9, y + h, 1, 1, withAlpha(TH.paperEdge, 210))
      fillRect(g, x + 15, y + h, 1, 1, withAlpha(TH.paperEdge, 210))
      fillRect(g, x + 10, y + h + 1, 1, 1, withAlpha(TH.paperEdge, 210))
      fillRect(g, x + 14, y + h + 1, 1, 1, withAlpha(TH.paperEdge, 210))
      fillRect(g, x + 11, y + h + 2, 1, 1, withAlpha(TH.paperEdge, 210))
      fillRect(g, x + 13, y + h + 2, 1, 1, withAlpha(TH.paperEdge, 210))
      // 안쪽은 채팅창처럼 어둡게 — 고른 색이 종이에 눌리지 않고 그대로 보인다
      var ix = x + 3
      var iy = y + 3
      var iw2 = w - 6
      var ih2 = h - 6
      fillRect(g, ix, iy, iw2, ih2, (0xE68E826D | 0))
      fillRect(g, ix, iy, iw2, 1, (0x40FFFFFF | 0))
      var parts = previewParts(font, true)
      var need = partsWidth(font, parts)
      var maxW = iw2 - 4
      if (need > maxW) {
        // 메시지가 안 들어가면 ':' 와 함께 빼고 칭호·닉네임만 남긴다
        parts = parts.slice(0, 2)
        need = partsWidth(font, parts)
      }
      var px2 = ix + Math.max(2, Math.floor((iw2 - need) / 2))
      var py2 = iy + Math.floor((ih2 - 8) / 2)
      for (var i = 0; i < parts.length; i++) {
        drawStr(g, font, fitText(font, parts[i].s, iw2 - 4), px2, py2, parts[i].c, false)
        px2 += textWidth(font, parts[i].s)
        if (px2 > ix + iw2 - 2) break
      }
    }

    function drawLeft(g, font, L, mx, my) {
      drawSoft(g, L.lx, L.ly, L.lw, L.lh, 0x00553A1E)
      var lpad = Math.max(3, Math.round(L.lw * 0.04))
      var innerX = L.lx + lpad
      var innerW = L.lw - lpad * 2
      var bottom = L.ly + L.lh - lpad - 1
      var y = L.ly + lpad

      // 연필 버튼 · 색깔 표 크기를 먼저 재서 아래 필요한 높이를 구한다
      var pb = Math.max(11, Math.min(16, Math.round(L.lh * 0.042)))
      var colLabels = ['채팅', '닉네임', '칭호']
      var lblW = 0
      for (var li = 0; li < colLabels.length; li++) {
        var lw0 = textWidth(font, colLabels[li])
        if (lw0 > lblW) lblW = lw0
      }
      lblW = lblW + 3
      var swGap = innerW < 120 ? 1 : 2
      var swD = Math.floor((innerW - lblW - swGap * (CHAT_COLORS.length - 1)) / CHAT_COLORS.length)
      if (swD > 14) swD = 14
      if (swD < 5) swD = 5
      var swRowH = Math.max(9, swD)
      var swBlockH = swRowH * 3 + 4

      var rowName = Math.max(11, pb)
      var rowRibbon = 13
      var rowBubble = 17
      var rowLabel = 9
      var gapMin = 2
      var belowNeed = rowName + rowRibbon + gapMin + rowBubble + gapMin + rowLabel + swBlockH + 4
      var belowCompact = belowNeed - rowName

      var archW = innerW
      var archH = Math.round(archW / 1.1636)
      var avail = bottom - y
      // 남는 높이만큼 위아래 여백을 준다 (아래가 휑해 보이지 않게)
      var spare = avail - belowNeed - archH
      if (spare > 6) {
        var topPad = Math.min(Math.floor(spare * 0.18), Math.round(L.lh * 0.03))
        y += topPad
        avail -= topPad
        spare -= topPad
      }
      var rowGap = gapMin
      if (spare > 8) rowGap = gapMin + Math.max(1, Math.min(Math.round(L.lh * 0.022), Math.floor(spare / 6)))
      var compact = false
      if (avail - belowCompact < Math.round(archW * 0.62)) compact = true
      if (!compact && archH > avail - belowNeed) {
        archH = avail - belowNeed
        archW = Math.round(archH * 1.1636)
        if (archH < 30) compact = true   // 액자가 너무 작아지면 초상 한 줄로
      }
      if (compact) archH = Math.max(26, Math.min(Math.round(innerW * 0.46), avail - belowCompact))
      if (archH < 20) archH = 20

      if (!compact) {
        var ax = L.lx + Math.floor((L.lw - archW) / 2)
        if (state.editing) {
          // 입력판은 액자 폭에 묶이지 않는다 (작은 창에서도 글자가 들어가게)
          // 오른쪽 도감보다 위에 보이도록 그리기는 render() 끝에서 한다
          editSlot = { x: innerX, y: y, w: Math.min(L.pw - 24, Math.max(150, innerW)), h: archH }
        } else {
          drawArchFrame(g, ax, y, archW, archH, mc)
        }
        y += archH + 3
      } else if (state.editing) {
        // 아주 작은 창 — 편집칸만 오른쪽으로 조금 넓게 내보낸다
        var pdE = Math.min(archH, 40)
        var eh = Math.max(pdE + 4, 46)
        if (y + eh > bottom - 2) eh = Math.max(34, bottom - 2 - y)
        editSlot = { x: innerX, y: y, w: Math.min(L.pw - 24, Math.max(150, innerW)), h: eh }
        y += eh + 2
      } else {
        // 작은 초상 + 이름(+연필) 한 줄
        var pd = Math.min(archH, 40)
        var pcy = y + Math.floor(pd / 2)
        fillCircle(g, innerX + Math.floor(pd / 2), pcy, pd / 2, (0xFF958569 | 0))
        txBlit(g, 'archBg', innerX, y, pd, pd, 0, 0, 192, 160)
        drawFigure(g, mc, innerX, y, pd, pd)
        ringCircle(g, innerX + Math.floor(pd / 2), pcy, pd / 2, pd / 2 - 1, TH.brass)
        var pbC = Math.min(14, Math.max(10, pd - 2))
        var nameMax = innerW - pd - 8 - pbC - 2
        drawStr(g, font, fitText(font, state.nick, Math.max(10, nameMax)), innerX + pd + 4, y + Math.max(0, Math.floor((pd - 8) / 2)), TH.ink, false)
        drawPencilBtn(g, font, innerX + innerW - pbC, y + Math.floor((pd - pbC) / 2), pbC, mx, my)
        y += pd + 2
      }

      // 착용(예정) 칭호 리본 값 (높이 계산에 먼저 쓴다)
      var ribbonLabel = (state.pending && state.pending !== '없음') ? state.pending : '칭호 없음'
      var ribbonW = Math.min(innerW - 8, textWidth(font, ribbonLabel) + 24)
      if (ribbonW < 26) ribbonW = Math.min(innerW - 4, 26)
      var ribbonH = compact ? 11 : rowRibbon

      // 자리가 모자라면 리본을 먼저 뺀다 (칭호는 말풍선·상세에도 보인다)
      var showRibbon = !state.editing
      var restH = rowName + rowGap + (showRibbon ? ribbonH + rowGap : 0) + rowBubble + rowGap + rowLabel + swBlockH
      if (showRibbon && bottom - y - restH < 0) {
        showRibbon = false
        restH = restH - ribbonH - rowGap
      }
      // 남는 높이는 아래 블록을 가운데로 보내 쓴다 (아래만 휑하지 않게)
      var freeB = bottom - y - restH
      if (freeB > 4) y += Math.min(Math.floor(freeB * 0.5), Math.round(L.lh * 0.05))

      // 닉네임 + 연필(편집) 버튼
      if (!compact) {
        var nickTxt = fitText(font, state.nick, Math.max(10, innerW - pb - 5))
        var nw = textWidth(font, nickTxt)
        var grpW = nw + 3 + pb
        var gx = L.lx + Math.round((L.lw - grpW) / 2)
        if (gx < innerX) gx = innerX
        var nY = y + Math.floor((pb - 8) / 2)
        drawStr(g, font, nickTxt, gx, nY, TH.ink, false)
        drawPencilBtn(g, font, gx + nw + 3, y, pb, mx, my)
        y += pb + rowGap
      }

      // 착용(예정) 칭호 리본 — 편집 중에는 말풍선 자리를 비켜 준다
      if (showRibbon && y + ribbonH <= bottom) {
        drawRibbon(g, font, L.lx + Math.floor((L.lw - ribbonW) / 2), y, ribbonW, ribbonH, ribbonLabel)
        y += ribbonH + rowGap
      }

      // 채팅 미리보기 말풍선 — 아래 색을 바꾸면 이 줄에 바로 입혀진다
      if (y + rowBubble <= bottom) {
        drawBubble(g, font, innerX, y, innerW, rowBubble)
        y += rowBubble + rowGap
      }

      // ── 색깔 (채팅 · 닉네임 · 칭호) ──
      if (y + rowLabel + swBlockH <= bottom) {
        drawSectionLabel(g, font, innerX, y, innerW, '색깔')
        y += rowLabel
        var ry0 = y
        drawColorRow(g, font, innerX, ry0, innerW, lblW, swD, colLabels[0], state.chatColor,
          function (id) { state.chatColor = id }, mx, my)
        drawColorRow(g, font, innerX, ry0 + swRowH + 2, innerW, lblW, swD, colLabels[1], state.nickColor,
          function (id) { state.nickColor = id }, mx, my)
        drawColorRow(g, font, innerX, ry0 + (swRowH + 2) * 2, innerW, lblW, swD, colLabels[2], state.titleColor,
          function (id) { state.titleColor = id }, mx, my)
        y = ry0 + swBlockH
      }
    }

    // 작은 연필 — (x,y) 좌상단, s 한 변. 위가 지우개, 아래가 뾰족한 심.
    function drawPencil(g, x, y, s, body, edge) {
      var n = Math.max(7, Math.round(s))
      var w = Math.max(3, Math.round(n * 0.40))
      var bx = x + Math.floor((s - w) / 2)
      var er = Math.max(1, Math.round(n * 0.17))
      var tip = Math.max(3, Math.round(n * 0.40))
      var bodyH = n - er - tip
      if (bodyH < 2) bodyH = 2
      fillRect(g, bx, y, w, er, TH.brassDark)
      fillRect(g, bx, y + er - 1, w, 1, TH.brass)
      fillRect(g, bx, y + er, w, bodyH, body)
      fillRect(g, bx, y + er, 1, bodyH, TH.creamHi)
      fillRect(g, bx + w - 1, y + er, 1, bodyH, edge)
      for (var i = 0; i < tip; i++) {
        var ww = Math.max(1, w - Math.round(w * (i + 1) / tip))
        fillRect(g, bx + Math.floor((w - ww) / 2), y + er + bodyH + i, ww, 1, i >= tip - 1 ? (0xFF958569 | 0) : edge)
      }
    }

    // 연필 버튼 (닉네임 편집 열기 / 닫기) — 작은 크기라 텍스처 없이 직접 그린다
    function drawPencilBtn(g, font, x, y, s, mx, my) {
      var hov = hit(mx, my, x, y, s, s)
      var on = state.editing
      if (on) vgrad(g, x, y, s, s, (0xFFF7EBD4 | 0), (0xFFDBC297 | 0))
      else vgrad(g, x, y, s, s, hov ? (0xFFAFA189 | 0) : (0xFFA69982 | 0), (0xFF94856A | 0))
      drawBorder(g, x, y, s, s, on ? TH.woodDark : (hov ? TH.brassHi : TH.brassDark), 1)
      fillRect(g, x + 1, y + 1, s - 2, 1, (0x3AFFFFFF | 0))
      var pad2 = Math.max(2, Math.round(s * 0.20))
      drawPencil(g, x + pad2, y + pad2, s - pad2 * 2, on ? TH.ink : TH.cream, on ? TH.brassDark : TH.paperShade)
      if (hov) hoverTip = [{ text: on ? '닉네임 편집 닫기' : '닉네임 바꾸기', color: TH.inkGold }]
      if (!on) clickAreas.push({ x: x, y: y, w: s, h: s, fn: openNickEditor })
    }

    // 색깔 한 줄 — 왼쪽 라벨 + 견본(CHAT_COLORS)
    function drawColorRow(g, font, x, y, w, lblW, dsw, lbl, curId, set, mx, my) {
      var n = CHAT_COLORS.length
      var gap = w < 120 ? 1 : 2
      var avail = w - lblW
      var totalW = dsw * n + gap * (n - 1)
      if (totalW > avail) totalW = avail
      var sx0 = x + lblW + Math.max(0, Math.floor((avail - totalW) / 2))
      drawStr(g, font, lbl, x, y + Math.max(0, Math.floor((dsw - 8) / 2)), TH.inkSoft, false)
      for (var i = 0; i < n; i++) {
        var bx = sx0 + i * (dsw + gap)
        var sel = (curId === CHAT_COLORS[i].id)
        var hov = !state.editing && hit(mx, my, bx, y, dsw, dsw)
        drawSwatch(g, bx + Math.floor(dsw / 2), y + Math.floor(dsw / 2), dsw, CHAT_COLORS[i].hex, sel, hov, !state.editing)
        if (hov) hoverTip = [{ text: lbl + ' 색: ' + CHAT_COLORS[i].label, color: inkSafe(colorInt(CHAT_COLORS[i].id)) }]
        if (!state.editing) {
          clickAreas.push({
            x: bx, y: y, w: dsw, h: dsw,
            fn: (function (fn, id) { return function () { fn(id) } })(set, CHAT_COLORS[i].id)
          })
        }
      }
    }

    // ── 닉네임 편집 (연필 버튼이 부른다) ───────────────────────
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

    // 캐릭터 액자 자리에 열리는 닉네임 입력판
    function drawNickEditor(g, font, L, x, y, w, h, mx, my) {
      // 내용에 맞는 높이만 만들고 액자 자리 가운데에 둔다
      var padW = Math.max(5, Math.min(8, Math.round(w * 0.035)))
      var iw0 = w - padW * 2
      var btnH = Math.max(12, Math.min(16, Math.round(h * 0.13)))
      var boxH = Math.max(12, Math.min(15, Math.round(h * 0.11)))
      var titleH = 10
      var hintH = 10
      var showTitle = true
      var showHint = true
      var needH = padW * 2 + titleH + 4 + boxH + 3 + hintH + 4 + btnH
      if (needH > h) { showHint = false; needH = needH - hintH - 3 }
      if (needH > h) { showTitle = false; needH = needH - titleH - 4 }
      var ph = Math.max(38, Math.min(h, needH))
      var P = { x: Math.round(x), y: Math.round(y + Math.max(0, Math.round((h - ph) / 2))), w: Math.round(w), h: Math.round(ph) }
      if (P.w < 44) P.w = 44
      editRect = P

      fillRect(g, P.x + 2, P.y + 3, P.w, P.h, (0x66000000 | 0))
      drawSoft(g, P.x, P.y, P.w, P.h, 0x00000000)
      drawBorder(g, P.x, P.y, P.w, P.h, TH.brassDark, 1)

      var ix = P.x + padW
      var iw = iw0
      var cy2 = P.y + padW
      if (showTitle) {
        drawStr(g, font, '닉네임 변경', ix, cy2, TH.inkGold, false)
        var cntTxt = String(state.nick).length + '/16'
        if (iw - textWidth(font, '닉네임 변경') >= textWidth(font, cntTxt) + 8) {
          drawRightStr(g, font, cntTxt, ix + iw, cy2, String(state.nick).length > 16 ? TH.danger : TH.inkFaint, false)
        }
        cy2 += titleH + 4
      }

      if (nickBox) {
        try {
          nickBox.setX(ix)
          nickBox.setY(cy2)
          nickBox.setWidth(iw)
          nickBox.visible = true
        } catch (e) { }
        fillRect(g, ix - 2, cy2 - 2, iw + 4, boxH + 4, (0x66000000 | 0))
        fillRect(g, ix - 1, cy2 - 1, iw + 2, boxH + 2, (0xFF958569 | 0))
        drawBorder(g, ix - 2, cy2 - 2, iw + 4, boxH + 4, TH.brassDark, 1)
      }
      cy2 += boxH + 3

      var cd = nickCdLeft()
      if (showHint) {
        var hint = state.editErr ? state.editErr : (cd > 0 ? (cd + '초 뒤에 바꿀 수 있어요') : '한글/영문/숫자/_/공백 1~16자')
        var hcol = state.editErr ? TH.danger : (cd > 0 ? TH.inkRed : TH.inkFaint)
        drawStr(g, font, fitText(font, hint, iw), ix, cy2, hcol, false)
        cy2 += hintH + 4
      }

      // 취소 · 저장
      var canSave = cd <= 0
      var bw = Math.floor((iw - 4) / 2)
      var cHov = hit(mx, my, ix, cy2, bw, btnH)
      var sHov = hit(mx, my, ix + bw + 4, cy2, iw - bw - 4, btnH)
      drawBtn(g, font, ix, cy2, bw, btnH, '취소', { kind: 'wood', hovered: cHov })
      drawBtn(g, font, ix + bw + 4, cy2, iw - bw - 4, btnH, '저장',
        { kind: 'gold', hovered: sHov, active: canSave, shadow: false })
      clickAreas.push({ x: ix, y: cy2, w: bw, h: btnH, fn: function () { closeNickEditor(true) } })
      if (canSave) clickAreas.push({ x: ix + bw + 4, y: cy2, w: iw - bw - 4, h: btnH, fn: saveNickEdit })
      else hoverTip = [{ text: cd + '초 뒤에 닉네임을 바꿀 수 있어요', color: TH.danger }]
    }

    // 구분선 + 가운데 제목
    function drawSectionLabel(g, font, x, y, w, text) {
      var tw = textWidth(font, text)
      var lineW = Math.max(0, (w - tw - 14) / 2)
      fillRect(g, x, y + 4, lineW, 1, withAlpha(TH.paperEdge, 130))
      fillRect(g, x + w - lineW, y + 4, lineW, 1, withAlpha(TH.paperEdge, 130))
      drawSparkle(g, x + lineW + 4, y + 4, 2, TH.inkGold)
      drawCenterStr(g, font, text, x + w / 2, y + 1, TH.inkSoft, false)
      drawSparkle(g, x + w - lineW - 4, y + 4, 2, TH.inkGold)
    }

    // ── 오른쪽 칭호 도감 ────────────────────────────────────────
    function drawRight(g, font, L, mx, my) {
      var cnt = counts()
      drawSparkle(g, L.rx + L.rpad + 3, L.ry + Math.round(L.hdrH / 2) + 2, 3, TH.inkGold)
      drawStr(g, font, '칭호 도감', L.rx + L.rpad + 9, L.ry + Math.floor((L.hdrH - 8) / 2) + 1, TH.ink, false)
      drawRightStr(g, font, cnt.owned + ' / ' + cnt.total, L.rx + L.rw - L.rpad - Math.round(L.pw * 0.055), L.ry + Math.floor((L.hdrH - 8) / 2) + 1, TH.inkGold, false)
      fillRect(g, L.rx + L.rpad, L.ry + L.hdrH, L.rw - L.rpad * 2, 1, withAlpha(TH.paperEdge, 120))

      var list = visibleTitles()
      var cols = 3
      var rows = Math.ceil(list.length / cols)
      var contentH = rows * (L.cardH + L.gapY)
      state.maxScroll = Math.max(0, contentH - L.viewH)
      if (state.scroll > state.maxScroll) state.scroll = state.maxScroll
      if (state.scroll < 0) state.scroll = 0

      if (list.length === 0) {
        drawStr(g, font, state.search ? '검색 결과가 없어요.' : '해당하는 칭호가 없어요.', L.gridX + 2, L.gridY + 4, TH.inkFaint, false)
      }

      try {
        g.enableScissor(L.gridX, L.gridY, L.gridX + L.gridW, L.gridY + L.viewH)
        for (var i = 0; i < list.length; i++) {
          var col = i % cols
          var row = Math.floor(i / cols)
          var bx = L.gridX + col * (L.cardW + L.gapX)
          var by = L.gridY + row * (L.cardH + L.gapY) - state.scroll
          if (by + L.cardH < L.gridY || by > L.gridY + L.viewH) continue
          drawTitleCard(g, font, L, list[i], bx, by, mx, my)
        }
      } finally {
        g.disableScissor()
      }

      drawScroll(g, L.gridX + L.gridW - 3, L.gridY, L.viewH, state.scroll, state.maxScroll, 3)
      drawDetail(g, font, L, mx, my)
    }

    function drawTitleCard(g, font, L, t, bx, by, mx, my) {
      var w = L.cardW
      var h = L.cardH
      var owned = isOwned(t)
      var sel = (t.name === state.view)
      var equipped = (t.name === state.title)
      var willEquip = (t.name === state.pending) && !equipped
      var hov = !state.editing && hit(mx, my, bx, by, w, h) && my >= L.gridY && my <= L.gridY + L.viewH

      var drew = txNine(g, 'card', bx, by, w, h, 10, Math.max(2, Math.min(8, Math.floor(h / 3))))
      if (!drew) {
        vgrad(g, bx, by, w, h, (0xFFF6F1E9 | 0), (0xFFECE3D4 | 0))
        drawBorder(g, bx, by, w, h, TH.paperEdge, 1)
      }
      if (!owned) fillRect(g, bx + 1, by + 1, w - 2, h - 2, t.hidden ? (0x5529262E | 0) : (0x55A4A099 | 0))
      if (equipped) {
        fillRect(g, bx, by, w, 1, (0xFFD6BA89 | 0))
        fillRect(g, bx, by + h - 1, w, 1, (0xFFD6BA89 | 0))
        fillRect(g, bx, by, 1, h, (0xFFD6BA89 | 0))
        fillRect(g, bx + w - 1, by, 1, h, (0xFFD6BA89 | 0))
      }
      if (sel) drawBorder(g, bx - 1, by - 1, w + 2, h + 2, (0xFF453D33 | 0), 1)
      if (hov && !sel) fillRect(g, bx + 1, by + 1, w - 2, h - 2, (0x18F7EBD4 | 0))

      var pad = Math.max(2, Math.round(h * 0.07))
      var md = Math.max(14, Math.min(h - pad * 2, Math.round(w * 0.42)))
      var mcx = bx + pad + Math.floor(md / 2)
      var mcy = by + Math.floor(h / 2)
      if (t.hidden && !owned) {
        drawMedal(g, mcx, mcy, md, 'minecraft:ender_eye', 'hidden')
        drawLock(g, mcx, mcy + 1, Math.max(8, Math.round(md * 0.5)))
      } else {
        drawMedal(g, mcx, mcy, md, iconOf(t), owned ? (sel ? 'selected' : '') : (t.hidden ? 'hidden' : 'locked'))
      }

      var tx = mcx + Math.floor(md / 2) + Math.max(3, Math.round(w * 0.03))
      var tw = bx + w - pad - tx
      if (tw < 8) return
      var nameCol = owned ? inkSafe(colorInt(t.color)) : (t.hidden ? TH.inkPurple : TH.grey)
      if (t.name === '없음') nameCol = TH.ink
      var badgeLabel = equipped ? '장착중' : (willEquip ? '적용 예정' : (owned ? '보유' : (t.hidden ? '비밀' : '미보유')))
      var badgeH = Math.max(9, Math.min(13, Math.round(h * 0.24)))
      var showCond = (h >= 34)
      var stackH = 9 + (showCond ? 10 : 0) + 2 + badgeH
      var sy = by + Math.max(1, Math.floor((h - stackH) / 2))
      var nameTxt = fitText(font, (t.hidden && !owned) ? '???' : t.name, tw)
      drawStr(g, font, nameTxt, tx, sy, nameCol, false)
      sy += 9
      if (showCond) {
        var condTxt = ''
        if (!owned) condTxt = (t.hidden ? '특별한 조건' : formatCondText(t.mode, t.cond))
        else condTxt = (t.desc ? t.desc : formatCondText(t.mode, t.cond))
        drawStr(g, font, fitText(font, condTxt, tw), tx, sy, owned ? TH.inkFaint : TH.grey, false)
        sy += 10
      }
      sy += 2
      var bW = Math.min(tw, textWidth(font, badgeLabel) + 14)
      if (equipped) {
        drawRibbon(g, font, tx, sy, Math.max(bW, 24), badgeH, badgeLabel)
      } else if (owned) {
        drawChip(g, font, tx, sy, Math.max(bW, 24), badgeH, badgeLabel, willEquip ? TH.gold : TH.greenBg, willEquip ? TH.creamHi : TH.green)
      } else {
        drawChip(g, font, tx, sy, Math.max(bW, 24), badgeH, badgeLabel, t.hidden ? TH.purpleBg : TH.greyBg, t.hidden ? TH.purple : TH.grey)
      }

      if (hov) {
        var tip = []
        if (t.hidden && !owned) {
          tip = [{ text: '???', color: TH.purple }, { text: '비밀 칭호 · 조건 미공개', color: TH.inkSoft },
          { text: '조건을 달성하면 공개됩니다', color: TH.ink }]
        } else {
          tip = [{ text: t.name + (t.hidden ? ' [비밀]' : ''), color: inkSafe(colorInt(t.color)) }]
          if (t.desc) tip.push({ text: t.desc, color: TH.ink })
          tip.push({ text: '상태: ' + (owned ? (equipped ? '착용중' : '보유함') : '미보유'), color: owned ? TH.green : TH.grey })
          tip.push({ text: '조건: ' + formatCondText(t.mode, t.cond), color: TH.inkGold })
          if (t.progress) tip.push({ text: '진행도: ' + progressLabel(t), color: TH.inkGreen })
        }
        hoverTip = tip
      }

      if (!state.editing) {
        clickAreas.push({
          x: bx, y: Math.max(L.gridY, by), w: w, h: Math.min(L.gridY + L.viewH, by + h) - Math.max(L.gridY, by),
          fn: (function (item) {
            return function () {
              state.view = item.name
              if (isOwned(item)) state.pending = item.name
            }
          })(t)
        })
      }
    }

    // ── 하단 상세 + 적용·저장 ───────────────────────────────────
    function drawDetail(g, font, L, mx, my) {
      var t = findTitle(state.view) || findTitle('없음')
      drawSoft(g, L.dx, L.dy, L.dw, L.dh, 0x00000000)

      var bW = Math.max(46, Math.min(96, Math.round(L.dw * 0.22)))
      var bH = Math.max(12, Math.min(20, Math.round(L.dh * 0.30)))
      var bX = L.dx + L.dw - bW - 5
      var bY = L.dy + L.dh - bH - 5
      var saveHov = hit(mx, my, bX, bY, bW, bH)
      drawBtn(g, font, bX, bY, bW, bH, (bW < 64 ? '저장' : '적용 · 저장'), { kind: 'gold', hovered: saveHov, shadow: false })
      if (saveHov && !state.editing) hoverTip = [{ text: '칭호·색을 저장하고 창을 닫습니다', color: TH.inkSoft }]
      if (!state.editing) clickAreas.push({ x: bX, y: bY, w: bW, h: bH, fn: saveAndClose })

      var pad = Math.max(4, Math.round(L.dh * 0.09))
      var md = Math.max(18, Math.min(L.dh - pad * 2, Math.round(L.dh * 0.62)))
      var mcx = L.dx + pad + Math.floor(md / 2)
      var mcy = L.dy + Math.floor(L.dh / 2)
      var owned = isOwned(t)
      if (t) drawMedal(g, mcx, mcy, md, iconOf(t), owned ? 'selected' : (t.hidden ? 'hidden' : 'locked'))

      var tx = mcx + Math.floor(md / 2) + 7
      var tw = bX - 6 - tx
      if (tw < 16) tw = 16
      var ty = L.dy + pad

      // 이름
      var nameTxt = t ? ((t.hidden && !owned) ? '??? (비밀 칭호)' : t.name) : '없음'
      drawStr(g, font, fitText(font, nameTxt, tw), tx, ty, t ? inkSafe(colorInt(t.color)) : TH.ink, false)
      ty += 11

      // 상태
      var stateTxt = ''
      var stateCol = TH.inkSoft
      var chipBg = TH.greyBg
      if (!t || t.name === '없음') {
        stateTxt = '칭호 없이 표시'
        stateCol = TH.grey
      } else if (owned) {
        stateTxt = (t.name === state.pending) ? '착용 중' : '보유 중'
        stateCol = (t.name === state.pending) ? TH.inkGoldHi : TH.green
        chipBg = (t.name === state.pending) ? (0xFFF7EDDA | 0) : TH.greenBg
      } else {
        stateTxt = '미보유 · 적용할 수 없습니다'
        stateCol = TH.danger
        chipBg = TH.redBg
      }
      var chipW = Math.min(tw, textWidth(font, stateTxt) + 12)
      var chipH = Math.max(9, Math.min(12, Math.round(L.dh * 0.13)))
      drawChip(g, font, tx, ty, chipW, chipH, stateTxt, chipBg, stateCol)
      ty += chipH + 3

      // 메달과 글자 사이 금장 구분선
      fillRect(g, mcx + Math.floor(md / 2) + 3, L.dy + pad, 1, L.dh - pad * 2, withAlpha(TH.paperEdge, 120))

      // 설명 · 조건
      if (t) {
        var barH = Math.max(6, Math.min(9, Math.round(L.dh * 0.10)))
        var barY = L.dy + L.dh - pad - barH
        var bottomLimit = t.progress ? (barY - 12) : (L.dy + L.dh - pad)
        var descMax = Math.max(0, Math.floor((bottomLimit - ty) / 9))
        var descLines = []
        if (t.desc) descLines = wrapLines(font, t.desc, tw, Math.min(2, descMax))
        else if (!owned) descLines = [fitText(font, '조건: ' + formatCondText(t.mode, t.cond), tw)]
        for (var i = 0; i < descLines.length; i++) {
          drawStr(g, font, descLines[i], tx, ty + i * 9, TH.inkSoft, false)
        }
        if (t.progress) {
          drawStr(g, font, fitText(font, '진행도 ' + progressLabel(t), tw), tx, barY - 10, TH.inkGold, false)
          drawBar(g, tx, barY, tw, barH, progressPct(t), owned ? 2 : 0)
        }
      }
    }

    function saveAndClose() {
      var sendTitle = state.pending
      if (!findTitle(sendTitle) || !isOwned(findTitle(sendTitle))) sendTitle = '없음'
      var payload = {
        title: String(sendTitle),
        nickname: String(state.nick || ''),
        chatColor: String(state.chatColor || 'white'),
        nickColor: String(state.nickColor || 'white'),
        titleColor: String(state.titleColor || '')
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

    // ── 화면 ───────────────────────────────────────────────────
    var screen = null

    function openProfileScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          var L = layoutOf(this.width, this.height)
          searchBox = new McEditBox(this.font, L.searchX, L.searchY, L.searchW, L.searchH, Text.of('칭호 검색'))
          searchBox.setMaxLength(16)
          searchBox.setValue(state.search)
          try { searchBox.setHint(Text.of('칭호 검색')) } catch (eH) { }
          this.addRenderableWidget(searchBox)

          // 닉네임 입력칸 — 연필 버튼을 누를 때 캐릭터 액자 자리로 옮겨 그린다
          nickBox = new McEditBox(this.font, L.lx, L.ly, Math.max(40, L.lw - 20), 12, Text.of('닉네임'))
          nickBox.setMaxLength(16)
          nickBox.setValue(state.nick)
          nickBox.visible = false
          this.addRenderableWidget(nickBox)
        },

        renderBackground(g, mx, my, partialTick) { },

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          clickAreas.length = 0
          hoverTip = null
          editRect = null
          if (searchBox) {
            state.search = String(searchBox.getValue() || '')
            searchBox.visible = !state.editing
          }
          if (nickBox) {
            // 편집 중에는 입력한 글자가 말풍선 미리보기에 바로 보인다
            state.nick = state.editing ? String(nickBox.getValue() || '') : state.nick
            nickBox.visible = state.editing
          }

          var L = layoutOf(this.width, this.height)
          editSlot = null
          drawWindow(g, L.px, L.py, L.pw, L.ph)
          drawTopBar(g, this.font, L, mx, my)
          drawLeft(g, this.font, L, mx, my)
          drawRight(g, this.font, L, mx, my)
          // 닉네임 편집판은 카드·도감 위에 올린다
          if (state.editing && editSlot) drawNickEditor(g, this.font, L, editSlot.x, editSlot.y, editSlot.w, editSlot.h, mx, my)

          if (state.note && Date.now() - state.noteAt < 3600) {
            var msg = fitText(this.font, state.note, Math.max(60, L.pw - 30))
            var mw = textWidth(this.font, msg) + 14
            var mx0 = L.px + Math.floor((L.pw - mw) / 2)
            var my0 = L.py + L.ph - Math.max(14, Math.round(L.ph * 0.055)) - 2
            drawChip(g, this.font, mx0, my0, mw, 13, msg, TH.redBg, TH.inkRed)
          }

          this.super$render(g, mx, my, partialTick)

          if (hoverTip) drawTooltip(g, this.font, mx, my, this.width, this.height, hoverTip)
        },

        mouseScrolled(mx, my, sx, sy) {
          if (state.editing) return true
          var L = layoutOf(this.width, this.height)
          if (!hit(mx, my, L.gridX, L.gridY, L.gridW, L.viewH)) return false
          if (state.maxScroll <= 0) return false
          state.scroll = Math.max(0, Math.min(state.maxScroll, state.scroll - Math.floor(sy * Math.max(8, L.cardH * 0.4))))
          return true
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
          if (state.editing) {
            // 편집칸 안쪽(버튼 사이 빈 곳)은 그대로 두고, 바깥을 누르면 편집을 닫는다
            if (editRect && hit(mx, my, editRect.x, editRect.y, editRect.w, editRect.h)) return true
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
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('프로필 설정'))
    }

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
    var MU_H = 292

    var titles = []
    var players = []
    var activeTab = 'titles'
    var clickAreas = []
    var listRect = null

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
    var hoverTip = null
    var MG = { s: 1, x: 0, y: 0 }

    function titleByName(name) {
      for (var i = 0; i < titles.length; i++) if (titles[i].name === name) return titles[i]
      return null
    }

    function effColor(titleName, colorId) {
      if (colorId) return colorId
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

    function parseData(dd, first) {
      var rawTitles = dd.getList('titles', 8)
      var nt = []
      var i
      var p
      for (i = 0; i < rawTitles.size(); i++) {
        p = String(rawTitles.getString(i)).split('|')
        nt.push({ name: p[0] || '없음', color: p[1] || 'gold', mode: p[2] || 'free', cond: p[3] || 'none', icon: p[4] || '', desc: p[5] || '', hidden: p[6] === '1' })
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
          titleColor: p[5] || '',
          unlocked: p[6] ? p[6].split(',') : ['없음'],
          online: p[7] === '1'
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
          put(newTitleBox, 70, 42, 130, 16)
          this.addRenderableWidget(newTitleBox)

          newCondTargetBox = new McEditBox(this.font, 0, 0, 78, 16, Text.of('대상 ID'))
          newCondTargetBox.setMaxLength(48)
          newCondTargetBox.setValue(newTargetText)
          put(newCondTargetBox, 162, 106, 78, 16)
          this.addRenderableWidget(newCondTargetBox)

          newCondCountBox = new McEditBox(this.font, 0, 0, 38, 16, Text.of('수량'))
          newCondCountBox.setMaxLength(7)
          newCondCountBox.setValue(newCountText)
          put(newCondCountBox, 294, 106, 38, 16)
          this.addRenderableWidget(newCondCountBox)

          newIconBox = new McEditBox(this.font, 0, 0, 66, 15, Text.of('아이콘 ID'))
          newIconBox.setMaxLength(48)
          newIconBox.setValue(newIconText)
          put(newIconBox, 118, 141, 66, 15)
          this.addRenderableWidget(newIconBox)

          newDescBox = new McEditBox(this.font, 0, 0, 80, 15, Text.of('한 줄 설명'))
          newDescBox.setMaxLength(40)
          newDescBox.setValue(newDescText)
          put(newDescBox, 256, 141, 80, 15)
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
          try { this.super$removed() } catch (e) { }
        },

        mouseClicked(mx, my, button) {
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
    }

    function drawManageTitles(g, font, mx, my, px, py, cx) {
      var ct = COND_TYPES[newCondTypeIdx]
      if (editingName) {
        drawStr(g, font, fitText(font, '수정 중: [' + editingName + '] (이름은 못 바꿔요)', 178), cx + 4, py + 30, TH.inkGold, false)
      } else {
        drawStr(g, font, '새 칭호 이름', cx + 4, py + 30, TH.ink, false)
      }

      var colX = cx + 140
      drawBtn(g, font, colX, py + 42, 44, 16, COLOR_LABELS[newTitleColor] || newTitleColor,
        { kind: 'gold', hovered: hit(mx, my, colX, py + 42, 44, 16), color: TH.ink, shadow: false })
      clickAreas.push({
        x: colX, y: py + 42, w: 44, h: 16,
        fn: function () {
          var idx = TITLE_COLOR_IDS.indexOf(newTitleColor)
          newTitleColor = TITLE_COLOR_IDS[(idx + 1) % TITLE_COLOR_IDS.length]
        }
      })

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
              name: editingName, color: newTitleColor, mode: newTitleMode, cond: buildCondStr(),
              icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0'
            })
            cancelEdit()
          } else {
            var tName = cleanName(newTitleBox ? newTitleBox.getValue() : '')
            if (!tName) return
            if (titleByName(tName)) return
            mc.player.sendData('profile:add_title', {
              name: tName, color: newTitleColor, mode: newTitleMode, cond: buildCondStr(),
              icon: cleanIcon, desc: cleanDesc, hidden: newTitleHidden ? '1' : '0'
            })
            if (newTitleBox) newTitleBox.setValue('')
            if (newIconBox) newIconBox.setValue('')
            if (newDescBox) newDescBox.setValue('')
            newTitleHidden = false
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

      var condActive = (newTitleMode === 'cond')
      drawStr(g, font, '조건 (조건해금일 때)  종류 / 대상 / 수량', cx + 4, py + 95, condActive ? TH.ink : TH.inkFaint, false)
      drawBtn(g, font, cx + 4, py + 106, 88, 16, ct.label,
        { kind: condActive ? 'gold' : 'wood', active: condActive, hovered: hit(mx, my, cx + 4, py + 106, 88, 16), color: condActive ? TH.ink : null, shadow: false })
      if (condActive) {
        clickAreas.push({
          x: cx + 4, y: py + 106, w: 88, h: 16,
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
      drawBtn(g, font, cx + 178, py + 106, 46, 16, '프리셋',
        { kind: 'wood', active: hasPreset, hovered: hit(mx, my, cx + 178, py + 106, 46, 16) })
      if (hasPreset) {
        clickAreas.push({
          x: cx + 178, y: py + 106, w: 46, h: 16,
          fn: function () {
            presetIdx = (presetIdx + 1) % ct.presets.length
            if (newCondTargetBox) newCondTargetBox.setValue(ct.presets[presetIdx].id)
          }
        })
      }

      var preview = condActive ? formatCondText('cond', buildCondStr()) : '(조건 없음)'
      drawStr(g, font, fitText(font, preview, 186), cx + 4, py + 128, TH.inkFaint, false)

      var heldOk = condActive && (ct.id === 'mine_block' || ct.id === 'has_item' || ct.id === 'place_block' || ct.id === 'use_item')
      drawBtn(g, font, cx + 196, py + 124, 70, 14, '손 아이템',
        { kind: 'wood', active: heldOk, hovered: hit(mx, my, cx + 196, py + 124, 70, 14) })
      if (heldOk) {
        clickAreas.push({
          x: cx + 196, y: py + 124, w: 70, h: 14,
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

      drawStr(g, font, '아이콘', cx + 4, py + 145, TH.ink, false)
      var prevIcon = String(newIconText || '').trim()
      if (prevIcon && prevIcon.indexOf(':') < 0) prevIcon = 'minecraft:' + prevIcon
      try { var prevSt = displayStackOf(prevIcon || 'minecraft:enchanted_book'); if (prevSt) g.renderItem(prevSt, cx + 34, py + 140) } catch (e) { }
      drawBtn(g, font, cx + 120, py + 141, 44, 15, '손아이템',
        { kind: 'wood', hovered: hit(mx, my, cx + 120, py + 141, 44, 15) })
      clickAreas.push({
        x: cx + 120, y: py + 141, w: 44, h: 15,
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
      drawStr(g, font, '설명', cx + 170, py + 145, TH.ink, false)

      var listY = py + 178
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
        var rows = Math.ceil(removable.length / 3)
        manageMaxScroll = Math.max(0, rows * 22 - viewH)
        if (manageScroll > manageMaxScroll) manageScroll = manageMaxScroll
        listRect = { x: cx, y: listY, w: 268, h: viewH, tab: 'titles' }

        g.enableScissor(sxOf(MG, cx), syOf(MG, listY), sxOf(MG, cx + 266), syOf(MG, listY + viewH))
        try {
          for (var i3 = 0; i3 < removable.length; i3++) {
            var t = removable[i3]
            var bx2 = cx + 4 + (i3 % 3) * 88
            var by2 = listY + Math.floor(i3 / 3) * 22 - manageScroll
            if (by2 + 18 < listY || by2 > listY + viewH) continue
            var inView = (my >= listY && my <= listY + viewH)
            var hov = inView && hit(mx, my, bx2, by2, 84, 18)
            var label = (listMode === 'edit' ? '[~] ' : '[-] ') + t.name
            drawBtn(g, font, bx2, by2, 84, 18, label,
              { kind: 'wood', hovered: hov, selected: editingName === t.name, color: inkSafe(colorInt(t.color)) })
            if (hov) {
              hoverTip = [
                { text: t.name, color: inkSafe(colorInt(t.color)) },
                { text: '조건: ' + formatCondText(t.mode, t.cond), color: TH.inkGold }
              ]
            }
            if (inView) {
              clickAreas.push({
                x: bx2, y: Math.max(listY, by2), w: 84, h: Math.min(listY + viewH, by2 + 18) - Math.max(listY, by2),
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
        { kind: 'wood', active: !!curPlayer, hovered: hit(mx, my, cx + 118, thb, tBtnW, tbh), color: inkSafe(colorInt(effColor(targetTitle, targetTitleColor))) })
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

      drawStr(g, font, '칭호 색', cx + 4, py + 95, TH.ink, false)
      if (curPlayer && !curPlayer.online) drawStr(g, font, '※ 오프라인: 접속 시 적용', cx + 118, py + 95, TH.inkGold, false)
      drawColorRow(g, font, cx, py + 105, 'title', mx, my)
      drawStr(g, font, '닉네임 색', cx + 4, py + 123, TH.ink, false)
      drawColorRow(g, font, cx, py + 133, 'nick', mx, my)
      drawStr(g, font, '채팅 색', cx + 4, py + 151, TH.ink, false)
      drawColorRow(g, font, cx, py + 161, 'chat', mx, my)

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
                nickColor: String(targetNickColor || 'white'),
                titleColor: String(targetTitleColor || '')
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
            targetTitleColor = ''
          }
        })
      }

      var ulY = py + 193
      var uViewH = 86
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
          if (hov) {
            hoverTip = [
              { text: t.name, color: inkSafe(colorInt(t.color)) },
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

    // 유저관리 색 행 (칭호/닉네임/채팅)
    function drawColorRow(g, font, cx, y, which, mx, my) {
      for (var i = 0; i < CHAT_COLORS.length; i++) {
        var bx = cx + 4 + i * 32
        var cur = which === 'title' ? targetTitleColor : (which === 'nick' ? targetNickColor : targetChatColor)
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
              if (wc === 'title') targetTitleColor = id
              else if (wc === 'nick') targetNickColor = id
              else targetChatColor = id
            }
          })(CHAT_COLORS[i].id, which)
        })
      }
    }

    mc.setScreen(openManageScreen())
  })

  // ═══════════════════════════════════════════════════════════════
  // 좌측 사이드 탭 (관리 화면)
  // ═══════════════════════════════════════════════════════════════
  function drawSideTab(g, font, x, y, w, h, label, itemId, selected, hovered) {
    var drew = txThree(g, selected ? 'tabOn' : 'tabOff', x, y, w, h, 14, 6)
    if (!drew) {
      vgrad(g, x, y, w, h, selected ? (0xFFF3E4CB | 0) : (0xFFAFA18A | 0), selected ? (0xFFDBC297 | 0) : (0xFF998B73 | 0))
      drawBorder(g, x, y, w, h, selected ? TH.brassHi : TH.brassDark, 1)
    }
    if (hovered && !selected) fillRect(g, x + 1, y + 1, w - 2, h - 2, (0x18FFFFFF | 0))
    try { var tabSt = displayStackOf(itemId); if (tabSt) g.renderItem(tabSt, x + Math.floor((w - 16) / 2), y + 3) } catch (e) { }
    drawCenterStr(g, font, fitText(font, label, w - 4), x + Math.floor(w / 2), y + h - 11, selected ? TH.ink : TH.creamDim, false)
    if (selected) fillRect(g, x + w - 3, y + 3, 2, h - 6, TH.brassHi)
  }
})()
