// kubejs/server_scripts/NoLootEnchant_v2.js
// 🛡️ 인첸트된 장비와 마법부여 책이 '루트·드롭·주민 거래'로 나오지 않게 막는 서버 스크립트 (v2)
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   이 서버는 바닐라 마법부여대·모루를 막고 직접 만든 시스템(모루 강화 Forge · 마력 각인)으로
//   인첸트를 대신합니다(Forge_Server_v9.js / Engrave_Server_v2.js).
//   그런데 구조물 상자·유적·엔더시티·낚시·몹 장비 같은 '루트'로는 인첸트된 다이아 장비가
//   그대로 나오고, 사서 주민은 마법부여 책을 그대로 팔고 있었습니다.
//   형락님 요청(2026-12-15): "인첸트되어있는 장비 안나오게"
//                           "마법부여책 도 못구하게해버리고 유적이나 이런곳에 인첸트 안된 일반 미확인 갑옷 나오게"
//
//   → 인첸트를 떼면 fsys_grade 가 없는 '일반 장비'가 되고, 감정/툴팁은 그런 장비를 자동으로
//     '미확인'으로 취급합니다(Forge_Server_v9.js stateOf → GRADE_UNID, Tooltip_Client_v1.js infoOf 기본값).
//     그래서 유적 갑옷이 '인첸트 안 된 미확인 갑옷'으로 나오고, 숫돌에서 감정해 등급을 뽑는 흐름이 됩니다.
//
// ── 어떻게 막는가 (4중) ─────────────────────────────────────────
//   L1 루트 테이블  LootTableLoadEvent — 모든 루트 테이블을 '로드되는 순간' JSON 으로 바꿔
//                   enchant_randomly / enchant_with_levels / set_enchantments 함수를 지우고
//                   다시 테이블로 만들어 갈아끼웁니다(event.setTable).
//                   (예외: enchanted_count_increase — 약탈/행운 드롭 수량 증가 — 는 인첸트를 붙이는
//                    함수가 아니라 이미 가진 약탈·행운 레벨만큼 드롭 개수만 늘리는 함수라 남깁니다.)
//                   → 유적·엔더시티·요새·광산·고대도시 상자, 낚시, 선물, 시련의 회랑 몹 장비까지 한 번에.
//                   → 마법부여 책 엔트리(minecraft:book + enchant_*, minecraft:enchanted_book)는
//                     인첸트 함수·stored_enchantments 를 떼고 이름을 minecraft:book 으로 바꿔 '일반 책'만 남깁니다.
//   L2 몹 스폰      EntityEvents.spawned — 몹이 들고/입고 나온 장비의 minecraft:enchantments,
//                   마법부여 책의 minecraft:stored_enchantments 컴포넌트 제거
//   L3 몹 드롭      EntityEvents.drops   — 떨어진 아이템에 남은 인첸트 제거 (최후 안전망).
//                   마법부여 책은 같은 개수의 '일반 책'으로 바꿔 떨어뜨립니다.
//   L4 주민 거래    PlayerInteractEvent.EntityInteract — 상인(사서·떠돌이 상인·모드 상인)의
//                   실제 오퍼 목록에서 마법부여 책 결과 거래를 지웁니다. 거래 창은 이 이벤트 뒤에 열리므로
//                   이미 책 거래가 생성된 기존 주민도 창을 열기 전에 정리됩니다.
//
// ── 건드리지 않는 것 (중요) ────────────────────────────────────
//   · 플레이어 장비 : custom_data 에 fsys_* (fsys_grade · fsys_enh · fsys_lock · fsys_seal1~6 …
//                   Forge/각인 시스템이 붙인 키)가 하나라도 있으면 절대 건드리지 않습니다.
//                   (예외: v3 부터 minecraft:mending 키 하나만은 뗍니다 — 형락님 지시)
//   · 플레이어 사망 드롭 : EntityEvents.drops 는 플레이어에게도 오기 때문에, 플레이어면 그냥 지나갑니다.
//   · 일반 책 : 마법부여 책이 아닌 minecraft:book (사서의 책 판매 거래 포함)은 그대로 둡니다.
//   · set_components 의 trim(장식)·내구도·이름 같은 다른 컴포넌트는 통째로 지우지 않고 인첸트 키만 뺍니다.
//
// ── v3 (2026-12-15) — 수선(minecraft:mending)만은 예외 없이 제거 ──────
//   형락님: "각인에 수선은 빼버려 서버에 수선은 존재안하게해야해"
//   · 다른 마법부여와 달리, 수선은 **fsys_* 로 보호되는 플레이어 장비에서도** 뗍니다
//     (L2 몹 스폰 · L3 드롭). 지우는 것은 minecraft:mending 키 하나뿐이라
//     다른 마법부여·강화·등급·각인 칸은 그대로입니다.
//   · L1 테이블 JSON 에서도 어떤 모양으로 남아 있든 minecraft:enchantments /
//     minecraft:stored_enchantments 안의 minecraft:mending 키를 한 번 더 지웁니다.
//   · 플레이어 인벤토리 쪽 정리는 NoMending_v1.js 가 맡습니다.
//
// ── 확인한 사실 (2026-12-15, 이 팩의 jar·공식 매핑 직접 확인) ────
//   · KubeJS 2101.7.2(1.21.1) 에는 루트 테이블 수정용 ServerEvents 가 없습니다(LootJS 미설치).
//     → NativeEvents.onEvent(네오포지 이벤트) + LootTableLoadEvent(21.1.268 실존) 로 처리합니다.
//   · LootTable.DIRECT_CODEC 이 데이터팩이 루트 테이블을 읽을 때 쓰는 그 코덱입니다(LootDataType 의 필드 d 참조).
//     그래서 encode → JSON 수정 → parse 왕복이 원본과 같은 형식입니다.
//   · VillagerTradesEvent(21.1.268)는 '완성된 오퍼'가 아니라 ItemListing(만들기 전 거래) 목록을 줍니다.
//     ItemListing.getOffer(Entity, RandomSource) 를 대신 불러 결과 아이템을 보는 것은 엔티티/난수 없이는 위험해서,
//     주민 거래는 '거래 창이 열리는 순간'의 실제 오퍼(MerchantOffer.getResult)로 막습니다
//     (MerchantOffers extends ArrayList → in-place 제거 가능, VillagerTradingManager 가 매 서버 데이터 로드마다
//      NonNullList 로 새로 만들어 넣으므로 기존 주민 오퍼도 이 목록에서 정리됨).
//   · 인첸트 함수를 실제로 들고 있는 루트 테이블: 바닐라 1183개 중 61개 테이블(함수 109개),
//     모드(FarmersDelight) 4개 테이블. v1 은 그중 책 31개를 남겼지만 v2 는 책까지 정리합니다.
//
// ── 로그/확인 ──────────────────────────────────────────────────
//   logs/kubejs/server.log → [NoLootEnchant] 로 시작하는 줄
//   인게임: /루트인첸 (OP 2) — 몇 개 테이블·몹·거래를 정리했는지 요약
(() => {
  var TAG = '[NoLootEnchant]'

  // ── 설정 ─────────────────────────────────────────────────────
  // 마법부여 책까지 막을지. false = 마법부여 책을 아예 못 구하게 (v2 기본값)
  var KEEP_BOOKS = false
  // 주민·떠돌이 상인이 마법부여 책을 파는 거래를 막을지
  var BLOCK_MERCHANT_BOOKS = true

  // 지울 루트 함수 이름 — 콜론 뒤(경로)만 비교하므로 모드가 네임스페이스를 달리해도 잡힙니다.
  var BLOCKED_FUNCS = {
    enchant_randomly: 1,
    enchant_with_levels: 1,
    set_enchantments: 1
  }

  // 이 아이템을 만드는 엔트리는 '책'으로 봅니다(인첸트 함수가 붙으면 enchanted_book 이 됨).
  var BOOK_ITEMS = {
    'minecraft:book': 1,
    'minecraft:enchanted_book': 1
  }

  var BOOK_ID = 'minecraft:book'
  var ENCHANTED_BOOK_ID = 'minecraft:enchanted_book'
  // 서버에서 쓰지 않는 마법부여 (Forge_Shared_v5.js BLOCKED_ENCHANTS · NoMending_v1.js 와 같은 id)
  var MENDING_ID = 'minecraft:mending'
  // 2026-12-29: 수선 + Epic Fight 자체 인챈트 4종(epicfight:unshakable 등) — 루트 JSON·보호 장비·상인 거래에서도 뗀다
  var BLOCKED_ENCHANTS = {
    'minecraft:mending': 1,
    'epicfight:armor_piercing': 1,
    'epicfight:impactful': 1,
    'epicfight:lightweight': 1,
    'epicfight:unshakable': 1
  }
  var BLOCKED_ENCHANT_LIST = ['minecraft:mending', 'epicfight:armor_piercing', 'epicfight:impactful', 'epicfight:lightweight', 'epicfight:unshakable']
  function isBlockedEnchantId(id) {
    var k = String(id === undefined || id === null ? '' : id).trim().toLowerCase()
    if (!k) return false
    if (k.indexOf(':') < 0) k = 'minecraft:' + k
    return BLOCKED_ENCHANTS[k] === 1
  }

  // 이 컴포넌트가 붙은 아이템 = 플레이어가 만든/강화한/각인한 장비 → 손대지 않는다.
  var FSYS_PREFIX = 'fsys'

  // ── 통계 ─────────────────────────────────────────────────────
  var STATS = {
    tables: 0,        // L1 로 본 테이블 수
    changed: 0,       // 실제로 갈아끼운 테이블 수
    removed: 0,       // 지운 인첸트 함수 수
    books: 0,         // KEEP_BOOKS=true 일 때 남긴 책 인첸트 함수 수
    bookEntries: 0,   // minecraft:enchanted_book → minecraft:book 으로 바꾼 엔트리 수
    fail: 0,          // encode/parse/set 실패
    partial: 0,       // 부분 결과로 encode 한 테이블 수 (아래 partialOf 참조)
    decodePartial: 0, // 부분 결과로 decode 한 테이블 수 (일부 엔트리 누락 가능 — 로그 확인)
    opsFallback: 0,   // 이벤트 registries 가 아닌 ops 로 encode 한 테이블 수
    skipped: 0,       // 홀더 검증에 걸려 encode 를 건너뛴 테이블 수 (아래 logTableSkip 참조)
    failNames: [],
    spawnStripped: 0, // L2 에서 인첸트를 뗀 장비 수
    spawnBooks: 0,    // L2 에서 마법부여를 뗀 책 수
    spawnMending: 0,  // L2 에서 보호 장비·책에 붙은 수선만 뗀 수
    dropStripped: 0,  // L3 에서 인첸트를 뗀 아이템 수
    dropMending: 0,   // L3 에서 보호 장비·책에 붙은 수선만 뗀 수
    tableMending: 0,  // L1 테이블 JSON 에서 지운 minecraft:mending 키 수
    dropBooks: 0,     // L3 에서 일반 책으로 바꿔 떨어뜨린 수
    dropBooksStripped: 0, // L3 에서 책을 못 바꾸고 stored_enchantments 만 뗀 수
    merchantOpens: 0, // L4 에서 살펴본 상인 수
    merchantBooks: 0, // L4 에서 지운 마법부여 책 거래 수
    merchantEnchanted: 0, // L4 에서 지운 인첸트 장비 거래 수
    spawnRemoved: 0,  // L2 에서 인첸트를 못 떼어 통째로 없앤 몹 장비 수 (fail-closed)
    dropRemoved: 0,   // L3 에서 인첸트를 못 떼어 드롭에서 뺀 아이템 수 (fail-closed)
    tableEmptied: 0,  // L1 정리 실패로 빈 테이블로 갈아끼운 수 (fail-closed)
    ms: 0             // L1 이 테이블을 훑는 데 쓴 시간(ms)
  }

  var WARNED = {}
  function warnOnce(key, msg) {
    if (WARNED[key]) return
    WARNED[key] = 1
    try { console.warn(TAG + ' ' + msg) } catch (e) {}
  }

  function shortErr(e) {
    var s = ''
    try { s = String(e) } catch (e2) { s = '(오류 문자열 없음)' }
    return s.length > 200 ? s.substring(0, 200) + '…' : s
  }

  // ═════════════════════════════════════════════════════════════
  // 자바 클래스 (없으면 그 줄만 조용히 꺼진다)
  // ═════════════════════════════════════════════════════════════
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }

  var McLootTable = loadClass('net.minecraft.world.level.storage.loot.LootTable')
  var McRegistryOps = loadClass('net.minecraft.resources.RegistryOps')
  var McJsonOps = loadClass('com.mojang.serialization.JsonOps')
  var McJsonArray = loadClass('com.google.gson.JsonArray')
  var McJsonPrimitive = loadClass('com.google.gson.JsonPrimitive')
  var McDataComponents = loadClass('net.minecraft.core.component.DataComponents')
  var McItemEnch = loadClass('net.minecraft.world.item.enchantment.ItemEnchantments')
  var McItemEnchMutable = loadClass('net.minecraft.world.item.enchantment.ItemEnchantments$Mutable')
  var McLivingEntity = loadClass('net.minecraft.world.entity.LivingEntity')
  var McPlayer = loadClass('net.minecraft.world.entity.player.Player')
  var McBuiltInRegistries = loadClass('net.minecraft.core.registries.BuiltInRegistries')
  var McRegistryAccess = loadClass('net.minecraft.core.RegistryAccess')
  var McServerHooks = loadClass('net.neoforged.neoforge.server.ServerLifecycleHooks')

  var LOOT_TABLE_READY = !!(McLootTable && McRegistryOps && McJsonOps && McJsonArray && McJsonPrimitive)

  if (!LOOT_TABLE_READY) {
    console.error(TAG + ' 루트 테이블을 고칠 클래스를 찾지 못했습니다 — L1(상자·낚시 루트)은 꺼지고 L2/L3(몹 장비·드롭)만 돕니다.')
  }
  if (!McDataComponents) {
    console.error(TAG + ' DataComponents 를 찾지 못했습니다 — 인첸트 컴포넌트를 뗄 수 없습니다(이 파일은 아무것도 하지 않습니다).')
  }
  if (!McBuiltInRegistries) {
    warnOnce('registries', 'BuiltInRegistries 를 찾지 못했습니다 — 마법부여 책 판정을 컴포넌트(stored_enchantments)로만 합니다.')
  }

  var newJsonArray = function () { return McJsonArray ? new McJsonArray() : null }
  var newJsonString = function (s) { return McJsonPrimitive ? new McJsonPrimitive(String(s)) : null }

  // ═════════════════════════════════════════════════════════════
  // 공통 — 아이템 id / 플레이어 장비 보호 / 인첸트 떼기
  // ═════════════════════════════════════════════════════════════
  // 'minecraft:diamond_chestplate' 같은 id 문자열 (실패하면 빈 문자열)
  function itemIdOf(stack) {
    if (!stack) return ''
    try {
      var item = stack.getItem()
      var key = McBuiltInRegistries.ITEM.getKey(item)
      return key == null ? '' : String(key)
    } catch (e) {
      return ''
    }
  }

  // 마법부여 책인가 — 아이템 자체가 minecraft:enchanted_book 일 때만.
  //   stored_enchantments 만으로 판정하면 stored 가 붙은 장비까지 책으로 오인해
  //   드롭에서 일반 책으로 바꿔 버린다. id 를 못 읽을 때만 stored 로 추정한다.
  function isEnchantedBookStack(stack) {
    if (!stack) return false
    var id = itemIdOf(stack)
    if (id) return id === ENCHANTED_BOOK_ID
    if (McDataComponents) {
      try { return !!stack.has(McDataComponents.STORED_ENCHANTMENTS) } catch (e1) { return false }
    }
    return false
  }

  // custom_data 에 fsys_* 가 하나라도 있으면 true (절대 건드리면 안 되는 장비)
  function isProtected(stack) {
    if (!McDataComponents) return true
    try {
      var cd = stack.get(McDataComponents.CUSTOM_DATA)
      if (cd == null) return false
      var tag = cd.copyTag()
      if (tag == null) return false
      var it = tag.keySet().iterator()
      while (it.hasNext()) {
        var k = String(it.next())
        if (k.length >= FSYS_PREFIX.length && k.substring(0, FSYS_PREFIX.length) === FSYS_PREFIX) return true
      }
      return false
    } catch (e) {
      // 확신할 수 없으면 건드리지 않는다 (플레이어 장비를 잃는 것보다 안전한 쪽)
      warnOnce('protect', 'custom_data 확인 실패 — 보호 우선으로 건너뜁니다: ' + shortErr(e))
      return true
    }
  }

  // 컴포넌트 안 마법부여 개수. 읽을 수 없으면 -1.
  function enchCount(stack, comp) {
    if (!McDataComponents || !McItemEnch || stack == null || !comp) return -1
    try {
      var got = stack.getOrDefault(comp, McItemEnch.EMPTY)
      if (!got) return 0
      return Math.floor(Number(got.keySet().size()))
    } catch (e) {
      return -1
    }
  }

  // 인첸트가 붙어 있는가 — enchantments/stored_enchantments 양쪽 + isEnchanted.
  //   stored 만 있는 책·장비는 isEnchanted() 가 false 라 예전엔 통과했다.
  //   개수를 못 읽는데 isEnchanted 면 true (fail-closed 쪽).
  function hasAnyEnchant(stack) {
    if (stack == null) return false
    var enchanted = false
    try { enchanted = !!stack.isEnchanted() } catch (e1) { enchanted = false }
    if (enchanted) return true
    if (!McDataComponents) return false
    return enchCount(stack, McDataComponents.ENCHANTMENTS) > 0 ||
      enchCount(stack, McDataComponents.STORED_ENCHANTMENTS) > 0
  }

  // 아이템 하나를 살핀다.
  //   0 = 그대로, 1 = 장비 인첸트를 뗐다, 2 = 마법부여 책을 찾았다(아직 안 건드림),
  //   3 = 보호 장비(fsys_*)에서 수선만 뗐다, 4 = 보호 책에서 수선만 뗐다,
  //   5 = 인첸트를 떼지 못해 아직 붙어 있다 (부르는 쪽에서 아이템 자체를 막아야 함)
  function stripStack(stack) {
    if (!McDataComponents || stack == null) return 0
    try { if (stack.isEmpty()) return 0 } catch (e0) { return 0 }
    var isBook = isEnchantedBookStack(stack)
    if (!hasAnyEnchant(stack) && !isBook) return 0
    if (isProtected(stack)) {
      // 보호 장비라도 수선(minecraft:mending)만은 뗀다 — 다른 인첸트·fsys_* 는 그대로
      var removed = stripBlockedFromComponent(stack, McDataComponents.ENCHANTMENTS) +
        stripBlockedFromComponent(stack, McDataComponents.STORED_ENCHANTMENTS)
      return removed > 0 ? (isBook ? 4 : 3) : 0
    }
    if (isBook) return 2
    try {
      stack.remove(McDataComponents.ENCHANTMENTS)
      stack.remove(McDataComponents.STORED_ENCHANTMENTS)
    } catch (e2) {
      warnOnce('strip', '인첸트를 떼지 못했습니다: ' + shortErr(e2))
      return 5
    }
    // 떼어낸 뒤에도 남아 있으면 통과시키지 않는다 (fail-closed)
    if (hasAnyEnchant(stack)) {
      warnOnce('stripVerify', '인첸트를 뗀 뒤에도 남아 있습니다 — 아이템 자체를 막습니다.')
      return 5
    }
    return 1
  }

  // ═════════════════════════════════════════════════════════════
  // 수선만 떼기 — 보호 장비·책에도 적용되는 유일한 예외
  //   컴포넌트를 비우고 남길 것만 다시 붙입니다(1.21.1 ItemStack#enchant 는
  //   마법부여 책이면 STORED_ENCHANTMENTS 에 씁니다). 실패하면 원본 그대로 둡니다.
  // ═════════════════════════════════════════════════════════════
  function holderIdOf(holder) {
    if (!holder) return ''
    try {
      var s = holder.getRegisteredName()
      if (s) return String(s)
    } catch (e1) {}
    try {
      var k = holder.unwrapKey()
      if (k && typeof k.isPresent === 'function' && k.isPresent()) return String(k.get().location())
    } catch (e2) {}
    return ''
  }

  function stripBlockedFromComponent(stack, comp) {
    if (!McDataComponents || !McItemEnch || stack == null || !comp) return 0
    var entries = []
    try {
      var got = stack.getOrDefault(comp, McItemEnch.EMPTY)
      if (!got) return 0
      var keys = got.keySet()
      var it = keys.iterator()
      while (it.hasNext()) {
        var h = it.next()
        var id = holderIdOf(h)
        var lv = 1
        try { lv = Math.max(1, Math.floor(Number(got.getLevel(h)) || 1)) } catch (eLv) { lv = 1 }
        // id 를 못 읽은 항목을 빼면 재부착 때 조용히 삭제된다 — unknown 으로 표시해 중단시킨다
        entries.push({ holder: h, id: String(id || '').toLowerCase(), lv: lv, unknown: !id })
      }
    } catch (eRead) {
      warnOnce('mendingRead', '인첸트 컴포넌트를 읽지 못했습니다: ' + shortErr(eRead))
      return 0
    }
    if (entries.length === 0) return 0

    var keep = []
    var removed = 0
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].unknown) {
        warnOnce('mendingUnknown', 'id를 읽을 수 없는 마법부여가 있어 수선 정리를 중단합니다 (다른 마법부여 삭제 방지).')
        return 0
      }
      if (isBlockedEnchantId(entries[i].id)) removed++
      else keep.push(entries[i])
    }
    if (removed === 0) return 0

    // 되돌릴 원본 (다시 붙이기가 실패해도 다른 마법부여를 잃지 않게)
    var snapshot = null
    try { snapshot = stack.getOrDefault(comp, null) } catch (eSnap) { snapshot = null }

    // 남길 것만으로 컴포넌트를 새로 만들어 쓴다.
    //   ⚠ stack.enchant() 재부착은 아이템 종류에 따라 쓰는 컴포넌트가 갈린다
    //     (책이면 stored, 아니면 enchantments) — 반대쪽 컴포넌트를 정리할 때
    //     남길 마법부여가 엉뚱한 컴포넌트로 가서 검증에 걸리고 되돌려졌다.
    //   → ItemEnchantments.Mutable 로 직접 구성해 대상 컴포넌트에 쓴다.
    var wrote = false
    if (McItemEnchMutable) {
      try {
        if (keep.length === 0) {
          try { stack.remove(comp) } catch (eRm) { stack.set(comp, McItemEnch.EMPTY) }
        } else {
          var mut = new McItemEnchMutable(McItemEnch.EMPTY)
          for (var k = 0; k < keep.length; k++) mut.set(keep[k].holder, keep[k].lv)
          stack.set(comp, mut.toImmutable())
        }
        wrote = true
      } catch (eMut) {
        warnOnce('mendingMutable', '인첸트 컴포넌트를 다시 만들지 못했습니다: ' + shortErr(eMut))
        wrote = false
      }
    }
    if (!wrote) {
      // 폴백: 비우고 enchant 로 다시 붙이기
      //   ⚠ 1.21.1 ItemStack#enchant 는 컴포넌트가 없으면 아무것도 쓰지 않으므로
      //     남길 것이 있으면 EMPTY 로 '존재'하게 만들어 두고 붙인다 (2026-12-15).
      var cleared = false
      if (keep.length === 0) {
        try { stack.remove(comp); cleared = true } catch (e0) {}
        if (!cleared) {
          try { stack.set(comp, McItemEnch.EMPTY); cleared = true } catch (e1) {}
        }
      } else {
        try { stack.remove(comp); cleared = true } catch (e2s) {}
        try { stack.set(comp, McItemEnch.EMPTY); cleared = true } catch (e3s) {}
      }
      if (!cleared) {
        warnOnce('mendingClear', '인첸트 컴포넌트를 비우지 못했습니다: 수선을 그대로 둡니다.')
        return 0
      }
      for (var k2 = 0; k2 < keep.length; k2++) {
        try {
          stack.enchant(keep[k2].holder, keep[k2].lv)
        } catch (e2) {
          warnOnce('mendingApply', '인첸트를 다시 붙이지 못했습니다 ' + keep[k2].id + ': ' + shortErr(e2))
          try { stack.enchant(keep[k2].holder, keep[k2].lv) } catch (e3) {}
        }
      }
    }

    // 되읽어 확인 — 수선이 사라졌고, 남긴 마법부여가 id·레벨까지 정확히 그대로인지
    var still = 0
    var kept = 0
    var want = {}
    for (var w = 0; w < keep.length; w++) {
      var wk = keep[w].id + '@' + keep[w].lv
      want[wk] = Number(want[wk] || 0) + 1
    }
    var exact = true
    try {
      var after = stack.getOrDefault(comp, McItemEnch.EMPTY)
      var it2 = after.keySet().iterator()
      var afterCount = 0
      while (it2.hasNext()) {
        afterCount++
        var h2 = it2.next()
        var id2 = String(holderIdOf(h2) || '').toLowerCase()
        if (!id2) { exact = false; continue }
        if (isBlockedEnchantId(id2)) { still++; exact = false; continue }
        kept++
        var lv2 = 1
        try { lv2 = Math.max(1, Math.floor(Number(after.getLevel(h2)) || 1)) } catch (eLv2) { lv2 = 1 }
        var ak = id2 + '@' + lv2
        if (Number(want[ak] || 0) <= 0) exact = false
        else want[ak] = want[ak] - 1
      }
      if (afterCount !== keep.length) exact = false
    } catch (eVerify) { exact = false }
    if (still > 0 || !exact) {
      if (snapshot) {
        try { stack.set(comp, snapshot) } catch (eRestore) {
          warnOnce('mendingRestore', '원래 인첸트를 되돌리지 못했습니다: ' + shortErr(eRestore))
        }
      }
      warnOnce('mendingVerify', '수선만 뗀 뒤 값이 맞지 않아 원래대로 되돌렸습니다 — 다음 경로에서 다시 시도합니다.')
      return 0
    }
    return removed
  }

  // 마법부여 책에서 마법만 뗀다 (아이템은 enchanted_book 그대로 — 몹 장비 칸처럼 교체가 어려운 자리용)
  function stripBookInPlace(stack) {
    if (!McDataComponents || stack == null) return false
    try {
      stack.remove(McDataComponents.STORED_ENCHANTMENTS)
      stack.remove(McDataComponents.ENCHANTMENTS)
    } catch (e) {
      warnOnce('stripBook', '마법부여 책의 인첸트를 떼지 못했습니다: ' + shortErr(e))
      return false
    }
    return !hasAnyEnchant(stack)
  }

  // 떨어진 마법부여 책을 같은 개수의 '일반 책'으로 바꾼다 (교체 실패 시 false)
  function replaceWithPlainBook(itemEntity, stack) {
    if (itemEntity == null || stack == null) return false
    if (typeof Item === 'undefined' || !Item || !Item.of) return false
    var count = 1
    try { count = Number(stack.getCount()) } catch (eC) { count = 1 }
    if (!(count > 0)) count = 1
    var book = null
    try { book = Item.of('minecraft:book') } catch (eI) { book = null }
    if (book == null) return false
    try { book.setCount(count) } catch (eS) {}
    try {
      itemEntity.setItem(book)
      return true
    } catch (eSet) {
      warnOnce('setItem', '떨어진 마법부여 책을 일반 책으로 바꾸지 못했습니다: ' + shortErr(eSet))
      return false
    }
  }

  // ═════════════════════════════════════════════════════════════
  // L1 — 루트 테이블 JSON 정리
  // ═════════════════════════════════════════════════════════════
  function isObj(el) {
    if (el == null) return false
    try { return !!el.isJsonObject() } catch (e) { return false }
  }
  function isArr(el) {
    if (el == null) return false
    try { return !!el.isJsonArray() } catch (e) { return false }
  }
  function strOf(el) {
    if (el == null) return ''
    try { return String(el.getAsString()) } catch (e) { return '' }
  }
  function keysOf(obj) {
    var out = []
    try {
      var it = obj.keySet().iterator()
      while (it.hasNext()) out.push(String(it.next()))
    } catch (e) {}
    return out
  }

  // 'minecraft:enchant_randomly' → 'enchant_randomly'
  function pathOf(fnId) {
    var i = fnId.indexOf(':')
    return i >= 0 ? fnId.substring(i + 1) : fnId
  }

  // 이 엔트리가 '책'을 만드는가 (type=item + name 이 book/ enchanted_book)
  function isBookEntry(obj) {
    if (!obj.has('type') || !obj.has('name')) return false
    if (strOf(obj.get('type')) !== 'minecraft:item') return false
    return BOOK_ITEMS[strOf(obj.get('name'))] === 1
  }

  // minecraft:enchanted_book 엔트리는 이름을 minecraft:book 으로 바꾼다 (KEEP_BOOKS=false 일 때)
  function normalizeBookEntry(obj, stats) {
    if (KEEP_BOOKS) return
    if (!obj.has('type') || !obj.has('name')) return
    if (strOf(obj.get('type')) !== 'minecraft:item') return
    if (strOf(obj.get('name')) !== ENCHANTED_BOOK_ID) return
    var prim = newJsonString(BOOK_ID)
    if (prim == null) return
    try {
      obj.add('name', prim)
      stats.bookEntries++
    } catch (e) {
      warnOnce('renameBook', '마법부여 책 엔트리 이름을 바꾸지 못했습니다: ' + shortErr(e))
    }
  }

  // functions 배열 하나를 정리한다. 실제로 지운 게 있을 때만 배열을 갈아끼운다.
  function cleanFunctions(owner, isBook, stats) {
    var listEl = owner.get('functions')
    if (!isArr(listEl)) return
    var arr = listEl.getAsJsonArray()
    var total = arr.size()
    if (total <= 0) return

    var kept = newJsonArray()
    if (kept == null) return
    var removed = 0
    var books = 0

    for (var i = 0; i < total; i++) {
      var f = arr.get(i)
      if (!isObj(f)) { kept.add(f); continue }
      var fo = f.getAsJsonObject()
      var fnName = fo.has('function') ? strOf(fo.get('function')) : ''
      var path = pathOf(fnName)

      // ① 인첸트를 붙이는 함수 (책 포함 — KEEP_BOOKS=true 일 때만 책을 남긴다)
      //   이름 목록(denylist)만으로는 모드 함수가 빠져나가므로, 경로에 'enchant' 가
      //   들어간 함수는 전부 막는다 (enchant_randomly·set_enchantments·모드 변형 포함).
      //   예외: enchanted_count_increase (약탈/행운 드롭 수량 증가) — 인첸트를 '붙이는' 함수가
      //         아니라 약탈(Looting)·행운(Fortune) 레벨만큼 드롭 개수만 늘리는 함수라 통과시킨다.
      if (BLOCKED_FUNCS[path] === 1 || (path.indexOf('enchant') >= 0 && path !== 'enchanted_count_increase')) {
        if (isBook && KEEP_BOOKS) { kept.add(f); books++; continue }
        removed++
        continue
      }

      // ② components 로 인첸트를 직접 넣는 경우 — 함수 이름을 가리지 않고 키를 뺀다
      if (fo.has('components')) {
        var compsEl = fo.get('components')
        if (isObj(compsEl)) {
          var comps = compsEl.getAsJsonObject()
          var dropped = 0
          // 장비의 인첸트 (책이어도 enchantments 쪽은 뺀다)
          if (comps.has('minecraft:enchantments')) {
            try {
              comps.remove('minecraft:enchantments')
              dropped++
            } catch (eComp) {
              warnOnce('components', 'components 의 enchantments 정리 실패: ' + shortErr(eComp))
            }
          }
          // 마법부여 책의 마법 (책을 막을 때만)
          if (!KEEP_BOOKS && comps.has('minecraft:stored_enchantments')) {
            try {
              comps.remove('minecraft:stored_enchantments')
              dropped++
            } catch (eComp2) {
              warnOnce('components2', 'components 의 stored_enchantments 정리 실패: ' + shortErr(eComp2))
            }
          }
          if (dropped > 0) {
            removed += dropped
            if (path === 'set_components' && comps.size() === 0) continue // 넣을 게 없어진 함수는 통째로 버린다
          }
        }
      }

      kept.add(f)
    }

    if (removed > 0 || books > 0) {
      try { owner.add('functions', kept) } catch (eAdd) {
        warnOnce('addFunctions', 'functions 교체 실패: ' + shortErr(eAdd))
        return
      }
    }
    stats.removed += removed
    stats.books += books
  }

  // 테이블 JSON 전체를 훑는다 (pools → entries → children/ value 안의 인라인 테이블까지)
  function walkNode(node, stats) {
    if (node == null) return
    if (isObj(node)) {
      var obj = node.getAsJsonObject()
      normalizeBookEntry(obj, stats)
      cleanFunctions(obj, isBookEntry(obj), stats)
      stripMendingKeys(obj, stats)
      var keys = keysOf(obj)
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] === 'functions') continue // 이미 처리했고 그 안에 테이블은 없다
        var child = null
        try { child = obj.get(keys[i]) } catch (e) { child = null }
        walkNode(child, stats)
      }
      return
    }
    if (isArr(node)) {
      var arr = node.getAsJsonArray()
      var n = arr.size()
      for (var j = 0; j < n; j++) walkNode(arr.get(j), stats)
    }
  }

  // 어떤 모양으로 남아 있든 minecraft:enchantments / stored_enchantments 안의
  // minecraft:mending 키를 지운다 (set_enchantments 함수의 'enchantments' 맵도 같이).
  //   ※ cleanFunctions 가 이미 인첸트 키를 통째로 빼고 있으므로 보통은 잡을 것이 없다 —
  //     모드가 다른 모양으로 넣는 경우를 위한 마지막 그물이다.
  var MENDING_MAPS = ['minecraft:enchantments', 'minecraft:stored_enchantments', 'enchantments', 'stored_enchantments']

  function stripMendingKeys(obj, stats) {
    for (var i = 0; i < MENDING_MAPS.length; i++) {
      var name = MENDING_MAPS[i]
      if (!obj.has(name)) continue
      var el = null
      try { el = obj.get(name) } catch (e0) { el = null }
      if (!isObj(el)) continue
      var inner = el.getAsJsonObject()
      try {
        for (var bi = 0; bi < BLOCKED_ENCHANT_LIST.length; bi++) {
          var bid = BLOCKED_ENCHANT_LIST[bi]
          var shortId = bid.substring(bid.indexOf(':') + 1)
          if (inner.has(bid)) { inner.remove(bid); stats.mending++ }
          if (inner.has(shortId)) { inner.remove(shortId); stats.mending++ }
        }
      } catch (e1) {
        warnOnce('mendingJson', '테이블 JSON 의 차단 마법부여 키를 지우지 못했습니다: ' + shortErr(e1))
      }
    }
  }

  // 홀더 검증 실패로 encode 를 못 한 테이블은 '실패'가 아니라 '스킵'으로 센다.
  //   2026-12-16 실측(테이블 12998개): 이벤트 registries ops 로는 587개가
  //   "is not valid in current registry set" 로 실패했고, 내장 레지스트리 ops 를
  //   후보에 넣자 인첸트 함수 테이블 24개(함수 64개)가 정리됐다.
  //   남은 459개는 섬세한 손길/행운/약탈 같은 '조건' 참조만 든 블록·몹 테이블로,
  //   팩 전체 jar 의 루트 JSON 을 전수 스캔해 인첸트 함수를 든 테이블이
  //   정리된 24개 + 데이터팩 오버라이드로 덮은 바닐라 8개뿐임을 확인했다.
  //   (ancient_city·bastion_other·trial_chambers 보상·equipment/trial_chamber*·piglin_bartering
  //    → pack/kubejs/data/minecraft/loot_table/ 아래 정리본이 원본을 덮는다)
  //   새 모드가 인첸트 테이블을 추가하면 스킵 수가 늘 수 있으니 /루트인첸 에서 확인한다.
  function isHolderValidationError(err) {
    return String(err).indexOf('is not valid in current registry set') >= 0
  }

  function logTableFail(name, stage, err) {
    STATS.fail++
    if (STATS.failNames.length < 30) STATS.failNames.push(name + '(' + stage + ')')
    if (STATS.fail <= 10) {
      console.warn(TAG + ' ' + name + ' — ' + stage + ' 실패: ' + shortErr(err))
    }
  }

  // 정리 실패가 확정된 테이블은 원본을 통과시키지 않고 빈 테이블로 막는다 (fail-closed).
  //   인첸트 루트가 새는 것보다 그 테이블 루트가 안 나오는 쪽을 택한다.
  function emptyTableFailClosed(event, name, stage, err) {
    logTableFail(name, stage, err)
    try {
      if (McLootTable && McLootTable.EMPTY) {
        event.setTable(McLootTable.EMPTY)
        STATS.tableEmptied++
        console.error(TAG + ' ' + name + ' — 정리 실패로 빈 루트 테이블로 막았습니다 (' + stage + ')')
        return
      }
    } catch (eEmpty) {
      console.error(TAG + ' ' + name + ' — 빈 테이블 교체까지 실패했습니다: ' + shortErr(eEmpty))
    }
    console.error(TAG + ' ' + name + ' — 원본 테이블이 그대로 남았습니다. 인첸트 루트가 나올 수 있습니다.')
  }

  // DataResult 에서 값을 꺼낸다. 완전한 결과가 없으면 '부분 결과'라도 꺼낸다.
  //   ⚠ 2026-12-16 실측: LootTableLoadEvent 의 registries 로 만든 RegistryOps 로
  //     테이블을 encode 하면, 인첸트·태그 홀더를 든 테이블 587개가 전부
  //     "HolderSet NamedSet(...) is not valid in current registry set" /
  //     "Element Reference{...enchantment...} is not valid in current registry set"
  //     오류로 실패했다. 테이블이 파싱될 때 쓰인 레지스트리와 이벤트가 주는
  //     HolderLookup.Provider 의 홀더 인스턴스가 달라서 생기는 검증 실패로,
  //     정작 지워야 할 enchant_randomly 테이블(farmersdelight:chests/fd_bastion_treasure 등)이
  //     전부 여기 걸려 L1 이 0개 수정으로 무력화돼 있었다.
  //   부분 결과(resultOrPartial)도 실측해 봤지만 이 오류에는 부분 값이 없어서 소용이 없었다.
  //   → 홀더 인스턴스가 맞는 레지스트리로 만든 ops 를 후보로 여럿 시도한다(opsCandidates).
  //   돌려주는 값: { value, partial } — value 가 null 이면 진짜 실패.
  function partialOf(result) {
    if (result == null) return { value: null, partial: false }
    try {
      var opt = result.result()
      if (opt != null && opt.isPresent()) return { value: opt.get(), partial: false }
    } catch (e1) {}
    try {
      var opt2 = result.resultOrPartial(function (msg) {})
      if (opt2 != null && opt2.isPresent()) return { value: opt2.get(), partial: true }
    } catch (e2) {}
    return { value: null, partial: false }
  }

  // encode/decode 에 쓸 RegistryOps 후보들.
  //   이벤트가 주는 registries 만으로는 홀더 검증에 걸리는 테이블이 있어(위 partialOf 주석),
  //   서버 레지스트리 → 내장 레지스트리 → 이벤트 registries 순으로 시도한다.
  //   후보 목록은 30초 캐시한다 (테이블 1만여 개가 한꺼번에 로드됨).
  var OPS_CACHE = { at: 0, list: null }
  function opsCandidates(event) {
    var now = 0
    try { now = Date.now() } catch (eNow) { now = 0 }
    if (OPS_CACHE.list && now - OPS_CACHE.at < 30000) return OPS_CACHE.list
    var list = []
    // ① 현재 서버의 레지스트리 (데이터팩 레지스트리인 인첸트까지 포함)
    try {
      if (McServerHooks) {
        var server = McServerHooks.getCurrentServer()
        if (server != null) {
          var access = server.registryAccess()
          if (access != null) list.push({ label: 'server', ops: McRegistryOps.create(McJsonOps.INSTANCE, access) })
        }
      }
    } catch (eServer) { warnOnce('opsServer', '서버 레지스트리 ops 를 만들지 못했습니다: ' + shortErr(eServer)) }
    // ② 내장 레지스트리 (아이템 태그 홀더의 소유 레지스트리와 일치할 수 있다)
    try {
      if (McRegistryAccess && McBuiltInRegistries && McBuiltInRegistries.REGISTRY) {
        var frozen = McRegistryAccess.fromRegistryOfRegistries(McBuiltInRegistries.REGISTRY)
        if (frozen != null) list.push({ label: 'builtin', ops: McRegistryOps.create(McJsonOps.INSTANCE, frozen) })
      }
    } catch (eBuiltin) { warnOnce('opsBuiltin', '내장 레지스트리 ops 를 만들지 못했습니다: ' + shortErr(eBuiltin)) }
    // ③ 이벤트가 주는 registries (원래 방식)
    try {
      list.push({ label: 'event', ops: McRegistryOps.create(McJsonOps.INSTANCE, event.getRegistries()) })
    } catch (eEvent) { warnOnce('opsEvent', '이벤트 registries ops 를 만들지 못했습니다: ' + shortErr(eEvent)) }
    var labels = []
    for (var li = 0; li < list.length; li++) labels.push(list[li].label)
    var labelKey = labels.join(', ')
    if (OPS_CACHE.labelKey !== labelKey) {
      console.info(TAG + ' ops 후보: ' + labelKey)
    }
    OPS_CACHE = { at: now, list: list, labelKey: labelKey }
    return list
  }

  // 시간 측정은 바깥에서 감싼다 (중간에 return 이 많아서)
  function onLootTableLoad(event) {
    var t0 = 0
    try { t0 = Date.now() } catch (eT0) { t0 = 0 }
    try {
      processLootTable(event)
    } finally {
      try { if (t0) STATS.ms += (Date.now() - t0) } catch (eMs) {}
    }
  }

  function processLootTable(event) {
    STATS.tables++
    var name = '?'
    try { name = String(event.getName()) } catch (eN) { name = '?' }

    if (!LOOT_TABLE_READY) return

    var table = null
    try { table = event.getTable() } catch (eT) { table = null }
    if (table == null) return

    var candidates = opsCandidates(event)
    if (!candidates || candidates.length === 0) {
      logTableFail(name, 'registryOps', '쓸 수 있는 RegistryOps 후보가 없습니다')
      return
    }

    // ① 테이블 → JSON (홀더 검증에 걸리면 다음 ops 후보로 다시 시도)
    var json = null
    var ops = null
    var lastEncErr = null
    for (var ci = 0; ci < candidates.length && json == null; ci++) {
      try {
        var enc = McLootTable.DIRECT_CODEC.encodeStart(candidates[ci].ops, table)
        var encOut = partialOf(enc)
        if (encOut.value != null) {
          json = encOut.value
          ops = candidates[ci].ops
          if (encOut.partial) STATS.partial++
          if (candidates[ci].label !== 'event') {
            STATS.opsFallback = Number(STATS.opsFallback || 0) + 1
          }
        } else lastEncErr = enc
      } catch (eEn) { lastEncErr = eEn }
    }
    if (json == null) {
      if (isHolderValidationError(lastEncErr)) { STATS.skipped++; return }
      logTableFail(name, 'encode', lastEncErr)
      return
    }

    // ② 인첸트 함수·마법부여 책 정리 (실제로 바뀐 게 있을 때만 되돌린다)
    var local = { removed: 0, books: 0, bookEntries: 0, mending: 0 }
    try { walkNode(json, local) } catch (eW) {
      // 인첸트 흔적이 있는 테이블이면 원본을 통과시키지 않는다
      var hasEnchantMark = false
      try { hasEnchantMark = String(json).indexOf('enchant') >= 0 } catch (eMark) { hasEnchantMark = true }
      if (hasEnchantMark || local.removed > 0 || local.bookEntries > 0) emptyTableFailClosed(event, name, 'walk', eW)
      else logTableFail(name, 'walk', eW)
      return
    }
    STATS.books += local.books
    if (local.removed <= 0 && local.bookEntries <= 0 && local.mending <= 0) return

    // ③ JSON → 테이블 (여기까지 왔으면 인첸트/책이 있던 테이블 — 실패하면 빈 테이블로 막는다)
    var rebuilt = null
    var lastDecErr = null
    // encode 에 성공한 ops 를 먼저, 안 되면 나머지 후보도 시도한다.
    //   부분 결과 decode 는 엔트리/조건이 빠졌을 수 있어 완전한 결과가 나올 때까지만 쓴다.
    var decOrder = []
    for (var di = 0; di < candidates.length; di++) {
      if (candidates[di].ops === ops) decOrder.unshift(candidates[di])
      else decOrder.push(candidates[di])
    }
    var partialRebuilt = null
    for (var dj = 0; dj < decOrder.length && rebuilt == null; dj++) {
      try {
        var dec = McLootTable.DIRECT_CODEC.parse(decOrder[dj].ops, json)
        var decOut = partialOf(dec)
        if (decOut.value != null && !decOut.partial) rebuilt = decOut.value
        else if (decOut.value != null && partialRebuilt == null) {
          partialRebuilt = decOut.value
          lastDecErr = dec
        } else lastDecErr = dec
      } catch (eDe) { lastDecErr = eDe }
    }
    if (rebuilt == null && partialRebuilt != null) {
      rebuilt = partialRebuilt
      STATS.decodePartial++
      if (STATS.decodePartial <= 10) {
        console.warn(TAG + ' ' + name + ' — decode 부분 결과 사용: ' + shortErr(lastDecErr))
      }
    }
    if (rebuilt == null) { emptyTableFailClosed(event, name, 'decode', lastDecErr); return }

    // ④ 갈아끼운다
    try { event.setTable(rebuilt) } catch (eSet) { emptyTableFailClosed(event, name, 'setTable', eSet); return }

    STATS.changed++
    STATS.removed += local.removed
    STATS.bookEntries += local.bookEntries
    STATS.tableMending += local.mending
    console.info(TAG + ' ' + name + ' → 인첸트 ' + local.removed + '개 제거' +
      (local.bookEntries > 0 ? ' · 마법부여책 ' + local.bookEntries + '개를 일반 책으로' : '') +
      (local.mending > 0 ? ' · 수선 ' + local.mending + '개 제거' : '') +
      (local.books > 0 ? ' (책 인첸트 ' + local.books + '개는 유지)' : ''))
  }

  // ═════════════════════════════════════════════════════════════
  // L1 연결 — NativeEvents(네오포지 게임 버스) + LootTableLoadEvent
  // ═════════════════════════════════════════════════════════════
  ;(function registerLootTableHook() {
    if (!LOOT_TABLE_READY) return

    var EventClass = null
    try { EventClass = Java.loadClass('net.neoforged.neoforge.event.LootTableLoadEvent') } catch (eC) { EventClass = null }
    if (!EventClass) {
      console.error(TAG + ' LootTableLoadEvent 클래스를 찾지 못했습니다 — L1(상자·낚시 루트)은 꺼집니다.')
      return
    }
    if (typeof NativeEvents === 'undefined' || !NativeEvents || !NativeEvents.onEvent) {
      console.error(TAG + ' NativeEvents 가 없습니다 — L1(상자·낚시 루트)은 꺼집니다.')
      return
    }
    NativeEvents.onEvent(EventClass, function (event) {
      try { onLootTableLoad(event) } catch (e) {
        logTableFail('?', 'handler', e)
      }
    })
  })()

  // ═════════════════════════════════════════════════════════════
  // L2 — 몹이 스폰할 때 들고/입고 나온 장비
  // ═════════════════════════════════════════════════════════════
  function entityOf(event) {
    try { var e1 = event.getEntity(); if (e1 != null) return e1 } catch (eA) {}
    try { return event.entity } catch (eB) {}
    return null
  }

  function isType(entity, cls) {
    if (entity == null || cls == null) return false
    try { return entity instanceof cls } catch (e) { return false }
  }

  EntityEvents.spawned(function (event) {
    try {
      var ent = entityOf(event)
      if (ent == null) return
      if (isType(ent, McPlayer)) return // 플레이어(접속·리스폰) 장비는 그대로
      if (McLivingEntity != null && !isType(ent, McLivingEntity)) return // 몹이 아니면(아이템·화살 등) 넘어간다
      var slots = null
      // LivingEntity 클래스를 못 읽은 경우에도 여기서 걸러진다(없는 메서드 → 예외 → 통과)
      try { slots = ent.getAllSlots() } catch (eP) { return }
      if (slots == null) return
      var it = slots.iterator()
      while (it.hasNext()) {
        var st = it.next()
        var r = stripStack(st)
        if (r === 1) STATS.spawnStripped++
        else if (r === 3 || r === 4) STATS.spawnMending++
        else if (r === 2) {
          // 몹 장비 칸은 새 아이템으로 갈아 끼우기 어려워서 마법만 뗀다 (일반 책으로 교체는 L3 드롭에서)
          if (stripBookInPlace(st)) STATS.spawnBooks++
          else r = 5
        }
        if (r === 5) {
          // 인첸트를 떼지 못했으면 장비 자체를 없앤다 (fail-closed)
          try { st.setCount(0); STATS.spawnRemoved++ } catch (eKill) {
            warnOnce('spawnKill', '인첸트 장비를 없애지 못했습니다: ' + shortErr(eKill))
          }
        }
      }
    } catch (e) {
      warnOnce('spawned', '스폰 장비 정리 실패: ' + shortErr(e))
    }
  })

  // ═════════════════════════════════════════════════════════════
  // L3 — 몹이 떨어뜨린 아이템 (최후 안전망)
  // ═════════════════════════════════════════════════════════════
  EntityEvents.drops(function (event) {
    try {
      var ent = entityOf(event)
      if (isType(ent, McPlayer)) return // 플레이어 사망 드롭은 절대 건드리지 않는다
      var list = null
      try { list = event.getDrops() } catch (eL) { list = null }
      if (list == null) return
      var n = 0
      try { n = list.size() } catch (eS) { n = 0 }
      // 뒤에서부터 — fail-closed 로 드롭을 뺄 때 인덱스가 밀리지 않게
      for (var i = n - 1; i >= 0; i--) {
        var ie = null
        try { ie = list.get(i) } catch (eG) { ie = null }
        if (ie == null) continue
        var st = null
        try { st = ie.getItem() } catch (eI) { st = null }
        if (st == null) continue
        var r = stripStack(st)
        if (r === 1) { STATS.dropStripped++; continue }
        if (r === 3 || r === 4) { STATS.dropMending++; continue }
        if (r === 2) {
          if (replaceWithPlainBook(ie, st)) { STATS.dropBooks++; continue }
          if (stripBookInPlace(st)) { STATS.dropBooksStripped++; continue }
          r = 5
        }
        if (r === 5) {
          // 인첸트를 떼지 못했으면 드롭 자체를 뺀다 (fail-closed)
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eRm) { dropped = false }
          if (!dropped) {
            try { list.remove(i); dropped = true } catch (eRm2) { dropped = false }
          }
          if (dropped) STATS.dropRemoved++
          else warnOnce('dropKill', '인첸트 드롭을 빼지 못했습니다.')
        }
      }
    } catch (e) {
      warnOnce('drops', '드롭 정리 실패: ' + shortErr(e))
    }
  })

  // ═════════════════════════════════════════════════════════════
  // L4 — 주민·떠돌이 상인의 마법부여 책 거래
  //   거래 창은 이 이벤트(EntityInteract) 뒤에 열리고, 그때 쓰는 목록이 getOffers() 다.
  //   그래서 이미 책 거래가 만들어진 기존 주민도 창을 열기 전에 정리된다.
  // ═════════════════════════════════════════════════════════════
  // 오퍼 목록에서 마법부여 책 + 인첸트 장비 결과 거래를 지운다.
  //   예전에는 책만 막아서 대장장이 주민의 인첸트 다이아 장비 거래가 그대로였다.
  //   fsys_* 보호 장비(플레이어 시스템 장비)를 파는 거래는 수선만 떼고 남긴다.
  //   돌려주는 값: { books, enchanted, failed } — failed>0 이면 거래 자체를 막아야 한다.
  function filterMerchantOffers(offers) {
    var out = { books: 0, enchanted: 0, failed: 0 }
    if (offers == null) return out
    var n = 0
    try { n = offers.size() } catch (eN) { return out }
    if (!(n > 0)) return out

    var dead = [] // { offer, isBook }
    for (var i = 0; i < n; i++) {
      var offer = null
      try { offer = offers.get(i) } catch (eG) { offer = null }
      if (offer == null) continue
      var res = null
      try { res = offer.getResult() } catch (eR) { res = null }
      if (res == null) continue
      var isBook = isEnchantedBookStack(res)
      if (!isBook && !hasAnyEnchant(res)) continue
      if (isProtected(res)) {
        // 보호 장비는 수선만 떼고 거래 유지 — 수선이 안 떨어지면 그 거래를 지운다
        stripBlockedFromComponent(res, McDataComponents.ENCHANTMENTS)
        stripBlockedFromComponent(res, McDataComponents.STORED_ENCHANTMENTS)
        var mendingLeft = false
        try {
          var entries = []
          var comps = [McDataComponents.ENCHANTMENTS, McDataComponents.STORED_ENCHANTMENTS]
          for (var ci = 0; ci < comps.length; ci++) {
            var got = res.getOrDefault(comps[ci], McItemEnch.EMPTY)
            if (!got) continue
            var it = got.keySet().iterator()
            while (it.hasNext()) {
              if (isBlockedEnchantId(String(holderIdOf(it.next()) || ''))) mendingLeft = true
            }
          }
        } catch (eCheck) { mendingLeft = true }
        if (!mendingLeft) continue
      }
      dead.push({ offer: offer, isBook: isBook })
    }
    if (dead.length === 0) return out

    for (var j = 0; j < dead.length; j++) {
      var removedOne = false
      try {
        // MerchantOffers extends ArrayList → remove(Object) 로 그 오퍼만 뺀다
        removedOne = !!offers.remove(dead[j].offer)
      } catch (eRm) {
        warnOnce('merchantRemove', '인첸트 거래를 지우지 못했습니다: ' + shortErr(eRm))
        removedOne = false
      }
      if (removedOne) {
        if (dead[j].isBook) out.books++
        else out.enchanted++
      } else {
        out.failed++
      }
    }
    return out
  }

  function onEntityInteract(event) {
    if (!BLOCK_MERCHANT_BOOKS) return
    var target = null
    try { target = event.getTarget() } catch (eT) { return }
    if (target == null) return

    // 상인이 아니면 getOffers 가 없어서 예외 → 그냥 지나간다 (instanceof 없이 확인)
    var offers = null
    try { offers = target.getOffers() } catch (eO) { return }
    if (offers == null) return

    STATS.merchantOpens++
    var res = filterMerchantOffers(offers)
    if (res.books > 0 || res.enchanted > 0) {
      STATS.merchantBooks += res.books
      STATS.merchantEnchanted += res.enchanted
      console.info(TAG + ' 상인 거래 — 마법부여 책 ' + res.books + '개 · 인첸트 장비 ' + res.enchanted + '개 차단')
    }
    if (res.failed > 0) {
      // 지우지 못한 인첸트 거래가 남아 있으면 거래 창 자체를 막는다 (fail-closed)
      var cancelled = false
      try { event.setCanceled(true); cancelled = true } catch (eCancel) {}
      if (!cancelled) { try { event.setCancelled(true); cancelled = true } catch (eCancel2) {} }
      console.error(TAG + ' 상인 거래 — 인첸트 거래 ' + res.failed + '개를 지우지 못해 거래를 ' +
        (cancelled ? '막았습니다.' : '막지 못했습니다.'))
    }
  }

  ;(function registerMerchantHook() {
    if (!BLOCK_MERCHANT_BOOKS) return

    var EventClass = null
    try {
      EventClass = Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract')
    } catch (eC) { EventClass = null }
    if (!EventClass) {
      console.error(TAG + ' PlayerInteractEvent$EntityInteract 를 찾지 못했습니다 — 주민 마법부여 책 거래 차단은 꺼집니다.')
      return
    }
    if (typeof NativeEvents === 'undefined' || !NativeEvents || !NativeEvents.onEvent) {
      console.error(TAG + ' NativeEvents 가 없습니다 — 주민 마법부여 책 거래 차단은 꺼집니다.')
      return
    }
    NativeEvents.onEvent(EventClass, function (event) {
      try { onEntityInteract(event) } catch (e) {
        warnOnce('interact', '상인 거래 정리 실패: ' + shortErr(e))
      }
    })
  })()

  // ═════════════════════════════════════════════════════════════
  // 요약 로그 · /루트인첸
  // ═════════════════════════════════════════════════════════════
  ServerEvents.loaded(function (event) {
    try {
      console.info(TAG + ' 루트 정리 — 테이블 ' + STATS.tables + '개 확인 · ' + STATS.changed +
        '개 수정 · 인첸트 함수 ' + STATS.removed + '개 제거 · 마법부여책 ' + STATS.bookEntries +
        '개를 일반 책으로 · 책 인첸트 유지 ' + STATS.books + '개 · 수선 ' +
        (STATS.tableMending + STATS.spawnMending + STATS.dropMending) + '개 제거 · 실패 ' + STATS.fail +
        '개 · 스킵 ' + STATS.skipped + '개 · 부분결과 ' + STATS.partial + '개 · ops대체 ' + STATS.opsFallback + '개 · ' + STATS.ms + 'ms')
      if (STATS.tables === 0 && LOOT_TABLE_READY) {
        console.warn(TAG + ' 루트 테이블 로드 이벤트가 아직 없었습니다. 이번 실행은 L2/L3/L4만 적용되니, ' +
          '한 번 /reload 하거나 서버를 다시 켜 주세요. (그 뒤 /루트인첸 으로 확인)')
      }
    } catch (e) {}
  })

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    var root = C.literal('루트인첸')
    root.requires(function (source) { return source.hasPermission(2) })
    root.executes(function (ctx) {
      var p = null
      try { p = ctx.source.player } catch (eP) { p = null }
      if (!p) return 0
      try {
        p.tell(Text.gold('[루트인첸] 인첸트·마법부여 책 차단 현황'))
        p.tell(Text.gray('  L1 루트 테이블 : ' + STATS.tables + '개 확인 · ' + STATS.changed +
          '개 수정 · 인첸트 ' + STATS.removed + '개 제거'))
        p.tell(Text.gray('  L1 마법부여책 : ' + STATS.bookEntries + '개를 일반 책으로' +
          (STATS.books > 0 ? ' (책 인첸트 유지 ' + STATS.books + '개)' : '')))
        p.tell(Text.gray('  L2 몹 스폰 장비 : ' + STATS.spawnStripped + '개 정리 · 책 ' + STATS.spawnBooks + '개'))
        p.tell(Text.gray('  L3 몹 드롭      : ' + STATS.dropStripped + '개 정리 · 책 ' +
          (STATS.dropBooks + STATS.dropBooksStripped) + '개'))
        p.tell(Text.gray('  수선(수선) 제거 : 테이블 ' + STATS.tableMending + ' · 몹 스폰 ' + STATS.spawnMending +
          ' · 몹 드롭 ' + STATS.dropMending + '개'))
        p.tell(Text.gray('  L4 상인 거래    : 책 ' + STATS.merchantBooks + '개 · 인첸트 장비 ' + STATS.merchantEnchanted +
          '개 차단 (상인 ' + STATS.merchantOpens + '명 확인)'))
        p.tell(Text.gray('  fail-closed     : 빈 테이블 ' + STATS.tableEmptied + ' · 몹 장비 제거 ' + STATS.spawnRemoved +
          ' · 드롭 제거 ' + STATS.dropRemoved + '개'))
        p.tell(Text.gray('  L1 소요 시간 : ' + STATS.ms + 'ms'))
        p.tell(Text.gray('  스킵 ' + STATS.skipped + '개 (홀더 검증 — 조건 참조만 든 테이블)'))
        p.tell(Text.gray('  실패 ' + STATS.fail + '개' +
          (STATS.failNames.length > 0 ? ' — ' + STATS.failNames.slice(0, 6).join(', ') : '')))
        if (STATS.tables === 0) {
          p.tell(Text.gray('  · 테이블 로드가 아직 없었습니다. /reload 한 번 뒤에 다시 확인해 주세요.'))
        }
      } catch (eTell) {}
      return 1
    })
    event.register(root)
  })

  console.info(TAG + ' 준비 완료 — L1 루트 테이블(' + (LOOT_TABLE_READY ? '켜짐' : '꺼짐') +
    ') · L2 몹 스폰 장비 · L3 몹 드롭 · L4 상인 거래(' + (BLOCK_MERCHANT_BOOKS ? '켜짐' : '꺼짐') +
    ') · 책 유지=' + KEEP_BOOKS)
})()
