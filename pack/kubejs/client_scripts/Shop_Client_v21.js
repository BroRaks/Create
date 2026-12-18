// kubejs/client_scripts/Shop_Client_v21.js
// 감사 수정 (2026-12-16): 관리자 가격 역전(매입 x 1.05 >= 구매) 사전 차단,
// 손상 장비 판매가 내구도 비례임을 총 판매가에 표시. 서버가 최종 검증한다.
// 이전 Shop_Client_v20.js 는 지우고 이 파일만 넣어 주세요.
// 필요: kubejs/startup_scripts/Shop_Shared_v2.js + Shop_Server_v12.js (그대로 사용)
//
// v21 추가 (2026-12-16) — 즐겨찾기 ★ 가 잘 안 보인다 (카드 오른쪽 위 모서리 리벳과 겹치고 양피지색과 비슷)
//   · 카드 별: 7x7 → 9x9 + 1px 진한 외곽선, 해제는 밝은 크림 / 활성은 진한 황금으로 대비 강화
//   · 카드 별 자리: 카드 테두리 안쪽 4px (오른쪽 위 슬롯 리벳 바로 옆, 테두리를 가로지르지 않는다)
//   · 별을 그리는 자리(favRect)와 클릭 히트박스가 같은 식을 쓴다 — 예전엔 2px 어긋나 있었다
//   · 호버: 별 둘레에 은은한 황금 빛 / 상세창 전시대 별은 어두운 판 위에 (15x14)
//   · 그리는 방식: 픽셀을 가로줄(run)로 미리 풀어 두고 fill 수를 줄임
//
// v16 (2026-12-15) — 카테고리 '강화' 탭 추가 + 밀→빵·생고기 정리 안내
//   · 형락님: "상점 카테고리 탭에 강화 추가해서 강화석하고 판매하자"
//     카테고리 탭이 9종 → 10종(전체·무기·갑옷·도구·포션·블록·음식·광물·강화·기타).
//     탭 폭은 CATEGORIES.length 로 나눠 그리므로 화면 폭이 바뀌어도 겹치지 않는다.
//     상점관리 화면의 카테고리 단추도 같은 규칙으로 10개가 한 줄에 들어간다.
//   · Shop_Shared_v2.js 가 없을 때 쓰는 내장 카테고리 목록에도 '강화' 를 넣었다.
//
// v14 (2026-12-15) — 상점 전 품목 개당 거래로 문구·표기 통일
//   · '묶음' 이라는 말을 전부 '개' 로. 상품 카드·상세·모달·장바구니·관리자 화면 모두
//   · 우측 상세 격자의 '묶음 xN' 칸 → '분류'(블록·무기·음식 …)
//   · 수량 모달에 1 · 16 · 64 빠른 선택 단추 (개당 거래라 하나씩 올리면 오래 걸린다)
//   · 관리자 수량칸은 '개당 1' 고정(고칠 수 없음), 목록에서도 x1 표기 제거
//   · 시세 안내 '+2%/개', 재고 'N개 남음' — 기능·패킷 이름은 v21 과 같다
//
// v21 — 인게임 사진 피드백("아직도 위치에 안 맞고 뒤에 배경/그림자가 이상해") 보정
//   · 텍스처: 둥근 테 바깥에 남던 어두운 네모 모서리를 전부 완전 투명으로 정리
//     (Shop_GUI_Textures.zip v21 — shop_balance_plate · shop_chip · shop_title_plate 등)
//   · 제목 명판: 어두운 상자처럼 보이지 않게 황동 테를 두껍게, 양 끝 장식은 판 안쪽으로
//     x 위치도 왼쪽 위 모서리 장식과 겹치지 않게 창 폭에 비례해 안쪽으로(7.2%+8px), 검색칸 간격 10px
//   · 상품 카드: 가격 줄을 카드 아래 테두리에서 3px 띄우고, 칩·이름도 2px씩 위로
//   · 상태 칩: 알약 양 끝이 잘리지 않게 3조각 캡을 알약 반지름(16px)에 맞춤
//   · 헤더 띠: 다른 목재를 덮어쓰던 패치를 없애고, 패널 텍스처의 구분선·오른쪽 위 모서리 장식을 정리
//   · 검색칸 빈 홈은 '상점' 탭에서만 (다른 탭에서는 빈 네모가 남지 않는다)
//
// v20 — 인게임 사진에서 확인된 세부 배치·여백만 보정 (기능·패킷은 v19 와 100% 같다)
//   · 헤더 띠: 제목 명판 · 검색칸 · 잔액 판 · 닫기 버튼을 같은 높이로 수직 중앙 정렬하고,
//     오른쪽 위 모서리 장식이 닫기 버튼 아래 · 상세창 위 사이로 비치지 않게 헤더 높이를 정리
//   · 잔액 판: 동전을 타원 홈 안에 작게 넣고, 글씨는 오른쪽 캡(20px) 안쪽으로 여유 있게
//   · 상품 카드: 인기/추천 배지는 슬롯 안쪽으로, x16·시세 표시는 슬롯 테두리에서 2~3px 안쪽으로
//   · 상태 칩(무제한·재고) 높이를 한 칸 키워 글자가 테두리에 닿지 않게
//   · 상세창: 전시대 위/좌우 여백 6px 통일, 즐겨찾기 별 버튼도 안쪽 여백 3px 로 균형
//
// v18 — 형락님이 고른 1번 시안 그대로 (4×3 세로형 카드 · 좌측 탭 · 우측 촛불 전시대 상세창)
//   · 화면을 꽉 채우는 다크 월넛 목재 + 황동 장식 + 양피지 판타지 상점
//     (16:9 비율을 유지한 채 화면 크기에 맞춰 커지고 작아진다)
//   · 텍스처: kubejs/assets/kubejs/textures/gui/shop_*.png  ← Shop_GUI_Textures.zip
//     하나라도 없으면 그 부분만 fill 그리기로 자동 폴백한다 (기능은 그대로 동작)
//   · 글씨는 전부 6인자 drawString: 밝은 양피지 위는 dropShadow=false,
//     어두운 목재·버튼 위만 dropShadow=true (글자가 두껍게 뭉개지지 않는다)
//   · blit 은 전부 11인자(x, y, w, h, u, v, sw, sh, texW, texH) — 텍스처 확대/축소
//   · 기능은 v17 과 100% 같다:
//     탭 4종(상점·장바구니·거래기록·상점관리) / 상단 검색 / 원 잔액 / 닫기
//     카테고리 10종 / 정렬 5단계 / 페이지 / 즐겨찾기(★) / 재고·시세·배지
//     우측 상세: 전시대 · 이름 리본 · 설명 · 구매가/판매가/재고/보유/시세/분류
//     수량 스테퍼(- 1 +, 마우스 휠) · 구매하기 · 장바구니 담기 · 판매 · 전부 팔기
//     장바구니 서버 저장 · 일괄 결제 · 거래기록 · OP 상품 추가·수정·삭제·순서·백업·복원
//     수량·확인 모달 / 1시간 자동 시세 변동

