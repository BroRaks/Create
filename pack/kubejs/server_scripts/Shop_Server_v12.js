// kubejs/server_scripts/Shop_Server_v12.js
// 이전 Shop_Server_v11.js 는 지우고 넣어 주세요. (Shop_Shared_v2.js / Shop_Client_v21.js 와 함께 사용)
//
// ── v16 (2026-12-15) — 밀→빵 가공이득 제거 · 생고기 상점 제외 · '강화' 카테고리 ─────
//   형락님: "밀로 빵만드는건 가공이득 없게하고 / 고기류는 구워진거만 구매 판매하고 생고기들은 없애자"
//            "그리고 상점 카테고리 탭에 강화 추가해서 강화석하고 판매하자"
//   1) 빵 매입가 30 → 16 (구매가 60 그대로)
//      · 밀 3개를 사면 18원(3 × 6)인데 빵이 16원이므로, 사서 구워 되팔면 2원 손해 (숙련 105% 로도 16원)
//      · 밀을 직접 농사지어 만든 빵은 여전히 밀을 그대로 파는 값(3 × 2 = 6원)보다 2.7배 — 가공 자체의 값은 남긴다
//      · 서버가 이관할 때도 저장된 빵 가격이 'v15 카탈로그 값 그대로(30/60)' 일 때만 내린다(관리자 수정본은 보존)
//   2) 날고기·날생선 7종을 상점에서 뺀다 — 구운 것만 사고판다
//      · 뺀 것: beef · porkchop · chicken · mutton · rabbit · cod · salmon
//      · 남긴 것: cooked_beef · cooked_porkchop · cooked_chicken · cooked_mutton · cooked_rabbit ·
//        cooked_cod · cooked_salmon (가격 그대로) + tropical_fish · pufferfish (구운 것이 없는 조합·물약 재료)
//      · 기존 월드 저장 데이터에서도 지운다
//   3) 카테고리 '강화' 신설 — 강화 재료 5종(강화석·마력 결정·성공률 보석·하락 방지권·파괴 방지석)을
//      '기타' 에서 '강화' 로 옮긴다(가격·재고·시세 등 나머지 값은 그대로). 새 품목을 '자동' 으로 넣어도
//      이 5종은 '강화' 로 들어간다.
//   4) 카탈로그 버전 15 → 16. 이관 로그에 뺀 품목·옮긴 카테고리·바뀐 빵 가격이 남는다.
//
// ── v14 (2026-12-15) — 전 품목 개당 거래 + 복사버그 전수 점검 ─────────────
//   형락님: "상점 묶음으로 사고 파는거 하지말고 개당으로 전부 바꿔주고 복사버그 같은거 없는지도 확인하고"
//   1) 카탈로그 290종 전부 개당(count = 1, buyPrice/sellPrice = 개당 값). DEFAULT_SHOP 도 개당.
//      · 기존 월드(shop_catalog_ver < 15)는 한 번 개당으로 환산한다 — 구매가 반올림 · 매입가 내림,
//        환산 후 매입가 >= 판매가가 되면 매입가를 낮춰 역전을 막는다(관리자 수정본도 같은 규칙).
//      · 옛 백업 파일을 복원할 때도 같은 환산을 거친다(itemFromBackup → toUnitEntry).
//   2) 1:N 조합 차익 보정 — 실(양털 1 → 실 4) 4 → 3, 유리판(유리 1 → 16칸) 매입 2 → 0.
//      통나무 → 판자, 블록 → 주괴/조각, 석영 블록 → 석영처럼 이미 손해거나 본전인 것은 그대로.
//      가격 위생 검사(auditShopPrices)를 이관·관리자 등록/수정 때 돌려 로그와 OP 채팅으로 알린다.
//   3) 복사·조작 방어
//      · 수량: 1~999 정수만 통과(0·음수·소수·NaN·Infinity·거대값은 거래 자체를 거부)
//      · 같은 틱에 같은 거래 요청이 두 번 오면 한 번만 처리(더블 클릭·패킷 중복)
//      · 구매 지급: Inventory.add 가 칸을 반만 채우고 false 를 주는 경우까지 실제로 늘어난 개수를
//        세어(예전엔 그 아이템이 공짜로 남았다) 모자라면 받은 만큼 되돌리고 전액 환불
//      · 판매: 인벤토리에서 실제로 빠진 개수만 인정(클라이언트가 보낸 개수 신뢰 안 함), 입금 실패 시 되돌려 줌
//      · 관리자 패킷(가격 수정·품목 추가/삭제·순서·백업/복원·기록 비우기)은 전부 OP 검사, 매입가 >= 판매가는 거부
//      · 점검 모드 중에는 비OP 거래·장바구니 저장도 막힌다
//   4) 화면 문구도 '묶음' → '개' (Shop_Client_v21.js 같은 커밋)
//
// ── v13 (2026-12-15) — 상점 장비 구매가 상향 + /상점 내보내기 ─────────────
//   형락님: "아니 상점가를 올리자" (일반 철·다이아 장비의 수리비가 새 장비 값보다 비싸던 문제)
//   1) 장비 34종(갑옷·도구·방패·거북 등딱지·겉날개) 구매가를 완전 수리비(REPAIR.FULL) × 2.5 이상으로 올렸습니다.
//      · 이미 상점에 들어간 월드에도 적용됩니다 — shop_catalog_ver 14 이관에서 '이전 카탈로그 값 그대로'인
//        품목만 올리고, 관리자가 화면에서 직접 고친 가격은 건드리지 않습니다(EQUIP_REPRICE_PREV).
//      · 매입가(sell)는 그대로 — 재료로 만들어 되파는 이득이 새로 생기지 않습니다.
//   2) OP 명령 /상점 내보내기 — 지금 상점 목록 전체를 kubejs/exported/shop_catalog_export.json 으로
//      내보냅니다. 게임 안에서 고친 가격을 GitHub 에 올려 공유할 때 씁니다(칸 구성은 [백업] 파일과 같음).
//
// ── v12 (2026-12-13) — 경제 장기 컨텐츠 ─────────────────────────────
//  1) 기본/보충 카탈로그 290종 (CATALOG_TABLE)
//       · 원재료(작물·축산·낚시·광물·원목)는 싸게 매입 — 갓 시작해도 몇 백 원씩 쌓인다
//       · 요리 완성품·Create 가공품은 원재료의 5~20배 값으로 매입 (황금 사과 1,200 · 케이크 260 ·
//         정밀 기구 2,500 · 블레이즈 케이크 4,000 …) → 만들수록 돈이 되는 구조
//       · 건축 블록(판자·석재·유리·테라코타·콘크리트·랜턴·구리·Create 케이싱 등) 넉넉히 추가
//       · 갑옷 세트(가죽 → 네더라이트) + 방패·거북 등딱지·겉날개, 강화 재료 5종 판매
//  2) 없는 품목만 자동 보충 — 이미 등록된 itemId 는 건드리지 않는다 (shop_catalog_ver 로 1회만)
//       · v11 기본 12종이 '손대지 않은 그대로'일 때만 가격을 새 밸런스로 맞춘다
//         (관리자가 상점에서 고친 가격·재고·시세는 그대로 둔다)
//       · 이 팩에 없는 아이템 id 는 건너뛰고 서버 로그에 남긴다
//  3) 생활 숙련 판매 보너스 — shop:sell 이 실제로 주는 금액에 적용
//       · 평균 단계 1 → 90%, 10 → 100%, 최고 단계 10단계(절대장인) 달성 시 +5%p (최대 105%)
//       · global.LifeShared 가 없거나 저장값이 깨졌으면 100%로 안전하게 동작
//  4) 가격 규칙: 모든 품목 sell(상점 매입가) < buy(상점 판매가) — 사서 되팔아 이득 보는 구멍 없음
//     강화 재료 5종은 팔기만 한다(sell 0) — 강화석 조합법으로 돈을 찍는 우회로 차단
//   패킷·저장 형식·명령어는 v11 과 완전히 같다 (클라이언트 교체 없이 그대로 호환).
//
// v11 추가: 장바구니 서버 저장 — 상점 창을 닫거나 게임을 껐다 켜고 다시 접속해도 장바구니가 남는다.
//   · 플레이어별 장바구니를 player.persistentData 의 'shop_cart' 문자열 키에 "상품ID:수량" 줄로 보관한다.
//     (예: 'a1:3\na2:1') 저장·복원은 nbtStr 로 읽어 안전하게 다룬다.
//   · 상점을 열 때(shop:open) cartText 로 함께 내려보내고, 클라이언트는 새로 열 때만 이 값으로 장바구니를 복원한다.
//   · 클라이언트가 담기·수량·빼기·비우기 때마다 보내는 shop:save_cart 를 받아 즉시 저장한다.
//     (새 패킷 채널은 Shop_Shared_v2.js 를 건드리지 않는다 — 기존 shop:buy_cart 처럼 문자열 채널명만 쓰면 된다)
//   · shop:buy_cart 결제가 성공하면 서버 장바구니도 비운다(clearCart).
//   · 장바구니는 구매 검증과 무관하게 다시 검증되므로(buy_cart 가 전 항목 재검증) 저장값은 표시용이다.
//     길이·줄 수·수량은 서버에서 한 번 더 잘라 저장한다(최대 64종 · 1~999묶음 · 4096자).
//   나머지 기능·패킷·저장 형식은 v10 과 완전히 같다.
//
// v10 수정(치명): 실제 서버에서 "은행 터미널에는 돈이 있는데 상점은 잔액 0, 판매하면 은행 계좌를 찾지 못함" 현상.
//   Create: Numismatics 1.1.0 공식 소스(commit b4cbb96, neoforge-mc1.21.1)에서 은행 API 를 다시 확인한 결과
//     Numismatics.BANK (GlobalBankManager) / getAccount(Player) / getAccount(UUID) /
//     getOrCreateAccount(UUID, BankAccount.Type) / accounts(Map) / BankSavedData 는 모두 존재하고 시그니처도 맞다.
//   그런데도 계좌를 못 찾았으므로, 한 가지 호출 경로에만 의존하지 않고 아래 순서로 전부 시도한다.
//     (자세한 내용은 파일 아래쪽 "v10 은행 연동" 주석 참고)
//   실패할 때 catch (e) {} 로 조용히 삼키던 부분을 전부 없애고, 어느 단계에서 무엇이 실패했는지 로그에 남긴다.
//   새 명령: /상점 진단  → 클래스 로드·BANK·계좌 수·내 UUID·조회 경로·잔액을 채팅과 서버 로그로 보여 준다.
//   나머지 기능·패킷·저장 형식은 v9 과 완전히 같다.
// 필요: kubejs/startup_scripts/Shop_Shared_v2.js + Create: Numismatics 모드 + Shop_Client_v12.js (v9 이후 클라이언트 모두 호환)
// v9 추가:
//  13) 1시간마다 동적 시세 자동 변동 — 지난 1시간 동안 쌓인 거래량(구매/판매 묶음)을 반영해
//        순매수면 오르고 순매도면 내리며, 거래가 없어도 ±5% 자연 변동과 100% 쪽 회귀가 일어난다.
//        서버가 꺼져 있던 시간은 최대 3회분만 정산하고(폭주 방지), 결과는 50~200%로 자른다.
//        시세가 바뀌면 상점 화면을 열어 둔 클라이언트에게 shop:market_update 로 조용히 밀어 주고,
//        채팅 공지는 하지 않고 서버 로그만 한 줄 남긴다.
//        기존 동작(거래 시 즉시 ±2%/묶음)은 그대로 유지된다.
// v8 수정(치명): Create: Numismatics 1.1.x 에서 은행 결제가 항상 실패하던 문제.
//   1.1.x 는 ReasonHolder.empty() 가 없고 deduct(int) 1인자도 없다( deduct(int, ReasonHolder) 만 존재 ).
//   → ReasonHolder.IGNORED(1.1.x) → new ReasonHolder() → deduct(int)(1.0.x) 순서로 시도하도록 바꿈
//   → 입금은 int 범위를 넘으면 나눠서 여러 번 넣도록 바꿈. 그 외 동작·패킷·저장 형식은 v7 과 동일.
// v4~v6 기능 유지: 수량 구매/판매, 전부 팔기, 재고(무제한), 상품 수정/삭제,
//          유저별 즐겨찾기, 거래 기록(최근 100건), 인챈트·커스텀 데이터(components) 저장/지급/차감
// v7 추가:
//   5번) 동적 시세 — 상품 필드 dynamic(0=고정,1=변동) / priceRate(50~200, 기본 100).
//        적용가 = Math.max(1, Math.round(base * priceRate / 100)),
//        변동 상품은 구매 시 +2%/묶음, 판매 시 -2%/묶음 (50~200 사이로 유지)
//   6번) 일반 유저 거래기록 — 비OP 에게는 본인 기록만 logsText 로 내려보낸다
//   8번) 장바구니 결제 — shop:buy_cart (모든 항목을 먼저 검증하고, 하나라도 실패하면 아무것도 바꾸지 않음)
//   9번) 노출 순서 이동(shop:admin_move) + 배지(badge: ''/hot/pick)
//  12번) 상품 목록 JSON 백업/복원 (config/kubejs_shop_backup.json)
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
    // v12.1 수정: startup 스크립트가 없어도 /상점 명령과 상점 창은 살아 있어야 한다.
    //   (예전에는 여기서 return 해서 명령 등록까지 통째로 사라졌다)
    console.error('[Shop] startup_scripts/Shop_Shared_v2.js 를 찾지 못해 내장 기본값으로 동작합니다. 서버를 다시 켜면 원래대로 돌아옵니다.')
    SHARED = shopFallbackShared()
  }

  var CONFIG = {
    OP_LEVEL: 2,
    BACKUP_PATH: 'config/kubejs_shop_backup.json',
    EXPORT_PATH: 'kubejs/exported/shop_catalog_export.json',
    DYNAMIC_MIN_PCT: 50,
    DYNAMIC_MAX_PCT: 200
  }

  var MAX_QTY = 999
  var MAX_LOGS = 100
  var MAX_CART_LINES = 64
  // v11: 장바구니 서버 저장 (플레이어 persistentData)
  var CART_KEY = 'shop_cart'
  var CART_TEXT_MAX = 4096
  var RATE_MIN = CONFIG.DYNAMIC_MIN_PCT
  var RATE_MAX = CONFIG.DYNAMIC_MAX_PCT
  var RATE_STEP = 2

  // ── v9: 1시간 자동 시세 변동 ──────────────────────────────
  var MARKET_INTERVAL_MS = 3600000 // 1시간
  var MARKET_CHECK_TICKS = 1200    // 60초(20tick/s * 60) 마다 시각만 확인
  var MARKET_MAX_CATCHUP = 3       // 서버가 꺼져 있었을 때 최대 3시간분만 정산
  var MARKET_DRIFT_PCT = 5         // 거래가 없어도 ±5% 자연 변동
  var MARKET_VOLUME_STEP = 1       // 순매수/순매도 1묶음당 ±1%
  var MARKET_VOLUME_CAP = 15       // 거래량 압력은 한 시간에 ±15% 까지
  var MARKET_PULL_RATIO = 0.2      // 100% 쪽으로 편차의 20% 회귀
  var MARKET_MAX_VOLUME = 1000000
  var MARKET_TICK_KEY = 'shop_last_tick'
  // 점검 모드 플래그 (server.persistentData boolean — 재시작 후에도 유지)
  var MAINTENANCE_KEY = 'shop_maintenance'

  var McCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag')
  var McListTag = Java.loadClass('net.minecraft.nbt.ListTag')

  // ══════════════════════════════════════════════════════════════════
  // v10 은행 연동 — Create: Numismatics 1.1.0 (neoforge-mc1.21.1, commit b4cbb96)
  //
  // 소스에서 확인한 실제 API
  //   dev.ithundxr.createnumismatics.Numismatics
  //     .BANK : public static final GlobalBankManager   (클래스 초기화 때 생성, null 아님)
  //   ...content.backend.GlobalBankManager
  //     .accounts : public Map<UUID, BankAccount>       (월드 로드 때 디스크에서 채워짐)
  //     .getAccount(Player)          → getOrCreateAccount(player.getUUID(), Type.PLAYER) 로 위임
  //     .getAccount(UUID)            → 없으면 null (새로 만들지 않음)
  //     .getOrCreateAccount(UUID, BankAccount.Type) → 없으면 만들고 시작 잔액 지급
  //     .markBankDirty() / .levelLoaded(LevelAccessor)
  //   ...content.backend.BankAccount
  //     .getBalance() int / .deposit(int) / .deposit(Coin, int)
  //     .deduct(int, ReasonHolder) / .deduct(int, boolean) / .deduct(int)  ← 1인자는 1.0.x 에만 있음
  //     .id : UUID / .type : BankAccount.Type
  //     .Type : PLAYER, BLAZE_BANKER
  //   ...content.backend.ReasonHolder : .IGNORED (1.1.x), new ReasonHolder()
  //   ...content.backend.BankSavedData : .load(MinecraftServer) → .getAccounts()
  //
  // 계좌 조회 순서 (앞에서 못 찾으면 다음 단계로, 각 단계 결과를 info.steps 에 남긴다)
  //   ① BANK.getAccount(UUID)                기존 계좌만 (새로 만들지 않음)
  //   ② BANK.accounts.get(UUID)             맵 직접 조회
  //   ③ BankSavedData.load(server).getAccounts().get(UUID)   ← BANK.accounts 가 비어 있을 때 복구
  //   ④ BANK.accounts 가 0개면 BANK.levelLoaded(server.overworld()) 로 다시 읽고 ①~③ 재시도
  //   ⑤ 리플렉션(java.lang.Class#getMethods)으로 getAccount 정확한 시그니처 호출
  //   ⑥ BANK.getOrCreateAccount(UUID, Type.PLAYER)           ← 정말 계좌가 없을 때만 (모드와 같은 동작)
  //   ⑦ ⑥이 예외면 리플렉션으로 getOrCreateAccount 호출
  // ══════════════════════════════════════════════════════════════════
  var NJ = {
    tried: false,
    numismatics: null,
    bankType: null,
    reasonHolder: null,
    bankSavedData: null,
    coin: null,
    uuidClass: null,
    classClass: null,
    bank: null,
    error: '',
    warned: {},
    okLogged: false,
    cache: {}
  }

  njInit()

  // 백업 파일용: JsonIO 우선, 안 되면 java.nio.file
  var GsonJsonParser = null
  try {
    GsonJsonParser = Java.loadClass('com.google.gson.JsonParser')
  } catch (e) {
    GsonJsonParser = null
  }

  var FilesApi = null
  var PathsApi = null
  var CharsetsApi = null
  try { FilesApi = Java.loadClass('java.nio.file.Files') } catch (e1) { FilesApi = null }
  try { PathsApi = Java.loadClass('java.nio.file.Paths') } catch (e2) { PathsApi = null }
  try { CharsetsApi = Java.loadClass('java.nio.charset.StandardCharsets') } catch (e3) { CharsetsApi = null }
  if (!FilesApi || !PathsApi || !CharsetsApi) {
    try {
      if (!FilesApi) FilesApi = java.nio.file.Files
      if (!PathsApi) PathsApi = java.nio.file.Paths
      if (!CharsetsApi) CharsetsApi = java.nio.charset.StandardCharsets
    } catch (e4) {}
  }

  // v14: 전 품목 개당 거래 — count 는 항상 1 (예전 '묶음' 값은 개당으로 환산해 둔다)
  //   예) 빵은 묶음 16개일 때 32/8 이었으므로 개당 2/0, 철 주괴는 16개 128/48 이었으므로 개당 8/3
  //   '손대지 않은 v11 씨앗' 판정(isUntouchedSeed)도 이 개당 값과 비교한다
  var DEFAULT_SHOP = [
    { id: 's1', itemId: 'minecraft:bread', count: 1, buyPrice: 2, sellPrice: 0, category: 'food', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's2', itemId: 'minecraft:cooked_beef', count: 1, buyPrice: 4, sellPrice: 1, category: 'food', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's3', itemId: 'minecraft:golden_apple', count: 1, buyPrice: 128, sellPrice: 32, category: 'food', rarity: 'rare', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's4', itemId: 'minecraft:torch', count: 1, buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's5', itemId: 'minecraft:oak_log', count: 1, buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's6', itemId: 'minecraft:cobblestone', count: 1, buyPrice: 1, sellPrice: 0, category: 'block', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's7', itemId: 'minecraft:iron_ingot', count: 1, buyPrice: 8, sellPrice: 3, category: 'mineral', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's8', itemId: 'minecraft:gold_ingot', count: 1, buyPrice: 12, sellPrice: 4, category: 'mineral', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's9', itemId: 'minecraft:diamond', count: 1, buyPrice: 256, sellPrice: 96, category: 'mineral', rarity: 'rare', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's10', itemId: 'minecraft:ender_pearl', count: 1, buyPrice: 24, sellPrice: 6, category: 'etc', rarity: 'uncommon', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's11', itemId: 'minecraft:iron_pickaxe', count: 1, buyPrice: 64, sellPrice: 16, category: 'tool', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' },
    { id: 's12', itemId: 'minecraft:iron_sword', count: 1, buyPrice: 64, sellPrice: 16, category: 'weapon', rarity: 'common', stock: -1, dynamic: 0, priceRate: 100, badge: '' }
  ]

  // ══════════════════════════════════════════════════════════════
  // v12 — 기본/보충 카탈로그
  //
  //   원재료는 싸게, 가공품은 비싸게. 표 한 줄 = [아이템ID, 1, 개당 매입가, 개당 판매가, 분류, 등급]
  //     · 매입가(sell) = 상점이 플레이어에게서 사는 값, 판매가(buy) = 상점이 파는 값
  //     · v14 부터 둘째 칸은 항상 1 — 모든 품목을 개당으로 거래한다(예전 '묶음' 표기는 없앴다)
  //       상품의 buyPrice/sellPrice 도 개당 가격 그대로다
  //     · 매입가 < 판매가 를 지켜서, 사서 되팔아 이득 보는 구멍을 만들지 않는다
  //     · 강화 재료 5종은 매입가 0 — 상점이 팔기만 한다
  //     · 유리판(매입 0)은 유리 1개 → 유리판 16개로 불리는 1:N 차익을 막으려고 사지 않는다
  //     · 실 매입 3 — 양털 1개(15) → 실 4개로 불려 파는 차익을 막는다(4 × 3 = 12 < 15)
  //   이 표는 '없는 품목만' 채운다. 이미 상점에 있는 itemId 는 손대지 않는다.
  //   13 (2026-12-14) — 잘못된 아이템 ID 수정분(scute→turtle_scute, raw_cod→cod 등)이 기존 월드에도
  //     실제로 보충되도록 버전을 올린다. 저장된 버전이 13 미만이면 한 번 더 빈 품목만 채운다.
  //   14 (2026-12-15) — 장비 34종 구매가 상향(수리비 < 새 장비 값). 이미 상점에 들어간 장비는
  //     '이전 카탈로그 값 그대로'일 때만 새 값으로 올린다(EQUIP_REPRICE_PREV).
  //     관리자가 상점 화면에서 직접 고친 값은 건드리지 않는다.
  //   15 (2026-12-15) — 전 품목 개당 거래로 전환. 저장된 count > 1 품목은 단가 = 가격 / count 로
  //     환산한다(판매가 내림·구매가 반올림, 역전 방지). 관리자 수정본도 같은 규칙으로 환산한다.
  //   16 (2026-12-15) — 빵 매입가 30 → 16(밀 3개 구매 18원보다 싸게), 날고기·날생선 7종 제거,
  //     강화 재료 5종 카테고리 'etc' → 'enhance'. 기존 월드 저장 데이터에도 한 번에 적용한다.
  // ══════════════════════════════════════════════════════════════
  var CATALOG_VERSION = 16
  var CATALOG_KEY = 'shop_catalog_ver'

  // v16 — 상점에서 빼는 날고기·날생선 (사서 구워 되팔면 이득이 났다)
  var REMOVED_RAW_MEAT = {
    'minecraft:beef': '소고기',
    'minecraft:porkchop': '돼지고기',
    'minecraft:chicken': '닭고기',
    'minecraft:mutton': '양고기',
    'minecraft:rabbit': '토끼고기',
    'minecraft:cod': '날대구',
    'minecraft:salmon': '날연어'
  }

  // v16 — '강화' 카테고리로 옮기는 강화 재료 5종 (카테고리만 바꾸고 가격·재고 등은 그대로)
  var ENHANCE_CATEGORY = 'enhance'
  var ENHANCE_ITEM_IDS = {
    'kubejs:enhance_stone': true,
    'kubejs:magic_crystal': true,
    'kubejs:luck_gem': true,
    'kubejs:down_protect': true,
    'kubejs:protect_stone': true
  }

  // v16 — 빵 재값 이관용 'v15 카탈로그 값' [매입가(sell), 판매가(buy)].
  //   저장된 빵이 정확히 이 값 그대로(관리자가 손대지 않은 상태)일 때만 새 매입가로 내린다.
  var BREAD_REPRICE_PREV = [30, 60]

  var CATALOG_TABLE = [
    // ── 원재료 (날것) (67종) ──
    //   v16: 날고기·날생선(beef·porkchop·chicken·mutton·rabbit·cod·salmon)은 상점에서 뺐습니다 —
    //        구운 것(cooked_*)만 사고팔고, 사서 구워 되팔아 이득 보는 길을 막습니다.
    ['minecraft:wheat', 1, 2, 6, 'food', 'common'],
    ['minecraft:wheat_seeds', 1, 1, 2, 'food', 'common'],
    ['minecraft:potato', 1, 2, 6, 'food', 'common'],
    ['minecraft:carrot', 1, 2, 6, 'food', 'common'],
    ['minecraft:beetroot', 1, 2, 6, 'food', 'common'],
    ['minecraft:sugar_cane', 1, 2, 6, 'food', 'common'],
    ['minecraft:pumpkin', 1, 8, 20, 'food', 'common'],
    ['minecraft:melon_slice', 1, 2, 5, 'food', 'common'],
    ['minecraft:apple', 1, 5, 12, 'food', 'common'],
    ['minecraft:sweet_berries', 1, 2, 6, 'food', 'common'],
    ['minecraft:cocoa_beans', 1, 4, 10, 'food', 'common'],
    ['minecraft:egg', 1, 3, 8, 'food', 'common'],
    ['minecraft:milk_bucket', 1, 10, 25, 'food', 'common'],
    ['minecraft:honey_bottle', 1, 8, 20, 'food', 'common'],
    ['minecraft:kelp', 1, 1, 3, 'food', 'common'],
    ['minecraft:dried_kelp', 1, 3, 8, 'food', 'common'],
    ['minecraft:brown_mushroom', 1, 4, 10, 'food', 'common'],
    ['minecraft:red_mushroom', 1, 4, 10, 'food', 'common'],
    ['minecraft:glow_berries', 1, 6, 15, 'food', 'common'],
    ['minecraft:nether_wart', 1, 6, 15, 'food', 'common'],
    ['minecraft:tropical_fish', 1, 8, 20, 'food', 'common'],
    ['minecraft:pufferfish', 1, 10, 25, 'food', 'common'],
    ['minecraft:leather', 1, 8, 20, 'etc', 'common'],
    ['minecraft:rabbit_hide', 1, 6, 15, 'etc', 'common'],
    ['minecraft:string', 1, 3, 10, 'etc', 'common'],
    ['minecraft:feather', 1, 2, 6, 'etc', 'common'],
    ['minecraft:white_wool', 1, 6, 15, 'block', 'common'],
    ['minecraft:ink_sac', 1, 4, 10, 'etc', 'common'],
    ['minecraft:bone', 1, 4, 10, 'etc', 'common'],
    ['minecraft:gunpowder', 1, 8, 20, 'etc', 'common'],
    ['minecraft:slime_ball', 1, 8, 20, 'etc', 'common'],
    ['minecraft:blaze_rod', 1, 40, 100, 'etc', 'uncommon'],
    ['minecraft:ender_pearl', 1, 40, 100, 'etc', 'uncommon'],
    ['minecraft:magma_cream', 1, 60, 150, 'etc', 'uncommon'],
    ['minecraft:ghast_tear', 1, 120, 300, 'etc', 'rare'],
    ['minecraft:prismarine_shard', 1, 12, 30, 'etc', 'common'],
    ['minecraft:prismarine_crystals', 1, 14, 35, 'etc', 'common'],
    ['minecraft:nautilus_shell', 1, 60, 150, 'etc', 'uncommon'],
    ['minecraft:turtle_scute', 1, 40, 100, 'etc', 'uncommon'],
    ['minecraft:phantom_membrane', 1, 50, 120, 'etc', 'uncommon'],
    ['minecraft:coal', 1, 8, 20, 'mineral', 'common'],
    ['minecraft:charcoal', 1, 6, 15, 'mineral', 'common'],
    ['minecraft:raw_iron', 1, 12, 30, 'mineral', 'common'],
    ['minecraft:raw_gold', 1, 15, 38, 'mineral', 'common'],
    ['minecraft:raw_copper', 1, 8, 20, 'mineral', 'common'],
    ['minecraft:lapis_lazuli', 1, 8, 20, 'mineral', 'common'],
    ['minecraft:redstone', 1, 5, 14, 'mineral', 'common'],
    ['minecraft:quartz', 1, 8, 20, 'mineral', 'common'],
    ['minecraft:amethyst_shard', 1, 12, 30, 'mineral', 'common'],
    ['minecraft:flint', 1, 4, 10, 'mineral', 'common'],
    ['minecraft:clay_ball', 1, 3, 8, 'mineral', 'common'],
    ['minecraft:emerald', 1, 200, 500, 'mineral', 'rare'],
    ['minecraft:diamond', 1, 120, 300, 'mineral', 'rare'],
    ['minecraft:iron_ingot', 1, 20, 50, 'mineral', 'uncommon'],
    ['minecraft:gold_ingot', 1, 25, 60, 'mineral', 'uncommon'],
    ['minecraft:copper_ingot', 1, 10, 25, 'mineral', 'common'],
    ['minecraft:gold_nugget', 1, 3, 7, 'mineral', 'common'],
    ['minecraft:netherite_scrap', 1, 200, 500, 'mineral', 'rare'],
    ['minecraft:netherite_ingot', 1, 800, 2000, 'mineral', 'epic'],
    ['minecraft:oak_log', 1, 3, 8, 'block', 'common'],
    ['minecraft:spruce_log', 1, 3, 8, 'block', 'common'],
    ['minecraft:birch_log', 1, 3, 8, 'block', 'common'],
    ['minecraft:jungle_log', 1, 4, 10, 'block', 'common'],
    ['minecraft:acacia_log', 1, 4, 10, 'block', 'common'],
    ['minecraft:dark_oak_log', 1, 5, 12, 'block', 'common'],
    ['minecraft:cherry_log', 1, 5, 12, 'block', 'common'],
    ['minecraft:mangrove_log', 1, 5, 12, 'block', 'common'],
    // ── 가공품 · 요리 (19종) ──
    //   v16: 빵 매입가 30 → 16 — 밀 3개 구매(18원)보다 싸게 해서 밀→빵 가공이득을 없앤다(구매가 60 그대로)
    ['minecraft:bread', 1, 16, 60, 'food', 'common'],
    ['minecraft:cookie', 1, 8, 20, 'food', 'common'],
    ['minecraft:pumpkin_pie', 1, 100, 220, 'food', 'uncommon'],
    ['minecraft:cake', 1, 260, 600, 'food', 'uncommon'],
    ['minecraft:mushroom_stew', 1, 70, 160, 'food', 'uncommon'],
    ['minecraft:beetroot_soup', 1, 100, 220, 'food', 'uncommon'],
    ['minecraft:rabbit_stew', 1, 140, 300, 'food', 'uncommon'],
    ['minecraft:baked_potato', 1, 15, 35, 'food', 'common'],
    ['minecraft:cooked_beef', 1, 30, 70, 'food', 'common'],
    ['minecraft:cooked_porkchop', 1, 30, 70, 'food', 'common'],
    ['minecraft:cooked_chicken', 1, 20, 50, 'food', 'common'],
    ['minecraft:cooked_mutton', 1, 30, 70, 'food', 'common'],
    ['minecraft:cooked_rabbit', 1, 30, 70, 'food', 'common'],
    ['minecraft:cooked_cod', 1, 25, 60, 'food', 'common'],
    ['minecraft:cooked_salmon', 1, 30, 70, 'food', 'common'],
    ['minecraft:golden_apple', 1, 1200, 2800, 'food', 'rare'],
    ['minecraft:golden_carrot', 1, 90, 200, 'food', 'uncommon'],
    ['minecraft:honey_block', 1, 200, 450, 'block', 'uncommon'],
    ['minecraft:dried_kelp_block', 1, 100, 220, 'block', 'common'],
    // ── 건축 블록 (123종) ──
    ['minecraft:oak_planks', 1, 2, 5, 'block', 'common'],
    ['minecraft:spruce_planks', 1, 2, 5, 'block', 'common'],
    ['minecraft:birch_planks', 1, 2, 5, 'block', 'common'],
    ['minecraft:jungle_planks', 1, 2, 5, 'block', 'common'],
    ['minecraft:acacia_planks', 1, 2, 5, 'block', 'common'],
    ['minecraft:dark_oak_planks', 1, 3, 7, 'block', 'common'],
    ['minecraft:cherry_planks', 1, 3, 7, 'block', 'common'],
    ['minecraft:mangrove_planks', 1, 3, 7, 'block', 'common'],
    ['minecraft:cobblestone', 1, 1, 3, 'block', 'common'],
    ['minecraft:stone', 1, 2, 5, 'block', 'common'],
    ['minecraft:smooth_stone', 1, 2, 5, 'block', 'common'],
    ['minecraft:stone_bricks', 1, 3, 7, 'block', 'common'],
    ['minecraft:mossy_stone_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:cracked_stone_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:chiseled_stone_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:andesite', 1, 2, 6, 'block', 'common'],
    ['minecraft:diorite', 1, 2, 6, 'block', 'common'],
    ['minecraft:granite', 1, 2, 6, 'block', 'common'],
    ['minecraft:polished_andesite', 1, 3, 7, 'block', 'common'],
    ['minecraft:polished_diorite', 1, 3, 7, 'block', 'common'],
    ['minecraft:polished_granite', 1, 3, 7, 'block', 'common'],
    ['minecraft:tuff', 1, 2, 5, 'block', 'common'],
    ['minecraft:polished_tuff', 1, 3, 7, 'block', 'common'],
    ['minecraft:tuff_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:chiseled_tuff', 1, 4, 10, 'block', 'common'],
    ['minecraft:calcite', 1, 3, 8, 'block', 'common'],
    ['minecraft:dripstone_block', 1, 4, 10, 'block', 'common'],
    ['minecraft:deepslate', 1, 2, 6, 'block', 'common'],
    ['minecraft:cobbled_deepslate', 1, 2, 5, 'block', 'common'],
    ['minecraft:polished_deepslate', 1, 3, 7, 'block', 'common'],
    ['minecraft:deepslate_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:deepslate_tiles', 1, 4, 10, 'block', 'common'],
    ['minecraft:blackstone', 1, 3, 8, 'block', 'common'],
    ['minecraft:polished_blackstone', 1, 4, 9, 'block', 'common'],
    ['minecraft:polished_blackstone_bricks', 1, 4, 10, 'block', 'common'],
    ['minecraft:chiseled_polished_blackstone', 1, 4, 10, 'block', 'common'],
    ['minecraft:basalt', 1, 3, 8, 'block', 'common'],
    ['minecraft:sandstone', 1, 2, 5, 'block', 'common'],
    ['minecraft:cut_sandstone', 1, 3, 7, 'block', 'common'],
    ['minecraft:smooth_sandstone', 1, 3, 7, 'block', 'common'],
    ['minecraft:red_sandstone', 1, 2, 6, 'block', 'common'],
    ['minecraft:sand', 1, 2, 5, 'block', 'common'],
    ['minecraft:red_sand', 1, 2, 5, 'block', 'common'],
    ['minecraft:gravel', 1, 2, 5, 'block', 'common'],
    ['minecraft:dirt', 1, 1, 3, 'block', 'common'],
    ['minecraft:obsidian', 1, 25, 60, 'block', 'uncommon'],
    ['minecraft:crying_obsidian', 1, 40, 100, 'block', 'uncommon'],
    ['minecraft:netherrack', 1, 1, 3, 'block', 'common'],
    ['minecraft:nether_bricks', 1, 6, 15, 'block', 'common'],
    ['minecraft:end_stone', 1, 3, 8, 'block', 'common'],
    ['minecraft:purpur_block', 1, 12, 30, 'block', 'uncommon'],
    ['minecraft:magma_block', 1, 15, 35, 'block', 'uncommon'],
    ['minecraft:soul_sand', 1, 5, 12, 'block', 'common'],
    ['minecraft:bricks', 1, 5, 12, 'block', 'common'],
    ['minecraft:glass', 1, 3, 8, 'block', 'common'],
    ['minecraft:glass_pane', 1, 0, 5, 'block', 'common'],
    ['minecraft:tinted_glass', 1, 12, 30, 'block', 'uncommon'],
    ['minecraft:white_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:black_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:gray_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:red_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:blue_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:lime_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:cyan_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:yellow_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:purple_stained_glass', 1, 4, 10, 'block', 'common'],
    ['minecraft:terracotta', 1, 3, 8, 'block', 'common'],
    ['minecraft:white_terracotta', 1, 4, 10, 'block', 'common'],
    ['minecraft:black_terracotta', 1, 4, 10, 'block', 'common'],
    ['minecraft:gray_terracotta', 1, 4, 10, 'block', 'common'],
    ['minecraft:red_terracotta', 1, 4, 10, 'block', 'common'],
    ['minecraft:blue_terracotta', 1, 4, 10, 'block', 'common'],
    ['minecraft:white_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:black_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:gray_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:red_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:blue_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:lime_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:cyan_concrete_powder', 1, 4, 10, 'block', 'common'],
    ['minecraft:white_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:black_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:gray_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:red_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:blue_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:lime_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:cyan_concrete', 1, 5, 12, 'block', 'common'],
    ['minecraft:quartz_block', 1, 40, 100, 'block', 'uncommon'],
    ['minecraft:smooth_quartz', 1, 45, 110, 'block', 'uncommon'],
    ['minecraft:chiseled_quartz_block', 1, 45, 110, 'block', 'uncommon'],
    ['minecraft:prismarine', 1, 15, 35, 'block', 'uncommon'],
    ['minecraft:prismarine_bricks', 1, 20, 45, 'block', 'uncommon'],
    ['minecraft:dark_prismarine', 1, 20, 45, 'block', 'uncommon'],
    ['minecraft:sea_lantern', 1, 35, 80, 'block', 'uncommon'],
    ['minecraft:torch', 1, 2, 5, 'block', 'common'],
    ['minecraft:soul_torch', 1, 3, 7, 'block', 'common'],
    ['minecraft:lantern', 1, 12, 30, 'block', 'common'],
    ['minecraft:soul_lantern', 1, 16, 38, 'block', 'common'],
    ['minecraft:campfire', 1, 15, 35, 'block', 'common'],
    ['minecraft:soul_campfire', 1, 20, 45, 'block', 'common'],
    ['minecraft:jack_o_lantern', 1, 12, 30, 'block', 'common'],
    ['minecraft:redstone_lamp', 1, 40, 90, 'block', 'uncommon'],
    ['minecraft:sea_pickle', 1, 8, 20, 'block', 'common'],
    ['minecraft:end_rod', 1, 30, 70, 'block', 'uncommon'],
    ['minecraft:glowstone', 1, 20, 50, 'block', 'uncommon'],
    ['minecraft:shroomlight', 1, 20, 50, 'block', 'uncommon'],
    ['minecraft:ochre_froglight', 1, 45, 110, 'block', 'uncommon'],
    ['minecraft:verdant_froglight', 1, 45, 110, 'block', 'uncommon'],
    ['minecraft:pearlescent_froglight', 1, 45, 110, 'block', 'uncommon'],
    ['minecraft:iron_bars', 1, 6, 15, 'block', 'common'],
    ['minecraft:chain', 1, 6, 15, 'block', 'common'],
    ['minecraft:iron_block', 1, 180, 450, 'mineral', 'uncommon'],
    ['minecraft:gold_block', 1, 225, 560, 'mineral', 'uncommon'],
    ['minecraft:copper_block', 1, 90, 230, 'mineral', 'common'],
    ['minecraft:lapis_block', 1, 72, 180, 'mineral', 'uncommon'],
    ['minecraft:coal_block', 1, 80, 200, 'mineral', 'common'],
    ['minecraft:redstone_block', 1, 45, 110, 'mineral', 'common'],
    ['minecraft:emerald_block', 1, 1800, 4500, 'mineral', 'rare'],
    ['minecraft:diamond_block', 1, 1080, 2700, 'mineral', 'rare'],
    ['minecraft:netherite_block', 1, 7200, 18000, 'mineral', 'epic'],
    ['minecraft:cut_copper', 1, 12, 30, 'block', 'common'],
    ['minecraft:exposed_cut_copper', 1, 15, 38, 'block', 'common'],
    ['minecraft:weathered_cut_copper', 1, 18, 45, 'block', 'common'],
    ['minecraft:oxidized_cut_copper', 1, 22, 55, 'block', 'common'],
    // ── Create 가공품 · 기계 (35종) ──
    ['create:andesite_alloy', 1, 12, 30, 'mineral', 'common'],
    ['create:zinc_ingot', 1, 30, 75, 'mineral', 'common'],
    ['create:brass_ingot', 1, 120, 300, 'mineral', 'uncommon'],
    ['create:brass_sheet', 1, 150, 380, 'mineral', 'uncommon'],
    ['create:iron_sheet', 1, 45, 110, 'mineral', 'common'],
    ['create:copper_sheet', 1, 40, 100, 'mineral', 'common'],
    ['create:golden_sheet', 1, 60, 150, 'mineral', 'uncommon'],
    ['create:sturdy_sheet', 1, 600, 1500, 'mineral', 'rare'],
    ['create:cogwheel', 1, 20, 50, 'block', 'common'],
    ['create:large_cogwheel', 1, 30, 75, 'block', 'common'],
    ['create:shaft', 1, 6, 15, 'block', 'common'],
    ['create:belt_connector', 1, 20, 50, 'block', 'common'],
    ['create:andesite_casing', 1, 60, 150, 'block', 'common'],
    ['create:copper_casing', 1, 120, 300, 'block', 'uncommon'],
    ['create:brass_casing', 1, 300, 750, 'block', 'uncommon'],
    ['create:industrial_iron_block', 1, 200, 500, 'block', 'uncommon'],
    ['create:brass_block', 1, 600, 1500, 'mineral', 'rare'],
    ['create:zinc_block', 1, 90, 230, 'mineral', 'common'],
    ['create:fluid_pipe', 1, 20, 50, 'block', 'common'],
    ['create:brass_funnel', 1, 120, 300, 'block', 'uncommon'],
    ['create:andesite_funnel', 1, 40, 100, 'block', 'common'],
    ['create:track', 1, 8, 20, 'block', 'common'],
    ['create:precision_mechanism', 1, 2500, 6000, 'etc', 'rare'],
    ['create:electron_tube', 1, 500, 1250, 'etc', 'uncommon'],
    ['create:brass_hand', 1, 1200, 3000, 'etc', 'rare'],
    ['create:crushing_wheel', 1, 500, 1250, 'etc', 'rare'],
    ['create:millstone', 1, 300, 750, 'etc', 'uncommon'],
    ['create:mechanical_press', 1, 1500, 3750, 'etc', 'rare'],
    ['create:encased_fan', 1, 900, 2250, 'etc', 'uncommon'],
    ['create:mechanical_mixer', 1, 1400, 3500, 'etc', 'rare'],
    ['create:deployer', 1, 1800, 4500, 'etc', 'rare'],
    ['create:mechanical_pump', 1, 900, 2250, 'etc', 'uncommon'],
    ['create:steam_engine', 1, 2500, 6000, 'etc', 'rare'],
    ['create:copper_backtank', 1, 1500, 3750, 'etc', 'rare'],
    ['create:blaze_cake', 1, 400, 1000, 'food', 'rare'],
    // ── 장비 (갑옷 · 도구) (34종) ──
    //   v13 (2026-12-15) — 형락님 "아니 상점가를 올리자"
    //     모루 수리비(Forge_Shared_v5 REPAIR.FULL — 내구도 0% 기준)가 새 장비 값보다 비싸져서
    //     '고쳐 쓰는 것보다 새로 사는 게 싼' 품목이 생겼습니다. 수리비는 그대로 두고 상점 구매가를 올립니다.
    //     · 규칙: 구매가 >= 그 장비의 완전 수리비 × 2.5 (최저 시세 50% 에서도 수리비의 1.25배)
    //       - 가죽·사슬(수리 3,000) 7,500 ~ 15,000 / 철(도구 3,000 · 검 3,200 · 갑옷 4,500) 7,500 · 8,000 · 12,000~22,000
    //       - 금(갑옷 5,000) 13,000 ~ 24,000 / 다이아(도구·검 5,000 · 갑옷 18,000) 12,500 · 45,000~72,000
    //       - 네더라이트(갑옷 100,000) 250,000~450,000 — 기존 값이 이미 기준 이상이라 깎지 않고 유지
    //       - 방패(수리 1,500) 3,800 · 거북 등딱지(5,000) 12,500 · 겉날개(180,000) 800,000 유지
    //     · 매입가(sell)는 손대지 않았습니다 — 재료로 만들어 되파는 이득이 새로 생기지 않게.
    ['minecraft:leather_helmet', 1, 70, 7500, 'armor', 'common'],
    ['minecraft:leather_chestplate', 1, 110, 12000, 'armor', 'common'],
    ['minecraft:leather_leggings', 1, 95, 10000, 'armor', 'common'],
    ['minecraft:leather_boots', 1, 55, 7500, 'armor', 'common'],
    ['minecraft:chainmail_helmet', 1, 180, 9000, 'armor', 'uncommon'],
    ['minecraft:chainmail_chestplate', 1, 380, 15000, 'armor', 'uncommon'],
    ['minecraft:chainmail_leggings', 1, 340, 12500, 'armor', 'uncommon'],
    ['minecraft:chainmail_boots', 1, 190, 9000, 'armor', 'uncommon'],
    ['minecraft:iron_helmet', 1, 230, 12000, 'armor', 'uncommon'],
    ['minecraft:iron_chestplate', 1, 380, 22000, 'armor', 'uncommon'],
    ['minecraft:iron_leggings', 1, 340, 18000, 'armor', 'uncommon'],
    ['minecraft:iron_boots', 1, 190, 12000, 'armor', 'uncommon'],
    ['minecraft:golden_helmet', 1, 110, 13000, 'armor', 'uncommon'],
    ['minecraft:golden_chestplate', 1, 180, 24000, 'armor', 'uncommon'],
    ['minecraft:golden_leggings', 1, 160, 20000, 'armor', 'uncommon'],
    ['minecraft:golden_boots', 1, 110, 13000, 'armor', 'uncommon'],
    ['minecraft:diamond_helmet', 1, 700, 45000, 'armor', 'rare'],
    ['minecraft:diamond_chestplate', 1, 1100, 72000, 'armor', 'rare'],
    ['minecraft:diamond_leggings', 1, 1000, 62000, 'armor', 'rare'],
    ['minecraft:diamond_boots', 1, 600, 45000, 'armor', 'rare'],
    ['minecraft:netherite_helmet', 1, 3500, 250000, 'armor', 'epic'],
    ['minecraft:netherite_chestplate', 1, 5500, 450000, 'armor', 'epic'],
    ['minecraft:netherite_leggings', 1, 5000, 400000, 'armor', 'epic'],
    ['minecraft:netherite_boots', 1, 3000, 320000, 'armor', 'epic'],
    ['minecraft:shield', 1, 70, 3800, 'armor', 'common'],
    ['minecraft:turtle_helmet', 1, 400, 12500, 'armor', 'uncommon'],
    ['minecraft:elytra', 1, 150000, 800000, 'armor', 'epic'],
    ['minecraft:iron_pickaxe', 1, 120, 7500, 'tool', 'common'],
    ['minecraft:iron_axe', 1, 120, 7500, 'tool', 'common'],
    ['minecraft:iron_shovel', 1, 45, 7500, 'tool', 'common'],
    ['minecraft:iron_hoe', 1, 90, 7500, 'tool', 'common'],
    ['minecraft:iron_sword', 1, 90, 8000, 'weapon', 'common'],
    ['minecraft:diamond_pickaxe', 1, 700, 12500, 'tool', 'rare'],
    ['minecraft:diamond_sword', 1, 500, 12500, 'weapon', 'rare'],
    // ── 강화 재료 (5종) — v16: 카테고리 'enhance'(강화) 로 이동 ──
    ['kubejs:enhance_stone', 1, 0, 5000, 'enhance', 'uncommon'],
    ['kubejs:magic_crystal', 1, 0, 15000, 'enhance', 'rare'],
    ['kubejs:luck_gem', 1, 0, 50000, 'enhance', 'rare'],
    ['kubejs:down_protect', 1, 0, 80000, 'enhance', 'rare'],
    ['kubejs:protect_stone', 1, 0, 150000, 'enhance', 'epic'],
  ]

  // 표 한 줄 → 상품 객체 (v14: 전 품목 개당 — count 는 항상 1, 가격도 개당 그대로)
  var UNIT_COUNT = 1

  function catalogEntryOf(row, id) {
    var itemId = String(row[0])
    var sellUnit = Math.max(0, Math.floor(Number(row[2]) || 0))
    var buyUnit = Math.max(0, Math.floor(Number(row[3]) || 0))
    var cat = String(row[4] === undefined || row[4] === null ? '' : row[4])
    var rar = String(row[5] === undefined || row[5] === null ? '' : row[5])
    if (!cat) cat = SHARED.classifyItemId(itemId)
    if (!rar) rar = 'common'
    return {
      id: String(id || ''),
      itemId: itemId,
      count: UNIT_COUNT,
      buyPrice: buyUnit,
      sellPrice: sellUnit,
      category: cat,
      rarity: rar,
      stock: -1,
      componentsStr: '',
      dynamic: 0,
      priceRate: 100,
      badge: '',
      periodBuy: 0,
      periodSell: 0
    }
  }

  // ══════════════════════════════════════════════════════════════
  // v15 — 예전 '묶음' 상품을 개당으로 환산한다
  //   · 구매가(buyPrice)는 반올림, 매입가(sellPrice)는 내림 → 1원 아래로 깎여 0이 되지 않게
  //   · 구매가가 0보다 크면 최소 1원 (0원 상품이 되어 사지 못하는 일 방지)
  //   · 환산 뒤 sell >= buy 가 되면(반올림 때문에 생길 수 있다) 매입가를 절반으로 낮춰 역전을 막는다
  //   · count 가 0 이하인 깨진 값은 count 1 로만 고치고 가격은 그대로 둔다
  //   환산했으면 true
  // ══════════════════════════════════════════════════════════════
  function toUnitEntry(entry) {
    var cnt = Math.floor(Number(entry.count) || 0)
    if (cnt <= 0) {
      entry.count = UNIT_COUNT
      return false
    }
    if (cnt === UNIT_COUNT) return false
    var buy = Math.max(0, Math.floor(Number(entry.buyPrice) || 0))
    var sell = Math.max(0, Math.floor(Number(entry.sellPrice) || 0))
    var unitBuy = buy > 0 ? Math.max(1, Math.round(buy / cnt)) : 0
    var unitSell = sell > 0 ? Math.floor(sell / cnt) : 0
    if (unitBuy > 0 && unitSell >= unitBuy) unitSell = Math.floor(unitBuy / 2)
    if (unitBuy > 0 && unitSell >= unitBuy) unitSell = 0
    entry.buyPrice = unitBuy
    entry.sellPrice = unitSell
    entry.count = UNIT_COUNT
    return true
  }

  // 표에서 그 itemId 줄 찾기 (없으면 null)
  function catalogRowOf(itemId) {
    var want = String(itemId)
    for (var i = 0; i < CATALOG_TABLE.length; i++) {
      if (String(CATALOG_TABLE[i][0]) === want) return CATALOG_TABLE[i]
    }
    return null
  }

  // 아이템이 이 팩에 실제로 있는지 (없으면 Item.of 가 빈 스택을 준다)
  function catalogItemOk(itemId) {
    var st = null
    try { st = makeStack(itemId, 1, '') } catch (e) { st = null }
    return !!(st && !st.isEmpty())
  }

  // v11 기본 12종이 '손대지 않은 그대로'인지 (관리자가 고친 값은 건드리지 않기 위한 검사)
  function isUntouchedSeed(entry) {
    for (var i = 0; i < DEFAULT_SHOP.length; i++) {
      var d = DEFAULT_SHOP[i]
      if (String(d.itemId) !== String(entry.itemId)) continue
      if (Math.floor(Number(entry.count)) !== Math.floor(Number(d.count))) continue
      if (Number(entry.buyPrice) !== Number(d.buyPrice)) continue
      if (Number(entry.sellPrice) !== Number(d.sellPrice)) continue
      if (String(entry.category) !== String(d.category)) continue
      if (String(entry.rarity) !== String(d.rarity)) continue
      if (Number(entry.stock) !== -1) continue
      if (Number(entry.dynamic) !== 0) continue
      if (Number(entry.priceRate) !== 100) continue
      if (entry.componentsStr) continue
      if (entry.badge) continue
      if (Number(entry.periodBuy) !== 0 || Number(entry.periodSell) !== 0) continue
      return true
    }
    return false
  }

  // v14 — 장비 재가격 이관용 '이전 카탈로그 값' 표 [매입가(sell), 판매가(buy)] (개당)
  //   저장된 장비 값이 정확히 이 값 그대로일 때만 새 카탈로그 값으로 올린다.
  //   (관리자가 상점 화면에서 직접 고친 장비 가격은 그대로 둔다)
  var EQUIP_REPRICE_PREV = {
    'minecraft:leather_helmet': [70, 800],
    'minecraft:leather_chestplate': [110, 1500],
    'minecraft:leather_leggings': [95, 1200],
    'minecraft:leather_boots': [55, 900],
    'minecraft:chainmail_helmet': [180, 3000],
    'minecraft:chainmail_chestplate': [380, 6000],
    'minecraft:chainmail_leggings': [340, 5000],
    'minecraft:chainmail_boots': [190, 4000],
    'minecraft:iron_helmet': [230, 3500],
    'minecraft:iron_chestplate': [380, 6000],
    'minecraft:iron_leggings': [340, 5000],
    'minecraft:iron_boots': [190, 4000],
    'minecraft:golden_helmet': [110, 6000],
    'minecraft:golden_chestplate': [180, 10000],
    'minecraft:golden_leggings': [160, 8500],
    'minecraft:golden_boots': [110, 6000],
    'minecraft:diamond_helmet': [700, 35000],
    'minecraft:diamond_chestplate': [1100, 65000],
    'minecraft:diamond_leggings': [1000, 55000],
    'minecraft:diamond_boots': [600, 40000],
    'minecraft:netherite_helmet': [3500, 250000],
    'minecraft:netherite_chestplate': [5500, 450000],
    'minecraft:netherite_leggings': [5000, 400000],
    'minecraft:netherite_boots': [3000, 320000],
    'minecraft:shield': [70, 220],
    'minecraft:turtle_helmet': [400, 1200],
    'minecraft:elytra': [150000, 800000],
    'minecraft:iron_pickaxe': [120, 400],
    'minecraft:iron_axe': [120, 400],
    'minecraft:iron_shovel': [45, 150],
    'minecraft:iron_hoe': [90, 300],
    'minecraft:iron_sword': [90, 380],
    'minecraft:diamond_pickaxe': [700, 2400],
    'minecraft:diamond_sword': [500, 1800]
  }

  // v12 이관 — 없는 품목 추가 + 손대지 않은 기본 씨앗 가격만 새 밸런스로.
  //   한 번만 실행한다(shop_catalog_ver). 바뀐 게 있으면 true.
  function ensureCatalog(server) {
    var root = server.persistentData
    var ver = 0
    try {
      if (root.contains(CATALOG_KEY)) ver = Number(root.getInt(CATALOG_KEY))
    } catch (eVer) {
      ver = 0
    }
    if (ver >= CATALOG_VERSION) return false

    var shop = readShop(server)

    // v15 — 먼저 모든 품목을 개당으로 환산한다.
    //   (아래 장비 재가격·씨앗 갱신은 개당 가격 기준으로 비교해야 하므로 반드시 먼저)
    var unitFixed = []
    for (var u = 0; u < shop.length; u++) {
      var beforeBuy = Math.floor(Number(shop[u].buyPrice) || 0)
      var beforeSell = Math.floor(Number(shop[u].sellPrice) || 0)
      var beforeCount = Math.floor(Number(shop[u].count) || 0)
      if (!toUnitEntry(shop[u])) continue
      unitFixed.push(String(shop[u].itemId) + ' x' + beforeCount + ' ' + beforeBuy + '/' + beforeSell +
        ' → 1 ' + shop[u].buyPrice + '/' + shop[u].sellPrice)
    }

    var have = {}
    for (var i = 0; i < shop.length; i++) have[String(shop[i].itemId)] = true

    var added = []
    var missing = []
    for (var r = 0; r < CATALOG_TABLE.length; r++) {
      var row = CATALOG_TABLE[r]
      var itemId = String(row[0])
      if (have[itemId]) continue
      if (!catalogItemOk(itemId)) {
        missing.push(itemId)
        continue
      }
      var entry = catalogEntryOf(row, nextId(server, shop))
      shop.push(entry)
      have[itemId] = true
      added.push(itemId)
    }

    // v14 장비 재가격을 먼저 하고, 그다음에 v11 씨앗 가격 갱신을 본다
    //   (철 곡괭이·철 검처럼 v11 기본 씨앗인 장비가 '관리자 수정'으로 잘못 기록되지 않게)
    // v14: 장비 구매가 상향 — 저장된 값이 '이전 카탈로그 값 그대로'인 품목만 새 값으로 올린다.
    //   (관리자가 직접 고친 가격은 그대로 두고, 어떤 경우에도 값을 내리지는 않는다)
    //   이미 v14 를 지난 월드는 다시 돌리지 않는다(지난번에 올린 값을 '관리자 수정'으로 오해하지 않게)
    var equipUp = []
    var equipKept = []
    for (var e = 0; ver < 14 && e < shop.length; e++) {
      var eq = shop[e]
      var prev = EQUIP_REPRICE_PREV[String(eq.itemId)]
      if (!prev) continue
      if (Math.floor(Number(eq.sellPrice) || 0) !== prev[0] || Math.floor(Number(eq.buyPrice) || 0) !== prev[1]) {
        // v11 기본 씨앗(철 곡괭이·철 검)은 아래 씨앗 갱신이 처리하므로 '관리자 수정'으로 기록하지 않는다
        if (!isUntouchedSeed(eq)) equipKept.push(String(eq.itemId) + ' ' + eq.buyPrice)
        continue
      }
      var erow = catalogRowOf(eq.itemId)
      if (!erow) continue
      var ebuy = Math.max(0, Math.floor(Number(erow[3]) || 0))
      if (ebuy <= Math.floor(Number(eq.buyPrice) || 0)) continue
      equipUp.push(String(eq.itemId) + ' ' + eq.buyPrice + ' → ' + ebuy)
      eq.buyPrice = ebuy
    }

    var refreshed = []
    for (var j = 0; j < shop.length; j++) {
      var cur = shop[j]
      var crow = catalogRowOf(cur.itemId)
      if (!crow) continue
      if (!isUntouchedSeed(cur)) continue
      var newSell = Math.max(0, Math.floor(Number(crow[2]) || 0))
      var newBuy = Math.max(0, Math.floor(Number(crow[3]) || 0))
      if (newSell <= 0) continue
      if (Number(cur.sellPrice) === newSell && Number(cur.buyPrice) === newBuy) continue
      refreshed.push(cur.itemId + ' ' + cur.buyPrice + '/' + cur.sellPrice + ' → ' + newBuy + '/' + newSell)
      cur.buyPrice = newBuy
      cur.sellPrice = newSell
      if (crow[5]) cur.rarity = String(crow[5])
    }

    // ══════════════════════════════════════════════════════════════
    // v16 — 날고기·날생선 제외 · 강화 재료 카테고리 이동 · 빵 매입가 내리기
    //   (세 가지 모두 'v16 이전 월드'에서 한 번만. 이미 v16 인 월드는 건드리지 않는다)
    // ══════════════════════════════════════════════════════════════
    var removedMeat = []
    var movedEnhance = []
    var breadLowered = []
    var breadKept = []
    if (ver < 16) {
      // (1) 날고기·날생선은 상점 목록에서 지운다 — 관리자가 고친 가격이어도 뺐다(형락님 "생고기들은 없애자")
      var keptRows = []
      var removedMaxId = 0
      for (var m16 = 0; m16 < shop.length; m16++) {
        var meatId = String(shop[m16].itemId)
        if (!REMOVED_RAW_MEAT[meatId]) {
          keptRows.push(shop[m16])
          continue
        }
        var meatNum = idNum(String(shop[m16].id))
        if (meatNum > removedMaxId) removedMaxId = meatNum
        removedMeat.push(meatId.replace('minecraft:', '') + ' ' + shop[m16].buyPrice + '/' + shop[m16].sellPrice)
      }
      if (removedMeat.length > 0) shop = keptRows
      // 뺀 상품의 id 번호는 다시 쓰지 않는다 (장바구니·즐겨찾기가 다른 상품을 가리키는 일 방지)
      if (removedMaxId > 0) {
        var nextNow = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
        if (!(nextNow >= removedMaxId)) root.putInt('shop_next_id', removedMaxId)
      }

      // (2) 강화 재료 5종의 카테고리를 '강화' 로 — 가격·재고·시세·배지는 그대로
      for (var h16 = 0; h16 < shop.length; h16++) {
        var enhId = String(shop[h16].itemId)
        if (!ENHANCE_ITEM_IDS[enhId]) continue
        if (String(shop[h16].category) === ENHANCE_CATEGORY) continue
        movedEnhance.push(enhId.replace('kubejs:', '') + ' ' + shop[h16].category + ' → ' + ENHANCE_CATEGORY)
        shop[h16].category = ENHANCE_CATEGORY
      }

      // (3) 빵 — 저장값이 v15 카탈로그 값 그대로(30/60)일 때만 매입가를 새 값(16)으로 내린다
      for (var b16 = 0; b16 < shop.length; b16++) {
        var br = shop[b16]
        if (String(br.itemId) !== 'minecraft:bread') continue
        var brSell = Math.floor(Number(br.sellPrice) || 0)
        var brBuy = Math.floor(Number(br.buyPrice) || 0)
        var brow16 = catalogRowOf('minecraft:bread')
        if (!brow16) break
        var newBrSell = Math.max(0, Math.floor(Number(brow16[2]) || 0))
        if (brSell === newBrSell) continue
        if (brSell !== BREAD_REPRICE_PREV[0] || brBuy !== BREAD_REPRICE_PREV[1]) {
          // 관리자가 상점 화면에서 직접 고른 빵 가격은 그대로 둔다 (올리지도 내리지도 않음)
          breadKept.push('minecraft:bread ' + brBuy + '/' + brSell)
          continue
        }
        breadLowered.push('minecraft:bread ' + brBuy + '/' + brSell + ' → ' + brBuy + '/' + newBrSell)
        br.sellPrice = newBrSell
      }
    }

    saveShop(server, shop)
    root.putInt(CATALOG_KEY, CATALOG_VERSION)
    console.info('[Shop] 카탈로그 v' + CATALOG_VERSION + ' 이관 완료 — 상품 ' + shop.length + '종 / 개당 전환 ' +
      unitFixed.length + '종 / 신규 ' + added.length +
      '종 / 기본 가격 갱신 ' + refreshed.length + '종 / 장비 가격 상향 ' + equipUp.length + '종 / ' +
      '날고기·날생선 제외 ' + removedMeat.length + '종 / 강화 카테고리 이동 ' + movedEnhance.length + '종 / ' +
      '빵 매입가 인하 ' + breadLowered.length + '종' +
      (missing.length > 0 ? (' / 이 팩에 없어 건너뜀: ' + missing.join(', ')) : ''))
    if (unitFixed.length > 0) console.info('[Shop] 개당 전환 → ' + unitFixed.join(' | '))
    if (refreshed.length > 0) console.info('[Shop] 기본 가격 갱신 → ' + refreshed.join(' | '))
    if (equipUp.length > 0) console.info('[Shop] 장비 구매가 상향 → ' + equipUp.join(' | '))
    if (equipKept.length > 0) console.info('[Shop] 장비 가격은 관리자 수정본이라 그대로 둠 → ' + equipKept.join(' | '))
    if (removedMeat.length > 0) console.info('[Shop] v16 날고기·날생선 상점 제외 → ' + removedMeat.join(' | '))
    if (movedEnhance.length > 0) console.info('[Shop] v16 강화 카테고리로 이동 → ' + movedEnhance.join(' | '))
    if (breadLowered.length > 0) console.info('[Shop] v16 빵 매입가 인하(밀 3개 구매 18원 > 빵 16원) → ' + breadLowered.join(' | '))
    if (breadKept.length > 0) console.info('[Shop] v16 빵 가격은 관리자 수정본이라 그대로 둠 → ' + breadKept.join(' | '))
    // 이관이 끝난 뒤 가격 위생(사서 되팔기·같은 품목 두 줄) 검사 결과를 로그로 남긴다
    var audit = auditShopPrices(shop)
    if (audit.length > 0) console.warn('[Shop] 가격 점검에서 확인이 필요한 품목: ' + audit.join(' | '))
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // v15 — 가격 위생 점검(복사성 무한 돈 벌기 방지)
  //   1) 같은 품목: 최고 시세(200%)·숙련 보너스 105% 로 팔아도 최저 시세(50%) 구매가보다 싸야 한다
  //      → 한 상품을 사서 되팔거나, 같은 itemId 가 두 줄로 등록될 때 생기는 차익 차단
  //   2) 1:N 조합 차익 (블록 → 주괴 9, 양털 → 실 4, 유리 → 유리판 16 등)
  //      → 한 개를 사서 N개로 불려 팔 때 이득이 없어야 한다
  //   위반이 있으면 사람이 읽을 수 있는 줄을 돌려준다 (가격을 강제로 고치지는 않는다 — 관리자 선택)
  // ══════════════════════════════════════════════════════════════
  var SPLIT_RECIPES = [
    ['minecraft:oak_log', 'minecraft:oak_planks', 4],
    ['minecraft:spruce_log', 'minecraft:spruce_planks', 4],
    ['minecraft:birch_log', 'minecraft:birch_planks', 4],
    ['minecraft:jungle_log', 'minecraft:jungle_planks', 4],
    ['minecraft:acacia_log', 'minecraft:acacia_planks', 4],
    ['minecraft:dark_oak_log', 'minecraft:dark_oak_planks', 4],
    ['minecraft:cherry_log', 'minecraft:cherry_planks', 4],
    ['minecraft:mangrove_log', 'minecraft:mangrove_planks', 4],
    ['minecraft:white_wool', 'minecraft:string', 4],
    ['minecraft:glass', 'minecraft:glass_pane', 16],
    ['minecraft:iron_block', 'minecraft:iron_ingot', 9],
    ['minecraft:gold_block', 'minecraft:gold_ingot', 9],
    ['minecraft:copper_block', 'minecraft:copper_ingot', 9],
    ['minecraft:diamond_block', 'minecraft:diamond', 9],
    ['minecraft:emerald_block', 'minecraft:emerald', 9],
    ['minecraft:lapis_block', 'minecraft:lapis_lazuli', 9],
    ['minecraft:coal_block', 'minecraft:coal', 9],
    ['minecraft:redstone_block', 'minecraft:redstone', 9],
    ['minecraft:netherite_block', 'minecraft:netherite_ingot', 9],
    ['minecraft:gold_ingot', 'minecraft:gold_nugget', 9],
    ['minecraft:quartz_block', 'minecraft:quartz', 4],
    ['minecraft:dried_kelp_block', 'minecraft:dried_kelp', 9],
    ['minecraft:honey_block', 'minecraft:honey_bottle', 4]
  ]

  // 숙련 보너스 최대치(105%) — 실제 입금은 floor(개당매입가 x 105 / 100)
  var SELL_BONUS_MAX = 1.05

  // v16 — 가공(제작) 차익 점검표: [결과물, [[재료, 개수], ...]] → 결과물 1개
  //   재료를 상점에서 사서 만들어 되팔 때 이득이 남으면 안 된다(형락님 "밀로 빵만드는건 가공이득 없게").
  var CRAFT_RECIPES = [
    // 빵 = 밀 3 (밀 3 × 6 = 18 > 빵 매입 16)
    ['minecraft:bread', [['minecraft:wheat', 3]]]
  ]

  function auditShopPrices(list) {
    var out = []
    var byItem = {}
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      var id = String(e.itemId)
      var buyBase = Math.max(0, Math.floor(Number(e.buyPrice) || 0))
      var sellBase = Math.max(0, Math.floor(Number(e.sellPrice) || 0))
      var buyMin = -1
      var sellMax = 0
      var bad = false
      // 시세가 붙을 수 있는 모든 비율(50~200%)에서 그 품목 자체의 역전을 본다
      for (var r = RATE_MIN; r <= RATE_MAX; r++) {
        var buyEff = appliedPrice(buyBase, r)
        var sellEff = Math.floor(appliedPrice(sellBase, r) * SELL_BONUS_MAX)
        if (buyEff > 0 && (buyMin < 0 || buyEff < buyMin)) buyMin = buyEff
        if (sellEff > sellMax) sellMax = sellEff
        if (buyEff > 0 && sellEff > buyEff && !bad) {
          bad = true
          out.push(id + ' 같은 품목 안에서 매입가 > 판매가 (시세 ' + r + '%: ' + sellEff + '/' + buyEff + ')')
        }
      }
      if (!byItem[id]) byItem[id] = { buyMin: -1, sellMax: 0, rows: 0 }
      var rec = byItem[id]
      rec.rows++
      if (buyMin >= 0 && (rec.buyMin < 0 || buyMin < rec.buyMin)) rec.buyMin = buyMin
      if (sellMax > rec.sellMax) rec.sellMax = sellMax
    }
    // 같은 itemId 가 두 줄 이상일 때: 싼 줄에서 사서 비싼 줄에 팔면 돈이 늘어난다
    for (var k in byItem) {
      var rc = byItem[k]
      if (rc.rows > 1 && rc.buyMin >= 0 && rc.sellMax > rc.buyMin) {
        out.push(k + ' 같은 품목 ' + rc.rows + '줄: 최고 매입 ' + rc.sellMax + ' > 최저 구매 ' + rc.buyMin)
      }
    }
    // 1:N 분해 차익 — 기준가(100%) + 숙련 보너스 최대치에서도 본전을 넘지 않아야 한다
    //   (1개를 사는 값과 N개를 파는 값을 같은 기준가로 비교한다)
    for (var s = 0; s < SPLIT_RECIPES.length; s++) {
      var inId = String(SPLIT_RECIPES[s][0])
      var outId = String(SPLIT_RECIPES[s][1])
      var cnt = Math.max(1, Math.floor(Number(SPLIT_RECIPES[s][2]) || 1))
      if (!byItem[inId] || !byItem[outId]) continue
      var buyIn = 0
      var sellUnit = 0
      for (var t = 0; t < list.length; t++) {
        var it = String(list[t].itemId)
        if (it === inId) {
          var bv = appliedPrice(Math.max(0, Math.floor(Number(list[t].buyPrice) || 0)), 100)
          if (buyIn === 0 || (bv > 0 && bv < buyIn)) buyIn = bv
        } else if (it === outId) {
          var sv = appliedPrice(Math.max(0, Math.floor(Number(list[t].sellPrice) || 0)), 100)
          if (sv > sellUnit) sellUnit = sv
        }
      }
      if (buyIn <= 0) continue
      var gain = Math.floor(sellUnit * cnt * SELL_BONUS_MAX)
      if (gain > buyIn) {
        out.push(inId + '(' + buyIn + ') → ' + outId + ' x' + cnt + ' 매입 ' + gain + ' — 1:N 차익')
      }
    }
    // v16 — 가공(제작) 차익: 재료를 상점에서 사서 만들어 되팔면 손해거나 본전이어야 한다
    //   (밀 3 → 빵: 3 × 6 = 18원, 빵 매입 16원 → 2원 손해)
    for (var c = 0; c < CRAFT_RECIPES.length; c++) {
      var outItemId = String(CRAFT_RECIPES[c][0])
      var ins = CRAFT_RECIPES[c][1]
      if (!byItem[outItemId]) continue
      var cost = 0
      var missingIn = false
      for (var ci = 0; ci < ins.length; ci++) {
        var inItemId = String(ins[ci][0])
        var inQty = Math.max(1, Math.floor(Number(ins[ci][1]) || 1))
        if (!byItem[inItemId]) { missingIn = true; break }
        var cheap = -1
        for (var ct = 0; ct < list.length; ct++) {
          if (String(list[ct].itemId) !== inItemId) continue
          var cbv = appliedPrice(Math.max(0, Math.floor(Number(list[ct].buyPrice) || 0)), 100)
          if (cbv > 0 && (cheap < 0 || cbv < cheap)) cheap = cbv
        }
        if (cheap <= 0) { missingIn = true; break }
        cost += cheap * inQty
      }
      // 재료를 상점에서 살 수 없으면(매입 불가) 가공 차익이 생길 수 없다
      if (missingIn || cost <= 0) continue
      var outSell = 0
      for (var ot = 0; ot < list.length; ot++) {
        if (String(list[ot].itemId) !== outItemId) continue
        var osv = appliedPrice(Math.max(0, Math.floor(Number(list[ot].sellPrice) || 0)), 100)
        if (osv > outSell) outSell = osv
      }
      var outGain = Math.floor(outSell * SELL_BONUS_MAX)
      if (outGain >= cost) {
        out.push('재료 구매 ' + cost + ' → ' + outItemId + ' 매입 ' + outGain + ' — 가공 차익')
      }
    }
    return out
  }

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Shop] ' + label + ': ' + e) }
    return undefined
  }

  // NBT StringTag 따옴표 문제 없이 안전하게 문자열/숫자 읽기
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

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) {
        return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // 클라이언트가 보낸 값에 그 키가 실제로 들어 있는지 (빈 문자열과 "안 보냄" 을 구별)
  function hasKey(data, key) {
    if (!data) return false
    try {
      if (typeof data.contains === 'function') return Boolean(data.contains(key))
    } catch (e) {}
    try { return data[key] !== undefined && data[key] !== null } catch (e2) {}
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

  // ── 텍스트 필드 이스케이프 ────────────────────────────────
  // shopText 는 '|' 와 '\n' 으로 필드를 나누므로, 컴포넌트 문자열에 그 글자가 들어가도
  // 파싱이 깨지지 않게 ASCII 안전 형태로 바꾼다 (역변환 가능).
  function escapeField(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      var c = s.charCodeAt(i)
      if (ch === '%') out += '%25'
      else if (ch === '|') out += '%7C'
      else if (ch === '\n') out += '%0A'
      else if (ch === '\r') out += '%0D'
      else if (c < 32 || c > 126) {
        var h = c.toString(16)
        while (h.length < 4) h = '0' + h
        out += '%u' + h
      } else {
        out += ch
      }
    }
    return out
  }

  // ── 인챈트·커스텀 데이터(1.21.1 data components) ──────────
  function readComponents(stack) {
    if (!stack) return ''
    var s = ''
    try {
      var v = stack.componentString
      if (typeof v === 'function') {
        try { v = stack.componentString() } catch (e2) { v = null }
      }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') s = compsFromItemString(stack)
    if (!s || s === '[]') return ''
    return s
  }

  function bracketPart(t) {
    var s = String(t === undefined || t === null ? '' : t)
    var idx = s.indexOf('[')
    if (idx <= 0) return ''
    if (s.charAt(s.length - 1) !== ']') return ''
    if (s.substring(0, idx).indexOf(':') < 0) return ''
    return s.substring(idx)
  }

  function compsFromItemString(stack) {
    var t = ''
    try { t = String(stack.toItemString()) } catch (e) { t = '' }
    var part = bracketPart(t)
    if (part) return part
    try { part = bracketPart(String(stack)) } catch (e2) { part = '' }
    return part
  }

  // 대괄호/중괄호/따옴표 안쪽을 건너뛰고 최상위 구분자로만 나눈다.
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

  // 컴포넌트 문자열의 순서 차이를 없앤 비교용 키
  function compsKey(comps) {
    var s = String(comps === undefined || comps === null ? '' : comps)
    if (!s || s === '[]') return ''
    if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') s = s.substring(1, s.length - 1)
    var parts = splitTopLevel(s, ',')
    var norm = []
    for (var i = 0; i < parts.length; i++) {
      var t = String(parts[i]).trim()
      if (t) norm.push(t)
    }
    norm.sort()
    return norm.join('\u00a7')
  }

  function sameItemEntry(stack, entry) {
    if (!stack || stack.isEmpty()) return false
    if (String(stack.id) !== String(entry.itemId)) return false
    var want = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
    // 컴포넌트가 없는 일반 상품은 예전처럼 아이템 ID 로만 비교한다.
    if (!want) return true
    return compsKey(readComponents(stack)) === compsKey(want)
  }

  function makeStack(itemId, count, componentsStr) {
    var id = String(itemId)
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var comps = String(componentsStr === undefined || componentsStr === null ? '' : componentsStr)
    var st = null
    if (comps && comps !== '[]') {
      try { st = Item.of(id + comps) } catch (e) { st = null }
      if (!st || st.isEmpty()) return null
    } else {
      try { st = Item.of(id) } catch (e2) { st = null }
    }
    if (st && !st.isEmpty()) {
      try { st.setCount(n) } catch (e3) {}
      return st
    }
    return null
  }

  function entryDisplayName(entry, stack) {
    var name = ''
    try {
      if (stack && !stack.isEmpty()) name = flattenStr(stack.getHoverName().getString())
    } catch (e) {}
    if (!name) name = String(entry.itemId)
    if (entry.componentsStr) name = name + ' ✦'
    return name
  }

  function isOp(p) { return p.hasPermissions(CONFIG.OP_LEVEL) }

  // ── 점검 모드 (/상점 점검 토글) ──────────────────────────────
  function isShopMaintenance(server) {
    try { return Boolean(server.persistentData.getBoolean(MAINTENANCE_KEY)) }
    catch (e) { return false }
  }
  function setShopMaintenance(server, on) {
    server.persistentData.putBoolean(MAINTENANCE_KEY, Boolean(on))
    return Boolean(on)
  }
  // 점검 중이고 비OP면 채팅 안내 후 true (호출측은 즉시 return). OP는 점검 중에도 이용 가능.
  function blockIfMaintenance(server, p) {
    if (!isShopMaintenance(server) || isOp(p)) return false
    njTell(p, '[상점] 현재 점검 중입니다. 잠시 후 다시 이용해 주세요.')
    return true
  }

  function pad2(n) {
    var v = Math.floor(Number(n) || 0)
    return v < 10 ? ('0' + v) : String(v)
  }

  // MM-DD HH:mm:ss (서버 로컬 시각)
  function nowStamp() {
    try {
      var d = new Date()
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
    } catch (e) {
      return '--:--:--'
    }
  }

  function playerName(p) {
    try { if (p.username) return String(p.username) } catch (e) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return '?'
  }

  // ── v7: 시세·배지 정규화 ─────────────────────────────────
  function clampRate(raw) {
    var n = Math.round(Number(raw))
    if (isNaN(n)) return 100
    if (n < RATE_MIN) n = RATE_MIN
    if (n > RATE_MAX) n = RATE_MAX
    return n
  }

  function normalizeDynamic(raw) {
    return Math.floor(Number(raw)) === 1 ? 1 : 0
  }

  // v9: 지난 1시간 거래량은 음수·거대값이 되지 않게 자른다
  function clampVolume(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (isNaN(n) || n < 0) return 0
    if (n > MARKET_MAX_VOLUME) return MARKET_MAX_VOLUME
    return n
  }

  function normalizeBadge(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).toLowerCase()
    if (s === 'hot' || s === '인기') return 'hot'
    if (s === 'pick' || s === '추천') return 'pick'
    return ''
  }

  function badgeLabel(badge) {
    if (badge === 'hot') return '인기'
    if (badge === 'pick') return '추천'
    return ''
  }

  // 실제 적용 가격: buyPrice > 0 ? max(1, round(buyPrice * priceRate / 100)) : 0
  function appliedPrice(raw, rate) {
    var p = Math.floor(Number(raw) || 0)
    if (p <= 0) return 0
    return Math.max(1, Math.round(p * clampRate(rate) / 100))
  }

  // ── 즐겨찾기: 플레이어 persistentData 에 줄바꿈으로 구분해 저장 ──
  function getFavs(p) {
    var out = []
    try {
      var data = p.persistentData
      if (!data) return out
      var raw = nbtStr(data, 'shop_favs')
      if (!raw) return out
      var parts = raw.split('\n')
      for (var i = 0; i < parts.length; i++) {
        var s = String(parts[i]).trim()
        if (!s) continue
        var dup = false
        for (var j = 0; j < out.length; j++) {
          if (out[j] === s) { dup = true; break }
        }
        if (!dup) out.push(s)
      }
    } catch (e) {
      console.error('[Shop] fav 읽기 실패: ' + e)
    }
    return out
  }

  function saveFavs(p, list) {
    try {
      p.persistentData.putString('shop_favs', list.join('\n'))
    } catch (e) {
      console.error('[Shop] fav 저장 실패: ' + e)
    }
  }

  // ── v11: 장바구니 서버 저장 — 플레이어 persistentData 에 "상품ID:수량" 줄로 보관 ──
  function getCartRaw(p) {
    try {
      if (!p || !p.persistentData) return ''
      return String(nbtStr(p.persistentData, CART_KEY) || '')
    } catch (e) {
      console.error('[Shop] 장바구니 읽기 실패: ' + e)
      return ''
    }
  }

  function encodeCartLines(lines) {
    var out = []
    for (var i = 0; i < lines.length; i++) {
      out.push(String(lines[i].id) + ':' + Math.floor(Number(lines[i].qty) || 1))
    }
    return out.join('\n')
  }

  // 저장 직전 한 번 더 거른다: 상품 ID 에 ':' 가 섮여 들어가면 다시 읽을 때 깨지므로 버린다
  function cleanCartLines(lines) {
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var id = String(lines[i].id === undefined || lines[i].id === null ? '' : lines[i].id)
      if (!id || id.length > 48 || id.indexOf(':') >= 0) continue
      out.push({ id: id, qty: lines[i].qty })
    }
    return out
  }

  // 저장된 장바구니를 읽어 정규화한 텍스트로 돌려준다 (깨진 값·너무 긴 값은 잘라 낸다)
  function getCartText(p) {
    var raw = getCartRaw(p)
    if (!raw) return ''
    if (raw.length > CART_TEXT_MAX) raw = raw.substring(0, CART_TEXT_MAX)
    return encodeCartLines(cleanCartLines(parseCartText(raw)))
  }

  function saveCartText(p, text) {
    try {
      if (!p || !p.persistentData) return
      p.persistentData.putString(CART_KEY, String(text === undefined || text === null ? '' : text))
    } catch (e) {
      console.error('[Shop] 장바구니 저장 실패: ' + e)
    }
  }

  // ── 거래 기록: server persistentData 에 최신순 최대 100건 ──
  function pushLog(server, p, action, itemId, label, totalCount, amount) {
    try {
      var root = server.persistentData
      var list = new McListTag()
      var t = new McCompoundTag()
      t.putString('time', nowStamp())
      t.putString('player', playerName(p))
      t.putString('action', String(action))
      t.putString('itemId', String(itemId))
      t.putInt('totalCount', Math.max(0, Math.floor(Number(totalCount) || 0)))
      t.putLong('amount', Math.max(0, Math.floor(Number(amount) || 0)))
      t.putString('label', flattenStr(label || ''))
      list.add(t)
      if (root.contains('shop_logs')) {
        var old = root.getList('shop_logs', 10)
        for (var i = 0; i < old.size() && list.size() < MAX_LOGS; i++) {
          var o = old.getCompound(i)
          var c = new McCompoundTag()
          c.putString('time', nbtStr(o, 'time'))
          c.putString('player', nbtStr(o, 'player'))
          c.putString('action', nbtStr(o, 'action'))
          c.putString('itemId', nbtStr(o, 'itemId'))
          c.putInt('totalCount', Number(o.getInt('totalCount')))
          c.putLong('amount', Number(o.getLong('amount')))
          c.putString('label', nbtStr(o, 'label'))
          list.add(c)
        }
      }
      root.put('shop_logs', list)
    } catch (e) {
      console.error('[Shop] 거래 기록 실패: ' + e)
    }
  }

  // onlyPlayer 를 주면 그 이름의 기록만 남긴다 (일반 유저용)
  function encodeLogsText(server, onlyPlayer) {
    var lines = []
    var only = String(onlyPlayer === undefined || onlyPlayer === null ? '' : onlyPlayer)
    try {
      var root = server.persistentData
      if (!root.contains('shop_logs')) return ''
      var list = root.getList('shop_logs', 10)
      for (var i = 0; i < list.size(); i++) {
        var t = list.getCompound(i)
        var who = nbtStr(t, 'player')
        if (only && who !== only) continue
        lines.push([
          nbtStr(t, 'time'),
          who,
          nbtStr(t, 'action'),
          nbtStr(t, 'itemId'),
          String(Math.floor(Number(t.getInt('totalCount')))),
          String(Math.floor(Number(t.getLong('amount')))),
          escapeField(nbtStr(t, 'label'))
        ].join('|'))
      }
    } catch (e) {
      console.error('[Shop] 거래 기록 읽기 실패: ' + e)
    }
    return lines.join('\n')
  }

  function idNum(id) {
    var s = String(id || '')
    if (s.length < 2 || s.charAt(0) !== 's') return 0
    var n = Number(s.substring(1))
    if (isNaN(n)) return 0
    return Math.floor(n)
  }

  function nextId(server, list) {
    var root = server.persistentData
    var n = root.contains('shop_next_id') ? Number(root.getInt('shop_next_id')) : 0
    var used = {}
    for (var i = 0; i < list.length; i++) {
      var sid = String(list[i].id)
      used[sid] = true
      var k = idNum(sid)
      if (k > n) n = k
    }
    var id = ''
    while (true) {
      n = n + 1
      id = 's' + n
      if (!used[id]) break
    }
    root.putInt('shop_next_id', n)
    return id
  }

  // ── v10 은행: 클래스 로드 ────────────────────────────────────────
  function njInit() {
    if (NJ.tried) return
    NJ.tried = true
    var req = []   // 없으면 동작 불가
    var opt = []   // 없어도 다른 경로로 시도 가능
    NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics', req)
    NJ.bankType = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type', req)
    NJ.reasonHolder = njLoad('dev.ithundxr.createnumismatics.content.backend.ReasonHolder', opt)
    NJ.bankSavedData = njLoad('dev.ithundxr.createnumismatics.content.backend.BankSavedData', opt)
    NJ.coin = njLoad('dev.ithundxr.createnumismatics.content.backend.Coin', opt)
    NJ.uuidClass = njLoad('java.util.UUID', opt)
    NJ.classClass = njLoad('java.lang.Class', opt)
    NJ.bank = njReadBank(req)
    NJ.error = req.concat(opt).join(' / ')
    if (req.length > 0 || !NJ.bank) {
      console.error('[Shop] Create: Numismatics 연동 준비 실패 → ' + NJ.error)
    } else {
      console.info('[Shop] Create: Numismatics 연동 준비 완료 (BANK=ok' + (opt.length ? ', 선택 클래스 없음: ' + opt.join(' / ') : '') + ')')
    }
  }

  function njLoad(name, errs) {
    try {
      var c = Java.loadClass(name)
      if (c) return c
      errs.push(name + '=null')
    } catch (e) {
      errs.push(name + ' → ' + e)
    }
    return null
  }

  // Numismatics.BANK 를 정적 필드로 먼저, 안 되면 java.lang.Class 리플렉션으로 읽는다.
  function njReadBank(errs) {
    var bank = null
    if (NJ.numismatics) {
      try {
        bank = NJ.numismatics.BANK
      } catch (e) {
        errs.push('Numismatics.BANK → ' + e)
      }
    }
    if (!bank && NJ.classClass) {
      try {
        var cls = NJ.classClass.forName('dev.ithundxr.createnumismatics.Numismatics')
        bank = cls.getField('BANK').get(null)
        if (!bank) errs.push('Numismatics.BANK(리플렉션)=null')
      } catch (e2) {
        errs.push('Numismatics.BANK(리플렉션) → ' + e2)
      }
    }
    if (!bank && !errs.length) errs.push('Numismatics.BANK=null')
    return bank || null
  }

  // 처음에 BANK 를 못 읽었어도, 게임이 돌아간 뒤에는 읽힐 수 있으므로 사용할 때마다 한 번씩 다시 본다.
  function njRefreshBank() {
    if (NJ.bank) return NJ.bank
    njRetryClasses()
    var errs = []
    var bank = njReadBank(errs)
    if (bank) {
      NJ.bank = bank
      NJ.error = ''
      console.info('[Shop] Numismatics.BANK 를 다시 읽는 데 성공했습니다.')
    }
    return NJ.bank
  }

  // 스크립트 로드 시점에 모드 클래스가 아직 준비되지 않아 실패했을 수 있으므로 다시 시도한다
  function njRetryClasses() {
    if (NJ.numismatics && NJ.bankType) return
    var dummy = []
    if (!NJ.numismatics) {
      var n = njLoad('dev.ithundxr.createnumismatics.Numismatics', dummy)
      if (n) NJ.numismatics = n
    }
    if (!NJ.bankType) {
      var t = njLoad('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type', dummy)
      if (t) NJ.bankType = t
    }
  }

  function njWarn(key, text, always) {
    var now = 0
    try { now = Number(Date.now()) } catch (e) { now = 0 }
    var last = NJ.warned[key]
    if (!always && last && (now - last) < 300000) return
    NJ.warned[key] = now
    console.error(text)
  }

  function njDirty() {
    if (!NJ.bank) return
    try {
      NJ.bank.markBankDirty()
    } catch (e) {
      njWarn('dirty', '[Shop] markBankDirty 실패 → ' + e)
    }
  }

  // ── v10 은행: UUID / Map / 리플렉션 도우미 ───────────────────────
  function njUuidOf(player) {
    if (!player) return null
    var u = null
    try { u = player.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = player.uuid } catch (e2) { u = null } }
    if (u) return u
    var s = ''
    try {
      var raw = player.stringUuid
      s = (raw === undefined || raw === null) ? '' : String(raw)
    } catch (e3) { s = '' }
    if (s && NJ.uuidClass) {
      try { return NJ.uuidClass.fromString(s) } catch (e4) { return null }
    }
    return null
  }

  function njServerOf(player) {
    var s = null
    try { s = player.getServer() } catch (e1) { s = null }
    if (!s) { try { s = player.server } catch (e2) { s = null } }
    return s || null
  }

  function njMapOf(bank) {
    if (!bank) return null
    try {
      var m = bank.accounts
      if (m) return m
    } catch (e) {}
    return null
  }

  function njMapSize(map) {
    if (!map) return -1
    try { return Number(map.size()) } catch (e) { return -1 }
  }

  function njMapGet(map, uuid) {
    if (!map || !uuid) return null
    try {
      var a = map.get(uuid)
      if (a) return a
    } catch (e) {}
    try {
      var key = String(uuid)
      if (key && key !== '[object Object]') {
        var b = map.get(key)
        if (b) return b
      }
    } catch (e2) {}
    return null
  }

  function njMethods(obj) {
    var out = []
    if (!obj) return out
    try {
      var ms = obj.getClass().getMethods()
      var n = Number(ms.length)
      for (var i = 0; i < n; i++) out.push(ms[i])
    } catch (e) {}
    return out
  }

  // 이름과 인자 개수가 같은 메서드를 전부 시도한다 (오버로드가 애매할 때의 마지막 수단)
  function njReflectAccount(bank, name, args, info) {
    if (!bank) return null
    var ms = njMethods(bank)
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i]
      var mname = ''
      try { mname = String(m.getName()) } catch (e0) { continue }
      if (mname !== name) continue
      var pc = -1
      try { pc = Number(m.getParameterCount()) } catch (e1) { continue }
      if (pc !== args.length) continue
      try {
        var r = null
        if (args.length === 1) r = m.invoke(bank, args[0])
        else if (args.length === 2) r = m.invoke(bank, args[0], args[1])
        else continue
        if (r) {
          info.steps.push(name + '(리플렉션)')
          return r
        }
      } catch (e2) {
        info.steps.push(name + '(리플렉션) → ' + e2)
      }
    }
    return null
  }

  function njCall(label, fn, info) {
    try {
      var r = fn()
      if (r) {
        info.steps.push(label)
        return r
      }
      info.steps.push(label + '=null')
    } catch (e) {
      info.steps.push(label + ' → ' + e)
    }
    return null
  }

  // BANK.accounts 에 없는 계좌를 저장 데이터에서 찾았을 때 맵에 등록해 모드와 같은 계좌를 보게 한다
  function njAdopt(uuid, acct, info) {
    try {
      var m = njMapOf(NJ.bank)
      if (!m) return
      if (!njMapGet(m, uuid)) {
        m.put(uuid, acct)
        njDirty()
        info.steps.push('계좌 등록')
      }
    } catch (e) {
      info.steps.push('계좌 등록 실패 → ' + e)
    }
  }

  // BANK.accounts 가 비어 있을 때 디스크(저장 데이터)에서 계좌를 찾는다
  function njSavedDataAccount(player, uuid, info) {
    if (!NJ.bankSavedData) return null
    var server = njServerOf(player)
    if (!server) {
      info.steps.push('server=null')
      return null
    }
    try {
      var sd = NJ.bankSavedData.load(server)
      if (!sd) {
        info.steps.push('저장 데이터=null')
        return null
      }
      var a = njMapGet(sd.getAccounts(), uuid)
      if (a) {
        info.steps.push('저장 데이터')
        njAdopt(uuid, a, info)
        return a
      }
      info.steps.push('저장 데이터에 없음')
    } catch (e) {
      info.steps.push('저장 데이터 → ' + e)
    }
    return null
  }

  // 월드 로드 이벤트를 놓쳐 BANK.accounts 가 비어 있는 경우 한 번 다시 읽게 한다
  function njReload(player, info) {
    if (!NJ.bank) return false
    var server = njServerOf(player)
    if (!server) return false
    try {
      var level = server.overworld()
      if (!level) return false
      NJ.bank.levelLoaded(level)
      info.steps.push('재로드')
      return true
    } catch (e) {
      info.steps.push('재로드 → ' + e)
      return false
    }
  }

  function njCreateAccount(uuid, info) {
    if (!NJ.bank) return null
    if (!NJ.bankType) {
      info.steps.push('Type=null')
      return null
    }
    var t = null
    try { t = NJ.bankType.PLAYER } catch (e1) { t = null }
    if (!t) {
      info.steps.push('Type.PLAYER=null')
      return null
    }
    try {
      var a = NJ.bank.getOrCreateAccount(uuid, t)
      if (a) {
        info.steps.push('계좌 새로 만듦')
        njDirty()
        return a
      }
      info.steps.push('getOrCreateAccount=null')
    } catch (e2) {
      info.steps.push('getOrCreateAccount → ' + e2)
    }
    return njReflectAccount(NJ.bank, 'getOrCreateAccount', [uuid, t], info)
  }

  // 계좌 하나를 찾아 온다. 성공한 계좌는 UUID 별로 기억한다.
  function njResolve(player) {
    njInit()
    if (!NJ.bank) njRefreshBank()
    var info = { bank: Boolean(NJ.bank), uuid: '', accounts: -1, steps: [], account: null }

    var uuid = njUuidOf(player)
    info.uuid = uuid ? String(uuid) : ''
    info.accounts = njMapSize(njMapOf(NJ.bank))

    if (!NJ.bank) {
      info.steps.push('BANK=null')
      return info
    }
    if (!uuid) {
      info.steps.push('UUID=null')
      return info
    }

    var cached = NJ.cache[info.uuid]
    if (cached) {
      info.account = cached
      info.steps.push('캐시')
      return info
    }

    var acct = njCall('getAccount(uuid)', function () { return NJ.bank.getAccount(uuid) }, info)
    if (!acct) acct = njCall('accounts.get(uuid)', function () { return njMapGet(njMapOf(NJ.bank), uuid) }, info)
    if (!acct) acct = njSavedDataAccount(player, uuid, info)

    if (!acct && info.accounts === 0) {
      if (njReload(player, info)) {
        info.accounts = njMapSize(njMapOf(NJ.bank))
        acct = njCall('getAccount(uuid)#재로드', function () { return NJ.bank.getAccount(uuid) }, info)
        if (!acct) acct = njSavedDataAccount(player, uuid, info)
      }
    }

    if (!acct) acct = njReflectAccount(NJ.bank, 'getAccount', [uuid], info)
    if (!acct) acct = njReflectAccount(NJ.bank, 'getAccount', [player], info)
    if (!acct) acct = njCreateAccount(uuid, info)

    if (acct) {
      info.account = acct
      NJ.cache[info.uuid] = acct
    }
    return info
  }

  function getBankAccount(player) {
    var info = njResolve(player)
    if (info.account) {
      if (!NJ.okLogged) {
        NJ.okLogged = true
        console.info('[Shop] Numismatics 계좌 연결됨 (경로: ' + info.steps.join(' > ') + ', 전체 계좌 ' + info.accounts + '개)')
      }
      return info.account
    }
    njWarn('bankfail', '[Shop] Numismatics 계좌를 찾지 못했습니다. (BANK=' + (info.bank ? 'ok' : 'null') +
      ', 전체 계좌=' + info.accounts + ', UUID=' + (info.uuid || '없음') + ', 경로: ' + info.steps.join(' > ') + ')')
    return null
  }

  function balanceOf(acct) {
    if (!acct) return 0
    try {
      var n = Number(acct.getBalance())
      if (!isNaN(n)) return n
    } catch (e) {
      njWarn('balance', '[Shop] 잔액 조회 실패 → ' + e)
    }
    return 0
  }

  function getBalance(player) {
    return balanceOf(getBankAccount(player))
  }

  // Numismatics 의 deposit/deduct 는 int 파라미터다. 그 범위를 넘는 금액은 나눠서 처리한다.
  var INT_MAX = 2147483647

  function njDepositOnce(acct, amount) {
    var errs = []
    try {
      acct.deposit(amount)
      return true
    } catch (e) {
      errs.push('deposit(int) → ' + e)
    }
    if (NJ.coin) {
      try {
        var spur = NJ.coin.SPUR
        if (spur) {
          acct.deposit(spur, amount)
          return true
        }
      } catch (e2) {
        errs.push('deposit(Coin,int) → ' + e2)
      }
    }
    njWarn('deperr', '[Shop] deposit 실패: ' + errs.join(' / '), true)
    return false
  }

  function depositMoney(player, amount) {
    var left = Math.floor(Number(amount) || 0)
    if (!(left > 0)) return true
    var acct = getBankAccount(player)
    if (!acct) return false
    var guard = 0
    while (left > 0 && guard < 1000) {
      var chunk = left > INT_MAX ? INT_MAX : left
      if (!njDepositOnce(acct, chunk)) return false
      left -= chunk
      guard++
    }
    njDirty()
    return left <= 0
  }

  // 버전별로 존재하는 deduct 모양이 다르다.
  //   Numismatics 1.1.x : boolean deduct(int, ReasonHolder) / deduct(int, boolean)
  //   Numismatics 1.0.x : boolean deduct(int)
  // 있는 것부터 차례로 시도하고, 호출이 실제로 먹힌 첫 결과를 쓴다 (이중 차감 방지).
  function deductMoney(player, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var acct = getBankAccount(player)
    if (!acct) return false
    if (balanceOf(acct) < amt) return false
    if (amt > INT_MAX) {
      njWarn('deductbig', '[Shop] 결제 금액이 int 범위를 넘습니다: ' + amt, true)
      return false
    }

    var holder = null
    var tries = []
    if (NJ.reasonHolder) {
      tries.push({ label: 'deduct(int, IGNORED)', fn: function () {
        holder = null
        return acct.deduct(amt, NJ.reasonHolder.IGNORED)
      } })
      tries.push({ label: 'deduct(int, new ReasonHolder)', fn: function () {
        var h = new NJ.reasonHolder()
        holder = h
        return acct.deduct(amt, h)
      } })
      tries.push({ label: 'deduct(int, false)', fn: function () {
        holder = null
        return acct.deduct(amt, false)
      } })
    }
    tries.push({ label: 'deduct(int)', fn: function () {
      holder = null
      return acct.deduct(amt)
    } })

    var lastErr = null
    for (var i = 0; i < tries.length; i++) {
      try {
        var res = tries[i].fn()
        if (res === true) {
          njDirty()
          return true
        }
        var why = ''
        try {
          if (holder && holder.hasMessage && holder.hasMessage()) why = String(holder.getMessage())
        } catch (e0) { why = '' }
        njWarn('deductfalse', '[Shop] deduct 실패(' + tries[i].label + ')' + (why ? ' 이유: ' + why : ''), true)
        return false
      } catch (e) {
        lastErr = e
      }
    }
    if (lastErr) njWarn('deducterr', '[Shop] deduct 실패 → ' + lastErr, true)
    return false
  }

  function rarityOfStack(stack) {
    try {
      var r = String(stack.getRarity().name()).toLowerCase()
      if (r === 'epic') return 'epic'
      if (r === 'rare') return 'rare'
      if (r === 'uncommon') return 'uncommon'
    } catch (e) {}
    return 'common'
  }

  function stackMax(st) {
    try {
      var n = Number(st.getMaxStackSize())
      if (!isNaN(n) && n >= 1) return Math.floor(n)
    } catch (e) {}
    return 64
  }

  function maxStackOf(entry) {
    try {
      var st = makeStack(entry.itemId, 1, entry.componentsStr)
      if (st && !st.isEmpty()) return stackMax(st)
    } catch (e) {}
    return 64
  }

  function clampQty(raw) {
    var q = Math.floor(Number(raw) || 0)
    if (!(q >= 1)) q = 1
    if (q > MAX_QTY) q = MAX_QTY
    return q
  }

  // v15 — 클라이언트가 보낸 수량을 엄격히 검사한다.
  //   1 이상 MAX_QTY 이하의 '정수'만 통과. 0·음수·소수·NaN·Infinity·숫자가 아닌 문자열은 0(거래 거부).
  //   (예전 clampQty 는 모두 1 로 바꿔 버려서 "0개 구매" 같은 요청이 1개로 실행될 수 있었다)
  function parseQty(raw) {
    var n = Number(raw)
    if (!isFinite(n)) return 0
    if (n !== Math.floor(n)) return 0
    if (n < 1 || n > MAX_QTY) return 0
    return n
  }

  // v15 — 같은 틱에 똑같은 거래 요청이 두 번 들어오면 한 번만 처리한다.
  //   (더블 클릭·패킷 중복으로 돈이 두 번 빠지거나 아이템이 두 번 지급되는 일 방지)
  var REQ_SEEN = {}
  var REQ_SEEN_COUNT = 0

  function dupRequest(server, p, channel, key) {
    var tick = 0
    try { tick = Math.floor(Number(server.tickCount)) } catch (e) { tick = 0 }
    if (!(tick > 0)) {
      try { tick = Math.floor(Date.now() / 50) } catch (e2) { tick = 0 }
    }
    var who = ''
    try { who = String(p.uuid || p.getUUID()) } catch (e3) { who = playerName(p) }
    var k = who + '\u0001' + String(channel) + '\u0001' + String(key)
    var prev = REQ_SEEN[k]
    REQ_SEEN[k] = tick
    REQ_SEEN_COUNT++
    if (REQ_SEEN_COUNT > 4000) {
      REQ_SEEN = {}
      REQ_SEEN_COUNT = 1
      REQ_SEEN[k] = tick
      return false
    }
    return prev === tick
  }

  // v15 — 아이템을 실제로 지급하고, 실제로 늘어난 개수를 돌려준다.
  //   Inventory.add 가 마지막 칸을 반만 채우고 false 를 돌려주면 예전 코드는 그만큼을 '안 준 것'으로
  //   착각해 되돌리지 않았고, 그 아이템이 그대로 남았다(공짜 지급). 이제 늘어난 개수를 직접 세어 돌려준다.
  function giveItems(player, entry, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (want <= 0) return 0
    var before = countItem(player, entry)
    var ms = maxStackOf(entry)
    var left = want
    var guard = 0
    while (left > 0 && guard < 1000) {
      guard++
      var chunk = Math.min(left, ms)
      var stack = makeStack(entry.itemId, chunk, entry.componentsStr)
      if (!stack || stack.isEmpty()) break
      var haveNow = countItem(player, entry)
      try { player.inventory.add(stack) } catch (eAdd) {}
      var got = Math.max(0, countItem(player, entry) - haveNow)
      if (got <= 0) break
      left -= got
    }
    return Math.max(0, Math.min(want, countItem(player, entry) - before))
  }

  // v15 — 인벤토리에서 실제로 빠진 개수만 돌려준다(클라이언트가 보낸 개수를 믿지 않는다)
  function takeItemsVerified(player, entry, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (want <= 0) return 0
    var before = countItem(player, entry)
    var took = takeItems(player, entry, want)
    var gone = Math.max(0, before - countItem(player, entry))
    return Math.min(want, Math.max(0, Math.min(took, gone)))
  }

  function countItem(player, entry) {
    var have = 0
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && sameItemEntry(st, entry)) have += Number(st.count)
    }
    return have
  }

  // v15 — 내용물(상자·가방)이 든 아이템인지. 팔면 안에 든 것까지 같이 사라지므로 판매를 막는다.
  function stackHasContents(stack) {
    if (!stack) return false
    var c = ''
    try { c = String(readComponents(stack)) } catch (e) { c = '' }
    if (!c) return false
    return c.indexOf('container=') >= 0 || c.indexOf('bundle_contents') >= 0 ||
      c.indexOf('"items"') >= 0 || c.indexOf('items=[') >= 0
  }

  // 인벤토리에 '내용물이 든' 같은 아이템이 하나라도 있으면 그 itemId 를 돌려준다 (없으면 '')
  function contentsStackName(player, entry) {
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && sameItemEntry(st, entry) && stackHasContents(st)) {
        return entryDisplayName(entry, st)
      }
    }
    return ''
  }

  function takeItems(player, entry, amount) {
    var left = Math.floor(Number(amount) || 0)
    var inv = player.inventory
    for (var i = 0; i < 36 && left > 0; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty() && sameItemEntry(st, entry)) {
        var take = Math.min(left, Number(st.count))
        st.shrink(take)
        left -= take
      }
    }
    return Math.floor(Number(amount) || 0) - left
  }

  function inventoryCapacity(player, entry, maxStack) {
    var cap = 0
    var ms = Math.max(1, Math.floor(Number(maxStack) || 64))
    var inv = player.inventory
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (!st || st.isEmpty()) {
        cap += ms
      } else if (sameItemEntry(st, entry)) {
        var c = Number(st.count)
        if (c < ms) cap += (ms - c)
      }
    }
    return cap
  }

  // ── v7(8번): 장바구니 전체가 인벤토리에 실제로 들어가는지 미리 계산 ──
  // 여러 상품이 빈 칸을 나눠 써야 하므로, 칸 상태를 복사해 하나씩 채워 본다.
  function simulateCartFit(player, plan) {
    var inv = player.inventory
    var slots = []
    for (var i = 0; i < 36; i++) {
      var st = inv.getItem(i)
      if (st && !st.isEmpty()) {
        slots.push({
          key: String(st.id) + '\u0001' + compsKey(readComponents(st)),
          count: Number(st.count),
          ms: stackMax(st)
        })
      } else {
        slots.push(null)
      }
    }

    for (var pi = 0; pi < plan.length; pi++) {
      var line = plan[pi]
      var key = String(line.entry.itemId) + '\u0001' + compsKey(line.entry.componentsStr)
      var left = line.items
      // 1) 같은 아이템이 덜 찬 칸부터
      for (var a = 0; a < slots.length && left > 0; a++) {
        var s = slots[a]
        if (!s || s.key !== key || s.count >= s.ms) continue
        var room = s.ms - s.count
        var put = Math.min(room, left)
        s.count += put
        left -= put
      }
      // 2) 빈 칸
      for (var b = 0; b < slots.length && left > 0; b++) {
        if (slots[b]) continue
        var put2 = Math.min(line.ms, left)
        slots[b] = { key: key, count: put2, ms: line.ms }
        left -= put2
      }
      if (left > 0) return false
    }
    return true
  }

  function ensureShopInit(server) {
    var root = server.persistentData
    if (root.getBoolean('shop_items_init')) return
    root.putBoolean('shop_items_init', true)
    saveShop(server, DEFAULT_SHOP)
  }

  function normalizeStock(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (isNaN(n)) return -1
    if (n < 0) return -1
    return n
  }

  function normalizeComps(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (!s || s === '[]') return ''
    return s
  }

  function normalizeCategory(cat, itemId) {
    var c = String(cat === undefined || cat === null ? '' : cat)
    if (c === 'helmet' || c === 'chest' || c === 'legs' || c === 'boots') return 'armor'
    if (c === 'consumable') return SHARED.classifyItemId(itemId)
    if (!c) return SHARED.classifyItemId(itemId)
    return c
  }

  // 저장된 상점 목록 읽기 (v11 본문 그대로 — 초기화·id 보정 포함)
  function readShop(server) {
    ensureShopInit(server)
    var root = server.persistentData
    if (!root.contains('shop_items')) return []
    var raw = root.getList('shop_items', 10)
    var out = []
    var maxNum = 0
    for (var i = 0; i < raw.size(); i++) {
      var t = raw.getCompound(i)
      var itemId = String(t.getString('itemId'))
      var cat = normalizeCategory(String(t.getString('category')), itemId)
      var stock = -1
      try {
        if (t.contains('stock')) stock = normalizeStock(t.getInt('stock'))
      } catch (e) {
        stock = -1
      }
      var comps = ''
      try {
        if (t.contains('componentsStr')) comps = normalizeComps(t.getString('componentsStr'))
      } catch (e2) {
        comps = ''
      }
      // v7: 예전 저장 데이터에는 없는 필드 → 기본값(0 / 100 / '')
      var dyn = 0
      try {
        if (t.contains('dynamic')) dyn = normalizeDynamic(t.getInt('dynamic'))
      } catch (e3) {
        dyn = 0
      }
      var rate = 100
      try {
        if (t.contains('priceRate')) rate = clampRate(t.getInt('priceRate'))
      } catch (e4) {
        rate = 100
      }
      var badge = ''
      try {
        if (t.contains('badge')) badge = normalizeBadge(t.getString('badge'))
      } catch (e5) {
        badge = ''
      }
      // v9: 예전 저장 데이터에는 없는 필드 → 0 (지난 1시간 거래량)
      var periodBuy = 0
      var periodSell = 0
      try {
        if (t.contains('periodBuy')) periodBuy = clampVolume(t.getInt('periodBuy'))
      } catch (e6) {
        periodBuy = 0
      }
      try {
        if (t.contains('periodSell')) periodSell = clampVolume(t.getInt('periodSell'))
      } catch (e7) {
        periodSell = 0
      }
      var readId = String(t.getString('id'))
      var num = idNum(readId)
      if (num > maxNum) maxNum = num
      out.push({
        id: readId,
        itemId: itemId,
        count: Number(t.getInt('count')),
        buyPrice: Number(t.getLong('buyPrice')),
        sellPrice: Number(t.getLong('sellPrice')),
        category: cat,
        rarity: String(t.getString('rarity')),
        stock: stock,
        componentsStr: comps,
        dynamic: dyn,
        priceRate: rate,
        badge: badge,
        periodBuy: periodBuy,
        periodSell: periodSell
      })
    }

    // id 가 비었거나 겹치는 예전 데이터는 새 id 로 고쳐서 저장한다 (수정/삭제가 엉뚱한 상품에 걸리지 않게)
    var seen = {}
    var repaired = false
    for (var j = 0; j < out.length; j++) {
      var cur = String(out[j].id)
      if (!cur || seen[cur]) {
        maxNum = maxNum + 1
        out[j].id = 's' + maxNum
        cur = out[j].id
        repaired = true
      }
      seen[cur] = true
    }
    if (repaired) {
      root.putInt('shop_next_id', maxNum)
      saveShop(server, out)
    }
    return out
  }

  // 대표 진입점 — v12 이관(없는 품목 보충)이 필요하면 한 번 하고 목록을 다시 읽는다
  function loadShop(server) {
    var list = readShop(server)
    var migrated = false
    try { migrated = ensureCatalog(server) } catch (eMig) {
      console.error('[Shop] v12 카탈로그 이관 실패: ' + eMig)
    }
    if (migrated) list = readShop(server)
    return list
  }

  function saveShop(server, list) {
    var arr = new McListTag()
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var t = new McCompoundTag()
      t.putString('id', String(s.id))
      t.putString('itemId', String(s.itemId))
      t.putInt('count', UNIT_COUNT)
      t.putLong('buyPrice', Math.max(0, Math.floor(Number(s.buyPrice) || 0)))
      t.putLong('sellPrice', Math.max(0, Math.floor(Number(s.sellPrice) || 0)))
      t.putString('category', String(s.category || SHARED.classifyItemId(s.itemId)))
      t.putString('rarity', String(s.rarity || 'common'))
      t.putInt('stock', normalizeStock(s.stock))
      t.putString('componentsStr', normalizeComps(s.componentsStr))
      t.putInt('dynamic', normalizeDynamic(s.dynamic))
      t.putInt('priceRate', clampRate(s.priceRate))
      t.putString('badge', normalizeBadge(s.badge))
      t.putInt('periodBuy', clampVolume(s.periodBuy))
      t.putInt('periodSell', clampVolume(s.periodSell))
      arr.add(t)
    }
    server.persistentData.put('shop_items', arr)
    // v9: 상점 목록을 한 번이라도 저장했으면 초기화가 끝난 것으로 본다
    //     (백업 복원 직후 loadShop 이 기본 상품으로 되돌려 버리는 일을 막는다)
    server.persistentData.putBoolean('shop_items_init', true)
  }

  // 줄: id|itemId|count|buyPrice|sellPrice|category|rarity|stock|components|dynamic|priceRate|badge
  function encodeShopText(list) {
    var lines = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      lines.push([
        s.id,
        s.itemId,
        s.count,
        s.buyPrice,
        s.sellPrice,
        s.category,
        s.rarity,
        normalizeStock(s.stock),
        escapeField(normalizeComps(s.componentsStr)),
        normalizeDynamic(s.dynamic),
        clampRate(s.priceRate),
        escapeField(normalizeBadge(s.badge))
      ].join('|'))
    }
    return lines.join('\n')
  }

  // 인벤토리 보유 수량을 "상품ID=개수" 줄로 만들어 클라이언트에 보낸다.
  function encodeInvCounts(player, shop) {
    var lines = []
    for (var i = 0; i < shop.length; i++) {
      var entry = shop[i]
      var c = countItem(player, entry)
      if (c > 0) lines.push(String(entry.id) + '=' + c)
    }
    // 예전 클라이언트 호환: 컴포넌트 없는 상품은 아이템 ID 키도 함께 보낸다
    var done = {}
    for (var j = 0; j < shop.length; j++) {
      var en = shop[j]
      if (en.componentsStr) continue
      var key = String(en.itemId)
      if (done[key]) continue
      done[key] = true
      lines.push(escapeField(key) + '=' + countItem(player, en))
    }
    return lines.join('\n')
  }

  function sendShopState(server, player, msg, clearCart) {
    var mainHand = player.mainHandItem
    var heldId = (mainHand && !mainHand.isEmpty()) ? String(mainHand.id) : ''
    var heldComps = ''
    var heldName = ''
    if (heldId) {
      heldComps = readComponents(mainHand)
      try { heldName = flattenStr(mainHand.getHoverName().getString()) } catch (e) { heldName = '' }
    }
    var op = isOp(player)
    var me = playerName(player)
    var shop = loadShop(server)
    var acct = getBankAccount(player)
    var bal = balanceOf(acct)
    var statusMsg = String(msg || '')
    if (!statusMsg && !acct) {
      statusMsg = 'Numismatics 은행 계좌를 확인하지 못했습니다. (/상점 진단 으로 원인 확인)'
    }
    // v12: 생활 숙련 배율이 100%가 아니면 창을 열었을 때 한 줄로 알려 준다
    if (!statusMsg) {
      var openPct = lifeSellPct(player)
      if (openPct !== 100) statusMsg = '생활 숙련 판매 ' + openPct + '% 가 적용됩니다. (숙련이 오를수록 매입가가 올라요)'
    }
    // v11: 저장된 장바구니 — 상점을 새로 열 때 클라이언트가 이 값으로 복원한다
    var cartText = getCartText(player)
    if (cartText !== getCartRaw(player)) saveCartText(player, cartText)
    player.sendData('shop:open', {
      balance: bal,
      isOp: op,
      selfName: escapeField(me),
      shopText: encodeShopText(shop),
      invCountsText: encodeInvCounts(player, shop),
      heldItemId: heldId,
      heldItemComponents: escapeField(heldComps),
      heldItemName: escapeField(heldName),
      favsText: getFavs(player).join('\n'),
      cartText: cartText,
      // 6번: OP 는 전체 기록, 일반 유저는 본인 기록만
      logsText: op ? encodeLogsText(server, '') : encodeLogsText(server, me),
      clearCart: Boolean(clearCart),
      statusMsg: statusMsg
    })
  }

  function findEntry(list, shopId) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === shopId) return list[i]
    }
    return null
  }

  // ── 12번: JSON 백업 파일 ─────────────────────────────────
  function jsonQuote(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var out = '\"'
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      var c = s.charCodeAt(i)
      if (ch === '\"') out += '\\\"'
      else if (ch === '\\') out += '\\\\'
      else if (ch === '\n') out += '\\n'
      else if (ch === '\r') out += '\\r'
      else if (ch === '\t') out += '\\t'
      else if (c < 32) {
        var h = c.toString(16)
        while (h.length < 4) h = '0' + h
        out += '\\u' + h
      } else out += ch
    }
    return out + '\"'
  }

  function jsonInt(raw) {
    var n = Math.floor(Number(raw) || 0)
    if (isNaN(n)) n = 0
    return String(n)
  }

  function buildBackupJson(list) {
    var rows = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var fields = []
      fields.push('\"id\":' + jsonQuote(String(s.id)))
      fields.push('\"itemId\":' + jsonQuote(String(s.itemId)))
      fields.push('\"count\":' + jsonInt(Math.max(1, Number(s.count) || 1)))
      fields.push('\"buyPrice\":' + jsonInt(Math.max(0, Number(s.buyPrice) || 0)))
      fields.push('\"sellPrice\":' + jsonInt(Math.max(0, Number(s.sellPrice) || 0)))
      fields.push('\"category\":' + jsonQuote(String(s.category || '')))
      fields.push('\"rarity\":' + jsonQuote(String(s.rarity || 'common')))
      fields.push('\"stock\":' + jsonInt(normalizeStock(s.stock)))
      fields.push('\"components\":' + jsonQuote(normalizeComps(s.componentsStr)))
      fields.push('\"dynamic\":' + jsonInt(normalizeDynamic(s.dynamic)))
      fields.push('\"priceRate\":' + jsonInt(clampRate(s.priceRate)))
      fields.push('\"badge\":' + jsonQuote(normalizeBadge(s.badge)))
      fields.push('\"periodBuy\":' + jsonInt(clampVolume(s.periodBuy)))
      fields.push('\"periodSell\":' + jsonInt(clampVolume(s.periodSell)))
      rows.push('    {' + fields.join(', ') + '}')
    }
    return '{\n  \"version\": 1,\n  \"savedAt\": ' + jsonQuote(nowStamp()) + ',\n  \"items\": [\n' + rows.join(',\n') + (rows.length > 0 ? '\n' : '') + '  ]\n}\n'
  }

  // ── v13: 상점 카탈로그 내보내기 (OP) ─────────────────────
  //   지금 서버 persistentData 에 들어 있는 상점 목록을 그대로 JSON 한 장으로 떨군다.
  //   게임 안에서 고친 가격을 GitHub(kubejs/exported/shop_catalog_export.json)에 올려 공유하는 용도.
  //   칸 구성은 "상점 백업" 파일과 같아서, 이 파일을 config/kubejs_shop_backup.json 으로 복사하면
  //   [백업 복원]으로 그대로 되살릴 수도 있다 (unitBuy / unitSell / name 은 참고용).
  // 내보내기 파일의 시간은 연도까지 적는다 (GitHub 에 올리면 언제 값인지 보이게)
  function exportStamp() {
    try {
      var d = new Date()
      return String(d.getFullYear()) + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
        pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
    } catch (e) {
      return nowStamp()
    }
  }

  function exportNameOf(entry) {
    var name = ''
    try {
      var comps = String(entry.componentsStr === undefined || entry.componentsStr === null ? '' : entry.componentsStr)
      var st = makeStack(String(entry.itemId), 1, comps)
      if (st && !st.isEmpty()) name = flattenStr(st.getHoverName().getString())
    } catch (e) { name = '' }
    if (!name) name = String(entry.itemId)
    return name
  }

  function buildExportJson(list) {
    var rows = []
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var n = Math.max(1, Math.floor(Number(s.count) || 1))
      var buy = Math.max(0, Math.floor(Number(s.buyPrice) || 0))
      var sell = Math.max(0, Math.floor(Number(s.sellPrice) || 0))
      var fields = []
      fields.push('\"id\":' + jsonQuote(String(s.id)))
      fields.push('\"itemId\":' + jsonQuote(String(s.itemId)))
      fields.push('\"name\":' + jsonQuote(exportNameOf(s)))
      fields.push('\"count\":' + jsonInt(n))
      fields.push('\"buyPrice\":' + jsonInt(buy))
      fields.push('\"sellPrice\":' + jsonInt(sell))
      fields.push('\"unitBuy\":' + jsonInt(Math.round(buy / n)))
      fields.push('\"unitSell\":' + jsonInt(Math.round(sell / n)))
      fields.push('\"category\":' + jsonQuote(String(s.category || SHARED.classifyItemId(String(s.itemId)))))
      fields.push('\"rarity\":' + jsonQuote(String(s.rarity || 'common')))
      fields.push('\"stock\":' + jsonInt(normalizeStock(s.stock)))
      fields.push('\"components\":' + jsonQuote(normalizeComps(s.componentsStr)))
      fields.push('\"dynamic\":' + jsonInt(normalizeDynamic(s.dynamic)))
      fields.push('\"priceRate\":' + jsonInt(clampRate(s.priceRate)))
      fields.push('\"badge\":' + jsonQuote(normalizeBadge(s.badge)))
      rows.push('    {' + fields.join(', ') + '}')
    }
    return '{\n  \"version\": 2,\n  \"kind\": \"shop_catalog_export\",\n  \"exportedAt\": ' + jsonQuote(exportStamp()) +
      ',\n  \"catalogVersion\": ' + jsonInt(CATALOG_VERSION) +
      ',\n  \"count\": ' + jsonInt(list.length) +
      ',\n  \"items\": [\n' + rows.join(',\n') + (rows.length > 0 ? '\n' : '') + '  ]\n}\n'
  }

  // 아주 작은 JSON 파서 (quickjs/Rhino 어디서나 동작). 문자열·숫자·배열·객체만 다룬다.
  var JSON_TEXT = ''
  var JSON_POS = 0

  function jsonSkipWs() {
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { JSON_POS++; continue }
      break
    }
  }

  function jsonParseString() {
    JSON_POS++
    var out = ''
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === '\"') { JSON_POS++; return out }
      if (ch === '\\') {
        var n = JSON_TEXT.charAt(JSON_POS + 1)
        JSON_POS += 2
        if (n === 'n') out += '\n'
        else if (n === 't') out += '\t'
        else if (n === 'r') out += '\r'
        else if (n === 'b') out += '\b'
        else if (n === 'f') out += '\f'
        else if (n === 'u') {
          var hex = JSON_TEXT.substring(JSON_POS, JSON_POS + 4)
          JSON_POS += 4
          out += String.fromCharCode(parseInt(hex, 16))
        } else out += n
        continue
      }
      out += ch
      JSON_POS++
    }
    throw new Error('JSON 문자열이 닫히지 않았습니다.')
  }

  function jsonParseNumber() {
    var start = JSON_POS
    while (JSON_POS < JSON_TEXT.length) {
      var ch = JSON_TEXT.charAt(JSON_POS)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+' || ch === '.' || ch === 'e' || ch === 'E') {
        JSON_POS++
        continue
      }
      break
    }
    var raw = JSON_TEXT.substring(start, JSON_POS)
    var n = Number(raw)
    if (isNaN(n)) throw new Error('JSON 숫자가 이상합니다: ' + raw)
    return n
  }

  function jsonParseValue() {
    jsonSkipWs()
    var ch = JSON_TEXT.charAt(JSON_POS)
    if (ch === '{') return jsonParseObject()
    if (ch === '[') return jsonParseArray()
    if (ch === '\"') return jsonParseString()
    if (ch === 't' && JSON_TEXT.substring(JSON_POS, JSON_POS + 4) === 'true') { JSON_POS += 4; return true }
    if (ch === 'f' && JSON_TEXT.substring(JSON_POS, JSON_POS + 5) === 'false') { JSON_POS += 5; return false }
    if (ch === 'n' && JSON_TEXT.substring(JSON_POS, JSON_POS + 4) === 'null') { JSON_POS += 4; return null }
    if (ch === '' || ch === undefined) throw new Error('JSON 이 갑자기 끝났습니다.')
    return jsonParseNumber()
  }

  function jsonParseArray() {
    JSON_POS++
    var out = []
    jsonSkipWs()
    if (JSON_TEXT.charAt(JSON_POS) === ']') { JSON_POS++; return out }
    while (JSON_POS < JSON_TEXT.length) {
      out.push(jsonParseValue())
      jsonSkipWs()
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ',') { JSON_POS++; continue }
      if (ch === ']') { JSON_POS++; return out }
      throw new Error('JSON 배열 구분자가 이상합니다: ' + ch)
    }
    throw new Error('JSON 배열이 닫히지 않았습니다.')
  }

  function jsonParseObject() {
    JSON_POS++
    var out = {}
    jsonSkipWs()
    if (JSON_TEXT.charAt(JSON_POS) === '}') { JSON_POS++; return out }
    while (JSON_POS < JSON_TEXT.length) {
      jsonSkipWs()
      if (JSON_TEXT.charAt(JSON_POS) !== '\"') throw new Error('JSON 키가 문자열이 아닙니다.')
      var key = jsonParseString()
      jsonSkipWs()
      if (JSON_TEXT.charAt(JSON_POS) !== ':') throw new Error('JSON 에 ":" 가 없습니다.')
      JSON_POS++
      out[key] = jsonParseValue()
      jsonSkipWs()
      var ch = JSON_TEXT.charAt(JSON_POS)
      if (ch === ',') { JSON_POS++; continue }
      if (ch === '}') { JSON_POS++; return out }
      throw new Error('JSON 객체 구분자가 이상합니다: ' + ch)
    }
    throw new Error('JSON 객체가 닫히지 않았습니다.')
  }

  function jsonParse(text) {
    JSON_TEXT = String(text === undefined || text === null ? '' : text)
    JSON_POS = 0
    return jsonParseValue()
  }

  function writeTextFile(path, text) {
    // 1) KubeJS JsonIO.write 우선
    var viaJsonIO = safe('backup.jsonio', () => {
      if (typeof JsonIO === 'undefined' || !JsonIO || typeof JsonIO.write !== 'function') return false
      if (!GsonJsonParser) return false
      var el = GsonJsonParser.parseString(String(text))
      if (!el) return false
      JsonIO.write(path, el)
      return true
    })
    if (viaJsonIO === true) return true

    if (!FilesApi || !PathsApi) return false

    // 2) java.nio.file.Files (UTF-8)
    var viaFiles = safe('backup.files.write', () => {
      var p = PathsApi.get(path)
      var dir = p.getParent()
      if (dir) FilesApi.createDirectories(dir)
      FilesApi.writeString(p, String(text), CharsetsApi.UTF_8)
      return true
    })
    if (viaFiles === true) return true

    // 3) 옛 자바 호환 (writeString 이 없을 때)
    var viaBytes = safe('backup.files.writeBytes', () => {
      var p2 = PathsApi.get(path)
      var dir2 = p2.getParent()
      if (dir2) FilesApi.createDirectories(dir2)
      FilesApi.write(p2, String(text).getBytes('UTF-8'))
      return true
    })
    if (viaBytes === true) return true
    return false
  }

  function readTextFile(path) {
    // 1) KubeJS JsonIO.read 우선 (JsonObject → 문자열)
    var viaJsonIO = safe('backup.jsonio.read', () => {
      if (typeof JsonIO === 'undefined' || !JsonIO || typeof JsonIO.read !== 'function') return ''
      var obj = JsonIO.read(path)
      if (!obj) return ''
      return String(obj.toString ? obj.toString() : obj)
    })
    if (viaJsonIO) return String(viaJsonIO)

    if (!FilesApi || !PathsApi) return ''

    // 2) java.nio.file.Files (UTF-8)
    var viaFiles = safe('backup.files.read', () => {
      var p = PathsApi.get(path)
      if (!FilesApi.exists(p)) return ''
      return String(FilesApi.readString(p, CharsetsApi.UTF_8))
    })
    if (viaFiles) return String(viaFiles)

    // 3) 옛 자바 호환
    var viaBytes = safe('backup.files.readBytes', () => {
      var p2 = PathsApi.get(path)
      if (!FilesApi.exists(p2)) return ''
      var bytes = FilesApi.readAllBytes(p2)
      var out = ''
      for (var i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i])
      return out
    })
    if (viaBytes) return String(viaBytes)
    return ''
  }

  function itemFromBackup(raw, fallbackId) {
    if (!raw) return null
    var itemId = String(raw.itemId === undefined || raw.itemId === null ? '' : raw.itemId).trim()
    if (!itemId) return null
    if (itemId.indexOf(':') < 0) itemId = 'minecraft:' + itemId
    // v16: 날고기·날생선은 복원하지 않는다 (예전 백업 파일을 그대로 되살려도 상점에 다시 들어오지 않게)
    if (REMOVED_RAW_MEAT[itemId]) return null
    var comps = normalizeComps(raw.components)
    var count = Math.max(1, Math.min(64, Math.floor(Number(raw.count) || 1)))
    var st = null
    try { st = makeStack(itemId, count, comps) } catch (e) { st = null }
    if (!st || st.isEmpty()) return null
    var stored = readComponents(st)
    var cat = String(raw.category === undefined || raw.category === null ? '' : raw.category)
    var one = {
      id: String(raw.id === undefined || raw.id === null ? fallbackId : raw.id),
      itemId: itemId,
      count: count,
      buyPrice: Math.max(0, Math.floor(Number(raw.buyPrice) || 0)),
      sellPrice: Math.max(0, Math.floor(Number(raw.sellPrice) || 0)),
      category: (cat && cat !== 'auto' && cat !== 'all') ? normalizeCategory(cat, itemId) : SHARED.classifyItemId(itemId),
      rarity: String(raw.rarity || '').trim() || rarityOfStack(st),
      stock: normalizeStock(Number(raw.stock === undefined || raw.stock === null ? -1 : raw.stock)),
      componentsStr: stored,
      dynamic: normalizeDynamic(raw.dynamic),
      priceRate: clampRate(raw.priceRate),
      badge: normalizeBadge(raw.badge),
      periodBuy: clampVolume(raw.periodBuy),
      periodSell: clampVolume(raw.periodSell)
    }
    // v15: 옛 백업(count > 1)도 개당으로 환산해 복원한다
    toUnitEntry(one)
    // v16: 강화 재료 5종은 항상 '강화' 카테고리로 (예전 백업이 '기타'로 들고 있어도)
    if (ENHANCE_ITEM_IDS[itemId]) one.category = ENHANCE_CATEGORY
    // v16: 빵이 v15 값(30/60) 그대로인 백업이면 새 매입가(16)로 — 관리자 수정본은 그대로
    if (itemId === 'minecraft:bread') {
      var brow16 = catalogRowOf('minecraft:bread')
      if (brow16 && Math.floor(Number(one.sellPrice) || 0) === BREAD_REPRICE_PREV[0] &&
        Math.floor(Number(one.buyPrice) || 0) === BREAD_REPRICE_PREV[1]) {
        one.sellPrice = Math.max(0, Math.floor(Number(brow16[2]) || 0))
      }
    }
    return one
  }

  // ── v9: 1시간 자동 시세 변동 ────────────────────────────
  function marketNow() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function marketDrift() {
    var span = MARKET_DRIFT_PCT * 2 + 1
    return Math.floor(Math.random() * span) - MARKET_DRIFT_PCT
  }

  // 동적 상품 하나를 한 시간치 정산한다. 바뀐 폭(%)을 돌려준다.
  //   1) 지난 1시간 거래량(구매-판매 묶음)이 순매수면 상승, 순매도면 하락 압력
  //   2) 거래가 없어도 ±MARKET_DRIFT_PCT 만큼 자연 변동
  //   3) 100%(기본가) 쪽으로 편차의 일부만큼 완만히 회귀
  //   4) 결과는 50~200% 로 자르고, 거래량은 0으로 되돌린다
  function settleMarketHour(entry) {
    var before = clampRate(entry.priceRate)
    var net = clampVolume(entry.periodBuy) - clampVolume(entry.periodSell)
    var flow = 0
    if (net > 0) flow = Math.min(MARKET_VOLUME_CAP, net * MARKET_VOLUME_STEP)
    else if (net < 0) flow = Math.max(-MARKET_VOLUME_CAP, net * MARKET_VOLUME_STEP)

    var pull = 0
    var diff = before - 100
    if (diff !== 0) {
      var back = Math.round(Math.abs(diff) * MARKET_PULL_RATIO)
      if (back < 1) back = 1
      pull = diff > 0 ? -back : back
    }

    entry.priceRate = clampRate(before + flow + marketDrift() + pull)
    entry.periodBuy = 0
    entry.periodSell = 0
    return clampRate(entry.priceRate) - before
  }

  // 상점 화면을 열어 둔 클라이언트에게만 새 시세를 밀어 준다 (화면이 닫혀 있으면 클라이언트가 무시한다)
  function onlinePlayers(server) {
    var list = []
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) {
      try { src = server.playerList.players } catch (e2) { src = null }
    }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      }
    } catch (e3) {
      return []
    }
    return list
  }

  function pushMarketUpdate(server, shop) {
    var list = onlinePlayers(server)
    if (list.length < 1) return 0
    var text = encodeShopText(shop)
    var sent = 0
    for (var k = 0; k < list.length; k++) {
      var p = list[k]
      if (!p) continue
      try {
        p.sendData('shop:market_update', { shopText: text })
        sent++
      } catch (e3) {}
    }
    return sent
  }

  function runMarketTick(server) {
    var root = server.persistentData
    var now = marketNow()
    if (!(now > 0)) return
    var last = 0
    try {
      if (root.contains(MARKET_TICK_KEY)) last = Number(root.getLong(MARKET_TICK_KEY))
    } catch (e) {
      last = 0
    }
    // 첫 실행이거나 서버 시계가 뒤로 갔다면 지금을 기준점으로만 적어 둔다
    if (!(last > 0) || last > now) {
      root.putLong(MARKET_TICK_KEY, now)
      return
    }
    if (now - last < MARKET_INTERVAL_MS) return

    var shop = loadShop(server)
    var hasDynamic = false
    for (var d = 0; d < shop.length; d++) {
      if (normalizeDynamic(shop[d].dynamic) === 1) { hasDynamic = true; break }
    }
    root.putLong(MARKET_TICK_KEY, now)
    if (!hasDynamic) return

    // 서버가 오래 꺼져 있었으면 폭주하지 않게 최대 MARKET_MAX_CATCHUP 시간분만 정산한다
    var steps = Math.floor((now - last) / MARKET_INTERVAL_MS)
    if (steps > MARKET_MAX_CATCHUP) steps = MARKET_MAX_CATCHUP
    if (steps < 1) steps = 1

    var before = []
    for (var b = 0; b < shop.length; b++) before.push(clampRate(shop[b].priceRate))

    for (var h = 0; h < steps; h++) {
      for (var i = 0; i < shop.length; i++) {
        if (normalizeDynamic(shop[i].dynamic) !== 1) continue
        settleMarketHour(shop[i])
      }
    }

    var touched = 0
    for (var t = 0; t < shop.length; t++) {
      if (before[t] !== clampRate(shop[t].priceRate)) touched++
    }

    saveShop(server, shop)
    if (touched < 1) return
    pushMarketUpdate(server, shop)
    console.info('[Shop] 시세 자동 변동: ' + steps + '시간분 정산, ' + touched + '개 상품 갱신')
  }

  // 60초마다 시각만 확인하고, 1시간이 지났을 때만 실제로 정산한다 (매 tick 비용 없음)
  var marketTickCounter = 0
  ServerEvents.tick(event => {
    marketTickCounter = marketTickCounter + 1
    if (marketTickCounter % MARKET_CHECK_TICKS !== 0) return
    safe('market_tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) {
        try { server = Utils.getServer() } catch (e2) { server = null }
      }
      if (!server) return
      runMarketTick(server)
    })
  })

  // ── v10: /상점 진단 — 은행 연동 상태를 그대로 보여 준다 ──────────
  function njMark(v) { return v ? 'O' : 'X' }

  function njTell(p, s) {
    var text = String(s === undefined || s === null ? '' : s)
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') {
        p.tell(Text.of(text))
        return
      }
    } catch (e) {}
    try { p.tell(text) } catch (e2) {}
  }

  function njDiagnose(player) {
    njInit()
    var lines = []
    lines.push('[상점 진단]')
    lines.push('클래스: Numismatics=' + njMark(NJ.numismatics) + ' Type=' + njMark(NJ.bankType) +
      ' ReasonHolder=' + njMark(NJ.reasonHolder) + ' BankSavedData=' + njMark(NJ.bankSavedData) +
      ' Coin=' + njMark(NJ.coin))
    lines.push('BANK: ' + njMark(NJ.bank))
    lines.push('은행 전체 계좌 수: ' + njMapSize(njMapOf(NJ.bank)))
    var uuid = njUuidOf(player)
    lines.push('내 UUID: ' + (uuid ? String(uuid) : '없음'))
    NJ.cache = {}
    var info = njResolve(player)
    lines.push('조회 경로: ' + (info.steps.length > 0 ? info.steps.join(' > ') : '없음'))
    lines.push('내 계좌: ' + (info.account ? '찾음' : '없음'))
    if (info.account) lines.push('잔액: ' + SHARED.formatMoney(balanceOf(info.account)) + '원')
    if (NJ.error) lines.push('로드 오류: ' + NJ.error)
    return lines
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    event.register(
      Commands.literal('상점')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          if (blockIfMaintenance(ctx.source.server, p)) return 1
          sendShopState(ctx.source.server, p, '')
          return 1
        })
        .then(Commands.literal('점검')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (!isOp(p)) {
              njTell(p, '관리자(OP) 전용 명령입니다.')
              return 0
            }
            var server = ctx.source.server
            var on = setShopMaintenance(server, !isShopMaintenance(server))
            njTell(p, on
              ? '[상점] 점검 모드를 켰습니다. 일반 유저는 상점을 열거나 거래할 수 없습니다.'
              : '[상점] 점검 모드를 껐습니다. 상점을 다시 이용할 수 있습니다.')
            try { console.info('[Shop] 점검 모드 ' + (on ? 'ON' : 'OFF') + ' by ' + playerName(p)) } catch (e) {}
            // 전원 공지 + 점검 시작 시 비OP의 열려 있는 상점 창 강제 종료
            try {
              var players = onlinePlayers(server)
              for (var i = 0; i < players.length; i++) {
                var q = players[i]
                if (q === p) continue
                njTell(q, on ? '[상점] 점검을 시작합니다. 상점이 닫힙니다.' : '[상점] 점검이 끝나 상점을 다시 이용할 수 있습니다.')
                if (on && !isOp(q)) {
                  try { q.sendData('shop:close', {}) } catch (e2) {}
                }
              }
            } catch (e3) {}
            return 1
          })
        )
        .then(Commands.literal('진단')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            var lines = njDiagnose(p)
            for (var i = 0; i < lines.length; i++) njTell(p, lines[i])
            try { console.info('[Shop] 진단: ' + lines.join(' | ')) } catch (e) {}
            return 1
          })
        )
        .then(Commands.literal('내보내기')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (!isOp(p)) {
              njTell(p, '관리자(OP) 전용 명령입니다.')
              return 0
            }
            var server = ctx.source.server
            // 지금 저장된 상점 그대로(이관·보충 포함)를 내보낸다
            var shop = loadShop(server)
            var text = buildExportJson(shop)
            if (!writeTextFile(CONFIG.EXPORT_PATH, text)) {
              njTell(p, '[상점] 내보내기 실패 — 파일을 쓰지 못했습니다. (' + CONFIG.EXPORT_PATH + ')')
              try { console.error('[Shop] 카탈로그 내보내기 실패 → ' + CONFIG.EXPORT_PATH) } catch (e0) {}
              return 0
            }
            njTell(p, '[상점] 상점 ' + shop.length + '개 품목을 내보냈습니다.')
            njTell(p, '[상점] 파일: ' + CONFIG.EXPORT_PATH + ' (게임 폴더 기준)')
            try { console.info('[Shop] 카탈로그 내보내기 ' + shop.length + '개 → ' + CONFIG.EXPORT_PATH + ' by ' + playerName(p)) } catch (e1) {}
            return 1
          })
        )
    )
  })

  NetworkEvents.dataReceived('shop:refresh', event => safe('refresh', () => {
    if (blockIfMaintenance(event.server, event.player)) return
    // v15: 같은 틱에 새로고침이 여러 번 오면 한 번만 (화면 전체를 다시 보내는 비싼 요청)
    if (dupRequest(event.server, event.player, 'refresh', '')) return
    sendShopState(event.server, event.player, '')
  }))

  // ── 구매: id + qty(묶음 수) ───────────────────────────────
  NetworkEvents.dataReceived('shop:buy', event => safe('buy', () => {
    var p = event.player
    var server = event.server
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    var qty = parseQty(nbtNum(event.data, 'qty', 0))
    if (qty < 1) {
      sendShopState(server, p, '수량이 올바르지 않습니다. (1~999개)')
      return
    }
    if (dupRequest(server, p, 'buy', shopId + ':' + qty)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry || entry.buyPrice <= 0) {
      sendShopState(server, p, '구매할 수 없는 상품입니다.')
      return
    }
    if (entry.stock === 0) {
      sendShopState(server, p, '품절된 상품입니다.')
      return
    }
    if (entry.stock > 0 && entry.stock < qty) {
      sendShopState(server, p, '재고가 부족합니다. (남은 재고: ' + entry.stock + '개)')
      return
    }

    // v15: 개당 거래 — unit 은 1 (예전 묶음 값을 개당으로 환산해 두었으므로 항상 1)
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    var totalItems = unit * qty
    var unitPrice = appliedPrice(entry.buyPrice, entry.priceRate)
    var totalPrice = unitPrice * qty
    var rateBefore = clampRate(entry.priceRate)

    // 인챈트·커스텀 데이터가 있는 상품은 지급 전에 복원이 되는지 먼저 확인한다
    var probe = makeStack(entry.itemId, 1, entry.componentsStr)
    if (!probe || probe.isEmpty()) {
      sendShopState(server, p, '이 상품의 커스텀 데이터를 복원하지 못했습니다. (관리자에게 알려 주세요)')
      return
    }

    if (!getBankAccount(p)) {
      sendShopState(server, p, 'Numismatics 은행 계좌를 찾지 못했습니다. (/상점 진단 으로 원인 확인)')
      return
    }
    var bal = getBalance(p)
    if (bal < totalPrice) {
      sendShopState(server, p, '잔액이 부족합니다. (필요: ' + SHARED.formatMoney(totalPrice) + '원 / 보유: ' + SHARED.formatMoney(bal) + '원)')
      return
    }

    var ms = maxStackOf(entry)
    var cap = inventoryCapacity(p, entry, ms)
    if (cap < totalItems) {
      sendShopState(server, p, '인벤토리 공간이 부족합니다. (필요: ' + totalItems + '개)')
      return
    }

    if (!deductMoney(p, totalPrice)) {
      sendShopState(server, p, 'Numismatics 은행 결제에 실패했습니다.')
      return
    }

    var added = giveItems(p, entry, totalItems)

    if (added < totalItems) {
      // 실제로 받은 만큼만 돌려놓고 전액 환불 (반만 들어간 아이템도 남기지 않는다)
      if (added > 0) takeItemsVerified(p, entry, added)
      depositMoney(p, totalPrice)
      sendShopState(server, p, '인벤토리 공간이 부족하여 구매를 취소했습니다.')
      return
    }

    var changed = false
    if (entry.stock >= 0) {
      entry.stock = Math.max(0, entry.stock - qty)
      changed = true
    }
    // 5번: 변동 상품은 구매할수록 시세가 오르고, 그 거래량은 1시간 정산에 반영된다
    if (entry.dynamic === 1) {
      entry.priceRate = clampRate(rateBefore + RATE_STEP * qty)
      entry.periodBuy = clampVolume(entry.periodBuy + qty)
      changed = true
    }
    if (changed) saveShop(server, shop)

    pushLog(server, p, '구매', entry.itemId, entryDisplayName(entry, probe), totalItems, totalPrice)

    var rateNote = ''
    if (entry.dynamic === 1) {
      var d = entry.priceRate - rateBefore
      rateNote = ' [시세 ' + (d >= 0 ? '+' : '') + d + '% → ' + entry.priceRate + '%]'
    }
    sendShopState(server, p, '구매 완료! ' + entryDisplayName(entry, probe) + ' ' + qty + '개 (-' + SHARED.formatMoney(totalPrice) + '원)' + rateNote)
  }))

  // ══════════════════════════════════════════════════════════════
  // v12 — 생활 숙련 판매 보너스 (90% ~ 105%)
  //   평균 단계 1 → 90%, 10(절대장인) → 100%
  //   가장 높은 스킬이 10단계면 +5%p (최대 105%)
  //   global.LifeShared(Life_Shared_v1.js) 가 없거나 저장값이 깨졌으면 100% — 안전 폴백
  // ══════════════════════════════════════════════════════════════
  var LIFE_PCT_MIN = 90
  var LIFE_PCT_MAX = 105
  var LIFE_BEST_BONUS = 5
  var LIFE_SKILL_KEY = 'life_skills'

  function lifeSellPct(player) {
    var LS = null
    try { LS = global.LifeShared } catch (e0) { LS = null }
    if (!LS || typeof LS.parseSkills !== 'function' || !LS.SKILLS) return 100
    var text = ''
    try { text = nbtStr(player.persistentData, LIFE_SKILL_KEY) } catch (e1) { text = '' }
    if (!text) return 100
    var skills = null
    try { skills = LS.parseSkills(text) } catch (e2) { skills = null }
    if (!skills) return 100
    var list = LS.SKILLS
    var maxLv = Math.floor(Number(LS.MAX_LEVEL) || 10)
    if (maxLv < 2) maxLv = 10
    var sum = 0
    var cnt = 0
    var best = 1
    for (var i = 0; i < list.length; i++) {
      var cur = skills[list[i].id]
      var lv = 1
      try {
        if (LS.clampLevel) lv = Number(LS.clampLevel(cur ? cur.level : 1))
        else lv = Math.floor(Number(cur ? cur.level : 1) || 1)
      } catch (e3) { lv = 1 }
      if (!(lv >= 1)) lv = 1
      if (lv > maxLv) lv = maxLv
      sum += lv
      cnt++
      if (lv > best) best = lv
    }
    if (cnt <= 0) return 100
    var avg = sum / cnt
    var pct = LIFE_PCT_MIN + (avg - 1) * (100 - LIFE_PCT_MIN) / (maxLv - 1)
    if (best >= maxLv) pct += LIFE_BEST_BONUS
    pct = Math.floor(pct + 0.5)
    if (pct < LIFE_PCT_MIN) pct = LIFE_PCT_MIN
    if (pct > LIFE_PCT_MAX) pct = LIFE_PCT_MAX
    return pct
  }

  function runSell(p, server, shop, entry, qty, action) {
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    var totalItems = unit * qty
    var have = countItem(p, entry)
    if (have < totalItems) {
      var hint = entry.componentsStr ? ' (인챈트·커스텀 데이터가 똑같은 것만 팔 수 있습니다)' : ''
      sendShopState(server, p, '아이템이 부족합니다. (필요: ' + totalItems + '개 / 보유: ' + have + '개)' + hint)
      return
    }
    if (!getBankAccount(p)) {
      sendShopState(server, p, 'Numismatics 은행 계좌를 찾지 못했습니다. (/상점 진단 으로 원인 확인)')
      return
    }
    // v15: 내용물이 든 상자·가방은 팔지 않는다 (안에 든 것까지 사라지는 사고 방지)
    var filled = contentsStackName(p, entry)
    if (filled) {
      sendShopState(server, p, '내용물이 든 ' + filled + ' 은(는) 팔 수 없습니다. 안을 먼저 비워 주세요.')
      return
    }
    var unitPrice = appliedPrice(entry.sellPrice, entry.priceRate)
    // v12: 생활 숙련 판매 보너스 — 화면 가격에 배율을 곱해 실제 입금액을 정한다
    var lifePct = lifeSellPct(p)
    var rateBefore = clampRate(entry.priceRate)
    var income = Math.floor(unitPrice * qty * lifePct / 100)
    if (income < 1 && unitPrice > 0) income = 1
    // v15: 인벤토리에서 실제로 빠진 개수만 인정한다 (클라이언트가 보낸 개수를 믿지 않는다)
    var took = takeItemsVerified(p, entry, totalItems)
    if (took < totalItems) {
      // 팔지 못한 만큼은 되돌려 놓는다
      if (took > 0 && took < totalItems) giveItems(p, entry, took)
      sendShopState(server, p, '아이템을 꺼내지 못했습니다.')
      return
    }
    if (!depositMoney(p, income)) {
      // 입금 실패 → 아이템을 돌려준다
      giveItems(p, entry, totalItems)
      sendShopState(server, p, 'Numismatics 은행 입금에 실패했습니다.')
      return
    }
    // 5번: 변동 상품은 팔수록 시세가 내리고, 그 거래량은 1시간 정산에 반영된다
    if (entry.dynamic === 1) {
      entry.priceRate = clampRate(rateBefore - RATE_STEP * qty)
      entry.periodSell = clampVolume(entry.periodSell + qty)
      saveShop(server, shop)
    }
    pushLog(server, p, action || '판매', entry.itemId, entryDisplayName(entry, makeStack(entry.itemId, 1, entry.componentsStr)), totalItems, income)
    var rateNote = ''
    if (entry.dynamic === 1) {
      var d = entry.priceRate - rateBefore
      rateNote = ' [시세 ' + (d >= 0 ? '+' : '') + d + '% → ' + entry.priceRate + '%]'
    }
    var lifeNote = lifePct === 100 ? '' : (' [생활 숙련 ' + lifePct + '%]')
    sendShopState(server, p, '판매 완료! ' + qty + '개 (+' + SHARED.formatMoney(income) + '원)' + lifeNote + rateNote)
  }

  // ── 판매: id + qty(개수) ───────────────────────────────
  NetworkEvents.dataReceived('shop:sell', event => safe('sell', () => {
    var p = event.player
    var server = event.server
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    var qty = parseQty(nbtNum(event.data, 'qty', 0))
    if (qty < 1) {
      sendShopState(server, p, '수량이 올바르지 않습니다. (1~999개)')
      return
    }
    if (dupRequest(server, p, 'sell', shopId + ':' + qty)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry || entry.sellPrice <= 0) {
      sendShopState(server, p, '판매할 수 없는 상품입니다.')
      return
    }
    runSell(p, server, shop, entry, qty, '판매')
  }))
  // ── 전부 팔기: 서버가 센 보유 수량만큼 ─────────
  NetworkEvents.dataReceived('shop:sell_all', event => safe('sell_all', () => {
    var p = event.player
    var server = event.server
    if (blockIfMaintenance(server, p)) return
    var shopId = nbtStr(event.data, 'id')
    if (dupRequest(server, p, 'sell_all', shopId)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry || entry.sellPrice <= 0) {
      sendShopState(server, p, '판매할 수 없는 상품입니다.')
      return
    }
    var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
    var have = countItem(p, entry)
    var bundles = Math.floor(have / unit)
    if (bundles < 1) {
      var hint = entry.componentsStr ? ' (인챈트·커스텀 데이터가 똑같은 것만 팔 수 있습니다)' : ''
      sendShopState(server, p, '팔 수 있는 아이템이 부족합니다. (보유: ' + have + '개)' + hint)
      return
    }
    runSell(p, server, shop, entry, Math.min(bundles, MAX_QTY), '전부판매')
  }))

  // ── 8번: 장바구니 결제 (전 항목 검증 → 한 번에 결제) ──────
  function parseCartText(raw) {
    var out = []
    var s = String(raw === undefined || raw === null ? '' : raw)
    var rows = s.split('\n')
    for (var i = 0; i < rows.length; i++) {
      var row = String(rows[i]).trim()
      if (!row) continue
      var idx = row.lastIndexOf(':')
      if (idx <= 0) continue
      var id = String(row.substring(0, idx)).trim()
      if (!id) continue
      // v15: 0·음수·소수·NaN 같은 수량은 담지 않는다
      var qty = parseQty(row.substring(idx + 1))
      if (qty < 1) continue
      var merged = false
      for (var j = 0; j < out.length; j++) {
        if (out[j].id === id) {
          out[j].qty = Math.min(MAX_QTY, out[j].qty + qty)
          merged = true
          break
        }
      }
      if (!merged) {
        if (out.length >= MAX_CART_LINES) continue
        out.push({ id: id, qty: qty })
      }
    }
    return out
  }

  NetworkEvents.dataReceived('shop:buy_cart', event => safe('buy_cart', () => {
    var p = event.player
    var server = event.server
    if (blockIfMaintenance(server, p)) return
    var cartText = nbtStr(event.data, 'itemsText')
    var lines = parseCartText(cartText)

    if (lines.length < 1) {
      sendShopState(server, p, '장바구니가 비어 있습니다.')
      return
    }
    if (lines.length > MAX_CART_LINES) {
      sendShopState(server, p, '장바구니에 담을 수 있는 상품이 너무 많습니다.')
      return
    }
    if (dupRequest(server, p, 'buy_cart', textKey(cartText))) return

    var shop = loadShop(server)
    var plan = []
    var total = 0
    var totalItemsAll = 0

    // 1단계: 모든 항목 검증 (여기서 실패하면 아무것도 바꾸지 않는다)
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i]
      var entry = findEntry(shop, line.id)
      if (!entry || entry.buyPrice <= 0) {
        sendShopState(server, p, '구매할 수 없는 상품이 장바구니에 있습니다. (' + line.id + ')')
        return
      }
      var probe = makeStack(entry.itemId, 1, entry.componentsStr)
      if (!probe || probe.isEmpty()) {
        sendShopState(server, p, '커스텀 데이터를 복원하지 못한 상품이 있습니다. (' + entryDisplayName(entry, null) + ')')
        return
      }
      if (entry.stock === 0) {
        sendShopState(server, p, '품절된 상품이 있습니다. (' + entryDisplayName(entry, probe) + ')')
        return
      }
      if (entry.stock > 0 && entry.stock < line.qty) {
        sendShopState(server, p, '재고가 부족합니다. (' + entryDisplayName(entry, probe) + ' · 남은 재고 ' + entry.stock + '개)')
        return
      }
      var unit = Math.max(1, Math.floor(Number(entry.count) || 1))
      var unitPrice = appliedPrice(entry.buyPrice, entry.priceRate)
      var items = unit * line.qty
      plan.push({
        entry: entry,
        qty: line.qty,
        unit: unit,
        unitPrice: unitPrice,
        items: items,
        cost: unitPrice * line.qty,
        ms: maxStackOf(entry),
        name: entryDisplayName(entry, probe)
      })
      total += unitPrice * line.qty
      totalItemsAll += items
    }

    if (!(total > 0)) {
      sendShopState(server, p, '결제할 금액이 없습니다.')
      return
    }

    // 2단계: 인벤토리 공간 (여러 상품이 칸을 나눠 쓰므로 미리 채워 본다)
    if (!simulateCartFit(p, plan)) {
      sendShopState(server, p, '인벤토리 공간이 부족합니다. (필요: ' + totalItemsAll + '개)')
      return
    }

    // 3단계: 잔액
    if (!getBankAccount(p)) {
      sendShopState(server, p, 'Numismatics 은행 계좌를 찾지 못했습니다. (/상점 진단 으로 원인 확인)')
      return
    }
    var bal = getBalance(p)
    if (bal < total) {
      sendShopState(server, p, '잔액이 부족합니다. (필요: ' + SHARED.formatMoney(total) + '원 / 보유: ' + SHARED.formatMoney(bal) + '원)')
      return
    }

    // 4단계: 결제 → 지급 (지급이 실패하면 전부 되돌린다)
    if (!deductMoney(p, total)) {
      sendShopState(server, p, 'Numismatics 은행 결제에 실패했습니다.')
      return
    }

    // 지급 전 보유 수량을 적어 두고, 실제로 늘어난 만큼만 되돌린다 (부분 지급에도 안전)
    var beforeCounts = []
    for (var b0 = 0; b0 < plan.length; b0++) beforeCounts.push(countItem(p, plan[b0].entry))

    var allGiven = true
    for (var g = 0; g < plan.length; g++) {
      var pl = plan[g]
      var left = pl.items
      while (left > 0) {
        var chunk = Math.min(left, pl.ms)
        var stack = makeStack(pl.entry.itemId, chunk, pl.entry.componentsStr)
        if (!stack || stack.isEmpty()) { allGiven = false; break }
        if (!p.inventory.add(stack)) { allGiven = false; break }
        left -= chunk
      }
      if (!allGiven) break
    }

    var given = []
    for (var b1 = 0; b1 < plan.length; b1++) {
      given.push(Math.max(0, countItem(p, plan[b1].entry) - beforeCounts[b1]))
    }

    if (!allGiven) {
      for (var r = 0; r < given.length; r++) {
        if (given[r] > 0) takeItems(p, plan[r].entry, given[r])
      }
      depositMoney(p, total)
      sendShopState(server, p, '인벤토리 공간이 부족하여 장바구니 결제를 취소했습니다.')
      return
    }

    // 5단계: 재고·시세·기록 반영
    for (var c = 0; c < plan.length; c++) {
      var pe = plan[c].entry
      if (pe.stock >= 0) pe.stock = Math.max(0, pe.stock - plan[c].qty)
      if (pe.dynamic === 1) {
        pe.priceRate = clampRate(clampRate(pe.priceRate) + RATE_STEP * plan[c].qty)
        pe.periodBuy = clampVolume(pe.periodBuy + plan[c].qty)
      }
    }
    saveShop(server, shop)

    for (var lg = 0; lg < plan.length; lg++) {
      pushLog(server, p, '구매', plan[lg].entry.itemId, plan[lg].name, plan[lg].items, plan[lg].cost)
    }

    // v11: 결제가 끝났으니 서버에 저장된 장바구니도 비운다 (클라이언트는 clearCart 로 비운다)
    saveCartText(p, '')

    sendShopState(server, p, '장바구니 결제 완료! ' + plan.length + '종 ' + totalItemsAll + '개 (-' + SHARED.formatMoney(total) + '원)', true)
  }))

  // ── v11: 장바구니 저장 — 담기·수량·빼기·비우기 때마다 클라이언트가 보낸다 ──
  //     저장만 하고 화면은 다시 보내지 않는다 (응답을 보내면 상점 창이 새로 열리거나 깜빡인다)
  // v15 — 긴 문자열을 중복 요청 판정용 짧은 키로
  function textKey(s) {
    var t = String(s === undefined || s === null ? '' : s)
    var h = 5381
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) | 0
    return String(t.length) + ':' + String(h)
  }

  // v15 — 장바구니 서버 저장
  NetworkEvents.dataReceived('shop:save_cart', event => safe('save_cart', () => {
    var p = event.player
    if (!p) return
    if (blockIfMaintenance(event.server, p)) return
    var raw = nbtStr(event.data, 'itemsText')
    if (raw.length > CART_TEXT_MAX) raw = raw.substring(0, CART_TEXT_MAX)
    var text = encodeCartLines(cleanCartLines(parseCartText(raw)))
    if (text === getCartRaw(p)) return   // 같은 내용이면 다시 쓰지 않는다
    saveCartText(p, text)
  }))

  // ── 즐겨찾기 토글: id ─────────────────────────────────────
  NetworkEvents.dataReceived('shop:toggle_fav', event => safe('toggle_fav', () => {
    var p = event.player
    var server = event.server
    var shopId = nbtStr(event.data, 'id')
    // v15: 더블 클릭으로 같은 틱에 두 번 오면 켰다 꺼지는 일이 없게 한 번만 처리
    if (dupRequest(server, p, 'toggle_fav', shopId)) return

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry) {
      sendShopState(server, p, '상품을 찾지 못했습니다.')
      return
    }

    var favs = getFavs(p)
    var next = []
    var removed = false
    for (var i = 0; i < favs.length; i++) {
      if (favs[i] === shopId) {
        removed = true
      } else {
        next.push(favs[i])
      }
    }
    if (!removed) next.push(shopId)
    // v15: 즐겨찾기는 200개까지만 (저장 데이터가 끝없이 커지지 않게)
    if (next.length > 200) next = next.slice(next.length - 200)
    saveFavs(p, next)
    sendShopState(server, p, removed ? '즐겨찾기에서 뺐습니다.' : '즐겨찾기에 추가했습니다.')
  }))

  // ── 거래 기록 비우기: OP 전용 ─────────────────────────────
  NetworkEvents.dataReceived('shop:admin_clear_logs', event => safe('admin_clear_logs', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    server.persistentData.put('shop_logs', new McListTag())
    sendShopState(server, p, '거래 기록을 비웠습니다.')
  }))

  // ── 상품 등록: itemId, count, buyPrice, sellPrice, category, stock, componentsStr, dynamic, priceRate, badge ──
  NetworkEvents.dataReceived('shop:admin_add', event => safe('admin_add', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var itemId = nbtStr(event.data, 'itemId').trim()
    var count = UNIT_COUNT
    var buyPrice = Math.max(0, Math.floor(nbtNum(event.data, 'buyPrice', 0)))
    var sellPrice = Math.max(0, Math.floor(nbtNum(event.data, 'sellPrice', 0)))
    if (buyPrice > 0 && sellPrice >= buyPrice) {
      sendShopState(server, p, '매입가는 판매가보다 낮아야 합니다. (같거나 크면 사서 되팔아 돈이 늘어납니다)')
      return
    }
    var chosenCat = nbtStr(event.data, 'category')
    var stock = normalizeStock(nbtNum(event.data, 'stock', -1))
    var compsRaw = normalizeComps(nbtStr(event.data, 'componentsStr'))
    var dyn = hasKey(event.data, 'dynamic') ? normalizeDynamic(nbtNum(event.data, 'dynamic', 0)) : 0
    var rate = hasKey(event.data, 'priceRate') ? clampRate(nbtNum(event.data, 'priceRate', 100)) : 100
    var badge = hasKey(event.data, 'badge') ? normalizeBadge(nbtStr(event.data, 'badge')) : ''
    if (!itemId) {
      sendShopState(server, p, '아이템 ID가 비어 있습니다.')
      return
    }
    if (itemId.indexOf(':') < 0) itemId = 'minecraft:' + itemId
    var stack = null
    try { stack = makeStack(itemId, count, compsRaw) } catch (e) {}
    if (!stack || stack.isEmpty()) {
      sendShopState(server, p, compsRaw ? ('커스텀 데이터를 복원하지 못했습니다: ' + itemId) : ('유효하지 않은 아이템 ID: ' + itemId))
      return
    }
    var stored = readComponents(stack)
    var finalCat = (chosenCat && chosenCat !== 'auto' && chosenCat !== 'all') ? chosenCat : SHARED.classifyItemId(itemId)
    var shop = loadShop(server)
    var newEntry = {
      id: nextId(server, shop),
      itemId: itemId,
      count: count,
      buyPrice: buyPrice,
      sellPrice: sellPrice,
      category: finalCat,
      rarity: rarityOfStack(stack),
      stock: stock,
      componentsStr: stored,
      dynamic: dyn,
      priceRate: rate,
      badge: badge,
      periodBuy: 0,
      periodSell: 0
    }
    shop.push(newEntry)
    saveShop(server, shop)
    var auditAdd = auditShopPrices(shop)
    if (auditAdd.length > 0) njTell(p, '[상점] 가격 점검: ' + auditAdd.join(' | '))
    var extra = ''
    if (newEntry.dynamic === 1) extra = ' [시세변동 ' + newEntry.priceRate + '%]'
    if (newEntry.badge) extra = extra + ' [' + badgeLabel(newEntry.badge) + ']'
    sendShopState(server, p, '상점에 상품을 추가했습니다! (' + entryDisplayName(newEntry, stack) + ')' + extra)
  }))

  // ── 상품 수정: id, count, buyPrice, sellPrice, category, stock, componentsStr, dynamic, priceRate, badge ──
  NetworkEvents.dataReceived('shop:admin_edit', event => safe('admin_edit', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var count = UNIT_COUNT
    var buyPrice = Math.max(0, Math.floor(nbtNum(event.data, 'buyPrice', 0)))
    var sellPrice = Math.max(0, Math.floor(nbtNum(event.data, 'sellPrice', 0)))
    if (buyPrice > 0 && sellPrice >= buyPrice) {
      sendShopState(server, p, '매입가는 판매가보다 낮아야 합니다. (같거나 크면 사서 되팔아 돈이 늘어납니다)')
      return
    }
    var chosenCat = nbtStr(event.data, 'category')
    var stock = normalizeStock(nbtNum(event.data, 'stock', -1))
    var compsRaw = normalizeComps(nbtStr(event.data, 'componentsStr'))

    var shop = loadShop(server)
    var entry = findEntry(shop, shopId)
    if (!entry) {
      sendShopState(server, p, '수정할 상품을 찾지 못했습니다.')
      return
    }
    // 아이템 ID 는 수정 모드에서 바뀌지 않으므로, 컴포넌트도 넘어온 값이 있을 때만 새로 확인해 저장한다
    if (compsRaw) {
      var st = makeStack(entry.itemId, 1, compsRaw)
      if (!st || st.isEmpty()) {
        sendShopState(server, p, '커스텀 데이터를 복원하지 못했습니다. (' + entry.itemId + ')')
        return
      }
      entry.componentsStr = readComponents(st)
    }
    entry.count = count
    entry.buyPrice = buyPrice
    entry.sellPrice = sellPrice
    entry.stock = stock
    if (chosenCat && chosenCat !== 'auto' && chosenCat !== 'all') {
      entry.category = chosenCat
    } else {
      entry.category = SHARED.classifyItemId(entry.itemId)
    }
    // 5번·9번: 넘어온 경우에만 시세/배지를 바꾼다 (안 넘어오면 지금 값 유지)
    if (hasKey(event.data, 'dynamic')) {
      var newDyn = normalizeDynamic(nbtNum(event.data, 'dynamic', 0))
      if (newDyn === 1 && entry.dynamic !== 1) {
        entry.priceRate = 100
        // 고정가에서 시세변동으로 바뀔 때 예전 거래량이 남아 있지 않게 한다
        entry.periodBuy = 0
        entry.periodSell = 0
      }
      entry.dynamic = newDyn
    }
    if (hasKey(event.data, 'priceRate')) entry.priceRate = clampRate(nbtNum(event.data, 'priceRate', entry.priceRate))
    if (hasKey(event.data, 'badge')) entry.badge = normalizeBadge(nbtStr(event.data, 'badge'))
    saveShop(server, shop)
    var auditEdit = auditShopPrices(shop)
    if (auditEdit.length > 0) njTell(p, '[상점] 가격 점검: ' + auditEdit.join(' | '))
    sendShopState(server, p, '상품을 수정했습니다. (' + entryDisplayName(entry, makeStack(entry.itemId, 1, entry.componentsStr)) + ')')
  }))

  NetworkEvents.dataReceived('shop:admin_remove', event => safe('admin_remove', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var shop = loadShop(server)
    var next = []
    var removed = false
    for (var i = 0; i < shop.length; i++) {
      if (shop[i].id === shopId) {
        removed = true
      } else {
        next.push(shop[i])
      }
    }
    if (!removed) {
      sendShopState(server, p, '삭제할 상품을 찾지 못했습니다.')
      return
    }
    saveShop(server, next)
    sendShopState(server, p, '상점 상품을 삭제했습니다.')
  }))

  // ── 9번: 노출 순서 이동 (id, dir: -1 = 위 / 1 = 아래) ─────
  NetworkEvents.dataReceived('shop:admin_move', event => safe('admin_move', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shopId = nbtStr(event.data, 'id')
    var dir = nbtNum(event.data, 'dir', 0) < 0 ? -1 : 1
    var shop = loadShop(server)
    var idx = -1
    for (var i = 0; i < shop.length; i++) {
      if (shop[i].id === shopId) { idx = i; break }
    }
    if (idx < 0) {
      sendShopState(server, p, '옮길 상품을 찾지 못했습니다.')
      return
    }
    var target = idx + dir
    if (target < 0 || target >= shop.length) {
      sendShopState(server, p, dir < 0 ? '이미 맨 위에 있습니다.' : '이미 맨 아래에 있습니다.')
      return
    }
    var tmp = shop[idx]
    shop[idx] = shop[target]
    shop[target] = tmp
    saveShop(server, shop)
    sendShopState(server, p, '상품 순서를 ' + (dir < 0 ? '위로' : '아래로') + ' 옮겼습니다.')
  }))

  // ── 12번: 백업 저장 (OP) ─────────────────────────────────
  NetworkEvents.dataReceived('shop:admin_backup', event => safe('admin_backup', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var shop = loadShop(server)
    var text = buildBackupJson(shop)
    if (!writeTextFile(CONFIG.BACKUP_PATH, text)) {
      sendShopState(server, p, '백업 파일을 쓰지 못했습니다. (' + CONFIG.BACKUP_PATH + ')')
      return
    }
    sendShopState(server, p, '상품 ' + shop.length + '개를 백업했습니다. (' + CONFIG.BACKUP_PATH + ')')
  }))

  // ── 12번: 백업 복원 (OP) ─────────────────────────────────
  NetworkEvents.dataReceived('shop:admin_restore', event => safe('admin_restore', () => {
    var p = event.player
    var server = event.server
    if (!isOp(p)) {
      sendShopState(server, p, '관리자(OP) 전용 기능입니다.')
      return
    }
    var text = readTextFile(CONFIG.BACKUP_PATH)
    if (!text) {
      sendShopState(server, p, '백업 파일이 없습니다. 먼저 [백업 저장]을 눌러 주세요.')
      return
    }
    var doc = null
    try {
      doc = jsonParse(text)
    } catch (e) {
      console.error('[Shop] 백업 JSON 읽기 실패: ' + e)
      sendShopState(server, p, '백업 파일 형식이 올바르지 않습니다.')
      return
    }
    var rows = null
    if (doc && doc.items && doc.items.length !== undefined) rows = doc.items
    else if (doc && doc.length !== undefined && doc.length >= 0 && !doc.items) rows = doc
    if (!rows) {
      sendShopState(server, p, '백업 파일에 상품 목록(items)이 없습니다.')
      return
    }

    var restored = []
    var seen = {}
    var nextNum = 0
    var skipped = 0
    var meatSkipped = 0
    for (var i = 0; i < rows.length; i++) {
      // v16: 날고기·날생선 줄은 복원 대상에서 빠진다(위 itemFromBackup 도 같은 규칙)
      var rawId16 = String(rows[i] && rows[i].itemId !== undefined && rows[i].itemId !== null ? rows[i].itemId : '').trim()
      if (rawId16 && rawId16.indexOf(':') < 0) rawId16 = 'minecraft:' + rawId16
      if (REMOVED_RAW_MEAT[rawId16]) { meatSkipped++; continue }
      var one = null
      try { one = itemFromBackup(rows[i], '') } catch (e2) { one = null }
      if (!one) { skipped++; continue }
      var id = String(one.id)
      if (!id || seen[id] || idNum(id) <= 0) {
        nextNum = nextNum + 1
        while (seen['s' + nextNum]) nextNum = nextNum + 1
        id = 's' + nextNum
      }
      one.id = id
      seen[id] = true
      var k = idNum(id)
      if (k > nextNum) nextNum = k
      restored.push(one)
    }

    if (restored.length < 1) {
      sendShopState(server, p, '복원할 상품이 없습니다. (파일을 확인해 주세요)')
      return
    }

    server.persistentData.putInt('shop_next_id', nextNum)
    saveShop(server, restored)
    var msg = '상품 ' + restored.length + '개를 백업에서 복원했습니다.'
    if (skipped > 0) msg = msg + ' (잘못된 항목 ' + skipped + '개 제외)'
    if (meatSkipped > 0) msg = msg + ' (날고기·날생선 ' + meatSkipped + '개 제외)'
    sendShopState(server, p, msg)
  }))
})()
