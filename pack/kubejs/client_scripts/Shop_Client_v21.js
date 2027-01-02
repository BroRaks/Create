// kubejs/client_scripts/Shop_Client_v21.js
// v24 (2027-01-02) — UI 통일: SG «모노 다크 글래스» 전면 리뉴얼 (RS-A · PF-C · AT-B v2 · exchange_glass 와 같은 디자인 언어)
//   · 옛 양피지 톤(shop_parchment · life_parchment · shop_*.png)을 버리고 반투명 옵시디언 유리 +
//     1px 하이라이트 보더 + 에메랄드 포인트(구매·활성·선택) / 금색 지갑 / 빨강(판매·주의) 로 전면 교체.
//   · 텍스처: assets/kubejs/textures/gui/shop_glass/ (9-slice 30장 + glow + Phosphor 아이콘 24칸 아틀라스 ·
//     8-bit RGBA · rgb<4 0픽셀) + gui/money_won.png — 없으면 그 조각만 fill 폴백.
//   · 모든 blit 은 rawBlit 하나를 거친다 (RenderSystem.enableBlend / defaultBlendFunc /
//     setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원).
//   · 왼쪽 사이드 독 = 다크 글래스 알약 + Phosphor 글리프(DOCK_ICON) · 선택 '상점' = 에메랄드 유리 + 글로우.
//   · 설계 캔버스(584×340 + 왼쪽 독 48) · 좌표 · 클릭 영역 · 패킷 · 통신은 v23.3 과 100% 같다.
//     기능 무변경: 9탭 카테고리 · 검색 · 정렬 · 페이지 · 즐겨찾기 · 시세 스파크라인 · 동적 시세 ·
//     장바구니(8줄 + 결제 요약 판 e0695ad) · 일괄 결제 · 거래기록 · OP 상점관리 · 수량/확인 모달 ·
//     [장착 중 비교](EquipCompare ef6bb8a) · 서버/startup 스크립트 무변경.
//
// v23.3 (2027-01-01) — 카탈로그 v30: 생활 상점 갑옷·방어구 27종 제외 · '갑옷' 카테고리 탭 폐지(10종 → 9종)
//   · 카테고리 탭과 상점관리 분류 단추는 CATEGORIES.length 로 폭을 나누므로 9종(전체·무기·도구·포션·블록·음식·광물·강화·기타)에 자동으로 맞춰진다.
//   · 상점에서 빠진 상품의 장바구니 줄은 창을 열 때 cartFromText·pruneCart 가 버리고, 즐겨찾기는 서버(v30)가 정리해 내려준다.
//   · 상품 카드 툴팁의 [장착 중 비교] 등 기존 기능은 그대로.
// v23.2 (2026-01-01) — 16번: 장바구니 탭 결제 요약 판 (총 결제 금액 · 현재 보유 잔액 · 결제 후 잔액)
//   · 장바구니 목록 아래에 3줄 요약 판을 두고 수량 변경·추가/삭제·비우기·잔액 변경 시 매 프레임 실시간 계산.
//   · 결제 후 잔액이 모자라면 초록 대신 '부족: N원' 빨강 강조 (전체 결제 버튼은 계속 비활성).
//   · 장바구니는 구매 전용(서버 shop:buy_cart) — 판매는 상세의 판매·전부 팔기에서 바로 처리한다.
//   · 그 자리를 위해 한 쪽 목록을 11줄 → 8줄로 줄인다. 기존 담기·수량·삭제·일괄 결제·패킷은 그대로.
// v23.1 (2026-12-31) — 15번: 상품 카드 툴팁에 [장착 중 비교] 블록 연결
//   · 장비(무기·방어구·보조손) 위에 호버하면 기존 상품 정보 아래에 비교 블록(▲ 초록 / ▼ 빨강)을 붙인다.
//   · 비교 계산은 EquipCompare_Client_v1.js 결과를 그대로 재사용 · 비장비는 기존 툴팁 그대로.
//   · 툴팁 상자 폭·높이를 화면 안으로 자르고, 화면이 짧으면 비교 줄부터 덜어 낸다.
// v23 (2026-12-31) — 15번: 상세 패널 시세 미니 그래프(스파크라인)
//   · 서버가 shopText 13번째 필드로 내려준 최근 시세(%) 스냅샷(최대 24개)을 꺾은선으로 그린다.
//   · 전시대 아래·이름 리본 위에 44px 칸: 제목 '시세 추이' + 직전 대비 ▲초록 / ▼빨강 / —회색,
//     시작가 기준선(점선) · 현재가 점 강조 · 최저/최고/현재 %.
//   · 이력이 1개 이하면 그래프 없이 '시세 기록 수집 중' 만 보여 준다 (가짜 선 없음).
//   · 기존 레이아웃·톤·구매/장바구니/판매 동작은 그대로 — 전시대 높이만 그만큼 줄인다.
// v22 (2026-12-18) — 인벤토리 9탭 일체형(다크 베이지 & 올리브 · 우편함톤) 리뉴얼
//   · 왼쪽 9탭 사이드바(Life_Client_v18 · Map_Client_v1 과 같은 모양 · life_parchment 아이콘)를
//     메인 상점 창 왼쪽에 밀착. '상점' 탭이 활성(세이지 #506B3E)이고 다른 탭을 누르면
//     life 의 탭 전환(tapTab)으로 넘어간다.
//   · 오른쪽 메인 상점 창: 바깥 틀 #C5B9A1 · 외곽선 #4A4232 · 안쪽 라운드 카드 #D0C5AF/#D6CCB7,
//     활성/구매 #506B3E · 판매/주의 #B8968A(뮤트 테라코타) · 글자 #2E2A22.
//   · 설계 캔버스는 584x340(+사이드바 48) 고정 — 화면에 맞춰 통째로 축소(k) · 가운데 정렬
//     (Map_Client_v1 과 같은 방식 · 그리기는 pose translate+scale · 입력칸 EditBox 만 화면 좌표)
//   · 텍스처: life_parchment 공용(frame · widgets · icons) + shop_parchment 전용
//     (window.png · widgets.png · showcase.png) — 하나라도 없으면 그 부분만 fill 폴백
//   · 기능은 v21 과 100% 같다: 탭 4종(상점·장바구니·거래기록·상점관리 — 상단 가로 탭),
//     검색 · 원 잔액 · 닫기 · 카테고리 10종 · 정렬 5단계 · 페이지 · 즐겨찾기(★) · 재고·시세·배지
//     우측 상세(전시대 · 이름 · 설명 · 구매가/판매가/재고/보유/시세/분류 · 수량 스테퍼 ·
//     구매하기 · 장바구니 담기 · 판매 · 전부 팔기) · 장바구니 서버 저장 · 일괄 결제 · 거래기록 ·
//     OP 상점 관리 · 수량·확인 모달 · 1시간 자동 시세 변동
//
// 감사 수정 (2026-12-16): 관리자 가격 역전(매입 x 1.05 >= 구매) 사전 차단. 서버가 최종 검증한다.
// 2026-12-19 (형락님 "상점에 내구도 달은 갑옷 장비들은 못팔게해줘"): 내구도가 닳은 장비는 판매 불가.
//   서버가 damagedCountsText 로 손상 보유 수를 내려주면 카드 툴팁·상세·수량 창에
//   '내구도 손상 · 판매 불가' 안내를 띄우고, 손상분만 있으면 판매 단추를 '판매 불가' 로 잠근다.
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
    // v30: 'armor'(갑옷) 카테고리 폐지 — 갑옷류를 새로 등록해도 이제 'etc'(기타)로 분류된다
    if (id.indexOf('helmet') >= 0 || id.indexOf('cap') >= 0 || id.indexOf('chestplate') >= 0 || id.indexOf('tunic') >= 0 || id.indexOf('leggings') >= 0 || id.indexOf('pants') >= 0 || id.indexOf('boots') >= 0 || id.indexOf('elytra') >= 0) return 'etc'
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
  var MODAL_DIM = (0xC006070A | 0)   // v24: 모노 다크 글래스 — 모달 뒤 딤

  var MAX_CART_LINES = 64  // 서버(Shop_Server_v12.js)와 같은 값
  var CART_ROWS = 8   // v23.2: 아래 결제 요약 판(3줄) 자리를 내주려고 11 → 8줄 (한 쪽 8줄 · 나머지는 쪽 넘김)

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

  // 등급 색 — 어두운 유리 배경 기준(RS-A · exchange_glass 와 같은 밝은 값)
  function rarityHex(rarity) {
    if (rarity === 'epic') return (0xFFD8A6FF | 0)
    if (rarity === 'rare') return (0xFF7CB7FF | 0)
    if (rarity === 'uncommon') return (0xFF6EE7B7 | 0)
    return (0xFFCBD4E0 | 0)
  }
  function rarityRgb(rarity) {
    if (rarity === 'epic') return [216, 166, 255]
    if (rarity === 'rare') return [124, 183, 255]
    if (rarity === 'uncommon') return [110, 231, 183]
    return [203, 212, 224]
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

  var COL_RATE_UP = (0xFFFF7A70 | 0)     // 시세 상승 — 빨강 (오른 가격)
  var COL_RATE_DOWN = (0xFF6EE7B7 | 0)   // 시세 하락 — 에메랄드
  var COL_RATE_FLAT = (0xFF929BAA | 0)   // 보합 — 회색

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

  // ══════════════════════════════════════════════════════════════
  // v23 (2026-12-31) — 시세 미니 그래프 (스파크라인)
  //   · 서버가 내려준 최근 시세(%) 스냅샷(최대 24개)을 꺾은선으로 그린다
  //   · 시작가 기준선(점선) · 현재가 점 강조 · 최저/최고/현재 % · 직전 대비 ▲초록 ▼빨강 —회색
  //   · 이력이 1개 이하면 그래프 없이 '시세 기록 수집 중' 만 보여 준다 (가짜 선 금지)
  // ══════════════════════════════════════════════════════════════
  var SPARK_MAX_POINTS = 24
  var COL_SPARK_UP = (0xFF6EE7B7 | 0)     // 상승 — 에메랄드
  var COL_SPARK_DOWN = (0xFFFF7A70 | 0)   // 하락 — 빨강
  var COL_SPARK_FLAT = (0xFF929BAA | 0)   // 보합 — 회색
  var COL_SPARK_BASE = (0x55FFFFFF | 0)   // 시작가 기준선(점선)

  function parsePriceHistory(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim()
    var out = []
    if (!s) return out
    var parts = s.split(',')
    for (var i = 0; i < parts.length; i++) {
      var t = String(parts[i]).trim()
      if (!t) continue
      var n = Math.round(Number(t))
      if (isNaN(n)) continue
      if (n < 50) n = 50
      if (n > 200) n = 200
      out.push(n)
    }
    if (out.length > SPARK_MAX_POINTS) out = out.slice(out.length - SPARK_MAX_POINTS)
    return out
  }

  function sparkStats(hist) {
    var n = hist ? hist.length : 0
    if (n < 1) return null
    var minV = hist[0]
    var maxV = hist[0]
    for (var i = 1; i < n; i++) {
      if (hist[i] < minV) minV = hist[i]
      if (hist[i] > maxV) maxV = hist[i]
    }
    var cur = hist[n - 1]
    var prev = n >= 2 ? hist[n - 2] : cur
    var pct = 0
    if (n >= 2 && prev > 0) pct = (cur - prev) / prev * 100
    var dir = 0
    if (pct > 0.05) dir = 1
    else if (pct < -0.05) dir = -1
    return { n: n, min: minV, max: maxV, cur: cur, prev: prev, pct: pct, dir: dir }
  }

  // 직전 대비 변동률 문자열 — 소수 1자리까지, .0 은 떼고
  function sparkPctText(pct) {
    var a = Math.abs(Number(pct) || 0)
    var r = Math.round(a * 10) / 10
    var s = String(r)
    if (s.length > 2 && s.indexOf('.0') === s.length - 2) s = s.substring(0, s.length - 2)
    return s
  }

  function sparkColor(dir) {
    if (dir > 0) return COL_SPARK_UP
    if (dir < 0) return COL_SPARK_DOWN
    return COL_SPARK_FLAT
  }

  // 1px 선분 (브레젠햄) — g.fill 만 쓴다 (GL 상태 조작 없음)
  function drawSparkSeg(g, x0, y0, x1, y1, col) {
    var dx = Math.abs(x1 - x0)
    var dy = Math.abs(y1 - y0)
    if (dx > 200) return
    var sx = x0 < x1 ? 1 : -1
    var sy = y0 < y1 ? 1 : -1
    var err = dx - dy
    var cx = x0
    var cy = y0
    var guard = 0
    while (guard < 400) {
      g.fill(cx, cy, cx + 1, cy + 1, col)
      if (cx === x1 && cy === y1) break
      var e2 = err * 2
      if (e2 > -dy) { err = err - dy; cx = cx + sx }
      if (e2 < dx) { err = err + dx; cy = cy + sy }
      guard++
    }
  }

  // 상세 패널 안 시세 그래프 한 칸 (x, y, w, h=44)
  function drawPriceSparkline(g, font, x, y, w, h, entry) {
    var hist = (entry && entry.history) ? entry.history : []
    drawStr(g, font, '시세 추이', x, y + 1, TH.inkSoft, false)
    if (!hist || hist.length < 2) {
      // 이력 0~1개 — 가짜 선 없이 수집 중 안내만
      drawCenterStr(g, font, '시세 기록 수집 중', x + Math.floor(w / 2), y + 17, TH.inkFaint, false)
      drawCenterStr(g, font, '1시간마다 자동 기록', x + Math.floor(w / 2), y + 29, TH.inkFaint, false)
      return
    }
    var st = sparkStats(hist)
    var col = sparkColor(st.dir)
    var dTxt = st.dir > 0 ? ('▲ +' + sparkPctText(st.pct) + '%')
      : (st.dir < 0 ? ('▼ -' + sparkPctText(st.pct) + '%') : '— 0%')
    drawRightStr(g, font, dTxt, x + w, y + 1, col, false)

    // 그래프 판
    var py = y + 11
    var ph = 23
    g.fill(x, py, x + w, py + ph, (0x66090A0D | 0))
    drawBoxBorder(g, x, py, w, ph, (0x24FFFFFF | 0))
    var ix = x + 3
    var iw = w - 6
    var iy = py + 3
    var ih = ph - 6
    var n = hist.length
    var span = st.max - st.min
    var xs = []
    var ys = []
    for (var i = 0; i < n; i++) {
      var px = ix + Math.round(i * (iw - 1) / (n - 1))
      var pyv = span > 0 ? (iy + ih - 1 - Math.round((hist[i] - st.min) / span * (ih - 1))) : (iy + Math.floor(ih / 2))
      xs.push(px)
      ys.push(pyv)
    }
    // 시작가 기준선 (점선)
    var baseY = ys[0]
    for (var bx = ix; bx < ix + iw; bx += 4) {
      var ex = bx + 2
      if (ex > ix + iw) ex = ix + iw
      g.fill(bx, baseY, ex, baseY + 1, COL_SPARK_BASE)
    }
    // 꺾은선
    for (var s = 1; s < n; s++) {
      drawSparkSeg(g, xs[s - 1], ys[s - 1], xs[s], ys[s], col)
    }
    // 현재가 강조 점 (3x3 테두리 + 밝은 중심)
    var lx = xs[n - 1]
    var ly = ys[n - 1]
    g.fill(lx - 1, ly - 1, lx + 2, ly + 2, col)
    g.fill(lx, ly, lx + 1, ly + 1, TH.offwhite)

    // 최저 · 최고 · 현재 (%)
    var fy = y + 35
    var lowTxt = '최저 ' + st.min + '%'
    var highTxt = '최고 ' + st.max + '%'
    var curTxt = '현재 ' + st.cur + '%'
    drawStr(g, font, lowTxt, x, fy, TH.inkFaint, false)
    drawStr(g, font, highTxt, x + font.width(lowTxt) + 5, fy, TH.inkFaint, false)
    drawRightStr(g, font, curTxt, x + w, fy, col, false)
  }

  function badgeText(badge) {
    if (badge === 'hot') return '인기'
    if (badge === 'pick') return '추천'
    return ''
  }

  function badgeColor(badge) {
    if (badge === 'hot') return (0xFFFF7A70 | 0)
    if (badge === 'pick') return (0xFF6EE7B7 | 0)
    return (0xFF929BAA | 0)
  }

  // v11: 배지 색감 한 곳에 모으기 — 카드 리본 / 카드 테두리 / 모달 / 상점관리 태그가 같은 톤을 쓴다
  var BADGE_STYLE = {
    hot: {
      glyph: '★',
      fill: (0xFFFF5A52 | 0), border: (0xFFFFB0A8 | 0), text: (0xFF1A0A08 | 0),
      tagFill: (0xFFFF5A52 | 0), tagBorder: (0xFFFFB0A8 | 0), tagText: (0xFF1A0A08 | 0),
      cardBorder: (0xFFC98A80 | 0), cardBorderHover: (0xFFFF7A70 | 0),
      hoverFill: (0xFFB8564A | 0)
    },
    pick: {
      glyph: '◆',
      fill: (0xFF34D399 | 0), border: (0xFF6EE7B7 | 0), text: (0xFF07221A | 0),
      tagFill: (0xFF34D399 | 0), tagBorder: (0xFF6EE7B7 | 0), tagText: (0xFF07221A | 0),
      cardBorder: (0xFF34D399 | 0), cardBorderHover: (0xFF6EE7B7 | 0),
      hoverFill: (0xE034D399 | 0)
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
    if (pd < 5) pd = 5
    var w = font.width(txt) + pd
    // v24: 옵시디언 유리 위 — 밝은 알약 필(인기=빨강 · 추천=에메랄드 + 어두운 글씨)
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
        badge: parts.length >= 12 ? parseBadge(unescapeField(parts[11])) : '',
        // v23: 시세 이력 (13번째 필드 · "100,102,104" · 예전 12필드 줄은 빈 이력)
        history: parts.length >= 13 ? parsePriceHistory(parts[12]) : []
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
    if (action === '구매') return (0xFFF0C878 | 0)
    if (action === '전부판매') return (0xFF6EE7B7 | 0)
    return (0xFF6EE7B7 | 0)
  }

  function actionLabel(action) {
    // 거래기록 '구분' 칸에는 판매 · 구매만 표시한다 — 전부 팔기로 기록된
    // 옛 줄(action '전부판매')도 판매로 보여 준다 (형락님: "구분에 판매 구매만 떠야하는데
    // 전부는 또뭐야"). 서버 기록의 '전부판매' 구분 값은 그대로 둔다.
    if (action === '전부판매') return '판매'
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

  var COL_CUSTOM = (0xFFD8A6FF | 0)
  var COL_ENCH = (0xFFD8A6FF | 0)
  var COL_DIM = (0xFF9AA4B2 | 0)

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

  // ⚖ [장착 중 비교] — 상점 툴팁 줄 (15번 · 2026-12-31)
  //   비교 계산은 EquipCompare_Client_v1.js 한 곳에만 있다 — 여기서는 그 결과를 상점 툴팁 줄로 옮기기만 한다.
  //   비장비·플레이어 없음이면 빈 배열 → 기존 툴팁 그대로.
  //   spacer(위 여백) 뒤에 헤더 '[장착 중 비교] · 부위 · vs 장착 장비', 그 아래 상승 ▲ 초록 / 하락 ▼ 빨강 줄.
  function equipCompareLines(entry) {
    var out = []
    if (!entry) return out
    var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (!G || !G.cli || typeof G.cli.equipCompareBlock !== 'function') return out
    var st = null
    try { st = entryStack(entry) } catch (eSt) { st = null }
    if (!st) return out
    var b = null
    try { b = G.cli.equipCompareBlock(st) } catch (e0) { b = null }
    if (!b) return out
    out.push({ text: '', color: TH.inkFaint, spacer: true })
    out.push({ text: String(b.head) + ' · ' + String(b.right), color: TH.inkGold, cmpHead: true })
    var rows = b.rows || []
    for (var i = 0; i < rows.length; i++) {
      out.push({
        text: String(rows[i].label) + '  ' + String(rows[i].text),
        color: rows[i].dir > 0 ? TH.inkGreen : TH.inkRed,
        cmpRow: true
      })
    }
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
  // v24 팔레트 — SG «모노 다크 글래스» (RS-A · PF-C · AT-B v2 · exchange_glass 와 같은 값)
  //   반투명 옵시디언 유리(~11,12,15) 위에 읽히는 밝은 글자 + 에메랄드 포인트 + 금색 지갑
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
  function T(r, g, b, a) {
    var k = Math.max(0, Math.min(1, a === undefined || a === null ? 1 : a))
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(146, 155, 170, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 190, 184, 1)
  var SKY = T(124, 200, 255, 1)
  var PURPLE = T(216, 166, 255, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var MINT_DEEP = T(9, 58, 44, 1)

  var TH = {
    // 글자 — 옵시디언 유리 위 밝은 글자 (기존 이름 유지)
    ink: WHITE,
    inkSoft: MUTED,
    inkFaint: FAINT,
    inkGold: GOLD,
    inkGoldHi: GOLD_HI,
    inkGreen: EMERALD_HI,
    inkRed: RED,
    inkBlue: SKY,
    inkPurple: PURPLE,
    cream: WHITE,
    creamHi: WHITE,
    creamDim: MUTED,
    creamGold: GOLD_HI,
    creamRed: RED_SOFT,
    // 재질
    wood: (0xFF0F1115 | 0),
    woodHi: (0xFF161A20 | 0),
    woodDark: (0xFF0B0D11 | 0),
    woodLine: (0x14FFFFFF | 0),
    brass: (0x66F0C878 | 0),
    brassHi: GOLD_HI,
    brassDark: (0x33FFFFFF | 0),
    paper: (0xFF101216 | 0),
    paperHi: (0xFF15181E | 0),
    paperEdge: (0x24FFFFFF | 0),
    paperShade: (0x0FFFFFFF | 0),
    card: (0xFF121419 | 0),
    cardHi: (0xFF161A20 | 0),
    sage: EMERALD,
    sageHi: EMERALD_HI,
    sageDk: (0xFF0A3A2C | 0),
    terra: RED,
    terraDk: (0xFF7A2E28 | 0),
    offwhite: WHITE,
    emerald: EMERALD,
    emeraldHi: EMERALD_HI,
    emeraldDk: (0xFF0A3A2C | 0),
    ruby: RED,
    rubyHi: RED_SOFT,
    // 반투명
    shade: (0x66040607 | 0),
    shade2: (0x33040607 | 0),
    glow: (0x4052D399 | 0),
    hi: (0x14FFFFFF | 0),
    dim: (0xB806080C | 0),
    modalDim: (0xC006070A | 0),
    hover: (0x14FFFFFF | 0)
  }
  // (v17 이름 호환)
  TH.text = TH.ink
  TH.dim = TH.inkSoft
  TH.faint = TH.inkFaint
  TH.gold = TH.inkGold
  TH.headText = TH.ink
  TH.headDim = TH.inkSoft


  // ══════════════════════════════════════════════════════════════
  // 텍스처 — shop_glass/ (SG «모노 다크 글래스») + gui/money_won.png
  //   · TEXDEF = { path, size:[w,h], corner } — 9-slice 한 변 = 4×corner px (= 2×corner 논리)
  //   · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
  //     setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원 (RS-A · PF-C 와 같은 규칙)
  //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var SG = 'textures/gui/shop_glass/'
  var TEXDEF = {
    win9: { path: SG + 'win9.png', size: [56, 56], corner: 14 },
    panel: { path: SG + 'panel.png', size: [40, 40], corner: 10 },
    modalBg: { path: SG + 'modalbg.png', size: [56, 56], corner: 14 },
    inset: { path: SG + 'inset.png', size: [40, 40], corner: 10 },
    showcase: { path: SG + 'showcase.png', size: [56, 56], corner: 14 },
    well: { path: SG + 'well.png', size: [40, 40], corner: 10 },
    slot: { path: SG + 'slot.png', size: [20, 20], corner: 5 },
    slotSel: { path: SG + 'slotsel.png', size: [20, 20], corner: 5 },
    card: { path: SG + 'card.png', size: [28, 28], corner: 7 },
    cardSel: { path: SG + 'cardsel.png', size: [28, 28], corner: 7 },
    cardHov: { path: SG + 'cardhov.png', size: [28, 28], corner: 7 },
    tabOn: { path: SG + 'tabon.png', size: [40, 40], corner: 10 },
    tabOff: { path: SG + 'taboff.png', size: [40, 40], corner: 10 },
    tabHov: { path: SG + 'tabhov.png', size: [40, 40], corner: 10 },
    chipOn: { path: SG + 'chipon.png', size: [32, 32], corner: 8 },
    chipOff: { path: SG + 'chipoff.png', size: [32, 32], corner: 8 },
    chipHov: { path: SG + 'chiphov.png', size: [32, 32], corner: 8 },
    btnOn: { path: SG + 'btnon.png', size: [40, 40], corner: 10 },
    btnOnHov: { path: SG + 'btnonhov.png', size: [40, 40], corner: 10 },
    btnOff: { path: SG + 'btnoff.png', size: [40, 40], corner: 10 },
    btnGhost: { path: SG + 'btnghost.png', size: [40, 40], corner: 10 },
    btnGhostHov: { path: SG + 'btnghosthov.png', size: [40, 40], corner: 10 },
    btnDanger: { path: SG + 'btndanger.png', size: [40, 40], corner: 10 },
    btnDangerHov: { path: SG + 'btndangerhov.png', size: [40, 40], corner: 10 },
    wallet: { path: SG + 'wallet.png', size: [32, 32], corner: 8 },
    field: { path: SG + 'field.png', size: [16, 16], corner: 4 },
    closeC: { path: SG + 'closec.png', size: [32, 32], corner: 8 },
    tipBg: { path: SG + 'tipbg.png', size: [32, 32], corner: 8 },
    ringRar: { path: SG + 'ringrar.png', size: [20, 20], corner: 5 },
    fillTint: { path: SG + 'filltint.png', size: [20, 20], corner: 5 },
    glow: { path: SG + 'glow.png', size: [128, 128] },
    icons: { path: SG + 'icons.png', size: [1536, 64] },
    money: { path: 'textures/gui/money_won.png', size: [32, 32] }
  }
  // icons.png 칸 순서 — shop_glass_art/build_textures.py 의 ICONS 와 같아야 한다 (24칸 × 64px)
  var ICON_IDX = {
    user: 0, chart: 1, sparkle: 2, plant: 3, storefront: 4,
    fish: 5, users: 6, book: 7, grid: 8,
    coins: 9, x: 10, search: 11, refresh: 12, plus: 13,
    minus: 14, caretL: 15, caretR: 16, star: 17,
    cart: 18, list: 19, box: 20, funnel: 21, check: 22, lock: 23
  }
  var ICON_CELL = 64
  var ICON_N = 24
  // 왼쪽 독 글리프 — MenuCore 탭 id → icons.png 이름 (PF-C · RS-A · exchange_glass 와 같은 배정)
  var DOCK_ICON = {
    character: 'user', stats: 'chart', skill: 'sparkle', life: 'plant',
    shop: 'storefront', adventureshop: 'storefront', fishing: 'fish',
    party: 'users', codex: 'book', menu: 'grid'
  }

  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var mci = McMinecraft.getInstance()
      var rm = mci ? mci.getResourceManager() : null
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var p = String(TEXDEF[k].path)
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }
  var blendWarned = false
  function logOnce(what, err) {
    if (blendWarned) return
    blendWarned = true
    try { console.error('[Shop] ' + what + ': ' + err) } catch (e0) {}
  }
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }
  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      TX.fail++
      // 실패한 blit 은 false 를 돌려주고, 호출한 쪽이 같은 자리를 fill 폴백으로 그린다
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }

  // 방사형 글로우 (흰 텍스처 → 셰이더 색 틴트)
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // 9-slice — 텍스처 한 변 = 2 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // RGB(0~255) 틴트 9-slice — 등급 링(ringRar) · 색 채움(fillTint)
  function txNineRgb(g, key, x, y, w, h, r, gg, b, a) {
    return txNine(g, key, x, y, w, h, r / 255, gg / 255, b / 255, a)
  }

  // 색 채움 9-slice — col 은 0xAARRGGBB
  function txFillTint(g, x, y, w, h, col) {
    var c = col | 0
    return txNine(g, 'fillTint', x, y, w, h, ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, ((c >>> 24) & 0xFF) / 255)
  }

  // 원화 아이콘 (gui/money_won.png · 32x32) — 왼쪽 위(x,y) 기준 size 정사각형
  function txMoney(g, x, y, size) {
    return txFull(g, 'money', x, y, size, size)
  }

  // 둥근 사각 폴백 (텍스처가 없을 때만)
  function roundRect(g, x, y, w, h, r, body, edge) {
    if (!(w > 0) || !(h > 0)) return
    var rr = Math.max(0, Math.round(r || 0))
    if (rr * 2 >= h) rr = Math.max(0, Math.floor(h / 2) - 1)
    if (rr * 2 >= w) rr = Math.max(0, Math.floor(w / 2) - 1)
    fillRect(g, x + rr, y, w - rr * 2, h, body)
    if (rr > 0) {
      fillRect(g, x, y + rr, rr, h - rr * 2, body)
      fillRect(g, x + w - rr, y + rr, rr, h - rr * 2, body)
    }
    if (edge === undefined || edge === null) return
    fillRect(g, x + rr, y, w - rr * 2, 1, edge)
    fillRect(g, x + rr, y + h - 1, w - rr * 2, 1, edge)
    fillRect(g, x, y + rr, 1, h - rr * 2, edge)
    fillRect(g, x + w - 1, y + rr, 1, h - rr * 2, edge)
  }

  function dot(g, cx, cy, r, col) {
    fillRect(g, cx - r, cy, r * 2, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2, col)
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

  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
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
  // 화면 부품 — SG «모노 다크 글래스» (RS-A · PF-C · AT-B v2 와 한 벌)
  // ══════════════════════════════════════════════════════════════

  // 창 전체 — 반투명 옵시디언 유리 판 (584x340 · shop_glass/win9.png)
  function drawWindow(g, x, y, w, h) {
    if (txNine(g, 'win9', x, y, w, h)) return
    // 폴백: 옵시디언 그라데이션 + 1px 하이라이트 보더 + 안쪽 헤어라인
    vgrad(g, x, y, w, h, (0xF00F1115 | 0), (0xEC0B0C0F | 0))
    drawBoxBorder(g, x, y, w, h, (0x33FFFFFF | 0))
    drawBoxBorder(g, x + 5, y + 5, w - 10, h - 10, (0x0FFFFFFF | 0))
  }

  // 안쪽 라운드 유리 패널 (상세 패널 · 장바구니 요약 판 등)
  function drawPaper(g, x, y, w, h) {
    if (w <= 0 || h <= 0) return false
    if (txNine(g, 'panel', x, y, w, h)) return true
    vgrad(g, x, y, w, h, (0xE00F1115 | 0), (0xE00B0D11 | 0))
    drawBoxBorder(g, x, y, w, h, (0x2EFFFFFF | 0))
    return true
  }

  // 입력 홈 (검색 · 수량 · 관리자 칸) — 안으로 가라앉은 어두운 유리
  function drawField(g, x, y, w, h) {
    if (w <= 0 || h <= 0) return false
    if (txNine(g, 'field', x, y, w, h)) return true
    fillRect(g, x, y, w, h, (0xB808090C | 0))
    drawBoxBorder(g, x, y, w, h, (0x24FFFFFF | 0))
    return false
  }

  // 아이콘 홈 (상품 카드 슬롯) — 깊게 가라앉은 유리 벽감
  function drawSlotBox(g, x, y, w, h) {
    if (w <= 0 || h <= 0) return
    if (txNine(g, 'well', x, y, w, h)) return
    fillRect(g, x, y, w, h, (0xC608090C | 0))
    drawBoxBorder(g, x, y, w, h, (0x26FFFFFF | 0))
  }

  // 상품 카드 틀 — state: 'sel' | 'hov' | 'normal'
  function drawCardFrame(g, x, y, w, h, state) {
    if (state === 'sel') txGlow(g, x + w / 2, y + h / 2, w * 0.95, h + 10, 52, 211, 153, 0.14)
    var key = state === 'sel' ? 'cardSel' : (state === 'hov' ? 'cardHov' : 'card')
    if (txNine(g, key, x, y, w, h)) return
    fillRect(g, x, y, w, h, state === 'sel' ? (0xD9122A24 | 0) : (0xC6111318 | 0))
    drawBoxBorder(g, x, y, w, h, state === 'sel' ? EMERALD_HI : (state === 'hov' ? GOLD_HI : (0x21FFFFFF | 0)))
  }

  // 버튼 — kind: 'gold'(구매·활성 = 에메랄드) · 'bronze'/'dark'(유리) · 'red'(판매·주의 = 빨강)
  function drawButton(g, font, x, y, w, h, label, opt) {
    var o = opt || {}
    var kind = o.kind || 'dark'
    var active = o.active === false ? false : true
    var hovered = Boolean(o.hovered) && active
    var key = 'chipOff'
    if (kind === 'gold') key = !active ? 'btnOff' : (hovered ? 'btnOnHov' : 'btnOn')
    else if (kind === 'red') key = !active ? 'btnOff' : (hovered ? 'btnDangerHov' : 'btnDanger')
    else if (kind === 'bronze') key = !active ? 'btnOff' : (hovered ? 'btnGhostHov' : 'btnGhost')
    else key = !active ? 'btnOff' : (hovered ? 'chipHov' : 'chipOff')
    if (kind === 'gold' && active && h >= 18) txGlow(g, x + w / 2, y + h / 2, w * 0.9, h + 12, 52, 211, 153, 0.16)
    var drew = txNine(g, key, x, y, w, h)
    if (!drew) {
      var bgC = (0xFF14161B | 0)
      if (active && kind === 'gold') bgC = (0xFF34D399 | 0)
      else if (active && kind === 'red') bgC = (0x33FF7A70 | 0)
      else if (active) bgC = hovered ? (0x18FFFFFF | 0) : (0x0EFFFFFF | 0)
      fillRect(g, x, y, w, h, bgC)
      drawBoxBorder(g, x, y, w, h, active && kind === 'gold' ? EMERALD_HI
        : (active && kind === 'red' ? RED : (hovered ? (0x47FFFFFF | 0) : (0x24FFFFFF | 0))))
    }
    var col
    if (o.color !== undefined && o.color !== null) col = (o.color | 0)
    else if (!active) col = FAINT
    else if (kind === 'gold') col = DARK_TXT
    else if (kind === 'red') col = hovered ? WHITE : RED_SOFT
    else col = hovered ? WHITE : (kind === 'dark' ? MUTED : WHITE)
    var shadow = o.shadow !== undefined && o.shadow !== null ? Boolean(o.shadow) : false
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

  // 작은 칩 (재고·안내문)
  function drawChip(g, font, x, y, w, h, text, col) {
    if (w <= 0) return
    if (!txNine(g, 'chipOff', x, y, w, h)) {
      fillRect(g, x, y, w, h, (0x0EFFFFFF | 0))
      drawBoxBorder(g, x, y, w, h, (0x24FFFFFF | 0))
    }
    drawCenterStr(g, font, text, x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), col || TH.inkSoft, false)
  }

  // 잔액 판 — 금테 어두운 유리 + 원화 아이콘 + 금색 금액
  function drawBalance(g, font, x, y, w, h, text) {
    if (!txNine(g, 'wallet', x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xE014161B | 0), (0xE00E1014 | 0))
      drawBoxBorder(g, x, y, w, h, (0x57F0C878 | 0))
    }
    var coinS = h >= 16 ? 12 : 10
    var coinX = x + 6
    var coinY = y + Math.round((h - coinS) / 2)
    drawMoneyIcon(g, coinX, coinY, coinS)
    var tx = coinX + coinS + 3
    var tw = (x + w - 6) - tx
    if (tw < 8) tw = 8
    drawStr(g, font, fitText(font, text, tw), tx, y + Math.floor((h - 8) / 2), TH.inkGoldHi, false)
  }

  // 원형 닫기 단추 — 어두운 유리 원 + 흰 X 글리프
  function drawCloseBtn(g, font, x, y, size, hovered) {
    var s = size || 14
    if (hovered) txGlow(g, x + s / 2, y + s / 2, s * 2.6, s * 2.6, 255, 255, 255, 0.15)
    var drew = txNine(g, 'closeC', x, y, s, s)
    if (!drew) {
      roundRect(g, x, y, s, s, Math.max(2, Math.floor(s / 2) - 1),
        hovered ? (0xFF21252D | 0) : (0xFF1B1E24 | 0), hovered ? (0x8CFFFFFF | 0) : (0x57FFFFFF | 0))
    }
    if (!txIcon(g, 'x', x + s / 2, y + s / 2, Math.round(s * 0.58), hovered ? WHITE : T(255, 255, 255, 0.88), 1)) {
      drawCenterStr(g, font, 'X', x + Math.floor(s / 2), y + Math.floor((s - 8) / 2), hovered ? WHITE : MUTED, false)
    }
    return drew
  }

  // ★ 픽셀 별 (9x9) — 폰트 글리프에 기대지 않는다
  //   v24: 옵시디언 유리 위 — 활성 = 금색, 해제 = 흐린 강철빛 + 1px 어두운 외곽선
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
  var STAR_ON = (0xFFF0C878 | 0)      // 활성: 금색
  var STAR_ON_HI = (0xFFFFE4A5 | 0)   // 활성: 윗부분 하이라이트
  var STAR_OFF = T(203, 212, 224, 0.46)   // 해제: 흐린 강철빛
  var STAR_OFF_HI = T(203, 212, 224, 0.68)
  var STAR_EDGE_ON = (0xFF3A2408 | 0)   // 외곽선 (활성)
  var STAR_EDGE_OFF = (0xFF20242D | 0)  // 외곽선 (해제)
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

  // 즐겨찾기 별 판 — plate 를 켜면 어두운 유리 칩 위에 얹고, 끄면 카드 위에 바로 얹는다.
  //   카드처럼 좁은 곳은 판 없이 별만, 전시대처럼 넓은 곳은 판을 써서 클릭 영역을 드러낸다.
  function drawFavPlate(g, x, y, w, h, on, hovered, plate) {
    var sx = x + Math.floor((w - STAR_PX) / 2)
    var sy = y + Math.floor((h - STAR_PX) / 2)
    var i, r
    if (plate) {
      if (!txNine(g, hovered ? 'chipHov' : 'chipOff', x, y, w, h)) {
        fillRect(g, x, y, w, h, hovered ? (0x18FFFFFF | 0) : (0x0EFFFFFF | 0))
        drawBoxBorder(g, x, y, w, h, hovered ? (0x47FFFFFF | 0) : (0x24FFFFFF | 0))
      }
    } else if (hovered) {
      // 호버 — 별 둘레에 은은한 금빛 (판 없이도 누를 수 있는 곳이 보이게)
      for (i = 0; i < STAR_GLOW_RUNS.length; i++) {
        r = STAR_GLOW_RUNS[i]
        g.fill(sx + r[0], sy + r[1], sx + r[0] + r[2], sy + r[1] + 1, (0x55F0C878 | 0))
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

  // 새로고침 아이콘 — Phosphor 글리프(없으면 픽셀 원형 화살표)
  function drawRefreshIcon(g, x, y, size, col) {
    var s = Math.max(7, size | 0)
    var c = (col | 0)
    if (txIcon(g, 'refresh', x + s / 2, y + s / 2, s, c, 1)) return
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
    if (txFull(g, 'money', x, y, s, s)) return true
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

  // 툴팁 높이 — 일반 줄 11px · 구분 여백(spacer) 5px · 위아래 여백 10px
  function shopTipHeight(lines) {
    var h = 10
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      h += lines[i].spacer ? 5 : 11
    }
    return h
  }
  // 화면이 짧으면 [장착 중 비교] 줄부터 덜어 낸다 (기존 툴팁 내용은 그대로)
  function fitShopTipLines(lines, maxH) {
    if (shopTipHeight(lines) <= maxH) return lines
    var out = lines.slice()
    var guard = 0
    while (shopTipHeight(out) > maxH && guard < 80) {
      guard++
      var cut = -1
      var i
      for (i = out.length - 1; i >= 0; i--) {
        if (out[i] && out[i].cmpRow) { cut = i; break }
      }
      if (cut >= 0) { out.splice(cut, 1); continue }
      for (i = out.length - 1; i >= 0; i--) {
        if (out[i] && out[i].cmpHead) { cut = i; break }
      }
      if (cut >= 0) {
        out.splice(cut, 1)
        if (cut > 0 && out[cut - 1] && out[cut - 1].spacer) out.splice(cut - 1, 1)
        continue
      }
      break
    }
    return out
  }

  // 툴팁 (카드 톤 + 잉크 글씨) — 화면 좌표(스케일 밖)에서 그린다
  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    var maxH = sh - 8
    var ls = fitShopTipLines(lines, maxH)
    var maxW = 0
    for (var i = 0; i < ls.length; i++) {
      if (!ls[i] || ls[i].spacer) continue
      var lw = font.width(String(ls[i].text))
      if (lw > maxW) maxW = lw
    }
    var boxW = maxW + 14
    if (boxW > sw - 8) boxW = sw - 8     // 화면 오른쪽 경계 — 상자 폭을 먼저 자른다
    if (boxW < 16) boxW = 16
    var boxH = shopTipHeight(ls)
    if (boxH > maxH) boxH = maxH
    var tx = mx + 10
    var ty = my - 10
    if (tx + boxW > sw - 4) tx = mx - boxW - 10
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    g.pose().pushPose()
    try {
      g.pose().translate(0, 0, 400)
      g.fill(tx + 1, ty + 2, tx + boxW + 4, ty + boxH + 4, (0x66040607 | 0))
      if (!txNine(g, 'tipBg', tx - 1, ty - 1, boxW + 2, boxH + 2)) {
        fillRect(g, tx, ty, boxW, boxH, (0xF50A0B0F | 0))
        drawBoxBorder(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x47FFFFFF | 0))
      }
      var ly = ty + 6
      for (var j = 0; j < ls.length; j++) {
        if (!ls[j]) continue
        if (ls[j].spacer) { ly += 5; continue }
        if (ly + 8 > ty + boxH - 2) break
        var txt = String(ls[j].text)
        if (font.width(txt) > boxW - 12) txt = fitText(font, txt, boxW - 12)
        drawStr(g, font, txt, tx + 6, ly, (ls[j].color | 0), false)
        ly += 11
      }
    } finally {
      g.pose().popPose()
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 7탭 사이드바 — Life_Client_v19 와 똑같은 모양 (2026-12-20 개편)
  //   캐릭터 · 능력치 · 생활 · 상점 · 파티 · 도감 · 메뉴
  //   '상점' 탭이 활성(세이지 #506B3E) · 다른 탭을 누르면 그 화면으로 넘어간다
  // ══════════════════════════════════════════════════════════════
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_STRIP_H = (9 - 1) * TAB_STEP + TAB_H   // 9탭 최대 기준(차원별 7 또는 8)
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

  function tabRectAt(dock, idx, tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    var y = dock.y + idx * dock.step
    if (dock.menuY !== undefined && dock.menuY !== null && idx === n - 1) y = dock.menuY
    return { x: dock.x, y: y, w: TAB_W, h: dock.tabH }
  }

  // 사이드 탭 한 칸 — 모노 다크 글래스 알약 (선택 = 에메랄드 유리 + 글로우 + 에메랄드 글리프)
  //   v24: life_parchment 아이콘 → Phosphor 글리프(icons.png 아틀라스 · DOCK_ICON)
  function drawSideTab(g, font, x, y, tab, sel, hov, tabH) {
    var th = tabH || TAB_H
    var cx = x + TAB_W / 2
    var cy = y + th / 2
    var glyph = DOCK_ICON[String(tab.id)] || 'grid'
    var isz = th >= 26 ? 13 : 11
    var label = fitText(font, tab.label, TAB_W - 4)
    if (sel) {
      txGlow(g, cx, cy, TAB_W - 2, th + 14, 52, 211, 153, 0.30)
      if (!txNine(g, 'cardSel', x, y, TAB_W, th)) {
        fillRect(g, x, y, TAB_W, th, (0xD9122A24 | 0))
        drawBoxBorder(g, x, y, TAB_W, th, EMERALD_HI)
      }
      if (!txIcon(g, glyph, cx, y + 9, isz, EMERALD_HI, 1)) dot(g, cx, y + 9, 3, EMERALD_HI)
      drawCenterStr(g, font, label, cx, y + th - 10, WHITE, false)
      return
    }
    if (!txNine(g, hov ? 'chipHov' : 'chipOff', x, y, TAB_W, th)) {
      fillRect(g, x, y, TAB_W, th, T(255, 255, 255, hov ? 0.085 : 0.05))
      drawBoxBorder(g, x, y, TAB_W, th, T(255, 255, 255, hov ? 0.26 : 0.10))
    }
    if (!txIcon(g, glyph, cx, y + 9, isz, T(255, 255, 255, hov ? 0.88 : 0.62), 1)) dot(g, cx, y + 9, 3, MUTED)
    drawCenterStr(g, font, label, cx, y + th - 10, hov ? WHITE : MUTED, false)
  }

  function drawTabStrip(g, font, dock, mx, my, areas) {
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = tabRectAt(dock, i, n)
      rects.push(r)
      var sel = (tabs[i].id === 'shop')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false, dock.tabH)
    }
    if (hovIdx >= 0) {
      var hr = rects[hovIdx]
      drawSideTab(g, font, hr.x, hr.y, tabs[hovIdx], false, true, dock.tabH)
    }
    if (areas) {
      for (i = 0; i < n; i++) {
        if (tabs[i].id === 'shop') continue
        var ar = rects[i]
        areas.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, fn: makeTabSwitch(tabs[i].id) })
      }
    }
  }

  function shopMc() {
    try { return McMinecraft.getInstance() } catch (e) { return null }
  }

  function runShopCommand(cmd) {
    var m = shopMc()
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    if (m && m.player && m.player.connection) {
      try { m.player.connection.sendCommand(c); return true } catch (e) {}
      try { m.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    }
    return false
  }

  // 다른 탭 — Life_Client_v18 의 탭 전환(tapTab)을 그대로 부른다 (Map_Client_v1 과 같은 방식)
  function switchShopTabTo(id) {
    var cli = null
    if (id === 'shop') return true
    try {
      var core = global.MapCore
      cli = core ? core.cli : null
    } catch (e0) { cli = null }
    if (cli && typeof cli.tapTab === 'function') {
      try { if (cli.tapTab(id)) return true } catch (e1) {}
    }
    // 폴백 — Life_Client_v18 이 없을 때도 탭이 동작하게
    var m = shopMc()
    if (id === 'character') {
      try {
        var InvScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
        if (m && m.player) { m.setScreen(new InvScreen(m.player)); return true }
      } catch (e2) {}
      try { if (m) m.setScreen(null) } catch (e3) {}
      return true
    }
    if (id === 'life') {
      try { if (m && m.player) { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; m.player.sendData('life:request_open', {}); return true } } catch (e4) {}
      return runShopCommand('생활')
    }
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runShopCommand('메뉴')
      return false
    }
    if (id === 'map') {
      // 지도는 RRPG 대륙지도 하나로 통일 (2026-12-20)
      try {
        var rw = global.RRPGWorld
        if (rw && rw.cli && typeof rw.cli.open === 'function' && rw.cli.open()) return true
      } catch (e5) {}
      return runShopCommand('대륙지도')
    }
    if (id === 'party') {
      try {
        var ps = global.PartyShared
        var pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
      } catch (e6) {}
      return runShopCommand('파티')
    }
    if (id === 'trade') return runShopCommand('경매')
    if (id === 'mail') return runShopCommand('우편함')
    if (id === 'attendance') return runShopCommand('출석')
    if (id === 'ranking') return runShopCommand('랭킹')
    return false
  }

  function makeTabSwitch(id) {
    return function () { switchShopTabTo(id) }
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
      damagedCounts: parseInvCounts(joinedText(d, 'damagedCountsText')),
      heldItemId: nbtStr(d, 'heldItemId'),
      heldItemComponents: unescapeField(joinedText(d, 'heldItemComponents')),
      heldItemName: flattenStr(unescapeField(nbtStr(d, 'heldItemName'))),
      statusMsg: nbtStr(d, 'statusMsg'),
      clearCart: nbtBool(d, 'clearCart'),
      favs: parseFavs(joinedText(d, 'favsText')),
      logs: parseLogs(joinedText(d, 'logsText')),
      tab: 'browse',
      category: (function () {
        var ic = nbtStr(d, 'initCategory')
        if (ic) {
          for (var ci0 = 0; ci0 < CATEGORIES.length; ci0++) { if (CATEGORIES[ci0].id === ic) return ic }
        }
        return 'all'
      })(),
      // v27 — NPC 상점 모드: '' (일반) · 'weapon' · 'general' (포션 + 초기화권 4종) · v30 부터 'armor'(갑옷) 탭 폐지
      npcShop: nbtStr(d, 'npcShop'),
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
    // v22 레이아웃 — 왼쪽 9탭 사이드바(48) + 메인 상점 창(584x340) 한 덩어리
    //   · 설계 단위(가상 캔버스)는 고정, 화면에 맞춰 통째로 축소(k) · 가운데 정렬
    //     (Map_Client_v1 과 같은 방식 — 그리기는 pose translate+scale 안에서 이 좌표로)
    //   · 입력칸(EditBox)만 화면 좌표에 따로 앉힌다 (placeBox)
    // ══════════════════════════════════════════════════════════════
    var WIN_W = 584
    var WIN_H = 340
    var PAD = 12

    function shopLayout(sw, sh) {
      var totalW = TAB_W + WIN_W
      var k = 1
      var availW = sw - 6
      var availH = sh - 4
      if (totalW > availW || WIN_H > availH) {
        k = Math.min(availW / totalW, availH / WIN_H)
        if (k < 0.5) k = 0.5
      }
      var ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
      var oy = Math.round((sh - WIN_H * k) / 2)
      return { k: k, ox: ox, oy: oy, totalW: totalW * k, h: WIN_H * k }
    }

    function layoutOf(width, height) {
      var L = shopLayout(width, height)
      var px = 0
      var py = 0
      var pw = WIN_W
      var ph = WIN_H
      var headerH = 26
      var barY = 10
      var barH = 16
      var titleX = 34
      var titleY = 14
      var searchX = 94
      var searchY = 10
      var searchW = 132
      var searchH = 16
      var tabX = PAD + 2
      var tabY = 34
      var tabH = 18
      var tabGap = 3
      var top = 58
      var bot = ph - 10
      var cx = PAD + 2
      var cwFull = pw - 2 * (PAD + 2)
      var rpw = 168
      var rpx = pw - PAD - 2 - rpw
      var cw = rpx - 8 - cx
      var catH = 15
      var bottomH = 16
      var statusH = 14
      var cy = top
      var gridTop = cy + catH + 4
      var gridBot = bot - bottomH - statusH - 2
      L.px = px; L.py = py; L.pw = pw; L.ph = ph; L.pad = PAD
      L.headerH = headerH; L.barY = barY; L.barH = barH; L.barX = cx; L.barW = cwFull
      L.titleX = titleX; L.titleY = titleY; L.titleW = 0
      L.searchX = searchX; L.searchY = searchY; L.searchW = searchW; L.searchH = searchH
      L.tabX = tabX; L.tabY = tabY; L.tabH = tabH; L.tabGap = tabGap; L.tabW = 54
      L.rpx = rpx; L.rpw = rpw; L.cx = cx; L.cy = cy; L.cw = cw; L.cwFull = cwFull
      L.top = top; L.bot = bot; L.catH = catH; L.bottomH = bottomH; L.statusH = statusH
      L.gridTop = gridTop; L.gridBot = gridBot
      L.dockX = -TAB_W
      L.dockY = DOCK_TOP
      L.dockMenuY = ph - DOCK_BOTTOM - TAB_H
      return L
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

    // 모달 바탕 (모노 다크 글래스 판 + 밝은 1px 보더)
    function drawModalBg(g, x, y, w, h) {
      if (txNine(g, 'modalBg', x, y, w, h)) return
      fillRect(g, x, y, w, h, (0xF60C0D11 | 0))
      drawBoxBorder(g, x, y, w, h, (0x3DFFFFFF | 0))
      drawBoxBorder(g, x + 6, y + 6, w - 12, h - 12, (0x0DFFFFFF | 0))
    }

    function catLabel(id) {
      for (var i = 0; i < CATEGORIES.length; i++) {
        if (CATEGORIES[i].id === id) return CATEGORIES[i].label
      }
      return '기타'
    }

    var hoverTip = null
    function setTip(lines) { hoverTip = lines }

    // ── 상단 바: 제목 · 검색칸 · 잔액 · 닫기 ─────────────────────
    function drawTopBar(g, font, L, mx, my) {
      var pw = L.pw
      // 제목 — 상점 글리프(에메랄드 글로우) + '서버 상점'
      txGlow(g, L.titleX - 11, L.titleY + 3, 24, 24, 52, 211, 153, 0.40)
      if (!txIcon(g, 'storefront', L.titleX - 11, L.titleY + 3, 14, EMERALD_HI, 1)) {
        fillRect(g, L.titleX - 15, L.titleY - 1, 8, 8, EMERALD_HI)
      }
      drawStr(g, font, '서버 상점', L.titleX, L.titleY, WHITE, false)

      // 검색칸 자리 (위젯이 그 위에 그려진다) — '상점' 탭에서만
      var sx = L.searchX, sy = L.searchY, sw = L.searchW, sh = L.searchH
      if (state.tab === 'browse') {
        drawField(g, sx, sy, sw, sh)
      }

      var balStr = SHARED.formatMoney(state.balance) + '원'
      var balW = Math.min(166, Math.max(74, font.width(balStr) + 32))
      var balH = 16
      var closeS = 14
      var closeX = pw - PAD - 2 - closeS
      var closeY = L.barY + Math.round((L.barH - closeS) / 2)
      var balX = closeX - 6 - balW
      var balY = L.barY
      drawBalance(g, font, balX, balY, balW, balH, balStr)

      var closeHov = hit(mx, my, closeX, closeY, closeS, closeS)
      drawCloseBtn(g, font, closeX, closeY, closeS, closeHov)
      clickAreas.push({
        x: closeX, y: closeY, w: closeS, h: closeS,
        fn: () => { activeRefresh = null; activeMarket = null; mc.setScreen(null) }
      })
    }

    // ── 상단 가로 탭: 상점 · 장바구니 · 거래기록 · 상점관리 ─────────
    function drawTabs(g, font, L, mx, my) {
      var tabs = [
        { id: 'browse', label: '상점' },
        { id: 'cart', label: '장바구니' },
        { id: 'logs', label: '거래기록' }
      ]
      if (state.isOp) tabs.push({ id: 'admin', label: '상점관리' })
      var tx = L.tabX
      for (var i = 0; i < tabs.length; i++) {
        var tb = tabs[i]
        var tw = Math.max(46, font.width(tb.label) + 18)
        var sel = (state.tab === tb.id)
        var tbHov = hit(mx, my, tx, L.tabY, tw, L.tabH)
        if (sel) txGlow(g, tx + tw / 2, L.tabY + L.tabH / 2, tw * 0.9, L.tabH + 16, 52, 211, 153, 0.20)
        if (!txNine(g, sel ? 'tabOn' : (tbHov ? 'tabHov' : 'tabOff'), tx, L.tabY, tw, L.tabH)) {
          fillRect(g, tx, L.tabY, tw, L.tabH, sel ? EMERALD : T(255, 255, 255, tbHov ? 0.09 : 0.05))
          drawBoxBorder(g, tx, L.tabY, tw, L.tabH, sel ? EMERALD_HI : T(255, 255, 255, tbHov ? 0.28 : 0.16))
        }
        drawCenterStr(g, font, fitText(font, tb.label, tw - 8), tx + Math.round(tw / 2),
          L.tabY + Math.floor((L.tabH - 8) / 2), sel ? DARK_TXT : (tbHov ? WHITE : MUTED), false)
        ;(function (tabId) {
          clickAreas.push({
            x: tx, y: L.tabY, w: tw, h: L.tabH,
            fn: () => {
              state.tab = tabId
              state.modalItem = null
              if (tabId === 'browse') state.page = 0
              if (tabId === 'logs') state.logPage = 0
              if (tabId === 'cart') state.cartPage = 0
            }
          })
        })(tb.id)
        if (tb.id === 'cart' && state.cart.length > 0) {
          var bdgTxt = String(state.cart.length)
          var bdgW = Math.min(18, Math.max(10, font.width(bdgTxt) + 6))
          var bdgH = 10
          var bdgX = tx + tw - bdgW + 3
          var bdgY = L.tabY - 4
          fillRect(g, bdgX, bdgY, bdgW, bdgH, (0xFFD6453F | 0))
          drawBoxBorder(g, bdgX, bdgY, bdgW, bdgH, (0xFFFFB0A8 | 0))
          drawCenterStr(g, font, bdgTxt, bdgX + Math.floor(bdgW / 2), bdgY + 1, WHITE, false)
        }
        tx += tw + L.tabGap
      }
    }

    // ── 상점 탭: 카테고리 · 4×3 카드 · 페이지 ─────────────────────
    // v27 — 잡화상인 NPC 전용 필터: 포션 + 초기화권 4종
    function isResetTicketId(id) {
      var s = String(id || '')
      var list = null
      try { var nc = (typeof global !== 'undefined' && global) ? global.TownNpcCore : null; if (nc) list = nc.RESET_TICKETS } catch (eRt) {}
      if (list) { for (var ri = 0; ri < list.length; ri++) { if (String(list[ri]) === s) return true } }
      return s.indexOf('_reset_ticket') >= 0 || s.indexOf('adv_change_ticket') >= 0
    }
    function isGeneralNpcItem(it) {
      if (!it) return false
      if (String(it.category) === 'potion') return true
      return isResetTicketId(it.itemId)
    }
    function filteredList() {
      var q = String(state.searchText || '').trim().toLowerCase()
      var out = []
      var npcGeneral = (state.npcShop === 'general')
      for (var i = 0; i < state.shopItems.length; i++) {
        var it = state.shopItems[i]
        if (npcGeneral) {
          if (!isGeneralNpcItem(it)) continue
        } else if (state.category !== 'all' && it.category !== state.category) continue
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
      var invDmg = damagedCount(obj)
      var bStyle = badgeStyle(obj.badge)
      drawCardFrame(g, x, y, w, h, selected ? 'sel' : (hovered ? 'hov' : 'normal'))

      // v21: 카드 아래 테두리와 가격 줄 사이를 3px 띄운다 (예전엔 가격 밑동이 테두리에 닿았다)
      // v22: 재고 칩은 12px (life chip 9조각 최소 높이) · 홈은 조금 낮아진 만큼 아이콘 기준(28)도 맞춤
      var priceY = y + h - 12
      var chipH = 12
      var chipY = priceY - 14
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
      var isc = (wellH >= 46 && wellW >= 46) ? 2 : ((wellH >= 28 && wellW >= 34) ? 1.5 : 1)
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
        g.fill(rtX - 1, rtY - 1, wellX + wellW - 2, rtY + 9, (0xE60B0C0F | 0))
        if (dd > 0) drawTri(g, rtX, rtY + 3, 5, 'up', COL_RATE_UP)
        else if (dd < 0) drawTri(g, rtX, rtY + 3, 5, 'down', COL_RATE_DOWN)
        else g.fill(rtX, rtY + 5, rtX + 4, rtY + 6, COL_RATE_FLAT)
        drawStr(g, font, fitText(font, rtTxt, rtW - 8), rtX + 7, rtY, rc, false)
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
        g.fill(x + 4, wellY + 2, x + w - 4, wellY + wellH - 2, (0xB308090C | 0))
        drawBoxBorder(g, x + 4, wellY + 2, w - 8, wellH - 4, (0x99FF7A70 | 0))
        drawCenterStr(g, font, '품절', x + Math.floor(w / 2), wellCY - 4, TH.inkRed, false)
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
        if (invDmg > 0 && obj.sellPrice > 0) lines.push({ text: '내구도 손상 ' + invDmg + '개 · 판매 불가', color: TH.inkRed })
        if (obj.buyPrice > 0 && obj.sellPrice <= 0) lines.push({ text: '구매전용 상품', color: TH.inkGoldHi })
        if (obj.buyPrice <= 0 && obj.sellPrice > 0) lines.push({ text: '판매전용 상품', color: TH.inkGreen })
        // ⚖ [장착 중 비교] — 기존 상품 정보 아래 · 안내 꼬리말 바로 위. 비장비는 붙지 않는다.
        var cmpLines = equipCompareLines(obj)
        for (var cl2 = 0; cl2 < cmpLines.length; cl2++) lines.push(cmpLines[cl2])
        lines.push({ text: '클릭하여 선택 · 더블클릭하면 상세 창', color: TH.inkFaint })
        setTip(lines)
      }
    }

    function drawBrowseTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cw
      // 카테고리 탭 — 개수(CATEGORIES.length)에 맞춰 폭을 나눈다 (v16: '강화' 탭 추가로 10개)
      // v27 — 잡화상인 NPC(npcShop='general')는 카테고리 탭 대신 '포션 + 초기화권 4종' 안내 띠를 보여 준다.
      if (state.npcShop === 'general') {
        if (!txNine(g, 'chipOn', cx, L.cy, cw, L.catH)) {
          fillRect(g, cx, L.cy, cw, L.catH, (0xE634D399 | 0))
          drawBoxBorder(g, cx, L.cy, cw, L.catH, EMERALD_HI)
        }
        drawCenterStr(g, font, '잡화 상품 — 포션 · 초기화권 4종', cx + Math.floor(cw / 2), L.cy + 3, DARK_TXT, false)
      } else {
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
          g.fill(x, y, x + cardW, y + cardH, (0x08FFFFFF | 0))
          drawBoxBorder(g, x, y, cardW, cardH, (0x1FFFFFFF | 0))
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
      // v30: 즐겨찾기 수는 지금 상점에 남아 있는 상품만 센다 (사라진 상품 id 가 저장되어 있어도 ★N 이 부풀지 않게)
      var fCount = 0
      for (var fc0 = 0; fc0 < state.shopItems.length; fc0++) {
        if (state.favs[state.shopItems[fc0].id]) fCount++
      }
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
      var dmgN = damagedCount(obj)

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
      var ribH = 14
      var ribY = descY - 3 - ribH
      // v23: 이름 리본 위에 시세 미니 그래프(44px) — 그만큼 전시대 높이를 줄인다
      var sparkH = 44
      var sparkY = ribY - 4 - sparkH
      var showTop = y + 6
      var showH = sparkY - 3 - showTop
      if (showH < 26) showH = 26

      // 전시대 — 등급 광택 유리 진열대 (등급 색 글로우 + 1px 링)
      var showW = Math.min(innerW, Math.round(showH * 1.6))
      var showX = innerX + Math.floor((innerW - showW) / 2)
      var showRgb = rarityRgb(obj.rarity)
      txGlow(g, showX + showW / 2, showTop + showH / 2, showW * 1.25, showH * 1.45, showRgb[0], showRgb[1], showRgb[2], 0.13)
      if (!txNine(g, 'showcase', showX, showTop, showW, showH)) {
        vgrad(g, showX, showTop, showW, showH, (0xC6101216 | 0), (0xCC090A0D | 0))
        drawBoxBorder(g, showX, showTop, showW, showH, (0x2EFFFFFF | 0))
      }
      txNineRgb(g, 'ringRar', showX, showTop, showW, showH, showRgb[0], showRgb[1], showRgb[2], 0.55)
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

      // 이름 명판 — 세이지 올리브 리본 (밝은 글씨)
      // v23: 그 위에 시세 미니 그래프 (전시대 아래 · 리본 위)
      drawPriceSparkline(g, font, innerX, sparkY, innerW, sparkH, obj)
      if (hit(mx, my, innerX, sparkY, innerW, sparkH) && !state.modalItem) {
        var histNow = (obj.history && obj.history.length) ? obj.history.length : 0
        if (histNow < 2) {
          setTip([
            { text: '시세 추이', color: TH.ink },
            { text: '1시간마다 시세를 기록합니다 · 2개부터 그래프 표시', color: TH.inkSoft }
          ])
        } else {
          setTip([
            { text: '시세 추이 · 최근 기록 ' + histNow + '개', color: TH.ink },
            { text: '직전 기록 대비 변동 · 1시간마다 자동 기록', color: TH.inkSoft }
          ])
        }
      }
      // 이름 열 — 에메랄드 알약 (어두운 글씨)
      if (!txNine(g, 'tabOn', x + 3, ribY, w - 6, ribH)) {
        fillRect(g, x + 4, ribY, w - 8, ribH, EMERALD)
        drawBoxBorder(g, x + 4, ribY, w - 8, ribH, EMERALD_HI)
      }
      drawCenterStr(g, font, fitText(font, entryDisplayName(obj), w - 20), x + Math.floor(w / 2), ribY + Math.floor((ribH - 8) / 2), DARK_TXT, false)

      // 설명 (내구도가 닳은 장비를 보유 중이면 판매 불가 안내를 먼저 보여 준다)
      var desc = ''
      var descCol = TH.inkSoft
      if (dmgN > 0 && obj.sellPrice > 0) {
        desc = '내구도 손상 ' + dmgN + '개 · 판매 불가\n수리 후 판매해 주세요'
        descCol = TH.inkRed
      } else if (obj.componentsStr) {
        var cl = customTooltipLines(obj)
        desc = cl.length > 0 ? cl[0].text : '인챈트·커스텀 데이터가 붙은 상품입니다.'
      } else {
        desc = '진열대의 ' + catLabel(obj.category) + ' 상품입니다.'
      }
      var dl = wrapLines(font, desc, innerW, descH > 9 ? 2 : 1)
      for (var di = 0; di < dl.length; di++) {
        drawCenterStr(g, font, dl[di], x + Math.floor(w / 2), descY + di * 9, descCol, false)
      }

      // 정보 격자 (2열 × 3행) — 값이 길면(124,800원 등) 줄임 표기로 라벨과 겹치지 않게
      var colW = Math.floor(innerW / 2)
      var cells = [
        ['구매가', uBuy > 0 ? SHARED.formatMoney(uBuy) + '원' : '불가', uBuy > 0 ? TH.inkGold : TH.inkFaint, uBuy > 0 ? compactMoney(uBuy) + '원' : '불가'],
        ['판매가', obj.sellPrice > 0 ? SHARED.formatMoney(uSell) + '원' : '불가', obj.sellPrice > 0 ? TH.inkGreen : TH.inkFaint, obj.sellPrice > 0 ? compactMoney(uSell) + '원' : '불가'],
        ['재고', mStock < 0 ? '무제한' : (mStock === 0 ? '품절' : String(mStock)), mStock === 0 ? TH.inkRed : TH.ink, ''],
        ['보유', String(invCount(obj)), TH.ink, ''],
        ['시세', dynOn ? rateText(obj) : '고정가', dynOn ? rateColor(obj) : TH.inkFaint, ''],
        ['분류', catLabel(obj.category), TH.ink, '']
      ]
      g.fill(innerX, gridY, innerX + innerW, gridY + gridH, (0x66090A0D | 0))
      drawBoxBorder(g, innerX, gridY, innerW, gridH, (0x24FFFFFF | 0))
      for (var cidx = 0; cidx < cells.length; cidx++) {
        var crow = Math.floor(cidx / 2)
        var ccol = cidx % 2
        var cellX = innerX + 2 + ccol * colW
        var cellY = gridY + 2 + crow * 9
        drawStr(g, font, cells[cidx][0], cellX, cellY, TH.inkFaint, false)
        var labW = font.width(cells[cidx][0])
        var valMax = colW - 6 - labW
        var valTxt = cells[cidx][1]
        if (font.width(valTxt) > valMax && cells[cidx][3]) valTxt = cells[cidx][3]
        if (font.width(valTxt) > valMax) valTxt = fitText(font, valTxt, valMax)
        drawRightStr(g, font, valTxt, cellX + colW - 3, cellY, cells[cidx][2], false)
        if (ccol === 0 && cidx + 1 < cells.length) {
          g.fill(cellX + colW - 3, cellY - 1, cellX + colW - 2, cellY + 8, (0x33FFFFFF | 0))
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
      drawField(g, valX, stepY, valW, stepH)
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
        kind: 'red', active: uSell > 0, hovered: hit(mx, my, innerX, secY, halfW, secH)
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
        kind: 'red', active: uSell > 0, hovered: hit(mx, my, allX, secY, innerW - halfW - 3, secH)
      })
      clickAreas.push({
        x: allX, y: secY, w: innerW - halfW - 3, h: secH,
        fn: () => {
          if (uSell <= 0) return
          if (haveBundles < 1) {
            state.statusMsg = dmgN > 0
              ? '내구도가 닳은 장비는 판매할 수 없습니다. 수리 후 판매해 주세요.'
              : ('팔 수 있는 ' + entryDisplayName(obj) + ' 이(가) 없습니다.')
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

    // ── v23.2 (2026-01-01) — 16번: 장바구니 결제 요약 판 ─────────────
    //   총 결제 금액 · 현재 보유 잔액 · 결제 후 잔액 3줄을 목록 아래 판(556×70)에 그린다.
    //   모든 값은 매 프레임 state.cart·state.balance 에서 다시 계산한다(실시간 — 수량 +/-, 빼기,
    //   비우기, 담기, 잔액 갱신이 다음 프레임에 그대로 반영).
    //   결제 후 잔액이 0 이상이면 초록, 모자라면 '부족: N원' 빨강 — 전체 결제 버튼의 비활성 가드
    //   (cartIssue → canPay)는 그대로 유지된다. 판매 예상 수령액 모드는 없다(구매 전용 장바구니).
    function drawCartSummary(g, font, x, y, w, issue, totalPages, total) {
      var h = 70
      var padX = 10
      var lx = x + padX
      var rx = x + w - padX
      var kinds = state.cart.length
      var bal = Math.floor(Number(state.balance) || 0)
      var after = bal - total
      var shortBy = after < 0 ? -after : 0
      var r1 = y + 7
      var r2 = y + 22
      var r3 = y + 37
      var r4 = y + 54

      drawPaper(g, x, y, w, h)

      // 1줄 — 총 결제 금액
      drawStr(g, font, '총 결제 금액', lx, r1, TH.inkSoft, false)
      drawRightStr(g, font, SHARED.formatMoney(total) + '원', rx, r1, TH.inkGold, false)
      fillRect(g, lx, y + 19, w - padX * 2, 1, TH.woodLine)

      // 2줄 — 현재 보유 잔액
      drawStr(g, font, '현재 보유 잔액', lx, r2, TH.inkSoft, false)
      drawRightStr(g, font, SHARED.formatMoney(bal) + '원', rx, r2, TH.ink, false)
      fillRect(g, lx, y + 34, w - padX * 2, 1, TH.woodLine)

      // 3줄 — 결제 후 잔액 (모자라면 부족: N원 빨강)
      drawStr(g, font, '결제 후 잔액', lx, r3, TH.inkSoft, false)
      if (shortBy > 0) {
        drawRightStr(g, font, '부족: ' + SHARED.formatMoney(shortBy) + '원', rx, r3, TH.inkRed, false)
      } else {
        drawRightStr(g, font, SHARED.formatMoney(after) + '원', rx, r3, TH.inkGreen, false)
      }
      fillRect(g, lx, y + 49, w - padX * 2, 1, TH.woodLine)

      // 4줄 — 결제 가능 안내(또는 막는 이유) 왼쪽 · 쪽 번호 오른쪽
      var footRight = 0
      if (totalPages > 1) {
        var pgTxt = (state.cartPage + 1) + ' / ' + totalPages
        footRight = font.width(pgTxt) + 8
        drawRightStr(g, font, pgTxt, rx, r4, TH.inkFaint, false)
      }
      if (kinds > 0) {
        var msg = issue ? issue : '모두 결제할 수 있습니다.'
        drawStr(g, font, fitText(font, msg, w - padX * 2 - footRight), lx, r4, issue ? TH.inkRed : TH.inkGreen, false)
      }
    }

    // ── 장바구니 탭 ─────────────────────────────────────────────
    function drawCartTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cwFull, cy = L.cy
      var kinds = state.cart.length
      var headTxt = '담은 상품 ' + kinds + '종 · 총 ' + cartItemCount() + '개'
      drawCenterStr(g, font, headTxt, cx + 2 + Math.floor(font.width(headTxt) / 2) - 2, cy + 1, TH.ink, false)
      g.fill(cx, cy + 11, cx + cw, cy + 12, (0x1FFFFFFF | 0))
      var refW = 15
      var refX = cx + cw - refW
      drawButton(g, font, refX, cy, refW, 14, '', { kind: 'dark', hovered: hit(mx, my, refX, cy, refW, 14) })
      drawRefreshIcon(g, refX + 3, cy + 3, 9, TH.inkSoft)
      clickAreas.push({ x: refX, y: cy, w: refW, h: 14, fn: () => mc.player.sendData('shop:refresh', {}) })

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
          g.fill(cx, rowY, cx + cw, rowY + 16, (0x2EFF7A70 | 0))
          drawBoxBorder(g, cx, rowY, cw, 16, (0x99FF7A70 | 0))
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
        g.fill(cx, rowY, cx + cw, rowY + 16, rowHov ? (0x1AFFFFFF | 0) : (0x0CFFFFFF | 0))
        drawBoxBorder(g, cx, rowY, cw, 16, overStock ? (0x99FF7A70 | 0) : (0x1FFFFFFF | 0))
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

      // v23.2 — 16번: 결제 요약 판 (목록 바로 아래 · 상태 안내 칩 위)
      drawCartSummary(g, font, cx, cy + 16 + CART_ROWS * 18 + 4, cw, issue, totalPages, cartTotal())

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
      // 행 1 — 아이템 ID 입력 홈 + 손 아이템 · 데이터 지우기
      var handW = 58
      var clearW = 70
      var handX = cx + cw - clearW - 6 - handW
      drawField(g, cx, cy + 1, 200, 16)
      var idLabelX = cx + 208
      drawStr(g, font, fitText(font, idLabel, (handX - 6) - idLabelX), idLabelX, cy + 5,
        state.draftComponents ? TH.inkPurple : TH.inkSoft, false)
      var handActive = Boolean(state.heldItemId) && !state.editId
      drawButton(g, font, handX, cy + 1, handW, 16, '손 아이템', { kind: 'bronze', active: handActive, hovered: handActive && hit(mx, my, handX, cy + 1, handW, 16) })
      clickAreas.push({
        x: handX, y: cy + 1, w: handW, h: 16,
        fn: () => {
          if (!handActive || !adminIdBox) return
          var hid = String(state.heldItemId)
          adminIdBox.setValue(hid)
          state.draftComponents = String(state.heldItemComponents || '')
          state.adminIdWatched = hid
        }
      })
      var clearX = cx + cw - clearW
      var hasDraft = Boolean(state.draftComponents) && !state.editId
      drawButton(g, font, clearX, cy + 1, clearW, 16, '데이터 지우기', { kind: 'red', active: hasDraft, hovered: hasDraft && hit(mx, my, clearX, cy + 1, clearW, 16) })
      clickAreas.push({ x: clearX, y: cy + 1, w: clearW, h: 16, fn: () => { if (hasDraft) state.draftComponents = '' } })

      // 행 2 — 개당 · 구매가 · 판매가 · 재고 입력 홈 + 무제한
      drawStr(g, font, '개당', cx + 4, cy + 21, TH.inkFaint, false)
      drawStr(g, font, '구매가(S)', cx + 64, cy + 21, TH.inkFaint, false)
      drawStr(g, font, '판매가(S)', cx + 142, cy + 21, TH.inkFaint, false)
      drawStr(g, font, '재고', cx + 220, cy + 21, TH.inkFaint, false)
      drawField(g, cx + 2, cy + 32, 56, 16)
      drawField(g, cx + 62, cy + 32, 74, 16)
      drawField(g, cx + 140, cy + 32, 74, 16)
      drawField(g, cx + 218, cy + 32, 56, 16)

      var unlW = 50
      var unlX = cx + 282
      drawButton(g, font, unlX, cy + 32, unlW, 16, '무제한', { kind: state.adminUnlimited ? 'gold' : 'dark', hovered: hit(mx, my, unlX, cy + 32, unlW, 16) })
      clickAreas.push({
        x: unlX, y: cy + 32, w: unlW, h: 16,
        fn: () => {
          state.adminUnlimited = !state.adminUnlimited
          if (adminStockBox) {
            adminStockBox.setEditable(!state.adminUnlimited)
            if (state.adminUnlimited) adminStockBox.setValue('-1')
            else if (String(adminStockBox.getValue() || '').trim() === '-1') adminStockBox.setValue('0')
          }
        }
      })

      // 행 3 — 저장 · 변동 · 배지
      var saveY = cy + 54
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
      var bdgW = Math.min(cw - (btnX - cx) - 70, 84)
      drawButton(g, font, btnX, saveY, bdgW, 16, bdgTxt, { kind: 'dark', hovered: hit(mx, my, btnX, saveY, bdgW, 16) })
      clickAreas.push({ x: btnX, y: saveY, w: bdgW, h: 16, fn: () => { state.adminBadge = nextBadge(state.adminBadge) } })

      // 카테고리
      var aCatY = cy + 76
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
      var listY = cy + 76 + L.catH + 4
      var aPerPage = Math.max(3, Math.floor((L.bot - L.bottomH - L.statusH - listY) / 18))
      var aTotalPages = Math.max(1, Math.ceil(adminList.length / aPerPage))
      state.adminTotalPages = aTotalPages
      if (state.adminPage >= aTotalPages) state.adminPage = aTotalPages - 1
      if (state.adminPage < 0) state.adminPage = 0

      var cntTxt = '총 ' + adminList.length + '개'
      drawRightStr(g, font, cntTxt, cx + cw, saveY + 4, TH.inkFaint, false)

      for (var si = 0; si < aPerPage; si++) {
        var aIdx = state.adminPage * aPerPage + si
        if (aIdx >= adminList.length) break
        var sh = adminList[aIdx]
        var shName = entryDisplayName(sh)
        var shY = listY + si * 18
        var isEditingRow = state.editId && state.editId === sh.id
        g.fill(cx, shY, cx + cw, shY + 16, isEditingRow ? (0x3352D399 | 0) : (si % 2 === 0 ? (0x0EFFFFFF | 0) : (0x05FFFFFF | 0)))
        drawBoxBorder(g, cx, shY, cw, 16, isEditingRow ? EMERALD_HI : (0x1FFFFFFF | 0))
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

    // ── 거래기록 탭 ────────────────────────────────────────────    // ── 거래기록 탭 ────────────────────────────────────────────
    function drawLogsTab(g, font, L, mx, my) {
      var cx = L.cx, cw = L.cwFull, cy = L.cy
      var lrefX = cx + cw - 15
      var lqX = lrefX - 6 - 112
      drawField(g, lqX, cy, 112, 14)
      drawButton(g, font, lrefX, cy, 15, 14, '', { kind: 'dark', hovered: hit(mx, my, lrefX, cy, 15, 14) })
      drawRefreshIcon(g, lrefX + 3, cy + 3, 9, TH.inkSoft)
      clickAreas.push({ x: lrefX, y: cy, w: 15, h: 14, fn: () => mc.player.sendData('shop:refresh', {}) })

      var scopeEndX = cx + 2
      if (state.isOp) {
        var allW = 50
        drawButton(g, font, cx, cy, allW, 14, '전체 기록', { kind: state.logScope !== 'me' ? 'gold' : 'dark', hovered: hit(mx, my, cx, cy, allW, 14) })
        clickAreas.push({ x: cx, y: cy, w: allW, h: 14, fn: () => { state.logScope = 'all'; state.logPage = 0 } })
        var meW = 44
        var meX = cx + allW + 3
        drawButton(g, font, meX, cy, meW, 14, '내 기록', { kind: state.logScope === 'me' ? 'gold' : 'dark', hovered: hit(mx, my, meX, cy, meW, 14) })
        clickAreas.push({ x: meX, y: cy, w: meW, h: 14, fn: () => { state.logScope = 'me'; state.logPage = 0 } })
        scopeEndX = meX + meW
      }

      var scopeName = (state.isOp && state.logScope === 'all') ? '전체 기록' : (state.selfName ? (state.selfName + '님 기록') : '내 기록')
      var cntLabel = scopeName + ' ' + state.logs.length + '건'
      var cntW = font.width(cntLabel)
      var cntX = lqX - 8 - cntW
      if (cntX >= scopeEndX + 4) drawStr(g, font, cntLabel, cntX, cy + 3, TH.inkSoft, false)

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
      g.fill(cx, hdrY + 9, cx + cw, hdrY + 10, (0x1FFFFFFF | 0))

      if (rows.length === 0) drawCenterStr(g, font, '거래 기록이 없습니다.', cx + Math.floor(cw / 2), cy + 50, TH.inkFaint, false)

      for (var li = 0; li < perLogPage; li++) {
        var lIdx = state.logPage * perLogPage + li
        if (lIdx >= rows.length) break
        var lg = rows[lIdx]
        var ry = hdrY + 13 + li * 16
        if (li % 2 === 1) g.fill(cx, ry - 2, cx + cw, ry + 13, (0x0AFFFFFF | 0))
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
          g.fill(mx0 + 12, cy0 + 19, mx0 + mw - 12, cy0 + 20, (0x1FFFFFFF | 0))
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
          g.fill(mx0 + 12, ry0 + 19, mx0 + mw - 12, ry0 + 20, (0x1FFFFFFF | 0))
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
          g.fill(mx0 + 12, dy0 + 19, mx0 + mw - 12, dy0 + 20, (0x1FFFFFFF | 0))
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
        var dmgModal = damagedCount(mObj)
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
        if (mStarHov) g.fill(mStarX - 3, mStarY - 2, mStarX + 11, mStarY + 11, (0x1AFFFFFF | 0))
        drawStr(g, font, mFav ? '★' : '☆', mStarX, mStarY, mFav ? (0xFFF0C878 | 0) : (0xFF7F8A9C | 0), false)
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
        g.fill(mx0 + 12, my0 + 44, mx0 + mw - 12, my0 + 45, (0x1FFFFFFF | 0))

        drawStr(g, font, '수량(개)', mx0 + 12, my0 + 53, TH.inkSoft, false)
        drawField(g, mx0 + 88, my0 + 48, 64, 17)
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

        g.fill(mx0 + 12, my0 + 68, mx0 + mw - 12, my0 + 69, (0x1FFFFFFF | 0))
        drawStr(g, font, '총 ' + totalItems + '개', mx0 + 12, my0 + 72, TH.ink, false)
        var haveStr = '보유: ' + have + '개'
        if (dmgModal > 0 && mObj.sellPrice > 0) haveStr = '보유: ' + have + '개 · 손상 ' + dmgModal + '개'
        drawRightStr(g, font, haveStr, mx0 + mw - 12, my0 + 72, dmgModal > 0 && mObj.sellPrice > 0 ? TH.inkRed : TH.inkGreen, false)
        drawStr(g, font, '총 구매가: ' + (uBuy > 0 ? SHARED.formatMoney(totalBuy) + '원' : '불가'), mx0 + 12, my0 + 84, TH.inkGold, false)
        drawStr(g, font, fitText(font, '총 판매가: ' + (mObj.sellPrice > 0 ? (SHARED.formatMoney(totalSell) + '원') : '불가'), mw - 24), mx0 + 12, my0 + 95, TH.inkGreen, false)
        if (dmgModal > 0 && mObj.sellPrice > 0) {
          drawStr(g, font, fitText(font, '내구도 손상 ' + dmgModal + '개 · 판매 불가 (수리 후 판매)', mw - 24), mx0 + 12, my0 + 106, TH.inkRed, false)
        } else if (dynOn) {
          drawStr(g, font, fitText(font, '시세 ' + rateText(mObj) + '  (기본가 대비 ' + rateOf(mObj) + '%)', mw - 24), mx0 + 12, my0 + 106, rateColor(mObj), false)
        } else if (mObj.buyPrice > 0 || mObj.sellPrice > 0) {
          drawStr(g, font, '고정가 상품', mx0 + 12, my0 + 106, TH.inkFaint, false)
        }

        g.fill(mx0 + 12, my0 + 116, mx0 + mw - 12, my0 + 117, (0x1FFFFFFF | 0))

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
        // 내구도가 닳은 장비만 있으면 판매 단추를 잠가(=판매 불가) 패킷을 보내지 않는다
        var dmgOnly = dmgModal > 0 && haveBundles < 1
        var canSell = mObj.sellPrice > 0 && !dmgOnly
        var b2X = mx0 + 12 + bW + 4
        drawButton(g, font, b2X, sbY, bW, 18, dmgOnly ? '판매 불가' : '판매', { kind: 'red', active: canSell, hovered: hit(mx, my, b2X, sbY, bW, 18) })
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
        drawButton(g, font, b3X, sbY, b3W, 18, '전부 팔기', { kind: 'red', active: canSellAll, hovered: hit(mx, my, b3X, sbY, b3W, 18) })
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

    // 내구도가 닳아 판매할 수 없는 보유 수 (서버 damagedCountsText)
    function damagedCount(entry) {
      if (!entry || !state.damagedCounts) return 0
      var byId = state.damagedCounts[String(entry.id)]
      if (byId !== undefined && byId !== null) return Number(byId) || 0
      if (!entry.componentsStr) return Number(state.damagedCounts[String(entry.itemId)] || 0)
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
      if (cartTotal() > Number(state.balance)) return '잔액이 부족합니다.'   // 부족액은 요약 판 3줄에 '부족: N원' 으로 보여 준다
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

    // 입력칸(EditBox) 공통 모양 — 테두리 없이 베이지 홈 위에 짙은 글씨만
    function styleBox(b) {
      if (!b) return
      try { b.setBordered(false) } catch (e1) {}
      try { b.setTextColor((0xFFF5F7FA | 0)) } catch (e2) {}
      try { b.setTextColorUneditable((0xFF929BAA | 0)) } catch (e2b) {}
      try { b.setTextShadow(false) } catch (e3) {}
    }

    // 입력칸을 가상 좌표 → 화면 좌표로 앉힌다 (그리기는 pose 스케일 안, 입력칸은 화면 좌표)
    function placeBox(b, L, vx, vy, vw, vh) {
      if (!b) return
      var x = Math.round(L.ox + vx * L.k)
      var y = Math.round(L.oy + vy * L.k)
      var w = Math.max(8, Math.round(vw * L.k))
      var h = Math.max(8, Math.round(vh * L.k))
      try { b.setX(x) } catch (e1) { try { b.x = x } catch (e2) {} }
      try { b.setY(y) } catch (e3) { try { b.y = y } catch (e4) {} }
      try { b.setWidth(w) } catch (e5) { try { b.width = w } catch (e6) {} }
      try { b.setHeight(h) } catch (e7) { try { b.height = h } catch (e8) {} }
    }

    function openShopScreen() {
      return new JavaAdapter(McScreen, {
        init() {
          this.super$init()

          searchBox = new McEditBox(this.font, 0, 0, 124, 11, Text.of('검색'))
          searchBox.setMaxLength(32)
          searchBox.setValue(state.searchText)
          styleBox(searchBox)
          try { searchBox.setHint(Text.of('아이템 이름 검색')) } catch (eH) {}
          this.addRenderableWidget(searchBox)

          logSearchBox = new McEditBox(this.font, 0, 0, 104, 11, Text.of('플레이어/아이템'))
          logSearchBox.setMaxLength(32)
          logSearchBox.setValue(state.logSearchText)
          styleBox(logSearchBox)
          try { logSearchBox.setHint(Text.of('플레이어/아이템')) } catch (eH2) {}
          this.addRenderableWidget(logSearchBox)

          adminIdBox = new McEditBox(this.font, 0, 0, 192, 11, Text.of('아이템 ID'))
          adminIdBox.setMaxLength(64)
          adminIdBox.setValue('minecraft:diamond')
          state.adminIdWatched = 'minecraft:diamond'
          styleBox(adminIdBox)
          this.addRenderableWidget(adminIdBox)

          // v14: 개당 거래 — 수량칸은 '개당 1' 고정(고칠 수 없게)
          adminCntBox = new McEditBox(this.font, 0, 0, 48, 11, Text.of('개당'))
          adminCntBox.setMaxLength(2)
          adminCntBox.setValue('1')
          adminCntBox.setEditable(false)
          styleBox(adminCntBox)
          this.addRenderableWidget(adminCntBox)

          adminBuyBox = new McEditBox(this.font, 0, 0, 66, 11, Text.of('구매가'))
          adminBuyBox.setMaxLength(10)
          adminBuyBox.setValue('256')
          styleBox(adminBuyBox)
          this.addRenderableWidget(adminBuyBox)

          adminSellBox = new McEditBox(this.font, 0, 0, 66, 11, Text.of('판매가'))
          adminSellBox.setMaxLength(10)
          adminSellBox.setValue('96')
          styleBox(adminSellBox)
          this.addRenderableWidget(adminSellBox)

          adminStockBox = new McEditBox(this.font, 0, 0, 48, 11, Text.of('재고'))
          adminStockBox.setMaxLength(6)
          adminStockBox.setValue(state.adminUnlimited ? '-1' : '0')
          adminStockBox.setEditable(!state.adminUnlimited)
          styleBox(adminStockBox)
          this.addRenderableWidget(adminStockBox)

          qtyBox = new McEditBox(this.font, 0, 0, 56, 11, Text.of('수량'))
          qtyBox.setMaxLength(3)
          qtyBox.setValue(state.modalItem && state.modalItem.qty ? String(state.modalItem.qty) : '1')
          styleBox(qtyBox)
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
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k

          // 입력칸 자리 — 가상 좌표 → 화면 좌표 (창이 커지거나 줄어도 따라간다)
          placeBox(searchBox, L, L.searchX + 4, L.searchY + 3, L.searchW - 8, 11)
          placeBox(logSearchBox, L, L.cx + L.cwFull - 15 - 6 - 112 + 4, L.cy + 2, 112 - 8, 11)
          placeBox(adminIdBox, L, L.cx + 4, L.cy + 4, 192, 11)
          placeBox(adminCntBox, L, L.cx + 6, L.cy + 35, 48, 11)
          placeBox(adminBuyBox, L, L.cx + 66, L.cy + 35, 66, 11)
          placeBox(adminSellBox, L, L.cx + 144, L.cy + 35, 66, 11)
          placeBox(adminStockBox, L, L.cx + 222, L.cy + 35, 48, 11)
          if (state.modalItem && state.modalItem.kind === 'trade' && qtyBox) {
            var mg0 = modalGeom(L)
            placeBox(qtyBox, L, mg0.x + 92, mg0.y + 51, 56, 11)
            if (pendingFocus) {
              pendingFocus = false
              try { this.setFocused(qtyBox) } catch (eF) {}
            }
          }
          syncInputs()
          if (qtyBox && !qtyBox.visible) {
            try { if (this.getFocused() === qtyBox) this.setFocused(null) } catch (eG) {}
          }

          // ── 가상 캔버스(584x340 + 사이드바 48) — pose 로 통째로 옮기고 줄인다 ──
          var pushed = false
          try {
            g.pose().pushPose()
            pushed = true
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)

            drawWindow(g, L.px, L.py, L.pw, L.ph)
            drawTabStrip(g, this.font, { x: L.dockX, y: L.dockY, step: TAB_STEP, tabH: TAB_H, menuY: L.dockMenuY }, vmx, vmy, clickAreas)
            drawTopBar(g, this.font, L, vmx, vmy)
            drawTabs(g, this.font, L, vmx, vmy)

            if (state.tab === 'browse') {
              drawBrowseTab(g, this.font, L, vmx, vmy)
            } else if (state.tab === 'cart') {
              drawCartTab(g, this.font, L, vmx, vmy)
            } else if (state.tab === 'admin' && state.isOp) {
              drawAdminTab(g, this.font, L, vmx, vmy)
            } else if (state.tab === 'logs') {
              drawLogsTab(g, this.font, L, vmx, vmy)
            } else {
              state.tab = 'browse'
            }

            if (state.modalItem) drawModal(g, this.font, L, vmx, vmy)

            // 안내문
            if (state.statusMsg && !state.modalItem) {
              var smTxt = fitText(this.font, state.statusMsg, Math.max(80, L.cw - 20))
              var smW = this.font.width(smTxt) + 14
              var smX = L.cx
              var smY = L.bot - L.bottomH - L.statusH + 1
              drawChip(g, this.font, smX, smY, smW, 12, smTxt, TH.inkGreen)
            }
          } catch (eDraw) {
            console.error('[Shop] 그리기 오류: ' + eDraw)
          } finally {
            if (pushed) { try { g.pose().popPose() } catch (ePop) {} }
          }

          // 입력칸(검색/관리/수량)은 화면 좌표에서 맨 위에 그린다
          this.super$render(g, mx, my, partialTick)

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
            var L = layoutOf(this.width, this.height)
            var vx = (mx - L.ox) / L.k
            var vy = (my - L.oy) / L.k
            for (var i = clickAreas.length - 1; i >= 0; i--) {
              var a = clickAreas[i]
              if (hit(vx, vy, a.x, a.y, a.w, a.h)) {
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
      state.damagedCounts = newState.damagedCounts
      state.heldItemId = newState.heldItemId
      state.heldItemComponents = newState.heldItemComponents
      state.heldItemName = newState.heldItemName
      state.statusMsg = newState.statusMsg
      state.favs = newState.favs
      state.logs = newState.logs
      // v27 — NPC 상점 모드 유지/전환 (NPC 상점에서 새로고침해도 잡화 필터가 유지된다)
      var prevNpcShop = String(state.npcShop || '')
      state.npcShop = String(newState.npcShop || '')
      if (state.npcShop && state.npcShop !== prevNpcShop) {
        var nextCat = String(newState.initCategory || 'all')
        state.category = nextCat || 'all'
        state.page = 0
      }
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
