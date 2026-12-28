// kubejs/server_scripts/NoMending_v1.js
// 🚫 수선(minecraft:mending) 완전 제거 — 서버에 수선이 존재하지 않게
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 요청(2026-12-15): "각인에 수선은 빼버려 서버에 수선은 존재안하게해야해"
//   각인 후보표(Forge_Shared_v5.js ENCH · KIND_ENCHANTS)에서는 수선을 뺐지만,
//   그것만으로는 이미 새겨진 장비(fsys_seal1~6 의 minecraft:mending@1)와
//   minecraft:enchantments 컴포넌트에 붙어 있는 수선이 그대로 남습니다.
//   그래서 이 파일이 그 둘을 실제로 지웁니다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   · 장비  : minecraft:enchantments 에서 minecraft:mending 만 빼고 나머지 마법부여는 그대로
//   · 마법부여 책 : minecraft:stored_enchantments 에서 수선만 빼고, 남는 마법이 없으면 일반 책으로
//   · 각인 칸 : custom_data 의 fsys_seal1~6 중 수선 칸을 빈 문자열("")로 (다른 칸은 그대로)
//   · 강화·등급·잠금(fsys_enh/fsys_grade/fsys_lock)은 절대 건드리지 않습니다.
//
// ── 언제 도나 ──────────────────────────────────────────────────
//   1) 접속할 때 (PlayerEvents.loggedIn) — 인벤토리 + 엔더 상자 한 번
//   2) 플레이 중 2초마다 (PlayerEvents.tick, 40틱) — 인벤토리 + 엔더 상자를 훑어 남은 수선 정리
//   3) OP 명령 /수선정리 — 지금 바로 내 인벤토리·엔더 상자를 정리하고 결과를 채팅으로
//   루트·몹·상인 쪽은 NoLootEnchant_v2.js 가, 각인 후보 쪽은 Forge_Shared_v5.js 가 막습니다.
//
// ── 로그 ──────────────────────────────────────────────────────
//   logs/kubejs/server.log → [NoMending] 으로 시작하는 줄 (정리한 개수 요약)
(() => {
  var TAG = '[NoMending]'

  // 서버에서 쓰지 않는 마법부여 — Forge_Shared_v5.js 의 BLOCKED_ENCHANTS 와 같은 목록입니다.
  //   (startup 스크립트가 없거나 달라도 이 파일 하나로 수선은 지워집니다)
  var BLOCKED = {
    'minecraft:mending': 1,
    // 2026-12-29: Epic Fight 자체 인챈트 4종 — 인벤토리·엔더 상자·각인 칸에서도 정리
    'epicfight:armor_piercing': 1,
    'epicfight:impactful': 1,
    'epicfight:lightweight': 1,
    'epicfight:unshakable': 1
  }

  var MENDING_ID = 'minecraft:mending'
  var ENCHANTED_BOOK_ID = 'minecraft:enchanted_book'
  var BOOK_ID = 'minecraft:book'

  // custom_data 각인 칸 키 (Forge_Shared_v5.js 의 F.KEY_SEAL1~6 과 같은 이름)
  var SEAL_KEYS = ['fsys_seal1', 'fsys_seal2', 'fsys_seal3', 'fsys_seal4', 'fsys_seal5', 'fsys_seal6']

  // 플레이어 인벤토리 칸 수 (0~35 가방, 36~39 갑옷, 40 왼손) — Forge_Server_v9.js 와 같은 값
  var INV_SIZE = 41
  var ENDER_SIZE = 27

  // ── 통계 ─────────────────────────────────────────────────────
  var STATS = {
    ench: 0,     // 장비 인첸트 컴포넌트에서 뺀 수선 수
    books: 0,    // 마법부여 책에서 뺀 수선 수
    plain: 0,    // 수선을 빼고 남는 마법이 없어 일반 책으로 바꾼 수
    seal: 0,     // 비운 각인 칸 수
    nested: 0,   // 셜커·보따리·백팩 내부에서 정리한 수선 수
    items: 0,    // 손본 아이템 수
    sweeps: 0,   // 인벤토리를 훑은 횟수
    ms: 0        // 마지막 훑기 소요 시간(ms)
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
  // 자바 클래스 (없으면 이 파일은 조용히 아무것도 하지 않는다)
  // ═════════════════════════════════════════════════════════════
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }

  var McDataComponents = loadClass('net.minecraft.core.component.DataComponents')
  var McItemEnch = loadClass('net.minecraft.world.item.enchantment.ItemEnchantments')
  var McItemEnchMutable = loadClass('net.minecraft.world.item.enchantment.ItemEnchantments$Mutable')
  var McCustomData = loadClass('net.minecraft.world.item.component.CustomData')
  var McBuiltInRegistries = loadClass('net.minecraft.core.registries.BuiltInRegistries')
  // 컨테이너 내부(셜커 상자·보따리·백팩) 재귀 정리용 — 없으면 그 경로만 꺼진다
  var McItemContainerContents = loadClass('net.minecraft.world.item.component.ItemContainerContents')
  var McBundleContents = loadClass('net.minecraft.world.item.component.BundleContents')
  var McItemStack = loadClass('net.minecraft.world.item.ItemStack')
  var McArrayList = loadClass('java.util.ArrayList')
  var McBackpackWrapper = loadClass('net.p3pp3rf1y.sophisticatedbackpacks.backpack.wrapper.BackpackWrapper')
  var McCuriosApi = loadClass('top.theillusivec4.curios.api.CuriosApi')

  var COMPONENT_READY = !!(McDataComponents && McItemEnch)
  var CUSTOM_READY = !!(McDataComponents && McCustomData)

  if (!COMPONENT_READY) {
    console.error(TAG + ' DataComponents·ItemEnchantments 를 찾지 못했습니다 — 인첸트 컴포넌트의 수선은 지울 수 없습니다(각인 칸만 정리합니다).')
  }
  if (!CUSTOM_READY) {
    warnOnce('custom', 'CustomData 를 찾지 못했습니다 — 각인 칸(fsys_seal)의 수선은 Forge_Server 쪽에서만 정리됩니다.')
  }

  // ═════════════════════════════════════════════════════════════
  // 공통 — id 정리 · 비었는지 · 아이템 id
  // ═════════════════════════════════════════════════════════════
  function normId(id) {
    var s = String(id === undefined || id === null ? '' : id).trim().toLowerCase()
    if (!s) return ''
    if (s.indexOf(':') < 0) s = 'minecraft:' + s
    return s
  }

  function isBlocked(id) {
    var key = normId(id)
    if (!key) return false
    return BLOCKED[key] === 1
  }

  function isEmptyStack(stack) {
    if (stack === undefined || stack === null) return true
    try { return !!stack.isEmpty() } catch (e) {}
    try { return Number(stack.count) <= 0 } catch (e2) {}
    return false
  }

  function itemIdOf(stack) {
    if (!stack || !McBuiltInRegistries) return ''
    try {
      var item = stack.getItem()
      var key = McBuiltInRegistries.ITEM.getKey(item)
      return key === null || key === undefined ? '' : String(key)
    } catch (e) { return '' }
  }

  function countOf(stack) {
    if (!stack) return 1
    try { return Math.max(1, Math.floor(Number(stack.getCount()) || 1)) } catch (e) {}
    try { return Math.max(1, Math.floor(Number(stack.count) || 1)) } catch (e2) {}
    return 1
  }

  // Holder → 'minecraft:mending'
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

  // ═════════════════════════════════════════════════════════════
  // 인첸트 컴포넌트에서 수선만 빼기
  //   · 읽기 : stack.getOrDefault(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY)
  //   · 쓰기 : 컴포넌트를 비우고(remove) 남길 것만 stack.enchant(Holder, lv) 로 다시 붙인다
  //            (1.21.1 의 ItemStack#enchant 는 마법부여 책이면 STORED_ENCHANTMENTS 에 씁니다)
  // ═════════════════════════════════════════════════════════════
  function readEnchEntries(stack, comp) {
    var out = []
    if (!COMPONENT_READY || !stack || !comp) return out
    try {
      var got = stack.getOrDefault(comp, McItemEnch.EMPTY)
      if (!got) return out
      var keys = got.keySet()
      var it = keys.iterator()
      while (it.hasNext()) {
        var h = it.next()
        var id = holderIdOf(h)
        var lv = 1
        try { lv = Math.max(1, Math.floor(Number(got.getLevel(h)) || 1)) } catch (eLv) { lv = 1 }
        // id 를 못 읽은 항목을 그냥 빼면 재부착 때 조용히 삭제된다 — unknown 으로 표시해 중단시킨다
        out.push({ holder: h, id: id, lv: lv, unknown: !id })
      }
    } catch (e) {
      warnOnce('read', '인첸트 컴포넌트를 읽지 못했습니다: ' + shortErr(e))
    }
    return out
  }

  // 컴포넌트 하나에서 막은 마법부여만 뺀다. 뺀 개수를 돌려준다 (0 = 그대로).
  function stripBlockedFromComponent(stack, comp) {
    if (!COMPONENT_READY || !stack || !comp) return 0
    var entries = readEnchEntries(stack, comp)
    if (entries.length === 0) return 0

    var keep = []
    var removed = 0
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].unknown) {
        warnOnce('unknownEnch', 'id를 읽을 수 없는 마법부여가 있어 수선 정리를 중단합니다 (다른 마법부여 삭제 방지).')
        return 0
      }
      if (isBlocked(entries[i].id)) removed++
      else keep.push(entries[i])
    }
    if (removed === 0) return 0

    // 다시 붙이기가 실패하면 되돌릴 수 있도록 원본 컴포넌트를 잡아 둔다 (마법부여를 잃지 않는 쪽)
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
        warnOnce('mutable', '인첸트 컴포넌트를 다시 만들지 못했습니다: ' + shortErr(eMut))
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
        warnOnce('clear', '인첸트 컴포넌트를 비우지 못했습니다: 수선을 그대로 둡니다.')
        return 0
      }
      for (var k2 = 0; k2 < keep.length; k2++) {
        try {
          stack.enchant(keep[k2].holder, keep[k2].lv)
        } catch (e2) {
          warnOnce('apply', '인첸트를 다시 붙이지 못했습니다 ' + keep[k2].id + ': ' + shortErr(e2))
          try { stack.enchant(keep[k2].holder, keep[k2].lv) } catch (e3) {}
        }
      }
    }

    // 되읽어 확인 — 수선이 사라졌고, 남긴 마법부여가 id·레벨까지 정확히 그대로인지
    //   (개수만 세면 다른 마법부여로 바뀌거나 레벨이 달라져도 통과해 버린다)
    var after = readEnchEntries(stack, comp)
    var still = false
    var kept = 0
    var want = {}
    for (var w = 0; w < keep.length; w++) {
      var wk = normId(keep[w].id) + '@' + keep[w].lv
      want[wk] = Number(want[wk] || 0) + 1
    }
    var exact = after.length === keep.length
    for (var j = 0; j < after.length; j++) {
      if (after[j].unknown) { exact = false; continue }
      if (isBlocked(after[j].id)) { still = true; exact = false; continue }
      kept++
      var ak = normId(after[j].id) + '@' + after[j].lv
      if (Number(want[ak] || 0) <= 0) exact = false
      else want[ak] = want[ak] - 1
    }
    if (still || !exact) {
      // 되돌린다 — 수선을 지우다가 다른 마법부여를 잃는 것이 더 나쁘다
      if (snapshot) {
        try { stack.set(comp, snapshot) } catch (eRestore) {
          warnOnce('restore', '원래 인첸트를 되돌리지 못했습니다: ' + shortErr(eRestore))
        }
      }
      warnOnce('verify', still
        ? '수선을 지운 뒤에도 남아 있습니다 — 다음 훑기에서 다시 시도합니다.'
        : ('남긴 마법부여 일부가 다시 붙지 않았습니다 (기대 ' + keep.length + ' / 실제 ' + kept + ') — 원래 값으로 되돌렸습니다.'))
      return 0
    }
    return removed
  }

  // ═════════════════════════════════════════════════════════════
  // 각인 칸(fsys_seal1~6)에서 수선 칸 비우기
  //   형락님 지시: "이미 fsys_seal1~6 에 minecraft:mending@... 이 들어 있는 장비가 있다면
  //               해당 칸을 빈 칸("")으로 정리" — 다른 칸·강화·등급은 그대로
  // ═════════════════════════════════════════════════════════════
  function customTagOf(stack) {
    if (!CUSTOM_READY || !stack) return null
    try {
      var cd = stack.get(McDataComponents.CUSTOM_DATA)
      if (!cd) return null
      if (typeof cd.copyTag === 'function') return cd.copyTag()
      if (cd.tag) return cd.tag
    } catch (e) {
      warnOnce('cdread', 'custom_data 를 읽지 못했습니다: ' + shortErr(e))
    }
    return null
  }

  function sealEnchIdOf(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim()
    if (!s) return ''
    var at = s.lastIndexOf('@')
    var id = at > 0 ? s.substring(0, at) : s
    return normId(id)
  }

  function blankBlockedSeals(stack) {
    if (!CUSTOM_READY) return 0
    var tag = customTagOf(stack)
    if (!tag) return 0

    var changed = 0
    for (var i = 0; i < SEAL_KEYS.length; i++) {
      var raw = ''
      try {
        if (tag.contains(SEAL_KEYS[i])) raw = String(tag.getString(SEAL_KEYS[i]))
      } catch (e1) { raw = '' }
      if (!raw) continue
      if (!isBlocked(sealEnchIdOf(raw))) continue
      try {
        tag.putString(SEAL_KEYS[i], '')
        changed++
      } catch (e2) {
        warnOnce('sealput', '각인 칸을 비우지 못했습니다 ' + SEAL_KEYS[i] + ': ' + shortErr(e2))
      }
    }
    if (changed === 0) return 0

    var wrote = false
    try {
      stack.set(McDataComponents.CUSTOM_DATA, McCustomData.of(tag))
      wrote = true
    } catch (e3) { wrote = false }
    if (!wrote) {
      try {
        stack.set('minecraft:custom_data', tag)
        wrote = true
      } catch (e4) { wrote = false }
    }
    if (!wrote) {
      warnOnce('cdwrite', 'custom_data 를 저장하지 못했습니다 — 다음 훑기에서 다시 시도합니다.')
      return 0
    }

    // 되읽어 확인
    var check = customTagOf(stack)
    if (check) {
      for (var j = 0; j < SEAL_KEYS.length; j++) {
        var left = ''
        try { if (check.contains(SEAL_KEYS[j])) left = String(check.getString(SEAL_KEYS[j])) } catch (e5) { left = '' }
        if (left && isBlocked(sealEnchIdOf(left))) {
          warnOnce('sealverify', '각인 칸을 비운 뒤에도 수선이 남아 있습니다 (다음 훑기에서 다시 시도).')
          return 0
        }
      }
    }
    return changed
  }

  // ═════════════════════════════════════════════════════════════
  // 아이템 한 개 정리 — 결과 요약을 돌려준다
  //   { ench, book, plain, seal, nested } : 각각 뺀 수선 수 / 일반 책으로 바꿔야 하는지
  //   · 책/장비를 가리지 않고 enchantments + stored_enchantments 양쪽을 본다
  //     (수선 책은 stored_enchantments 만 있어 isEnchanted() 가 false 라 예전엔 스윕을 통과했다)
  //   · 셜커 상자(minecraft:container)·보따리(minecraft:bundle_contents)·
  //     Sophisticated Backpacks 내부까지 재귀로 정리한다 (깊이 제한 4)
  // ═════════════════════════════════════════════════════════════
  var MAX_NEST_DEPTH = 4

  function makePlainBook(stack) {
    if (typeof Item === 'undefined' || !Item || !Item.of) return null
    var book = null
    try { book = Item.of(BOOK_ID) } catch (e) { book = null }
    if (!book) return null
    try { book.setCount(countOf(stack)) } catch (e2) {}
    return book
  }

  function mergeInto(out, r) {
    if (!r) return
    out.ench += r.ench
    out.book += r.book
    out.seal += r.seal
    out.nested += r.ench + r.book + r.seal // r 의 합계는 더 깊은 내부까지 이미 포함
    if (r.touched) out.touched = true
  }

  // 자바 List<ItemStack> 안을 정리한다. plain 책 교체까지 여기서 하고, 손댔으면 true.
  function cleanStackList(list, depth, out) {
    if (!list) return false
    var n = 0
    try { n = Math.floor(Number(list.size())) } catch (e) { return false }
    var touched = false
    for (var i = 0; i < n; i++) {
      var inner = null
      try { inner = list.get(i) } catch (e2) { inner = null }
      if (isEmptyStack(inner)) continue
      var r = null
      try { r = cleanStack(inner, depth + 1) } catch (e3) {
        warnOnce('nestedClean', '컨테이너 내부 아이템 정리 실패: ' + shortErr(e3))
        continue
      }
      if (!r || !r.touched) continue
      touched = true
      mergeInto(out, r)
      if (r.plain > 0) {
        var book = makePlainBook(inner)
        if (book) { try { list.set(i, book) } catch (e4) {} }
      }
    }
    return touched
  }

  // 컨테이너(셜커 상자) 칸을 칸 번호 그대로 훑어 정리한다.
  //   { changed, items } — items 는 칸 번호 순서대로 담은 결과 아이템(빈 칸은 EMPTY).
  //   copyInto(NonNullList) 는 Rhino 가 인자를 ArrayList 로 바꿔 넘겨 ClassCastException 이 났고
  //   (2026-12-17 20:57 서버 로그), 그래서 칸 번호로 읽고(getSlots·getStackInSlot)
  //   ArrayList 로 다시 담아 fromItems(List) 로 쓴다.
  function cleanContainerContents(contents, slots, depth, out) {
    var items = new McArrayList()
    var changed = false
    for (var i = 0; i < slots; i++) {
      var inner = null
      try { inner = contents.getStackInSlot(i) } catch (eGet) { inner = null }
      if (isEmptyStack(inner)) { items.add(McItemStack.EMPTY); continue }
      var r = null
      try { r = cleanStack(inner, depth + 1) } catch (eClean) {
        warnOnce('nestedClean', '컨테이너 내부 아이템 정리 실패: ' + shortErr(eClean))
        items.add(inner)
        continue
      }
      if (!r || !r.touched) { items.add(inner); continue }
      changed = true
      mergeInto(out, r)
      if (r.plain > 0) {
        var book = makePlainBook(inner)
        items.add(book || inner)
      } else {
        items.add(inner)
      }
    }
    return { changed: changed, items: items }
  }

  function cleanNested(stack, depth, out) {
    if (depth >= MAX_NEST_DEPTH || !McDataComponents) return
    // 셜커 상자 등 minecraft:container
    try {
      if (McItemContainerContents && McItemStack && McArrayList &&
          stack.has(McDataComponents.CONTAINER)) {
        var contents = stack.get(McDataComponents.CONTAINER)
        if (contents) {
          var slots = -1
          try { slots = Math.floor(Number(contents.getSlots())) } catch (eSlots) { slots = -1 }
          if (slots < 0) {
            warnOnce('containerSlots', '셜커 상자의 칸 수를 읽지 못해 내부 정리를 건너뜁니다.')
          } else {
            var res = cleanContainerContents(contents, slots, depth, out)
            if (res.changed) {
              stack.set(McDataComponents.CONTAINER, McItemContainerContents.fromItems(res.items))
            }
          }
        }
      }
    } catch (e) {
      warnOnce('container', '셜커 상자 내부 수선 정리 실패: ' + shortErr(e))
    }
    // 보따리 minecraft:bundle_contents
    try {
      if (McBundleContents && stack.has(McDataComponents.BUNDLE_CONTENTS)) {
        var bundle = stack.get(McDataComponents.BUNDLE_CONTENTS)
        if (bundle) {
          var items = bundle.itemsCopy()
          if (cleanStackList(items, depth, out)) {
            stack.set(McDataComponents.BUNDLE_CONTENTS, new McBundleContents(items))
          }
        }
      }
    } catch (e2) {
      warnOnce('bundle', '보따리 내부 수선 정리 실패: ' + shortErr(e2))
    }
    // Sophisticated Backpacks — 내용은 월드 저장소에 UUID 로 있어 래퍼로만 접근 가능
    try {
      var id = itemIdOf(stack)
      if (McBackpackWrapper && id.indexOf('sophisticatedbackpacks:') === 0 &&
          typeof McBackpackWrapper.fromExistingData === 'function') {
        var opt = McBackpackWrapper.fromExistingData(stack)
        var wrapper = null
        if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) wrapper = opt.get()
        if (wrapper) {
          cleanBackpackHandler(wrapper.getInventoryHandler(), depth, out)
          try { cleanBackpackHandler(wrapper.getUpgradeHandler(), depth, out) } catch (eUp) {}
        }
      }
    } catch (e3) {
      warnOnce('backpack', '백팩 내부 수선 정리 실패: ' + shortErr(e3))
    }
  }

  // 백팩 인벤토리/업그레이드 핸들러(IItemHandlerModifiable) 한 개 정리
  function cleanBackpackHandler(handler, depth, out) {
    if (!handler) return
    var slots = 0
    try { slots = Math.floor(Number(handler.getSlots())) } catch (e) { return }
    for (var i = 0; i < slots; i++) {
      var inner = null
      try { inner = handler.getStackInSlot(i) } catch (e2) { inner = null }
      if (isEmptyStack(inner)) continue
      var r = null
      try { r = cleanStack(inner, depth + 1) } catch (e3) {
        warnOnce('backpackClean', '백팩 내부 아이템 정리 실패: ' + shortErr(e3))
        continue
      }
      if (!r || !r.touched) continue
      mergeInto(out, r)
      // 핸들러에 다시 써야 저장 핸들러가 돌아 월드 저장소에 반영된다
      try {
        if (r.plain > 0) {
          var book = makePlainBook(inner)
          handler.setStackInSlot(i, book || inner)
        } else {
          handler.setStackInSlot(i, inner)
        }
      } catch (e4) {
        warnOnce('backpackPut', '백팩 내부 정리 결과를 쓰지 못했습니다: ' + shortErr(e4))
      }
    }
  }

  function cleanStack(stack, depth) {
    var d = Math.floor(Number(depth) || 0)
    var out = { ench: 0, book: 0, plain: 0, seal: 0, nested: 0, touched: false }
    if (isEmptyStack(stack)) return out

    var id = itemIdOf(stack)
    var isBook = id === ENCHANTED_BOOK_ID

    if (COMPONENT_READY) {
      // 책이든 장비든 양쪽 컴포넌트 모두 — 반대쪽에 붙은 수선도 남기지 않는다
      out.ench = stripBlockedFromComponent(stack, McDataComponents.ENCHANTMENTS)
      out.book = stripBlockedFromComponent(stack, McDataComponents.STORED_ENCHANTMENTS)
      if (isBook && out.book > 0) {
        // 남는 마법이 없으면 일반 책으로 바꾼다 (칸 교체는 부르는 쪽에서)
        if (readEnchEntries(stack, McDataComponents.STORED_ENCHANTMENTS).length === 0 &&
            readEnchEntries(stack, McDataComponents.ENCHANTMENTS).length === 0) out.plain = 1
      }
    }

    out.seal = blankBlockedSeals(stack)
    cleanNested(stack, d, out)
    out.touched = out.ench > 0 || out.book > 0 || out.seal > 0 || out.nested > 0
    return out
  }

  function addStats(r) {
    if (!r || !r.touched) return 0
    STATS.ench += r.ench
    STATS.books += r.book
    STATS.seal += r.seal
    STATS.nested += r.nested // nested 는 ench/book/seal 안에 이미 포함된 부분집합 (표시용)
    STATS.items++
    return r.ench + r.book + r.seal
  }

  // 마법부여 책 → 같은 개수의 일반 책 (실패하면 그대로)
  function toPlainBook(container, index, stack) {
    if (!container) return false
    var book = makePlainBook(stack)
    if (!book) return false
    try {
      container.setItem(index, book)
      return true
    } catch (e3) {
      warnOnce('plainbook', '마법부여 책을 일반 책으로 바꾸지 못했습니다: ' + shortErr(e3))
      return false
    }
  }

  // ═════════════════════════════════════════════════════════════
  // 컨테이너(인벤토리·엔더 상자) 훑기
  // ═════════════════════════════════════════════════════════════
  function sizeOf(container, fallback) {
    if (!container) return 0
    var tries = ['getContainerSize', 'getSize', 'size']
    for (var i = 0; i < tries.length; i++) {
      try {
        var f = container[tries[i]]
        if (typeof f === 'function') {
          var n = Math.floor(Number(f.call(container)))
          if (n > 0) return n
        }
      } catch (e) {}
    }
    try {
      var v = Math.floor(Number(container.size))
      if (v > 0) return v
    } catch (e2) {}
    return fallback
  }

  function sweepContainer(container, fallbackSize) {
    if (!container) return 0
    var size = sizeOf(container, fallbackSize)
    if (!(size > 0)) return 0
    var cleaned = 0
    for (var i = 0; i < size; i++) {
      var stack = null
      try { stack = container.getItem(i) } catch (e) { stack = null }
      if (isEmptyStack(stack)) continue

      // 빠른 통과 — 볼 것이 전혀 없을 때만 건너뛴다.
      //   ⚠ 수선 책은 stored_enchantments 만 있어 isEnchanted() 가 false 다.
      //     예전 조건(isEnchanted + custom_data)으로는 수선 책이 영구히 스윕을 통과했다.
      //   확인 자체가 실패하면 건너뛰지 않고 검사한다 (fail-closed).
      var look = false
      try { look = !!stack.isEnchanted() } catch (e1) { look = true }
      if (!look && McDataComponents) {
        try {
          look = !!stack.has(McDataComponents.STORED_ENCHANTMENTS) ||
            !!stack.has(McDataComponents.ENCHANTMENTS) ||
            !!stack.has(McDataComponents.CUSTOM_DATA) ||
            !!stack.has(McDataComponents.CONTAINER) ||
            !!stack.has(McDataComponents.BUNDLE_CONTENTS)
        } catch (e2) { look = true }
      }
      if (!look) {
        var sid = itemIdOf(stack)
        look = sid === ENCHANTED_BOOK_ID || sid.indexOf('sophisticatedbackpacks:') === 0 ||
          sid.indexOf('shulker_box') >= 0
      }
      if (!look) continue

      var r = null
      try { r = cleanStack(stack) } catch (e3) {
        warnOnce('clean', '아이템 정리 실패: ' + shortErr(e3))
        continue
      }
      if (!r || !r.touched) continue
      cleaned += addStats(r)
      if (r.plain > 0 && toPlainBook(container, i, stack)) { STATS.plain++; continue }
      // 라이브 참조가 아닌 복사본을 돌려주는 컨테이너도 있으므로, 고친 스택을 한 번 더 써 둔다
      try { container.setItem(i, stack) } catch (ePut) {
        warnOnce('putback', '정리한 아이템을 칸에 다시 쓰지 못했습니다: ' + shortErr(ePut))
      }
    }
    return cleaned
  }

  function sweepPlayer(player) {
    if (!player) return 0
    var cleaned = 0
    var inv = null
    try { inv = player.inventory } catch (e) { inv = null }
    if (!inv) { try { inv = player.getInventory() } catch (e2) { inv = null } }
    if (inv) cleaned += sweepContainer(inv, INV_SIZE)
    var ec = null
    try { ec = player.getEnderChestInventory() } catch (e3) { ec = null }
    if (!ec) { try { ec = player.enderChestInventory } catch (e4) { ec = null } }
    if (ec) cleaned += sweepContainer(ec, ENDER_SIZE)
    // Curios 착용 칸 (착용한 백팩 내부까지) — API 가 없거나 실패하면 이 경로만 건너뛴다
    try {
      if (McCuriosApi && typeof McCuriosApi.getCuriosInventory === 'function') {
        var opt = McCuriosApi.getCuriosInventory(player)
        var curios = null
        if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) curios = opt.get()
        if (curios && typeof curios.getEquippedCurios === 'function') {
          var equipped = curios.getEquippedCurios()
          var slots = Math.floor(Number(equipped.getSlots()))
          for (var i = 0; i < slots; i++) {
            var st = equipped.getStackInSlot(i)
            if (isEmptyStack(st)) continue
            var r = cleanStack(st)
            if (!r || !r.touched) continue
            cleaned += addStats(r)
            try {
              if (r.plain > 0) {
                var book = makePlainBook(st)
                equipped.setStackInSlot(i, book || st)
                if (book) STATS.plain++
              } else {
                equipped.setStackInSlot(i, st)
              }
            } catch (ePut) {
              warnOnce('curiosPut', 'Curios 칸 정리 결과를 쓰지 못했습니다: ' + shortErr(ePut))
            }
          }
        }
      }
    } catch (eCurios) {
      warnOnce('curios', 'Curios 착용 칸 수선 정리 실패: ' + shortErr(eCurios))
    }
    STATS.sweeps++
    return cleaned
  }

  // ═════════════════════════════════════════════════════════════
  // 이벤트 — 접속 / 2초마다 / 서버 시작 요약
  // ═════════════════════════════════════════════════════════════
  try {
    PlayerEvents.loggedIn(event => {
      try {
        var p = event.player
        if (!p) return
        var n = sweepPlayer(p)
        if (n > 0) console.info(TAG + ' 접속 정리 — ' + (p.username || '?') + ' 수선 ' + n + '개 제거')
      } catch (e) {
        warnOnce('login', '접속 정리 실패: ' + shortErr(e))
      }
    })
  } catch (eLogin) {
    console.error(TAG + ' 접속 이벤트를 걸지 못했습니다(틱 정리는 계속 돕니다): ' + eLogin)
  }

  try {
    PlayerEvents.tick(event => {
      try {
        var player = event.player
        if (!player) return
        // 40틱(2초)마다 — 틱마다 인벤토리를 훑으면 낭비입니다
        var age = 0
        try { age = Number(player.age) } catch (eA) { age = 0 }
        if (age % 40 !== 0) return
        var t0 = Date.now()
        var n = sweepPlayer(player)
        try { STATS.ms = Math.max(0, Date.now() - t0) } catch (eMs) {}
        if (n > 0) console.info(TAG + ' 정리 — ' + (player.username || '?') + ' 수선 ' + n + '개 제거')
      } catch (e) {
        warnOnce('tick', '정리 중 오류: ' + shortErr(e))
      }
    })
  } catch (eTick) {
    console.error(TAG + ' 틱 이벤트를 걸지 못했습니다 — /수선정리 로만 정리할 수 있습니다: ' + eTick)
  }

  ServerEvents.loaded(function (event) {
    try {
      console.info(TAG + ' 준비 완료 — 수선(' + MENDING_ID + ')을 각인 칸·인첸트 컴포넌트·마법부여 책에서 지웁니다' +
        ' · 지금까지 장비 ' + STATS.ench + ' · 책 ' + STATS.books + ' · 각인 칸 ' + STATS.seal + '개 정리')
    } catch (e) {}
  })

  // ═════════════════════════════════════════════════════════════
  // /수선정리 (OP 2) — 지금 바로 내 인벤토리·엔더 상자를 정리
  // ═════════════════════════════════════════════════════════════
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var root = C.literal('수선정리')
      root.requires(function (source) { return source.hasPermission(2) })
      root.executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (eP) { p = null }
        if (!p) return 0
        try {
          var t0 = Date.now()
          var n = sweepPlayer(p)
          var ms = 0
          try { ms = Date.now() - t0 } catch (eMs) { ms = 0 }
          p.tell(Text.gold('[수선정리] 수선(' + MENDING_ID + ') 정리'))
          p.tell(Text.gray('  이번에 제거 : ' + n + '개 (장비 인첸트 ' + STATS.ench + ' · 책 ' + STATS.books +
            ' · 각인 칸 ' + STATS.seal + ') ' + ms + 'ms'))
          p.tell(Text.gray('  일반 책으로 바꾼 마법부여 책 : ' + STATS.plain + '권 · 셜커/백팩 내부 정리 : ' + STATS.nested + '개'))
          p.tell(Text.gray('  지금까지 훑은 횟수 : ' + STATS.sweeps + '회 · 손본 아이템 ' + STATS.items + '개'))
          if (n === 0) p.tell(Text.gray('  인벤토리·엔더 상자에 수선이 없습니다.'))
        } catch (eTell) {}
        return 1
      })
      event.register(root)
    })
  } catch (eCmd) {
    console.error(TAG + ' /수선정리 명령을 등록하지 못했습니다: ' + eCmd)
  }

  // 다른 스크립트(NoLootEnchant · QA)가 같이 쓰도록 내보낸다
  //   ⚠ global 의 '키' 는 startup 스크립트에서만 만들 수 있다 (KubeJS 1.21).
  //      빈 그릇은 startup_scripts/NoMending_Shared_v1.js 가 만들고,
  //      여기서는 그 객체의 속성만 채운다 (예전처럼 global.NoMending = {...} 라고 쓰면
  //      이 파일 로드가 실패해서 수선 정리 이벤트가 하나도 안 걸린다).
  var NM_BOX = null
  try { NM_BOX = global.NoMending } catch (eNM) { NM_BOX = null }
  if (!NM_BOX) {
    console.error(TAG + ' global.NoMending 이 없습니다 — kubejs/startup_scripts/NoMending_Shared_v1.js 를 함께 넣고 게임을 재시작해 주세요.')
  } else {
    NM_BOX.MENDING_ID = MENDING_ID
    NM_BOX.isBlocked = isBlocked
    NM_BOX.cleanStack = cleanStack
    NM_BOX.stripBlockedFromComponent = stripBlockedFromComponent
    NM_BOX.blankBlockedSeals = blankBlockedSeals
    NM_BOX.sweepPlayer = sweepPlayer
    NM_BOX.STATS = STATS
  }
})()
