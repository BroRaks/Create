// kubejs/server_scripts/Fishing_Server_v1.js
// 🎣 커스텀 낚시 서버 — 바닐라 낚시 가로채기 · 타이밍 미니게임 서버 판정 · 크기/무게 NBT · 기록 · 판매 (v1 · 2026-12-22)
//
// ── 흐름 ─────────────────────────────────────────────────────────
//   1) 바닐라 낚시로 물고기가 걸리면 ItemFishedEvent 가 온다.
//      → 바닐라 드랍을 비우고 이벤트를 취소한 뒤, 서버가 어종·등급을 뽑아 미니게임 세션을 연다.
//      → 클라로 fishing:minigame_start · fishing:minigame_round 패킷을 보낸다(어종 이름은 숨긴다).
//   2) 플레이어가 우클릭/좌클릭/Space 로 타이밍에 맞춰 누르면 클라가 fishing:minigame_tap {sid, round} 를 보낸다.
//      → 서버는 '패킷이 도착한 서버 시각 - 라운드 시작 시각'으로만 성공/완벽/실패를 판정한다.
//      → 클라이언트가 보낸 결과·어종·확률은 아예 읽지 않는다(위조 패킷으로 신화/완벽 포획 불가).
//   3) 모든 라운드를 통과하면 서버가 크기·무게·판정·판매가를 직접 계산해 custom_data 에 넣은 물고기를 지급한다.
//      → 전 라운드가 'perfect' 구간이면 완벽 포획(크기·무게 +15%). 헛탭 3회/제한 시간 초과/이탈/사망/차원 변경/GUI 열림 → 실패(미지급).
//   4) 개인 최고 기록은 player.persistentData('fishing_records_v1', JSON)에 저장한다.
//
// ── 판매 안전 ────────────────────────────────────────────────────
//   · /물고기판매 (손에 든 물고기) · /물고기판매 전체 (인벤토리 0~35번 칸 일괄) · /물고기도감
//   · 판매가는 아이템에 저장된 fish_price 를 믿지 않고 어종·크기·무게(범위로 자름)로 다시 계산한다.
//   · 돈은 기존 상점·출석과 같은 Create: Numismatics 은행 계좌(BANK)에 잔액 증가 검증 후 입금한다.
//   · 물고기는 태그·제작·화로 레시피에 쓰이지 않는 독립 아이템(kubejs:fish_*)이다 → 가공 차익 0건.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · global 새 키 대입 금지.
(function () {
  var F = (typeof global !== 'undefined' && global) ? global.FishingCore : null
  var TAG = '[낚시] '
  if (!F) {
    try { console.error(TAG + 'Fishing_Shared_v1.js 가 없어 커스텀 낚시를 켜지 못했습니다.') } catch (e0) {}
    return
  }

  var CH_START = 'fishing:minigame_start'
  var CH_ROUND = 'fishing:minigame_round'
  var CH_FEEDBACK = 'fishing:minigame_feedback'
  var CH_RESULT = 'fishing:minigame_result'
  var CH_TAP = 'fishing:minigame_tap'
  var CH_CANCEL = 'fishing:minigame_cancel'
  var REC_KEY = 'fishing_records_v1'
  var SELL_COOLDOWN_MS = 700
  var MOVE_LIMIT = 20          // 시작 지점에서 20블록 넘게 멀어지면 취소
  var MAX_TAPS_SAVE = 200

  var failLog = {}
  function logOnce(key, err) {
    if (failLog[key]) return
    failLog[key] = true
    try { console.error(TAG + key + ': ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 기본 읽기/쓰기 도우미
  // ══════════════════════════════════════════════════════════════
  function uuidOf(p) {
    if (!p) return ''
    try { if (p.uuid) return String(p.uuid) } catch (e1) {}
    try { if (typeof p.getUUID === 'function') return String(p.getUUID()) } catch (e2) {}
    try { return String(p.username || p.getName().getString() || '') } catch (e3) {}
    return ''
  }
  function nameOf(p) {
    if (!p) return '?'
    try { if (typeof p.getName === 'function') return String(p.getName().getString()) } catch (e1) {}
    try { if (p.username) return String(p.username) } catch (e2) {}
    return uuidOf(p) || '?'
  }
  function serverOf(p) {
    if (!p) return null
    try { if (p.server) return p.server } catch (e1) {}
    try { if (typeof p.getServer === 'function') return p.getServer() } catch (e2) {}
    return null
  }
  function levelOf(p) {
    if (!p) return null
    try { if (typeof p.level === 'function') { var a = p.level(); if (a) return a } } catch (e1) {}
    try { if (p.level) return p.level } catch (e2) {}
    try { if (typeof p.getLevel === 'function') return p.getLevel() } catch (e3) {}
    return null
  }
  function dimOf(p) {
    var lv = levelOf(p)
    if (!lv) return ''
    var d = null
    try { d = lv.dimension } catch (e0) { d = null }
    // 이 KubeJS 빌드에서 level.dimension 은 문자열 프로퍼티일 수 있다
    try { var d1 = lv.dimension(); if (d1) { if (d1.location) return String(d1.location()); return String(d1) } } catch (e1) {}
    try { if (d && typeof d === 'object' && d.location) return String(d.location()) } catch (e2) {}
    try { if (typeof d === 'string') return d } catch (e3) {}
    try { return String(lv.dimension().location()) } catch (e4) {}
    return ''
  }
  function posOf(p) {
    if (!p) return null
    var x = NaN, y = NaN, z = NaN
    try { x = Number(p.x); y = Number(p.y); z = Number(p.z) } catch (e1) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
      try { x = Number(p.getX()); y = Number(p.getY()); z = Number(p.getZ()) } catch (e2) {}
    }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function onlinePlayers(server) {
    var out = []
    if (!server) return out
    var list = null
    try { list = server.getPlayerList().getPlayers() } catch (e1) { return out }
    if (!list) return out
    try {
      if (typeof list.size === 'function' && typeof list.get === 'function') {
        var n = Number(list.size())
        for (var i = 0; i < n; i++) out.push(list.get(i))
        return out
      }
    } catch (e2) {}
    try { for (var j = 0; j < list.length; j++) out.push(list[j]) } catch (e3) {}
    return out
  }
  function findPlayer(server, uuid) {
    var all = onlinePlayers(server)
    for (var i = 0; i < all.length; i++) {
      if (all[i] && uuidOf(all[i]) === uuid) return all[i]
    }
    return null
  }
  function broadcast(server, text) {
    try { if (server && typeof server.tell === 'function') { server.tell(Text.of(String(text))); return true } } catch (e1) {}
    try {
      var all = onlinePlayers(server)
      for (var i = 0; i < all.length; i++) { try { all[i].tell(Text.of(String(text))) } catch (e2) {} }
      return all.length > 0
    } catch (e3) {}
    return false
  }
  function nbtStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try { if (typeof d.getString === 'function') { var a = String(d.getString(key) || ''); if (a) return a } } catch (e1) {}
    try { var v = d[key]; if (v !== undefined && v !== null) { var s = String(v); if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1); if (s && s !== 'undefined' && s !== 'null') return s } } catch (e2) {}
    return defVal === undefined ? '' : defVal
  }
  function nbtNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.contains === 'function' && !d.contains(key)) {
        // 아래 JS 객체 경로로 넘어간다
      } else if (typeof d.getDouble === 'function') {
        var n = Number(d.getDouble(key))
        if (isFinite(n)) return n
      }
    } catch (e1) {}
    try { if (typeof d.getInt === 'function') { var n2 = Number(d.getInt(key)); if (isFinite(n2)) return n2 } } catch (e2) {}
    try { var v = Number(d[key]); if (isFinite(v)) return v } catch (e3) {}
    return defVal
  }

  // ══════════════════════════════════════════════════════════════
  // 2) custom_data 읽기/쓰기 (1.21.1 DataComponents)
  // ══════════════════════════════════════════════════════════════
  var J = { tag: null, customData: null, dc: null, component: null }
  function jcls() {
    if (!J.tag) { try { J.tag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e1) { J.tag = null } }
    if (!J.customData) { try { J.customData = Java.loadClass('net.minecraft.world.item.component.CustomData') } catch (e2) { J.customData = null } }
    if (!J.dc) { try { J.dc = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e3) { J.dc = null } }
    if (!J.component) { try { J.component = Java.loadClass('net.minecraft.network.chat.Component') } catch (e4) { J.component = null } }
    return J
  }
  function isEmptyStack(st) {
    if (!st) return true
    try { if (typeof st.isEmpty === 'function') return !!st.isEmpty() } catch (e1) {}
    try { if (st.count !== undefined && Number(st.count) <= 0) return true } catch (e2) {}
    try { if (String(st.id) === 'minecraft:air') return true } catch (e3) {}
    return false
  }
  function tagOfStack(stack) {
    if (isEmptyStack(stack)) return null
    var j = jcls()
    if (j.dc) {
      try {
        var cd = stack.get(j.dc.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') return cd.copyTag()
          if (cd.tag) return cd.tag
        }
      } catch (e1) {}
    }
    try {
      var t = stack.nbt
      if (t) return (typeof t.copy === 'function') ? t.copy() : t
    } catch (e2) {}
    return null
  }
  function tagStr(tag, key) {
    try { if (tag && typeof tag.getString === 'function') return String(tag.getString(key) || '') } catch (e1) {}
    try { if (tag && tag[key] !== undefined && tag[key] !== null) return String(tag[key]) } catch (e2) {}
    return ''
  }
  function tagNum(tag, key) {
    try { if (tag && typeof tag.getDouble === 'function') { var n = Number(tag.getDouble(key)); if (isFinite(n)) return n } } catch (e1) {}
    try { if (tag && typeof tag.getInt === 'function') { var n2 = Number(tag.getInt(key)); if (isFinite(n2)) return n2 } } catch (e2) {}
    try { if (tag && tag[key] !== undefined && tag[key] !== null) { var v = Number(tag[key]); if (isFinite(v)) return v } } catch (e3) {}
    return NaN
  }
  function writeFishData(stack, fish, roll, recInfo) {
    var j = jcls()
    if (!j.tag) return false
    var tag = new j.tag()
    try {
      tag.putString('fish_id', fish.id)
      tag.putString('fish_base', fish.base)
      tag.putDouble('fish_size', roll.sizeCm)
      tag.putDouble('fish_weight', roll.weightKg)
      tag.putString('fish_tier', roll.tier)
      tag.putInt('fish_price', roll.price)
      tag.putInt('fish_perfect', roll.perfect ? 1 : 0)
      tag.putInt('fish_record', recInfo && recInfo.isRecord ? 1 : 0)
      tag.putString('fish_caught', String(Date.now()))
    } catch (eT) { return false }
    var wrote = false
    if (j.dc && j.customData) {
      try {
        stack.set(j.dc.CUSTOM_DATA, j.customData.of(tag))
        wrote = true
      } catch (e1) { wrote = false }
    }
    if (!wrote) {
      try { stack.set('minecraft:custom_data', tag); wrote = true } catch (e2) { wrote = false }
    }
    if (!wrote) {
      try { stack.nbt = tag; wrote = true } catch (e3) { wrote = false }
    }
    if (!wrote) return false
    // 되읽기 검증
    var back = tagOfStack(stack)
    if (!back) return false
    var chkSize = tagNum(back, 'fish_size')
    var chkId = tagStr(back, 'fish_id')
    if (chkId !== fish.id) return false
    if (!(Math.abs(chkSize - roll.sizeCm) < 0.011)) return false
    return true
  }
  function setItemName(stack, name) {
    var j = jcls()
    if (j.dc && j.dc.CUSTOM_NAME) {
      try {
        if (j.component && typeof j.component.literal === 'function') {
          stack.set(j.dc.CUSTOM_NAME, j.component.literal(String(name)))
          return true
        }
      } catch (e1) {}
      try { stack.set(j.dc.CUSTOM_NAME, Text.of(String(name))); return true } catch (e2) {}
    }
    try { stack.set('minecraft:custom_name', Text.of(String(name))); return true } catch (e3) {}
    return false
  }
  function makeFishStack(fish, roll, recInfo) {
    var st = null
    try { st = Item.of(fish.id) } catch (e1) { st = null }
    if (!st || isEmptyStack(st)) return null
    try { st.setCount(1) } catch (e2) {}
    try { setItemName(st, F.itemName(fish, roll.tier)) } catch (e3) {}
    var ok = false
    try { ok = writeFishData(st, fish, roll, recInfo) } catch (e4) { ok = false }
    if (!ok) logOnce('nbt_write', fish.id + ' custom_data 쓰기/검증 실패')
    return st
  }
  //   아이템에서 물고기 정보 읽기 — 저장된 가격은 쓰지 않고 범위로 잘라 다시 계산한다
  function fishDataOf(stack) {
    if (isEmptyStack(stack)) return null
    var id = ''
    try { id = String(stack.id) } catch (e1) { return null }
    var fish = F.fishOf(id)
    if (!fish) return null
    var tag = tagOfStack(stack)
    if (!tag) return null
    var size = tagNum(tag, 'fish_size')
    var weight = tagNum(tag, 'fish_weight')
    if (!isFinite(size) || !isFinite(weight) || size <= 0 || weight <= 0) return null
    var cm = F.clamp(size, fish.sizeMin, fish.sizeMax)
    var kg = F.clamp(weight, fish.weightMin, fish.weightMax)
    return {
      fish: fish,
      sizeCm: cm,
      weightKg: kg,
      ratioSize: F.sizeRatioOf(fish, cm),
      ratioWeight: F.weightRatioOf(fish, kg),
      tier: F.tierOfRatios(F.sizeRatioOf(fish, cm), F.weightRatioOf(fish, kg)),
      price: F.sellValueOf(fish, cm, kg),
      perfect: tagNum(tag, 'fish_perfect') > 0,
      record: tagNum(tag, 'fish_record') > 0
    }
  }
  function invOf(p) {
    if (!p) return null
    try { var a = p.getInventory(); if (a) return a } catch (e1) {}
    try { if (p.inventory) return p.inventory } catch (e2) {}
    return null
  }
  function invSize(inv) {
    if (!inv) return 0
    try { if (typeof inv.getContainerSize === 'function') { var n = Number(inv.getContainerSize()); if (n > 0) return n } } catch (e1) {}
    try { if (typeof inv.getSize === 'function') { var n2 = Number(inv.getSize()); if (n2 > 0) return n2 } } catch (e2) {}
    try { var s = inv.size; if (typeof s === 'function') { var n3 = Number(s()); if (n3 > 0) return n3 } else if (Number(s) > 0) return Number(s) } catch (e3) {}
    return 36
  }
  function clearSlot(p, idx) {
    var inv = invOf(p)
    if (!inv) return false
    var st = null
    try { st = inv.getItem(idx) } catch (e1) { st = null }
    if (!st) return false
    var before = 1
    try { before = st.getCount ? Number(st.getCount()) : 1 } catch (e2) {}
    if (before <= 0) return false
    try { st.setCount(0) } catch (e3) {}
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e4) {}
    try {
      var after = inv.getItem(idx)
      if (after && !isEmptyStack(after)) {
        var air = Item.of('minecraft:air')
        if (air) inv.setItem(idx, air)
      }
    } catch (e5) {}
    var fin = null
    try { fin = inv.getItem(idx) } catch (e6) {}
    return isEmptyStack(fin)
  }
  function giveStack(p, st) {
    if (!p || !st) return false
    try {
      var r = p.give(st)
      return r === undefined ? true : !!r
    } catch (e1) {}
    try { return !!p.getInventory().add(st) } catch (e2) {}
    try { p.drop(st, false); return false } catch (e3) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 3) Create: Numismatics 은행 입금 (상점·출석과 같은 계좌)
  // ══════════════════════════════════════════════════════════════
  var NJ = { bank: null, type: null, saved: null, coin: null, cache: {}, lastTryAt: 0, lastFailAt: 0, depositMode: '', err: '' }
  var NJ_RETRY_MS = 4000
  var NJ_FAIL_COOLDOWN_MS = 1500
  var INT_MAX = 2147483647

  function njInit(force) {
    if (NJ.bank && NJ.type) return true
    var now = Date.now()
    if (!force && NJ.lastTryAt && now - NJ.lastTryAt < NJ_RETRY_MS) return !!NJ.bank
    NJ.lastTryAt = now
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n.BANK
    } catch (e1) { NJ.bank = null; NJ.err = String(e1) }
    if (!NJ.saved) { try { NJ.saved = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e2) { NJ.saved = null } }
    if (!NJ.type) { try { NJ.type = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type') } catch (e3) { NJ.type = null } }
    if (!NJ.coin) { try { NJ.coin = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.Coin') } catch (e4) { NJ.coin = null } }
    return !!NJ.bank
  }
  function njDirty() {
    if (!NJ.bank) return
    try { if (typeof NJ.bank.markBankDirty === 'function') NJ.bank.markBankDirty() } catch (e) {}
  }
  function accountStillRegistered(acct, uuid) {
    if (!acct || !uuid || !NJ.bank) return false
    var map = null
    try { map = NJ.bank.accounts } catch (e1) { map = null }
    if (!map) return true
    var cur = null
    try { cur = map.get(uuid) } catch (e2) { return true }
    if (!cur) return false
    return cur === acct
  }
  function accountOf(player) {
    if (!player) return null
    if (!njInit(false)) return null
    var uuid = ''
    try { uuid = String(player.uuid) } catch (e0) {}
    var key = uuid || nameOf(player)
    var cached = NJ.cache[key]
    if (cached) {
      if (accountStillRegistered(cached, uuid)) return cached
      try { delete NJ.cache[key] } catch (eD) {}
    }
    if (NJ.lastFailAt && Date.now() - NJ.lastFailAt < NJ_FAIL_COOLDOWN_MS) return null
    var acct = null
    try { acct = NJ.bank.getAccount(player) } catch (e1) {}
    if (!acct && uuid) { try { acct = NJ.bank.getAccount(uuid) } catch (e2) {} }
    if (!acct && uuid) { try { acct = NJ.bank.accounts.get(uuid) } catch (e3) {} }
    if (!acct && uuid && NJ.saved) {
      try {
        var srv = serverOf(player)
        if (srv) acct = NJ.saved.load(srv).getAccounts().get(uuid)
      } catch (e4) {}
    }
    if (!acct && uuid && NJ.type) {
      try { acct = NJ.bank.getOrCreateAccount(uuid, NJ.type.PLAYER) } catch (e5) {}
      if (acct) njDirty()
    }
    if (acct) {
      NJ.cache[key] = acct
      NJ.lastFailAt = 0
    } else {
      NJ.lastFailAt = Date.now()
    }
    return acct
  }
  function balanceOfAcct(acct) {
    if (!acct) return -1
    try { var n = Number(acct.getBalance()); if (isFinite(n)) return Math.floor(n) } catch (e1) {}
    return -1
  }
  function depositChunk(acct, chunk) {
    var before = balanceOfAcct(acct)
    if (before < 0) return 0
    var modes = NJ.depositMode ? [NJ.depositMode] : ['int', 'coin']
    for (var i = 0; i < modes.length; i++) {
      var mode = modes[i]
      if (mode === 'coin' && !(NJ.coin && NJ.coin.SPUR)) continue
      try {
        if (mode === 'int') acct.deposit(chunk)
        else acct.deposit(NJ.coin.SPUR, chunk)
      } catch (e1) {
        var afterErr = balanceOfAcct(acct)
        if (afterErr > before) {
          NJ.depositMode = mode
          return Math.min(chunk, afterErr - before)
        }
        if (afterErr < 0) return 0
        continue
      }
      var after = balanceOfAcct(acct)
      if (after < 0) return 0
      var delta = after - before
      if (delta > 0) NJ.depositMode = mode
      return Math.max(0, Math.min(chunk, delta))
    }
    return 0
  }
  //   실제로 입금·검증된 금액을 돌려준다 (0 ~ amount)
  function depositMoney(player, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (!(want > 0)) return 0
    var acct = accountOf(player)
    if (!acct) return 0
    var paid = 0
    var guard = 0
    while (paid < want && guard < 1000) {
      guard++
      var chunk = Math.min(want - paid, INT_MAX)
      var got = depositChunk(acct, chunk)
      if (got <= 0) break
      paid += got
      if (got < chunk) break
    }
    if (paid > 0) njDirty()
    if (paid < want) {
      var key = ''
      try { key = String(player.uuid) } catch (eK) {}
      if (key) { try { delete NJ.cache[key] } catch (eC) {} }
      NJ.lastFailAt = 0
    }
    return paid
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 개인 기록 (persistentData · JSON)
  // ══════════════════════════════════════════════════════════════
  function loadRecords(p) {
    var txt = ''
    try { if (p && p.persistentData) txt = String(p.persistentData.getString(REC_KEY) || '') } catch (e1) { txt = '' }
    if (!txt) return {}
    try {
      var d = JSON.parse(txt)
      if (d && typeof d === 'object' && !(d instanceof Array)) return d
    } catch (e2) {}
    return {}
  }
  function saveRecords(p, rec) {
    try {
      p.persistentData.putString(REC_KEY, JSON.stringify(rec))
      return true
    } catch (e1) { return false }
  }
  function discoveredCount(rec) {
    var n = 0
    for (var k in rec) {
      if (!rec.hasOwnProperty) { n++; continue }
      if (rec.hasOwnProperty(k)) n++
    }
    return n
  }
  var TIER_RANK = { normal: 0, big: 1, whale: 2 }
  function recordCatch(p, fish, roll) {
    var rec = loadRecords(p)
    var prev = rec[fish.base] || null
    var first = !prev
    var prevSize = (prev && isFinite(Number(prev.size))) ? Number(prev.size) : -1
    var prevWeight = (prev && isFinite(Number(prev.weight))) ? Number(prev.weight) : -1
    var newSize = roll.sizeCm > prevSize + 0.0001
    var newWeight = roll.weightKg > prevWeight + 0.0001
    var prevCount = (prev && isFinite(Number(prev.count))) ? Math.floor(Number(prev.count)) : 0
    var prevPerfect = (prev && isFinite(Number(prev.perfect))) ? Math.floor(Number(prev.perfect)) : 0
    var prevRank = (prev && prev.bestTier) ? (TIER_RANK[String(prev.bestTier)] || 0) : 0
    var cur = {
      name: fish.name,
      grade: fish.grade,
      size: prevSize > roll.sizeCm ? prevSize : roll.sizeCm,
      weight: prevWeight > roll.weightKg ? prevWeight : roll.weightKg,
      count: prevCount + 1,
      perfect: prevPerfect + (roll.perfect ? 1 : 0),
      bestTier: (TIER_RANK[roll.tier] || 0) > prevRank ? roll.tier : (prev && prev.bestTier ? String(prev.bestTier) : 'normal')
    }
    rec[fish.base] = cur
    saveRecords(p, rec)
    return {
      isRecord: newSize || newWeight,
      newSize: newSize,
      newWeight: newWeight,
      first: first,
      discovered: discoveredCount(rec),
      bestSize: Number(cur.size),
      bestWeight: Number(cur.weight),
      count: cur.count
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 서식·시간·날씨·행운
  // ══════════════════════════════════════════════════════════════
  function biomeIdOf(p, lv) {
    if (!p || !lv) return ''
    try {
      var pos = null
      try { if (typeof p.blockPosition === 'function') pos = p.blockPosition() } catch (e0) {}
      if (!pos) pos = { x: Math.floor(Number(p.x) || 0), y: Math.floor(Number(p.y) || 0), z: Math.floor(Number(p.z) || 0) }
      var h = null
      try { if (typeof lv.getBiome === 'function') h = lv.getBiome(pos) } catch (e1) {}
      if (!h) return ''
      try {
        var opt = h.unwrapKey()
        if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) return String(opt.get().location())
      } catch (e2) {}
      try { if (typeof h.getRegisteredName === 'function') return String(h.getRegisteredName()) } catch (e3) {}
      var s = ''
      try { s = String(h) } catch (e4) {}
      var m = /[a-z0-9_.-]+:[a-z0-9_./-]+/.exec(s)
      if (m) return String(m[0])
      return s.toLowerCase()
    } catch (eAll) {}
    return ''
  }
  function contextOf(p, dropIds) {
    var out = { habitat: 'fresh', night: false, rain: false }
    var lv = levelOf(p)
    var t = NaN
    try { if (lv && typeof lv.getDayTime === 'function') t = Number(lv.getDayTime()) } catch (e1) {}
    if (isNaN(t)) {
      try { var srv = serverOf(p); if (srv && srv.overworld) t = Number(srv.overworld().getDayTime()) } catch (e2) {}
    }
    if (!isNaN(t) && isFinite(t)) {
      var tod = ((t % 24000) + 24000) % 24000
      out.night = tod >= 13000 && tod < 23000
    }
    try { if (lv && typeof lv.isRaining === 'function') out.rain = !!lv.isRaining() } catch (e3) {}
    if (!out.rain && lv && typeof lv.isRainingAt === 'function') {
      try {
        var pp = null
        try { pp = p.blockPosition() } catch (eP) {}
        if (pp) out.rain = !!lv.isRainingAt(pp)
      } catch (e4) {}
    }
    var bid = biomeIdOf(p, lv)
    if (bid) {
      if (bid.indexOf('ocean') >= 0 || bid.indexOf('beach') >= 0 || bid.indexOf('reef') >= 0) out.habitat = 'sea'
      else if (bid.indexOf('river') >= 0 || bid.indexOf('swamp') >= 0 || bid.indexOf('mangrove') >= 0 ||
        bid.indexOf('jungle') >= 0 || bid.indexOf('forest') >= 0 || bid.indexOf('taiga') >= 0 ||
        bid.indexOf('plains') >= 0 || bid.indexOf('meadow') >= 0 || bid.indexOf('grove') >= 0) out.habitat = 'fresh'
    }
    if (dropIds && dropIds.length) {
      var hint = ''
      for (var i = 0; i < dropIds.length; i++) {
        var di = String(dropIds[i])
        if (di === 'minecraft:tropical_fish' || di === 'minecraft:pufferfish') hint = 'sea'
        if (di === 'minecraft:salmon' && !bid) hint = 'fresh'
      }
      if (hint && !bid) out.habitat = hint
    }
    return out
  }
  function holderIdOf(h) {
    if (!h) return ''
    try {
      var k = h.unwrapKey()
      if (k && typeof k.isPresent === 'function' && k.isPresent()) return String(k.get().location())
    } catch (e1) {}
    try { if (typeof h.getRegisteredName === 'function') return String(h.getRegisteredName()) } catch (e2) {}
    try { return String(h) } catch (e3) {}
    return ''
  }
  function enchLevelOf(stack, wantId) {
    if (isEmptyStack(stack)) return 0
    try {
      var DC = Java.loadClass('net.minecraft.core.component.DataComponents')
      var IE = Java.loadClass('net.minecraft.world.item.enchantment.ItemEnchantments')
      var got = stack.getOrDefault(DC.ENCHANTMENTS, IE.EMPTY)
      if (got && typeof got.keySet === 'function') {
        var it = got.keySet().iterator()
        while (it.hasNext()) {
          var h = it.next()
          if (holderIdOf(h) === wantId) return Math.floor(Number(got.getLevel(h)) || 0)
        }
      }
    } catch (e1) {}
    try {
      var s = String(stack.getEnchantments ? stack.getEnchantments() : '')
      var idx = s.indexOf(wantId)
      if (idx >= 0) {
        var tail = s.substring(idx + wantId.length)
        var m = /lvl[:=]\s*(\d+)/.exec(tail)
        if (m) return Math.floor(Number(m[1]))
      }
    } catch (e2) {}
    return 0
  }
  function luckLevelOf(p) {
    var rod = null
    try { rod = p.mainHandItem } catch (e1) { rod = null }
    var rid = ''
    try { if (rod) rid = String(rod.id) } catch (e2) {}
    if (rid.indexOf('fishing_rod') < 0) {
      try {
        var off = p.offHandItem
        if (off && String(off.id).indexOf('fishing_rod') >= 0) rod = off
        else rod = null
      } catch (e3) { rod = null }
    }
    if (!rod) return 0
    return Math.max(0, Math.min(3, enchLevelOf(rod, 'minecraft:luck_of_the_sea')))
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 소리 · 파티클 연출
  // ══════════════════════════════════════════════════════════════
  function playSound(p, id, vol, pitch) {
    if (!p) return false
    try {
      if (typeof p.playSound === 'function') {
        p.playSound(String(id), Number(vol), Number(pitch))
        return true
      }
    } catch (e1) {}
    return false
  }
  var PT = null
  function particleOf(name) {
    if (!PT) { try { PT = Java.loadClass('net.minecraft.core.particles.ParticleTypes') } catch (e0) { PT = null } }
    if (!PT) return null
    try {
      var v = PT[name]
      if (v === undefined || v === null) return null
      return v
    } catch (e1) { return null }
  }
  function spawnParticles(p, name, count, spread, speed, yOff) {
    if (!p) return false
    var lv = levelOf(p)
    var pos = posOf(p)
    if (!lv || !pos || typeof lv.sendParticles !== 'function') return false
    var pt = particleOf(name)
    if (!pt) return false
    var n = Math.floor(Number(count))
    if (!(n > 0)) return false
    var sp = Number(spread)
    if (isNaN(sp) || sp < 0) sp = 0.4
    var v = Number(speed)
    if (isNaN(v)) v = 0.05
    var yo = Number(yOff)
    if (isNaN(yo)) yo = 1.0
    try {
      lv.sendParticles(pt, pos.x, pos.y + yo, pos.z, n, sp, sp * 0.6, sp, v)
      return true
    } catch (e1) { return false }
  }
  function playBiteHint(p, grade) {
    var gid = grade.id
    if (gid === 'mythic') {
      playSound(p, 'minecraft:block.bell.use', 1.0, 1.5)
      playSound(p, 'minecraft:ui.toast.challenge_complete', 1.0, 1.15)
      spawnParticles(p, 'END_ROD', 24, 0.7, 0.04, 1.2)
      spawnParticles(p, 'HAPPY_VILLAGER', 24, 0.8, 0.0, 1.0)
      spawnParticles(p, 'SPLASH', 14, 0.5, 0.1, 0.5)
    } else if (gid === 'legendary') {
      playSound(p, 'minecraft:block.bell.use', 0.9, 1.2)
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.7, 1.5)
      spawnParticles(p, 'END_ROD', 14, 0.6, 0.04, 1.2)
      spawnParticles(p, 'HAPPY_VILLAGER', 14, 0.7, 0.0, 1.0)
      spawnParticles(p, 'SPLASH', 10, 0.5, 0.1, 0.5)
    } else if (gid === 'rare') {
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.65, 1.35)
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.8, 1.1)
      spawnParticles(p, 'BUBBLE', 10, 0.4, 0.05, 0.8)
      spawnParticles(p, 'SPLASH', 8, 0.45, 0.08, 0.5)
    } else if (gid === 'uncommon') {
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.85, 1.15)
      spawnParticles(p, 'BUBBLE', 6, 0.35, 0.05, 0.8)
      spawnParticles(p, 'SPLASH', 8, 0.4, 0.08, 0.5)
    } else {
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.7, 1.0)
      spawnParticles(p, 'SPLASH', 6, 0.35, 0.06, 0.5)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7) 미니게임 세션 (서버 권위)
  // ══════════════════════════════════════════════════════════════
  var sessions = {}
  var sessionSeq = 0
  function newSessionId() {
    try {
      var U = Java.loadClass('java.util.UUID')
      if (U && typeof U.randomUUID === 'function') return String(U.randomUUID())
    } catch (e1) {}
    sessionSeq++
    return 'fish-' + String(Date.now().toString(36)) + '-' + String(sessionSeq) + '-' + String(Math.floor(Math.random() * 2176782336).toString(36))
  }
  function sessionCount() {
    var n = 0
    for (var k in sessions) { if (sessions.hasOwnProperty && sessions.hasOwnProperty(k)) n++; else n++ }
    return n
  }
  function sendStart(p, s) {
    try {
      p.sendData(CH_START, {
        sid: s.id,
        grade: s.grade.id,
        gradeName: s.grade.name,
        rounds: s.rounds.length,
        hint: s.grade.hint,
        introMs: F.MINIGAME.introMs
      })
    } catch (e1) { logOnce('send_start', e1) }
  }
  function sendRound(p, s) {
    var r = s.rounds[s.roundIndex]
    if (!r) return
    s.roundStartedAt = Date.now()
    try {
      p.sendData(CH_ROUND, {
        sid: s.id,
        round: s.roundIndex,
        rounds: s.rounds.length,
        grade: s.grade.id,
        gradeName: s.grade.name,
        center: r.center,
        half: r.half,
        perfectHalf: r.perfectHalf,
        period: r.period,
        wobble: r.wobble,
        wobbleFreq: r.wobbleFreq,
        phase: r.phase,
        timeLimit: r.timeLimit,
        introMs: F.MINIGAME.introMs
      })
    } catch (e1) { logOnce('send_round', e1) }
  }
  function sendFeedback(p, s, kind) {
    try {
      p.sendData(CH_FEEDBACK, {
        sid: s.id,
        round: s.roundIndex,
        kind: kind,
        strikes: s.strikes,
        maxStrikes: F.MINIGAME.maxStrikes
      })
    } catch (e1) {}
  }
  function sendResult(p, s, outcome, reason, roll, recInfo, given) {
    try {
      var d = {
        sid: s.id,
        outcome: outcome,
        reason: reason || '',
        reasonText: reason ? (FAIL_TEXT[reason] || '아쉽게도 놓쳤어요...') : '',
        fishName: '',
        fishId: '',
        grade: s.grade.id,
        gradeName: s.grade.name,
        sizeCm: 0,
        weightKg: 0,
        tier: 'normal',
        price: 0,
        perfect: 0,
        record: 0,
        first: 0,
        newSize: 0,
        newWeight: 0,
        bestSize: 0,
        bestWeight: 0,
        discovered: 0,
        totalSpecies: F.FISH.length,
        given: 0
      }
      if (roll && recInfo) {
        d.fishName = s.fish.name
        d.fishId = s.fish.id
        d.sizeCm = roll.sizeCm
        d.weightKg = roll.weightKg
        d.tier = roll.tier
        d.price = roll.price
        d.perfect = roll.perfect ? 1 : 0
        d.record = recInfo.isRecord ? 1 : 0
        d.first = recInfo.first ? 1 : 0
        d.newSize = recInfo.newSize ? 1 : 0
        d.newWeight = recInfo.newWeight ? 1 : 0
        d.bestSize = recInfo.bestSize
        d.bestWeight = recInfo.bestWeight
        d.discovered = recInfo.discovered
        d.given = given ? 1 : 0
      }
      p.sendData(CH_RESULT, d)
    } catch (e1) { logOnce('send_result', e1) }
  }

  var FAIL_TEXT = {
    escaped: '아쉽게도 놓쳤어요... 물고기가 낚싯바늘을 뱉고 도망갔어요.',
    timeout: '아쉽게도 놓쳤어요... 시간이 초과되어 물고기가 도망갔어요.',
    moved: '아쉽게도 놓쳤어요... 자리를 떠나 낚시가 취소되었어요.',
    dead: '아쉽게도 놓쳤어요... 낚시 도중 쓰러졌어요.',
    gui: '아쉽게도 놓쳤어요... 화면을 열어 낚시가 취소되었어요.',
    logout: '아쉽게도 놓쳤어요... 접속이 끊겨 낚시가 취소되었어요.'
  }

  function startMinigame(p, server, fish, grade) {
    var key = uuidOf(p)
    if (!key) return false
    if (sessions[key]) return false
    var d = grade.diff
    var rounds = []
    for (var i = 0; i < d.rounds; i++) rounds.push(F.makeRound(grade.id, Math.random, i))
    var now = Date.now()
    var pos = posOf(p) || { x: 0, y: 0, z: 0 }
    var s = {
      id: newSessionId(),
      key: key,
      name: nameOf(p),
      fish: fish,
      grade: grade,
      rounds: rounds,
      roundIndex: 0,
      roundStartedAt: now,
      startedAt: now,
      expiresAt: now + F.maxWindowOf(grade.id),
      strikes: 0,
      results: [],
      lastTapAt: 0,
      origin: pos,
      dim: dimOf(p),
      ended: false
    }
    sessions[key] = s
    sendStart(p, s)
    sendRound(p, s)
    playBiteHint(p, grade)
    try {
      p.tell(Text.of('§b[낚시] §f' + grade.color + grade.name + ' 입질! §7우클릭·좌클릭·Space 로 타이밍을 맞춰 누르세요!'))
    } catch (eT) {}
    return true
  }

  function finishFail(server, p, s, reason) {
    if (!s || s.ended) return
    s.ended = true
    try { delete sessions[s.key] } catch (eD) {}
    var msg = FAIL_TEXT[reason] || FAIL_TEXT.escaped
    try { if (p) p.tell(Text.of('§7[낚시] ' + msg)) } catch (e1) {}
    try { if (p) playSound(p, 'minecraft:entity.villager.no', 0.6, 1.0) } catch (e2) {}
    if (p) sendResult(p, s, 'fail', reason, null, null, false)
  }

  function finishSuccess(server, p, s) {
    if (!s || s.ended) return
    s.ended = true
    try { delete sessions[s.key] } catch (eD) {}
    var allPerfect = s.results.length === s.rounds.length
    for (var i = 0; i < s.results.length; i++) if (s.results[i] !== 'perfect') allPerfect = false
    var perfect = allPerfect
    var fish = s.fish
    var roll = F.rollCatch(fish, Math.random(), Math.random(), perfect)
    var recInfo = recordCatch(p, fish, roll)
    var st = makeFishStack(fish, roll, recInfo)
    var given = false
    if (st) given = giveStack(p, st)

    var nameStr = F.itemName(fish, roll.tier)
    if (perfect) {
      playSound(p, 'minecraft:ui.toast.challenge_complete', 1.0, 1.25)
      playSound(p, 'minecraft:entity.player.levelup', 0.7, 1.3)
      spawnParticles(p, 'END_ROD', 18, 0.6, 0.04, 1.2)
      spawnParticles(p, 'HAPPY_VILLAGER', 18, 0.7, 0.0, 1.0)
      spawnParticles(p, 'SPLASH', 14, 0.5, 0.1, 0.5)
    } else {
      playSound(p, 'minecraft:entity.player.levelup', 0.5, 1.0)
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.7, 1.2)
      spawnParticles(p, 'SPLASH', 12, 0.5, 0.1, 0.5)
      spawnParticles(p, 'HAPPY_VILLAGER', 8, 0.5, 0.0, 1.0)
    }
    var head = perfect ? '§d§l★ 완벽 포획! ★' : '§a[낚시] 포획 성공!'
    var summary = nameStr + ' §r§7— §f' + F.fmt1(roll.sizeCm) + ' cm §7/ §f' + F.fmt2(roll.weightKg) + ' kg §7· §e' + F.comma(roll.price) + '원'
    try { p.tell(Text.of(head + ' §r' + summary + (recInfo.isRecord ? ' §6★' : ''))) } catch (e3) {}
    if (recInfo.isRecord) {
      var recMsg = recInfo.first
        ? '§6★ 도감 첫 등록! §f' + fish.name + ' §7— 최고 기록 ' + F.fmt1(recInfo.bestSize) + ' cm / ' + F.fmt2(recInfo.bestWeight) + ' kg §8(발견 ' + recInfo.discovered + '/' + F.FISH.length + ')'
        : '§6★ 개인 최고 기록 갱신! §f' + fish.name + ' §7— 최고 ' + F.fmt1(recInfo.bestSize) + ' cm / ' + F.fmt2(recInfo.bestWeight) + ' kg'
      try { p.tell(Text.of(recMsg)) } catch (e4) {}
      playSound(p, 'minecraft:ui.toast.challenge_complete', 0.6, 1.0)
    }
    var gid = s.grade.id
    if (roll.tier === 'whale' || gid === 'legendary' || gid === 'mythic') {
      var bcol = gid === 'mythic' ? '§d' : ((gid === 'legendary' || roll.tier === 'whale') ? '§6' : '§e')
      var bmsg = bcol + '🎣 [낚시] §f' + s.name + '님이 ' + nameStr + ' §f(을)를 낚았습니다! §7(' +
        F.fmt1(roll.sizeCm) + ' cm · ' + F.fmt2(roll.weightKg) + ' kg)' + (perfect ? ' §d★완벽 포획' : '')
      broadcast(server, bmsg)
      playSound(p, 'minecraft:block.bell.use', 0.8, 1.2)
    }
    sendResult(p, s, perfect ? 'perfect' : 'caught', '', roll, recInfo, given)
  }

  function onTapPacket(p, server, data) {
    if (!p || !data) return
    var key = uuidOf(p)
    if (!key) return
    var s = sessions[key]
    if (!s || s.ended) return
    var sid = nbtStr(data, 'sid', '')
    if (!sid || sid !== s.id) return
    var roundNo = Math.floor(nbtNum(data, 'round', -1))
    if (roundNo !== s.roundIndex) return
    var now = Date.now()
    if (s.lastTapAt && now - s.lastTapAt < F.MINIGAME.tapCooldownMs) return
    s.lastTapAt = now
    var r = s.rounds[s.roundIndex]
    var elapsed = now - s.roundStartedAt - F.MINIGAME.introMs
    var quality = 'miss'
    if (elapsed < 0) quality = 'miss'
    else if (elapsed > Number(r.timeLimit) + 400) quality = 'miss'
    else quality = F.judgeTap(r, elapsed, F.MINIGAME.latencyTolMs)
    if (quality === 'perfect' || quality === 'good') {
      s.results.push(quality)
      sendFeedback(p, s, quality)
      if (s.roundIndex >= s.rounds.length - 1) {
        finishSuccess(server, p, s)
        return
      }
      s.roundIndex++
      sendRound(p, s)
    } else {
      s.strikes++
      if (s.strikes >= F.MINIGAME.maxStrikes) {
        sendFeedback(p, s, 'strike')
        finishFail(server, p, s, 'escaped')
        return
      }
      sendFeedback(p, s, 'miss')
    }
  }

  function cancelSession(p, reason) {
    if (!p) return
    var key = uuidOf(p)
    if (!key) return
    var s = sessions[key]
    if (!s) return
    var server = serverOf(p)
    finishFail(server, p, s, reason || 'gui')
  }

  // ── 네트워크 수신 ──────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH_TAP, function (event) {
      safe('tap', function () {
        var p = event.player
        var server = event.server || serverOf(p)
        onTapPacket(p, server, event.data)
      })
    })
    NetworkEvents.dataReceived(CH_CANCEL, function (event) {
      safe('cancel', function () {
        var p = event.player
        if (!p) return
        var s = sessions[uuidOf(p)]
        if (!s) return
        var sid = nbtStr(event.data, 'sid', '')
        if (sid && sid !== s.id) return
        cancelSession(p, 'gui')
      })
    })
  } catch (eNet) {
    logOnce('net', eNet)
  }

  // ── 바닐라 낚시 가로채기 ────────────────────────────────────────
  function onFished(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) { p = null }
    if (!p) { try { p = event.player } catch (e1) { p = null } }
    if (!p) return
    var key = uuidOf(p)
    if (!key) return
    var drops = null
    try { drops = event.getDrops() } catch (e2) { drops = null }
    var ids = []
    try {
      if (drops && typeof drops.size === 'function' && typeof drops.get === 'function') {
        var n = Number(drops.size())
        for (var i = 0; i < n; i++) {
          var d = drops.get(i)
          if (d) ids.push(String(d.id))
        }
      }
    } catch (e3) {}
    // 이미 미니게임 중이면 새 보상 없이 바닐라 드랍만 막는다
    if (sessions[key]) {
      try { if (drops && typeof drops.clear === 'function') drops.clear() } catch (e4) {}
      try { event.setCanceled(true) } catch (e5) {}
      return
    }
    var luck = luckLevelOf(p)
    var grade = F.pickGrade(Math.random(), luck)
    var ctx = contextOf(p, ids)
    var fish = F.pickFish(grade.id, ctx, Math.random())
    if (!grade || !fish) return
    // 여기서부터 바닐라 드랍을 막는다 (취소 + 목록 비우기)
    try { if (drops && typeof drops.clear === 'function') drops.clear() } catch (e6) {}
    try { event.setCanceled(true) } catch (e7) {}
    var server = serverOf(p)
    startMinigame(p, server, fish, grade)
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemFishedEvent', function (event) {
        safe('fished', function () { onFished(event) })
      })
    } else {
      logOnce('nonative', 'NativeEvents 가 없어 낚시 가로채기를 등록하지 못했습니다.')
    }
  } catch (eReg) { logOnce('native_reg', eReg) }

  // ── 서버 틱: 타임아웃 · 사망 · 이동 · 차원 변경 안전 종료 ────────
  function safetyTick(server) {
    if (!server) return
    var now = Date.now()
    var keys = []
    for (var k in sessions) { if (Object.prototype.hasOwnProperty.call(sessions, k)) keys.push(k) }
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i]
      var s = sessions[key]
      if (!s || s.ended) { try { delete sessions[key] } catch (e0) {}; continue }
      var p = findPlayer(server, key)
      if (!p) { try { delete sessions[key] } catch (e1) {}; continue }
      var alive = true
      try { if (typeof p.isAlive === 'function') alive = !!p.isAlive() } catch (e2) {}
      var hp = NaN
      try { hp = Number(p.health) } catch (e3) {}
      if (!isNaN(hp) && hp <= 0) alive = false
      if (!alive) { finishFail(server, p, s, 'dead'); continue }
      if (dimOf(p) !== s.dim) { finishFail(server, p, s, 'moved'); continue }
      var pos = posOf(p)
      if (pos && s.origin) {
        var dx = pos.x - s.origin.x
        var dy = pos.y - s.origin.y
        var dz = pos.z - s.origin.z
        if (dx * dx + dy * dy + dz * dz > MOVE_LIMIT * MOVE_LIMIT) { finishFail(server, p, s, 'moved'); continue }
      }
      if (now > s.expiresAt) { finishFail(server, p, s, 'timeout'); continue }
      var r = s.rounds[s.roundIndex]
      if (r && now - s.roundStartedAt - F.MINIGAME.introMs > Number(r.timeLimit) + F.MINIGAME.timeoutGraceMs) {
        finishFail(server, p, s, 'timeout')
        continue
      }
    }
  }
  try {
    ServerEvents.tick(function (event) {
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (!server) return
        safetyTick(server)
      })
    })
  } catch (eTick) { logOnce('tick_reg', eTick) }

  // ══════════════════════════════════════════════════════════════
  // 8) 판매 · 도감 명령
  // ══════════════════════════════════════════════════════════════
  var lastSell = {}
  function sellRateOk(p) {
    var key = uuidOf(p)
    var now = Date.now()
    if (lastSell[key] && now - lastSell[key] < SELL_COOLDOWN_MS) return false
    var cnt = 0
    for (var k in lastSell) cnt++
    if (cnt > MAX_TAPS_SAVE) {
      for (var k2 in lastSell) { if (now - lastSell[k2] > 60000) delete lastSell[k2] }
    }
    lastSell[key] = now
    return true
  }
  function selectedSlotOf(p) {
    try { if (p.inventory && p.inventory.selected !== undefined) return Math.floor(Number(p.inventory.selected)) } catch (e1) {}
    try { var inv = p.getInventory(); if (inv && inv.selected !== undefined) return Math.floor(Number(inv.selected)) } catch (e2) {}
    return -1
  }
  function sellHeld(p) {
    if (!sellRateOk(p)) return 0
    var st = null
    try { st = p.mainHandItem } catch (e1) { st = null }
    if (!st) { try { if (typeof p.getMainHandItem === 'function') st = p.getMainHandItem() } catch (e2) { st = null } }
    if (isEmptyStack(st)) {
      try { p.tell(Text.of('§7[낚시] 손에 든 물고기가 없습니다. 판매할 물고기를 손에 들고 다시 입력해 주세요.')) } catch (e3) {}
      return 0
    }
    var info = fishDataOf(st)
    if (!info) {
      try { p.tell(Text.of('§7[낚시] 이 아이템은 팔 수 없어요. 낚시로 잡은 물고기(크기·무게 기록이 있는 것)만 판매할 수 있습니다.')) } catch (e4) {}
      return 0
    }
    var paid = depositMoney(p, info.price)
    if (paid <= 0) {
      try { p.tell(Text.of('§c[낚시] 은행 계좌로 입금하지 못해 판매를 취소했습니다. 잠시 후 다시 시도해 주세요.')) } catch (e5) {}
      return 0
    }
    var slot = selectedSlotOf(p)
    var removed = false
    if (slot >= 0) removed = clearSlot(p, slot)
    if (!removed) {
      // 슬롯을 못 비웠으면 들고 있는 스택 수량을 직접 줄인다 (maxStack 1)
      try { st.setCount(0); removed = true } catch (e6) {}
    }
    try {
      p.tell(Text.of('§a[낚시] §f' + F.itemName(info.fish, info.tier) + ' §7→ §e' + F.comma(paid) + '원 §a계좌에 입금했습니다! §8(' + F.fmt1(info.sizeCm) + ' cm · ' + F.fmt2(info.weightKg) + ' kg)'))
    } catch (e7) {}
    return 1
  }
  function sellAll(p) {
    if (!sellRateOk(p)) return 0
    var inv = invOf(p)
    if (!inv) return 0
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    var items = []
    var total = 0
    var i
    for (i = 0; i < limit; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e1) { st = null }
      if (isEmptyStack(st)) continue
      var info = fishDataOf(st)
      if (!info) continue
      items.push({ slot: i, price: info.price })
      total += info.price
    }
    if (items.length < 1) {
      try { p.tell(Text.of('§7[낚시] 인벤토리에 판매할 물고기가 없습니다.')) } catch (e2) {}
      return 0
    }
    var paid = depositMoney(p, total)
    if (paid <= 0) {
      try { p.tell(Text.of('§c[낚시] 은행 계좌로 입금하지 못해 판매를 취소했습니다. 잠시 후 다시 시도해 주세요.')) } catch (e3) {}
      return 0
    }
    var removed = 0
    var removedValue = 0
    while (removed < items.length && removedValue < paid) {
      if (clearSlot(p, items[removed].slot)) removedValue += items[removed].price
      removed++
    }
    var left = items.length - removed
    var msg = '§a[낚시] §f물고기 ' + removed + '마리를 팔아 §e' + F.comma(paid) + '원 §a계좌에 입금했습니다!'
    if (left > 0) msg += ' §7(입금 한도로 ' + left + '마리는 그대로 남았습니다)'
    try { p.tell(Text.of(msg)) } catch (e4) {}
    return 1
  }
  function showGuide(p) {
    var rec = loadRecords(p)
    var disc = discoveredCount(rec)
    try { p.tell(Text.of('§b🎣 물고기도감 §7— 발견 §f' + disc + '§7/' + F.FISH.length + '종')) } catch (e1) {}
    var gids = ['common', 'uncommon', 'rare', 'legendary', 'mythic']
    for (var gi = 0; gi < gids.length; gi++) {
      var g = F.gradeOf(gids[gi])
      if (!g) continue
      try { p.tell(Text.of(g.color + '§l[' + g.name + ']')) } catch (e2) {}
      var list = F.fishListForGrade(g.id)
      for (var i = 0; i < list.length; i++) {
        var fish = list[i]
        var r = rec[fish.base]
        var line
        if (r) {
          line = ' §f' + F.itemName(fish, r.bestTier) + ' §7— 최고 §f' + F.fmt1(r.size) + ' cm §7/ §f' + F.fmt2(r.weight) + ' kg §8· ' + r.count + '마리'
        } else {
          line = ' §8' + fish.name + ' — 미발견 §7(' + (F.HABITAT_LABEL[fish.habitat] || '전역') + ')'
        }
        try { p.tell(Text.of(line)) } catch (e3) {}
      }
    }
    return 1
  }
  function playerOfCtx(ctx) {
    try { if (ctx && ctx.source && ctx.source.player) return ctx.source.player } catch (e1) {}
    try { if (ctx && ctx.source && ctx.source.entity) return ctx.source.entity } catch (e2) {}
    return null
  }
  try {
    ServerEvents.commandRegistry(function (event) {
      try {
        var C = event.commands
        if (!C) return
        var sellRoot = C.literal('물고기판매')
          .executes(function (ctx) {
            var p = playerOfCtx(ctx)
            if (!p) return 0
            return sellHeld(p)
          })
          .then(C.literal('전체').executes(function (ctx) {
            var p = playerOfCtx(ctx)
            if (!p) return 0
            return sellAll(p)
          }))
        event.register(sellRoot)
        var guideRoot = C.literal('물고기도감').executes(function (ctx) {
          var p = playerOfCtx(ctx)
          if (!p) return 0
          return showGuide(p)
        })
        event.register(guideRoot)
      } catch (eReg) { logOnce('cmd_reg', eReg) }
    })
  } catch (eCmd) { logOnce('cmd', eCmd) }

  // ══════════════════════════════════════════════════════════════
  // 9) 메뉴 › 물고기 판매 화면 — 목록·개별 판매·전체 판매 (서버 검증)
  // ══════════════════════════════════════════════════════════════
  //   · 클라이언트는 슬롯 번호만 보낸다. 가격·어종·크기·무게는 서버가 실제 인벤토리 슬롯의
  //     ItemStack + custom_data 에서 직접 읽어 다시 계산한다(클라가 보낸 가격은 아예 받지 않는다).
  //   · 판매 성공/실패 뒤 항상 최신 목록(fishing:sell_state)을 보내 화면이 즉시 갱신된다.
  var CH_SELL_REQ = 'fishing:sell_request'
  var CH_SELL_SLOT = 'fishing:sell_slot'
  var CH_SELL_ALL = 'fishing:sell_all'
  var CH_SELL_STATE = 'fishing:sell_state'
  var SCREEN_BUSY_MS = 300
  var screenBusy = {}
  function screenRateOk(p) {
    var key = uuidOf(p)
    var now = Date.now()
    if (screenBusy[key] && now - screenBusy[key] < SCREEN_BUSY_MS) return false
    screenBusy[key] = now
    var cnt = 0
    for (var k in screenBusy) cnt++
    if (cnt > MAX_TAPS_SAVE) {
      for (var k2 in screenBusy) { if (now - screenBusy[k2] > 60000) delete screenBusy[k2] }
    }
    return true
  }
  function collectSellable(p) {
    var out = { items: [], total: 0 }
    var inv = invOf(p)
    if (!inv) return out
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    for (var i = 0; i < limit; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e1) { st = null }
      if (isEmptyStack(st)) continue
      var info = fishDataOf(st)
      if (!info) continue
      out.items.push({ slot: i, price: info.price, info: info })
      out.total += info.price
    }
    return out
  }
  function encodeSellRows(items) {
    var lines = []
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      var inf = it.info
      lines.push(String(it.slot) + '|' + inf.fish.id + '|' + String(inf.sizeCm) + '|' + String(inf.weightKg) + '|' +
        String(inf.price) + '|' + String(inf.tier) + '|' + (inf.perfect ? '1' : '0') + '|' + (inf.record ? '1' : '0'))
    }
    return lines.join('\n')
  }
  function sendSellState(p, msg, msgKind) {
    if (!p || typeof p.sendData !== 'function') return
    var col = collectSellable(p)
    var bal = -1
    try {
      var acct = accountOf(p)
      if (acct) bal = balanceOfAcct(acct)
    } catch (e0) { bal = -1 }
    try {
      p.sendData(CH_SELL_STATE, {
        rows: encodeSellRows(col.items),
        count: col.items.length,
        total: col.total,
        balance: bal,
        msg: msg ? String(msg) : '',
        msgKind: msgKind ? String(msgKind) : ''
      })
    } catch (e1) { logOnce('sell_state', e1) }
  }
  function screenSellSlot(p, slotRaw) {
    if (!p) return 0
    var slot = Math.floor(Number(slotRaw))
    if (!isFinite(slot) || slot < 0 || slot >= 36) {
      sendSellState(p, '잘못된 슬롯입니다.', 'err')
      return 0
    }
    if (!screenRateOk(p)) {
      // 중복 클릭 — 아무것도 팔지 않고 최신 상태만 다시 보여 준다
      sendSellState(p, '', '')
      return 0
    }
    var inv = invOf(p)
    if (!inv || slot >= invSize(inv)) {
      sendSellState(p, '그 칸에는 판매할 물고기가 없어요.', 'err')
      return 0
    }
    var st = null
    try { st = inv.getItem(slot) } catch (e1) { st = null }
    var info = fishDataOf(st)
    if (!info) {
      sendSellState(p, '그 칸에는 판매할 물고기가 없어요. (이미 팔았거나 커스텀 물고기가 아니에요)', 'err')
      return 0
    }
    var paid = depositMoney(p, info.price)
    if (paid <= 0) {
      sendSellState(p, '은행 계좌로 입금하지 못해 판매를 취소했습니다. 잠시 후 다시 시도해 주세요.', 'err')
      return 0
    }
    var cleared = clearSlot(p, slot)
    if (!cleared) {
      // 슬롯을 못 비우면 스택 수량을 직접 0으로 줄인다 (maxStack 1)
      try { st.setCount(0) } catch (e2) {}
    }
    playSound(p, 'minecraft:entity.experience_orb.pickup', 0.6, 1.2)
    var msg = info.fish.name + ' (' + F.fmt1(info.sizeCm) + ' cm · ' + F.fmt2(info.weightKg) + ' kg) 판매 완료! ' + F.comma(paid) + '원을 계좌에 입금했습니다.'
    try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e3) {}
    sendSellState(p, msg, 'ok')
    return 1
  }
  function screenSellAll(p) {
    if (!p) return 0
    if (!screenRateOk(p)) { sendSellState(p, '', ''); return 0 }
    var col = collectSellable(p)
    if (col.items.length < 1) { sendSellState(p, '판매할 커스텀 물고기가 없어요.', 'err'); return 0 }
    var paid = depositMoney(p, col.total)
    if (paid <= 0) { sendSellState(p, '은행 계좌로 입금하지 못해 판매를 취소했습니다. 잠시 후 다시 시도해 주세요.', 'err'); return 0 }
    var removed = 0
    var removedValue = 0
    while (removed < col.items.length && removedValue < paid) {
      var it = col.items[removed]
      if (clearSlot(p, it.slot)) removedValue += it.price
      removed++
    }
    var left = col.items.length - removed
    var msg = '물고기 ' + removed + '마리 전체 판매 완료! ' + F.comma(paid) + '원을 계좌에 입금했습니다.'
    if (left > 0) msg += ' (' + left + '마리는 입금 한도로 남았습니다)'
    playSound(p, 'minecraft:ui.toast.challenge_complete', 0.7, 1.15)
    try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e1) {}
    sendSellState(p, msg, 'ok')
    return 1
  }
  try {
    NetworkEvents.dataReceived(CH_SELL_REQ, function (event) {
      safe('sell_req', function () {
        var p = event.player
        if (!p) return
        sendSellState(p, '', '')
      })
    })
    NetworkEvents.dataReceived(CH_SELL_SLOT, function (event) {
      safe('sell_slot', function () {
        var p = event.player
        if (!p) return
        var slot = nbtNum(event.data, 'slot', -1)
        screenSellSlot(p, slot)
      })
    })
    NetworkEvents.dataReceived(CH_SELL_ALL, function (event) {
      safe('sell_all', function () {
        var p = event.player
        if (!p) return
        screenSellAll(p)
      })
    })
  } catch (eSellNet) { logOnce('sell_net', eSellNet) }

  // QA·다른 서버 스크립트와 값 공유 없이 닫힌 상태를 유지한다.
  try {
    console.info(TAG + '서버 v1 준비 완료 — 물고기 ' + F.FISH.length + '종 · 세션 ' + sessionCount() + ' · /물고기판매 · /물고기도감')
  } catch (eI) {}
})()
