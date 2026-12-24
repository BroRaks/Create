// kubejs/server_scripts/RRPG_DeathKeep_Server_v1.js
// 🪦 RRPG 사망 시 인벤세이브 + 무덤(gravestone) 생성 차단 — 서버 (v1 · 2026-12-23)
//
// ── 왜 RRPG 에서 죽으면 무덤이 생기고 인벤이 날아갔나 (gravestone 1.0.40 바이트코드 확인) ──
//   de.maxhenkel.gravestone.corelib.death.DeathEvents (전부 LOWEST)
//     · LivingDeathEvent → deathMap.put(player, Death.fromPlayer(player))
//         Death.fromPlayer 는 그 시점의 인벤토리(메인·갑옷·보조손) ItemStack 참조를 그대로 들고 있는다.
//     · LivingDropsEvent → Death.processDrops(drops) 로 떨어진 아이템(Curios 등)을 보충한 뒤
//         커스텀 PlayerDeathEvent 를 NeoForge.EVENT_BUS 에 post.
//         isStoreDeath() 면 DeathManager.addDeath, isRemoveDrops() 면 drops.clear()
//   de.maxhenkel.gravestone.events.DeathEvents (LOWEST) → PlayerDeathEvent
//     · keepInventory(player) = GameRules.RULE_KEEPINVENTORY 가 true 면 return (무덤 없음)
//     · false 면 GraveUtils.getGraveStoneLocation 위치에 gravestone:gravestone 배치 +
//       GraveStoneTileEntity.setDeath(death) + event.removeDrops()
//   → keepInventory 게임룰은 차원 공통이라 RRPG 만 켤 수 없다. 그래서 RRPG 에서 죽으면
//     바닐라가 인벤토리를 비워 드롭으로 만들고(Player.dropEquipment → Inventory.dropAllItems),
//     Curios(LivingDropsEvent HIGHEST)가 장신구를 떨어뜨리며, gravestone 이 그 드롭을 삼켜 무덤에 넣는다.
//
// ── 해결 (kubejs:rrpg 차원에서만 · keepInventory 게임룰이 꺼져 있을 때만) ──────────
//   1) LivingDeathEvent(LOWEST) — 드롭 전에 인벤토리 전체(메인 36·갑옷 4·보조손)를
//      슬롯별 CompoundTag(바닐라 Inventory.save 와 같은 Slot 번호 — 메인 0~35 · 갑옷 100~103 · 보조손 150)로,
//      Curios 칸별 스택을 ItemStack.save 로 스냅샷해
//      NeoForge persistentData(getForgePersistentData) 의 'PlayerPersisted' 아래에 저장한다.
//      ★ ListTag 는 메서드 인자로 넘기지 않는다 — KubeJS 2101 CollectionTagMixin 이 ListTag 를
//        NativeJavaList(RAW_LIST<Tag>) 로 감싸고 Rhino Context.jsToJava 의 List 분기가 ArrayList 로 바꿔
//        Inventory.save/load(ListTag) 호출이 ClassCastException 으로 실패한다(실기 콘솔 확인).
//        → JS 배열을 root.put(key, 배열) 로 저장(NBTWrapper.wrap 이 ListTag 로) · 읽기는 getCompound(i) + ItemStack.parse
//        → 복원 시 getItem/setItem 의 compartments 순서(0~35 메인 · 36~39 갑옷 · 40 보조손)로 원래 착용 칸에 되돌린다.
//        · 'PlayerPersisted' 는 NeoForge 가 PlayerEvent.Clone 때 새 플레이어로 복사해 주는 자리다
//          (ServerPlayer.restoreFrom 이 Entity.getPersistentData() 의 PlayerPersisted 만 복사).
//        · KubeJS `player.persistentData` 는 별도 태그('KubeJSPersistentData')라 복사되지 않는다
//          → 구버전 저장소는 읽어서 forge 쪽으로 이관한다.
//        · persistentData 는 플레이어 data 로 저장되므로 죽은 화면에서 로그아웃 → 재접속 → 부활도 그대로 남는다.
//   2) LivingDropsEvent(HIGHEST) — 스냅샷이 있는 RRPG 사망이면 드롭 목록을 비우고 이벤트를 취소한다.
//        · 취소된 이벤트는 receiveCanceled=false 인 뒤 리스너에게 전달되지 않으므로 gravestone(LOWEST) 은
//          LivingDropsEvent 자체를 못 받는다 → PlayerDeathEvent·무덤 블록·DeathManager 기록·사망의서 모두 생기지 않는다.
//        · Curios(HIGHEST)는 같은 우선순위라 먼저 돌 수 있다 — 그 경우 장신구 칸만 비워지고 드롭은 취소로 버려진다.
//          장신구는 1) 의 스냅샷으로 부활 때 되돌린다. (Curios 가 안 돌았다면 칸이 남아 Clone 으로 복사된다.)
//        · 드롭 0 — 경험치(별도 경로) 외에는 땅에 아무것도 남지 않는다.
//   3) PlayerEvents.respawned — 새 ServerPlayer 에서 스냅샷을 '빈 칸'에만 채운다(이미 차 있으면 건드리지 않음 → 복사 0).
//        · 인벤토리: 슬롯별 ItemStack.parse 로 원래 칸(갑옷 36~39 · 보조손 40 포함)에만 채워 넣는다(이미 찬 칸은 유지 — 덮어쓰기·add 없음).
//        · Curios: 타입·칸마다 getStackInSlot 이 빈 경우에만 setStackInSlot.
//        · 스냅샷 키를 지우고 inventory.setChanged + inventoryMenu/containerMenu broadcastChanges 로 클라 동기화.
//        · Curios 는 tick 핸들러가 스택 변화를 감지해 수정치·장비 효과·클라 동기화를 다음 틱에 맞춘다.
//   4) PlayerEvents.loggedIn — 스냅샷이 남아 있는데 플레이어가 살아 있으면(부활 이벤트를 못 거친 경우) 복원.
//   5) 생활 월드(다른 차원) 사망은 어디에서도 가로채지 않는다 — 기존 무덤·드롭 100% 유지.
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · 모든 핸들러는 try/catch 로 감싸 warnOnce.
(function () {
  'use strict'

  var TAG = '[RRPG인벤킵] '
  var DIM = 'kubejs:rrpg'
  var K_ROOT = 'PlayerPersisted'   // NeoForge PlayerEvent.Clone 이 복사해 주는 persistentData 하위 복합태그
  var K_INV = 'rrpg_keep_inv'      // 슬롯별 CompoundTag ListTag (Slot 0~35 · 100~103 · 150)
  var K_CURIO = 'rrpg_keep_curios' // [{Identifier, Index, Stack}] ListTag
  var K_DROP = 'rrpg_keep_dropitems' // 비상 스냅샷(드롭 ItemEntity 에서 건진 스택) [{Index, Stack}] ListTag
  var K_AT = 'rrpg_keep_at'        // 마지막 스냅샷 시각(ms)
  var TICK_EVERY = 20              // 부활 이벤트 누락 대비 틱 안전망 주기 (1초)

  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function info(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  // ── Java 클래스 ──────────────────────────────────────────────────
  var J = { tried: false, CompoundTag: null, ItemStack: null, GameRules: null, CuriosApi: null }
  function java() {
    if (J.tried) return J
    J.tried = true
    try { J.CompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e1) { J.CompoundTag = null }
    try { J.ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack') } catch (e2) { J.ItemStack = null }
    try { J.GameRules = Java.loadClass('net.minecraft.world.level.GameRules') } catch (e3) { J.GameRules = null }
    try { J.CuriosApi = Java.loadClass('top.theillusivec4.curios.api.CuriosApi') } catch (e4) { J.CuriosApi = null }
    return J
  }

  // ── 공통 도우미 ──────────────────────────────────────────────────
  //  차원 id 문자열 정규화 — 'kubejs:rrpg' · ResourceLocation · 'ResourceKey[minecraft:dimension / kubejs:rrpg]' 모두 흡수
  function normalizeDimId(raw) {
    var s = String(raw || '')
    if (!s || s === 'undefined' || s === 'null' || s === '[object Object]') return ''
    try {
      var m = s.match(/[a-z0-9_.-]+:[a-z0-9_.\/-]+/g)
      if (m && m.length > 0) return m[m.length - 1]
    } catch (e0) {}
    return s.indexOf(':') > 0 ? s : ''
  }
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) {
        if (typeof d === 'function') {
          var rk = d()
          if (rk) {
            try { var loc = rk.location(); if (loc) { var a0 = normalizeDimId(loc); if (a0) return a0 } } catch (e0) {}
            var a1 = normalizeDimId(rk); if (a1) return a1
          }
        } else {
          var a2 = normalizeDimId(d)
          if (a2) return a2
        }
      }
    } catch (e1) {}
    try { var dk = level.getDimensionKey; if (typeof dk === 'function') { var k = dk(); if (k) { try { var k0 = normalizeDimId(k.location()); if (k0) return k0 } catch (e2) {} var k1 = normalizeDimId(k); if (k1) return k1 } } } catch (e3) {}
    try { var gd = level.getDimension; if (typeof gd === 'function') { var g = gd(); if (g) { var g0 = normalizeDimId(g); if (g0) return g0 } } } catch (e4) {}
    try { return normalizeDimId(level.dimension().location()) } catch (e5) {}
    try { return normalizeDimId(level.dimension()) } catch (e6) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    if (!d) { try { d = levelDimId(ent.level()) } catch (e3) {} }
    if (!d) { try { d = normalizeDimId(ent.getLevelKey()) } catch (e4) {} }
    if (!d) { try { d = normalizeDimId(ent.levelKey) } catch (e5) {} }
    if (!d) { try { d = normalizeDimId(ent.level().dimension().location()) } catch (e6) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다 (죽어도 인벤세이브)
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e1) {}
    try { if (typeof x.getInventory === 'function') return true } catch (e2) {}
    try { if (x.inventory) return true } catch (e3) {}
    return false
  }
  function entityOf(event) {
    var e = null
    try { e = event.getEntity() } catch (e0) { e = null }
    if (!e) { try { e = event.entity } catch (e1) { e = null } }
    if (!e) { try { e = event.player } catch (e2) { e = null } }
    return e
  }
  function playerOf(event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) { try { p = event.getPlayer() } catch (e1) { p = null } }
    if (!p) p = entityOf(event)
    return p
  }
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function invOf(p) {
    if (!p) return null
    try { var a = p.getInventory(); if (a) return a } catch (e0) {}
    try { var b = p.inventory; if (b) return b } catch (e1) {}
    return null
  }
  function registryAccessOf(p) {
    var ra = null
    try { var s = p.server; if (s && typeof s.registryAccess === 'function') ra = s.registryAccess() } catch (e0) { ra = null }
    if (!ra) { try { var lv = p.level(); if (lv && typeof lv.registryAccess === 'function') ra = lv.registryAccess() } catch (e1) { ra = null } }
    if (!ra) { try { var lv2 = p.level; if (lv2 && typeof lv2.registryAccess === 'function') ra = lv2.registryAccess() } catch (e2) { ra = null } }
    return ra
  }
  function isEmptyStack(st) {
    if (!st) return true
    try { return Boolean(st.isEmpty()) } catch (e) { return true }
  }
  // 바닐라 Inventory.save/load 와 같은 Slot 바이트 — 메인 0~35 · 갑옷 100~103 · 보조손 150(byte 로는 -106).
  // 인벤 순회 인덱스(compartments 순서): 0~35 메인 · 36~39 갑옷 · 40 보조손.
  function invSlotToNbtSlot(slot) {
    if (slot >= 0 && slot < 36) return slot
    if (slot >= 36 && slot < 40) return 100 + (slot - 36)
    if (slot >= 40 && slot < 41) return -106      // 150 = (byte)-106
    return 999
  }
  function nbtSlotToInvSlot(raw) {
    var s = Math.floor(Number(raw)) & 255
    if (s >= 0 && s < 36) return s
    if (s >= 100 && s < 104) return 36 + (s - 100)
    if (s >= 150 && s < 151) return 40 + (s - 150)
    return -1
  }
  // Rhino putByte 는 -128~127 만 받는다 — 0~255 값을 부호 있는 byte 로 접는다.
  function byteOf(n) {
    var v = Math.floor(Number(n)) & 255
    return v >= 128 ? v - 256 : v
  }
  // 현재 인벤(메인 36 · 갑옷 4 · 보조손 1)을 슬롯별 CompoundTag JS 배열로. 인벤이 없으면 null.
  function snapshotInventoryEntries(p) {
    var inv = invOf(p)
    if (!inv) return null
    if (typeof inv.getItem !== 'function') return null
    var ra = registryAccessOf(p)
    var list = []
    var slot
    for (slot = 0; slot <= 40; slot++) {
      var st = null
      try { st = inv.getItem(slot) } catch (e0) { st = null }
      if (isEmptyStack(st)) continue
      var tag = null
      try { tag = st.save(ra) } catch (e1) { tag = null }
      if (!tag) continue
      try { tag.putByte('Slot', byteOf(invSlotToNbtSlot(slot))) } catch (e2) { continue }
      list.push(tag)
    }
    return list
  }

  // ── 저장소 (2026-12-24 수정) ──────────────────────────────────────
  //  ★ KubeJS `player.persistentData` 는 엔티티 NBT 'KubeJSPersistentData' 에 저장되고
  //    NeoForge ServerPlayer.restoreFrom 이 복사하지 않는다 → 사망·리스폰에서 사라진다.
  //    NeoForge `Entity.getPersistentData()` (JS 이름 getForgePersistentData, NBT 'NeoForgeData') 의
  //    'PlayerPersisted' 만 restoreFrom 이 새 플레이어로 복사한다.
  //    → forge persistentData 의 'PlayerPersisted' 를 우선 사용하고, 구버전(KubeJS persistentData)은 이관·폴백.
  function forgeStoreOf(p) {
    try {
      if (typeof p.getForgePersistentData === 'function') {
        var t = p.getForgePersistentData()
        if (t) return t
      }
    } catch (e0) {}
    return null
  }
  // persistentData 의 'PlayerPersisted' 복합태그 (없으면 만들어 붙인다)
  function persistedRoot(p, create) {
    if (!p) return null
    var forge = forgeStoreOf(p)
    var kjs = null
    try { kjs = p.persistentData } catch (e0) { kjs = null }
    var root = null
    if (forge) {
      try { if (forge.contains(K_ROOT)) root = forge.getCompound(K_ROOT) } catch (e1) { root = null }
    }
    var legacy = null
    if (!root && kjs) {
      try { if (kjs.contains(K_ROOT)) legacy = kjs.getCompound(K_ROOT) } catch (e2) { legacy = null }
      if (legacy) {
        if (forge) {
          try { forge.put(K_ROOT, legacy) } catch (eM) { warnOnce('migrate', eM) }
        }
        root = legacy
      }
    }
    if (root && typeof root.size === 'function') {
      try { if (Number(root.size()) > 0) return root } catch (e3) {}
    }
    if (!root) {
      if (!create) return null
      var j = java()
      if (!j.CompoundTag) return null
      try { root = new j.CompoundTag() } catch (e4) { root = null }
      if (!root) return null
    }
    if (!create) return root || null
    var store = forge || kjs
    if (!store) return null
    try {
      if (!store.contains(K_ROOT)) store.put(K_ROOT, root)
    } catch (e5) { return null }
    return root
  }
  function hasSnapshot(p) {
    var root = persistedRoot(p, false)
    if (!root) return false
    try { if (root.contains(K_INV)) return true } catch (e0) {}
    try { return Boolean(root.contains(K_DROP)) } catch (e1) {}
    return false
  }

  // keepInventory 게임룰(차원 공통). true 면 바닐라·gravestone·Curios 모두 이미 인벤을 지킨다 → 우리가 손대지 않는다.
  function keepInventoryRule(p) {
    var j = java()
    if (!j.GameRules) return false
    var lv = null
    try { lv = p.level() } catch (e0) { lv = null }
    if (!lv) { try { lv = p.level } catch (e1) { lv = null } }
    if (!lv) return false
    try { return Boolean(lv.getGameRules().getBoolean(j.GameRules.RULE_KEEPINVENTORY)) } catch (e2) {}
    return false
  }

  // ── Curios ───────────────────────────────────────────────────────
  function curioHandler(p) {
    var j = java()
    if (!j.CuriosApi || !p) return null
    var opt = null
    try { opt = j.CuriosApi.getCuriosInventory(p) } catch (e0) { return null }
    if (!opt) return null
    var h = null
    try { h = opt.orElse(null) } catch (e1) { h = null }
    if (!h) { try { h = opt.resolve().orElse(null) } catch (e2) { h = null } }
    return h || null
  }
  function curioStacksOf(handler, type) {
    if (!handler) return null
    var opt = null
    try { opt = handler.getStacksHandler(String(type)) } catch (e0) { return null }
    if (!opt) return null
    var sh = null
    try { sh = opt.orElse(null) } catch (e1) { sh = null }
    if (!sh) return null
    try { return sh.getStacks() } catch (e2) { return null }
  }

  // ── 1) 사망 순간 스냅샷 ────────────────────────────────────────────
  function snapshotCurios(p, root) {
    var j = java()
    if (!j.CompoundTag) return 0
    var handler = curioHandler(p)
    if (!handler) return 0
    var ra = registryAccessOf(p)
    var list = []
    var count = 0
    try {
      var map = handler.getCurios()
      var it = map.keySet().iterator()
      var guard = 0
      while (it.hasNext() && guard < 64) {
        guard++
        var type = String(it.next())
        var stacks = curioStacksOf(handler, type)
        if (!stacks) continue
        var n = 0
        try { n = Math.floor(Number(stacks.getSlots())) || 0 } catch (e1) { n = 0 }
        if (n > 64) n = 64
        for (var i = 0; i < n; i++) {
          var st = null
          try { st = stacks.getStackInSlot(i) } catch (e2) { st = null }
          if (isEmptyStack(st)) continue
          var tag = null
          try { tag = st.save(ra) } catch (e3) { tag = null }
          if (!tag) continue
          var entry = null
          try { entry = new j.CompoundTag() } catch (e4) { entry = null }
          if (!entry) continue
          try {
            entry.putString('Identifier', type)
            entry.putInt('Index', i)
            entry.put('Stack', tag)
            list.push(entry)
            count++
          } catch (e5) {}
        }
      }
    } catch (e6) { warnOnce('curio_save', e6) }
    try { root.put(K_CURIO, list) } catch (e7) { warnOnce('curio_put', e7) }
    return count
  }

  function takeSnapshot(p) {
    var root = persistedRoot(p, true)
    if (!root) return false
    var list = snapshotInventoryEntries(p)
    if (!list) { warnOnce('inv_snap', '인벤 스냅샷 불가(인벤 없음)'); return false }
    try { root.put(K_INV, list) } catch (e2) { warnOnce('inv_put', e2); return false }   // JS 배열 → NBTWrapper.wrap → ListTag
    try { root.putLong(K_AT, Date.now()) } catch (e3) {}
    try { snapshotCurios(p, root) } catch (e4) { warnOnce('curio_snap', e4) }
    return true
  }

  function clearSnapshot(p) {
    var root = persistedRoot(p, false)
    if (!root) return
    try { root.remove(K_INV) } catch (e0) {}
    try { root.remove(K_CURIO) } catch (e1) {}
    try { root.remove(K_DROP) } catch (e3) {}
    try { root.remove(K_AT) } catch (e2) {}
  }

  // ── 2) LivingDeathEvent(LOWEST) — 실제로 죽음이 진행될 때만 스냅샷 ─────────
  function onLivingDeath(event) {
    var ent = entityOf(event)
    if (!ent || !isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) {
      // 다른 차원 사망 — RRPG 잔여 스냅샷이 있으면 정리한다 (생활 월드 무덤과 겹쳐 복사되지 않게)
      if (hasSnapshot(ent)) clearSnapshot(ent)
      return
    }
    try { if (typeof event.isCanceled === 'function' && event.isCanceled()) return } catch (e0) {}
    if (keepInventoryRule(ent)) return   // 게임룰이 이미 켜져 있으면 바닐라가 인벤을 지킨다
    takeSnapshot(ent)
  }

  // ── 3) LivingDropsEvent(HIGHEST) — 드롭 취소 = 무덤·드롭 원천 차단 ───────────
  //  비상 스냅샷 — LivingDeathEvent 훅을 못 타 스냅샷이 없어도, 이 시점의 드롭 목록(ItemEntity)에서
  //  ItemStack 을 그대로 건져 rrpg_keep_dropitems 로 보관한다(부활 때 인벤으로 복원).
  //  → LivingDeathEvent 가 어떤 이유로 비어도 RRPG 플레이어 사망은 드롭 0 · 무덤 0 이 보장된다.
  function dropListOf(drops) {
    var out = []
    if (!drops) return out
    try {
      var it = drops.iterator()
      var guard = 0
      while (it.hasNext() && guard < 256) { guard++; out.push(it.next()) }
      return out
    } catch (e0) {}
    try {
      if (typeof drops.size === 'function' && typeof drops.get === 'function') {
        var n = Math.floor(Number(drops.size())) || 0
        if (n > 256) n = 256
        for (var i = 0; i < n; i++) out.push(drops.get(i))
        return out
      }
    } catch (e1) {}
    try {
      if (drops.length !== undefined) {
        var m = Math.min(Number(drops.length) || 0, 256)
        for (var j = 0; j < m; j++) out.push(drops[j])
      }
    } catch (e2) {}
    return out
  }
  function takeDropSnapshot(p, drops) {
    var j = java()
    if (!j.CompoundTag) return false
    var list0 = dropListOf(drops)
    if (!list0 || list0.length === 0) return false
    var root = persistedRoot(p, true)
    if (!root) return false
    var ra = registryAccessOf(p)
    var list = []
    var saved = 0
    var i
    for (i = 0; i < list0.length; i++) {
      var ent = list0[i]
      if (!ent) continue
      var st = null
      try { st = ent.getItem() } catch (e1) { st = null }
      if (isEmptyStack(st)) { try { st = ent.item } catch (e1b) { st = null } }
      if (isEmptyStack(st)) continue
      var tag = null
      try { tag = st.save(ra) } catch (e2) { tag = null }
      if (!tag) continue
      var entry = null
      try { entry = new j.CompoundTag() } catch (e3) { entry = null }
      if (!entry) continue
      try {
        entry.putInt('Index', saved)
        entry.put('Stack', tag)
        list.push(entry)
        saved++
      } catch (e4) {}
    }
    if (saved <= 0) return false
    try { root.put(K_DROP, list) } catch (e5) { warnOnce('drop_snap_put', e5); return false }
    try { root.putLong(K_AT, Date.now()) } catch (e6) {}
    try { console.info(TAG + '비상 스냅샷 — 드롭 목록에서 ' + saved + '스택 보관') } catch (e7) {}
    return true
  }

  function onLivingDrops(event) {
    var ent = entityOf(event)
    if (!ent || !isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var has = false
    try { has = hasSnapshot(ent) } catch (eH) { has = false }
    if (!has) {
      // 스냅샷이 없으면(우리 대상이 아니면) 기존 동작을 건드리지 않는다 — 단 RRPG 플레이어 사망이면
      // 게임룰이 keepInventory 가 아닐 때 비상 스냅샷을 지금 만든다.
      var keepR = true
      try { keepR = keepInventoryRule(ent) } catch (eK) { keepR = true }
      if (keepR) return
      var drops0 = null
      try { drops0 = event.getDrops() } catch (e0) { drops0 = null }
      try { has = takeDropSnapshot(ent, drops0) } catch (e1) { warnOnce('drop_snap', e1); has = false }
      if (!has) return
    }
    try {
      var drops = event.getDrops()
      if (drops && typeof drops.clear === 'function') drops.clear()
    } catch (e2) {}
    try { event.setCanceled(true) } catch (e3) { warnOnce('cancel_drops', e3) }
  }

  // ── 4) 부활 복원 ─────────────────────────────────────────────────
  //  반환: { n: 복원한 칸 수, ok: 예외 없이 끝났나 }
  //  inv.load(ListTag) 대신 슬롯별 ItemStack.parse + setItem — 갑옷(36~39) · 보조손(40) 은 원래 착용 칸으로 돌아간다.
  function restoreInventory(p, invTag, ra) {
    var j = java()
    var inv = invOf(p)
    if (!inv || !invTag) return { n: 0, ok: false }
    var n = 0
    try { n = Math.floor(Number(invTag.size())) || 0 } catch (e1) { n = 0 }
    // 이미 아이템이 남아 있는 경우에도 덮어쓰지도, 복사하지도 않는다 — 같은 칸이 비어 있을 때만 그대로 넣는다.
    var restored = 0
    for (var i = 0; i < n; i++) {
      var c = null
      try { c = invTag.getCompound(i) } catch (e3) { c = null }
      if (!c) continue
      var raw = 0
      try { raw = c.getByte('Slot') } catch (e4) { continue }
      var slot = nbtSlotToInvSlot(raw)
      if (slot < 0) continue
      var cur = null
      try { cur = inv.getItem(slot) } catch (e5) { cur = null }
      if (cur && !isEmptyStack(cur)) continue
      var st = null
      try { var opt = j.ItemStack.parse(ra, c); st = opt ? opt.orElse(null) : null } catch (e6) { st = null }
      if (isEmptyStack(st)) continue
      try { inv.setItem(slot, st); restored++ } catch (e7) { warnOnce('inv_set', e7); return { n: restored, ok: false } }
    }
    return { n: restored, ok: true }
  }

  function restoreCurios(p, cTag, ra) {
    var j = java()
    if (!cTag || !j.ItemStack) return { n: 0, ok: false }
    var handler = curioHandler(p)
    if (!handler) return { n: 0, ok: false }
    var restored = 0
    var n = 0
    try { n = Math.floor(Number(cTag.size())) || 0 } catch (e0) { n = 0 }
    for (var i = 0; i < n; i++) {
      var entry = null
      try { entry = cTag.getCompound(i) } catch (e1) { entry = null }
      if (!entry) continue
      var type = ''
      var idx = 0
      var stackTag = null
      try {
        type = String(entry.getString('Identifier') || '')
        idx = Math.floor(Number(entry.getInt('Index')))
        stackTag = entry.getCompound('Stack')
      } catch (e2) { continue }
      if (!type || !stackTag) continue
      var stacks = curioStacksOf(handler, type)
      if (!stacks) continue
      var slots = 0
      try { slots = Math.floor(Number(stacks.getSlots())) || 0 } catch (e3) { slots = 0 }
      if (idx < 0 || idx >= slots) continue
      var cur = null
      try { cur = stacks.getStackInSlot(idx) } catch (e4) { cur = null }
      if (cur && !isEmptyStack(cur)) continue   // 이미 차 있으면 그대로 둔다 (Clone 으로 넘어온 것과 중복 금지)
      var st = null
      try { var opt = j.ItemStack.parse(ra, stackTag); st = opt ? opt.orElse(null) : null } catch (e5) { st = null }
      if (isEmptyStack(st)) continue
      try { stacks.setStackInSlot(idx, st); restored++ } catch (e6) { warnOnce('curio_set', e6); return { n: restored, ok: false } }
    }
    return { n: restored, ok: true }
  }

  function syncPlayer(p) {
    var inv = invOf(p)
    try { if (inv && typeof inv.setChanged === 'function') inv.setChanged() } catch (e0) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e1) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e2) {}
  }

  // 스냅샷이 남아 있으면 복원하고 키를 지운다. 복원한 게 없으면 false.
  //  비상 스냅샷(rrpg_keep_dropitems) 복원 — [{Index, Stack}] 을 인벤에 되돌린다(자리 없으면 바닥).
  function restoreDropItems(p, ra, dropTag) {
    var j = java()
    if (!dropTag || !j.ItemStack) return 0
    var inv = invOf(p)
    if (!inv) return 0
    var n = 0
    try { n = Math.floor(Number(dropTag.size())) || 0 } catch (e0) { n = 0 }
    var restored = 0
    var i
    for (i = 0; i < n; i++) {
      var entry = null
      try { entry = dropTag.getCompound(i) } catch (e1) { entry = null }
      if (!entry) continue
      var stackTag = null
      var idx = -1
      try { stackTag = entry.getCompound('Stack'); idx = Math.floor(Number(entry.getInt('Index'))) } catch (e2) { continue }
      if (!stackTag) continue
      var st = null
      try { var opt = j.ItemStack.parse(ra, stackTag); st = opt ? opt.orElse(null) : null } catch (e3) { st = null }
      if (isEmptyStack(st)) continue
      var placed = false
      if (idx >= 0 && idx < 36) {
        var cur = null
        try { cur = inv.getItem(idx) } catch (e4) { cur = null }
        if (!cur || isEmptyStack(cur)) {
          try { inv.setItem(idx, st); placed = true } catch (e5) { placed = false }
        }
      }
      if (!placed) {
        try { placed = Boolean(inv.add(st)) } catch (e6) { placed = false }
      }
      if (!placed) {
        try { if (typeof p.drop === 'function') p.drop(st, false) } catch (e7) {}
      }
      restored++
    }
    return restored
  }
  function restoreIfPending(p) {
    if (!p) return false
    var root = persistedRoot(p, false)
    if (!root) return false
    var hasInv = false
    try { hasInv = Boolean(root.contains(K_INV)) } catch (e0) { hasInv = false }
    var hasDrop = false
    try { hasDrop = Boolean(root.contains(K_DROP)) } catch (e0b) { hasDrop = false }
    if (!hasInv && !hasDrop) return false
    var invTag = null
    if (hasInv) { try { invTag = root.getList(K_INV, 10) } catch (e1) { invTag = null } }
    var ra = registryAccessOf(p)
    var invCount = 0
    var curioCount = 0
    var ok = true
    if (hasDrop) {
      var dTag = null
      try { dTag = root.getList(K_DROP, 10) } catch (e1b) { dTag = null }
      if (dTag) {
        try { invCount += restoreDropItems(p, ra, dTag) } catch (e1c) { warnOnce('restore_drop', e1c); ok = false }
      }
    }
    if (invTag) {
      try {
        var rInv = restoreInventory(p, invTag, ra)
        invCount = rInv.n
        if (!rInv.ok) ok = false
      } catch (e2) { warnOnce('restore_inv', e2); ok = false }
    }
    var hasCurio = false
    try { hasCurio = Boolean(root.contains(K_CURIO)) } catch (e3) { hasCurio = false }
    if (hasCurio) {
      var cTag = null
      try { cTag = root.getList(K_CURIO, 10) } catch (e4) { cTag = null }
      if (cTag) {
        try {
          var rCur = restoreCurios(p, cTag, ra)
          curioCount = rCur.n
          if (!rCur.ok) ok = false
        } catch (e5) { warnOnce('restore_curio', e5); ok = false }
      }
    }
    if (ok) clearSnapshot(p)
    syncPlayer(p)
    try {
      console.info(TAG + 'RRPG 사망 인벤 복원 — 인벤 ' + invCount + '칸 · 장신구 ' + curioCount + '칸')
    } catch (e6) {}
    return true
  }

  function onRespawned(event) {
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return
    restoreIfPending(p)
  }

  // ── 5) 로그인 — 스냅샷이 남은 채 '살아 있는' 플레이어면 복원 ─────────────────
  function onLoggedIn(event) {
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return
    if (!hasSnapshot(p)) return
    var dead = false
    try { dead = Boolean(p.isDeadOrDying()) } catch (e0) {
      try { dead = Number(p.getHealth()) <= 0 } catch (e1) { dead = true }
    }
    if (dead) return   // 죽은 화면으로 돌아온 경우 — 부활(respawned) 때 복원한다
    restoreIfPending(p)
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  function registerNative(priority, className, label, fn) {
    try {
      if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
        warnOnce('native_' + label, 'NativeEvents 없음')
        return false
      }
      if (priority) {
        try {
          NativeEvents.onEvent(priority, className, function (event) { try { fn(event) } catch (e) { warnOnce(label, e) } })
          return true
        } catch (eP) { warnOnce('prio_' + label, eP) }
      }
      NativeEvents.onEvent(className, function (event) { try { fn(event) } catch (e) { warnOnce(label, e) } })
      return true
    } catch (eReg) {
      warnOnce('reg_' + label, eReg)
      return false
    }
  }
  registerNative('LOWEST', 'net.neoforged.neoforge.event.entity.living.LivingDeathEvent', 'death', onLivingDeath)
  registerNative('HIGHEST', 'net.neoforged.neoforge.event.entity.living.LivingDropsEvent', 'drops', onLivingDrops)

  try {
    if (PlayerEvents && typeof PlayerEvents.respawned === 'function') {
      PlayerEvents.respawned(function (event) {
        try { onRespawned(event) } catch (e) { warnOnce('respawned', e) }
      })
    }
  } catch (eReg1) { warnOnce('reg_respawned', eReg1) }
  try {
    if (PlayerEvents && typeof PlayerEvents.loggedIn === 'function') {
      PlayerEvents.loggedIn(function (event) {
        try { onLoggedIn(event) } catch (e) { warnOnce('loggedIn', e) }
      })
    }
  } catch (eReg2) { warnOnce('reg_loggedIn', eReg2) }

  // ── 6) 틱 안전망 — respawned 이벤트를 놓쳐도 살아 있는 플레이어의 대기 스냅샷을 1초 안에 복원 ──
  var TICK_N = 0
  function restorePendingPlayers(server) {
    var ps = []
    try { collectPlayers(server.players, ps) } catch (e0) {}
    if (ps.length === 0) { try { collectPlayers(server.getPlayers(), ps) } catch (e1) {} }
    if (ps.length === 0) { try { collectPlayers(server.getPlayerList().getPlayers(), ps) } catch (e2) {} }
    var i
    for (i = 0; i < ps.length; i++) {
      var p = ps[i]
      try {
        if (!p || !isPlayerLike(p)) continue
        if (!hasSnapshot(p)) continue
        var dead = false
        try { dead = Boolean(p.isDeadOrDying()) } catch (eD) { dead = false }
        if (dead) continue
        restoreIfPending(p)
      } catch (eP) { warnOnce('tick_player', eP) }
    }
  }
  function collectPlayers(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      var guard = 0
      while (it.hasNext() && guard < 256) { guard++; out.push(it.next()) }
      return
    } catch (e0) {}
    try {
      if (src.length !== undefined) { for (var i = 0; i < src.length; i++) out.push(src[i]) }
    } catch (e1) {}
  }
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        try {
          TICK_N++
          if (TICK_N % TICK_EVERY !== 0) return
          var srv = null
          try { srv = event.server } catch (e0) { srv = null }
          if (srv) restorePendingPlayers(srv)
        } catch (eTick) { warnOnce('tick', eTick) }
      })
    }
  } catch (eReg3) {}

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.deathKeep = {
        hasSnapshot: hasSnapshot,
        takeSnapshot: takeSnapshot,
        restoreIfPending: restoreIfPending,
        clearSnapshot: clearSnapshot,
        keepInventoryRule: keepInventoryRule
      }
    }
  } catch (eBridge) {}

  info('로드 완료 — RRPG 차원 사망 시 인벤·Curios 보존 + 드롭·무덤 0 (생활 월드는 기존 무덤 유지)')
})()