(() => {
  // startup_scripts/Shop_Shared_v2.js 가 없을 때만 쓰는 내장 사본 (v12.1)
  function shopFallbackShared() {
    var CATEGORIES = [
    { id: 'all', label: '전체' },
    { id: 'weapon', label: '무기' },
    { id: 'armor', label: '갑옷' },
    { id: 'tool', label: '도구' },
    { id: 'potion', label: '포션' },
    { id: 'block', label: '블록' },
    { id: 'food', label: '음식' },
    { id: 'mineral', label: '광물' },
    { id: 'enhance', label: '강화' },
    { id: 'etc', label: '기타' }
  ]
  function classifyItemId(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (id.indexOf('enhance_stone') >= 0 || id.indexOf('magic_crystal') >= 0 || id.indexOf('luck_gem') >= 0 || id.indexOf('down_protect') >= 0 || id.indexOf('protect_stone') >= 0) return 'enhance'
    if (id.indexOf('potion') >= 0 || id.indexOf('tipped_arrow') >= 0 || id.indexOf('experience_bottle') >= 0 || id.indexOf('honey_bottle') >= 0) return 'potion'
    if (id.indexOf('sword') >= 0 || id.indexOf('bow') >= 0 || id.indexOf('crossbow') >= 0 || id.indexOf('trident') >= 0 || id.indexOf('mace') >= 0 || id.indexOf('shield') >= 0 || id.indexOf('arrow') >= 0) return 'weapon'
    if (id.indexOf('helmet') >= 0 || id.indexOf('cap') >= 0 || id.indexOf('chestplate') >= 0 || id.indexOf('tunic') >= 0 || id.indexOf('leggings') >= 0 || id.indexOf('pants') >= 0 || id.indexOf('boots') >= 0 || id.indexOf('elytra') >= 0) return 'armor'
    if (id.indexOf('pickaxe') >= 0 || id.indexOf('axe') >= 0 || id.indexOf('shovel') >= 0 || id.indexOf('hoe') >= 0 || id.indexOf('shears') >= 0 || id.indexOf('fishing_rod') >= 0 || id.indexOf('flint_and_steel') >= 0 || id.indexOf('brush') >= 0 || id.indexOf('compass') >= 0 || id.indexOf('clock') >= 0 || id.indexOf('spyglass') >= 0 || id.indexOf('wrench') >= 0) return 'tool'
    if (id.indexOf('apple') >= 0 || id.indexOf('bread') >= 0 || id.indexOf('steak') >= 0 || id.indexOf('beef') >= 0 || id.indexOf('porkchop') >= 0 || id.indexOf('chicken') >= 0 || id.indexOf('mutton') >= 0 || id.indexOf('rabbit') >= 0 || id.indexOf('carrot') >= 0 || id.indexOf('potato') >= 0 || id.indexOf('melon') >= 0 || id.indexOf('berry') >= 0 || id.indexOf('berries') >= 0 || id.indexOf('stew') >= 0 || id.indexOf('soup') >= 0 || id.indexOf('cookie') >= 0 || id.indexOf('cake') >= 0 || id.indexOf('pie') >= 0 || id.indexOf('chorus_fruit') >= 0 || id.indexOf('milk') >= 0 || id.indexOf('cod') >= 0 || id.indexOf('salmon') >= 0 || id.indexOf('kelp') >= 0 || id.indexOf('beetroot') >= 0) return 'food'
    if (id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0 || id.indexOf('ingot') >= 0 || id.indexOf('nugget') >= 0 || id.indexOf('raw_') >= 0 || id.indexOf('_ore') >= 0 || id.indexOf('coal') >= 0 || id.indexOf('redstone') >= 0 || id.indexOf('lapis') >= 0 || id.indexOf('quartz') >= 0 || id.indexOf('amethyst') >= 0 || id.indexOf('netherite') >= 0 || id.indexOf('debris') >= 0 || id.indexOf('spur') >= 0 || id.indexOf('bevel') >= 0 || id.indexOf('sprocket') >= 0 || id.indexOf('cog') >= 0 || id.indexOf('crown') >= 0 || id.indexOf('sun') >= 0) return 'mineral'
    if (id.indexOf('stone') >= 0 || id.indexOf('dirt') >= 0 || id.indexOf('grass') >= 0 || id.indexOf('planks') >= 0 || id.indexOf('log') >= 0 || id.indexOf('wood') >= 0 || id.indexOf('glass') >= 0 || id.indexOf('brick') >= 0 || id.indexOf('sand') >= 0 || id.indexOf('gravel') >= 0 || id.indexOf('wool') >= 0 || id.indexOf('concrete') >= 0 || id.indexOf('terracotta') >= 0 || id.indexOf('obsidian') >= 0 || id.indexOf('deepslate') >= 0 || id.indexOf('block') >= 0 || id.indexOf('slab') >= 0 || id.indexOf('stairs') >= 0 || id.indexOf('wall') >= 0 || id.indexOf('fence') >= 0 || id.indexOf('torch') >= 0 || id.indexOf('lantern') >= 0 || id.indexOf('door') >= 0 || id.indexOf('chest') >= 0 || id.indexOf('barrel') >= 0) return 'block'
    return 'etc'
  }
  function formatMoney(n) {
    var num = Math.floor(Number(n) || 0)
    if (num >= 100000000) {
      var eok = Math.floor(num / 100000000)
      var manRest = Math.floor((num % 100000000) / 10000)
      return manRest > 0 ? (eok + '억 ' + manRest + '만') : (eok + '억')
    }
    if (num >= 1000000) {
      return Math.floor(num / 10000) + '만'
    }
    var s = String(num)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }
    return { CATEGORIES: CATEGORIES, classifyItemId: classifyItemId, formatMoney: formatMoney }
  }
  var SHARED = global.ShopShared
  if (!SHARED) {
    // v21.1 수정: startup 스크립트(Shop_Shared_v2)가 없거나 늦게 실려도 상점 창은 열려야 한다.
    //   예전에는 여기서 조용히 return 해서 'shop:open' 처리기가 아예 등록되지 않고,
    //   상점 탭을 눌러도 아무 안내 없이 아무 일도 일어나지 않았다 (패치 뒤에 자주 나던 증상).
    console.error('[Shop] startup_scripts/Shop_Shared_v2.js 를 찾지 못해 내장 기본값으로 동작합니다. 게임을 다시 켜면 원래대로 돌아옵니다.')
    SHARED = shopFallbackShared()
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')

  var CATEGORIES = SHARED.CATEGORIES
  var activeRefresh = null
  // 서버가 shop:open 으로 내려주는 생활 숙련 판매 배율(%) — 판매 표시가에 반영해 실입금액과 맞춘다
  var lifeSellPctDisplay = 100
  // v9: 1시간 시세 변동(shop:market_update)을 열려 있는 화면에만 반영하기 위한 훅
  var activeMarket = null

  // v9: 모달 레이어 — 아이템 렌더링(z≈150)과 일반 글자(z=0)보다 확실히 위
  var MODAL_Z = 400
  var MODAL_WIDGET_Z = 450
  var MODAL_DIM = (0x70000000 | 0)

  var MAX_CART_LINES = 64  // 서버(Shop_Server_v12.js)와 같은 값
  var CART_ROWS = 7

  // v9: 위젯(입력칸)을 모달 위 레이어에서 직접 그린다. 그릴 수 없으면 false.
  //     EditBox 는 1.21.1 에서 render(GuiGraphics,int,int,float) → renderWidget 로 이어진다.
  function drawWidgetAt(g, widget, mx, my, pt, z) {
    if (!g || !widget) return false
    var vis = true
    try { vis = (widget.visible !== false) } catch (eV) { vis = true }
    if (!vis) return false
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
      if (typeof widget.render === 'function') {
        widget.render(g, mx, my, pt)
        return true
      }
      if (typeof widget.renderWidget === 'function') {
        widget.renderWidget(g, mx, my, pt)
        return true
      }
      return false
    } catch (e) {
      return false
    } finally {
      // push 가 실패했는데 pop 하면 바깥 pose 스택이 깨져 렌더 크래시가 난다
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // v10: Shift 를 누르고 휠을 돌리면 ±10 씩 (한 번이라도 실패하면 다시 묻지 않는다)
  var shiftKeyBroken = false
  function shiftDown() {
    if (shiftKeyBroken) return false
    try {
      if (McScreen && typeof McScreen.hasShiftDown === 'function') return Boolean(McScreen.hasShiftDown())
    } catch (e) {
      shiftKeyBroken = true
    }
    return false
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') {
      s = s.substring(1, s.length - 1)
    }
    return s
  }

  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(data, key) {
    var n = Math.floor(nbtNum(data, key + 'Parts', 0))
    if (!(n > 0)) return nbtStr(data, key)
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(nbtStr(data, key + i))
    return parts.join('')
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.getDouble === 'function') {
        if (typeof data.contains !== 'function' || data.contains(key)) return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function nbtBool(data, key) {
    if (!data) return false
    try {
      if (typeof data.getBoolean === 'function') return Boolean(data.getBoolean(key))
    } catch (e) {}
    try { return Boolean(data[key]) } catch (e2) {}
    return false
  }

  function flattenStr(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n' || ch === '\r') out += ' '
      else out += ch
    }
    return out
  }

  // ── 서버가 '|'·줄바꿈을 피해 보낸 필드를 되돌린다 ────────────
  function hexVal(ch) {
    var c = ch.charCodeAt(0)
    if (c >= 48 && c <= 57) return c - 48
    if (c >= 65 && c <= 70) return c - 55
    if (c >= 97 && c <= 102) return c - 87
    return -1
  }

  function unescapeField(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (s.indexOf('%') < 0) return s
    // 행 방지: 글자 단위 문자열 누적 대신 배열 join (ConsString 평탄화 반복 방지)
    var out = []
    var i = 0
    while (i < s.length) {
      var ch = s.charAt(i)
      if (ch !== '%' || i + 1 >= s.length) {
        out.push(ch)
        i++
        continue
      }
      if (s.charAt(i + 1) === 'u' && i + 5 < s.length) {
        var v = 0
        var ok = true
        for (var k = 0; k < 4; k++) {
          var d = hexVal(s.charAt(i + 2 + k))
          if (d < 0) { ok = false; break }
          v = v * 16 + d
        }
        if (ok) { out.push(String.fromCharCode(v)); i += 6; continue }
      }
      if (i + 2 < s.length) {
        var h1 = hexVal(s.charAt(i + 1))
        var h2 = hexVal(s.charAt(i + 2))
        if (h1 >= 0 && h2 >= 0) { out.push(String.fromCharCode(h1 * 16 + h2)); i += 3; continue }
      }
      out.push(ch)
      i++
    }
    return out.join('')
  }

  function rarityHex(rarity) {
    if (rarity === 'epic') return (0xFF7A3FA8 | 0)
    if (rarity === 'rare') return (0xFF0E6FA8 | 0)
    if (rarity === 'uncommon') return (0xFF5F7D4F | 0)
    return (0xFF453D33 | 0)
  }

  function parseStock(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim()
    if (!s) return -1
    var n = Number(s)
    if (isNaN(n)) return -1
    n = Math.floor(n)
    if (n < 0) return -1
    return n
  }

  // ── v8: 시세 · 배지 ───────────────────────────────────────
  function parseRate(raw) {
    var n = Math.round(Number(String(raw === undefined || raw === null ? '' : raw).trim()))
    if (isNaN(n)) return 100
    if (n < 50) n = 50
    if (n > 200) n = 200
    return n
  }

  function parseDynamic(raw) {
    return Math.floor(Number(String(raw === undefined || raw === null ? '' : raw).trim())) === 1 ? 1 : 0
  }

  function parseBadge(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim().toLowerCase()
    if (s === 'hot') return 'hot'
    if (s === 'pick') return 'pick'
    return ''
  }

  // 실제 적용 가격: buyPrice > 0 ? max(1, round(buyPrice * priceRate / 100)) : 0
  function appliedPrice(raw, rate) {
    var p = Math.floor(Number(raw) || 0)
    if (p <= 0) return 0
    return Math.max(1, Math.round(p * parseRate(rate) / 100))
  }

  function rateOf(entry) {
    if (!entry) return 100
    return parseRate(entry.priceRate)
  }

  function buyUnitPrice(entry) { return entry ? appliedPrice(entry.buyPrice, entry.priceRate) : 0 }
  // 판매 개당 표시가: 서버 입금식 floor(가격 x 생활 숙련 배율/100) 과 같은 계산 (수량 1 총액과 일치)
  function sellUnitPrice(entry) { return entry ? Math.floor(appliedPrice(entry.sellPrice, entry.priceRate) * lifeSellPctDisplay / 100) : 0 }

  // v19 — 동적 시세 단계 적용 총액 (서버 Shop_Server_v12.js steppedTotal 과 같은 규칙)
  //   i번째 개는 시세 (현재 ± 2xi)% 로 계산해 합산한다. 표시 총액 = 실제 거래 총액.
  function steppedTotal(entry, basePrice, qty, dir) {
    var q = Math.max(0, Math.floor(Number(qty) || 0))
    if (q < 1 || !entry) return 0
    if (parseDynamic(entry.dynamic) !== 1) return appliedPrice(basePrice, entry.priceRate) * q
    var rate0 = parseRate(entry.priceRate)
    var sum = 0
    for (var i = 0; i < q; i++) {
      sum += appliedPrice(basePrice, rate0 + dir * 2 * i)
    }
    return sum
  }
  function buyTotalPrice(entry, qty) { return entry ? steppedTotal(entry, entry.buyPrice, qty, 1) : 0 }
  // 판매 총액 표시: 서버 runSell 과 동일하게 floor(단계합산 x 생활 숙련 배율/100) — 1원 오차 없음
  function sellTotalPrice(entry, qty) { return entry ? Math.floor(steppedTotal(entry, entry.sellPrice, qty, -1) * lifeSellPctDisplay / 100) : 0 }

  var COL_RATE_UP = (0xFFCC3636 | 0)
  var COL_RATE_DOWN = (0xFF5F7D4F | 0)
  var COL_RATE_FLAT = (0xFF6B7A90 | 0)

  function rateDelta(entry) {
    if (!entry || parseDynamic(entry.dynamic) !== 1) return 0
    return rateOf(entry) - 100
  }

  function rateText(entry) {
    if (!entry || parseDynamic(entry.dynamic) !== 1) return ''
    var d = rateDelta(entry)
    if (d > 0) return '▲+' + d + '%'
    if (d < 0) return '▼' + d + '%'
    return '±0%'
  }

  function rateColor(entry) {
    var d = rateDelta(entry)
    if (d > 0) return COL_RATE_UP
    if (d < 0) return COL_RATE_DOWN
    return COL_RATE_FLAT
  }

  function badgeText(badge) {
    if (badge === 'hot') return '인기'
    if (badge === 'pick') return '추천'
    return ''
  }

  function badgeColor(badge) {
    if (badge === 'hot') return (0xFFCC3636 | 0)
    if (badge === 'pick') return (0xFF5F7D4F | 0)
    return (0xFF6B7A90 | 0)
  }

  // v11: 배지 색감 한 곳에 모으기 — 카드 리본 / 카드 테두리 / 모달 / 상점관리 태그가 같은 톤을 쓴다
  var BADGE_STYLE = {
    hot: {
      glyph: '★',
      fill: (0xFFFDECEC | 0), border: (0xFFCC3636 | 0), text: (0xFFB02A2A | 0),
      tagFill: (0xFFFDECEC | 0), tagBorder: (0xFFCC3636 | 0), tagText: (0xFFB02A2A | 0),
      cardBorder: (0xFFC98A80 | 0), cardBorderHover: (0xFFC0392B | 0),
      hoverFill: (0xFFCC3636 | 0)
    },
    pick: {
      glyph: '◆',
      fill: (0xFFEAF6EF | 0), border: (0xFF5F7D4F | 0), text: (0xFF4A6B3E | 0),
      tagFill: (0xFFEAF6EF | 0), tagBorder: (0xFF5F7D4F | 0), tagText: (0xFF4A6B3E | 0),
      cardBorder: (0xFF5F7D4F | 0), cardBorderHover: (0xFF4A6B3E | 0),
      hoverFill: (0xE05F7D4F | 0)
    }
  }

  function badgeStyle(badge) {
    if (badge === 'hot') return BADGE_STYLE.hot
    if (badge === 'pick') return BADGE_STYLE.pick
    return null
  }

  // v11: 카드·모달·목록에서 쓰는 배지 이름표 ('★인기' / '◆추천' / '') — 글자가 아니라 태그로 그린다
  function badgeLabel(badge) {
    var st = badgeStyle(badge)
    return st ? (st.glyph + badgeText(badge)) : ''
  }

  // v11: 필(리본) 박스 — 배경 + 1px 테두리 + 밝은 글자. 그린 폭을 돌려준다.
  // v12: 모서리를 1px 깎은 캡슐로 그리고 좌우 여백(pad)을 조절할 수 있게 했다.
  function drawTag(g, font, x, y, label, style, h, pad) {
    var txt = String(label || '')
    if (!txt || !style) return 0
    var th = h || 10
    var pd = (pad === undefined || pad === null) ? 5 : pad
    var w = font.width(txt) + pd
    g.fill(x + 1, y + 1, x + w + 1, y + th + 1, (0x40000000 | 0))
    g.fill(x, y, x + w, y + th, style.fill)
    drawBoxBorder(g, x, y, w, th, style.border)
    drawCenterStr(g, font, txt, x + Math.floor(w / 2), y + Math.floor((th - 8) / 2), style.text, false)
    return w
  }

  function nextBadge(badge) {
    if (badge === 'hot') return 'pick'
    if (badge === 'pick') return ''
    return 'hot'
  }

  // v11: 하단 정렬/필터 5단계 — 기본순 → 최저가순 → 최고가순 → 인기상품 → 추천상품
  var SORT_MODES = ['default', 'low', 'high', 'hot', 'pick']
  var SORT_LABELS = { default: '기본순', low: '최저가순', high: '최고가순', hot: '인기상품', pick: '추천상품' }

  function sortLabelOf(mode) {
    return SORT_LABELS[mode] || SORT_LABELS.default
  }

  function nextSortMode(mode) {
    for (var i = 0; i < SORT_MODES.length; i++) {
      if (SORT_MODES[i] === mode) return SORT_MODES[(i + 1) % SORT_MODES.length]
    }
    return SORT_MODES[0]
  }

  // 줄: id|itemId|count|buyPrice|sellPrice|category|rarity|stock|components|dynamic|priceRate|badge
  // (예전 서버가 보낸 9필드 줄도 그대로 읽는다)
  function parseShopText(rawText) {
    var s = String(rawText || '')
    if (!s) return []
    var lines = s.split('\n')
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim()
      if (!line) continue
      var parts = line.split('|')
      if (parts.length < 7) continue
      out.push({
        id: parts[0],
        itemId: parts[1],
        count: Number(parts[2] || 1),
        buyPrice: Number(parts[3] || 0),
        sellPrice: Number(parts[4] || 0),
        category: parts[5],
        rarity: parts[6],
        stock: parts.length >= 8 ? parseStock(parts[7]) : -1,
        componentsStr: parts.length >= 9 ? unescapeField(parts[8]) : '',
        dynamic: parts.length >= 10 ? parseDynamic(parts[9]) : 0,
        priceRate: parts.length >= 11 ? parseRate(parts[10]) : 100,
        badge: parts.length >= 12 ? parseBadge(unescapeField(parts[11])) : ''
      })
    }
    return out
  }

  function parseInvCounts(rawText) {
    var map = {}
    var s = String(rawText || '')
    if (!s) return map
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim()
      if (!line) continue
      var idx = line.indexOf('=')
      if (idx <= 0) continue
      var key = unescapeField(line.substring(0, idx))
      var val = Number(line.substring(idx + 1))
      map[key] = isNaN(val) ? 0 : val
    }
    return map
  }

  // 즐겨찾기 상품 ID 목록(줄바꿈 구분) → { id: true }
  function parseFavs(rawText) {
    var map = {}
    var s = String(rawText || '')
    if (!s) return map
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var t = String(lines[i]).trim()
      if (t) map[t] = true
    }
    return map
  }

  // 거래 기록 줄: 시각|플레이어|구분|아이템ID|개수|금액|표시이름(이스케이프, 없을 수 있음)
  function parseLogs(rawText) {
    var out = []
    var s = String(rawText || '')
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var parts = line.split('|')
      if (parts.length < 6) continue
      out.push({
        time: parts[0],
        player: parts[1],
        action: parts[2],
        itemId: parts[3],
        count: Number(parts[4] || 0),
        amount: Number(parts[5] || 0),
        label: parts.length >= 7 ? unescapeField(parts[6]) : ''
      })
    }
    return out
  }

  // 장바구니: [{id, qty}] → "상품ID:수량" 줄 목록
  function cartTextOf(cart) {
    var lines = []
    for (var i = 0; i < cart.length; i++) {
      lines.push(String(cart[i].id) + ':' + Math.floor(Number(cart[i].qty) || 1))
    }
    return lines.join('\n')
  }

  // v13: 서버가 보낸 "상품ID:수량" 줄 → [{id, qty}]
  //      지금 상점 목록(items)에 없는 상품은 버리고, 수량은 1~999 로 자르고, 같은 상품은 합친다
  function cartFromText(rawText, items) {
    var out = []
    var s = String(rawText === undefined || rawText === null ? '' : rawText)
    if (!s) return out
    var list = items || []
    var rows = s.split('\n')
    for (var i = 0; i < rows.length; i++) {
      var row = String(rows[i]).trim()
      if (!row) continue
      var idx = row.lastIndexOf(':')
      if (idx <= 0) continue
      var id = String(row.substring(0, idx)).trim()
      if (!id) continue
      var qty = Math.floor(Number(String(row.substring(idx + 1)).trim()))
      if (isNaN(qty) || qty < 1) qty = 1
      if (qty > 999) qty = 999
      var known = false
      for (var k = 0; k < list.length; k++) {
        if (String(list[k].id) === id) { known = true; break }
      }
      if (!known) continue
      var dup = -1
      for (var j = 0; j < out.length; j++) {
        if (out[j].id === id) { dup = j; break }
      }
      if (dup >= 0) {
        out[dup].qty = Math.min(999, out[dup].qty + qty)
        continue
      }
      if (out.length >= MAX_CART_LINES) continue
      out.push({ id: id, qty: qty })
    }
    return out
  }

  function actionColor(action) {
    if (action === '구매') return (0xFFC9760E | 0)
    if (action === '전부판매') return (0xFF4A6B3E | 0)
    return (0xFF4A6B3E | 0)
  }

  function actionLabel(action) {
    if (action === '전부판매') return '전부'
    return String(action || '')
  }

  function logAmountText(log) {
    var amt = SHARED.formatMoney(Math.abs(Number(log.amount) || 0))
    if (log.action === '구매') return '-' + amt + '원'
    return '+' + amt + '원'
  }

  // ⚠ Item.of 직접 호출 금지 — 없는 ID·인첸트 컴포넌트 문자열은
  //   클라이언트에서 잡히지 않는 예외를 던진다(2026-12-16 렌더 크래시).
  //   표시용 스택은 TradeAuction_Shared 의 makeDisplayStack 만 쓴다.
  function regAccess() {
    try {
      var mci = McMinecraft.getInstance()
      return (mci && mci.level) ? mci.level.registryAccess() : null
    } catch (e) { return null }
  }

  function displayStack(itemId, comps) {
    var TA = null
    try { TA = global.TradeAuction } catch (e) { TA = null }
    if (!TA || !TA.makeDisplayStack) return null
    try { return TA.makeDisplayStack(String(itemId || ''), 1, comps || '', regAccess()) } catch (e2) { return null }
  }

  function safeItem(itemId) {
    var st = displayStack(itemId, '')
    if (st) return st
    return displayStack('minecraft:barrier', '')
  }

  // ── 인챈트·커스텀 데이터가 붙은 아이템 복원 ──────────────────
  var stackCache = {}
  var stackCacheOrder = []

  function stackKey(itemId, comps) {
    return String(itemId) + '\u0001' + String(comps === undefined || comps === null ? '' : comps)
  }

  function cachedStack(itemId, comps) {
    var key = stackKey(itemId, comps)
    if (stackCache[key] !== undefined) return stackCache[key]
    // 실패(null)도 캐시한다 — 같은 문자열을 매 프레임 다시 만들지 않는다
    var st = displayStack(itemId, comps)
    if (stackCacheOrder.length > 400) {
      stackCache = {}
      stackCacheOrder = []
    }
    stackCache[key] = st
    stackCacheOrder.push(key)
    return st
  }

  function entryStack(entry) {
    if (!entry) return safeItem('minecraft:barrier')
    var st = cachedStack(entry.itemId, entry.componentsStr)
    if (st) return st
    return safeItem(entry.itemId)
  }

  function itemKoreanName(itemId) {
    try {
      var st = displayStack(itemId, '')
      if (st && !st.isEmpty()) return String(st.getHoverName().getString())
    } catch (e) {}
    return String(itemId)
  }

  // 아이템 이름은 실행 중에 바뀌지 않으므로 한 번만 조회해 캐시한다 (거래기록 필터 성능)
  var nameCache = {}
  function cachedItemName(itemId) {
    var k = String(itemId || '')
    if (nameCache[k] !== undefined) return nameCache[k]
    var n = itemKoreanName(k)
    nameCache[k] = n
    return n
  }

  // 거래기록 라벨은 서버에서 만든 호버명이라 영어로 저장된 기록이 있다.
  // 한글 라벨(커스텀 이름 등)은 그대로 쓰고, 그 외에는 itemId 로
  // 클라이언트 언어(한글) 이름을 다시 조회한다 — 기존 기록도 한글로 보인다.
  function logDisplayName(log) {
    var label = String((log && log.label) || '').trim()
    var marker = label.length > 0 && label.charAt(label.length - 1) === '✦'
    var base = marker ? label.substring(0, label.length - 1).trim() : label
    if (base && /[가-힣]/.test(base)) return label
    var n = cachedItemName(log && log.itemId)
    if (n && n !== String((log && log.itemId) || '')) return marker ? (n + ' ✦') : n
    return label || n
  }

  var entryNameCache = {}
  function entryDisplayName(entry) {
    if (!entry) return ''
    var key = stackKey(entry.itemId, entry.componentsStr)
    if (entryNameCache[key] !== undefined) return entryNameCache[key]
    var n = ''
    try {
      var st = entryStack(entry)
      if (st && !st.isEmpty()) n = flattenStr(st.getHoverName().getString())
    } catch (e) {}
    if (!n) n = itemKoreanName(entry.itemId)
    entryNameCache[key] = n
    return n
  }

  function fitText(font, text, maxW) {
    text = String(text || '')
    try {
      if (font.width(text) <= maxW) return text
      var cut = String(font.plainSubstrByWidth(text, Math.max(0, maxW - font.width('..'))))
      return cut + '..'
    } catch (e) {
      return text.length > 6 ? text.substring(0, 5) + '..' : text
    }
  }

  // ── 컴포넌트 요약 (툴팁용) ────────────────────────────────
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var esc = false
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        cur += ch
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === '\"') inStr = false
        continue
      }
      if (ch === '\"') { inStr = true; cur += ch; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; cur += ch; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; cur += ch; continue }
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue }
      cur += ch
    }
    if (cur.length > 0 || out.length > 0) out.push(cur)
    return out
  }

  function stripNs(id) {
    var t = String(id || '')
    if (t.indexOf('minecraft:') === 0) return t.substring(10)
    return t
  }

  function romanOf(n) {
    var v = Math.floor(Number(n) || 0)
    if (!(v >= 1) || v > 10) return String(v)
    var vals = [10, 9, 5, 4, 1]
    var syms = ['X', 'IX', 'V', 'IV', 'I']
    var out = ''
    for (var i = 0; i < vals.length; i++) {
      while (v >= vals[i]) { out += syms[i]; v -= vals[i] }
    }
    return out
  }

  function enchantPairs(val) {
    var out = []
    var s = String(val || '')
    var i = 0
    while (i < s.length && out.length < 8) {
      var q = s.indexOf('\"', i)
      if (q < 0) break
      var e = s.indexOf('\"', q + 1)
      if (e < 0) break
      var id = s.substring(q + 1, e)
      var j = e + 1
      while (j < s.length && s.charAt(j) === ' ') j++
      if (s.charAt(j) !== ':') { i = e + 1; continue }
      j++
      while (j < s.length && s.charAt(j) === ' ') j++
      var num = ''
      while (j < s.length && '0123456789'.indexOf(s.charAt(j)) >= 0) { num += s.charAt(j); j++ }
      if (num) out.push(stripNs(id) + ' ' + romanOf(Number(num)))
      i = j
    }
    return out
  }

  function textOf(val) {
    var s = String(val === undefined || val === null ? '' : val).trim()
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') {
      return unquote(s)
    }
    var start = -1
    var m = s.indexOf('text:')
    if (m >= 0) start = m + 5
    else {
      var m2 = s.indexOf('\"text\"')
      if (m2 >= 0) {
        var c = s.indexOf(':', m2 + 6)
        if (c >= 0) start = c + 1
      }
    }
    if (start < 0) return ''
    var j = start
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) === '\"') return unquote(s.substring(j))
    var n = ''
    while (j < s.length && ',}]'.indexOf(s.charAt(j)) < 0) { n += s.charAt(j); j++ }
    return n.trim()
  }

  function unquote(s) {
    var out = ''
    var i = 1
    while (i < s.length) {
      var ch = s.charAt(i)
      if (ch === '\\') { out += s.charAt(i + 1); i += 2; continue }
      if (ch === '\"') break
      out += ch
      i++
    }
    return out
  }

  function countTexts(val) {
    var s = String(val || '')
    var n = 0
    var i = 0
    while (true) {
      var k = s.indexOf('text:', i)
      if (k < 0) break
      n++
      i = k + 5
    }
    return n
  }

  var COL_CUSTOM = (0xFF7A3FA8 | 0)
  var COL_ENCH = (0xFF5B3E8E | 0)
  var COL_DIM = (0xFF6B7A90 | 0)

  function componentsSummary(comps) {
    var out = []
    var raw = String(comps === undefined || comps === null ? '' : comps)
    if (!raw || raw === '[]') return out
    if (raw.charAt(0) === '[' && raw.charAt(raw.length - 1) === ']') raw = raw.substring(1, raw.length - 1)
    var parts = splitTopLevel(raw, ',')
    for (var i = 0; i < parts.length; i++) {
      var item = String(parts[i]).trim()
      if (!item) continue
      var eq = item.indexOf('=')
      var key = eq >= 0 ? item.substring(0, eq) : item
      var val = eq >= 0 ? item.substring(eq + 1) : ''
      var k = stripNs(String(key).trim())
      if (k === 'enchantments' || k === 'stored_enchantments') {
        var ents = enchantPairs(val)
        var head = (k === 'stored_enchantments') ? '인챈트(책): ' : '인챈트: '
        out.push({ text: ents.length > 0 ? (head + ents.join(', ')) : '인챈트', color: COL_ENCH })
      } else if (k === 'custom_name' || k === 'item_name') {
        var t = textOf(val)
        if (t) out.push({ text: '이름: ' + t, color: COL_CUSTOM })
      } else if (k === 'lore') {
        var n = countTexts(val)
        out.push({ text: n > 0 ? ('설명 ' + n + '줄') : '설명', color: COL_DIM })
      } else if (k === 'damage') {
        out.push({ text: '내구도 사용됨', color: COL_DIM })
      } else if (k === 'unbreakable') {
        out.push({ text: '파괴 불가', color: COL_DIM })
      } else if (k === 'attribute_modifiers') {
        out.push({ text: '능력치 수정', color: COL_DIM })
      } else if (k === 'potion_contents') {
        out.push({ text: '포션 효과', color: COL_DIM })
      } else if (k === 'dyed_color') {
        out.push({ text: '염색됨', color: COL_DIM })
      } else if (k === 'trim') {
        out.push({ text: '장식', color: COL_DIM })
      } else if (k === 'custom_data') {
        out.push({ text: '커스텀 데이터', color: COL_DIM })
      } else {
        out.push({ text: k, color: COL_DIM })
      }
    }
    return out
  }

  // 실제 아이템 툴팁(인챈트 이름 등)을 그대로 가져와 본다. 실패하면 위의 요약으로 대체한다.
  var MC_TOOLTIP_CTX = null
  var MC_TOOLTIP_FLAG = null
  var tooltipApiBroken = false

  function cleanComponent(c) {
    try {
      var s = String(c.getString())
      var out = ''
      for (var i = 0; i < s.length; i++) {
        if (s.charCodeAt(i) === 167) { i++; continue }
        out += s.charAt(i)
      }
      return out
    } catch (e) {}
    return String(c)
  }

  function realTooltipLines(stack) {
    if (tooltipApiBroken) return null
    try {
      var mc = McMinecraft.getInstance()
      if (!mc || !mc.level || !stack || stack.isEmpty()) return null
      if (!MC_TOOLTIP_CTX) {
        MC_TOOLTIP_CTX = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        MC_TOOLTIP_FLAG = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var ctx = MC_TOOLTIP_CTX.of(mc.level)
      var list = stack.getTooltipLines(ctx, mc.player, MC_TOOLTIP_FLAG.NORMAL)
      if (!list) return null
      var out = []
      for (var i = 0; i < list.size() && i < 16; i++) {
        var t = cleanComponent(list.get(i))
        if (t) out.push(t)
      }
      return out.length > 0 ? out : null
    } catch (e) {
      // 이 환경에서 툴팁 API 를 쓸 수 없으면 다시 시도하지 않고 요약으로 대체한다
      tooltipApiBroken = true
    }
    return null
  }

  var tooltipCache = {}
  var tooltipOrder = []
  function customTooltipLines(entry) {
    var out = []
    var key = stackKey(entry.itemId, entry.componentsStr)
    if (tooltipCache[key] !== undefined) return tooltipCache[key]
    var real = realTooltipLines(entryStack(entry))
    if (real && real.length > 1) {
      // 인첸트 직접 세팅이 폴백(글린트만)이면 실제 툴팁에 인첸트 줄이 없다.
      // 그때만 문자열에서 읽은 인첸트 줄을 앞에 붙인다(중복 방지).
      var TA2 = null
      try { TA2 = global.TradeAuction } catch (eTA) { TA2 = null }
      var ench = (TA2 && TA2.enchantLines) ? TA2.enchantLines(entry.componentsStr || '') : []
      for (var ei = 0; ei < ench.length && out.length < 7; ei++) {
        if (real.indexOf(ench[ei]) < 0) out.push({ text: ench[ei], color: COL_ENCH })
      }
      // 첫 줄은 아이템 이름이라 카드에서 이미 보여 주므로 건너뛴다
      for (var i = 1; i < real.length && out.length < 7; i++) {
        out.push({ text: real[i], color: COL_DIM })
      }
    } else {
      var sum = componentsSummary(entry.componentsStr)
      for (var j = 0; j < sum.length && out.length < 6; j++) out.push(sum[j])
    }
    if (tooltipOrder.length > 300) {
      tooltipCache = {}
      tooltipOrder = []
    }
    tooltipCache[key] = out
    tooltipOrder.push(key)
    return out
  }

  function stockText(stock) {
    if (stock < 0) return '무제한'
    if (stock === 0) return '품절'
    return stock + '개 남음'
  }

  function drawBoxBorder(g, x, y, w, h, col) {
    var c = (col | 0)
    g.fill(x, y, x + w, y + 1, c)
    g.fill(x, y + h - 1, x + w, y + h, c)
    g.fill(x, y, x + 1, y + h, c)
    g.fill(x + w - 1, y, x + w, y + h, c)
  }

  // ══════════════════════════════════════════════════════════════
  // v18 팔레트 — 양피지(밝음) + 월넛 목재(어두움) + 황동
  //   · 밝은 양피지 위 글씨는 6인자 drawString 의 dropShadow=false 로 또렷하게
  //   · 어두운 목재·버튼 위 글씨만 dropShadow=true
  // ══════════════════════════════════════════════════════════════
  var TH = {
    // 양피지 위 잉크
    ink: (0xFF453D33 | 0),
    inkSoft: (0xFF5A5044 | 0),
    inkFaint: (0xFF7A6F5F | 0),
    inkGold: (0xFF8A6D2F | 0),
    inkGoldHi: (0xFFA8842C | 0),
    inkGreen: (0xFF4A6B3E | 0),
    inkRed: (0xFF9E2B1E | 0),
    inkBlue: (0xFF1F4C7A | 0),
    inkPurple: (0xFF5E2E82 | 0),
    // 어두운 목재·버튼 위 크림
    cream: (0xFFE9DFCC | 0),
    creamHi: (0xFFF2EBDB | 0),
    creamDim: (0xFFCFC2AA | 0),
    creamGold: (0xFFD9B968 | 0),
    creamRed: (0xFFFFB4A0 | 0),
    // 재질
    wood: (0xFFD8CDB8 | 0),
    woodDark: (0xFF8A7F6C | 0),
    woodLine: (0xFFA99B84 | 0),
    brass: (0xFFB7A98F | 0),
    brassHi: (0xFFE6DCC8 | 0),
    brassDark: (0xFF6B5F4E | 0),
    paper: (0xFFE9DFCC | 0),
    paperEdge: (0xFFA99B84 | 0),
    paperShade: (0xFFCFC2AA | 0),
    shade: (0x55000000 | 0)
  }
  // (v17 이름 호환)
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint
  TH.gold = TH.inkGold
  TH.headText = TH.ink
  TH.headDim = TH.inkSoft


  // ══════════════════════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/ 아래 v18 세트
  //   · 하나라도 없으면 그 부분만 fill 그리기로 자동 폴백한다
  //   · blit 은 반드시 11인자(x,y,w,h,u,v,sw,sh,texW,texH)
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    panel: 'kubejs:textures/gui/shop_panel_bg.png',
    paper: 'kubejs:textures/gui/shop_parchment_bg.png',
    showcase: 'kubejs:textures/gui/shop_showcase_bg.png',
    card: 'kubejs:textures/gui/shop_card_bg.png',
    slot: 'kubejs:textures/gui/shop_slot_bg.png',
    btnGold: 'kubejs:textures/gui/shop_btn_gold.png',
    btnBronze: 'kubejs:textures/gui/shop_btn_bronze.png',
    btnDark: 'kubejs:textures/gui/shop_btn_dark.png',
    tabOn: 'kubejs:textures/gui/shop_tab_on.png',
    tabOff: 'kubejs:textures/gui/shop_tab_off.png',
    title: 'kubejs:textures/gui/shop_title_plate.png',
    modal: 'kubejs:textures/gui/shop_modal_bg.png',
    chip: 'kubejs:textures/gui/shop_chip.png',
    ribbon: 'kubejs:textures/gui/shop_ribbon_name.png',
    balance: 'kubejs:textures/gui/shop_balance_plate.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    panel: [512, 286],
    paper: [256, 256],
    showcase: [256, 176],
    card: [128, 144],
    slot: [96, 96],
    btnGold: [240, 48],
    btnBronze: [240, 48],
    btnDark: [240, 48],
    tabOn: [200, 48],
    tabOff: [200, 48],
    title: [240, 56],
    modal: [288, 200],
    chip: [96, 32],
    ribbon: [240, 40],
    balance: [200, 40],
    money: [32, 32]
  }

  var TX = { tried: false, ok: false, map: {}, n: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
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
        } catch (e1) {}
      }
      TX.ok = any
      if (!any) console.error('[Shop] v18 GUI 텍스처를 찾지 못했습니다 (기본 그리기로 표시)')
      return any
    } catch (e) {
      TX.ok = false
      return false
    }
  }

  // 11인자 blit — 목적 크기(dw,dh)와 소스 사각형(u,v,sw,sh)을 따로 준다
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
      console.error('[Shop] 텍스처 blit 실패(11인자) → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 9조각: 모서리는 cs(소스) → cd(목적) 로 줄여 그리고 가운데만 늘린다
  function txNine(g, key, x, y, w, h, cs, cd) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0], th = sz[1]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var c = Math.min(cs, Math.floor(tw / 2), Math.floor(th / 2))
    var d = Math.min(cd, Math.floor(w / 2), Math.floor(h / 2))
    if (d < 1) d = 1
    if (w < 2 * d + 2 || h < 2 * d + 2) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, d, d, 0, 0, c, c)) return false
    if (!txBlit(g, key, x + w - d, y, d, d, tw - c, 0, c, c)) return false
    if (!txBlit(g, key, x, y + h - d, d, d, 0, th - c, c, c)) return false
    if (!txBlit(g, key, x + w - d, y + h - d, d, d, tw - c, th - c, c, c)) return false
    if (!txBlit(g, key, x + d, y, w - 2 * d, d, c, 0, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x + d, y + h - d, w - 2 * d, d, c, th - c, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x, y + d, d, h - 2 * d, 0, c, c, th - 2 * c)) return false
    if (!txBlit(g, key, x + w - d, y + d, d, h - 2 * d, tw - c, c, c, th - 2 * c)) return false
    if (!txBlit(g, key, x + d, y + d, w - 2 * d, h - 2 * d, c, c, tw - 2 * c, th - 2 * c)) return false
    return true
  }

  // 3조각: 좌우 캡(capSrc→capDst) 고정, 가운데만 늘림
  function txThree(g, key, x, y, w, h, capSrc, capDst) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0], th = sz[1]
    x = Math.round(x); y = Math.round(y)
    w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var cs = Math.min(capSrc, Math.floor(tw / 2))
    var cd = Math.min(capDst, Math.floor(w / 2))
    if (cd < 1) cd = 1
    if (w < 2 * cd + 2) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, cd, h, 0, 0, cs, th)) return false
    if (!txBlit(g, key, x + w - cd, y, cd, h, tw - cs, 0, cs, th)) return false
    if (!txBlit(g, key, x + cd, y, w - 2 * cd, h, cs, 0, tw - 2 * cs, th)) return false
    return true
  }

  // ── 글씨: 항상 6인자 (dropShadow 를 직접 정한다) ──────────────
  //  Rhino 에서 6인자 drawString(Font, String, int|float, int|float, int, boolean) 은
  //  int/float 오버로드가 겹쳐 모호성 에러가 날 수 있어 시그니처를 명시한다.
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

  // 가운데 정렬 (drawCenteredString 은 그림자를 끌 수 없어 직접 계산한다)
  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(cx - font.width(s) / 2), y, color, shadow)
  }

  // 오른쪽 정렬
  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(right - font.width(s)), y, color, shadow)
  }

  // vgrad / mixColor — 텍스처가 없을 때의 폴백 그리기
  var GRAD_OK = true
  function mixColor(a, b) {
    var aa = (a >>> 24) & 0xFF
    var ba = (b >>> 24) & 0xFF
    var ar = (a >> 16) & 0xFF
    var br = (b >> 16) & 0xFF
    var ag = (a >> 8) & 0xFF
    var bg = (b >> 8) & 0xFF
    var ab = a & 0xFF
    var bb = b & 0xFF
    return ((((aa + ba) >> 1) << 24) | (((ar + br) >> 1) << 16) | (((ag + bg) >> 1) << 8) | ((ab + bb) >> 1)) | 0
  }

  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(x | 0, y | 0, (x + w) | 0, (y + h) | 0, topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error('[Shop] fillGradient 를 쓸 수 없어 단색으로 그립니다: ' + e)
      }
    }
    g.fill(x, y, x + w, y + h, mixColor(topCol, botCol))
  }

  // ══════════════════════════════════════════════════════════════
  // 화면 부품
  // ══════════════════════════════════════════════════════════════

  // 창 전체 — 월넛 목재 + 황동 코너
  function drawWindow(g, x, y, w, h) {
    try {
      g.fill(x + 2, y + 3, x + w + 2, y + h + 4, (0x55000000 | 0))
      g.fill(x + 1, y + 1, x + w + 1, y + h + 2, (0x33000000 | 0))
    } catch (e0) {}
    if (txBlit(g, 'panel', x, y, w, h, 0, 0, TEX_SIZE.panel[0], TEX_SIZE.panel[1])) return
    // 폴백: 목재 그라데이션 + 황동 테
    vgrad(g, x, y, w, h, (0xFFE9DFCC | 0), (0xFFCFC2AA | 0))
    g.fill(x, y, x + w, y + 2, TH.woodDark)
    g.fill(x, y + h - 2, x + w, y + h, TH.woodDark)
    g.fill(x, y, x + 2, y + h, TH.woodDark)
    g.fill(x + w - 2, y, x + w, y + h, TH.woodDark)
    drawBoxBorder(g, x + 2, y + 2, w - 4, h - 4, TH.brass)
    drawBoxBorder(g, x + 4, y + 4, w - 8, h - 8, TH.brassDark)
  }

  // 양피지 판 (안쪽 콘텐츠)
  function drawPaper(g, x, y, w, h) {
    if (w <= 0 || h <= 0) return false
    if (txBlit(g, 'paper', x, y, w, h, 0, 0, TEX_SIZE.paper[0], TEX_SIZE.paper[1])) {
      drawBoxBorder(g, x, y, w, h, TH.paperEdge)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x40FFFFFF | 0))
      g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, (0x30000000 | 0))
      return true
    }
    vgrad(g, x, y, w, h, (0xFFE9DFCC | 0), (0xFFD8CDB8 | 0))
    drawBoxBorder(g, x, y, w, h, TH.paperEdge)
    return true
  }

  // 아이콘 홈 (어두운 벽감)
  function drawSlotBox(g, x, y, w, h) {
    if (w <= 0 || h <= 0) return
    if (txNine(g, 'slot', x, y, w, h, 16, Math.max(3, Math.min(6, Math.floor(Math.min(w, h) / 5))))) return
    g.fill(x, y, x + w, y + h, (0xFFCFC2AA | 0))
    drawBoxBorder(g, x, y, w, h, TH.brassDark)
    drawBoxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brass)
  }

  // 상품 카드 틀
  function drawCardFrame(g, x, y, w, h, state) {
    var okTex = txBlit(g, 'card', x, y, w, h, 0, 0, TEX_SIZE.card[0], TEX_SIZE.card[1])
    if (!okTex) {
      g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x40000000 | 0))
      vgrad(g, x, y, w, h, (0xFFF2EBDB | 0), (0xFFD8CDB8 | 0))
      drawBoxBorder(g, x, y, w, h, TH.brassDark)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x60FFFFFF | 0))
    }
    if (state === 'sel') {
      drawBoxBorder(g, x, y, w, h, (0xFFC9760E | 0))
      drawBoxBorder(g, x - 1, y - 1, w + 2, h + 2, (0x88E6DCC8 | 0))
      g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x18FFB84A | 0))
    } else if (state === 'hov') {
      drawBoxBorder(g, x, y, w, h, (0xFFE8C87A | 0))
      g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x10FFFFFF | 0))
    }
  }

  // 버튼 (kind: gold / bronze / dark / red)
  function drawButton(g, font, x, y, w, h, label, opt) {
    var o = opt || {}
    var kind = o.kind || 'dark'
    var active = o.active === false ? false : true
    var hovered = Boolean(o.hovered) && active
    var key = 'btnDark'
    if (kind === 'gold') key = 'btnGold'
    else if (kind === 'bronze') key = 'btnBronze'
    else if (kind === 'red') key = 'btnDark'
    var capSrc = 18, capDst = w < 40 ? 3 : Math.max(4, Math.min(10, Math.round(h * 0.42)))
    var drew = txThree(g, key, x, y, w, h, capSrc, capDst)
    if (!drew) {
      var top = kind === 'gold' ? (0xFFF0CD78 | 0) : (kind === 'bronze' ? (0xFFEED8AA | 0) : (0xFFE8D4AC | 0))
      var bot = kind === 'gold' ? (0xFFD6A44A | 0) : (kind === 'bronze' ? (0xFFD6BC8A | 0) : (0xFFCDB280 | 0))
      if (kind === 'red') { top = (0xFF8A3A2A | 0); bot = (0xFF4A1810 | 0) }
      g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x40000000 | 0))
      vgrad(g, x, y, w, h, top, bot)
      drawBoxBorder(g, x, y, w, h, TH.woodDark)
      g.fill(x + 1, y + 1, x + w - 1, y + 2, (0x50FFFFFF | 0))
    }
    if (kind === 'red' && drew) g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x50301810 | 0))
    if (!active) {
      g.fill(x, y, x + w, y + h, (0x88141008 | 0))
    } else if (hovered) {
      g.fill(x, y, x + w, y + h, (0x24FFFFFF | 0))
      g.fill(x, y, x + w, y + 1, (0x60FFFFFF | 0))
    }
    var light = (kind !== 'red') // 양피지 버튼은 전부 밝음 — 잉크 글자
    var col = o.color !== undefined && o.color !== null ? (o.color | 0) : (light ? TH.ink : TH.cream)
    var shadow = o.shadow !== undefined && o.shadow !== null ? Boolean(o.shadow) : !light
    if (!active) {
      col = light ? (0xFF9A8558 | 0) : (0xFFAD9878 | 0)
      shadow = false
    }
    var ty = y + Math.floor((h - 8) / 2)
    var txt = fitText(font, label, w - 3)
    if (o.align === 'left') {
      drawStr(g, font, txt, x + 8, ty, col, shadow)
    } else if (o.align === 'right') {
      drawRightStr(g, font, txt, x + w - 7, ty, col, shadow)
    } else {
      drawCenterStr(g, font, txt, x + Math.floor(w / 2), ty, col, shadow)
    }
    return drew
  }

  // 왼쪽 탭 (아이콘 + 이름)
  function drawTab(g, font, x, y, w, h, label, itemId, selected, hovered) {
    var drew = txThree(g, selected ? 'tabOn' : 'tabOff', x, y, w, h, 18, 7)
    if (!drew) {
      vgrad(g, x, y, w, h, selected ? (0xFFF0CD78 | 0) : (0xFFECDCB4 | 0), selected ? (0xFFDEB660 | 0) : (0xFFD2BA8C | 0))
      drawBoxBorder(g, x, y, w, h, selected ? TH.brassHi : TH.brassDark)
    }
    if (hovered && !selected) g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x18FFFFFF | 0))
    var iy = y + Math.floor((h - 16) / 2)
    var tabSt = safeItem(itemId)
    if (tabSt) { try { g.renderItem(tabSt, x + 5, iy) } catch (eTab) {} }
    var col = TH.ink
    var sh = false
    drawStr(g, font, fitText(font, label, w - 26), x + 24, y + Math.floor((h - 8) / 2), col, sh)
    if (selected) g.fill(x + w - 3, y + 3, x + w - 1, y + h - 3, TH.brassHi)
  }

  // 제목 명판
  function drawTitlePlate(g, font, x, y, w, h, text) {
    var drew = txThree(g, 'title', x, y, w, h, 26, 12)
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFE9DFCC | 0), (0xFFDCC494 | 0))
      drawBoxBorder(g, x, y, w, h, TH.brassDark)
      drawBoxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brass)
    }
    drawCenterStr(g, font, fitText(font, text, w - 22), x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), TH.ink, false)
  }

  // 작은 칩 (재고·수량)
  function drawChip(g, font, x, y, w, h, text, col) {
    if (w <= 0) return
    // v21: 알약 반지름(16px)까지 캡에 넣어야 양 끝이 잘리지 않는다
    if (!txThree(g, 'chip', x, y, w, h, 16, Math.max(3, Math.floor(h / 2)))) {
      vgrad(g, x, y, w, h, (0xFFFFF6E2 | 0), (0xFFE8D5AE | 0))
      drawBoxBorder(g, x, y, w, h, TH.paperEdge)
    }
    drawCenterStr(g, font, text, x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), col || TH.inkSoft, false)
  }

  // 잔액 판 — v20: 왼쪽 동전 홈을 고정 폭으로 잘라 타원이 찌그러지지 않게 하고,
  //              동전은 홈 안에 작게, 글씨는 오른쪽 캡 안쪽에 여유를 두고 앉힌다
  function drawBalance(g, font, x, y, w, h, text) {
    var capL = Math.min(21, Math.floor(w / 2) - 4)
    if (capL < 6) capL = 6
    var capR = Math.min(20, w - capL - 8)
    if (capR < 4) capR = 4
    var midW = w - capL - capR
    var drew = midW >= 4
    if (drew) {
      drew = txBlit(g, 'balance', x, y, capL, h, 0, 0, 48, 40)
      if (drew) drew = txBlit(g, 'balance', x + capL, y, midW, h, 48, 0, 104, 40)
      if (drew) drew = txBlit(g, 'balance', x + capL + midW, y, capR, h, 152, 0, 48, 40)
    }
    if (!drew) {
      vgrad(g, x, y, w, h, (0xFFF6E8C8 | 0), (0xFFDEC696 | 0))
      drawBoxBorder(g, x, y, w, h, TH.brass)
    }
    //  잔액 판 동전 홈(왼쪽 21px) 가운데에 16px 화폐 아이콘 (32→16 = 정확히 2:1)
    var coinS = h >= 16 ? 16 : 8
    var coinX = x + Math.round(capL * 0.42) - Math.round(coinS / 2)
    var coinY = y + Math.round((h - coinS) / 2)
    drawMoneyIcon(g, coinX, coinY, coinS)
    var tx = x + capL + 5
    var tw = (x + w - capR - 3) - tx
    if (tw < 8) tw = 8
    drawStr(g, font, fitText(font, text, tw), tx, y + Math.floor((h - 8) / 2), TH.inkGold, false)
  }

  function drawCloseBtn(g, font, x, y, size, hovered) {
    var s = size || 12
    if (hovered) {
      vgrad(g, x, y, s, s, (0xFFB05A42 | 0), (0xFF7A2A18 | 0))
    } else {
      vgrad(g, x, y, s, s, (0xFFECDCB4 | 0), (0xFFD2BA8C | 0))
    }
    drawBoxBorder(g, x, y, s, s, hovered ? (0xFFE6DCC8 | 0) : TH.brassDark)
    // ✕ 글리프 대신 두 줄로 그린다 (폰트에 없어도 안 깨진다)
    var pad2 = Math.max(3, Math.floor(s / 4))
    var x0 = x + pad2, y0 = y + pad2, x1 = x + s - pad2, y1 = y + s - pad2
    var xc = hovered ? TH.creamHi : TH.inkSoft
    for (var i = 0; i <= x1 - x0; i++) {
      var t = (x1 === x0) ? 0 : i / (x1 - x0)
      var yy = Math.round(y0 + (y1 - y0) * t)
      g.fill(x0 + i, yy, x0 + i + 1, yy + 1, xc)
      g.fill(x0 + i, y1 - (yy - y0), x0 + i + 1, y1 - (yy - y0) + 1, xc)
    }
  }

  // ★ 픽셀 별 (9x9) — 폰트 글리프에 기대지 않는다
  //   v22: 7x7 → 9x9 + 1px 진한 외곽선. 양피지·카드 모서리 리벳처럼 비슷한 색 위에서도 형태가 선다.
  var STAR_ROWS = [
    '000010000',
    '000111000',
    '001111100',
    '111111111',
    '011111110',
    '001111100',
    '001101100',
    '011000110',
    '110000011'
  ]
  var STAR_PX = 9
  var STAR_ON = (0xFFFFC33C | 0)      // 활성: 진한 황금
  var STAR_ON_HI = (0xFFFFE894 | 0)   // 활성: 윗부분 하이라이트
  var STAR_OFF = (0xFFF7ECCE | 0)     // 해제: 밝은 크림
  var STAR_OFF_HI = (0xFFFFFCF0 | 0)
  var STAR_EDGE_ON = (0xFF3A2204 | 0)   // 외곽선 (활성)
  var STAR_EDGE_OFF = (0xFF4A3212 | 0)  // 외곽선 (해제)
  var STAR_HI = true

  function starPix(y, x) {
    if (y < 0 || x < 0 || y >= STAR_PX || x >= STAR_PX) return false
    return STAR_ROWS[y].charAt(x) === '1'
  }
  function starNear(y, x, n) {
    var r = n || 1
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        if (starPix(y + dy, x + dx)) return true
      }
    }
    return false
  }
  // 픽셀 격자를 가로줄(run)로 미리 풀어 둔다 — 프레임마다 픽셀 수만큼 fill 하지 않게
  //   edge: 별 바로 바깥 1px 테 / glow: 테 바깥 1px (호버 빛)
  function starRuns(kind) {
    var out = []
    var lo = -3, hi = STAR_PX + 2
    for (var y = lo; y <= hi; y++) {
      var x = lo
      while (x <= hi) {
        if (!starCell(kind, y, x)) { x++; continue }
        var s = x
        while (x <= hi && starCell(kind, y, x)) x++
        out.push([s, y, x - s])
      }
    }
    return out
  }
  function starCell(kind, y, x) {
    if (starPix(y, x)) return kind === 'core'
    if (starNear(y, x, 1)) return kind === 'edge'
    if (starNear(y, x, 2)) return kind === 'glow'
    return false
  }
  var STAR_EDGE_RUNS = starRuns('edge')
  var STAR_GLOW_RUNS = starRuns('glow')
  var STAR_CORE_RUNS = starRuns('core')

  function drawStar(g, x, y, on, col) {
    var base = on ? ((col | 0) || (STAR_ON | 0)) : (STAR_OFF | 0)
    var hi = on ? (STAR_ON_HI | 0) : (STAR_OFF_HI | 0)
    var edge = on ? (STAR_EDGE_ON | 0) : (STAR_EDGE_OFF | 0)
    var i, r
    for (i = 0; i < STAR_EDGE_RUNS.length; i++) {
      r = STAR_EDGE_RUNS[i]
      g.fill(x + r[0], y + r[1], x + r[0] + r[2], y + r[1] + 1, edge)
    }
    for (i = 0; i < STAR_CORE_RUNS.length; i++) {
      r = STAR_CORE_RUNS[i]
      g.fill(x + r[0], y + r[1], x + r[0] + r[2], y + r[1] + 1, (STAR_HI && r[1] <= 2) ? hi : base)
    }
  }

  // 즐겨찾기 별 판 — plate 를 켜면 어두운 가죽 판 위에 얹고, 끄면 양피지에 바로 얹는다.
  //   카드처럼 좁은 곳은 판 없이 별만, 전시대처럼 넓은 곳은 판을 써서 클릭 영역을 드러낸다.
  function drawFavPlate(g, x, y, w, h, on, hovered, plate) {
    var sx = x + Math.floor((w - STAR_PX) / 2)
    var sy = y + Math.floor((h - STAR_PX) / 2)
    var i, r
    if (plate) {
      g.fill(x, y, x + w, y + h, on ? (0xF23A2810 | 0) : (0xE6261D12 | 0))
      var bc = hovered ? (0xFFFFE9A8 | 0) : (on ? (0xFFE8B84A | 0) : (0xFF9C7C46 | 0))
      drawBoxBorder(g, x, y, w, h, bc)
      if (hovered) g.fill(x + 1, y + 1, x + w - 1, y + h - 1, (0x24FFF3C4 | 0))
    } else if (hovered) {
      // 호버 — 별 둘레에 은은한 황금 빛 (판 없이도 누를 수 있는 곳이 보이게)
      for (i = 0; i < STAR_GLOW_RUNS.length; i++) {
        r = STAR_GLOW_RUNS[i]
        g.fill(sx + r[0], sy + r[1], sx + r[0] + r[2], sy + r[1] + 1, (0x5CFFC850 | 0))
      }
    }
  }

  // 삼각형 (dir: up / down / left / right)
  function drawTri(g, x, y, size, dir, col) {
    var s = Math.max(3, size | 0)
    var c = (col | 0)
    for (var i = 0; i < s; i++) {
      if (dir === 'up') g.fill(x + i, y + i, x + s - i, y + i + 1, c)
      else if (dir === 'down') g.fill(x + i, y + s - 1 - i, x + s - i, y + s - i, c)
      else if (dir === 'left') g.fill(x + i, y + i, x + i + 1, y + s - i, c)
      else g.fill(x + s - 1 - i, y + i, x + s - i, y + s - i, c)
    }
  }

  // 새로고침 아이콘 (원형 화살표)
  function drawRefreshIcon(g, x, y, size, col) {
    var s = Math.max(7, size | 0)
    var c = (col | 0)
    var cx = x + Math.floor(s / 2)
    var cy = y + Math.floor(s / 2)
    var r = Math.floor(s / 2)
    var pts = [[0, -r], [1, -r + 1], [2, -r + 1], [-1, -r], [-2, -r + 1],
               [r - 1, -2], [r, -1], [r, 1], [r - 1, 2],
               [2, r - 1], [1, r], [-1, r], [-2, r - 1],
               [-r + 1, -2], [-r + 1, -1], [-r + 1, 0], [-r + 1, 1]]
    for (var i = 0; i < pts.length; i++) {
      g.fill(cx + pts[i][0], cy + pts[i][1], cx + pts[i][0] + 1, cy + pts[i][1] + 1, c)
    }
    drawTri(g, cx + r - 3, cy - 3, 4, 'up', c)
  }

  // 화폐 아이콘 — 상점·강화가 같은 스팀펑크 황동 동전(money_won.png)을 쓴다
  function drawMoneyIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 9))
    if (txBlit(g, 'money', x, y, s, s, 0, 0, 32, 32)) return true
    drawCoinIcon(g, x, y)
    return false
  }

  // 텍스처가 없을 때만 쓰는 옛 그림 (같은 황동 동전 인상)
  function drawCoinIcon(g, x, y) {
    g.fill(x + 1, y, x + 4, y + 1, (0xFFC9902A | 0))
    g.fill(x, y + 1, x + 5, y + 6, (0xFFD6A22A | 0))
    g.fill(x + 1, y + 6, x + 4, y + 7, (0xFFC9902A | 0))
    g.fill(x + 1, y + 2, x + 3, y + 3, (0xFF8A5A00 | 0))
    g.fill(x + 3, y + 4, x + 5, y + 6, (0xFF8A6A1A | 0))
  }

  // 카드 폭이 모자랄 때 쓰는 짧은 금액 (999,999 → 100만)
  function compactMoney(n) {
    var v = Math.floor(Number(n) || 0)
    if (v >= 10000) {
      var tenK = v / 10000
      if (tenK >= 100) return String(Math.round(tenK)) + '만'
      var s = String(Math.round(v / 1000) / 10)
      if (s.length > 2 && s.substring(s.length - 2) === '.0') s = s.substring(0, s.length - 2)
      return s + '만'
    }
    return SHARED.formatMoney(v)
  }

  // 큰 아이템 (전시대 연출) — pose 확대로 16px 를 키운다
  function drawBigItem(g, stack, cx, cy, scale) {
    var s = Number(scale) || 2
    var half = 8 * s
    try {
      g.pose().pushPose()
      try {
        g.pose().translate(cx - half, cy - half, 120)
        g.pose().scale(s, s, 1)
        g.renderItem(stack, 0, 0)
      } finally {
        g.pose().popPose()
      }
      return true
    } catch (e) {
      try { g.renderItem(stack, Math.round(cx - 8), Math.round(cy - 8)) } catch (e2) {}
      return false
    }
  }

  // 여러 줄 글씨 (양피지 위, 폭에 맞춰 자름)
  function wrapLines(font, text, maxW, maxLines) {
    var src = String(text === undefined || text === null ? '' : text)
    var out = []
    if (!src) return out
    var lines = src.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var rest = String(lines[i])
      while (rest.length > 0 && out.length < maxLines) {
        if (font.width(rest) <= maxW) {
          out.push(rest)
          rest = ''
          break
        }
        var cut = Math.max(1, Math.floor(rest.length * maxW / Math.max(1, font.width(rest))))
        while (cut > 1 && font.width(rest.substring(0, cut)) > maxW) cut--
        out.push(rest.substring(0, cut))
        rest = rest.substring(cut)
      }
      if (out.length >= maxLines) break
    }
    if (out.length > maxLines) out = out.slice(0, maxLines)
    return out
  }

  // 툴팁 (양피지 + 잉크 글씨)
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var lw = font.width(String(lines[i].text))
      if (lw > maxW) maxW = lw
    }
    var boxW = maxW + 12
    var boxH = lines.length * 11 + 8
    var tx = mx + 10
    var ty = my - 10
    if (tx + boxW > sw - 4) tx = mx - boxW - 10
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    g.pose().pushPose()
    try {
      g.pose().translate(0, 0, 400)
      g.fill(tx - 1, ty - 1, tx + boxW + 2, ty + boxH + 3, (0x50000000 | 0))
      if (!txNine(g, 'paper', tx - 1, ty - 1, boxW + 2, boxH + 2, 20, 3)) {
        vgrad(g, tx, ty, boxW, boxH, (0xFFF8EED8 | 0), (0xFFE7D5B0 | 0))
      }
      drawBoxBorder(g, tx - 1, ty - 1, boxW + 2, boxH + 2, TH.paperEdge)
      drawBoxBorder(g, tx, ty, boxW, boxH, (0xFFFFF8E4 | 0))
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 5, ty + 5 + j * 11, (lines[j].color | 0), false)
      }
    } finally {
      g.pose().popPose()
    }
  }

  NetworkEvents.dataReceived('shop:open', event => {
    var d = event.data
    var mc = McMinecraft.getInstance()

    // v13: 장바구니 서버 저장이 한 번 실패하면(구버전 서버 등) 이 화면에서는 더 보내지 않는다
    var cartSaveBroken = false

    var shopItems = parseShopText(joinedText(d, 'shopText'))
    var cartText = nbtStr(d, 'cartText')
    // 생활 숙련 판매 배율 갱신 (구버전 서버면 기본 100% 유지)
    var pctIn = Math.floor(nbtNum(d, 'lifeSellPct', 100))
    lifeSellPctDisplay = (pctIn >= 1 && pctIn <= 1000) ? pctIn : 100

    var state = {
      balance: nbtNum(d, 'balance', 0),
      isOp: nbtBool(d, 'isOp'),
      selfName: unescapeField(nbtStr(d, 'selfName')),
      shopItems: shopItems,
      invCounts: parseInvCounts(joinedText(d, 'invCountsText')),
      heldItemId: nbtStr(d, 'heldItemId'),
      heldItemComponents: unescapeField(joinedText(d, 'heldItemComponents')),
      heldItemName: flattenStr(unescapeField(nbtStr(d, 'heldItemName'))),
      statusMsg: nbtStr(d, 'statusMsg'),
      clearCart: nbtBool(d, 'clearCart'),
      favs: parseFavs(joinedText(d, 'favsText')),
      logs: parseLogs(joinedText(d, 'logsText')),
      tab: 'browse',
      category: 'all',
      adminCategory: 'all',
      sortMode: 'default',
      filterMode: 'all',
      page: 0,
      totalPages: 1,
      adminPage: 0,
      adminTotalPages: 1,
      logPage: 0,
      logTotalPages: 1,
      cartPage: 0,
      cartTotalPages: 1,
      searchText: '',
      logSearchText: '',
      editId: '',
      editName: '',
      editComponents: '',
      editRate: 100,
      draftComponents: '',
      adminIdWatched: '',
      adminUnlimited: false,
      adminDynamic: false,
      adminBadge: '',
      logScope: 'all',
      // v13: 서버에 저장돼 있던 장바구니로 복원한다 (새로 열 때만 — activeRefresh 는 아래에서 처리)
      cart: cartFromText(cartText, shopItems),
      modalItem: null
    }

    if (state.clearCart) state.cart = []

    if (activeRefresh) {
      activeRefresh(state)
      return
    }

    // v13: 복원하면서 지금 상점에 없는 상품을 걸러 냈다면 서버 장바구니도 같이 정리한다
    if (!state.clearCart && cartTextOf(state.cart) !== cartText) saveCart()

    var searchBox = null
    var logSearchBox = null
    var adminIdBox = null
    var adminCntBox = null
    var adminBuyBox = null
    var adminSellBox = null
    var adminStockBox = null
    var qtyBox = null
    var pendingFocus = false
    var clickAreas = []
    var qtyRedrawBroken = false

    // ══════════════════════════════════════════════════════════════
    // v18 레이아웃 — 화면을 꽉 채우는 창 (좌: 탭 / 중앙: 4×3 카드 / 우: 상세·구매)
    //   · 디자인 시안(418×235)의 16:9 비율을 유지하며 화면에 맞춰 키운다
    // ══════════════════════════════════════════════════════════════
    function layoutOf(width, height) {
      var pad = 5
      var pw = Math.min(760, width - 8, Math.round((height - 8) * 1.80))
      if (!(pw > 120)) pw = Math.max(160, width - 4)
      var ph = Math.round(pw / 1.80)
      if (ph > height - 4) {
        ph = Math.max(120, height - 4)
        pw = Math.round(ph * 1.80)
      }
      var px = Math.floor((width - pw) / 2)
      var py = Math.floor((height - ph) / 2)
      var headerH = Math.max(18, Math.min(26, Math.round(ph * 0.105)))
      // v20: 헤더 띠 — 명판·검색칸·잔액 판·닫기 버튼이 모두 이 안에서 수직 중앙 정렬된다
      var barX = px + 4
      var barW = pw - 8
      var barH = Math.max(12, headerH - 5)
      var barY = py + 4 + Math.floor((headerH - 1 - barH) / 2)
      var searchY = barY
      var searchH = Math.max(10, barH - 3)
      var tabW = Math.max(50, Math.min(74, Math.round(pw * 0.145)))
      var tabH = Math.max(18, Math.min(24, Math.round(ph * 0.088)))
      var tabGap = 4
      var tabX = px + pad + 1
      var tabY = py + headerH + 3
      var rpw = Math.max(100, Math.min(180, Math.round(pw * 0.325)))
      var rpx = px + pw - pad - 1 - rpw
      var top = py + headerH + 3
      var bot = py + ph - pad - 1
      var cx = tabX + tabW + 6
      var cw = rpx - 6 - cx
      var cwFull = px + pw - pad - 1 - cx
      var catH = Math.max(11, Math.min(15, Math.round(ph * 0.055)))
      var bottomH = Math.max(13, Math.min(20, Math.round(ph * 0.070)))
      var gridTop = top + catH + 4
      var statusH = 15 // 안내문 칩 전용 띠 (카드 가격을 가리지 않게 항상 비워 둔다)
      var gridBot = bot - bottomH - statusH - 2
      // v21: 제목 명판은 왼쪽 위 모서리 장식(패널 텍스처 512 중 x 7~37 = 창 폭의 7.2%)을
      //      피해서 안쪽으로. 창이 커지면 장식도 같이 커지므로 고정 px 이 아니라 비례로 잡는다
      var tight = pw < 430
      var titleX = px + Math.round(pw * 0.0723) + (tight ? 4 : 8)
      var titleW = Math.min(126, Math.round(pw * 0.26))
      if (tight) titleW = Math.max(62, titleW)
      var searchX = titleX + titleW + (tight ? 8 : 10)
      var searchW = Math.max(56, Math.min(168, Math.round(pw * 0.24)))
      var rightReserve = tight ? 150 : 222
      if (searchX + searchW > px + pw - rightReserve) searchW = Math.max(52, px + pw - rightReserve - searchX)
      return {
        px: px, py: py, pw: pw, ph: ph, pad: pad,
        headerH: headerH, barX: barX, barW: barW, barH: barH, barY: barY,
        searchY: searchY, searchH: searchH,
        tabX: tabX, tabY: tabY, tabW: tabW, tabH: tabH, tabGap: tabGap,
        rpx: rpx, rpw: rpw, cx: cx, cy: top, cw: cw, cwFull: cwFull,
        top: top, bot: bot, catH: catH, bottomH: bottomH, statusH: statusH,
        gridTop: gridTop, gridBot: gridBot,
        titleX: titleX, titleW: titleW, searchX: searchX, searchW: searchW
      }
    }

    function modalGeom(p) {
      var mw = Math.min(300, Math.max(230, p.pw - 120))
      var mh = 178
      if (mh > p.ph - 30) mh = p.ph - 30
      return {
        w: mw,
        h: mh,
        x: p.px + Math.floor((p.pw - mw) / 2),
        y: p.py + Math.floor((p.ph - mh) / 2)
      }
    }

    // 모달 바탕 (양피지 + 황동 테)
    function drawModalBg(g, x, y, w, h) {
      g.fill(x + 2, y + 3, x + w + 2, y + h + 4, (0x55000000 | 0))
      if (txBlit(g, 'modal', x, y, w, h, 0, 0, TEX_SIZE.modal[0], TEX_SIZE.modal[1])) return
      vgrad(g, x, y, w, h, (0xFFF8EED8 | 0), (0xFFE7D5B0 | 0))
      drawBoxBorder(g, x, y, w, h, TH.paperEdge)
      drawBoxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brass)
    }

    function catLabel(id) {
      for (var i = 0; i < CATEGORIES.length; i++) {
        if (CATEGORIES[i].id === id) return CATEGORIES[i].label
      }
      return '기타'
    }

    var hoverTip = null
    function setTip(lines) { hoverTip = lines }

    // ── 상단 바: 제목 · 잔액 · 닫기 (검색칸은 위젯) ──────────────
    function drawTopBar(g, font, L, mx, my) {
      var px = L.px, py = L.py, pw = L.pw
      var barX = L.barX, barW = L.barW, barH = L.barH, barY = L.barY

      // v21: 헤더 띠 패치를 없앴다 — 다른 목재를 덮어씌우면 그 네모 경계가 오히려 보였다.
      //      패널 텍스처 자체를 고쳐(오른쪽 위 모서리 장식 정리) 헤더가 한 장의 목재로 이어진다.
      drawTitlePlate(g, font, L.titleX, barY, L.titleW, barH, '서버 상점')

      // 검색칸 자리 (위젯이 그 위에 그려진다) — 홈 + 황동 테
      //  v21: 검색칸은 '상점' 탭에서만 보이므로, 다른 탭에서는 빈 홈만 남지 않게 그리지 않는다
      var sx = L.searchX, sy = L.searchY, sw = L.searchW, sh = L.searchH
      if (state.tab === 'browse') {
        g.fill(sx - 2, sy - 2, sx + sw + 2, sy + sh + 2, (0x66000000 | 0))
        g.fill(sx - 1, sy - 1, sx + sw + 1, sy + sh + 1, (0xFFF8EED4 | 0))
        drawBoxBorder(g, sx - 2, sy - 2, sw + 4, sh + 4, TH.brassDark)
        drawBoxBorder(g, sx - 1, sy - 1, sw + 2, sh + 2, (0x60B7A98F | 0))
      }

      var balStr = SHARED.formatMoney(state.balance) + '원'
      // v20: 왼쪽 동전 홈(21px) + 오른쪽 캡(20px) + 여유분만큼 자리를 비워 둔다
      var balW = Math.min(184, Math.max(78, font.width(balStr) + 58))
      var balH = Math.min(barH, 18)
      var closeS = Math.min(barH, 18)
      var closeX = px + pw - 8 - closeS
      var closeY = barY + Math.floor((barH - closeS) / 2)
      var balX = closeX - 6 - balW
      var balY = barY + Math.floor((barH - balH) / 2)
      drawBalance(g, font, balX, balY, balW, balH, balStr)

      var closeHov = hit(mx, my, closeX, closeY, closeS, closeS)
      drawCloseBtn(g, font, closeX, closeY, closeS, closeHov)
      clickAreas.push({
        x: closeX, y: closeY, w: closeS, h: closeS,
        fn: () => { activeRefresh = null; activeMarket = null; mc.setScreen(null) }
      })
    }

    // ── 왼쪽 탭 ─────────────────────────────────────────────────
    function drawTabs(g, font, L, mx, my) {
      var tabs = [
        { id: 'browse', label: '상점', item: 'minecraft:chest' },
        { id: 'cart', label: '장바구니', item: 'minecraft:hopper' },
        { id: 'logs', label: '거래기록', item: 'minecraft:written_book' }
      ]
      if (state.isOp) tabs.push({ id: 'admin', label: '상점관리', item: 'minecraft:command_block' })
      for (var i = 0; i < tabs.length; i++) {
        var tb = tabs[i]
        var tbY = L.tabY + i * (L.tabH + L.tabGap)
        var tbHov = hit(mx, my, L.tabX, tbY, L.tabW, L.tabH)
        drawTab(g, font, L.tabX, tbY, L.tabW, L.tabH, tb.label, tb.item, state.tab === tb.id, tbHov)
        ;(function (tabId, tabY) {
          clickAreas.push({
            x: L.tabX, y: tabY, w: L.tabW, h: L.tabH,
            fn: () => {
              state.tab = tabId
              state.modalItem = null
              if (tabId === 'browse') state.page = 0
              if (tabId === 'logs') state.logPage = 0
              if (tabId === 'cart') state.cartPage = 0
            }
          })
        })(tb.id, tbY)
        if (tb.id === 'cart' && state.cart.length > 0) {
          var bdgTxt = String(state.cart.length)
          var bdgW = Math.min(18, Math.max(9, font.width(bdgTxt) + 5))
          var bdgX = L.tabX + L.tabW - bdgW - 2
          var bdgY = tbY + 1
          g.fill(bdgX, bdgY, bdgX + bdgW, bdgY + 10, (0xFF8E2A1E | 0))
          drawBoxBorder(g, bdgX, bdgY, bdgW, 10, TH.brassHi)
          drawCenterStr(g, font, bdgTxt, bdgX + Math.floor(bdgW / 2), bdgY + 1, TH.creamHi, true)
        }
      }
    }

    // ── 상점 탭: 카테고리 · 4×3 카드 · 페이지 ─────────────────────
    function filteredList() {
      var q = String(state.searchText || '').trim().toLowerCase()
      var out = []
      for (var i = 0; i < state.shopItems.length; i++) {
        var it = state.shopItems[i]
        if (state.category !== 'all' && it.category !== state.category) continue
        if (state.filterMode === 'sellable' && !(it.sellPrice > 0)) continue
        if (state.filterMode === 'fav' && !state.favs[it.id]) continue
        if (state.sortMode === 'hot' && it.badge !== 'hot') continue
        if (state.sortMode === 'pick' && it.badge !== 'pick') continue
        var nm = entryDisplayName(it)
        if (q && nm.toLowerCase().indexOf(q) < 0 && String(it.itemId).toLowerCase().indexOf(q) < 0) continue
        out.push({ raw: it, name: nm })
      }
      if (state.sortMode === 'low') out.sort((a, b) => buyUnitPrice(a.raw) - buyUnitPrice(b.raw))
      else if (state.sortMode === 'high') out.sort((a, b) => buyUnitPrice(b.raw) - buyUnitPrice(a.raw))
      return out
    }

    // 즐겨찾기 별 자리 — 그리기·클릭이 같은 식을 쓴다.
    //   카드 테두리 안쪽으로 4px(오른쪽 위는 슬롯 테두리 안쪽 3px) 들어간 자리라
    //   별이 카드 테두리·모서리 리벳에 반쯤 걸쳐 보이지 않는다.
    var FAV_INSET = 4
    function favRect(x, y, w) {
      // 별(9px) + 외곽선(1px) = 11px 가 들어가고, 판을 쓰면 1px 여백까지 남는 최소 크기
      var pw = Math.min(14, Math.max(12, Math.round(w * 0.26)))
      var ph = pw - 1
      var fx = x + w - FAV_INSET - pw
      if (fx < x + 4) fx = x + 4
      return { x: fx, y: y + FAV_INSET, w: pw, h: ph }
    }

    // 카드 한 장
    function drawCard(g, font, x, y, w, h, entry, obj, selected, hovered, mx, my) {
      var invN = invCount(obj)
      var bStyle = badgeStyle(obj.badge)
      drawCardFrame(g, x, y, w, h, selected ? 'sel' : (hovered ? 'hov' : 'normal'))

      // v21: 카드 아래 테두리와 가격 줄 사이를 3px 띄운다 (예전엔 가격 밑동이 테두리에 닿았다)
      var priceY = y + h - 12
      var chipH = 11
      var chipY = priceY - 13
      var nameY = chipY - 11
      var wellY = y + 4
      var wellX = x + 4
      var wellW = w - 8
      var wellH = Math.max(12, nameY - 2 - wellY)
      drawSlotBox(g, wellX, wellY, wellW, wellH)

      // v20: 인기/추천 배지 자리를 먼저 잡는다 — 슬롯 테두리 안쪽에 앉히고 아이콘은 배지에 가리지 않게
      var bdgLabel = badgeLabel(obj.badge)
      var bTxt = ''
      if (bdgLabel) {
        // 배지 이름 + 아이콘(16px) + 여백이 슬롯 안에 다 들어갈 때만 글자까지 보여 준다
        bTxt = (font.width(bdgLabel) + 4 + 26 > wellW) ? String(bdgLabel).charAt(0) : bdgLabel
      }
      var bTagW = bTxt ? (font.width(bTxt) + 4) : 0

      // 아이콘 (홈이 넉넉하면 키워서) — 배지가 있으면 배지에 가리지 않을 만큼만 옮긴다
      var isc = (wellH >= 46 && wellW >= 46) ? 2 : ((wellH >= 30 && wellW >= 34) ? 1.5 : 1)
      var iconHalf = Math.round(8 * isc)
      var wellCX = wellX + Math.floor(wellW / 2)
      var bRight = wellX + 2 + bTagW + 1
      if (bTagW > 0 && wellCX - iconHalf < bRight) {
        wellCX = bRight + iconHalf
        var maxCX = wellX + wellW - 2 - iconHalf
        if (wellCX > maxCX) wellCX = maxCX
      }
      var wellCY = wellY + Math.floor(wellH / 2)
      if (isc > 1) {
        drawBigItem(g, entryStack(obj), wellCX, wellCY, isc)
      } else {
        g.renderItem(entryStack(obj), wellCX - 8, wellCY - 8)
      }

      // 등급 색 아이콘 발광
      if (obj.rarity === 'epic' || obj.rarity === 'rare' || obj.rarity === 'uncommon') {
        var rc = rarityHex(obj.rarity)
        var gaL = obj.rarity === 'epic' ? 0.20 : (obj.rarity === 'rare' ? 0.15 : 0.10)
        var ga = Math.floor(gaL * 255)
        g.fill(x + 5, wellCY - 1, x + w - 5, wellCY + 1, (((ga << 24) | (rc & 0x00FFFFFF)) | 0))
      }

      // 인기/추천 배지 — 슬롯 안쪽 왼쪽 위 (카드·슬롯 테두리를 가로지르지 않는다)
      if (bTagW > 0) drawTag(g, font, wellX + 2, wellY + 2, bTxt, bStyle, 9, 4)

      // 즐겨찾기 별 (오른쪽 위) — 카드 테두리·리벳에 걸치지 않는 자리에 크게, 외곽선까지 그린다
      var favOn = Boolean(state.favs[obj.id])
      var fr = favRect(x, y, w)
      var starHov = !state.modalItem && hit(mx, my, fr.x, fr.y, fr.w, fr.h)
      drawFavPlate(g, fr.x, fr.y, fr.w, fr.h, favOn, starHov, false)
      drawStar(g, fr.x + Math.floor((fr.w - STAR_PX) / 2), fr.y + Math.floor((fr.h - STAR_PX) / 2), favOn, STAR_ON)

      // 시세 등락 (변동 상품) — 아이콘 홈 오른쪽 아래
      var rt = rateText(obj)
      if (rt) {
        var rc = rateColor(obj)
        var dd = rateDelta(obj)
        var rtTxt = dd === 0 ? '0%' : (dd > 0 ? '+' + dd + '%' : dd + '%')
        var rtW = Math.min(w - 14, font.width(rtTxt) + 9)
        var rtX = wellX + wellW - 2 - rtW
        var rtY = wellY + wellH - 11
        g.fill(rtX - 1, rtY - 1, wellX + wellW - 2, rtY + 9, (0xCCE9DFCC | 0))
        if (dd > 0) drawTri(g, rtX, rtY + 3, 5, 'up', (0xFFE06A3A | 0))
        else if (dd < 0) drawTri(g, rtX, rtY + 3, 5, 'down', (0xFF5AC892 | 0))
        else g.fill(rtX, rtY + 5, rtX + 4, rtY + 6, (0xFFD8C8A0 | 0))
        drawStr(g, font, fitText(font, rtTxt, rtW - 8), rtX + 7, rtY, rc, true)
      }
      // 수량 — 홈 왼쪽 아래 (개당 거래라 count 는 1 이므로 표시되지 않는다)
      if (Number(obj.count) > 1) {
        drawStr(g, font, 'x' + obj.count, wellX + 3, wellY + wellH - 11, TH.inkSoft, false)
      }

      // 이름
      drawCenterStr(g, font, fitText(font, entry.name, w - 4), x + Math.floor(w / 2), nameY, rarityHex(obj.rarity), false)

      // 재고 칩
      var stStock = Number(obj.stock)
      if (isNaN(stStock)) stStock = -1
      var chipTxt = stStock < 0 ? '무제한' : (stStock === 0 ? '품절' : '재고 ' + stStock)
      var chipW = Math.min(w - 6, font.width(chipTxt) + 9)
      var chipCol = stStock === 0 ? TH.inkRed : (stStock > 0 && stStock <= 5 ? TH.inkGoldHi : TH.inkSoft)
      drawChip(g, font, x + Math.floor((w - chipW) / 2), chipY, chipW, chipH, fitText(font, chipTxt, chipW - 6), chipCol)

      // 가격 (화폐 아이콘 + 숫자) — 아이콘 폭까지 넣어 가운데 정렬
      var isBuy = buyUnitPrice(obj) > 0
      var pValue = isBuy ? buyUnitPrice(obj) : sellUnitPrice(obj)
      var pCol = isBuy ? TH.inkGold : TH.inkGreen
      var iconS = 8
      var pTxt = SHARED.formatMoney(pValue) + '원'
      var room = w - 12
      if (font.width(pTxt) > room - iconS - 6) pTxt = compactMoney(pValue) + '원'
      var pW = font.width(pTxt) + iconS + 4
      var pX = x + Math.floor((w - pW) / 2)
      drawMoneyIcon(g, pX, priceY - 1, iconS)
      drawStr(g, font, pTxt, pX + iconS + 3, priceY, pCol, false)

      // 품절
      if (stStock === 0) {
        g.fill(x + 4, wellY + 2, x + w - 4, wellY + wellH - 2, (0x66F0D0C0 | 0))
        drawBoxBorder(g, x + 4, wellY + 2, w - 8, wellH - 4, (0x99A02A1E | 0))
        drawCenterStr(g, font, '품절', x + Math.floor(w / 2), wellCY - 4, TH.inkRed, true)
      }

      if (hovered) {
        var lines = [{ text: entry.name + (obj.componentsStr ? ' ✦' : ''), color: rarityHex(obj.rarity) }]
        if (bdgLabel) lines.push({ text: bdgLabel + ' 상품', color: badgeColor(obj.badge) })
        if (obj.componentsStr) {
          var extra = customTooltipLines(obj)
          for (var xi = 0; xi < extra.length; xi++) lines.push(extra[xi])
        }
        lines.push({ text: obj.buyPrice > 0 ? ('구매가: ' + SHARED.formatMoney(buyUnitPrice(obj)) + '원') : '구매가: 불가', color: obj.buyPrice > 0 ? TH.inkGold : TH.inkFaint })
        lines.push({ text: obj.sellPrice > 0 ? ('판매가: ' + SHARED.formatMoney(sellUnitPrice(obj)) + '원') : '판매가: 불가', color: obj.sellPrice > 0 ? TH.inkGreen : TH.inkFaint })
        if (parseDynamic(obj.dynamic) === 1) {
          lines.push({ text: '시세변동: ' + rt + ' (현재 ' + rateOf(obj) + '%) · 1시간마다 자동 변동', color: rateColor(obj) })
        }
        lines.push({ text: '재고: ' + (obj.stock < 0 ? '무제한' : (obj.stock === 0 ? '품절' : obj.stock + '개')), color: TH.inkGreen })
        lines.push({ text: '보유: ' + invN + '개', color: TH.ink })
        if (obj.buyPrice > 0 && obj.sellPrice <= 0) lines.push({ text: '구매전용 상품', color: TH.inkGoldHi })
        if (obj.buyPrice <= 0 && obj.sellPrice > 0) lines.push({ text: '판매전용 상품', color: TH.inkGreen })
        lines.push({ text: '클릭하여 선택 · 더블클릭하면 상세 창', color: TH.inkFaint })
        setTip(lines)
      }
    }

    function drawBrowseTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cw
      // 카테고리 탭 — 개수(CATEGORIES.length)에 맞춰 폭을 나눈다 (v16: '강화' 탭 추가로 10개)
      var catW = Math.floor((cw - (CATEGORIES.length - 1) * 2) / CATEGORIES.length)
      if (catW < 14) catW = 14
      var catX = cx
      for (var ci = 0; ci < CATEGORIES.length; ci++) {
        var cat = CATEGORIES[ci]
        var selCat = state.category === cat.id
        drawButton(g, font, catX, L.cy, catW, L.catH, catW < 18 ? String(cat.label).charAt(0) : cat.label, {
          kind: selCat ? 'gold' : 'dark',
          hovered: hit(mx, my, catX, L.cy, catW, L.catH)
        })
        ;(function (catId) {
          clickAreas.push({
            x: catX, y: L.cy, w: catW, h: L.catH,
            fn: () => { state.category = catId; state.page = 0 }
          })
        })(cat.id)
        catX += catW + 2
      }

      var filtered = filteredList()
      // (PER_PAGE 는 아래에서 화면에 맞춰 정해진다 — 먼저 4×3 기준으로 계산)
      var totalPages = Math.max(1, Math.ceil(filtered.length / 12))
      state.totalPages = totalPages
      if (state.page >= totalPages) state.page = totalPages - 1
      if (state.page < 0) state.page = 0

      // 선택 상품 유지 (없으면 첫 상품)
      if (!state.selId || !findShopItem(state.selId)) {
        state.selId = filtered.length > 0 ? filtered[0].raw.id : ''
        state.panelQty = 1
      }

      // 화면이 좁으면 4×3 → 3×3 → 3×2 로 줄여 글씨가 뭉개지지 않게 한다
      var gap = 3
      var gridH = L.gridBot - L.gridTop
      var cols = 4
      while (cols > 2 && (cw - (cols - 1) * gap) / cols < 40) cols--
      var rows = 3
      while (rows > 1 && (gridH - (rows - 1) * gap) / rows < 58) rows--
      var perPage = cols * rows
      var cardW = Math.floor((cw - (cols - 1) * gap) / cols)
      var cardH = Math.floor((gridH - (rows - 1) * gap) / rows)
      if (cardW < 24) cardW = 24
      if (cardH < 26) cardH = 26
      totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
      state.totalPages = totalPages
      if (state.page >= totalPages) state.page = totalPages - 1
      if (state.page < 0) state.page = 0

      for (var slotIdx = 0; slotIdx < perPage; slotIdx++) {
        var col = slotIdx % cols
        var row = Math.floor(slotIdx / cols)
        var x = cx + col * (cardW + gap)
        var y = L.gridTop + row * (cardH + gap)
        var dataIdx = state.page * perPage + slotIdx
        if (dataIdx >= filtered.length) {
          // 빈 칸: 옅은 홈
          g.fill(x, y, x + cardW, y + cardH, (0x14FFFFFF | 0))
          drawBoxBorder(g, x, y, cardW, cardH, (0x30A99B84 | 0))
          continue
        }
        var entry = filtered[dataIdx]
        var obj = entry.raw
        var isHov = !state.modalItem && hit(mx, my, x, y, cardW, cardH)
        drawCard(g, font, x, y, cardW, cardH, entry, obj, state.selId === obj.id, isHov, mx, my)
        ;(function (pickedObj, pickedName) {
          clickAreas.push({
            x: x, y: y, w: cardW, h: cardH,
            fn: () => {
              if (state.modalItem) return
              var now = Date.now()
              var same = (state.lastCardId === pickedObj.id) && (now - Number(state.lastCardAt || 0) < 450)
              state.lastCardId = pickedObj.id
              state.lastCardAt = now
              state.selId = pickedObj.id
              state.panelQty = 1
              if (same) openTradeModal(pickedObj, pickedName, 1)
            }
          })
        })(obj, entry.name)
        ;(function (favId, fr) {
          clickAreas.push({
            x: fr.x, y: fr.y, w: fr.w, h: fr.h,
            fn: () => {
              if (state.modalItem) return
              mc.player.sendData('shop:toggle_fav', { id: favId })
            }
          })
        })(obj.id, favRect(x, y, cardW))
      }

      if (filtered.length === 0) {
        var emptyMsg = state.sortMode === 'hot' ? '인기 상품이 없습니다.'
          : (state.sortMode === 'pick' ? '추천 상품이 없습니다.' : '조건에 맞는 상품이 없습니다.')
        drawCenterStr(g, font, emptyMsg, cx + Math.floor(cw / 2), L.gridTop + 40, TH.inkFaint, false)
      }

      // ── 아래 줄: 페이지 · 정렬 · 필터 · 새로고침 ──────────────
      var by = L.bot - L.bottomH
      var bh = Math.min(15, L.bottomH - 1)
      var bY = by + Math.floor((L.bottomH - bh) / 2)
      var pgW = 13
      var labelW = Math.max(34, font.width((state.page + 1) + ' / ' + totalPages) + 10)
      var pgTotal = pgW * 2 + labelW + 4
      var pgX = cx + Math.floor((cw - pgTotal) / 2)
      if (pgX < cx) pgX = cx
      drawButton(g, font, pgX, bY, pgW, bh, '<', { kind: 'dark', active: state.page > 0, hovered: hit(mx, my, pgX, bY, pgW, bh) })
      clickAreas.push({ x: pgX, y: bY, w: pgW, h: bh, fn: () => { if (state.page > 0) state.page-- } })
      drawCenterStr(g, font, (state.page + 1) + ' / ' + totalPages, pgX + pgW + 2 + Math.floor(labelW / 2), bY + Math.floor((bh - 8) / 2), TH.ink, false)
      var nx = pgX + pgW + 2 + labelW + 2
      drawButton(g, font, nx, bY, pgW, bh, '>', { kind: 'dark', active: state.page < totalPages - 1, hovered: hit(mx, my, nx, bY, pgW, bh) })
      clickAreas.push({ x: nx, y: bY, w: pgW, h: bh, fn: () => { if (state.page < totalPages - 1) state.page++ } })

      var sortLabel = sortLabelOf(state.sortMode)
      var sortW = Math.max(48, font.width(sortLabel) + 16)
      var sortX = cx + cw - sortW
      if (sortX < nx + pgW + 4) sortX = nx + pgW + 4
      drawButton(g, font, sortX, bY, sortW, bh, sortLabel, { kind: 'dark', hovered: hit(mx, my, sortX, bY, sortW, bh), align: 'left' })
      drawTri(g, sortX + sortW - 9, bY + Math.floor(bh / 2) - 2, 5, 'down', TH.inkSoft)
      clickAreas.push({
        x: sortX, y: bY, w: sortW, h: bh,
        fn: () => { state.sortMode = nextSortMode(state.sortMode); state.page = 0 }
      })
      if (hit(mx, my, sortX, bY, sortW, bh) && !state.modalItem) {
        setTip([
          { text: '정렬 · 필터: ' + sortLabel, color: TH.ink },
          { text: '누르면 기본순 → 최저가순 → 최고가순 → 인기상품 → 추천상품', color: TH.inkSoft },
          { text: '인기상품 · 추천상품은 그 배지가 붙은 상품만 보여 줍니다', color: TH.inkSoft }
        ])
      }

      // 필터 칩 (전체 / 판매가능 / ★즐겨찾기) — 페이지 왼쪽
      var filterLabel = state.filterMode === 'sellable' ? '판매가능' : (state.filterMode === 'fav' ? '★즐겨찾기' : '전체')
      var fW = Math.max(38, font.width(filterLabel) + 10)
      var fX = cx
      drawButton(g, font, fX, bY, fW, bh, filterLabel, {
        kind: state.filterMode === 'all' ? 'dark' : 'bronze',
        hovered: hit(mx, my, fX, bY, fW, bh)
      })
      clickAreas.push({
        x: fX, y: bY, w: fW, h: bh,
        fn: () => {
          state.filterMode = state.filterMode === 'all' ? 'sellable' : (state.filterMode === 'sellable' ? 'fav' : 'all')
          state.page = 0
        }
      })

      var refW = 15
      var refX = pgX - 4 - refW
      if (refX > fX + fW + 3) {
        drawButton(g, font, refX, bY, refW, bh, '', { kind: 'dark', hovered: hit(mx, my, refX, bY, refW, bh) })
        drawRefreshIcon(g, refX + 3, bY + Math.floor((bh - 8) / 2), 9, TH.inkSoft)
        clickAreas.push({ x: refX, y: bY, w: refW, h: bh, fn: () => mc.player.sendData('shop:refresh', {}) })
      }

      // 상품 수 — 페이지 표시 오른쪽 (자리가 있을 때만)
      var fCount = 0
      for (var fk in state.favs) if (state.favs[fk]) fCount++
      var cntTxt = filtered.length + '개' + (fCount > 0 ? ' ★' + fCount : '')
      if (nx + pgW + 5 + font.width(cntTxt) < sortX - 4) {
        drawStr(g, font, cntTxt, nx + pgW + 5, bY + Math.floor((bh - 8) / 2), TH.inkFaint, false)
      }

      drawDetailPanel(g, font, L, mx, my)
    }

    // ── 오른쪽 상세 · 구매 패널 ──────────────────────────────────
    function openTradeModal(obj, name, qty) {
      if (qtyBox) qtyBox.setValue(String(qty || 1))
      pendingFocus = true
      state.modalItem = { kind: 'trade', item: obj, name: name, qty: String(qty || 1) }
    }

    function drawDetailPanel(g, font, L, mx, my) {
      var x = L.rpx, y = L.top, w = L.rpw, h = L.bot - L.top
      if (w < 40 || h < 60) return
      drawPaper(g, x, y, w, h)
      var innerX = x + 6
      var innerW = w - 12
      var rpBot = y + h - 5

      var sel = state.selId ? findShopItem(state.selId) : null
      if (!sel) {
        drawCenterStr(g, font, '상품을 선택하세요', x + Math.floor(w / 2), y + Math.floor(h / 2) - 6, TH.inkSoft, false)
        drawCenterStr(g, font, '왼쪽 카드를 누르면', x + Math.floor(w / 2), y + Math.floor(h / 2) + 5, TH.inkFaint, false)
        drawCenterStr(g, font, '여기에 표시됩니다', x + Math.floor(w / 2), y + Math.floor(h / 2) + 15, TH.inkFaint, false)
        return
      }

      var obj = sel
      var qty = Math.floor(Number(state.panelQty) || 1)
      if (qty < 1) qty = 1
      if (qty > 999) qty = 999
      var unit = Math.max(1, Math.floor(Number(obj.count) || 1))
      var uBuy = buyUnitPrice(obj)
      var uSell = sellUnitPrice(obj)
      var mStock = Number(obj.stock)
      if (isNaN(mStock)) mStock = -1
      var dynOn = parseDynamic(obj.dynamic) === 1

      // 버튼 자리 (아래에서부터)
      var secH = 12
      var secY = rpBot - secH
      var cartH = 16
      var cartY = secY - 3 - cartH
      var buyH = Math.min(20, Math.max(16, Math.round(h * 0.09)))
      var buyY = cartY - 3 - buyH
      var stepH = 14
      var stepY = buyY - 3 - stepH
      var gridH = 30
      var gridY = stepY - 3 - gridH
      var descH = h > 210 ? 18 : 9
      var descY = gridY - 3 - descH
      var ribH = 13
      var ribY = descY - 3 - ribH
      var showTop = y + 6
      var showH = ribY - 4 - showTop
      if (showH < 26) showH = 26

      // 전시대
      var showW = Math.min(innerW, Math.round(showH * 1.6))
      var showX = innerX + Math.floor((innerW - showW) / 2)
      if (!txBlit(g, 'showcase', showX, showTop, showW, showH, 0, 0, TEX_SIZE.showcase[0], TEX_SIZE.showcase[1])) {
        vgrad(g, showX, showTop, showW, showH, (0xFFE8D5AE | 0), (0xFFD2B982 | 0))
        drawBoxBorder(g, showX, showTop, showW, showH, TH.brassDark)
        drawBoxBorder(g, showX + 1, showTop + 1, showW - 2, showH - 2, TH.brass)
      }
      var isc = showH >= 86 ? 3 : (showH >= 62 ? 2.4 : (showH >= 44 ? 2 : 1.6))
      drawBigItem(g, entryStack(obj), showX + Math.floor(showW / 2), showTop + Math.floor(showH * 0.56), isc)

      // 즐겨찾기 별 (전시대 안쪽 오른쪽 위) — 위/오른쪽 여백 3px 로 균형 맞춤
      var favOn = Boolean(state.favs[obj.id])
      var stW = 15
      var stH = 14
      var stX = showX + showW - 3 - stW
      var stY = showTop + 3
      drawFavPlate(g, stX, stY, stW, stH, favOn, hit(mx, my, stX, stY, stW, stH), true)
      drawStar(g, stX + Math.floor((stW - STAR_PX) / 2), stY + Math.floor((stH - STAR_PX) / 2), favOn, STAR_ON)
      clickAreas.push({
        x: stX, y: stY, w: stW, h: stH,
        fn: () => {
          if (!state.selId) return
          mc.player.sendData('shop:toggle_fav', { id: state.selId })
        }
      })

      // 이름 리본
      if (!txThree(g, 'ribbon', x + 4, ribY, w - 8, ribH, 20, 7)) {
        vgrad(g, x + 4, ribY, w - 8, ribH, (0xFFF6E8C8 | 0), (0xFFE0C898 | 0))
        drawBoxBorder(g, x + 4, ribY, w - 8, ribH, TH.brassDark)
      }
      drawCenterStr(g, font, fitText(font, entryDisplayName(obj), w - 18), x + Math.floor(w / 2), ribY + Math.floor((ribH - 8) / 2), TH.ink, false)

      // 설명
      var desc = ''
      if (obj.componentsStr) {
        var cl = customTooltipLines(obj)
        desc = cl.length > 0 ? cl[0].text : '인챈트·커스텀 데이터가 붙은 상품입니다.'
      } else {
        desc = '따뜻한 촛불 아래 진열된 ' + catLabel(obj.category) + ' 상품입니다.'
      }
      var dl = wrapLines(font, desc, innerW, descH > 9 ? 2 : 1)
      for (var di = 0; di < dl.length; di++) {
        drawCenterStr(g, font, dl[di], x + Math.floor(w / 2), descY + di * 9, TH.inkSoft, false)
      }

      // 정보 격자 (2열 × 3행)
      var colW = Math.floor(innerW / 2)
      var cells = [
        ['구매가', uBuy > 0 ? SHARED.formatMoney(uBuy) + '원' : '불가', uBuy > 0 ? TH.inkGold : TH.inkFaint],
        ['판매가', obj.sellPrice > 0 ? SHARED.formatMoney(uSell) + '원' : '불가', obj.sellPrice > 0 ? TH.inkGreen : TH.inkFaint],
        ['재고', mStock < 0 ? '무제한' : (mStock === 0 ? '품절' : String(mStock)), mStock === 0 ? TH.inkRed : TH.ink],
        ['보유', String(invCount(obj)), TH.ink],
        ['시세', dynOn ? rateText(obj) : '고정가', dynOn ? rateColor(obj) : TH.inkFaint],
        ['분류', catLabel(obj.category), TH.ink]
      ]
      g.fill(innerX, gridY, innerX + innerW, gridY + gridH, (0x22A99B84 | 0))
      drawBoxBorder(g, innerX, gridY, innerW, gridH, (0x55A99B84 | 0))
      for (var cidx = 0; cidx < cells.length; cidx++) {
        var crow = Math.floor(cidx / 2)
        var ccol = cidx % 2
        var cellX = innerX + 2 + ccol * colW
        var cellY = gridY + 2 + crow * 9
        drawStr(g, font, cells[cidx][0], cellX, cellY, TH.inkFaint, false)
        drawRightStr(g, font, cells[cidx][1], cellX + colW - 3, cellY, cells[cidx][2], false)
        if (ccol === 0 && cidx + 1 < cells.length) {
          g.fill(cellX + colW - 3, cellY - 1, cellX + colW - 2, cellY + 8, (0x40A99B84 | 0))
        }
      }

      // 구매 금액 (버튼 라벨에 함께 — 누르기 전에 얼마인지 보이게)
      var canBuy = uBuy > 0 && mStock !== 0
      var totalBuy = buyTotalPrice(obj, qty)
      var buyLabel = uBuy > 0 ? ('구매하기 · ' + SHARED.formatMoney(totalBuy) + '원') : '구매 불가'
      if (font.width(buyLabel) > innerW - 8) buyLabel = '구매하기'

      // 수량 스테퍼 [-  1  +]
      var stepW = 15
      var minusX = innerX
      var plusX = innerX + innerW - stepW
      var valX = minusX + stepW + 1
      var valW = plusX - 1 - valX
      drawButton(g, font, minusX, stepY, stepW, stepH, '-', { kind: 'dark', active: qty > 1, hovered: hit(mx, my, minusX, stepY, stepW, stepH) })
      clickAreas.push({
        x: minusX, y: stepY, w: stepW, h: stepH,
        fn: () => { state.panelQty = Math.max(1, Math.floor(Number(state.panelQty) || 1) - 1) }
      })
      drawPaper(g, valX, stepY, valW, stepH)
      drawCenterStr(g, font, String(qty), valX + Math.floor(valW / 2), stepY + Math.floor((stepH - 8) / 2), TH.ink, false)
      drawButton(g, font, plusX, stepY, stepW, stepH, '+', { kind: 'dark', active: qty < 999, hovered: hit(mx, my, plusX, stepY, stepW, stepH) })
      clickAreas.push({
        x: plusX, y: stepY, w: stepW, h: stepH,
        fn: () => { state.panelQty = Math.min(999, Math.floor(Number(state.panelQty) || 1) + 1) }
      })

      // 구매하기 (금색 광택)
      drawButton(g, font, innerX, buyY, innerW, buyH, buyLabel, {
        kind: 'gold', active: canBuy, hovered: hit(mx, my, innerX, buyY, innerW, buyH)
      })
      clickAreas.push({
        x: innerX, y: buyY, w: innerW, h: buyH,
        fn: () => {
          if (!canBuy) return
          var sid = obj.id
          var qv = Math.max(1, Math.floor(Number(state.panelQty) || 1))
          mc.player.sendData('shop:buy', { id: sid, qty: qv })
        }
      })

      // 장바구니 담기 (청동)
      var inCart = cartQty(obj.id)
      var canCart = uBuy > 0 && mStock !== 0
      drawButton(g, font, innerX, cartY, innerW, cartH, inCart > 0 ? ('장바구니 담기 (' + inCart + ')') : '장바구니 담기', {
        kind: 'bronze', active: canCart, hovered: hit(mx, my, innerX, cartY, innerW, cartH)
      })
      clickAreas.push({
        x: innerX, y: cartY, w: innerW, h: cartH,
        fn: () => {
          if (!canCart) return
          var qv = Math.max(1, Math.floor(Number(state.panelQty) || 1))
          var okAdd = cartAdd(obj, qv)
          if (okAdd) {
            state.statusMsg = '장바구니에 담았습니다: ' + entryDisplayName(obj) + ' x' + qv + '개 (담긴 상품 ' + state.cart.length + '종)'
          }
        }
      })

      // 판매 / 전부 팔기 (확인 창)
      var halfW = Math.floor((innerW - 3) / 2)
      var have = invCount(obj)
      var haveBundles = Math.floor(have / unit)
      drawButton(g, font, innerX, secY, halfW, secH, '판매', {
        kind: 'dark', active: uSell > 0, hovered: hit(mx, my, innerX, secY, halfW, secH)
      })
      clickAreas.push({
        x: innerX, y: secY, w: halfW, h: secH,
        fn: () => {
          if (uSell <= 0) return
          openTradeModal(obj, entryDisplayName(obj), Math.floor(Number(state.panelQty) || 1))
        }
      })
      var allX = innerX + halfW + 3
      drawButton(g, font, allX, secY, innerW - halfW - 3, secH, '전부 팔기', {
        kind: 'dark', active: uSell > 0, hovered: hit(mx, my, allX, secY, innerW - halfW - 3, secH)
      })
      clickAreas.push({
        x: allX, y: secY, w: innerW - halfW - 3, h: secH,
        fn: () => {
          if (uSell <= 0) return
          if (haveBundles < 1) {
            state.statusMsg = '팔 수 있는 ' + entryDisplayName(obj) + ' 이(가) 없습니다.'
            return
          }
          state.selId = obj.id
          openTradeModal(obj, entryDisplayName(obj), qty)
        }
      })

      // 전시대 아이템 클릭 → 상세 창
      clickAreas.push({
        x: showX, y: showTop, w: showW, h: showH,
        fn: () => { openTradeModal(obj, entryDisplayName(obj), qty) }
      })
      if (hit(mx, my, showX, showTop, showW, showH) && !state.modalItem) {
        setTip([
          { text: entryDisplayName(obj), color: rarityHex(obj.rarity) },
          { text: '누르면 수량·판매까지 있는 상세 창이 열립니다', color: TH.inkSoft }
        ])
      }
    }

    // ── 장바구니 탭 ─────────────────────────────────────────────
    function drawCartTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cwFull, cy = L.cy
      var kinds = state.cart.length
      var headTxt = '담은 상품 ' + kinds + '종 · 총 ' + cartItemCount() + '개'
      drawCenterStr(g, font, headTxt, cx + 2 + Math.floor(font.width(headTxt) / 2) - 2, cy + 1, TH.ink, false)
      g.fill(cx, cy + 11, cx + cw, cy + 12, (0x55A99B84 | 0))
      var refW = 15
      var refX = cx + cw - refW
      drawButton(g, font, refX, cy - 1, refW, 13, '', { kind: 'dark', hovered: hit(mx, my, refX, cy - 1, refW, 13) })
      drawRefreshIcon(g, refX + 3, cy + 1, 9, TH.inkSoft)
      clickAreas.push({ x: refX, y: cy - 1, w: refW, h: 13, fn: () => mc.player.sendData('shop:refresh', {}) })

      var totalPages = Math.max(1, Math.ceil(kinds / CART_ROWS))
      state.cartTotalPages = totalPages
      if (state.cartPage >= totalPages) state.cartPage = totalPages - 1
      if (state.cartPage < 0) state.cartPage = 0

      if (kinds === 0) {
        drawCenterStr(g, font, '장바구니가 비어 있습니다.', cx + Math.floor(cw / 2), cy + 50, TH.inkFaint, false)
        drawCenterStr(g, font, '상품을 고른 뒤 [장바구니 담기]를 눌러 보세요.', cx + Math.floor(cw / 2), cy + 64, TH.inkFaint, false)
      }

      var nameW = Math.min(150, Math.max(50, Math.floor(cw * 0.34)))
      var rowH = 18
      for (var ri = 0; ri < CART_ROWS; ri++) {
        var cIdx = state.cartPage * CART_ROWS + ri
        if (cIdx >= state.cart.length) break
        var cLine = state.cart[cIdx]
        var cEntry = findShopItem(cLine.id)
        var rowY = cy + 16 + ri * rowH
        var rowHov = hit(mx, my, cx, rowY, cw, 16)
        if (!cEntry) {
          g.fill(cx, rowY, cx + cw, rowY + 16, (0x33A02A1E | 0))
          drawBoxBorder(g, cx, rowY, cw, 16, (0x99A02A1E | 0))
          drawStr(g, font, fitText(font, '판매가 끝난 상품 (' + cLine.id + ')', cw - 50), cx + 6, rowY + 4, TH.inkRed, false)
          var rmX0 = cx + cw - 36
          drawButton(g, font, rmX0, rowY + 1, 34, 14, '빼기', { kind: 'red', hovered: hit(mx, my, rmX0, rowY + 1, 34, 14) })
          ;(function (cid) {
            clickAreas.push({ x: rmX0, y: rowY + 1, w: 34, h: 14, fn: () => cartRemove(cid) })
          })(cLine.id)
          continue
        }
        var cName = entryDisplayName(cEntry)
        var cQty = Math.floor(Number(cLine.qty) || 1)
        var cUnit = Math.max(1, Math.floor(Number(cEntry.count) || 1))
        var overStock = Number(cEntry.stock) > 0 && cQty > Number(cEntry.stock)
        g.fill(cx, rowY, cx + cw, rowY + 16, rowHov ? (0x22FFFFFF | 0) : (0x12FFFFFF | 0))
        drawBoxBorder(g, cx, rowY, cw, 16, overStock ? (0x99A02A1E | 0) : (0x40A99B84 | 0))
        g.renderItem(entryStack(cEntry), cx + 3, rowY)

        var minusX = cx + Math.floor(cw * 0.56)
        var qtyCX = minusX + 22
        var plusX = qtyCX + 12
        var priceRight = cx + cw - 40
        var label = cName + (cEntry.componentsStr ? ' ✦' : '')
        drawStr(g, font, fitText(font, label, nameW), cx + 22, rowY + 4, rarityHex(cEntry.rarity), false)
        var unitTxt = '× ' + SHARED.formatMoney(buyUnitPrice(cEntry)) + '원'
        drawRightStr(g, font, unitTxt, minusX - 5, rowY + 4, TH.inkFaint, false)

        drawButton(g, font, minusX, rowY + 1, 13, 14, '-', { kind: 'dark', active: cQty > 1, hovered: hit(mx, my, minusX, rowY + 1, 13, 14) })
        ;(function (cid) {
          clickAreas.push({ x: minusX, y: rowY + 1, w: 13, h: 14, fn: () => cartBump(cid, -1) })
        })(cLine.id)
        drawStr(g, font, String(cQty), qtyCX - 6, rowY + 4, TH.ink, false)
        drawButton(g, font, plusX, rowY + 1, 13, 14, '+', { kind: 'dark', active: cQty < 999, hovered: hit(mx, my, plusX, rowY + 1, 13, 14) })
        ;(function (cid) {
          clickAreas.push({ x: plusX, y: rowY + 1, w: 13, h: 14, fn: () => cartBump(cid, 1) })
        })(cLine.id)

        var lineTxt = SHARED.formatMoney(buyTotalPrice(cEntry, cQty)) + '원'
        drawRightStr(g, font, fitText(font, lineTxt, Math.max(20, priceRight - (plusX + 15))), priceRight, rowY + 4, overStock ? TH.inkRed : TH.inkGold, false)

        var rmX = cx + cw - 36
        drawButton(g, font, rmX, rowY + 1, 34, 14, '빼기', { kind: 'red', hovered: hit(mx, my, rmX, rowY + 1, 34, 14) })
        ;(function (cid) {
          clickAreas.push({ x: rmX, y: rowY + 1, w: 34, h: 14, fn: () => cartRemove(cid) })
        })(cLine.id)
      }

      // 아래 줄
      var by = L.bot - L.bottomH
      var bh = Math.min(15, L.bottomH - 1)
      var bY = by + Math.floor((L.bottomH - bh) / 2)
      var issue = cartIssue()
      var issueY = by - L.statusH - 11
      if (kinds > 0) {
        if (issue) drawStr(g, font, fitText(font, issue, cw - 60), cx, issueY, TH.inkRed, false)
        else drawStr(g, font, '모두 결제할 수 있습니다.', cx, issueY, TH.inkGreen, false)
      }
      if (totalPages > 1) {
        var pgTxt = (state.cartPage + 1) + ' / ' + totalPages
        drawRightStr(g, font, pgTxt, cx + cw, issueY, TH.inkFaint, false)
      }

      var totTxt = '총 결제 ' + SHARED.formatMoney(cartTotal()) + '원'
      drawStr(g, font, totTxt, cx, bY + Math.floor((bh - 8) / 2), TH.inkGold, false)

      var clearW = 46
      var payW = Math.max(68, font.width('전체 결제') + 20)
      var payX = cx + cw - payW
      var clearX = payX - 5 - clearW
      drawButton(g, font, clearX, bY, clearW, bh, '비우기', { kind: 'red', active: kinds > 0, hovered: hit(mx, my, clearX, bY, clearW, bh) })
      clickAreas.push({
        x: clearX, y: bY, w: clearW, h: bh,
        fn: () => {
          if (kinds > 0) {
            state.cart = []
            state.cartPage = 0
            saveCart()
          }
        }
      })
      var canPay = kinds > 0 && !issue
      drawButton(g, font, payX, bY, payW, bh, '전체 결제', { kind: 'gold', active: canPay, hovered: hit(mx, my, payX, bY, payW, bh) })
      clickAreas.push({
        x: payX, y: bY, w: payW, h: bh,
        fn: () => {
          if (!canPay) return
          mc.player.sendData('shop:buy_cart', { itemsText: cartTextOf(state.cart) })
        }
      })
    }

    // ── 상점관리 탭 (OP) ───────────────────────────────────────
    function drawAdminTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cwFull, cy = L.cy
      var idLabel = state.editId ? ('수정 중: ' + state.editName + (state.editComponents ? ' ✦' : '')) : '아이템 ID'
      if (!state.editId && state.draftComponents) {
        var draftName = state.heldItemName ? state.heldItemName : '커스텀 데이터'
        idLabel = '아이템 ID · ' + draftName + ' 포함'
      }
      drawStr(g, font, fitText(font, idLabel, cw - 150), cx, cy - 1, state.draftComponents ? TH.inkPurple : TH.inkSoft, false)

      var handW = 58
      var handX = cx + cw - 132
      var handActive = Boolean(state.heldItemId) && !state.editId
      drawButton(g, font, handX, cy + 14, handW, 14, '손 아이템', { kind: 'bronze', active: handActive, hovered: handActive && hit(mx, my, handX, cy + 14, handW, 14) })
      clickAreas.push({
        x: handX, y: cy + 14, w: handW, h: 14,
        fn: () => {
          if (!handActive || !adminIdBox) return
          var hid = String(state.heldItemId)
          adminIdBox.setValue(hid)
          state.draftComponents = String(state.heldItemComponents || '')
          state.adminIdWatched = hid
        }
      })
      var clearW = 62
      var clearX = cx + cw - clearW
      var hasDraft = Boolean(state.draftComponents) && !state.editId
      drawButton(g, font, clearX, cy + 14, clearW, 14, '데이터 지우기', { kind: 'red', active: hasDraft, hovered: hasDraft && hit(mx, my, clearX, cy + 14, clearW, 14) })
      clickAreas.push({ x: clearX, y: cy + 14, w: clearW, h: 14, fn: () => { if (hasDraft) state.draftComponents = '' } })

      drawStr(g, font, '개당', cx + 6, cy + 38, TH.inkFaint, false)
      drawStr(g, font, '구매가(S)', cx + 66, cy + 38, TH.inkFaint, false)
      drawStr(g, font, '판매가(S)', cx + 144, cy + 38, TH.inkFaint, false)
      drawStr(g, font, '재고', cx + 222, cy + 38, TH.inkFaint, false)

      var unlW = 48
      var unlX = cx + 278
      drawButton(g, font, unlX, cy + 46, unlW, 14, '무제한', { kind: 'dark', hovered: hit(mx, my, unlX, cy + 46, unlW, 14) })
      if (state.adminUnlimited) {
        g.fill(unlX + 1, cy + 47, unlX + unlW - 1, cy + 59, (0x558A5A12 | 0))
        drawBoxBorder(g, unlX, cy + 46, unlW, 14, TH.brassHi)
      }
      clickAreas.push({
        x: unlX, y: cy + 46, w: unlW, h: 14,
        fn: () => {
          state.adminUnlimited = !state.adminUnlimited
          if (adminStockBox) {
            adminStockBox.setEditable(!state.adminUnlimited)
            if (state.adminUnlimited) adminStockBox.setValue('-1')
            else if (String(adminStockBox.getValue() || '').trim() === '-1') adminStockBox.setValue('0')
          }
        }
      })

      var saveY = cy + 64
      var saveLabel = state.editId ? '수정 저장' : '상품 추가'
      var saveW = 80
      drawButton(g, font, cx, saveY, saveW, 16, saveLabel, { kind: 'gold', hovered: hit(mx, my, cx, saveY, saveW, 16) })
      clickAreas.push({
        x: cx, y: saveY, w: saveW, h: 16,
        fn: () => {
          var cnt = 1 // v14: 모든 품목 개당 거래
          var buy = adminBuyBox ? Math.floor(Number(adminBuyBox.getValue() || 0)) : 0
          if (isNaN(buy) || buy < 0) buy = 0
          var sell = adminSellBox ? Math.floor(Number(adminSellBox.getValue() || 0)) : 0
          if (isNaN(sell) || sell < 0) sell = 0
          // 숙련 105% 로 되팔아도 이득이 없게: 매입 x 1.05 < 구매 (서버도 같은 규칙으로 거부)
          if (buy > 0 && sell > 0 && sell * 105 >= buy * 100) {
            state.statusMsg = '매입가가 너무 높습니다. 구매 ' + buy + '원이면 매입 최대 ' +
              Math.max(0, Math.floor((buy * 100 - 1) / 105)) + '원까지 가능합니다.'
            return
          }
          var catVal = state.adminCategory === 'all' ? 'auto' : state.adminCategory
          var stockVal = readStock()
          if (state.editId) {
            var eid = state.editId
            var editComps = String(state.editComponents || '')
            exitEdit()
            mc.player.sendData('shop:admin_edit', {
              id: eid, count: cnt, buyPrice: buy, sellPrice: sell, category: catVal, stock: stockVal,
              componentsStr: editComps, dynamic: state.adminDynamic ? 1 : 0, badge: String(state.adminBadge || '')
            })
          } else {
            mc.player.sendData('shop:admin_add', {
              itemId: adminIdBox ? String(adminIdBox.getValue()) : '',
              count: cnt, buyPrice: buy, sellPrice: sell, category: catVal, stock: stockVal,
              componentsStr: String(state.draftComponents || ''), dynamic: state.adminDynamic ? 1 : 0,
              priceRate: 100, badge: String(state.adminBadge || '')
            })
          }
        }
      })

      var btnX = cx + saveW + 5
      if (state.editId) {
        drawButton(g, font, btnX, saveY, 58, 16, '수정 취소', { kind: 'red', hovered: hit(mx, my, btnX, saveY, 58, 16) })
        clickAreas.push({ x: btnX, y: saveY, w: 58, h: 16, fn: exitEdit })
        btnX += 63
      }
      var dynLabel = state.adminDynamic ? ('변동 ' + Math.round(state.editId ? state.editRate : 100) + '%') : '고정가'
      var dynW = 62
      drawButton(g, font, btnX, saveY, dynW, 16, dynLabel, { kind: 'dark', hovered: hit(mx, my, btnX, saveY, dynW, 16) })
      clickAreas.push({ x: btnX, y: saveY, w: dynW, h: 16, fn: () => { state.adminDynamic = !state.adminDynamic } })
      if (hit(mx, my, btnX, saveY, dynW, 16) && !state.modalItem) {
        setTip([
          { text: state.adminDynamic ? '시세변동 상품' : '고정가 상품', color: TH.ink },
          { text: '변동: 살 때마다 +2%/개, 팔 때마다 -2%/개 (50~200%)', color: TH.inkSoft },
          { text: '1시간마다 거래량을 반영해 자동으로도 바뀝니다', color: TH.inkSoft }
        ])
      }
      btnX += dynW + 5
      var bdgTxt = '배지: ' + (badgeLabel(state.adminBadge) || '없음')
      var bdgW = Math.min(cw - (btnX - cx), 84)
      drawButton(g, font, btnX, saveY, bdgW, 16, bdgTxt, { kind: 'dark', hovered: hit(mx, my, btnX, saveY, bdgW, 16) })
      clickAreas.push({ x: btnX, y: saveY, w: bdgW, h: 16, fn: () => { state.adminBadge = nextBadge(state.adminBadge) } })

      // 카테고리
      var aCatY = cy + 86
      var aCatW = Math.floor((cw - (CATEGORIES.length - 1) * 2) / CATEGORIES.length)
      if (aCatW < 14) aCatW = 14
      var aCatX = cx
      for (var aci = 0; aci < CATEGORIES.length; aci++) {
        var acat = CATEGORIES[aci]
        drawButton(g, font, aCatX, aCatY, aCatW, L.catH, aCatW < 18 ? String(acat.label).charAt(0) : acat.label, {
          kind: state.adminCategory === acat.id ? 'gold' : 'dark',
          hovered: hit(mx, my, aCatX, aCatY, aCatW, L.catH)
        })
        ;(function (catId) {
          clickAreas.push({ x: aCatX, y: aCatY, w: aCatW, h: L.catH, fn: () => { state.adminCategory = catId; state.adminPage = 0 } })
        })(acat.id)
        aCatX += aCatW + 2
      }

      var adminList = []
      for (var ai = 0; ai < state.shopItems.length; ai++) {
        if (state.adminCategory === 'all' || state.shopItems[ai].category === state.adminCategory) adminList.push(state.shopItems[ai])
      }
      var aPerPage = Math.max(3, Math.floor((L.bot - L.bottomH - L.statusH - (cy + 86 + L.catH + 4)) / 18))
      var aTotalPages = Math.max(1, Math.ceil(adminList.length / aPerPage))
      state.adminTotalPages = aTotalPages
      if (state.adminPage >= aTotalPages) state.adminPage = aTotalPages - 1
      if (state.adminPage < 0) state.adminPage = 0

      var cntTxt = '총 ' + adminList.length + '개'
      drawRightStr(g, font, cntTxt, cx + cw, cy - 1, TH.inkFaint, false)

      var listY = cy + 86 + L.catH + 3
      for (var si = 0; si < aPerPage; si++) {
        var aIdx = state.adminPage * aPerPage + si
        if (aIdx >= adminList.length) break
        var sh = adminList[aIdx]
        var shName = entryDisplayName(sh)
        var shY = listY + si * 18
        var isEditingRow = state.editId && state.editId === sh.id
        g.fill(cx, shY, cx + cw, shY + 16, isEditingRow ? (0x33C9760E | 0) : (si % 2 === 0 ? (0x10FFFFFF | 0) : (0x06FFFFFF | 0)))
        drawBoxBorder(g, cx, shY, cw, 16, isEditingRow ? TH.inkGoldHi : (0x40A99B84 | 0))
        var stLabel = Number(sh.stock) < 0 ? '무' : String(sh.stock)
        var rowTag = badgeLabel(sh.badge)
        var rowTagW = 0
        if (rowTag) rowTagW = drawTag(g, font, cx + 6, shY + 4, rowTag, badgeStyle(sh.badge), 9, 4)
        var rowNameX = cx + 6 + (rowTagW > 0 ? rowTagW + 3 : 0)
        var rtMark = parseDynamic(sh.dynamic) === 1 ? (' ' + rateText(sh)) : ''
        var rowLabel = shName + (sh.componentsStr ? ' ✦' : '') + rtMark + ' (구:' + sh.buyPrice + ' / 판:' + sh.sellPrice + ' / 재:' + stLabel + ')'
        drawStr(g, font, fitText(font, rowLabel, cw - 130 - (rowTagW > 0 ? rowTagW + 3 : 0)), rowNameX, shY + 4, TH.ink, false)

        var fullIdx = shopIndexOf(sh.id)
        var upX = cx + cw - 108
        var dnX = cx + cw - 92
        var canUp = fullIdx > 0
        var canDn = fullIdx >= 0 && fullIdx < state.shopItems.length - 1
        drawButton(g, font, upX, shY + 1, 14, 14, '▲', { kind: 'dark', active: canUp, hovered: canUp && hit(mx, my, upX, shY + 1, 14, 14) })
        ;(function (sid) {
          clickAreas.push({ x: upX, y: shY + 1, w: 14, h: 14, fn: () => { if (!state.modalItem) mc.player.sendData('shop:admin_move', { id: sid, dir: -1 }) } })
        })(sh.id)
        drawButton(g, font, dnX, shY + 1, 14, 14, '▼', { kind: 'dark', active: canDn, hovered: canDn && hit(mx, my, dnX, shY + 1, 14, 14) })
        ;(function (sid) {
          clickAreas.push({ x: dnX, y: shY + 1, w: 14, h: 14, fn: () => { if (!state.modalItem) mc.player.sendData('shop:admin_move', { id: sid, dir: 1 }) } })
        })(sh.id)

        var delX = cx + cw - 40
        drawButton(g, font, delX, shY + 1, 38, 14, '삭제', { kind: 'red', hovered: !state.modalItem && hit(mx, my, delX, shY + 1, 38, 14) })
        ;(function (pickedSh, pickedName) {
          clickAreas.push({
            x: cx, y: shY, w: cw - 112, h: 16,
            fn: () => { if (state.modalItem) return; enterEdit(pickedSh, pickedName) }
          })
        })(sh, shName)
        ;(function (pickedSh, pickedName) {
          clickAreas.push({
            x: delX, y: shY + 1, w: 38, h: 14,
            fn: () => { if (state.modalItem) return; state.modalItem = { kind: 'delete', item: pickedSh, name: pickedName } }
          })
        })(sh, shName)
      }

      // 아래 줄: 백업 / 복원 / 페이지
      var by = L.bot - L.bottomH
      var bh = Math.min(15, L.bottomH - 1)
      var bY = by + Math.floor((L.bottomH - bh) / 2)
      drawButton(g, font, cx, bY, 54, bh, '백업 저장', { kind: 'dark', hovered: hit(mx, my, cx, bY, 54, bh) })
      clickAreas.push({ x: cx, y: bY, w: 54, h: bh, fn: () => { if (!state.modalItem) mc.player.sendData('shop:admin_backup', {}) } })
      drawButton(g, font, cx + 58, bY, 54, bh, '백업 복원', { kind: 'dark', hovered: hit(mx, my, cx + 58, bY, 54, bh) })
      clickAreas.push({ x: cx + 58, y: bY, w: 54, h: bh, fn: () => { if (!state.modalItem) state.modalItem = { kind: 'restore' } } })

      var pageTxt = (state.adminPage + 1) + ' / ' + aTotalPages
      drawRightStr(g, font, pageTxt, cx + cw, bY + Math.floor((bh - 8) / 2), TH.inkSoft, false)
    }

    // ── 거래기록 탭 ────────────────────────────────────────────
    function drawLogsTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cwFull, cy = L.cy
      var lrefX = cx + cw - 15
      drawButton(g, font, lrefX, cy - 1, 15, 13, '', { kind: 'dark', hovered: hit(mx, my, lrefX, cy - 1, 15, 13) })
      drawRefreshIcon(g, lrefX + 3, cy + 1, 9, TH.inkSoft)
      clickAreas.push({ x: lrefX, y: cy - 1, w: 15, h: 13, fn: () => mc.player.sendData('shop:refresh', {}) })

      var scopeEndX = cx + 2
      if (state.isOp) {
        var allW = 50
        drawButton(g, font, cx, cy - 1, allW, 13, '전체 기록', { kind: state.logScope !== 'me' ? 'gold' : 'dark', hovered: hit(mx, my, cx, cy - 1, allW, 13) })
        clickAreas.push({ x: cx, y: cy - 1, w: allW, h: 13, fn: () => { state.logScope = 'all'; state.logPage = 0 } })
        var meW = 44
        var meX = cx + allW + 3
        drawButton(g, font, meX, cy - 1, meW, 13, '내 기록', { kind: state.logScope === 'me' ? 'gold' : 'dark', hovered: hit(mx, my, meX, cy - 1, meW, 13) })
        clickAreas.push({ x: meX, y: cy - 1, w: meW, h: 13, fn: () => { state.logScope = 'me'; state.logPage = 0 } })
        scopeEndX = meX + meW
      }

      var scopeName = (state.isOp && state.logScope === 'all') ? '전체 기록' : (state.selfName ? (state.selfName + '님 기록') : '내 기록')
      var cntLabel = scopeName + ' ' + state.logs.length + '건'
      var cntW = font.width(cntLabel)
      var cntX = lrefX - 6 - cntW
      if (cntX >= scopeEndX + 4) drawStr(g, font, cntLabel, cntX, cy + 2, TH.inkSoft, false)

      var lq = String(state.logSearchText || '').trim().toLowerCase()
      var rows = []
      for (var gi = 0; gi < state.logs.length; gi++) {
        var lg0 = state.logs[gi]
        if (state.isOp && state.logScope === 'me' && state.selfName && String(lg0.player) !== state.selfName) continue
        if (!state.isOp && state.selfName && String(lg0.player) !== state.selfName) continue
        if (lq) {
          var hitPlayer = String(lg0.player).toLowerCase().indexOf(lq) >= 0
          var hitId = String(lg0.itemId).toLowerCase().indexOf(lq) >= 0
          var hitAction = String(lg0.action).toLowerCase().indexOf(lq) >= 0
          var hitLabel = String(lg0.label || '').toLowerCase().indexOf(lq) >= 0
          var hitName = (!hitPlayer && !hitId && !hitAction && !hitLabel) && logDisplayName(lg0).toLowerCase().indexOf(lq) >= 0
          if (!hitPlayer && !hitId && !hitAction && !hitLabel && !hitName) continue
        }
        rows.push(lg0)
      }

      var perLogPage = Math.max(5, Math.floor((L.bot - L.bottomH - L.statusH - (cy + 16)) / 16))
      var lTotalPages = Math.max(1, Math.ceil(rows.length / perLogPage))
      state.logTotalPages = lTotalPages
      if (state.logPage >= lTotalPages) state.logPage = lTotalPages - 1
      if (state.logPage < 0) state.logPage = 0

      // 표 머리말
      var hdrY = cy + 16
      var colTime = cx
      var colPlayer = cx + Math.max(76, Math.floor(cw * 0.22))
      var colAction = colPlayer + Math.max(52, Math.floor(cw * 0.15))
      var colItem = colAction + 42
      drawStr(g, font, '시각', colTime, hdrY, TH.inkFaint, false)
      drawStr(g, font, '플레이어', colPlayer, hdrY, TH.inkFaint, false)
      drawStr(g, font, '구분', colAction, hdrY, TH.inkFaint, false)
      drawStr(g, font, '아이템', colItem, hdrY, TH.inkFaint, false)
      drawRightStr(g, font, '금액', cx + cw, hdrY, TH.inkFaint, false)
      g.fill(cx, hdrY + 9, cx + cw, hdrY + 10, (0x55A99B84 | 0))

      if (rows.length === 0) drawCenterStr(g, font, '거래 기록이 없습니다.', cx + Math.floor(cw / 2), cy + 50, TH.inkFaint, false)

      for (var li = 0; li < perLogPage; li++) {
        var lIdx = state.logPage * perLogPage + li
        if (lIdx >= rows.length) break
        var lg = rows[lIdx]
        var ry = hdrY + 13 + li * 16
        if (li % 2 === 1) g.fill(cx, ry - 2, cx + cw, ry + 13, (0x10A99B84 | 0))
        drawStr(g, font, fitText(font, lg.time, colPlayer - colTime - 4), colTime, ry, TH.inkFaint, false)
        drawStr(g, font, fitText(font, lg.player, colAction - colPlayer - 4), colPlayer, ry, TH.ink, false)
        var aCol = actionColor(lg.action)
        drawStr(g, font, fitText(font, actionLabel(lg.action), colItem - colAction - 4), colAction, ry, aCol, false)
        var shownName = logDisplayName(lg)
        var itemLabel = shownName + ' x' + lg.count
        var amtTxt = logAmountText(lg)
        var amtW = font.width(amtTxt)
        drawStr(g, font, fitText(font, itemLabel, cw - (colItem - cx) - amtW - 12), colItem, ry, TH.inkSoft, false)
        drawRightStr(g, font, amtTxt, cx + cw, ry, aCol, false)
      }

      var by = L.bot - L.bottomH
      var bh = Math.min(15, L.bottomH - 1)
      var bY = by + Math.floor((L.bottomH - bh) / 2)
      if (state.isOp) {
        drawButton(g, font, cx, bY, 54, bh, '전체 지우기', { kind: 'red', hovered: hit(mx, my, cx, bY, 54, bh) })
        clickAreas.push({ x: cx, y: bY, w: 54, h: bh, fn: () => { if (!state.modalItem) state.modalItem = { kind: 'clearlogs' } } })
      }
      var pgLabel = (state.logPage + 1) + ' / ' + lTotalPages
      var pgW2 = font.width(pgLabel) + 34
      var pgX = cx + Math.floor((cw - pgW2) / 2)
      drawButton(g, font, pgX, bY, 14, bh, '◀', { kind: 'dark', active: state.logPage > 0, hovered: hit(mx, my, pgX, bY, 14, bh) })
      clickAreas.push({ x: pgX, y: bY, w: 14, h: bh, fn: () => { if (state.logPage > 0) state.logPage-- } })
      drawCenterStr(g, font, pgLabel, pgX + 14 + Math.floor((pgW2 - 28) / 2), bY + Math.floor((bh - 8) / 2), TH.ink, false)
      drawButton(g, font, pgX + pgW2 - 14, bY, 14, bh, '▶', { kind: 'dark', active: state.logPage < lTotalPages - 1, hovered: hit(mx, my, pgX + pgW2 - 14, bY, 14, bh) })
      clickAreas.push({ x: pgX + pgW2 - 14, y: bY, w: 14, h: bh, fn: () => { if (state.logPage < lTotalPages - 1) state.logPage++ } })

      var cntTxt = '총 ' + rows.length + '건 표시 중'
      drawRightStr(g, font, cntTxt, cx + cw, bY + Math.floor((bh - 8) / 2), TH.inkFaint, false)
    }

    // ══ 모달 (수량·확인 / 삭제 / 복원 / 기록 지우기) ══════════════
    function drawModal(g, font, L, mx, my) {
      if (!state.modalItem) return
      var mg = modalGeom(L)
      var mx0 = mg.x
      var my0 = mg.y
      var mw = mg.w
      var mh = mg.h
      var mObj = state.modalItem.item

      g.pose().pushPose()
      try {
        g.pose().translate(0, 0, MODAL_Z)
        g.fill(L.px, L.py, L.px + L.pw, L.py + L.ph, MODAL_DIM)

        if (state.modalItem.kind === 'clearlogs') {
          var cy0 = my0 + 30
          drawModalBg(g, mx0, cy0, mw, 100)
          drawCenterStr(g, font, '기록 지우기', mx0 + Math.floor(mw / 2), cy0 + 8, TH.ink, false)
          g.fill(mx0 + 12, cy0 + 19, mx0 + mw - 12, cy0 + 20, (0x55A99B84 | 0))
          drawCenterStr(g, font, '거래 기록을 모두 지울까요?', mx0 + Math.floor(mw / 2), cy0 + 26, TH.inkRed, false)
          drawCenterStr(g, font, '지운 기록은 되돌릴 수 없습니다.', mx0 + Math.floor(mw / 2), cy0 + 39, TH.inkSoft, false)
          var cgY = cy0 + 62
          drawButton(g, font, mx0 + 30, cgY, 80, 18, '취소', { kind: 'bronze', hovered: hit(mx, my, mx0 + 30, cgY, 80, 18) })
          clickAreas.push({ x: mx0 + 30, y: cgY, w: 80, h: 18, fn: () => { state.modalItem = null } })
          drawButton(g, font, mx0 + 130, cgY, 80, 18, '지우기', { kind: 'red', hovered: hit(mx, my, mx0 + 130, cgY, 80, 18) })
          clickAreas.push({
            x: mx0 + 130, y: cgY, w: 80, h: 18,
            fn: () => { state.modalItem = null; mc.player.sendData('shop:admin_clear_logs', {}) }
          })
          return
        }

        if (state.modalItem.kind === 'restore') {
          var ry0 = my0 + 30
          drawModalBg(g, mx0, ry0, mw, 100)
          drawCenterStr(g, font, '백업 복원', mx0 + Math.floor(mw / 2), ry0 + 8, TH.ink, false)
          g.fill(mx0 + 12, ry0 + 19, mx0 + mw - 12, ry0 + 20, (0x55A99B84 | 0))
          drawCenterStr(g, font, '백업 파일로 복원할까요?', mx0 + Math.floor(mw / 2), ry0 + 25, TH.inkGold, false)
          drawCenterStr(g, font, '지금 상품 목록이 백업 내용으로 바뀝니다.', mx0 + Math.floor(mw / 2), ry0 + 37, TH.inkSoft, false)
          drawCenterStr(g, font, 'config/kubejs_shop_backup.json', mx0 + Math.floor(mw / 2), ry0 + 48, TH.inkFaint, false)
          var rgY = ry0 + 62
          drawButton(g, font, mx0 + 30, rgY, 80, 18, '취소', { kind: 'bronze', hovered: hit(mx, my, mx0 + 30, rgY, 80, 18) })
          clickAreas.push({ x: mx0 + 30, y: rgY, w: 80, h: 18, fn: () => { state.modalItem = null } })
          drawButton(g, font, mx0 + 130, rgY, 80, 18, '복원', { kind: 'gold', hovered: hit(mx, my, mx0 + 130, rgY, 80, 18) })
          clickAreas.push({
            x: mx0 + 130, y: rgY, w: 80, h: 18,
            fn: () => { state.modalItem = null; mc.player.sendData('shop:admin_restore', {}) }
          })
          return
        }

        if (state.modalItem.kind === 'delete') {
          var dy0 = my0 + 30
          drawModalBg(g, mx0, dy0, mw, 100)
          drawCenterStr(g, font, '상품 삭제', mx0 + Math.floor(mw / 2), dy0 + 8, TH.ink, false)
          g.fill(mx0 + 12, dy0 + 19, mx0 + mw - 12, dy0 + 20, (0x55A99B84 | 0))
          g.renderItem(entryStack(mObj), mx0 + 14, dy0 + 26)
          drawStr(g, font, fitText(font, state.modalItem.name + (mObj.componentsStr ? ' ✦' : ''), mw - 44), mx0 + 36, dy0 + 30, rarityHex(mObj.rarity), false)
          drawCenterStr(g, font, '정말 이 상품을 삭제할까요?', mx0 + Math.floor(mw / 2), dy0 + 48, TH.inkRed, false)
          var dY = dy0 + 62
          drawButton(g, font, mx0 + 30, dY, 80, 18, '취소', { kind: 'bronze', hovered: hit(mx, my, mx0 + 30, dY, 80, 18) })
          clickAreas.push({ x: mx0 + 30, y: dY, w: 80, h: 18, fn: () => { state.modalItem = null } })
          drawButton(g, font, mx0 + 130, dY, 80, 18, '삭제', { kind: 'red', hovered: hit(mx, my, mx0 + 130, dY, 80, 18) })
          clickAreas.push({
            x: mx0 + 130, y: dY, w: 80, h: 18,
            fn: () => {
              var sid = mObj.id
              state.modalItem = null
              mc.player.sendData('shop:admin_remove', { id: sid })
            }
          })
          return
        }

        // ── 수량 · 확인 (trade) ─────────────────────────────────
        var unit = Math.max(1, Math.floor(Number(mObj.count) || 1))
        var qtyNum = readQty()
        var totalItems = unit * qtyNum
        var uBuy = buyUnitPrice(mObj)
        var uSell = sellUnitPrice(mObj)
        var totalBuy = buyTotalPrice(mObj, qtyNum)
        var totalSell = sellTotalPrice(mObj, qtyNum)
        var have = invCount(mObj)
        var haveBundles = Math.floor(have / unit)
        var mStock = Number(mObj.stock)
        if (isNaN(mStock)) mStock = -1
        var dynOn = parseDynamic(mObj.dynamic) === 1

        drawModalBg(g, mx0, my0, mw, mh)

        // 머리: 아이콘 + 이름 + 즐겨찾기
        g.renderItem(entryStack(mObj), mx0 + 12, my0 + 10)
        drawStr(g, font, fitText(font, state.modalItem.name + (mObj.componentsStr ? ' ✦' : ''), mw - 74), mx0 + 34, my0 + 10, rarityHex(mObj.rarity), false)
        var mFav = Boolean(state.favs[mObj.id])
        var mStarX = mx0 + mw - 24
        var mStarY = my0 + 8
        var mStarHov = hit(mx, my, mStarX - 3, mStarY - 2, 14, 13)
        if (mStarHov) g.fill(mStarX - 3, mStarY - 2, mStarX + 11, mStarY + 11, (0x30000000 | 0))
        drawStr(g, font, mFav ? '★' : '☆', mStarX, mStarY, mFav ? (0xFFB05A0A | 0) : (0xFF8A6C48 | 0), false)
        clickAreas.push({
          x: mStarX - 3, y: mStarY - 2, w: 14, h: 13,
          fn: () => {
            var sid = mObj.id
            state.favs[sid] = !Boolean(state.favs[sid])
            mc.player.sendData('shop:toggle_fav', { id: sid })
          }
        })

        var stLineCol = (mStock < 0) ? TH.inkGreen : ((mStock === 0) ? TH.inkRed : TH.ink)
        drawStr(g, font, '재고: ' + stockText(mStock), mx0 + 34, my0 + 22, stLineCol, false)

        if (mObj.componentsStr) {
          var sumLines = componentsSummary(mObj.componentsStr)
          var sumTxt = sumLines.length > 0 ? sumLines[0].text : '커스텀 데이터'
          if (sumLines.length > 1) sumTxt = sumTxt + ' 외 ' + (sumLines.length - 1)
          drawStr(g, font, fitText(font, '✦ ' + sumTxt, mw - 46), mx0 + 12, my0 + 33, TH.inkPurple, false)
        } else if (badgeText(mObj.badge)) {
          drawTag(g, font, mx0 + 12, my0 + 32, badgeLabel(mObj.badge) + ' 상품', badgeStyle(mObj.badge), 10)
        }
        g.fill(mx0 + 12, my0 + 44, mx0 + mw - 12, my0 + 45, (0x55A99B84 | 0))

        drawStr(g, font, '수량(개)', mx0 + 12, my0 + 53, TH.inkSoft, false)
        var qtyHintOver = (mStock >= 0 && qtyNum > mStock)
        if (qtyHintOver) {
          drawStr(g, font, fitText(font, '재고 ' + mStock + '개까지', mw - 162), mx0 + 152, my0 + 53, TH.inkRed, false)
        } else {
          // v14: 1 · 16 · 64 빠른 선택 (개당 거래라 한 개씩만 올리면 64개가 오래 걸린다)
          var qsets = [1, 16, 64]
          for (var qi = 0; qi < qsets.length; qi++) {
            (function (n) {
              var qbx = mx0 + 152 + qi * 21
              drawButton(g, font, qbx, my0 + 51, 18, 12, String(n), { kind: qtyNum === n ? 'gold' : 'dark', hovered: hit(mx, my, qbx, my0 + 51, 18, 12) })
              clickAreas.push({
                x: qbx, y: my0 + 51, w: 18, h: 12,
                fn: () => {
                  if (qtyBox) qtyBox.setValue(String(n))
                  if (state.modalItem) state.modalItem.qty = String(n)
                }
              })
            })(qsets[qi])
          }
        }

        g.fill(mx0 + 12, my0 + 68, mx0 + mw - 12, my0 + 69, (0x55A99B84 | 0))
        drawStr(g, font, '총 ' + totalItems + '개', mx0 + 12, my0 + 72, TH.ink, false)
        var haveStr = '보유: ' + have + '개'
        drawRightStr(g, font, haveStr, mx0 + mw - 12, my0 + 72, TH.inkGreen, false)
        drawStr(g, font, '총 구매가: ' + (uBuy > 0 ? SHARED.formatMoney(totalBuy) + '원' : '불가'), mx0 + 12, my0 + 84, TH.inkGold, false)
        drawStr(g, font, fitText(font, '총 판매가: ' + (mObj.sellPrice > 0 ? (SHARED.formatMoney(totalSell) + '원 (손상 시 내구도 비례)') : '불가'), mw - 24), mx0 + 12, my0 + 95, TH.inkGreen, false)
        if (dynOn) {
          drawStr(g, font, fitText(font, '시세 ' + rateText(mObj) + '  (기본가 대비 ' + rateOf(mObj) + '%)', mw - 24), mx0 + 12, my0 + 106, rateColor(mObj), false)
        } else if (mObj.buyPrice > 0 || mObj.sellPrice > 0) {
          drawStr(g, font, '고정가 상품', mx0 + 12, my0 + 106, TH.inkFaint, false)
        }

        g.fill(mx0 + 12, my0 + 116, mx0 + mw - 12, my0 + 117, (0x55A99B84 | 0))

        var sbY = my0 + 120
        var canBuy = uBuy > 0 && mStock !== 0
        var bW = Math.floor((mw - 24 - 8) / 3)
        drawButton(g, font, mx0 + 12, sbY, bW, 18, '구매', { kind: 'gold', active: canBuy, hovered: hit(mx, my, mx0 + 12, sbY, bW, 18) })
        clickAreas.push({
          x: mx0 + 12, y: sbY, w: bW, h: 18,
          fn: () => {
            if (!canBuy) return
            var sid = mObj.id
            var qv = readQty()
            state.modalItem = null
            mc.player.sendData('shop:buy', { id: sid, qty: qv })
          }
        })
        var canSell = mObj.sellPrice > 0
        var b2X = mx0 + 12 + bW + 4
        drawButton(g, font, b2X, sbY, bW, 18, '판매', { kind: 'bronze', active: canSell, hovered: hit(mx, my, b2X, sbY, bW, 18) })
        clickAreas.push({
          x: b2X, y: sbY, w: bW, h: 18,
          fn: () => {
            if (!canSell) return
            var sid = mObj.id
            var qv = readQty()
            state.modalItem = null
            mc.player.sendData('shop:sell', { id: sid, qty: qv })
          }
        })
        var canSellAll = uSell > 0 && haveBundles >= 1
        var b3X = b2X + bW + 4
        var b3W = mx0 + mw - 12 - b3X
        drawButton(g, font, b3X, sbY, b3W, 18, '전부 팔기', { kind: 'bronze', active: canSellAll, hovered: hit(mx, my, b3X, sbY, b3W, 18) })
        clickAreas.push({
          x: b3X, y: sbY, w: b3W, h: 18,
          fn: () => {
            if (!canSellAll) return
            var sid = mObj.id
            state.modalItem = null
            mc.player.sendData('shop:sell_all', { id: sid })
          }
        })

        var cy2 = my0 + 142
        var canCart = canBuy
        var inCart = cartQty(mObj.id)
        var cartLabel = inCart > 0 ? ('장바구니 담기 (' + inCart + ')') : '장바구니 담기'
        var cW = Math.floor((mw - 24) * 0.56)
        drawButton(g, font, mx0 + 12, cy2, cW, 18, cartLabel, { kind: 'bronze', active: canCart, hovered: hit(mx, my, mx0 + 12, cy2, cW, 18) })
        clickAreas.push({
          x: mx0 + 12, y: cy2, w: cW, h: 18,
          fn: () => {
            if (!canCart) return
            var qv = readQty()
            var okAdd = cartAdd(mObj, qv)
            state.modalItem = null
            if (okAdd) {
              state.statusMsg = '장바구니에 담았습니다: ' + entryDisplayName(mObj) + ' x' + qv + '개 (담긴 상품 ' + state.cart.length + '종)'
            }
          }
        })
        var nX = mx0 + 12 + cW + 4
        drawButton(g, font, nX, cy2, mx0 + mw - 12 - nX, 18, '닫기', { kind: 'dark', hovered: hit(mx, my, nX, cy2, mx0 + mw - 12 - nX, 18) })
        clickAreas.push({ x: nX, y: cy2, w: mx0 + mw - 12 - nX, h: 18, fn: () => { state.modalItem = null } })
      } finally {
        g.pose().popPose()
      }
    }

    // 상품별 보유 수량: 서버가 entry.id 기준으로 정확히 세어 준 값을 우선 쓴다
    function invCount(entry) {
      if (!entry) return 0
      var byId = state.invCounts[String(entry.id)]
      if (byId !== undefined && byId !== null) return Number(byId) || 0
      if (!entry.componentsStr) return Number(state.invCounts[String(entry.itemId)] || 0)
      return 0
    }

    function findShopItem(id) {
      for (var i = 0; i < state.shopItems.length; i++) {
        if (state.shopItems[i].id === id) return state.shopItems[i]
      }
      return null
    }

    function shopIndexOf(id) {
      for (var i = 0; i < state.shopItems.length; i++) {
        if (state.shopItems[i].id === id) return i
      }
      return -1
    }

    // ── 장바구니 상태 ──────────────────────────────────────
    function cartIndex(id) {
      for (var i = 0; i < state.cart.length; i++) {
        if (String(state.cart[i].id) === String(id)) return i
      }
      return -1
    }

    function cartQty(id) {
      var idx = cartIndex(id)
      return idx < 0 ? 0 : Math.floor(Number(state.cart[idx].qty) || 0)
    }

    function cartItemCount() {
      var n = 0
      for (var i = 0; i < state.cart.length; i++) {
        var en = findShopItem(state.cart[i].id)
        var unit = en ? Math.max(1, Math.floor(Number(en.count) || 1)) : 1
        n += unit * Math.floor(Number(state.cart[i].qty) || 0)
      }
      return n
    }

    function cartTotal() {
      var sum = 0
      for (var i = 0; i < state.cart.length; i++) {
        var en = findShopItem(state.cart[i].id)
        if (!en) continue
        sum += buyTotalPrice(en, Math.floor(Number(state.cart[i].qty) || 0))
      }
      return sum
    }

    function cartAdd(entry, qty) {
      var q = Math.max(1, Math.floor(Number(qty) || 1))
      if (q > 999) q = 999
      var idx = cartIndex(entry.id)
      if (idx >= 0) {
        state.cart[idx].qty = Math.min(999, Math.floor(Number(state.cart[idx].qty) || 0) + q)
        saveCart()
        return true
      }
      if (state.cart.length >= MAX_CART_LINES) {
        state.statusMsg = '장바구니는 최대 ' + MAX_CART_LINES + '종까지 담을 수 있습니다.'
        return false
      }
      state.cart.push({ id: String(entry.id), qty: q })
      saveCart()
      return true
    }

    function cartRemove(id) {
      var idx = cartIndex(id)
      if (idx >= 0) {
        state.cart.splice(idx, 1)
        saveCart()
      }
    }

    function cartBump(id, delta) {
      var idx = cartIndex(id)
      if (idx < 0) return
      var next = Math.floor(Number(state.cart[idx].qty) || 0) + delta
      if (next < 1) next = 1
      if (next > 999) next = 999
      if (next === Math.floor(Number(state.cart[idx].qty) || 0)) return
      state.cart[idx].qty = next
      saveCart()
    }

    // 담긴 상품 중 결제할 수 없는 것이 있으면 그 이유를 돌려준다
    function cartIssue() {
      if (state.cart.length < 1) return '장바구니가 비어 있습니다.'
      for (var i = 0; i < state.cart.length; i++) {
        var en = findShopItem(state.cart[i].id)
        var q = Math.floor(Number(state.cart[i].qty) || 0)
        if (!en) return '판매가 끝난 상품이 있습니다. 빼 주세요.'
        if (!(en.buyPrice > 0)) return entryDisplayName(en) + ' 은(는) 구매할 수 없습니다.'
        if (Number(en.stock) === 0) return entryDisplayName(en) + ' 은(는) 품절입니다.'
        if (Number(en.stock) > 0 && q > Number(en.stock)) return entryDisplayName(en) + ' 재고가 부족합니다. (남은 ' + en.stock + '개)'
      }
      if (cartTotal() > Number(state.balance)) return '잔액이 부족합니다. (필요: ' + SHARED.formatMoney(cartTotal()) + '원)'
      return ''
    }

    // 새로고침 때 사라진 상품은 장바구니에서도 정리한다
    function pruneCart() {
      var next = []
      for (var i = 0; i < state.cart.length; i++) {
        if (findShopItem(state.cart[i].id)) next.push(state.cart[i])
      }
      var changed = (next.length !== state.cart.length)
      state.cart = next
      if (state.cart.length <= 0) state.cartPage = 0
      if (changed) saveCart()
    }

    // v13: 장바구니가 바뀔 때마다 서버에 바로 저장한다 (창을 닫거나 재접속해도 유지)
    function saveCart() {
      if (cartSaveBroken) return
      try {
        if (!mc.player) return
        mc.player.sendData('shop:save_cart', { itemsText: cartTextOf(state.cart) })
      } catch (e) {
        cartSaveBroken = true
        console.error('[Shop] 장바구니를 서버에 저장하지 못했습니다: ' + e)
      }
    }

    function syncInputs() {
      var inBrowse = (state.tab === 'browse') && !state.modalItem
      var inAdmin = (state.tab === 'admin' && state.isOp) && !state.modalItem
      var inLogs = (state.tab === 'logs') && !state.modalItem
      var inTrade = Boolean(state.modalItem) && state.modalItem.kind === 'trade'
      if (searchBox) searchBox.visible = inBrowse
      if (logSearchBox) logSearchBox.visible = inLogs
      if (adminIdBox) adminIdBox.visible = inAdmin
      if (adminCntBox) adminCntBox.visible = inAdmin
      if (adminBuyBox) adminBuyBox.visible = inAdmin
      if (adminSellBox) adminSellBox.visible = inAdmin
      if (adminStockBox) adminStockBox.visible = inAdmin
      if (qtyBox) qtyBox.visible = inTrade
    }

    function readQty() {
      var raw = qtyBox ? String(qtyBox.getValue() || '').trim() : '1'
      var n = Math.floor(Number(raw))
      if (isNaN(n) || n < 1) n = 1
      if (n > 999) n = 999
      return n
    }

    // v10: 휠로 수량 조절 — 입력칸이 비어 있거나 잘못된 값이면 1 을 기준으로 ±delta
    function scrollQty(delta) {
      var step = Math.floor(Number(delta) || 0)
      if (!step) return readQty()
      var next = readQty() + step
      if (next < 1) next = 1
      if (next > 999) next = 999
      if (qtyBox) qtyBox.setValue(String(next))
      if (state.modalItem && state.modalItem.kind === 'trade') state.modalItem.qty = String(next)
      return next
    }

    function enterEdit(sh, name) {
      state.editId = String(sh.id)
      state.editName = String(name)
      state.editComponents = String(sh.componentsStr || '')
      state.editRate = rateOf(sh)
      state.draftComponents = ''
      state.adminDynamic = parseDynamic(sh.dynamic) === 1
      state.adminBadge = parseBadge(sh.badge)
      if (adminIdBox) {
        adminIdBox.setValue(String(sh.itemId))
        adminIdBox.setEditable(false)
        state.adminIdWatched = String(sh.itemId)
      }
      if (adminCntBox) adminCntBox.setValue('1')
      if (adminBuyBox) adminBuyBox.setValue(String(sh.buyPrice))
      if (adminSellBox) adminSellBox.setValue(String(sh.sellPrice))
      if (Number(sh.stock) < 0) {
        state.adminUnlimited = true
        if (adminStockBox) {
          adminStockBox.setValue('-1')
          adminStockBox.setEditable(false)
        }
      } else {
        state.adminUnlimited = false
        if (adminStockBox) {
          adminStockBox.setValue(String(sh.stock))
          adminStockBox.setEditable(true)
        }
      }
    }

    function exitEdit() {
      state.editId = ''
      state.editName = ''
      state.editComponents = ''
      state.editRate = 100
      if (adminIdBox) adminIdBox.setEditable(true)
      if (adminStockBox) adminStockBox.setEditable(!state.adminUnlimited)
    }

    function readStock() {
      if (state.adminUnlimited) return -1
      var raw = adminStockBox ? String(adminStockBox.getValue() || '').trim() : '-1'
      var n = Math.floor(Number(raw))
      if (isNaN(n) || n < 0) return -1
      return n
    }

    function openShopScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()
          var L = layoutOf(this.width, this.height)

          searchBox = new McEditBox(this.font, L.searchX, L.searchY, L.searchW, L.searchH, Text.of('검색'))
          searchBox.setMaxLength(32)
          searchBox.setValue(state.searchText)
          try { searchBox.setHint(Text.of('아이템 이름 검색')) } catch (eH) {}
          this.addRenderableWidget(searchBox)

          logSearchBox = new McEditBox(this.font, L.cx + L.cwFull - 15 - 4 - 112, L.cy - 1, 112, 13, Text.of('플레이어/아이템 검색'))
          logSearchBox.setMaxLength(32)
          logSearchBox.setValue(state.logSearchText)
          try { logSearchBox.setHint(Text.of('플레이어/아이템 검색')) } catch (eH2) {}
          this.addRenderableWidget(logSearchBox)

          adminIdBox = new McEditBox(this.font, L.cx + 4, L.cy + 14, 192, 14, Text.of('아이템 ID'))
          adminIdBox.setMaxLength(64)
          adminIdBox.setValue('minecraft:diamond')
          state.adminIdWatched = 'minecraft:diamond'
          this.addRenderableWidget(adminIdBox)

          // v14: 개당 거래 — 수량칸은 '개당 1' 고정(고칠 수 없게)
          adminCntBox = new McEditBox(this.font, L.cx + 8, L.cy + 46, 52, 14, Text.of('개당'))
          adminCntBox.setMaxLength(2)
          adminCntBox.setValue('1')
          adminCntBox.setEditable(false)
          this.addRenderableWidget(adminCntBox)

          adminBuyBox = new McEditBox(this.font, L.cx + 68, L.cy + 46, 70, 14, Text.of('구매가'))
          adminBuyBox.setMaxLength(10)
          adminBuyBox.setValue('256')
          this.addRenderableWidget(adminBuyBox)

          adminSellBox = new McEditBox(this.font, L.cx + 146, L.cy + 46, 70, 14, Text.of('판매가'))
          adminSellBox.setMaxLength(10)
          adminSellBox.setValue('96')
          this.addRenderableWidget(adminSellBox)

          adminStockBox = new McEditBox(this.font, L.cx + 224, L.cy + 46, 52, 14, Text.of('재고'))
          adminStockBox.setMaxLength(6)
          adminStockBox.setValue(state.adminUnlimited ? '-1' : '0')
          adminStockBox.setEditable(!state.adminUnlimited)
          this.addRenderableWidget(adminStockBox)

          qtyBox = new McEditBox(this.font, L.px + 80 + 92, L.py + 34 + 50, 56, 16, Text.of('수량'))
          qtyBox.setMaxLength(3)
          qtyBox.setValue(state.modalItem && state.modalItem.qty ? String(state.modalItem.qty) : '1')
          this.addRenderableWidget(qtyBox)

          syncInputs()
        },

        renderBackground(g, mx, my, partialTick) {},

        render(g, mx, my, partialTick) {
          this.super$renderBackground(g, mx, my, partialTick)
          clickAreas.length = 0
          hoverTip = null

          // 위젯 값 → 상태
          if (searchBox) state.searchText = String(searchBox.getValue() || '')
          if (logSearchBox) state.logSearchText = String(logSearchBox.getValue() || '')
          if (qtyBox && state.modalItem && state.modalItem.kind === 'trade') {
            state.modalItem.qty = String(qtyBox.getValue() || '')
          }
          if (adminIdBox && !state.editId) {
            var curAdminId = String(adminIdBox.getValue() || '')
            if (state.adminIdWatched !== null && curAdminId !== state.adminIdWatched) {
              if (state.draftComponents) state.draftComponents = ''
            }
            state.adminIdWatched = curAdminId
          }

          var L = layoutOf(this.width, this.height)

          // 검색칸 · 수량칸 위치 (창 크기가 바뀌어도 따라간다)
          if (searchBox) {
            try {
              searchBox.setX(L.searchX)
              searchBox.setY(L.searchY)
            } catch (eW) {}
          }
          if (state.modalItem && state.modalItem.kind === 'trade' && qtyBox) {
            var mg0 = modalGeom(L)
            try {
              qtyBox.setX(mg0.x + 92)
              qtyBox.setY(mg0.y + 50)
            } catch (eQ) {}
            if (pendingFocus) {
              pendingFocus = false
              try { this.setFocused(qtyBox) } catch (eF) {}
            }
          }
          if (logSearchBox) {
            try {
              logSearchBox.setX(L.cx + L.cwFull - 15 - 4 - 112)
              logSearchBox.setY(L.cy - 1)
            } catch (eL) {}
          }
          syncInputs()
          if (qtyBox && !qtyBox.visible) {
            try { if (this.getFocused() === qtyBox) this.setFocused(null) } catch (eG) {}
          }

          // ── 창 ────────────────────────────────────────────────
          drawWindow(g, L.px, L.py, L.pw, L.ph)
          drawTopBar(g, this.font, L, mx, my)
          drawTabs(g, this.font, L, mx, my)

          // 탭과 내용 사이 구분선
          var divX = L.tabX + L.tabW + 3
          g.fill(divX, L.top - 2, divX + 1, L.bot, (0x55000000 | 0))
          g.fill(divX + 1, L.top - 2, divX + 2, L.bot, (0x40B7A98F | 0))

          // 내용 판 (양피지) — 탭마다 폭이 다르다
          if (state.tab === 'browse') {
            drawPaper(g, L.cx - 3, L.cy - 3, L.cw + 6, L.bot - L.cy + 3)
          } else if (state.tab === 'cart' || state.tab === 'logs' || (state.tab === 'admin' && state.isOp)) {
            drawPaper(g, L.cx - 3, L.cy - 3, L.cwFull + 6, L.bot - L.cy + 3)
          }

          if (state.tab === 'browse') {
            drawBrowseTab(g, this.font, L, mx, my)
          } else if (state.tab === 'cart') {
            drawCartTab(g, this.font, L, mx, my)
          } else if (state.tab === 'admin' && state.isOp) {
            drawAdminTab(g, this.font, L, mx, my)
          } else if (state.tab === 'logs') {
            drawLogsTab(g, this.font, L, mx, my)
          } else {
            state.tab = 'browse'
          }

          if (state.modalItem) drawModal(g, this.font, L, mx, my)

          // 위젯(검색/관리/수량 입력칸)은 항상 맨 위
          this.super$render(g, mx, my, partialTick)

          // 수량 입력칸은 위 super$render 가 모달 위에 이미 그린다.
          // 여기서 한 번 더 그리면 같은 자리에 글자가 두 겹으로 겹친다.

          // 안내문
          if (state.statusMsg && !state.modalItem) {
            var smTxt = fitText(this.font, state.statusMsg, Math.max(80, L.cw - 20))
            var smW = this.font.width(smTxt) + 12
            var smX = L.cx
            var smY = L.bot - L.bottomH - L.statusH + 1
            drawChip(g, this.font, smX, smY, smW, 12, smTxt, TH.inkGreen)
          }

          if (hoverTip && !state.modalItem) {
            drawTooltip(g, this.font, mx, my, this.width, this.height, hoverTip)
          }
        },

        mouseScrolled(mx, my, sx, sy) {
          // v10: 구매/판매 모달이 열려 있으면 휠은 수량 조절용 — 뒤쪽 페이지는 넘기지 않는다
          //      (삭제/복원/기록지우기 확인 모달은 예전과 똑같이 둔다)
          if (state.modalItem && state.modalItem.kind === 'trade') {
            var wheelStep = shiftDown() ? 10 : 1
            if (sy > 0) scrollQty(wheelStep)
            else if (sy < 0) scrollQty(-wheelStep)
            return true
          }
          if (state.modalItem) return false
          if (state.tab === 'browse' && state.totalPages > 1) {
            if (sy < 0 && state.page < state.totalPages - 1) { state.page++; return true }
            if (sy > 0 && state.page > 0) { state.page--; return true }
          }
          if (state.tab === 'cart' && state.cartTotalPages > 1) {
            if (sy < 0 && state.cartPage < state.cartTotalPages - 1) { state.cartPage++; return true }
            if (sy > 0 && state.cartPage > 0) { state.cartPage--; return true }
          }
          if (state.tab === 'admin' && state.adminTotalPages > 1) {
            if (sy < 0 && state.adminPage < state.adminTotalPages - 1) { state.adminPage++; return true }
            if (sy > 0 && state.adminPage > 0) { state.adminPage--; return true }
          }
          if (state.tab === 'logs' && state.logTotalPages > 1) {
            if (sy < 0 && state.logPage < state.logTotalPages - 1) { state.logPage++; return true }
            if (sy > 0 && state.logPage > 0) { state.logPage--; return true }
          }
          return false
        },

        mouseClicked(mx, my, button) {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button === 0) {
            for (var i = clickAreas.length - 1; i >= 0; i--) {
              var a = clickAreas[i]
              if (hit(mx, my, a.x, a.y, a.w, a.h)) {
                a.fn()
                return true
              }
            }
          }
          return false
        },

        removed() {
          // v13: 창을 닫을 때 한 번 더 저장해 둔다 (변경 즉시 저장의 보조)
          saveCart()
          activeRefresh = null
          activeMarket = null
          this.super$removed()
        },

        isPauseScreen() {
          return false
        }
      }, Text.of('서버 상점'))
    }

    activeRefresh = function (newState) {
      state.balance = newState.balance
      state.isOp = newState.isOp
      state.selfName = newState.selfName
      state.shopItems = newState.shopItems
      state.invCounts = newState.invCounts
      state.heldItemId = newState.heldItemId
      state.heldItemComponents = newState.heldItemComponents
      state.heldItemName = newState.heldItemName
      state.statusMsg = newState.statusMsg
      state.favs = newState.favs
      state.logs = newState.logs
      if (newState.clearCart) state.cart = []
      pruneCart()
      if (!state.isOp && state.tab !== 'browse' && state.tab !== 'cart' && state.tab !== 'logs') state.tab = 'browse'
    }

    // v9: 1시간 자동 시세 변동 — 열려 있는 화면의 시세만 갈아 끼운다
    activeMarket = function (items) {
      var prev = state.modalItem
      state.shopItems = items
      pruneCart()
      // 상품 창을 열어 둔 채로 시세가 바뀌면 창 안의 가격도 같은 상품의 새 값으로 바꿔 준다
      if (prev && prev.kind === 'trade' && prev.item) {
        var fresh = findShopItem(prev.item.id)
        if (fresh) prev.item = fresh
      }
    }

    mc.setScreen(openShopScreen())
  })

  // v9: 서버가 1시간마다 보내는 새 시세 — 상점 화면이 열려 있을 때만 반영한다
  //     (화면이 닫혀 있으면 아무 것도 하지 않으므로 GUI 가 강제로 열리지 않는다)
  // 점검 시작 시 서버가 보내는 강제 종료 — 열려 있는 상점 화면만 닫는다
  NetworkEvents.dataReceived('shop:close', event => {
    if (!activeRefresh) return
    activeRefresh = null
    activeMarket = null
    try { McMinecraft.getInstance().setScreen(null) } catch (e) {}
  })

  NetworkEvents.dataReceived('shop:market_update', event => {
    if (!activeMarket) return
    var items = parseShopText(joinedText(event.data, 'shopText'))
    if (!items || items.length < 1) return
    activeMarket(items)
  })
})()
