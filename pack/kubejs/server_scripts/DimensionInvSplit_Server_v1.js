// kubejs/server_scripts/DimensionInvSplit_Server_v1.js
// 🎒 생활 ↔ RRPG 인벤토리 완전 분리 — 서버 (v1 · 2026-12-24 · 저장 위치·틱 안전망 수정)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   차원에 따라 플레이어 인벤토리를 두 개의 독립 프로파일로 나눈다.
//     · life : RRPG 프로파일 차원(kubejs:rrpg · kubejs:rrpg_boss) 을 제외한 모든 차원(오버월드 · 네더 · 엔더 등)
//     · rrpg : kubejs:rrpg · kubejs:rrpg_boss 차원 전용  (isRrpgProfileDim)
//   분리 대상: 메인 36칸 + 갑옷 4칸 + 오프핸드 1칸(Inventory.save/load) + Curios 장신구 슬롯 전체.
//   공유 유지: '원' 지갑(global.RaksWallet — server.persistentData 에 있어 건드리지 않는다) ·
//             채팅/우편/직업/레벨/스킬/칭호 등 계정 정보 · 경험치(변경 없음).
//
// ── 저장 위치 (실제 KubeJS 2101.7.2 · NeoForge 21.1.268 바이트코드 기준) ──────
//   ★ player.persistentData (KubeJS) 는 NeoForge persistentData 가 아니다!
//       · KubeJS `player.persistentData` = EntityMixin.kjs$getPersistentData → 엔티티 NBT 의
//         'KubeJSPersistentData' 에 저장(saveWithoutId/load). 로그아웃·재접속·차원 이동은 유지되지만
//         NeoForge ServerPlayer.restoreFrom(새 플레이어로 복사) 은 이 태그를 복사하지 않는다 → 사망·리스폰에서 사라짐.
//       · NeoForge `Entity.getPersistentData()` (KubeJS JS 이름: getForgePersistentData) 는
//         엔티티 NBT 'NeoForgeData' 에 저장되고, ServerPlayer.restoreFrom 이 그 안의
//         'PlayerPersisted' 복합태그를 새 플레이어에게 그대로 복사한다.
//     → 그래서 프로파일 스냅샷은 `player.getForgePersistentData()['PlayerPersisted']` 아래에 둔다.
//       (1.5.39 가 KubeJS persistentData 안에 넣어 둔 'PlayerPersisted' 가 있으면 처음 열 때 통째로 옮겨 온다)
//     raks_inv_life    / raks_curios_life    — 생활 프로파일 스냅샷 (슬롯별 CompoundTag ListTag · Curios [{Identifier,Index,Stack}])
//     raks_inv_rrpg    / raks_curios_rrpg    — RRPG 프로파일 스냅샷
//     ★ ListTag 는 메서드 인자로 넘기지 않는다 — KubeJS 2101 의 CollectionTagMixin(CustomJavaToJsWrapper)이
//       ListTag 를 NativeJavaList(RAW_LIST<Tag>)로 감싸고, Rhino Context.jsToJava 의 List 분기가 이를
//       ArrayList 로 바꿔 ListTag 파라미터(Inventory.save/load)에 넘기면 ClassCastException 이 난다.
//       → 슬롯 0~40 을 직접 순회해 ItemStack.save 로 CompoundTag 를 만들고 Slot 바이트를 붙여 JS 배열에 모아
//         root.put(key, 배열) 로 저장(NBTWrapper.wrap 이 ListTag 로 변환)하고, 읽을 때도 inv.load 대신
//         getCompound(i) + ItemStack.parse 로 칸마다 복원한다.
//     ★ Slot 바이트는 바닐라 Inventory.save 와 같은 번호 — 메인 0~35 · 갑옷 100~103 · 보조손 150(-106).
//       getItem/setItem 은 compartments 순서(0~35 메인 · 36~39 갑옷 · 40 보조손)를 쓴다.
//     raks_active_profile                    — 'life' 또는 'rrpg' — 지금 실제로 들고 있는 인벤이 어느 프로파일인지
//     raks_carry_<profile>                   — 전환 순간 커서에 있어 인벤에 못 넣은 스택(다음에 그 프로파일로 돌아올 때 반환)
//
// ── 전환 규칙 (switchProfile) ─────────────────────────────────────
//   1) active === target 이면 절대 덮어쓰지 않고 NO-OP (중복 전환 이벤트·유실 원천 차단).
//   2) 전환 직전 커서(containerMenu carried)에 든 스택은 현재(active) 프로파일에 귀속:
//        인벤 빈 칸에 add → 못 넣은 나머지는 raks_carry_<active> 로 보관(또는 바닥 드롭) → 복사·유실 0.
//   3) 현재 인벤 + Curios 를 active 키에 완전 직렬화 저장. 저장이 하나라도 실패하면 비우지 않고 전환 중단.
//   4) 인벤·Curios 비움 → target 키에 스냅샷이 있으면 복원, 없으면 빈 인벤으로 시작.
//   5) active = target · inventory.setChanged · inventoryMenu/containerMenu.broadcastChanges · 액션바 안내.
//
// ── 이벤트 (이중 안전망) ──────────────────────────────────────────
//   · PlayerChangedDimensionEvent (NativeEvents) — 차원 이동 즉시 switchProfile.
//   · ServerEvents.tick 10틱(0.5초)마다 — 현재 차원의 프로파일 vs raks_active_profile 불일치 감지 → reconcile.
//       /tp · /rrpg · /생활월드 · 포탈 · teleportTo · 리스폰 등 어떤 경로로 움직여도 전환을 절대 놓치지 않는다.
//   · PlayerEvents.loggedIn — active 가 없으면(첫 접속·업데이트 직후) 현재 차원 프로파일로 초기화만 하고 인벤은 그대로 보존.
//       차원과 어긋나 있으면(살아 있을 때만) 안전하게 전환. 죽은 화면 재접속은 respawned 에서 처리.
//   · PlayerEvents.respawned — 다른 프로파일 차원에서 부활한 경우 전환.
//       RRPG 사망 스냅샷(RRPG_DeathKeep_Server_v1.js 의 rrpg_keep_*)이 남아 있으면 먼저 복원(settle)한 뒤
//       그 아이템을 RRPG 프로파일로 저장하고 생활 프로파일을 불러온다 → 섞임·복사·유실 0.
//       같은 차원 부활(RRPG→RRPG, 생활→생활)은 NO-OP 이라 DeathKeep 복원·생활 무덤 동작을 건드리지 않는다.
//   · PlayerEvents.loggedOut — 정상 로그아웃에서는 아무것도 쓰지 않는다(현재 인벤이 곧 최신).
//       프로파일과 차원이 어긋난 비정상 상태일 때만(살아 있고 사망 스냅샷 대기 없음) 그 자리에서 맞춘다.
//
// ── RRPG_DeathKeep_Server_v1.js 와의 순서 ──────────────────────────
//   RRPG 사망 시 DeathKeep 이 LivingDeathEvent(LOWEST) 에서 rrpg_keep_inv/curios 스냅샷을 만들고 드롭·무덤을 취소한다.
//   같은 차원(RRPG) 부활이면 우리는 아무것도 하지 않고 DeathKeep 이 respawned 에서 복원한다.
//   다른 차원(생활) 부활이면 우리 respawned 핸들러가 DeathKeep.restoreIfPending 을 먼저 불러 복원을 끝낸 뒤
//   프로파일 전환을 한다(DeathKeep 쪽 respawned 가 먼저 돌아도 스냅샷이 이미 지워져 있어 두 번 복원하지 않는다).
//   차원 이동 이벤트가 부활보다 먼저 올 때도 switchProfile 진입 시 대기 스냅샷을 먼저 settle 해 빈 인벤으로
//   기존 스냅샷을 덮어쓰지 않는다.
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · 모든 핸들러는 try/catch 로 감싸 warnOnce.
(function () {
  'use strict'

  var TAG = '[인벤분리] '
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var P_LIFE = 'life'
  var P_RRPG = 'rrpg'
  var K_ROOT = 'PlayerPersisted'
  var K_ACTIVE = 'raks_active_profile'
  var K_INV = 'raks_inv_'        // + profile → Inventory.save(ListTag)
  var K_CURIO = 'raks_curios_'   // + profile → [{Identifier, Index, Stack}] ListTag
  var K_CARRY = 'raks_carry_'    // + profile → CompoundTag (ItemStack.save)
  var TICK_EVERY = 10            // 서버 틱 안전망 주기 (0.5초)

  var WARNED = {}
  var TICK_N = 0
  var LAST_FAIL = ''

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function info(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  // ── Java 클래스 ──────────────────────────────────────────────────
  var J = { tried: false, CompoundTag: null, ItemStack: null, CuriosApi: null }
  function java() {
    if (J.tried) return J
    J.tried = true
    try { J.CompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e1) { J.CompoundTag = null }
    try { J.ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack') } catch (e2) { J.ItemStack = null }
    try { J.CuriosApi = Java.loadClass('top.theillusivec4.curios.api.CuriosApi') } catch (e3) { J.CuriosApi = null }
    return J
  }

  // ── 공통 도우미 ──────────────────────────────────────────────────
  //  차원 id 문자열을 'ns:path' 한 토큰으로 정규화한다.
  //    'kubejs:rrpg' · ResourceLocation · 'ResourceKey[minecraft:dimension / kubejs:rrpg]' 모두 'kubejs:rrpg' 로.
  function normalizeDimId(raw) {
    var s = String(raw || '')
    if (!s || s === 'undefined' || s === 'null' || s === '[object Object]') return ''
    try {
      var m = s.match(/[a-z0-9_.-]+:[a-z0-9_.\/-]+/g)
      if (m && m.length > 0) return m[m.length - 1]
    } catch (e0) {}
    return s.indexOf(':') > 0 ? s : ''
  }
  function isRrpgProfileDim(dimId) {
    var d = normalizeDimId(dimId)
    return d === DIM || d === DIM_BOSS
  }
  //  level id 읽기 — KubeJS 2101: level.dimension 은 ResourceLocation(kjs$getDimension) 프로퍼티지만
  //  빌드/객체 종류에 따라 함수(dimension() → ResourceKey)나 ResourceKey 문자열일 수도 있어 전부 흡수한다.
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
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    if (d) return d
    try { d = levelDimId(ent.level()) } catch (e3) {}
    if (d) return d
    try { d = normalizeDimId(ent.getLevelKey()) } catch (e4) {}
    if (d) return d
    try { d = normalizeDimId(ent.levelKey) } catch (e5) {}
    if (d) return d
    try { d = normalizeDimId(ent.level().dimension().location()) } catch (e6) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e1) {}
    try { if (typeof x.getInventory === 'function') return true } catch (e2) {}
    try { if (x.inventory) return true } catch (e3) {}
    return false
  }
  function playerFromEvent(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) { p = null }
    if (!p) { try { p = event.entity } catch (e1) { p = null } }
    if (!p) { try { p = event.player } catch (e2) { p = null } }
    return p
  }
  function keyDimId(key) {
    if (!key) return ''
    if (typeof key === 'function') { try { key = key() } catch (eK0) { key = null } }
    if (!key) return ''
    try { var loc = key.location(); if (loc) { var s0 = normalizeDimId(loc); if (s0) return s0 } } catch (e0) {}
    try { var s1 = normalizeDimId(key); if (s1) return s1 } catch (e1) {}
    return ''
  }
  function toDimIdOf(event) {
    var key = null
    try { key = event.getTo() } catch (e0) { key = null }
    if (!key) { try { key = event.to } catch (e1) { key = null } }
    if (!key) { try { key = event.toDim } catch (e1b) { key = null } }
    return keyDimId(key)
  }
  function fromDimIdOf(event) {
    var key = null
    try { key = event.getFrom() } catch (e0) { key = null }
    if (!key) { try { key = event.from } catch (e1) { key = null } }
    if (!key) { try { key = event.fromDim } catch (e1b) { key = null } }
    return keyDimId(key)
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
  // 바닐라 Inventory.save 와 같은 Slot 바이트 — 메인 0~35 · 갑옷 100~103 · 보조손 150(byte 로는 -106).
  // 인벤 순회 인덱스(compartments 순서): 0~35 메인 · 36~39 갑옷 · 40 보조손.
  function invSlotToNbtSlot(slot) {
    if (slot >= 0 && slot < 36) return slot
    if (slot >= 36 && slot < 40) return 100 + (slot - 36)
    if (slot >= 40 && slot < 41) return -106      // 150 = (byte)-106
    return 999
  }
  // Slot 바이트(부호 있는 byte 또는 0~255) → 인벤 순회 인덱스(0~40). 모르는 값은 -1.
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
  function parseStack(tag, ra) {
    var j = java()
    if (!tag || !j.ItemStack) return null
    try {
      var opt = j.ItemStack.parse(ra, tag)
      if (!opt) return null
      if (typeof opt.orElse === 'function') return opt.orElse(null)
    } catch (e0) {}
    return null
  }
  function isDeadPlayer(p) {
    if (!p) return false
    try { if (typeof p.isDeadOrDying === 'function' && p.isDeadOrDying()) return true } catch (e0) {}
    try { var h = Number(p.getHealth()); if (isFinite(h) && h <= 0) return true } catch (e1) {}
    return false
  }

  // ── 저장소 ───────────────────────────────────────────────────────
  //  NeoForge persistentData (JS: getForgePersistentData) — 'NeoForgeData' 에 저장되고
  //  ServerPlayer.restoreFrom 이 'PlayerPersisted' 를 새 플레이어로 복사한다 (사망·리스폰 유지).
  function forgeStoreOf(p) {
    try {
      if (typeof p.getForgePersistentData === 'function') {
        var t = p.getForgePersistentData()
        if (t) return t
      }
    } catch (e0) {}
    return null
  }
  //  KubeJS persistentData — 'KubeJSPersistentData' 에 저장(사망·리스폰에서 복사되지 않는다). 구버전 저장소·목 호환용.
  function kjsStoreOf(p) {
    try { var t = p.persistentData; if (t) return t } catch (e0) {}
    return null
  }
  // 저장 루트(PlayerPersisted 복합태그). forge 우선 → 구버전 KubeJS 저장소는 forge 로 이관.
  function persistedRoot(p, create) {
    if (!p) return null
    var forge = forgeStoreOf(p)
    var kjs = kjsStoreOf(p)
    var root = null
    if (forge) {
      try { if (forge.contains(K_ROOT)) root = forge.getCompound(K_ROOT) } catch (e0) { root = null }
      if (root) return root
    }
    var legacy = null
    if (kjs) {
      try { if (kjs.contains(K_ROOT)) legacy = kjs.getCompound(K_ROOT) } catch (e1) { legacy = null }
    }
    if (legacy) {
      if (forge) {
        try { forge.put(K_ROOT, legacy) } catch (eM) { warnOnce('migrate', eM) }
        info('KubeJS persistentData 의 PlayerPersisted 를 NeoForge persistentData 로 이관')
      }
      return legacy
    }
    if (!create) return null
    var store = forge || kjs
    if (!store) return null
    var j = java()
    if (!j.CompoundTag) return null
    try { root = new j.CompoundTag() } catch (e3) { root = null }
    if (!root) return null
    try { store.put(K_ROOT, root) } catch (e4) { return null }
    return root
  }

  // ── 프로파일 ─────────────────────────────────────────────────────
  function normProfile(x) {
    var s = String(x || '')
    if (s === P_RRPG) return P_RRPG
    if (s === P_LIFE) return P_LIFE
    return ''
  }
  function profileOfDim(dimId) {
    return isRrpgProfileDim(dimId) ? P_RRPG : P_LIFE
  }
  function targetProfileOf(p) {
    return profileOfDim(entityDimId(p))
  }
  function getActive(p) {
    var root = persistedRoot(p, false)
    if (!root) return ''
    try {
      if (!root.contains(K_ACTIVE)) return ''
      var s = String(root.getString(K_ACTIVE) || '')
      return normProfile(s)
    } catch (e0) {}
    return ''
  }
  function setActive(p, profile) {
    var target = normProfile(profile)
    if (!target) return false
    var root = persistedRoot(p, true)
    if (!root) { warnOnce('set_active', 'PlayerPersisted 없음'); return false }
    try { root.putString(K_ACTIVE, target); return true } catch (e0) { warnOnce('set_active_put', e0) }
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
  function curioTypeList(handler) {
    var out = []
    if (!handler) return out
    try {
      var map = handler.getCurios()
      var it = map.keySet().iterator()
      var guard = 0
      while (it.hasNext() && guard < 64) {
        guard++
        out.push(String(it.next()))
      }
    } catch (e0) { warnOnce('curio_types', e0) }
    return out
  }

  // ── 직렬화 ───────────────────────────────────────────────────────
  // 인벤토리(메인 36 · 갑옷 4 · 오프핸드 1) — 슬롯 0~40 을 직접 순회해 CompoundTag 로 저장한다.
  //   반환: CompoundTag 들의 JS 배열. root.put(key, 배열) 이 NBTWrapper.wrap 으로 ListTag 가 된다.
  //   (Inventory.save(ListTag) 는 Rhino List 분기로 ListTag 인자가 ArrayList 가 돼 ClassCastException — 쓰지 않는다)
  function buildInvTag(p) {
    var inv = invOf(p)
    if (!inv) { LAST_FAIL = 'inv 없음'; return null }
    if (typeof inv.getItem !== 'function') { LAST_FAIL = 'inv.getItem 없음'; return null }
    var ra = registryAccessOf(p)
    var list = []
    var slot
    for (slot = 0; slot <= 40; slot++) {
      var st = null
      try { st = inv.getItem(slot) } catch (e0) { st = null }
      if (isEmptyStack(st)) continue
      var tag = null
      try { tag = st.save(ra) } catch (e1) { LAST_FAIL = 'item save(' + slot + '): ' + e1; warnOnce('inv_item_save', LAST_FAIL); return null }
      if (!tag) { LAST_FAIL = 'item save null(' + slot + ')'; warnOnce('inv_item_save', LAST_FAIL); return null }
      try { tag.putByte('Slot', byteOf(invSlotToNbtSlot(slot))) } catch (e2) { LAST_FAIL = 'slot byte(' + slot + '): ' + e2; warnOnce('inv_slot_byte', LAST_FAIL); return null }
      list.push(tag)
    }
    return list
  }

  // Curios 전체 타입·칸 — [{Identifier, Index, Stack}] JS 배열. 하나라도 저장 실패하면 null.
  function buildCurioTag(p) {
    var j = java()
    if (!j.CompoundTag) { LAST_FAIL = 'CompoundTag 클래스 없음'; return null }
    var list = []
    var handler = curioHandler(p)
    if (!handler) return list
    var ra = registryAccessOf(p)
    var types = curioTypeList(handler)
    var t
    for (t = 0; t < types.length; t++) {
      var type = types[t]
      if (!type) continue
      var stacks = curioStacksOf(handler, type)
      if (!stacks) continue
      var slots = 0
      try { slots = Math.floor(Number(stacks.getSlots())) || 0 } catch (e1) { slots = 0 }
      if (slots > 64) slots = 64
      var idx
      for (idx = 0; idx < slots; idx++) {
        var st = null
        try { st = stacks.getStackInSlot(idx) } catch (e2) { st = null }
        if (isEmptyStack(st)) continue
        var tag = null
        try { tag = st.save(ra) } catch (e3) { LAST_FAIL = 'curio save(' + type + ':' + idx + '): ' + e3; warnOnce('curio_item_save', LAST_FAIL); return null }
        if (!tag) { LAST_FAIL = 'curio save null(' + type + ':' + idx + ')'; warnOnce('curio_item_save', LAST_FAIL); return null }
        var entry = null
        try { entry = new j.CompoundTag() } catch (e4) { LAST_FAIL = 'new CompoundTag(curio): ' + e4; return null }
        if (!entry) return null
        try {
          entry.putString('Identifier', type)
          entry.putInt('Index', idx)
          entry.put('Stack', tag)
          list.push(entry)
        } catch (e5) { LAST_FAIL = 'curio entry: ' + e5; warnOnce('curio_entry', e5); return null }
      }
    }
    return list
  }

  // 현재 인벤 + Curios 를 profile 키에 저장. 둘 다 성공해야 키를 바꾼다(실패 시 기존 스냅샷 유지).
  function saveProfile(p, profile) {
    var prof = normProfile(profile)
    if (!prof) return false
    var root = persistedRoot(p, true)
    if (!root) { warnOnce('save_root', 'PlayerPersisted 없음'); return false }
    LAST_FAIL = ''
    var invTag = buildInvTag(p)
    if (!invTag) return false
    var curioTag = buildCurioTag(p)
    if (!curioTag) return false
    try {
      root.put(K_INV + prof, invTag)      // JS 배열 → NBTWrapper.wrap → ListTag
      root.put(K_CURIO + prof, curioTag)
    } catch (e0) { LAST_FAIL = 'root.put: ' + e0; warnOnce('save_put', e0); return false }
    return true
  }

  // 슬롯별 복원 — inv.load(ListTag) 대신 getCompound(i) + ItemStack.parse 로 원래 칸(갑옷·보조손 포함)에 넣는다.
  function loadInventoryTag(p, invTag) {
    var inv = invOf(p)
    if (!inv || !invTag) return 0
    var n = 0
    try { n = Math.floor(Number(invTag.size())) || 0 } catch (e0) { n = 0 }
    var ra = registryAccessOf(p)
    var filled = 0
    var k
    for (k = 0; k < n; k++) {
      var c = null
      try { c = invTag.getCompound(k) } catch (e1) { c = null }
      if (!c) continue
      var raw = 0
      try { raw = c.getByte('Slot') } catch (e2) { continue }
      var slot = nbtSlotToInvSlot(raw)
      if (slot < 0) continue
      var st = parseStack(c, ra)
      if (isEmptyStack(st)) continue
      try { inv.setItem(slot, st); filled++ } catch (e3) { warnOnce('inv_set', e3); break }
    }
    return filled
  }

  function restoreCuriosTag(p, cTag) {
    var j = java()
    if (!cTag || !j.ItemStack) return 0
    var handler = curioHandler(p)
    if (!handler) return 0
    var ra = registryAccessOf(p)
    var restored = 0
    var n = 0
    try { n = Math.floor(Number(cTag.size())) || 0 } catch (e0) { n = 0 }
    var i
    for (i = 0; i < n; i++) {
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
      if (!stacks) { warnOnce('curio_type', '없는 타입 ' + type); continue }
      var slots = 0
      try { slots = Math.floor(Number(stacks.getSlots())) || 0 } catch (e3) { slots = 0 }
      if (idx < 0 || idx >= slots) continue
      var cur = null
      try { cur = stacks.getStackInSlot(idx) } catch (e4) { cur = null }
      if (cur && !isEmptyStack(cur)) continue   // 이미 차 있으면 덮어쓰지 않는다 (복사 0)
      var st = parseStack(stackTag, ra)
      if (isEmptyStack(st)) continue
      try {
        stacks.setStackInSlot(idx, st)
        restored++
      } catch (e5) { warnOnce('curio_set', e5); break }
    }
    return restored
  }

  function clearInventory(p) {
    var inv = invOf(p)
    if (!inv) return false
    try {
      if (typeof inv.clearContent === 'function') { inv.clearContent(); return true }
    } catch (e0) { warnOnce('clear_inv', e0) }
    var j = java()
    var empty = j.ItemStack ? j.ItemStack.EMPTY : null
    if (!empty) return false
    var k
    // 폴백: 1.21.1 Inventory.setItem 인덱스 0..39 = 메인 36 + 갑옷 4, 40 = 오프핸드
    for (k = 0; k <= 40; k++) {
      try { inv.setItem(k, empty) } catch (e1) { break }
    }
    try { if (inv.items && typeof inv.items.length === 'number') for (k = 0; k < inv.items.length; k++) inv.items[k] = empty } catch (e2) {}
    try { if (inv.armor && typeof inv.armor.length === 'number') for (k = 0; k < inv.armor.length; k++) inv.armor[k] = empty } catch (e3) {}
    try { if (inv.offhand && typeof inv.offhand.length === 'number') for (k = 0; k < inv.offhand.length; k++) inv.offhand[k] = empty } catch (e4) {}
    return true
  }

  function clearCurios(p) {
    var j = java()
    if (!j.ItemStack) return 0
    var empty = null
    try { empty = j.ItemStack.EMPTY } catch (e0) { empty = null }
    if (!empty) return 0
    var handler = curioHandler(p)
    if (!handler) return 0
    var cleared = 0
    var types = curioTypeList(handler)
    var t
    for (t = 0; t < types.length; t++) {
      var type = types[t]
      if (!type) continue
      var stacks = curioStacksOf(handler, type)
      if (!stacks) continue
      var slots = 0
      try { slots = Math.floor(Number(stacks.getSlots())) || 0 } catch (e1) { slots = 0 }
      if (slots > 64) slots = 64
      var i
      for (i = 0; i < slots; i++) {
        var cur = null
        try { cur = stacks.getStackInSlot(i) } catch (e2) { cur = null }
        if (isEmptyStack(cur)) continue
        try { stacks.setStackInSlot(i, empty); cleared++ } catch (e3) { warnOnce('curio_clear', e3) }
      }
    }
    return cleared
  }

  // ── 커서에 들고 있던 스택 ──────────────────────────────────────────
  function containerMenuOf(p) {
    var m = null
    try { m = p.containerMenu; if (m) return m } catch (e0) {}
    try { m = p.inventoryMenu; if (m) return m } catch (e1) {}
    return null
  }
  function dropStack(p, st) {
    if (isEmptyStack(st)) return true
    try {
      if (typeof p.drop === 'function') { p.drop(st, false); return true }
    } catch (e0) { warnOnce('drop', e0) }
    try {
      var inv = invOf(p)
      if (inv && typeof inv.add === 'function') return Boolean(inv.add(st))
    } catch (e1) {}
    return false
  }
  // 전환 직전: 커서의 스택을 active 프로파일에 귀속시킨다.
  //   인벤에 들어가면 저장 스냅샷에 함께 저장되고, 자리가 없으면 raks_carry_<active> 로 보관(복사·유실 0).
  function takeCarriedToProfile(p, profile) {
    var menu = containerMenuOf(p)
    if (!menu || typeof menu.getCarried !== 'function') return false
    var carried = null
    try { carried = menu.getCarried() } catch (e0) { carried = null }
    if (isEmptyStack(carried)) return false
    var j = java()
    var empty = null
    try { empty = j.ItemStack ? j.ItemStack.EMPTY : null } catch (e1) { empty = null }
    if (!empty) return false
    try { if (typeof menu.setCarried === 'function') menu.setCarried(empty) } catch (e2) { warnOnce('carried_clear', e2); return false }
    var inv = invOf(p)
    var placed = false
    if (inv) {
      try { placed = Boolean(inv.add(carried)) } catch (e3) { placed = false }
    }
    if (placed && isEmptyStack(carried)) return true
    if (isEmptyStack(carried)) return true
    // 남은 스택 → 프로파일 보관 키
    var root = persistedRoot(p, true)
    var tag = null
    try { tag = carried.save(registryAccessOf(p)) } catch (e4) { tag = null }
    if (root && tag) {
      try { root.put(K_CARRY + profile, tag); return true } catch (e5) { warnOnce('carried_stash', e5) }
    }
    // 보관조차 못 하면 유실 대신 바닥에 떨어뜨린다
    dropStack(p, carried)
    return true
  }
  // 그 프로파일로 돌아올 때: 보관해 둔 커서 스택을 인벤으로(자리 없으면 바닥으로) 돌려준다.
  function restoreCarried(p, profile) {
    var root = persistedRoot(p, false)
    if (!root) return 0
    var key = K_CARRY + profile
    var has = false
    try { has = Boolean(root.contains(key)) } catch (e0) { has = false }
    if (!has) return 0
    var tag = null
    try { tag = root.getCompound(key) } catch (e1) { tag = null }
    var st = parseStack(tag, registryAccessOf(p))
    try { root.remove(key) } catch (e2) {}
    if (isEmptyStack(st)) return 0
    var inv = invOf(p)
    var placed = false
    if (inv) {
      try { placed = Boolean(inv.add(st)) } catch (e3) { placed = false }
    }
    if (placed && isEmptyStack(st)) return 1
    if (isEmptyStack(st)) return 1
    dropStack(p, st)
    return 1
  }

  // ── DeathKeep 연동 ───────────────────────────────────────────────
  function deathKeepBridge() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
        return global.RRPGWorld.srv.deathKeep || null
      }
    } catch (e0) {}
    return null
  }
  function hasPendingDeathKeep(p) {
    var dk = deathKeepBridge()
    if (!dk || typeof dk.hasSnapshot !== 'function') return false
    try { return Boolean(dk.hasSnapshot(p)) } catch (e0) { return false }
  }
  function settlePending(p) {
    var dk = deathKeepBridge()
    if (!dk || typeof dk.restoreIfPending !== 'function') return false
    try {
      if (typeof dk.hasSnapshot === 'function' && dk.hasSnapshot(p)) {
        dk.restoreIfPending(p)
        return true
      }
    } catch (e0) { warnOnce('settle_pending', e0) }
    return false
  }

  // ── 복원 ─────────────────────────────────────────────────────────
  function restoreProfile(p, profile) {
    var out = { inv: 0, curio: 0, carry: 0, hadInv: false }
    var root = persistedRoot(p, false)
    if (!root) return out
    var invKey = K_INV + profile
    var hasInv = false
    try { hasInv = Boolean(root.contains(invKey)) } catch (e0) { hasInv = false }
    if (hasInv) {
      out.hadInv = true
      var invTag = null
      try { invTag = root.getList(invKey, 10) } catch (e1) { invTag = null }
      if (invTag) out.inv = loadInventoryTag(p, invTag)
    }
    var cKey = K_CURIO + profile
    var hasC = false
    try { hasC = Boolean(root.contains(cKey)) } catch (e2) { hasC = false }
    if (hasC) {
      var cTag = null
      try { cTag = root.getList(cKey, 10) } catch (e3) { cTag = null }
      if (cTag) out.curio = restoreCuriosTag(p, cTag)
    }
    out.carry = restoreCarried(p, profile)
    return out
  }

  function syncPlayer(p) {
    var inv = invOf(p)
    try { if (inv && typeof inv.setChanged === 'function') inv.setChanged() } catch (e0) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e1) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e2) {}
  }

  function actionBar(p, text) {
    try {
      var comp = text
      try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(String(text)) } catch (e0) {}
      if (typeof p.displayClientMessage === 'function') p.displayClientMessage(comp, true)
      else if (typeof p.tell === 'function') p.tell(comp)
    } catch (e1) {}
  }

  // ── 전환 ─────────────────────────────────────────────────────────
  function switchProfile(p, target) {
    if (!p || !isPlayerLike(p)) return false
    var tgt = normProfile(target)
    if (!tgt) return false
    var active = getActive(p)
    if (!active) { setActive(p, tgt); return false }   // 최초 — 현재 인벤을 그대로 둔다
    if (active === tgt) return false                   // NO-OP — 절대 덮어쓰지 않는다

    // 죽음 직후 부활이 꼬여 대기 스냅샷이 남아 있으면 먼저 복원한다 (빈 인벤으로 덮어쓰기 방지)
    settlePending(p)
    if (hasPendingDeathKeep(p)) {
      warnOnce('pending_left', 'DeathKeep 사망 스냅샷 복원이 끝나지 않아 전환을 보류했습니다')
      return false
    }

    // 커서 스택을 현재(active) 프로파일로 귀속
    try { takeCarriedToProfile(p, active) } catch (eC) { warnOnce('carried', eC) }

    // 1) 현재 인벤·Curios 를 active 키에 저장 (실패하면 아무것도 비우지 않는다)
    if (!saveProfile(p, active)) {
      warnOnce('save_abort', '스냅샷 저장 실패(' + active + ') — 전환 중단: ' + LAST_FAIL)
      return false
    }

    // 2) 비우기
    clearInventory(p)
    clearCurios(p)

    // 3) target 스냅샷 복원 (없으면 빈 인벤으로 시작)
    var r = restoreProfile(p, tgt)

    // 4) active 갱신 · 동기화 · 안내
    setActive(p, tgt)
    syncPlayer(p)
    if (tgt === P_RRPG) actionBar(p, '§dRRPG 인벤토리§r로 전환됨')
    else actionBar(p, '§a생활 인벤토리§r로 전환됨')
    info((active === P_RRPG ? 'RRPG' : '생활') + ' → ' + (tgt === P_RRPG ? 'RRPG' : '생활') + ' 전환 (인벤 ' + r.inv + '칸 · 장신구 ' + r.curio + '칸)')
    return true
  }

  // 차원과 active 프로파일이 어긋나면 맞춘다 (틱 안전망·이벤트 공용)
  function reconcile(p) {
    if (!p || !isPlayerLike(p)) return false
    if (isDeadPlayer(p)) return false
    var target = targetProfileOf(p)
    var active = getActive(p)
    if (!active) {
      setActive(p, target)
      info('초기화 — 현재 인벤을 그대로 ' + (target === P_RRPG ? 'RRPG' : '생활') + ' 프로파일로 고정 (차원 ' + (entityDimId(p) || '?') + ')')
      return false
    }
    if (active === target) return false
    return switchProfile(p, target)
  }

  // ── 이벤트 ───────────────────────────────────────────────────────
  function onChangedDimension(event) {
    var p = playerFromEvent(event)
    if (!p || !isPlayerLike(p)) return
    var toId = toDimIdOf(event)
    var target = toId ? profileOfDim(toId) : targetProfileOf(p)
    var active = getActive(p)
    if (!active) {
      // 로그인 초기화를 못 거친 첫 차원 이동 — 지금 인벤은 출발 차원의 것이므로 출발 프로파일로 고정한 뒤 전환
      var fromId = fromDimIdOf(event)
      if (fromId) {
        setActive(p, profileOfDim(fromId))
        switchProfile(p, target)
      } else {
        setActive(p, target)
      }
      return
    }
    if (active === target) return   // 같은 프로파일 차원 이동 — NO-OP
    switchProfile(p, target)
  }

  function onRespawned(event) {
    var p = playerFromEvent(event)
    if (!p || !isPlayerLike(p)) return
    var target = targetProfileOf(p)
    var active = getActive(p)
    if (!active) { setActive(p, target); return }
    if (active === target) return   // 같은 프로파일 부활 — DeathKeep 복원·생활 무덤은 각자 그대로
    // 다른 프로파일 차원에서 부활 — 대기 중인 RRPG 사망 스냅샷이 있으면 먼저 복원한 뒤 전환
    settlePending(p)
    switchProfile(p, target)
  }

  function onLoggedIn(event) {
    var p = playerFromEvent(event)
    if (!p || !isPlayerLike(p)) return
    var target = targetProfileOf(p)
    var active = getActive(p)
    if (!active) {
      // 최초 접속(업데이트 직후 포함) — 지금 들고 있는 인벤을 그대로 보존하고 현재 차원 프로파일로 고정
      setActive(p, target)
      info('최초 접속 초기화 — 현재 인벤을 그대로 ' + (target === P_RRPG ? 'RRPG' : '생활') + ' 프로파일로 고정 (차원 ' + (entityDimId(p) || '?') + ')')
      return
    }
    if (active === target) return
    if (isDeadPlayer(p)) return   // 죽은 화면 재접속 — 부활(respawned) 때 처리
    settlePending(p)
    switchProfile(p, target)
  }

  function onLoggedOut(event) {
    var p = playerFromEvent(event)
    if (!p || !isPlayerLike(p)) return
    var target = targetProfileOf(p)
    var active = getActive(p)
    if (!active || active === target) return   // 정상 — 아무것도 쓰지 않는다 (현재 인벤이 곧 최신)
    if (isDeadPlayer(p)) return
    if (hasPendingDeathKeep(p)) { settlePending(p); return }
    // 비정상 불일치 — 로그아웃 전에 상태를 맞춰 둔다
    switchProfile(p, target)
  }

  // ── 서버 틱 안전망 (10틱 = 0.5초마다) ───────────────────────────────
  function collectInto(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      var guard = 0
      while (it.hasNext() && guard < 512) { guard++; out.push(it.next()) }
      return
    } catch (e0) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e2) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
  function onServerTick(event) {
    TICK_N++
    if (TICK_N % TICK_EVERY !== 0) return
    var server = null
    try { server = event.server } catch (e0) { server = null }
    if (!server) { try { server = event.server } catch (e1) {} }
    var players = playersOf(server)
    var i
    for (i = 0; i < players.length; i++) {
      try { reconcile(players[i]) } catch (eP) { warnOnce('tick_player', eP) }
    }
  }

  // ── 등록 ─────────────────────────────────────────────────────────
  function registerNative(className, label, fn) {
    try {
      if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
        warnOnce('native_' + label, 'NativeEvents 없음')
        return false
      }
      NativeEvents.onEvent(className, function (event) { try { fn(event) } catch (e) { warnOnce(label, e) } })
      return true
    } catch (eReg) { warnOnce('reg_' + label, eReg); return false }
  }
  registerNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', 'dim_change', onChangedDimension)

  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.respawned === 'function') {
      PlayerEvents.respawned(function (event) {
        try { onRespawned(event) } catch (e) { warnOnce('respawned', e) }
      })
    }
  } catch (eReg1) { warnOnce('reg_respawned', eReg1) }
  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.loggedIn === 'function') {
      PlayerEvents.loggedIn(function (event) {
        try { onLoggedIn(event) } catch (e) { warnOnce('loggedIn', e) }
      })
    }
  } catch (eReg2) { warnOnce('reg_loggedIn', eReg2) }
  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.loggedOut === 'function') {
      PlayerEvents.loggedOut(function (event) {
        try { onLoggedOut(event) } catch (e) { warnOnce('loggedOut', e) }
      })
    }
  } catch (eReg3) { warnOnce('reg_loggedOut', eReg3) }
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        try { onServerTick(event) } catch (eTick) { warnOnce('tick', eTick) }
      })
    } else {
      warnOnce('reg_tick_env', 'ServerEvents.tick 없음 — 틱 안전망 미등록')
    }
  } catch (eReg4) { warnOnce('reg_tick', eReg4) }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.invSplit = {
        PROFILE_LIFE: P_LIFE,
        PROFILE_RRPG: P_RRPG,
        K_ACTIVE: K_ACTIVE,
        K_INV: K_INV,
        K_CURIO: K_CURIO,
        K_CARRY: K_CARRY,
        isRrpgProfileDim: isRrpgProfileDim,
        profileOfDim: profileOfDim,
        getActive: getActive,
        targetProfileOf: targetProfileOf,
        switchProfile: switchProfile,
        reconcile: reconcile,
        saveProfile: saveProfile,
        restoreProfile: restoreProfile,
        onServerTick: onServerTick
      }
    }
  } catch (eBridge) {}

  info('로드 완료 — 생활 ↔ RRPG 인벤토리 분리 (메인36·갑옷4·보조손·Curios · 원 지갑·경험치는 공유 · NeoForge persistentData 저장 · 10틱 안전망)')
})()
