// kubejs/client_scripts/Life_Client_v11.js
// 생활 수첩 + 인벤토리 확장 창 + 왼쪽 황동 사이드 독 + 장신구(Curios) 칸 + 위치 공유 HUD
// 필요: kubejs/startup_scripts/Life_Shared_v1.js + kubejs/server_scripts/Life_Server_v2.js
//
// v11 — 판타지 RPG 톤 전면 개편 (상점 v21 · 프로필 v30 과 같은 재질)
//   · 짙은 호두나무 목재 + 황동 필리그리 + 양피지. 텍스처는 assets/kubejs/textures/gui/life_v11/
//     (frame.png · widgets.png · book.png · glyphs.png). 없거나 blit 이 실패하면 그 부분만
//     fill 그리기로 폴백한다 — 화면이 비거나 게임이 멈추지 않는다.
//   · 인벤토리: 바닐라 176x166 슬롯은 1px 도 가리지 않고 바깥 4면만 감싼다 (좌우 +12 · 위 +30 · 아래 +10).
//     머리띠 두 줄 — ① 이름 · 프로필 > ② 생활 Lv N · 보유 금액(동전 아이콘 + N원).
//   · 장신구 칸: 인벤토리 오른쪽에 장신구 전용 패널을 따로 둔다. Curios API 로 현재 장착된
//     장신구 슬롯/아이템을 읽어 표시하고, 누르면 Curios 장신구 화면을 연다. 모드가 없거나
//     장신구 아이템이 하나도 없어도 빈 칸이 예쁘게 그려지고 오류가 나지 않는다 (전부 try/catch).
//   · 생활 수첩: 가죽 표지 + 황동 모서리 + 펼친 양피지. 위 6장 카드 · 왼쪽 10단계 링과 다이얼 ·
//     오른쪽 팔 때 받는 값 / 지금 할 일 / 승급 순서 / 단계 보상. 오른쪽 위에 보유 금액.
//   · 배경: 창 바깥에 불투명 판을 깔지 않는다. 바닐라 인벤토리처럼 게임 화면이 비쳐 보인다.
//
// 유지되는 동작 (v1~v10 과 같다)
//   인벤토리 왼쪽 세로 탭 5개 — 캐릭터 · 생활 · 상점 · 지도 · 파티
//   캐릭터: 인벤토리 화면 그대로 / 생활: life:request_open / 상점: shop:refresh
//   지도: Xaero 월드맵 → FTB Chunks → 키바인딩 / 파티: FTB Teams GUI
//   위치 공유 HUD — /위치 켜기 로 켜면 파티가 아니어도 공유 중인 사람의 거리·방향이 보인다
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
  // Curios 는 없을 수 있다 — 항상 try/catch
  var CuriosScreenCls = null
  try { CuriosScreenCls = Java.loadClass('top.theillusivec4.curios.client.gui.CuriosScreen') } catch (eCur) {
    CuriosScreenCls = null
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

  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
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
  // 팔레트 — 짙은 호두나무 · 황동 · 양피지
  //   글자는 양피지 위에서 읽히도록 진한 잉크색을 쓴다
  // ══════════════════════════════════════════════
  var TH = {
    // 목재
    woodDk: (0xFF1E1108 | 0),
    wood: (0xFF3A2210 | 0),
    woodHi: (0xFF5A3A1E | 0),
    // 황동
    brass: (0xFFC9A24C | 0),
    brassHi: (0xFFF4DFA4 | 0),
    brassMd: (0xFFB8912F | 0),
    brassDk: (0xFF8A6A2C | 0),
    brassDeep: (0xFF3A2408 | 0),
    // 양피지
    paper: (0xFFF4E6C6 | 0),
    paperHi: (0xFFFBF0D6 | 0),
    paper2: (0xFFEFDFBC | 0),
    paperDk: (0xFFDCC79A | 0),
    paperEdge: (0xFFB08A46 | 0),
    // 글자
    ink: (0xFF2E2110 | 0),
    inkSoft: (0xFF4E3A1E | 0),
    inkFaint: (0xFF55401F | 0),
    inkGold: (0xFF5A3800 | 0),
    cream: (0xFFFFF4DC | 0),
    creamDim: (0xFFD9C49A | 0),
    gold: (0xFFD9B25E | 0),
    // 상태
    emerald: (0xFF2E8F62 | 0),
    emeraldHi: (0xFF9FE0B8 | 0),
    emeraldDk: (0xFF1B5A3D | 0),
    ruby: (0xFF9C2E2E | 0),
    rubyHi: (0xFFE39A8E | 0),
    // 반투명
    shade: (0x55000000 | 0),
    shade2: (0x38000000 | 0),
    glow: (0x40FFD166 | 0),
    hi: (0x40FFF6D8 | 0),
  }
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint

  var COL_UP = (0xFFB5730A | 0)
  var COL_DOWN = (0xFF1F6B45 | 0)

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/life_v11/
  //   · 키마다 따로 없어도 되는 구조 (없는 부품만 폴백)
  //   · blit 은 반드시 11인자 (x,y,w,h,u,v,sw,sh,texW,texH)
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    frame: 'kubejs:textures/gui/life_v11/frame.png',
    widgets: 'kubejs:textures/gui/life_v11/widgets.png',
    book: 'kubejs:textures/gui/life_v11/book.png',
    glyphs: 'kubejs:textures/gui/life_v11/glyphs.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    frame: [512, 512],
    widgets: [512, 512],
    book: [520, 302],
    glyphs: [256, 256],
    money: [32, 32]
  }

  // 9조각 판 · 스프라이트 (frame.png)
  //   9조각은 [x, y, w, h, 모서리c, 변e], 고정 크기는 [x, y, w, h]
  var REG = {
    panelHeavy: [0, 0, 32, 32, 10, 12],
    panelSoft: [40, 0, 24, 24, 8, 8],
    cardMini: [72, 0, 16, 16, 5, 6],
    // 확장 창 띠 — 좌우 캡 + 가운데 타일 (늘리지 않는다)
    winTopL: [0, 40, 14, 30],
    winTopMid: [14, 40, 24, 30],
    winTopR: [58, 40, 14, 30],
    winBotL: [0, 72, 14, 12],
    winBotMid: [14, 72, 24, 12],
    winBotR: [58, 72, 14, 12],
    sideL: [0, 86, 12, 24],
    sideR: [16, 86, 12, 24],
    ribbon: [0, 120, 72, 22, 16, 16],
    plate: [0, 146, 48, 18, 8, 8],
    paper: [0, 170, 96, 64],
    paper2: [100, 170, 64, 32],
    paper3: [170, 170, 48, 48],
    divider: [0, 236, 32, 10, 8, 8],
    dial: [150, 0, 128, 128],
    woodTile: [290, 0, 32, 32],
    corner: [290, 40, 28, 28],
    cardOff: [0, 258, 72, 44],
    cardOn: [74, 258, 72, 44],
    notice: [150, 258, 24, 24, 6, 8],
    jewel: [180, 258, 76, 146]
  }

  // 위젯 (widgets.png) — [x, y, w, h]
  var W = {
    btn_gold_normal: [0, 0, 18, 18], btn_gold_hover: [22, 0, 18, 18],
    btn_gold_pressed: [44, 0, 18, 18], btn_gold_selected: [66, 0, 18, 18], btn_gold_disabled: [88, 0, 18, 18],
    btn_bronze_normal: [0, 22, 18, 18], btn_bronze_hover: [22, 22, 18, 18],
    btn_bronze_pressed: [44, 22, 18, 18], btn_bronze_selected: [66, 22, 18, 18], btn_bronze_disabled: [88, 22, 18, 18],
    btn_dark_normal: [0, 44, 18, 18], btn_dark_hover: [22, 44, 18, 18],
    btn_dark_pressed: [44, 44, 18, 18], btn_dark_selected: [66, 44, 18, 18], btn_dark_disabled: [88, 44, 18, 18],
    slot_normal: [0, 70, 22, 22], slot_hover: [26, 70, 22, 22],
    slot_selected: [52, 70, 22, 22], slot_locked: [78, 70, 22, 22],
    tab_off: [0, 100, 100, 72], tab_on: [104, 100, 100, 72], tab_hover: [208, 100, 100, 72],
    barTrack: [0, 176, 12, 12], barGold: [0, 192, 12, 10], barGreen: [16, 192, 12, 10],
    barRed: [32, 192, 12, 10], barBlue: [48, 192, 12, 10],
    node_off: [0, 208, 26, 26], node_on: [30, 208, 26, 26], node_done: [60, 208, 26, 26],
    close0: [100, 208, 16, 16], close1: [120, 208, 16, 16],
    chip: [0, 240, 48, 18, 8], scrollTrack: [60, 240, 8, 24], scrollThumb: [72, 240, 8, 14],
    arrow: [90, 240, 12, 12], check: [106, 240, 12, 12], lock: [122, 240, 12, 12]
  }
  // 문양 (glyphs.png) — 48x48
  var G = {
    helmet: [0, 0, 48, 48], sprout: [51, 0, 48, 48], coinbag: [102, 0, 48, 48],
    map: [153, 0, 48, 48], party: [204, 0, 48, 48],
    necklace: [0, 51, 48, 48], ring: [51, 51, 48, 48], belt: [102, 51, 48, 48],
    charm: [153, 51, 48, 48], back: [204, 51, 48, 48],
    head: [0, 102, 48, 48], hands: [51, 102, 48, 48], feet: [102, 102, 48, 48],
    trinket: [153, 102, 48, 48], crest: [204, 102, 48, 48]
  }

  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) {
        TX.tried = false
        return
      }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e) {}
  }

  function txOn(key) {
    if (!TX.tried) txInit()
    return Boolean(TX.map[key])
  }

  // 11인자 blit — 목적 크기와 소스 사각형을 따로 준다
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
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 9조각 — 모서리 c, 변 e (소스 픽셀)
  function txNine(g, key, x, y, w, h, reg) {
    if (!reg) return false
    var bx = reg[0], by = reg[1], c = reg[4], e = reg[5]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    if (w < 2 * c + 1 || h < 2 * c + 1) {
      return txBlit(g, key, x, y, w, h, bx, by, 2 * c + e, 2 * c + e)
    }
    var mw = w - 2 * c, mh = h - 2 * c
    if (!txBlit(g, key, x, y, c, c, bx, by, c, c)) return false
    if (!txBlit(g, key, x + w - c, y, c, c, bx + c + e, by, c, c)) return false
    if (!txBlit(g, key, x, y + h - c, c, c, bx, by + c + e, c, c)) return false
    if (!txBlit(g, key, x + w - c, y + h - c, c, c, bx + c + e, by + c + e, c, c)) return false
    if (!txBlit(g, key, x + c, y, mw, c, bx + c, by, e, c)) return false
    if (!txBlit(g, key, x + c, y + h - c, mw, c, bx + c, by + c + e, e, c)) return false
    if (!txBlit(g, key, x, y + c, c, mh, bx, by + c, c, e)) return false
    if (!txBlit(g, key, x + w - c, y + c, c, mh, bx + c + e, by + c, c, e)) return false
    if (!txBlit(g, key, x + c, y + c, mw, mh, bx + c, by + c, e, e)) return false
    return true
  }

  // 가로 3조각 (좌우 캡 고정 · 가운데 늘림)
  function txThree(g, key, x, y, w, h, reg) {
    if (!reg) return false
    var bx = reg[0], by = reg[1], bw = reg[2], bh = reg[3], cap = reg[4]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    if (w < 2 * cap + 1) return txBlit(g, key, x, y, w, h, bx, by, bw, bh)
    if (!txBlit(g, key, x, y, cap, h, bx, by, cap, bh)) return false
    if (!txBlit(g, key, x + w - cap, y, cap, h, bx + bw - cap, by, cap, bh)) return false
    if (!txBlit(g, key, x + cap, y, w - 2 * cap, h, bx + cap, by, bw - 2 * cap, bh)) return false
    return true
  }

  // 1:1 타일 (늘리지 않는다)
  function txTile(g, key, x, y, w, h, reg) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], tw = reg[2], th = reg[3]
    var yy = 0
    while (yy < h) {
      var ch = Math.min(th, h - yy)
      var xx = 0
      while (xx < w) {
        var cw = Math.min(tw, w - xx)
        if (!txBlit(g, key, x + xx, y + yy, cw, ch, sx, sy, cw, ch)) return false
        xx += cw
      }
      yy += ch
    }
    return true
  }

  // 고정 크기 스프라이트 (탭·노드·문양)
  function txSprite(g, key, reg, x, y, w, h) {
    if (!reg) return false
    return txBlit(g, key, x, y, w, h, reg[0], reg[1], reg[2], reg[3])
  }

  // ══════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 w/h 를 넘기면 뒤집힌다. 항상 fillRect 로.
  // ══════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topCol)
  }

  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function fillCircle(g, cx, cy, r, col, step) {
    var st = step || 1
    if (r <= 0) return
    for (var dy = -r; dy <= r; dy += st) {
      var dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
      fillRect(g, cx - dx, cy + dy, dx * 2 + 1, st, col)
    }
  }

  function drawLine(g, x1, y1, x2, y2, col, thick) {
    var t = thick || 2
    var dx = x2 - x1
    var dy = y2 - y1
    var steps = Math.max(Math.abs(dx), Math.abs(dy))
    if (steps < 1) {
      fillRect(g, x1, y1, t, t, col)
      return
    }
    for (var s = 0; s <= steps; s += 2) {
      var x = Math.round(x1 + dx * s / steps)
      var y = Math.round(y1 + dy * s / steps)
      fillRect(g, x, y, t, t, col)
    }
  }

  // 황동 리벳
  function drawRivet(g, cx, cy, r) {
    var rr = r || 2
    fillCircle(g, cx, cy, rr + 1, (0x60120B05 | 0), 1)
    fillCircle(g, cx, cy, rr, TH.brassMd, 1)
    fillRect(g, cx - rr + 1, cy - rr + 1, 1, 1, (0xE0FFF6D8 | 0))
  }

  // ══════════════════════════════════════════════
  // 글자 — Rhino 에서 6인자 drawString 은 int/float 오버로드가 겹쳐 터진다. 시그니처를 명시한다.
  // ══════════════════════════════════════════════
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
    } catch (e1) {}
    try {
      g.drawString(font, s, x0, y0, c, sh)
      return
    } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, cx - font.width(s) / 2, y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, right - font.width(s), y, color, shadow)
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
    if (!st) return false
    try { g.renderItem(st, Math.round(x), Math.round(y)); return true } catch (e) {}
    return false
  }

  function drawStackAt(g, stack, x, y) {
    if (!stack) return false
    try {
      if (typeof stack.isEmpty === 'function' && stack.isEmpty()) return false
    } catch (e0) {}
    try { g.renderItem(stack, Math.round(x), Math.round(y)); return true } catch (e) {}
    return false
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
    } catch (e) {}
  }

  function drawTextScaled(g, font, text, x, y, scale, color) {
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, text, 0, 0, color, false)
      g.pose().popPose()
    } catch (e) {}
  }

  // ══════════════════════════════════════════════
  // 공용 부품
  // ══════════════════════════════════════════════
  // 9조각 목재 판 — 텍스처가 없으면 fill 로 같은 모양을 그린다
  function drawPanel(g, x, y, w, h, heavy) {
    var reg = heavy ? REG.panelHeavy : REG.panelSoft
    fillRect(g, x + 2, y + 3, w, h, (0x50000000 | 0))
    if (txNine(g, 'frame', x, y, w, h, reg)) {
      var c = reg[4]
      // 판 안쪽 나뭇결 (늘어난 가운데가 밋밋하지 않게 타일로 채운다)
      if (w > 2 * c + 8 && h > 2 * c + 8) {
        try { txTile(g, 'frame', x + c, y + c, w - 2 * c, h - 2 * c, REG.woodTile) } catch (eT) {}
      }
      return
    }
    vgrad(g, x, y, w, h, (0xFF4A2E16 | 0), (0xFF2A1808 | 0))
    boxBorder(g, x, y, w, h, TH.brassDeep)
    boxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brassMd)
    boxBorder(g, x + 2, y + 2, w - 4, h - 4, TH.brassHi)
    boxBorder(g, x + 3, y + 3, w - 6, h - 6, TH.brassDk)
    boxBorder(g, x + 4, y + 4, w - 8, h - 8, (0x80120B05 | 0))
    drawRivet(g, x + 6, y + 6, 1)
    drawRivet(g, x + w - 7, y + 6, 1)
    drawRivet(g, x + 6, y + h - 7, 1)
    drawRivet(g, x + w - 7, y + h - 7, 1)
  }

  // 양피지 판 (카드·툴팁·안내 상자)
  function drawPaper(g, x, y, w, h, fillHi, fillLo) {
    if (txTile(g, 'frame', x, y, w, h, REG.paper)) return true
    vgrad(g, x, y, w, h, fillHi === undefined ? TH.paperHi : fillHi,
      fillLo === undefined ? TH.paper2 : fillLo)
    return false
  }

  // 리본 (제목 명판) — 고정 텍스처 + 글자
  function drawRibbon(g, x, y, w) {
    var ww = Math.max(28, Math.round(w))
    if (txThree(g, 'frame', x, y, ww, 20, REG.ribbon)) return true
    vgrad(g, x, y, ww, 20, (0xFFF6E3AE | 0), (0xFF9A7326 | 0))
    boxBorder(g, x, y, ww, 20, TH.brassDeep)
    fillRect(g, x + 2, y + 1, ww - 4, 1, (0xC0FFF8DC | 0))
    return false
  }

  // 구분선 — 가는 황동 선 + 가운데 다이아몬드 (텍스처를 늘리면 뭉개져서 직접 그린다)
  function drawDivider(g, x, y, w) {
    fillRect(g, x, y, w, 1, (0xFF8A6A2C | 0))
    fillRect(g, x, y + 1, w, 1, (0x50FFF8DC | 0))
    var cx = Math.round(x + w / 2)
    fillRect(g, cx - 2, y - 1, 5, 3, (0xFFC9A24C | 0))
    fillRect(g, cx - 1, y - 2, 3, 5, (0xFFC9A24C | 0))
    fillRect(g, cx - 1, y, 3, 1, (0xFFF4DFA4 | 0))
  }

  // 버튼
  function drawButton(g, font, x, y, w, h, label, tone, hovered, active) {
    var t = tone || 'bronze'
    if (!active) t = 'dark'
    var nm = 'btn_' + t + '_' + (!active ? 'disabled' : (hovered ? 'hover' : 'normal'))
    var reg = W[nm]
    var ok = false
    if (reg) ok = txNine(g, 'widgets', x, y, w, h, [reg[0], reg[1], reg[2], reg[3], 4, 6])
    if (!ok) {
      var top = t === 'gold' ? (0xFFEFC257 | 0) : (t === 'bronze' ? (0xFF7A5A32 | 0) : (0xFF3A2814 | 0))
      var bot = t === 'gold' ? (0xFFA9761C | 0) : (t === 'bronze' ? (0xFF3A2614 | 0) : (0xFF1A1109 | 0))
      vgrad(g, x, y, w, h, hovered ? (top | 0) : top, bot)
      boxBorder(g, x, y, w, h, TH.brassDeep)
      boxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brassMd)
      fillRect(g, x + 2, y + 1, w - 4, 1, (0x80FFF8DC | 0))
    }
    var tx = t === 'gold' ? (0xFF3A2A10 | 0) : TH.cream
    if (!active) tx = TH.creamDim
    drawCenterStr(g, font, fitText(font, label, w - 6), x + w / 2, y + Math.floor((h - 8) / 2), tx, false)
  }

  // 슬롯 한 칸
  function drawSlot(g, x, y, w, h, state) {
    var st = state || 'normal'
    var reg = W['slot_' + st] || W.slot_normal
    return txNine(g, 'widgets', x, y, w, h, [reg[0], reg[1], reg[2], reg[3], 6, 10])
  }

  // 게이지 바 (kind: gold / green / red)
  function drawBar(g, x, y, w, h, pct, kind) {
    var p = clampNum(pct, 0, 100)
    if (w <= 0 || h <= 0) return
    if (!txThree(g, 'widgets', x, y, w, h, [W.barTrack[0], W.barTrack[1], W.barTrack[2], W.barTrack[3], 4])) {
      fillRect(g, x, y, w, h, (0xFF241608 | 0))
      boxBorder(g, x, y, w, h, TH.brassDeep)
    }
    var fw = Math.floor((w - 2) * p / 100)
    if (fw <= 0) return
    var reg = kind === 'green' ? W.barGreen : (kind === 'red' ? W.barRed : W.barGold)
    if (!txThree(g, 'widgets', x + 1, y + 1, fw, h - 2, [reg[0], reg[1], reg[2], reg[3], 4])) {
      var col = kind === 'green' ? TH.emerald : (kind === 'red' ? TH.ruby : (0xFFD9A93C | 0))
      fillRect(g, x + 1, y + 1, fw, h - 2, col)
    }
  }

  // 작은 알약 명판 (금액·배지)
  function drawChip(g, font, x, y, w, h, text, textCol) {
    if (!txThree(g, 'widgets', x, y, w, h, W.chip)) {
      vgrad(g, x, y, w, h, (0xFFF3E2B8 | 0), (0xFFC9A96A | 0))
      boxBorder(g, x, y, w, h, TH.brassDeep)
    }
    if (text) drawCenterStr(g, font, fitText(font, text, w - 6), x + w / 2, y + Math.floor((h - 8) / 2),
      textCol === undefined ? TH.ink : textCol, false)
  }

  function drawCloseButton(g, font, x, y, hovered) {
    var reg = hovered ? W.close1 : W.close0
    if (!txSprite(g, 'widgets', reg, x, y, 13, 13)) {
      vgrad(g, x, y, 13, 13, hovered ? (0xFFC0392B | 0) : (0xFF4A2E18 | 0), (0xFF241206 | 0))
      boxBorder(g, x, y, 13, 13, TH.brassDeep)
      boxBorder(g, x + 1, y + 1, 11, 11, TH.brassMd)
      drawStr(g, font, 'x', x + 4, y + 3, hovered ? TH.cream : TH.creamDim, false)
    }
  }

  // 툴팁 (양피지 + 황동 테)
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = font.width(String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 12
    var boxH = lines.length * 9 + 8
    var tx = mx + 10
    var ty = my - 8
    if (tx + boxW > sw - 4) tx = mx - boxW - 10
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 6
    if (ty < 4) ty = 4
    fillRect(g, tx + 2, ty + 3, boxW, boxH, (0x60000000 | 0))
    if (!txNine(g, 'frame', tx, ty, boxW, boxH, REG.panelSoft)) {
      vgrad(g, tx, ty, boxW, boxH, (0xFFFBF0D6 | 0), (0xFFE7D4AC | 0))
      boxBorder(g, tx, ty, boxW, boxH, TH.brassDeep)
      boxBorder(g, tx + 1, ty + 1, boxW - 2, boxH - 2, TH.brassMd)
    }
    try { txTile(g, 'frame', tx + 8, ty + 8, boxW - 16, boxH - 16, REG.paper) } catch (eP) {}
    for (var j = 0; j < lines.length; j++) {
      drawStr(g, font, String(lines[j].text), tx + 6, ty + 5 + j * 9, (lines[j].color | 0), false)
    }
  }

  // ══════════════════════════════════════════════
  // 보유 금액 — 서버(life:bar_info / life:open)가 보내 준 Numismatics 잔액
  // ══════════════════════════════════════════════
  var money = { value: 0, known: false, at: 0 }
  var moneyAskAt = 0

  function setMoney(raw) {
    var n = Number(raw)
    if (isNaN(n) || n < 0) {
      money.known = false
      return
    }
    money.value = Math.floor(n)
    money.known = true
    money.at = Date.now()
  }

  function moneyText() {
    if (!money.known) return '확인 중'
    return S.fmt(money.value) + '원'
  }

  // 동전 아이콘 + 금액 (오른쪽 정렬)
  function drawMoneyPlate(g, font, right, y, h) {
    var text = moneyText()
    var tw = font.width(text)
    var icon = 10
    var w = tw + icon + 12
    var x = right - w
    if (!txThree(g, 'widgets', x, y, w, h, W.chip)) {
      vgrad(g, x, y, w, h, (0xFFF3E2B8 | 0), (0xFFC9A96A | 0))
      boxBorder(g, x, y, w, h, TH.brassDeep)
    }
    var iy = y + Math.floor((h - icon) / 2)
    if (!txBlit(g, 'money', x + 5, iy, icon, icon, 0, 0, TEX_SIZE.money[0], TEX_SIZE.money[1])) {
      fillCircle(g, x + 10, iy + 5, 4, TH.brassMd, 1)
      fillCircle(g, x + 10, iy + 5, 3, TH.gold, 1)
    }
    drawStr(g, font, text, x + icon + 8, y + Math.floor((h - 8) / 2), TH.ink, false)
    return w
  }

  // ══════════════════════════════════════════════
  // 장신구 (Curios) — 모드가 없어도 안전하게
  //   · CuriosApi.getCuriosInventory(player) → LazyOptional<ICuriosItemHandler>
  //   · handler.getCurios() → Map<슬롯이름, ICurioStacksHandler>
  //   · stacksHandler.getStacks().getSlots() / getStackInSlot(i)
  //   전부 리플렉션 + try/catch 로 감싼다. 하나라도 실패하면 빈 칸으로 그린다.
  // ══════════════════════════════════════════════
  var CUR = {
    tried: false, tries: 0, api: null, ok: false,
    slots: [], at: 0, fail: 0, err: ''
  }

  var CURIO_ORDER = ['necklace', 'ring', 'belt', 'charm', 'back', 'head', 'hands', 'feet', 'curio']
  var CURIO_NAME = {
    necklace: '목걸이', ring: '반지', belt: '허리띠', charm: '부적', back: '등',
    head: '머리', hands: '손', feet: '발', curio: '장신구'
  }
  var CURIO_GLYPH = {
    necklace: 'necklace', ring: 'ring', belt: 'belt', charm: 'charm', back: 'back',
    head: 'head', hands: 'hands', feet: 'feet', curio: 'trinket', trinket: 'trinket',
    bracelet: 'hands', 'body': 'back', 'token': 'charm'
  }

  function curioGlyph(type) {
    var key = String(type || '').toLowerCase()
    return CURIO_GLYPH[key] || 'trinket'
  }

  function curioLabel(type) {
    var key = String(type || '').toLowerCase()
    return CURIO_NAME[key] || key
  }

  function curioLoad() {
    if (CUR.tried) return CUR.ok
    CUR.tried = true
    try {
      CUR.api = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
      CUR.ok = !!CUR.api
    } catch (e) {
      CUR.api = null
      CUR.ok = false
      CUR.err = String(e)
    }
    // 모드 클래스가 스크립트보다 늦게 준비될 수 있다 — 몇 번만 다시 본다
    if (!CUR.ok) {
      CUR.tries++
      if (CUR.tries < 5) CUR.tried = false
    }
    return CUR.ok
  }

  // LazyOptional → 실제 handler (1.21 은 Optional/LazyOptional 두 갈래)
  function curioHandler(player) {
    if (!curioLoad()) return null
    var lazy = null
    try { lazy = CUR.api.getCuriosInventory(player) } catch (e1) {
      CUR.fail++
      return null
    }
    if (!lazy) return null
    var h = null
    try { h = lazy.resolve().orElse(null) } catch (e2) {}
    if (!h) { try { h = lazy.orElse(null) } catch (e3) {} }
    if (!h) { try { h = lazy.get() } catch (e4) {} }
    return h || null
  }

  function refreshCurios(force) {
    var now = Date.now()
    if (!force && (now - CUR.at) < 900) return CUR.slots
    CUR.at = now
    if (!curioLoad()) {
      CUR.slots = []
      return CUR.slots
    }
    var player = null
    try { player = mc.player } catch (e0) {}
    if (!player) return CUR.slots
    var handler = curioHandler(player)
    if (!handler) return CUR.slots
    var out = []
    try {
      var map = handler.getCurios()
      if (!map) return CUR.slots
      var it = null
      try { it = map.entrySet().iterator() } catch (e1) { it = null }
      if (it) {
        while (it.hasNext()) {
          var entry = it.next()
          var type = ''
          var sh = null
          try { type = String(entry.getKey()) } catch (e2) { type = '' }
          try { sh = entry.getValue() } catch (e3) { sh = null }
          if (!sh) continue
          var stacks = null
          try { stacks = sh.getStacks() } catch (e4) { stacks = null }
          if (!stacks) continue
          var n = 0
          try { n = Number(stacks.getSlots()) } catch (e5) { n = 0 }
          if (!(n > 0)) continue
          for (var i = 0; i < n; i++) {
            var st = null
            try { st = stacks.getStackInSlot(i) } catch (e6) { st = null }
            var empty = true
            try { empty = !st || (typeof st.isEmpty === 'function' ? st.isEmpty() : false) } catch (e7) { empty = true }
            out.push({ type: type, idx: i, stack: empty ? null : st })
          }
        }
      }
    } catch (eMap) {
      CUR.fail++
    }
    // 슬롯 이름 순서를 보기 좋게 정렬 (목걸이 → 반지 → 허리띠 → …)
    out.sort(function (a, b) {
      var ia = CURIO_ORDER.indexOf(a.type)
      var ib = CURIO_ORDER.indexOf(b.type)
      if (ia < 0) ia = 90
      if (ib < 0) ib = 90
      if (ia !== ib) return ia - ib
      if (a.type !== b.type) return a.type < b.type ? -1 : 1
      return a.idx - b.idx
    })
    CUR.slots = out
    return out
  }

  // Curios 화면 열기 — 키바인딩('curios')을 누르는 방식이 가장 안전하다
  function openCuriosScreen() {
    if (!curioLoad()) {
      chat('[장신구] Curios API 모드가 없습니다. mods 폴더에 curios 를 넣어 주세요.')
      return false
    }
    try { mc.setScreen(null) } catch (e0) {}
    if (pressKeyByName(['curios'])) return true
    if (pressKeyByName(['curio'])) return true
    chat('[장신구] 장신구 화면을 열지 못했습니다. Curios 단축키(기본 C)를 확인해 주세요.')
    return false
  }

  // 클릭 콜백 (Rhino: for/if 안에서 함수 표현식을 즉시 호출하면 ASI 에 걸린다 — 밖에 둔다)
  var curioOpenClick = function () { openCuriosScreen() }
  var profileClick = function () { openProfile() }

  function makeTabClick(id) {
    return function () { tapTab(id) }
  }

  // 장신구 패널 — 오른쪽(자리가 없으면 아래/위)에 놓는다. 크기는 76x146 고정.
  var JW = 76
  var JH = 146
  var JCOLS = 2
  var JROWS = 4
  var JCELL = 22
  var JCELLS = 8

  function jewelLayout(f, geo, dockRight) {
    var x = f.x + f.w + 6
    var y = f.y + 6
    if (!dockRight && x + JW <= geo.sw - 2 && y + JH <= geo.sh - 2) {
      return { x: x, y: y, w: JW, h: JH, visible: true, side: 'right' }
    }
    // 아래
    if (f.y + f.h + 6 + JH <= geo.sh - 2) {
      return { x: f.x + Math.round((f.w - JW) / 2), y: f.y + f.h + 6, w: JW, h: JH, visible: true, side: 'below' }
    }
    // 위
    if (f.y - 6 - JH >= 2) {
      return { x: f.x + Math.round((f.w - JW) / 2), y: f.y - 6 - JH, w: JW, h: JH, visible: true, side: 'above' }
    }
    return { x: 0, y: 0, w: JW, h: JH, visible: false, side: 'none' }
  }

  // 칸 위치 (텍스처에 파인 홈과 같은 좌표)
  function jewelCellX(jl, col) { return jl.x + 10 + col * 34 }
  function jewelCellY(jl, row) { return jl.y + 28 + row * 26 }

  function drawJewelPanel(g, font, jl, mx, my, areas) {
    if (!jl || !jl.visible) return
    // 패널 (나뭇결 · 황동 테 · 8칸 홈이 텍스처에 들어 있다)
    if (!txSprite(g, 'frame', REG.jewel, jl.x, jl.y, jl.w, jl.h)) {
      drawPanel(g, jl.x, jl.y, jl.w, jl.h, false)
      for (var r0 = 0; r0 < JROWS; r0++) {
        for (var c0 = 0; c0 < JCOLS; c0++) {
          drawSlot(g, jewelCellX(jl, c0), jewelCellY(jl, r0), JCELL, JCELL, 'normal')
        }
      }
    }

    // 머리 — 문장 + 이름
    txSprite(g, 'glyphs', G.crest, jl.x + 6, jl.y + 4, 12, 12)
    drawStr(g, font, '장신구', jl.x + 21, jl.y + 6, TH.cream, false)

    refreshCurios(false)
    var slots = CUR.slots
    var list = []
    var i
    if (slots.length > 0) {
      for (i = 0; i < slots.length && i < JCELLS; i++) list.push(slots[i])
    } else {
      // Curios 슬롯이 없어도(모드 미설치·빈 상태) 보기 좋게 — 기본 6칸
      var placeholder = ['necklace', 'ring', 'ring', 'belt', 'charm', 'trinket']
      for (i = 0; i < placeholder.length; i++) list.push({ type: placeholder[i], idx: i, stack: null, ghost: true })
    }

    for (i = 0; i < list.length; i++) {
      var col = i % JCOLS
      var row = Math.floor(i / JCOLS)
      var sx = jewelCellX(jl, col)
      var sy = jewelCellY(jl, row)
      var hov = hit(mx, my, sx, sy, JCELL, JCELL)
      var item = list[i]
      var has = !!item.stack
      if (has) {
        drawStackAt(g, item.stack, sx + 3, sy + 3)
      } else {
        var gl = G[curioGlyph(item.type)] || G.trinket
        try { txSprite(g, 'glyphs', gl, sx + 4, sy + 4, 14, 14) } catch (eG) {}
      }
      // 마우스가 올라간 칸 — 황동 테 강조
      if (hov) {
        boxBorder(g, sx - 1, sy - 1, JCELL + 2, JCELL + 2, TH.brassHi)
        fillRect(g, sx, sy, JCELL, 1, (0x60FFF8E0 | 0))
      }
      if (areas) {
        areas.push({ x: sx, y: sy, w: JCELL, h: JCELL, fn: curioOpenClick, tip: item })
      }
    }

    // 아래 — 장착 수 / 안내
    var equipped = 0
    for (i = 0; i < slots.length; i++) if (slots[i].stack) equipped++
    var foot = slots.length > 0 ? (equipped + ' / ' + slots.length) : '비어 있음'
    drawStr(g, font, foot, jl.x + 7, jl.y + JH - 13, TH.creamDim, false)
    drawStr(g, font, '>', jl.x + JW - 13, jl.y + JH - 13, TH.gold, false)
  }

  // 툴팁용 — 마우스가 올라간 장신구 칸
  function jewelHovered(areas, mx, my) {
    if (!areas) return null
    for (var i = 0; i < areas.length; i++) {
      var a = areas[i]
      if (a.tip && hit(mx, my, a.x, a.y, a.w, a.h)) return a.tip
    }
    return null
  }

  // ══════════════════════════════════════════════
  // 사이드 독 (5탭)
  // ══════════════════════════════════════════════
  var TABS = [
    { id: 'character', label: '캐릭터', glyph: 'helmet' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'map', label: '지도', glyph: 'map' },
    { id: 'party', label: '파티', glyph: 'party' }
  ]
  var TAB_W = 50
  var TAB_H = 36
  var TAB_STEP = 36
  var TAB_TOTAL = TABS.length * TAB_STEP

  function drawSideTab(g, font, x, y, w, h, tab, sel, hov) {
    var reg = sel ? W.tab_on : (hov ? W.tab_hover : W.tab_off)
    var ok = txSprite(g, 'widgets', reg, x, y, w, h)
    if (!ok) {
      vgrad(g, x, y, w, h, sel ? (0xFF6A4524 | 0) : (0xFF452C16 | 0), sel ? (0xFF3A2210 | 0) : (0xFF221207 | 0))
      boxBorder(g, x, y, w, h, TH.brassDeep)
      boxBorder(g, x + 1, y + 1, w - 2, h - 2, sel ? TH.brassHi : TH.brassDk)
      fillRect(g, x + 2, y + 1, w - 4, 1, (0x60FFF6D8 | 0))
      drawRivet(g, x + 4, y + 9, 1)
      drawRivet(g, x + 4, y + h - 10, 1)
    }
    // 아이콘 — 황동 부조 문양
    var gl = G[tab.glyph]
    var iw = 15
    var ix = x + Math.round((w - iw) / 2) - 1
    var iy = y + 4
    if (!txSprite(g, 'glyphs', gl, ix, iy, iw, iw)) {
      fillCircle(g, ix + 7, iy + 7, 6, sel ? TH.brassHi : TH.brassDk, 1)
    }
    // 이름
    var label = tab.label
    drawStr(g, font, label, x + Math.round((w - font.width(label)) / 2) + 1, y + 23,
      sel ? TH.cream : (hov ? TH.creamDim : (0xFFB7A07A | 0)), false)
    // 선택된 탭 — 왼쪽에 황동 띠
    if (sel) {
      fillRect(g, x + 1, y + 3, 2, h - 6, TH.brassHi)
      fillRect(g, x, y + 3, 1, h - 6, TH.brassDeep)
    }
  }

  function drawTabStrip(g, font, x, y, activeId, mx, my, areas, dir) {
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i]
      var tx = dir === 'left' ? x : x
      var ty = y + i * TAB_STEP
      var sel = (t.id === activeId)
      var hov = hit(mx, my, tx, ty, TAB_W, TAB_H)
      drawSideTab(g, font, tx, ty, TAB_W, TAB_H, t, sel, hov)
      if (areas && !sel) {
        areas.push({ x: tx, y: ty, w: TAB_W, h: TAB_H, fn: makeTabClick(t.id) })
      }
    }
  }

  // ══════════════════════════════════════════════
  // 화면 전환 (v10 과 동일)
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

  function openMapTab() {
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
    try {
      var LMS = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.LargeMapScreen')
      if (LMS.openMap()) return true
    } catch (e2) {}
    try { mc.setScreen(null) } catch (e3) {}
    if (pressKeyByName(['xaero', 'map'])) return true
    if (pressKeyByName(['xaeroworldmap'])) return true
    if (pressKeyByName(['xaero', 'waypoint'])) return true
    if (pressKeyByName(['xaero', 'enlarge'])) return true
    if (pressKeyByName(['ftbchunks', 'map'])) return true
    chat('[지도] 지도 화면을 열지 못했습니다. Xaero 지도/미니맵 모드의 단축키(M 등)를 확인해 주세요.')
    return false
  }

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
  // 화면 판별
  // ══════════════════════════════════════════════
  var loggedInitOnce = false
  var loggedRenderOnce = false
  var loggedScreens = {}

  function screenClassName(scr) {
    if (!scr) return ''
    try { return String(scr.getClass().getName()) } catch (e) {}
    try { return String(scr) } catch (e2) {}
    return ''
  }

  function isCuriosScreen(scr) {
    if (!scr) return false
    try { if (CuriosScreenCls && (scr instanceof CuriosScreenCls)) return true } catch (e1) {}
    return screenClassName(scr).indexOf('CuriosScreen') >= 0
  }

  function isInventoryScreen(scr) {
    if (!scr) return false
    try { if (McInventoryScreen && (scr instanceof McInventoryScreen)) return true } catch (e1) {}
    if (isCuriosScreen(scr)) return true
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

  function playerName() {
    try { return String(mc.player.getName().getString()) } catch (e) {}
    try { return String(mc.player.username) } catch (e2) {}
    return ''
  }

  // ══════════════════════════════════════════════
  // 인벤토리 확장 창 — 바닐라 176x166 바깥 4면만
  //   좌우 +12 · 위 +30 · 아래 +10 → 창 200 x 206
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

  // 가로 띠 타일 (가운데를 24px 조각으로 이어 붙인다 — 늘어남 없음)
  function tileH(g, key, regMid, x, y, w, h) {
    if (!regMid) return false
    var tw = regMid[2]
    var xx = 0
    while (xx < w) {
      var cw = Math.min(tw, w - xx)
      if (!txBlit(g, key, x + xx, y, cw, h, regMid[0], regMid[1], cw, regMid[3])) return false
      xx += cw
    }
    return true
  }

  function tileV(g, key, regTile, x, y, w, h) {
    if (!regTile) return false
    var th = regTile[3]
    var yy = 0
    while (yy < h) {
      var ch = Math.min(th, h - yy)
      if (!txBlit(g, key, x, y + yy, w, ch, regTile[0], regTile[1], w, ch)) return false
      yy += ch
    }
    return true
  }

  // 창 띠 — 캡(끝 장식) + 가운데 타일. 텍스처가 없으면 목재 판으로 폴백
  function drawInvBands(g, f) {
    var cap = 14
    var okTop = false
    if (f.w >= 2 * cap + 8) {
      okTop = txSprite(g, 'frame', REG.winTopL, f.x, f.y, cap, INV_TOP) &&
              txSprite(g, 'frame', REG.winTopR, f.x + f.w - cap, f.y, cap, INV_TOP) &&
              tileH(g, 'frame', REG.winTopMid, f.x + cap, f.y, f.w - 2 * cap, INV_TOP)
    }
    if (!okTop) {
      vgrad(g, f.x, f.y, f.w, INV_TOP, (0xFF4A2E16 | 0), (0xFF2A1808 | 0))
      boxBorder(g, f.x, f.y, f.w, INV_TOP, TH.brassDeep)
      fillRect(g, f.x + 1, f.y + 1, f.w - 2, 1, TH.brassHi)
      fillRect(g, f.x, f.y + INV_TOP - 3, f.w, 1, TH.brassMd)
      fillRect(g, f.x, f.y + INV_TOP - 2, f.w, 2, TH.brassDeep)
    }
    var okBot = false
    if (f.w >= 2 * cap + 8) {
      okBot = txSprite(g, 'frame', REG.winBotL, f.x, f.y + f.h - INV_BOT, cap, INV_BOT) &&
              txSprite(g, 'frame', REG.winBotR, f.x + f.w - cap, f.y + f.h - INV_BOT, cap, INV_BOT) &&
              tileH(g, 'frame', REG.winBotMid, f.x + cap, f.y + f.h - INV_BOT, f.w - 2 * cap, INV_BOT)
    }
    if (!okBot) {
      vgrad(g, f.x, f.y + f.h - INV_BOT, f.w, INV_BOT, (0xFF3A2210 | 0), (0xFF1E1108 | 0))
      boxBorder(g, f.x, f.y + f.h - INV_BOT, f.w, INV_BOT, TH.brassDeep)
      fillRect(g, f.x + 1, f.y + f.h - INV_BOT + 1, f.w - 2, 1, TH.brassMd)
    }
    var sy = f.y + INV_TOP
    var sh = f.h - INV_TOP - INV_BOT
    var okL = tileV(g, 'frame', REG.sideL, f.x, sy, INV_SIDE, sh)
    if (!okL) {
      vgrad(g, f.x, sy, INV_SIDE, sh, (0xFF4A2E16 | 0), (0xFF2A1808 | 0))
      boxBorder(g, f.x, sy, INV_SIDE, sh, TH.brassDeep)
      fillRect(g, f.x + 1, sy, 1, sh, TH.brassHi)
      fillRect(g, f.x + INV_SIDE - 1, sy, 1, sh, TH.brassMd)
    }
    var okR = tileV(g, 'frame', REG.sideR, f.x + f.w - INV_SIDE, sy, INV_SIDE, sh)
    if (!okR) {
      vgrad(g, f.x + f.w - INV_SIDE, sy, INV_SIDE, sh, (0xFF4A2E16 | 0), (0xFF2A1808 | 0))
      boxBorder(g, f.x + f.w - INV_SIDE, sy, INV_SIDE, sh, TH.brassDeep)
      fillRect(g, f.x + f.w - INV_SIDE + 1, sy, 1, sh, TH.brassMd)
      fillRect(g, f.x + f.w - 2, sy, 1, sh, TH.brassHi)
    }
    // 그림자는 창 바깥에만 (바닐라 슬롯판을 덮으면 판이 어두워진다)
    fillRect(g, f.x - 2, f.y + 2, 2, f.h - 2, (0x30000000 | 0))
    fillRect(g, f.x + f.w, f.y + 2, 2, f.h - 2, (0x30000000 | 0))
    fillRect(g, f.x - 2, f.y + f.h, f.w + 4, 3, (0x40000000 | 0))
  }

  // 머리띠 두 줄 — ① 이름 · 프로필 > ② 생활 Lv · 보유 금액
  function drawInvHeader(g, font, f, hov) {
    var total = barInfo ? (Number(barInfo.total) || 0) : 0
    var x = f.x + 10
    var name = fitText(font, playerName(), 96)
    drawStr(g, font, name, x, f.y + 6, TH.cream, false)
    var right = '프로필 >'
    var rx = f.x + f.w - 8 - font.width(right)
    drawStr(g, font, right, rx, f.y + 6, hov ? TH.gold : TH.creamDim, false)
    // 잎 장식
    txSprite(g, 'glyphs', G.sprout, rx - 17, f.y + 4, 12, 12)

    // 둘째 줄
    var lv = '생활 Lv ' + total
    drawStr(g, font, lv, x, f.y + 17, TH.gold, false)
    drawMoneyPlate(g, font, f.x + f.w - 8, f.y + 15, 13)
  }

  function invDockX(f, geo) {
    var x = f.x - TAB_W
    if (x >= 2) return { x: x, right: false }
    var x2 = f.x + f.w
    if (x2 + TAB_W <= geo.sw - 2) return { x: x2, right: true }
    return { x: Math.max(2, geo.sw - TAB_W - 2), right: true }
  }

  function drawInventoryOverlay(g, scr, mx, my, areas) {
    var font = mc.font
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    drawInvBands(g, f)
    drawInvHeader(g, font, f, hit(mx, my, f.x, f.y, f.w, INV_TOP))

    var dock = invDockX(f, geo)
    var dy = f.y + 6
    if (dy + TAB_TOTAL > geo.sh - 2) dy = Math.max(2, geo.sh - 2 - TAB_TOTAL)
    drawTabStrip(g, font, dock.x, dy, 'character', mx, my, areas, dock.right ? 'right' : 'left')

    // 장신구 패널 — Curios 자체 화면에서는 그 화면이 자기 칸을 그리므로 숨긴다
    if (!isCuriosScreen(scr)) {
      var jl = jewelLayout(f, geo, dock.right)
      var jAreas = []
      drawJewelPanel(g, font, jl, mx, my, jAreas)
      if (areas && areas.length === 0) {
        for (var ka = 0; ka < jAreas.length; ka++) areas.push(jAreas[ka])
      }
      if (areas) {
        areas.push({ x: f.x + Math.round(f.w / 2), y: f.y, w: Math.round(f.w / 2), h: INV_TOP, fn: profileClick })
      }
      var tip = jewelHovered(jAreas, mx, my)
      if (tip) {
        var lines = []
        lines.push({ text: curioLabel(tip.type) + (tip.idx > 0 ? ' ' + (tip.idx + 1) : ''), color: TH.inkGold })
        if (tip.stack) {
          var nm = ''
          try { nm = String(tip.stack.getHoverName().getString()) } catch (eN) { nm = '' }
          if (nm) lines.push({ text: fitText(font, nm, 150), color: TH.ink })
        } else {
          lines.push({ text: '비어 있음 — 눌러서 장신구 창 열기', color: TH.inkSoft })
        }
        drawTooltip(g, font, mx, my, geo.sw, geo.sh, lines)
      }
    }
  }

  function openProfile() {
    armReturnToChar()
    runCommand('프로필')
  }

  var barInfo = null
  var barRequestAt = 0

  function requestBarInfo() {
    var now = Date.now()
    if (now - barRequestAt < 4000) return
    barRequestAt = now
    try { mc.player.sendData('life:bar', {}) } catch (e) {}
  }

  // 인벤토리 클릭 판정 — 먼저 그려 둔 영역(areas)을 뒤에서부터 검사
  function invAreas(scr) {
    var geo = invGeom(scr)
    var f = invFrameGeom(geo)
    var out = []
    var dock = invDockX(f, geo)
    var dy = f.y + 6
    if (dy + TAB_TOTAL > geo.sh - 2) dy = Math.max(2, geo.sh - 2 - TAB_TOTAL)
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i]
      if (t.id === 'character') continue
      (function (id, tx, ty) {
        out.push({ x: tx, y: ty, w: TAB_W, h: TAB_H, fn: function () { tapTab(id) } })
      })(t.id, dock.x, dy + i * TAB_STEP)
    }
    out.push({ x: f.x + Math.round(f.w / 2), y: f.y, w: Math.round(f.w / 2), h: INV_TOP, fn: profileClick })
    if (!isCuriosScreen(scr)) {
      var jl = jewelLayout(f, geo, dock.right)
      if (jl.visible) {
        out.push({ x: jl.x, y: jl.y, w: jl.w, h: jl.h, fn: function () { openCuriosScreen() } })
      }
    }
    return out
  }

  function hideRecipeBookButton(scr) {
    try {
      var inv = invGeom(scr)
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

  // ══════════════════════════════════════════════
  // 생활 수첩
  // ══════════════════════════════════════════════
  var BOOK_W = 520
  var BOOK_H = 302
  var lastSkill = 'farming'

  // 수첩 + 사이드 독을 한 덩어리로 보고 화면에 맞춘다.
  //   화면이 작으면(예: GUI 배율 4 → 480x270) 통째로 줄여서라도 화면 밖으로 나가지 않게 한다.
  var LZ = { k: 1, ox: 0, oy: 0, w: 0, h: 0 }

  function lifeLayout(sw, sh) {
    var totalW = TAB_W + BOOK_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    if (totalW > availW || BOOK_H > availH) {
      k = Math.min(availW / totalW, availH / BOOK_H)
      if (k < 0.5) k = 0.5
    }
    LZ.k = k
    LZ.w = totalW * k
    LZ.h = BOOK_H * k
    LZ.ox = Math.round((sw - LZ.w) / 2 + TAB_W * k)
    LZ.oy = Math.round((sh - LZ.h) / 2)
    return LZ
  }

  function nodePos(i, cx, cy, r) {
    var deg = 225 - i * (282 / 9)
    var rad = deg * Math.PI / 180
    return { x: Math.round(cx + r * Math.cos(rad)), y: Math.round(cy - r * Math.sin(rad)) }
  }

  function openLifeScreen(data) {
    var skills = S.parseSkills(nbtStr(data, 'levelsText'))
    var statusMsg = nbtStr(data, 'statusMsg')
    var clickAreas = []
    var selected = lastSkill
    if (!S.skillById(selected)) selected = 'farming'
    // 금액은 life:open 에 같이 실려 온다
    var m = nbtNum(data, 'money', -1)
    if (m >= 0) setMoney(m)

    function currentOf(id) {
      var c = skills[id]
      if (!c) return { level: 1, xp: 0 }
      return c
    }

    function makeSkillSelect(id) {
      return function () {
        selected = id
        lastSkill = id
      }
    }

    // ── 6장 카드 (양피지 + 황동 테) ─────────────────────────
    function drawCard(g, font, x, y, w, h, on, hov) {
      fillRect(g, x + 1, y + 2, w, h, (0x40000000 | 0))
      var reg = on ? REG.cardOn : REG.cardOff
      if (!txSprite(g, 'frame', reg, x, y, w, h)) {
        vgrad(g, x, y, w, h, on ? (0xFFFFF3DF | 0) : TH.paperHi, on ? (0xFFFFE3BC | 0) : TH.paper2)
        boxBorder(g, x, y, w, h, TH.brassDeep)
        boxBorder(g, x + 1, y + 1, w - 2, h - 2, on ? TH.brassHi : TH.paperEdge)
        drawRivet(g, x + 4, y + 4, 1)
        drawRivet(g, x + w - 5, y + 4, 1)
      }
      if (hov && !on) boxBorder(g, x, y, w, h, TH.brassMd)
    }

    function drawCards(g, font, px, py, mx, my) {
      var cw = 72
      var ch = 44
      var gapX = 4
      var startX = px + 21
      for (var i = 0; i < S.SKILLS.length; i++) {
        var sk = S.SKILLS[i]
        var col = i % 3
        var row = Math.floor(i / 3)
        var x = startX + col * (cw + gapX)
        var y = py + 26 + row * (ch + 4)
        var cur = currentOf(sk.id)
        var on = (sk.id === selected)
        var hov = hit(mx, my, x, y, cw, ch)
        drawCard(g, font, x, y, cw, ch, on, hov)
        // 아이콘
        drawItemAt(g, sk.icon, x + 5, y + 6)
        // 이름
        drawStr(g, font, sk.name, x + 23, y + 5, on ? TH.inkGold : TH.ink, false)
        // 퍼센트 (오른쪽 위)
        var pct = S.percentOf(sk.id, cur.level, cur.xp)
        var pctText = pct >= 100 ? 'MAX' : (pct + '%')
        drawRightStr(g, font, pctText, x + cw - 6, y + 5, pct >= 100 ? TH.emerald : (on ? TH.inkGold : TH.inkSoft), false)
        // 단계 이름
        var lvText = cur.level >= S.MAX_LEVEL ? S.levelName(cur.level) : (cur.level + ' ' + S.levelName(cur.level))
        drawStr(g, font, fitText(font, lvText, cw - 30), x + 23, y + 16, TH.inkSoft, false)
        // 게이지
        drawBar(g, x + 5, y + ch - 10, cw - 10, 6, pct, pct >= 100 ? 'green' : 'gold')
        clickAreas.push({ x: x, y: y, w: cw, h: ch, fn: makeSkillSelect(sk.id) })
      }
    }

    // ── 10단계 링 + 다이얼 ───────────────────────────────────
    function drawRing(g, font, px, py, mx, my) {
      var sk = S.skillById(selected)
      var cur = currentOf(selected)
      var cx = px + 134
      var cy = py + 204
      var R = 57

      // 연결선
      for (var i = 0; i < 9; i++) {
        var a = nodePos(i, cx, cy, R)
        var b = nodePos(i + 1, cx, cy, R)
        drawLine(g, a.x, a.y, b.x, b.y, (i < cur.level - 1) ? (0xFF8A6A2C | 0) : (0x60C9A24C | 0), 2)
      }

      // 다이얼 (황동 링 + 양피지 원판)
      if (!txSprite(g, 'frame', REG.dial, cx - 48, cy - 48, 96, 96)) {
        fillCircle(g, cx, cy, 47, TH.brassDeep, 1)
        fillCircle(g, cx, cy, 46, TH.brassMd, 1)
        fillCircle(g, cx, cy, 41, TH.brassHi, 1)
        fillCircle(g, cx, cy, 40, TH.brassMd, 1)
        fillCircle(g, cx, cy, 38, TH.paper, 1)
        drawRivet(g, cx - 42, cy, 1)
        drawRivet(g, cx + 42, cy, 1)
      }

      // 아이콘 + 단계 숫자
      drawItemScaled(g, sk.icon, cx - 15, cy - 20, 1.35)
      drawTextScaled(g, font, String(cur.level), cx + 8, cy - 32, 1.7, TH.inkGold)

      var need = cur.level >= S.MAX_LEVEL ? 0 : S.needFor(selected, cur.level)
      var nameText = cur.level >= S.MAX_LEVEL
        ? (sk.name + ' ' + S.levelName(cur.level))
        : (sk.name + ' ' + cur.level + '단계 ' + S.levelName(cur.level))
      drawCenterStr(g, font, fitText(font, nameText, 80), cx, cy + 6, TH.ink, false)
      var xpText = cur.level >= S.MAX_LEVEL ? '최고 단계' : (cur.xp + ' / ' + need)
      drawCenterStr(g, font, fitText(font, xpText, 80), cx, cy + 17, TH.inkSoft, false)

      // 단계 노드
      for (var n = 0; n < S.MAX_LEVEL; n++) {
        var p = nodePos(n, cx, cy, R)
        var done = (n + 1) < cur.level
        var on = (n + 1) === cur.level
        var reg = on ? W.node_on : (done ? W.node_done : W.node_off)
        if (on) {
          fillCircle(g, p.x, p.y, 15, (0x30FFD166 | 0), 1)
          fillCircle(g, p.x, p.y, 13, (0x22FFD166 | 0), 1)
        }
        if (!txSprite(g, 'widgets', reg, p.x - 13, p.y - 13, 26, 26)) {
          fillCircle(g, p.x, p.y, 11, on ? TH.brassHi : (done ? TH.emerald : TH.brassDk), 1)
          fillCircle(g, p.x, p.y, 9, on ? (0xFFFFE9B0 | 0) : (done ? (0xFFDCEBCB | 0) : (0xFF3A2C18 | 0)), 1)
        }
        drawCenterStr(g, font, String(n + 1), p.x, p.y - 4,
          on ? TH.ink : (done ? (0xFF1B5A3D | 0) : TH.creamDim), false)
      }
    }

    // ── 오른쪽 상세 ─────────────────────────────────────────
    function drawDetail(g, font, px, py, mx, my, sw, sh) {
      var sk = S.skillById(selected)
      var cur = currentOf(selected)
      var x = px + 276
      var w = 224
      var y = py + 44
      var maxLevel = S.MAX_LEVEL
      var need = cur.level >= maxLevel ? 0 : S.needFor(selected, cur.level)
      var left = need > 0 ? Math.max(0, need - cur.xp) : 0

      // 팔 때 받는 값
      drawStr(g, font, '팔 때 받는 값', x, y, TH.ink, false)
      var bonus = S.bonusPct(cur.level)
      var next = S.nextBonusPct(cur.level)
      var bonusText = cur.level >= maxLevel ? (bonus + '%') : (bonus + '% > ' + next + '%')
      drawRightStr(g, font, bonusText, x + w - 2, y, TH.inkGold, false)
      y += 11
      drawDivider(g, x, y + 2, w - 4)
      y += 10

      // 지금 할 일
      drawStr(g, font, '지금 할 일', x, y, TH.ink, false)
      var rightText = cur.level >= maxLevel ? '최고 단계' : (cur.xp + ' / ' + need)
      drawRightStr(g, font, rightText, x + w - 2, y, TH.inkSoft, false)
      y += 11

      var boxH = 28
      if (!txNine(g, 'frame', x, y, w, boxH, REG.notice)) {
        vgrad(g, x, y, w, boxH, (0xFFFFF6DC | 0), (0xFFF3E2B8 | 0))
        boxBorder(g, x, y, w, boxH, TH.paperEdge)
      }
      fillRect(g, x + 3, y + 3, 2, boxH - 6, TH.brassMd)
      var todo
      if (cur.level >= maxLevel) {
        todo = '10단계 절대장인입니다. 더 오를 단계가 없습니다.'
      } else if (left <= 0) {
        todo = sk.todo + ' 다음 행동에서 바로 승급합니다.'
      } else {
        todo = sk.todo + ' 한 번에 +' + sk.per + ' · ' + Math.ceil(left / sk.per) + '번 남았습니다.'
      }
      var lines = wrapText(font, todo, w - 12)
      for (var i = 0; i < 2 && i < lines.length; i++) {
        drawStr(g, font, lines[i], x + 7, y + 5 + i * 10, TH.ink, false)
      }
      var noticeHover = hit(mx, my, x, y, w, boxH)
      y += boxH + 5

      // 인정되는 행동
      var acc = wrapText(font, sk.accept, w - 2)
      for (var j = 0; j < 2 && j < acc.length; j++) {
        drawStr(g, font, acc[j], x, y + j * 9, TH.inkSoft, false)
      }
      y += 2 * 9 + 5

      drawDivider(g, x, y, w - 4)
      y += 8

      // 승급 순서
      drawStr(g, font, '승급 순서', x, y, TH.ink, false)
      var orderText = '숙련치만 채우면 됩니다'
      drawRightStr(g, font, orderText, x + w - 2, y, TH.inkFaint, false)
      y += 11
      drawStr(g, font, '1. 숙련치 채우기', x + 2, y, TH.inkSoft, false)
      if (cur.level < maxLevel) {
        drawBar(g, x + 2, y + 11, w - 6, 5, S.percentOf(selected, cur.level, cur.xp), 'gold')
      }
      y += 20

      // 단계 보상
      var titles = S.titlesOf(selected)
      drawStr(g, font, '단계 보상', x, y, TH.ink, false)
      var owned = 0
      for (var t = 0; t < titles.length; t++) if (cur.level >= titles[t][0]) owned++
      drawRightStr(g, font, owned + ' / ' + titles.length, x + w - 2, y, TH.inkSoft, false)
      y += 13
      for (var k = 0; k < titles.length; k++) {
        var lv = titles[k][0]
        var have = cur.level >= lv
        var row = lv + '단계  ' + titles[k][1]
        if (have) {
          fillRect(g, x, y + k * 11 + 2, 3, 5, TH.brassHi)
          fillRect(g, x, y + k * 11 + 2, 1, 2, (0xC0FFF8DC | 0))
        } else {
          fillRect(g, x, y + k * 11 + 3, 2, 3, TH.brassDk)
        }
        drawStr(g, font, row, x + 6, y + k * 11, have ? TH.inkGold : TH.inkFaint, false)
      }

      if (noticeHover) {
        var full = []
        full.push({ text: sk.name + ' · 지금 할 일', color: TH.inkGold })
        var all = wrapText(font, todo, 180)
        for (var q = 0; q < all.length; q++) full.push({ text: all[q], color: TH.ink })
        full.push({ text: '', color: TH.inkSoft })
        var accAll = wrapText(font, sk.accept, 180)
        for (var r = 0; r < accAll.length; r++) full.push({ text: accAll[r], color: TH.inkSoft })
        drawTooltip(g, font, mx, my, sw, sh, full)
      }
    }

    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },

      // 배경은 바닐라와 같다 — 게임 화면이 비쳐 보이게 super 에 맡긴다
      renderBackground(g, mx, my, pt) {},

      render(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
        clickAreas.length = 0
        var font = this.font
        var L = lifeLayout(this.width, this.height)
        var k = L.k
        var px = 0
        var py = 0
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        // ── 수첩 (텍스처 한 장) ──────────────────────────────
        fillRect(g, px + 3, py + 4, BOOK_W, BOOK_H, (0x50000000 | 0))
        if (!txBlit(g, 'book', px, py, BOOK_W, BOOK_H, 0, 0, TEX_SIZE.book[0], TEX_SIZE.book[1])) {
          vgrad(g, px, py, BOOK_W, BOOK_H, (0xFF4A2418 | 0), (0xFF1E0C06 | 0))
          boxBorder(g, px, py, BOOK_W, BOOK_H, TH.brassDeep)
          boxBorder(g, px + 2, py + 2, BOOK_W - 4, BOOK_H - 4, TH.brassMd)
          fillRect(g, px + 17, py + 15, BOOK_W - 34, BOOK_H - 30, TH.paper)
        }

        // 제목 (명판 위)
        drawCenterStr(g, font, '생활 수첩', px + BOOK_W / 2, py + 11, (0xFF3A2A10 | 0), false)

        // 단계 합 — 표지 위 왼쪽
        var sumText = '단계 합 ' + S.stageSum(skills) + ' / ' + (S.SKILLS.length * S.MAX_LEVEL)
        drawStr(g, font, sumText, px + 58, py + 6, TH.creamDim, false)

        // 오른쪽 위 보유 금액 (표지 위 띠)
        drawMoneyPlate(g, font, px + BOOK_W - 26, py + 5, 13)

        // 닫기 (아래 오른쪽 모서리)
        var closeX = px + BOOK_W - 21
        var closeY = py + BOOK_H - 21
        drawCloseButton(g, font, closeX, closeY, hit(vmx, vmy, closeX, closeY, 13, 13))
        clickAreas.push({ x: closeX, y: closeY, w: 13, h: 13, fn: function () { mc.setScreen(null) } })

        drawCards(g, font, px, py, vmx, vmy)
        drawRing(g, font, px, py, vmx, vmy)
        drawDetail(g, font, px, py, vmx, vmy, this.width, this.height)

        if (statusMsg) {
          drawStr(g, font, fitText(font, statusMsg, 400), px + 20, py + BOOK_H - 14, TH.inkGold, false)
        }

        // 사이드 독 — 수첩 왼쪽에 0px 접합
        drawTabStrip(g, font, px - TAB_W, py + 8, 'life', vmx, vmy, clickAreas, 'left')

        try { g.pose().popPose() } catch (ePop) {}
      },

      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        mx = (mx - LZ.ox) / LZ.k
        my = (my - LZ.oy) / LZ.k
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
    }, Text.of('생활 수첩'))
  }

  // ══════════════════════════════════════════════
  // 위치 공유 HUD (v10 그대로)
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
    var w = 104
    var h = 15 + rows * 10
    fillRect(g, x + 2, y + 3, w, h, (0x50000000 | 0))
    if (!txNine(g, 'frame', x, y, w, h, REG.panelSoft)) {
      vgrad(g, x, y, w, h, (0xFFF4E6C6 | 0), (0xFFEFDFBC | 0))
      boxBorder(g, x, y, w, h, TH.brassDeep)
      boxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brassMd)
    }
    txSprite(g, 'glyphs', G.map, x + 3, y + 2, 11, 11)
    drawStr(g, font, '공유 위치', x + 16, y + 3, TH.ink, false)
    fillRect(g, x + 3, y + 13, w - 6, 1, (0x608A6A2C | 0))

    for (var i = 0; i < rows; i++) {
      var e = sharedPos[i]
      var ly = y + 15 + i * 10
      var name = fitText(font, e.name, 46)
      drawStr(g, font, name, x + 5, ly, TH.ink, false)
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
      drawRightStr(g, font, info, x + w - 5, ly, TH.emerald, false)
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
    refreshCurios(true)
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
    drawInventoryOverlay(g, scr, evMouseX(event), evMouseY(event), null)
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
        // 인벤토리가 떠 있는 동안 잔액/장신구를 가끔 새로 읽는다
        if (isInventoryScreen(mc.screen)) {
          requestBarInfo()
          refreshCurios(false)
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
    var areas = invAreas(scr)
    for (var i = areas.length - 1; i >= 0; i--) {
      var a = areas[i]
      if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
      try { event.setCanceled(true) } catch (e3) {}
      a.fn()
      return
    }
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
    var m = nbtNum(event.data, 'money', -1)
    if (m >= 0) setMoney(m)
    mc.setScreen(openLifeScreen(event.data))
    refreshCurios(true)
  }))

  NetworkEvents.dataReceived('life:bar_info', event => safe('life_bar', () => {
    barInfo = {
      total: nbtNum(event.data, 'total', 0),
      levelsText: nbtStr(event.data, 'levelsText')
    }
    setMoney(nbtNum(event.data, 'money', -1))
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

  console.info(logTag + '생활 수첩 클라이언트(v11 판타지 RPG + 장신구 칸 + 보유 금액) 준비 완료 (탭 ' + TABS.length + '개)')
})()
