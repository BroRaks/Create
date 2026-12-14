// kubejs/server_scripts/NoLootEnchant_v1.js
// 🛡️ 인첸트된 장비가 '루트·드롭'으로 나오지 않게 막는 서버 스크립트 (v1)
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   이 서버는 바닐라 마법부여대·모루를 막고 직접 만든 시스템(모루 강화 Forge · 마력 각인)으로
//   인첸트를 대신합니다(Forge_Server_v8.js / Engrave_Server_v1.js).
//   그런데 구조물 상자·유적·엔더시티·낚시·몹 장비 같은 '루트'로는 인첸트된 다이아 장비가
//   그대로 나와서, 각인을 하지 않고도 인첸트 장비를 얻는 길이 남아 있었습니다.
//   형락님 요청(2026-12-15): "인첸트되어있는 장비 안나오게"
//
// ── 어떻게 막는가 (3중) ─────────────────────────────────────────
//   L1 루트 테이블  LootTableLoadEvent — 모든 루트 테이블을 '로드되는 순간' JSON 으로 바꿔
//                   enchant_randomly / enchant_with_levels / set_enchantments 함수를 지우고
//                   다시 테이블로 만들어 갈아끼웁니다(event.setTable).
//                   → 유적·엔더시티·요새·광산·고대도시 상자, 낚시, 선물, 시련의 회랑 몹 장비까지 한 번에.
//   L2 몹 스폰      EntityEvents.spawned — 몹이 들고/입고 나온 장비의 minecraft:enchantments 컴포넌트 제거
//   L3 몹 드롭      EntityEvents.drops   — 떨어진 아이템에 남은 enchantments 컴포넌트 제거 (최후 안전망)
//
// ── 건드리지 않는 것 (중요) ────────────────────────────────────
//   · 마법부여 책 : 루트의 book 엔트리(minecraft:book → enchant_* 로 enchanted_book 이 됨)는
//                   '장비'가 아니라서 그대로 둡니다. → 아래 KEEP_BOOKS = false 로 바꾸면 책까지 막힙니다.
//   · 플레이어 장비 : custom_data 에 fsys_* (fsys_grade · fsys_enh · fsys_lock · fsys_seal1~6 …
//                   Forge/각인 시스템이 붙인 키)가 하나라도 있으면 절대 건드리지 않습니다.
//   · 플레이어 사망 드롭 : EntityEvents.drops 는 플레이어에게도 오기 때문에, 플레이어면 그냥 지나갑니다.
//   · 마법부여 책의 stored_enchantments 컴포넌트, set_components 의 trim(장식) 같은 다른 컴포넌트는
//     통째로 지우지 않고 enchantments 키만 뺍니다.
//
// ── 확인한 사실 (2026-12-15, 이 팩의 jar·공식 매핑 직접 확인) ────
//   · KubeJS 2101.7.2(1.21.1) 에는 루트 테이블 수정용 ServerEvents 가 없습니다(LootJS 미설치).
//     → NativeEvents.onEvent(네오포지 이벤트) + LootTableLoadEvent(21.1.268 실존) 로 처리합니다.
//   · LootTable.DIRECT_CODEC 이 데이터팩이 루트 테이블을 읽을 때 쓰는 그 코덱입니다(LootDataType 의 필드 d 참조).
//     그래서 encode → JSON 수정 → parse 왕복이 원본과 같은 형식입니다.
//   · 인첸트 함수를 실제로 들고 있는 루트 테이블: 바닐라 1183개 중 61개 테이블(함수 109개),
//     모드(FarmersDelight) 4개 테이블. 그중 책(book) 엔트리 31개는 남기고 장비 78개를 지웁니다.
//
// ── 로그/확인 ──────────────────────────────────────────────────
//   logs/kubejs/server.log → [NoLootEnchant] 로 시작하는 줄
//   인게임: /루트인첸 (OP 2) — 몇 개 테이블을 고쳤고 몇 개를 막았는지 요약
(() => {
  var TAG = '[NoLootEnchant]'

  // ── 설정 ─────────────────────────────────────────────────────
  // 책(minecraft:book → enchanted_book)까지 막고 싶으면 false 로 바꾸세요.
  var KEEP_BOOKS = true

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

  // 이 컴포넌트가 붙은 아이템 = 플레이어가 만든/강화한/각인한 장비 → 손대지 않는다.
  var FSYS_PREFIX = 'fsys'

  // ── 통계 ─────────────────────────────────────────────────────
  var STATS = {
    tables: 0,     // LootTableLoadEvent 로 본 테이블 수
    changed: 0,    // 실제로 갈아끼운 테이블 수
    removed: 0,    // 지운 인첸트 함수 수
    books: 0,      // 책이라서 남긴 인첸트 함수 수
    fail: 0,       // encode/parse/set 실패
    failNames: [],
    spawnStripped: 0, // L2 에서 인첸트를 뗀 장비 수
    dropStripped: 0,  // L3 에서 인첸트를 뗀 아이템 수
    ms: 0             // L1 이 테이블을 훑는 데 쓴 시간(ms) — 서버 시작이 느려지면 이 값을 본다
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
  var McDataComponents = loadClass('net.minecraft.core.component.DataComponents')
  var McLivingEntity = loadClass('net.minecraft.world.entity.LivingEntity')
  var McPlayer = loadClass('net.minecraft.world.entity.player.Player')

  var LOOT_TABLE_READY = !!(McLootTable && McRegistryOps && McJsonOps && McJsonArray)

  if (!LOOT_TABLE_READY) {
    console.error(TAG + ' 루트 테이블을 고칠 클래스를 찾지 못했습니다 — L1(상자·낚시 루트)은 꺼지고 L2/L3(몹 장비·드롭)만 돕니다.')
  }
  if (!McDataComponents) {
    console.error(TAG + ' DataComponents 를 찾지 못했습니다 — 인첸트 컴포넌트를 뗄 수 없습니다(이 파일은 아무것도 하지 않습니다).')
  }

  var newJsonArray = function () { return McJsonArray ? new McJsonArray() : null }

  // ═════════════════════════════════════════════════════════════
  // 공통 — 플레이어 장비 보호 / 인첸트 떼기
  // ═════════════════════════════════════════════════════════════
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

  // 아이템 하나에서 인첸트를 떼면 true
  function stripStack(stack) {
    if (!McDataComponents || stack == null) return false
    try { if (stack.isEmpty()) return false } catch (e0) { return false }
    var enchanted = false
    try { enchanted = !!stack.isEnchanted() } catch (e1) { enchanted = false }
    if (!enchanted) return false
    if (isProtected(stack)) return false
    try {
      stack.remove(McDataComponents.ENCHANTMENTS)
      return true
    } catch (e2) {
      warnOnce('strip', '인첸트를 떼지 못했습니다: ' + shortErr(e2))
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

      // ① 인첸트를 붙이는 함수
      if (BLOCKED_FUNCS[path] === 1) {
        if (isBook && KEEP_BOOKS) { kept.add(f); books++; continue }
        removed++
        continue
      }

      // ② set_components 로 enchantments 를 직접 넣는 경우 (책은 그대로)
      if (path === 'set_components' && !isBook && fo.has('components')) {
        var compsEl = fo.get('components')
        if (isObj(compsEl)) {
          var comps = compsEl.getAsJsonObject()
          if (comps.has('minecraft:enchantments')) {
            try {
              comps.remove('minecraft:enchantments')
              removed++
              if (comps.size() === 0) continue // 넣을 게 없어진 함수는 통째로 버린다
            } catch (eComp) {
              warnOnce('components', 'set_components 정리 실패: ' + shortErr(eComp))
            }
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
      cleanFunctions(obj, isBookEntry(obj), stats)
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

  function logTableFail(name, stage, err) {
    STATS.fail++
    if (STATS.failNames.length < 30) STATS.failNames.push(name + '(' + stage + ')')
    if (STATS.fail <= 10) {
      console.warn(TAG + ' ' + name + ' — ' + stage + ' 실패, 이 테이블은 원본 그대로 둡니다: ' + shortErr(err))
    }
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

    var ops = null
    try { ops = McRegistryOps.create(McJsonOps.INSTANCE, event.getRegistries()) } catch (eO) {
      logTableFail(name, 'registryOps', eO)
      return
    }

    // ① 테이블 → JSON
    var json = null
    try {
      var enc = McLootTable.DIRECT_CODEC.encodeStart(ops, table)
      var opt = enc.result()
      if (opt != null && opt.isPresent()) json = opt.get()
      else { logTableFail(name, 'encode', enc); return }
    } catch (eEn) { logTableFail(name, 'encode', eEn); return }

    // ② 인첸트 함수 지우기 (실제로 지운 게 있을 때만 되돌린다)
    var local = { removed: 0, books: 0 }
    try { walkNode(json, local) } catch (eW) { logTableFail(name, 'walk', eW); return }
    STATS.books += local.books
    if (local.removed <= 0) return

    // ③ JSON → 테이블
    var rebuilt = null
    try {
      var dec = McLootTable.DIRECT_CODEC.parse(ops, json)
      var opt2 = dec.result()
      if (opt2 != null && opt2.isPresent()) rebuilt = opt2.get()
      else { logTableFail(name, 'decode', dec); return }
    } catch (eDe) { logTableFail(name, 'decode', eDe); return }

    // ④ 갈아끼운다
    try { event.setTable(rebuilt) } catch (eSet) { logTableFail(name, 'setTable', eSet); return }

    STATS.changed++
    STATS.removed += local.removed
    console.info(TAG + ' ' + name + ' → 인첸트 함수 ' + local.removed + '개 제거' +
      (local.books > 0 ? ' (마법부여 책 ' + local.books + '개는 유지)' : ''))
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
    NativeEvents.onEvent(EventClass, event => {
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

  EntityEvents.spawned(event => {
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
        if (stripStack(it.next())) STATS.spawnStripped++
      }
    } catch (e) {
      warnOnce('spawned', '스폰 장비 정리 실패: ' + shortErr(e))
    }
  })

  // ═════════════════════════════════════════════════════════════
  // L3 — 몹이 떨어뜨린 아이템 (최후 안전망)
  // ═════════════════════════════════════════════════════════════
  EntityEvents.drops(event => {
    try {
      var ent = entityOf(event)
      if (isType(ent, McPlayer)) return // 플레이어 사망 드롭은 절대 건드리지 않는다
      var list = null
      try { list = event.getDrops() } catch (eL) { list = null }
      if (list == null) return
      var n = 0
      try { n = list.size() } catch (eS) { n = 0 }
      for (var i = 0; i < n; i++) {
        var ie = null
        try { ie = list.get(i) } catch (eG) { ie = null }
        if (ie == null) continue
        var st = null
        try { st = ie.getItem() } catch (eI) { st = null }
        if (stripStack(st)) STATS.dropStripped++
      }
    } catch (e) {
      warnOnce('drops', '드롭 정리 실패: ' + shortErr(e))
    }
  })

  // ═════════════════════════════════════════════════════════════
  // 요약 로그 · /루트인첸
  // ═════════════════════════════════════════════════════════════
  ServerEvents.loaded(event => {
    try {
      console.info(TAG + ' 루트 정리 — 테이블 ' + STATS.tables + '개 확인 · ' + STATS.changed +
        '개 수정 · 인첸트 함수 ' + STATS.removed + '개 제거 · 마법부여 책 유지 ' + STATS.books +
        '개 · 실패 ' + STATS.fail + '개 · ' + STATS.ms + 'ms')
      if (STATS.tables === 0 && LOOT_TABLE_READY) {
        console.warn(TAG + ' 루트 테이블 로드 이벤트가 아직 없었습니다. 이번 실행은 L2/L3만 적용되니, ' +
          '한 번 /reload 하거나 서버를 다시 켜 주세요. (그 뒤 /루트인첸 으로 확인)')
      }
    } catch (e) {}
  })

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    var root = C.literal('루트인첸')
    root.requires(source => source.hasPermission(2))
    root.executes(ctx => {
      var p = null
      try { p = ctx.source.player } catch (eP) { p = null }
      if (!p) return 0
      try {
        p.tell(Text.gold('[루트인첸] 인첸트 장비 차단 현황'))
        p.tell(Text.gray('  L1 루트 테이블 : ' + STATS.tables + '개 확인 · ' + STATS.changed +
          '개 수정 · 인첸트 함수 ' + STATS.removed + '개 제거 · 책 유지 ' + STATS.books + '개'))
        p.tell(Text.gray('  L2 몹 스폰 장비 : ' + STATS.spawnStripped + '개 정리'))
        p.tell(Text.gray('  L3 몹 드롭      : ' + STATS.dropStripped + '개 정리'))
        p.tell(Text.gray('  L1 소요 시간 : ' + STATS.ms + 'ms'))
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
    ') · L2 몹 스폰 장비 · L3 몹 드롭 · 책 유지=' + KEEP_BOOKS)
})()
