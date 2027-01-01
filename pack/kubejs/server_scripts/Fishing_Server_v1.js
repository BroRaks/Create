// kubejs/server_scripts/Fishing_Server_v1.js
// 🎣 커스텀 낚시 서버 v2 (2026-12-25 대개편) — 원신식 좌우 장력 밀당(서버 권위) · 바다/강 전용 · 비 부스트 ·
//    미끼 5종 · 커스텀 낚싯대 10종(Lv.1~10 · 1:1 매핑) · 서버 최고 기록 · 53종 도감 완성 보상 · OP 낚시대회(4모드) · 판매/상점/낚싯대커스텀/도감 화면
//
// ── 흐름 ─────────────────────────────────────────────────────────
//   1) 커스텀 낚싯대(kubejs:rod_*)는 raks_mobs 의 RaksFishingRodItem(진짜 바닐라 FishingRodItem)이다.
//      우클릭 → 실제 FishingHook(찌·줄)이 날아가 물에 뜨고, 물거품 접근 → 찌 잠김(입질) → 우클릭으로 낚아채면
//      ItemFishedEvent 가 발화한다. 서버는 이 이벤트를 가로채(바닐라 드랍 취소) 찌가 착수한 위치
//      (hook.blockPosition())의 바이옴으로 강/바다를 판정하고 미끼 1개를 소모한 뒤 장력 미니게임 세션을 연다.
//      바닐라 낚싯대(Lv.0)도 같은 ItemFishedEvent 경로로 같은 미니게임을 연다.
//   2) 장력 미니게임: 클라이언트는 '누름/뗌(fishing:minigame_input {sid, round, hold})' 만 보낸다.
//      서버는 서버 틱(25ms 적분)에서 FishingCore.stepTension 으로 커서·박스·진행도를 직접 시뮬레이션하고
//      100ms 마다 권위 상태(fishing:minigame_state)를 보낸다. 진행도 1 도달 = 성공, 0 도달 = 도망(실패).
//      입력 패킷은 도착 시각까지 stepSession 으로 먼저 적분한 뒤 반영한다(20ms 드롭 없음 · 같은 값은 무시).
//      클라이언트가 보낸 진행도·성공·확률은 아예 읽지 않는다.
//   3) 성공 시 크기·무게·판정·판매가를 서버가 계산해 custom_data 를 넣은 물고기를 지급한다.
//      · 진행도가 한 번도 0.20 아래로 내려가지 않았으면 '완벽 포획'(크기·무게 +15%)
//      · 도감 첫 등록 보너스(등급별) · 서버 최대 cm 신기록 갱신 시 전체 방송 · 22종 전종 완성 시
//        칭호 [낚시왕] + 100,000원 + 황금 떡밥 5개
//   4) 바다(ocean 계열)도 강(river 계열)도 아니면 물고기가 잡히지 않는다 → 액션바 "바다나 강에서만 낚시할 수 있어요"
//   5) /낚시대회 (OP) 시작 무게|크기 (30분) · 현황 · 종료(즉시 마감 + 1~3등 보상)
//   6) /물고기판매 · /물고기판매 전체 · /물고기도감(UI) · /낚시상점(UI) · 메뉴 › 물고기 판매 화면(판매/도감/상점 탭)
//
// ── 판매 안전 ────────────────────────────────────────────────────
//   · 판매가는 아이템에 저장된 fish_price 를 믿지 않고 어종·크기·무게(범위로 자름)로 다시 계산한다.
//   · 돈은 기존 상점·출석과 같은 자체 '원' 지갑(global['RaksWallet'])에 입금/차감한다.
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
  var CH_STATE = 'fishing:minigame_state'
  var CH_FEEDBACK = 'fishing:minigame_feedback'
  var CH_RESULT = 'fishing:minigame_result'
  var CH_INPUT = 'fishing:minigame_input'
  var CH_CANCEL = 'fishing:minigame_cancel'

  var CH_SELL_REQ = 'fishing:sell_request'
  var CH_SELL_SLOT = 'fishing:sell_slot'
  var CH_SELL_ALL = 'fishing:sell_all'
  var CH_SELL_STATE = 'fishing:sell_state'

  var CH_SHOP_REQ = 'fishing:shop_request'
  var CH_SHOP_BUY = 'fishing:shop_buy'
  var CH_SHOP_UPGRADE = 'fishing:shop_upgrade'
  var CH_SHOP_STATE = 'fishing:shop_state'
  var CH_SHOP_OPEN = 'fishing:shop_open'

  var CH_CODEX_REQ = 'fishing:codex_request'
  var CH_CODEX_STATE = 'fishing:codex_state'
  var CH_CODEX_OPEN = 'fishing:codex_open'

  var CH_CONTEST_HUD = 'fishing:contest_hud'   // 2026-12-26 — 낚시대회 진행 중 화면 오른쪽 실시간 현황판 HUD
  var CH_ROD_REQUEST = 'fishing:rod_request'  // 2026-12-26 — 4탭 허브 '낚싯대 커스텀' 탭 상태 요청
  var CH_ROD_EQUIP = 'fishing:rod_equip'      // 2026-12-26 — 미끼 장착/교체/해제
  var CH_ROD_STATE = 'fishing:rod_state'
  var CH_ROD_ENHANCE = 'fishing:rod_enhance'  // 2026-12-28 — 낚싯대 강화(Lv.1~10 · 원(돈)만 · 성공/유지)
  var CH_PART_BUY = 'fishing:part_buy'        // 2026-12-28 — 파츠 구매(찌·릴·낚싯줄·바늘 20종)
  var CH_PART_EQUIP = 'fishing:part_equip'    // 2026-12-28 — 파츠 장착
  var CH_PLAYER_PARTS = 'fishing:player_parts'  // 2026-12-29 — 다른 플레이어 찌·줄·바늘 외형 동기화(서버→전체 클라 · { uuid, bobber, line, hook } · 퇴장은 remove:1)
  var CH_RESYNC = 'fishing:minigame_resync'   // 2026-12-28 — 클라 타임아웃 시 상태/결과 재요청

  var REC_KEY = 'fishing_records_v1'
  var WORLD_REC_KEY = 'fishing_world_records_v1'
  var CONTEST_KEY = 'fishing_contest_v1'
  var CONTEST_PENDING_KEY = 'fishing_contest_pending_v1'
  var COMPLETE_KEY = 'fishing_complete_v1'
  var EQUIP_KEY = 'fishing_equip_v1'         // 미끼 장착 상태 {"bait":"bait_worm"|""}
  var PARTS_KEY = 'fishing_parts_v2'         // 파츠 수집·장착 {"owned":[...],"equip":{"bobber":"bobber_basic",...}} — 2026-12-28 가격 개편으로 v1 폐기(1회 옛 가격 환불 후 초기화)
  var PARTS_KEY_OLD = 'fishing_parts_v1'     // 1.5.66 이하 저장 키 — 읽어서 옛 가격으로 1회 환불하고 삭제만 한다(승계 없음)
  var PARTS_REFUND_V3_KEY = 'fish_parts_v3_refunded'   // 2026-12-28 v3 가격 인하 차액 1회 환불 완료 플래그 (중복 지급 방지)
  var SELL_COOLDOWN_MS = 700
  var MOVE_LIMIT = F.FISHING.moveLimitCast   // 24 — 미니게임 시작 지점에서 이만큼 멀어지면 취소
  var MAX_TAPS_SAVE = 200
  var PERFECT_FLOOR = 0.20     // 진행도가 이 아래로 한 번도 안 내려갔으면 완벽 포획(보조 조건)
  var PERFECT_GRACE_SEC = 0.25 // 완벽 포획 면제 유예(초) — 시작 0.25초 뒤부터 포획 범위(inBox)를 한 번이라도 벗어나면 완벽 아님(2026-12-28 형락님 "1번도 박스 안 벗어나고 해야 완벽")
  var RESULT_KEEP_MS = 3000    // 마지막 결과 패킷 3초 보관 — 클라 타임아웃 재요청 시 재전송
  var ENHANCE_COOLDOWN_MS = 250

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
  function actionBar(p, text) {
    if (!p) return
    try { if (typeof p.displayClientMessage === 'function') { p.displayClientMessage(Text.of(String(text)), true); return } } catch (e1) {}
    try { p.tell(Text.of(String(text))) } catch (e2) {}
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
  function readStrList(nbt, key) {
    var out = []
    if (!nbt) return out
    try {
      var raw = nbt.getList(key, 8)
      if (raw && typeof raw.size === 'function') {
        for (var i = 0; i < raw.size(); i++) out.push(String(raw.getString(i)))
      }
    } catch (e1) {}
    return out
  }
  function writeStrList(nbt, key, arr) {
    try { nbt.put(key, arr); return true } catch (e1) {}
    return false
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
  function stackId(st) {
    if (isEmptyStack(st)) return ''
    try { return String(st.id) } catch (e1) {}
    return ''
  }
  function stackCount(st) {
    if (isEmptyStack(st)) return 0
    try { if (typeof st.getCount === 'function') return Math.floor(Number(st.getCount())) } catch (e1) {}
    try { if (st.count !== undefined) return Math.floor(Number(st.count)) } catch (e2) {}
    return 1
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
    if (!ok) { logOnce('nbt_write', fish.id + ' custom_data 쓰기/검증 실패'); return null }
    return st
  }
  function makeItemStack(id, count) {
    var st = null
    try { st = Item.of(String(id)) } catch (e1) { st = null }
    if (!st || isEmptyStack(st)) return null
    try { st.setCount(Math.max(1, Math.floor(Number(count) || 1))) } catch (e2) {}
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
  // 슬롯에서 1개만 소모(수량 1이면 슬롯 비우기). 성공 시 true.
  function consumeOneAt(p, idx) {
    var inv = invOf(p)
    if (!inv) return false
    var st = null
    try { st = inv.getItem(idx) } catch (e1) { st = null }
    if (isEmptyStack(st)) return false
    var c = stackCount(st)
    if (c <= 1) return clearSlot(p, idx)
    try { st.setCount(c - 1) } catch (e2) { return false }
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e3) {}
    var after = null
    try { after = inv.getItem(idx) } catch (e4) {}
    return stackCount(after) === c - 1
  }
  //   인벤토리에 넣고 '실제로 들어갔는지'를 측정한다 — p.give() 의 반환값(void)에 의존하지 않고
  //   Inventory.add 뒤 스택이 비워졌는지(count 0)로 판정한다. 가득 차 못 넣으면 false (남은 스택은 st 에 그대로 남는다).
  function giveStack(p, st) {
    if (!p || !st) return false
    if (isEmptyStack(st)) return true
    var inv = invOf(p)
    if (inv) {
      try {
        if (typeof inv.add === 'function') {
          try { inv.add(st) } catch (eAdd) { logOnce('inv_add', eAdd) }
          try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (eCh) {}
          return isEmptyStack(st) || stackCount(st) <= 0
        }
      } catch (e1) {}
    }
    try {
      p.give(st)
      return isEmptyStack(st) || stackCount(st) <= 0
    } catch (e2) { logOnce('give', e2) }
    return false
  }
  //   인벤이 가득 차 지급하지 못한 아이템을 우편으로 보내는 폴백 (global.Mail.srv.sendSystemMail)
  function sendItemByMail(server, p, st, title, body) {
    if (!server || !p || !st) return false
    try {
      var M = (typeof global !== 'undefined' && global) ? global.Mail : null
      if (M && M.srv && typeof M.srv.sendSystemMail === 'function') {
        var res = M.srv.sendSystemMail(server, {
          toUuid: uuidOf(p),
          toName: nameOf(p),
          fromLabel: '낚시',
          title: title || '우편 도착',
          body: body || '인벤토리가 가득 차 우편으로 보내드렸어요.',
          items: [st],
          idemKey: 'fishing-mail:' + uuidOf(p) + ':' + Date.now() + ':' + Math.floor(Math.random() * 100000)
        })
        if (res && res.ok) return true
        logOnce('mail_fail', res ? (res.code || res.why || 'sendSystemMail 실패') : 'sendSystemMail 응답 없음')
      }
    } catch (e1) { logOnce('mail_err', e1) }
    return false
  }
  // Item.of(id, n) 2인자 크래시 패턴을 피해 1개씩 n번 지급한다.
  function giveItemId(p, id, count) {
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var given = 0
    for (var i = 0; i < n; i++) {
      var st = makeItemStack(id, 1)
      if (!st) break
      if (!giveStack(p, st)) break
      given++
    }
    return given
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 자체 '원' 지갑 입금/차감 (global['RaksWallet'] · server.persistentData)
  // ══════════════════════════════════════════════════════════════
  function walletObj() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }
  function walletBalance(player) {
    try {
      var W = walletObj()
      var srv = serverOf(player)
      var u = ''
      try { u = String(player.uuid) } catch (e0) {}
      if (!W || !srv || !u) return -1
      var b = Math.floor(Number(W.getBalance(srv, u)))
      return isNaN(b) ? -1 : b
    } catch (e) { return -1 }
  }
  function depositMoney(player, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (!(want > 0)) return 0
    try {
      var W = walletObj()
      var srv = serverOf(player)
      var u = ''
      try { u = String(player.uuid) } catch (e0) {}
      if (!W || !srv || !u) return 0
      var res = W.deposit(srv, u, want)
      if (!res || !res.ok) return 0
      return Math.max(0, Math.floor(Number(res.added) || 0))
    } catch (e) { return 0 }
  }
  // 차감 성공 시 { ok:true }. 잔액 부족/실패 시 { ok:false }.
  function withdrawMoney(player, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (!(want > 0)) return { ok: false }
    try {
      var W = walletObj()
      var srv = serverOf(player)
      var u = ''
      try { u = String(player.uuid) } catch (e0) {}
      if (!W || !srv || !u) return { ok: false }
      var res = W.deduct(srv, u, want)
      if (res && res.ok) return res
      return { ok: false, reason: res ? res.reason : '' }
    } catch (e) { return { ok: false } }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 개인 기록 · 서버 최고 기록 · 완성 보상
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
    var i
    for (i = 0; i < F.FISH.length; i++) if (rec[F.FISH[i].base]) n++
    return n
  }
  function loadWorldRecords(server) {
    var txt = ''
    try { if (server && server.persistentData) txt = String(server.persistentData.getString(WORLD_REC_KEY) || '') } catch (e1) { txt = '' }
    if (!txt) return {}
    try {
      var d = JSON.parse(txt)
      if (d && typeof d === 'object' && !(d instanceof Array)) return d
    } catch (e2) {}
    return {}
  }
  function saveWorldRecords(server, rec) {
    try {
      server.persistentData.putString(WORLD_REC_KEY, JSON.stringify(rec))
      return true
    } catch (e1) { return false }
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
  // 서버 전체 최대 cm 신기록 — 갱신되면 { isRecord, prevSize, prevHolder } 를 돌려준다.
  function updateWorldRecord(server, p, fish, roll) {
    var out = { isRecord: false, prevSize: 0, prevHolder: '' }
    if (!server) return out
    var wr = loadWorldRecords(server)
    var prev = wr[fish.base] || null
    var prevCm = (prev && isFinite(Number(prev.cm))) ? Number(prev.cm) : -1
    var myCm = Number(roll.sizeCm)
    out.prevSize = prevCm > 0 ? prevCm : 0
    out.prevHolder = (prev && prev.holderName) ? String(prev.holderName) : ''
    if (myCm > prevCm + 0.0001) {
      wr[fish.base] = { cm: myCm, holder: uuidOf(p), holderName: nameOf(p), at: Date.now() }
      saveWorldRecords(server, wr)
      out.isRecord = true
    }
    return out
  }
  function isCompleted(p) {
    try { return p.persistentData.getInt(COMPLETE_KEY) === 1 } catch (e1) { return false }
  }
  function ensureTitleDefs(server) {
    if (!server || !server.persistentData) return false
    var pd = server.persistentData
    var raw = readStrList(pd, 'profile_titles')
    var i
    for (i = 0; i < raw.length; i++) {
      if (String(raw[i]).split('|')[0] === F.FISHING.completeTitle) return false
    }
    if (!raw.length) {
      // Profile_Server_v18 의 DEFAULT_TITLES 와 같은 목록 — 아직 시드 전인 초기 서버만 이 경로를 탄다
      raw = ['없음|white|free|none|||0', '모험가|gold|free|none|||0', '건축가|aqua|locked|none|||0', '광부|gray|cond|mine_count@50|||0', '사냥꾼|red|cond|kill_count@10|||0']
    }
    raw.push(F.FISHING.completeTitle + '|aqua|locked|none||' + F.FISH.length + '종 어종을 모두 도감에 등록한 전설의 어부|0')
    var ok = writeStrList(pd, 'profile_titles', raw)
    if (ok) { try { console.info(TAG + '프로필 칭호 정의 추가: ' + F.FISHING.completeTitle) } catch (eL) {} }
    return ok
  }
  function grantTitle(p, titleName) {
    var nbt = p.persistentData
    var arr = readStrList(nbt, 'profile_unlocked')
    var i
    for (i = 0; i < arr.length; i++) if (arr[i] === titleName) return false
    arr.push(titleName)
    return writeStrList(nbt, 'profile_unlocked', arr)
  }
  // 22종 전종 완성 — 칭호 [낚시왕] + 100,000원 + 황금 떡밥 5개 (1회)
  function completeCodex(server, p) {
    if (isCompleted(p)) return { granted: false }
    var rec = loadRecords(p)
    if (discoveredCount(rec) < F.FISH.length) return { granted: false }
    try { p.persistentData.putInt(COMPLETE_KEY, 1) } catch (e1) {}
    ensureTitleDefs(server)
    var gotTitle = grantTitle(p, F.FISHING.completeTitle)
    var paid = depositMoney(p, F.FISHING.completeMoney)
    var baitGiven = giveItemId(p, 'kubejs:bait_golden', F.FISHING.completeGoldenBait)
    return { granted: true, paid: paid, baitGiven: baitGiven, title: gotTitle }
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 바이옴 · 시간 · 날씨 · 행운 · 미끼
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
  //   위치(pos = BlockPos) 기준 바이옴 ID — 찌(FishingHook.blockPosition()) 판정용
  function biomeIdAtPos(lv, pos) {
    if (!lv || !pos) return ''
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
  }
  //   ctx = { water:'sea'|'river'|'', habitat:'sea'|'river'|'', night, rain, biome }  — 3축 서식 (수역 · 시간 · 날씨)
  //   pos = 판정 기준 위치(찌의 BlockPos). null 이면 플레이어 위치로 대체.
  function contextOfAt(lv, pos, p) {
    var out = { water: '', habitat: '', night: false, rain: false, biome: '' }
    if (!lv && p) lv = levelOf(p)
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
    if (!out.rain && lv && pos && typeof lv.isRainingAt === 'function') {
      try { out.rain = !!lv.isRainingAt(pos) } catch (e4) {}
    }
    var bid = biomeIdAtPos(lv, pos)
    var kind = F.waterKindOf(bid)
    out.water = kind
    out.habitat = kind
    out.biome = bid
    return out
  }
  //   플레이어 위치 기준(기존 호출 호환) — 플레이어 좌표로 판정
  function contextOf(p) {
    var lv = levelOf(p)
    var pp = null
    try { if (p && typeof p.blockPosition === 'function') pp = p.blockPosition() } catch (eP) {}
    return contextOfAt(lv, pp, p)
  }
  function blockPosOfHook(hook) {
    if (!hook) return null
    try { if (typeof hook.blockPosition === 'function') return hook.blockPosition() } catch (e1) {}
    return null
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
  function mainHandOf(p) {
    try { if (p.mainHandItem) return p.mainHandItem } catch (e1) {}
    try { if (typeof p.getMainHandItem === 'function') return p.getMainHandItem() } catch (e2) {}
    return null
  }
  function offHandOf(p) {
    try { if (p.offHandItem) return p.offHandItem } catch (e1) {}
    try { if (typeof p.getOffhandItem === 'function') return p.getOffhandItem() } catch (e2) {}
    return null
  }
  //   2026-12-28 형락님 "인첸트는 못하게할껀데" — 낚싯대 인챈트 차단: 행운의 바다(luck_of_the_sea)·미끼(lure) 인챈트는
  //   커스텀 낚싯대 10종에 붙어 있던 옛 아이템이라도 효과 0. (등급 가중 luck 은 항상 0 으로 고정)
  function luckLevelOf(p) {
    return 0
  }
  //   스택이 커스텀 낚싯대(1~10레벨)인지 → 레벨 정의(rodDefOfStack) 또는 null
  function rodDefOf(st) {
    if (isEmptyStack(st)) return null
    try { return F.rodDefOfStack(st) } catch (e1) { return null }
  }
  //   낚싯대 슬롯에서 지금의 레벨 정의를 얻는다(없는 데이터는 base 로 자동 승계 — Shared rodDefOfStack).
  function rodOfPlayer(p) {
    var d = rodDefOf(mainHandOf(p))
    if (d && d.level > 0) return d
    var d2 = rodDefOf(offHandOf(p))
    if (d2 && d2.level > 0) return d2
    return null
  }
  //   지금 손에 커스텀 낚싯대(Lv.1~10)를 들고 있는가 — 찌 감시(hookWatchTick)도 커스텀 낚싯대일 때만 개입한다.
  function holdingCustomRod(p) {
    return !!rodOfPlayer(p)
  }
  // ── 미끼 장착(낚싯대 커스텀 탭) — persistentData fishing_equip_v1 {"bait":"bait_worm"|""} ──
  function loadEquip(p) {
    var out = { bait: '' }
    var txt = ''
    try { if (p && p.persistentData) txt = String(p.persistentData.getString(EQUIP_KEY) || '') } catch (e1) { txt = '' }
    if (!txt) return out
    try {
      var d = JSON.parse(txt)
      if (d && typeof d === 'object') out.bait = F.baitByBase(String(d.bait || '')) ? String(d.bait) : ''
    } catch (e2) {}
    return out
  }
  function saveEquip(p, eq) {
    try { p.persistentData.putString(EQUIP_KEY, JSON.stringify({ bait: eq && eq.bait ? String(eq.bait) : '' })); return true } catch (e1) { return false }
  }
  // ── 미끼 슬롯 (2026-12-28 C-1) ────────────────────────────────────
  //   ① 커스텀 화면 [미끼] 탭에서 장착한 미끼(fishing_equip_v1) — 보조손 또는 인벤토리에 그 미끼가 있을 때만
  //   ② 장착 미끼가 없거나 다 쓴 경우 → 보조손에 든 미끼
  //   ③ 그 밖에는 null — 인벤토리에서 최고 티어 미끼를 몰래 자동 소모하지 않는다!
  function findBaitSlot(p) {
    var eq = loadEquip(p)
    if (eq.bait) {
      var eb = F.baitByBase(eq.bait)
      if (eb) {
        var off0 = offHandOf(p)
        var ob0 = F.baitOf(stackId(off0))
        if (ob0 && ob0.base === eb.base) return { bait: eb, where: 'off', slot: -1, count: stackCount(off0) }
        var inv0 = invOf(p)
        if (inv0) {
          var sz0 = invSize(inv0)
          var lim0 = sz0 > 36 ? 36 : sz0
          for (var j0 = 0; j0 < lim0; j0++) {
            var st0 = null
            try { st0 = inv0.getItem(j0) } catch (e0) { st0 = null }
            var b0 = F.baitOf(stackId(st0))
            if (b0 && b0.base === eb.base) return { bait: eb, where: 'inv', slot: j0, count: stackCount(st0) }
          }
        }
      }
    }
    var off = offHandOf(p)
    var offBait = F.baitOf(stackId(off))
    if (offBait) return { bait: offBait, where: 'off', slot: -1, count: stackCount(off) }
    return null
  }
  function consumeFoundBait(p, found) {
    if (!found || !found.bait) return false
    if (found.where === 'off') {
      var off = offHandOf(p)
      var offB = F.baitOf(stackId(off))
      if (!off || !offB || offB.id !== found.bait.id) return false
      var c = stackCount(off)
      if (c <= 1) { try { off.setCount(0) } catch (e1) { return false } } else { try { off.setCount(c - 1) } catch (e2) { return false } }
      return true
    }
    return consumeOneAt(p, found.slot)
  }
  function baitCountOf(p, base) {
    var n = 0
    var off = offHandOf(p)
    if (F.baitOf(stackId(off)) && F.baitOf(stackId(off)).base === base) n += stackCount(off)
    var inv = invOf(p)
    if (!inv) return n
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    for (var i = 0; i < limit; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e1) { st = null }
      var b = F.baitOf(stackId(st))
      if (b && b.base === base) n += stackCount(st)
    }
    return n
  }
  function ownedRodLevels(p) {
    var out = {}
    var off = offHandOf(p)
    var r0 = rodDefOf(off)
    if (r0 && r0.level > 0) out[r0.level] = (out[r0.level] || 0) + stackCount(off)
    var inv = invOf(p)
    if (!inv) return out
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    for (var i = 0; i < limit; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e1) { st = null }
      var r = rodDefOf(st)
      if (r && r.level > 0) out[r.level] = (out[r.level] || 0) + stackCount(st)
    }
    return out
  }
  function findRodSlot(p, level) {
    var inv = invOf(p)
    if (!inv) return -1
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    for (var i = 0; i < limit; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e1) { st = null }
      var r = rodDefOf(st)
      if (r && r.level === level) return i
    }
    try {
      if (size > 40) {
        var off = inv.getItem(40)
        var ro = rodDefOf(off)
        if (ro && ro.level === level) return 40
      }
    } catch (e2) {}
    return -1
  }
  function invStackAt(p, slot) {
    var inv = invOf(p)
    if (!inv) return null
    try { return inv.getItem(slot) } catch (e1) { return null }
  }
  //   지금 강화/표시할 대표 낚싯대 — ① 주손에 든 커스텀 낚싯대 ② 보조손 ③ 보유 낚싯대 중 가장 높은 레벨
  //   반환: { slot, stack, def } 또는 null
  function findBestRodSlot(p) {
    var inv = invOf(p)
    if (!inv) return null
    var size = invSize(inv)
    var sel = selectedSlotOf(p)
    if (sel >= 0) {
      var stSel = invStackAt(p, sel)
      var dSel = rodDefOf(stSel)
      if (dSel && dSel.level > 0) return { slot: sel, stack: stSel, def: dSel }
    }
    if (size > 40) {
      var stOff = invStackAt(p, 40)
      var dOff = rodDefOf(stOff)
      if (dOff && dOff.level > 0) return { slot: 40, stack: stOff, def: dOff }
    }
    var limit = size > 36 ? 36 : size
    var best = null
    for (var i = 0; i < limit; i++) {
      var st = invStackAt(p, i)
      var d = rodDefOf(st)
      if (!d || !(d.level > 0)) continue
      if (!best || d.level > best.def.level) best = { slot: i, stack: st, def: d }
    }
    return best
  }
  //   낚싯대 스택에 fish_rod_lv 를 쓴다 — 기존 custom_data 키는 보존. 성공 시 true
  function writeRodLevel(stack, lv) {
    var j = jcls()
    if (!j.tag) return false
    var tag = tagOfStack(stack)
    if (!tag) { try { tag = new j.tag() } catch (e0) { return false } }
    try { tag.putInt('fish_rod_lv', Math.floor(Number(lv) || 1)) } catch (e1) { return false }
    var wrote = false
    if (j.dc && j.customData) {
      try { stack.set(j.dc.CUSTOM_DATA, j.customData.of(tag)); wrote = true } catch (e2) { wrote = false }
    }
    if (!wrote) { try { stack.set('minecraft:custom_data', tag); wrote = true } catch (e3) { wrote = false } }
    if (!wrote) { try { stack.nbt = tag; wrote = true } catch (e4) { wrote = false } }
    if (!wrote) return false
    var back = tagOfStack(stack)
    return !!back && tagNum(back, 'fish_rod_lv') === Math.floor(Number(lv) || 1)
  }
  //   슬롯의 낚싯대 스택을 def(레벨)의 아이템으로 맞춘다 — 아이템이 다르면 새 스택으로 교체(인챈트 복사 · fish_rod_lv 기록), 같으면 태그·이름만 맞춘다. 실제로 바꿨으면 true
  function convertRodInSlot(p, slot, def, rename) {
    if (!def || !(def.level >= 1)) return false
    var inv = invOf(p)
    if (!inv) return false
    var st = invStackAt(p, slot)
    if (isEmptyStack(st)) return false
    var curId = stackId(st)
    if (curId === def.id) {
      if (!writeRodLevel(st, def.level)) return false
      if (rename) { try { setItemName(st, def.name) } catch (e1) {} }
      try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e2) {}
      try { inv.setItem(slot, st) } catch (e3) {}
      return true
    }
    var fresh = null
    try { fresh = Item.of(def.id) } catch (e4) { fresh = null }
    if (!fresh || isEmptyStack(fresh)) return false
    try { fresh.setCount(1) } catch (e5) {}
    try { setItemName(fresh, def.name) } catch (e6) {}
    // 인챈트(행운의 바다·미끼 등)가 있으면 새 스택으로 옮긴다
    try {
      var dc = jcls().dc
      if (dc && dc.ENCHANTMENTS) {
        var ench = st.get(dc.ENCHANTMENTS)
        if (ench) fresh.set(dc.ENCHANTMENTS, ench)
      }
    } catch (e7) {}
    if (!writeRodLevel(fresh, def.level)) return false
    try { inv.setItem(slot, fresh) } catch (e8) { return false }
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e9) {}
    var back = invStackAt(p, slot)
    var bd = rodDefOf(back)
    return !!bd && bd.level === def.level
  }
  //   기존 세이브 승계(2026-12-28): 1.5.66 에서 custom_data.fish_rod_lv 2~10 이 붙어 있던 낚싯대(예: rod_bronze + lv 7)를
  //   그 레벨의 새 1:1 아이템(rod_crimson)으로 바꾼다. 태그 없는 새 낚싯대는 아이템 자체 레벨로 fish_rod_lv 를 채운다.
  function migratePlayerRods(p) {
    if (!p) return 0
    var inv = invOf(p)
    if (!inv) return 0
    var changed = 0
    var size = invSize(inv)
    var limit = size > 36 ? 36 : size
    for (var i = 0; i <= limit; i++) {
      var slot = i
      var st = (i === limit) ? ((size > 40) ? invStackAt(p, 40) : null) : invStackAt(p, slot)
      if (!st || isEmptyStack(st)) continue
      var id = stackId(st)
      if (!F.ROD_BY_ID[id]) continue
      var def = rodDefOf(st)
      if (!def || !(def.level >= 1)) continue
      if (id === def.id) {
        var tg = null
        try { tg = tagOfStack(st) } catch (e1) { tg = null }
        if (tagNum(tg, 'fish_rod_lv') === def.level) continue
        if (convertRodInSlot(p, slot, def, false)) changed++
        continue
      }
      if (convertRodInSlot(p, slot, def, true)) changed++
    }
    return changed
  }
  //   슬롯의 낚싯대를 newDef 레벨로 교체한다(10종 1:1 매핑 — 아이템이 다르면 새 스택으로 교체하며 인챈트 복사). 성공 시 true
  function applyRodLevelAt(p, slot, oldDef, newDef) {
    return convertRodInSlot(p, slot, newDef, true)
  }
  // ── 파츠 v1 → v2 초기화 + 1회 환불 (2026-12-28 형락님 "산 사람 있어도 적용 안 되게 초기화 · 이전 가격으로 환불") ──
  //   · 1.5.66 까지의 fishing_parts_v1 은 전혀 승계하지 않는다 → 전원 기본 T1 무료 파츠(bobber_basic·reel_wood·line_nylon·hook_iron)만 보유·장착으로 시작.
  //   · v1.owned 의 파츠 ID 를 중복 제거(seen)해 옛 가격표(F.PART_OLD_PRICE_V1)로 합산한 금액을 딱 1회만 환불.
  //   · v1 키를 '먼저' 삭제한 뒤 입금하므로 다시 접속·조회·낚시해도 환불 0(중복 지급 불가). 임의 지급 없음 — 환불액 > 0 일 때만 depositMoney.
  function migratePartsV1(p) {
    if (!p || !p.persistentData) return 0
    var had = false
    var txt = ''
    try { had = (typeof p.persistentData.contains === 'function') ? !!p.persistentData.contains(PARTS_KEY_OLD) : false } catch (e0) { had = false }
    try { txt = String(p.persistentData.getString(PARTS_KEY_OLD) || '') } catch (e1) { txt = '' }
    if (!had && !txt) return 0
    var refund = 0
    if (txt) {
      try {
        var d = JSON.parse(txt)
        if (d && d.owned && d.owned.length !== undefined) {
          var seen = {}
          for (var i = 0; i < d.owned.length; i++) {
            var id = String(d.owned[i] || '')
            if (!id || seen[id]) continue
            seen[id] = true
            var pr = Number(F.PART_OLD_PRICE_V1[id] || 0)
            if (pr > 0) refund += pr
          }
        }
      } catch (e2) {}
    }
    // ① 옛 키 삭제 먼저 (환불·저장 실패와 무관하게 재지급 경로를 닫는다)
    try { p.persistentData.remove(PARTS_KEY_OLD) } catch (e3) {}
    // ② v2 를 기본 T1 무료 4종만 보유·장착으로 초기화 저장
    try { saveParts(p, { owned: {}, equip: F.defaultPartEquip() }) } catch (e4) {}
    // ③ 환불액 > 0 일 때만 서버 지갑으로 입금 + 안내
    if (refund > 0) {
      var added = depositMoney(p, refund)
      var msg = '§a[낚시] §f파츠 가격 개편으로 기존 파츠가 초기화되어 이전 구매가 ' + F.comma(refund) + '원이 환불되었습니다.'
      try { if (typeof p.tell === 'function') p.tell(Text.of(msg)) } catch (e5) {}
    }
    return refund
  }
  // ── 파츠 v2 → v3 가격 인하 차액 1회 자동 환불 (2026-12-28 형락님 "풀파츠비용 좀 줄이고 이미 구매한사람있으면 차액 환불" → "300만원정도로") ──
  //   · v2 소유(fishing_parts_v2)는 그대로 유지한다(회수 없음). 보유 T2~T5 파츠의 (v2 가격 − v3 가격) 합을 1회만 지갑에 입금.
  //   · 영구 플래그 fishing_parts_v3_refunded 를 '입금 직전'에 기록 → 다시 접속·조회·낚시해도 0원(중복 지급 불가).
  //   · v1(1.5.66 이하) 은 migratePartsV1 이 먼저 v1 가격 전액을 환불하고 초기화하므로 여기서는 차액 0 → 플래그만 기록.
  //   · T5 풀세트(v2 4,200,000 → v3 3,000,000) 차액 = +1,200,000원.
  function refundPartsV3(p) {
    if (!p || !p.persistentData) return 0
    var done = false
    try { done = Number(p.persistentData.getInt(PARTS_REFUND_V3_KEY)) === 1 } catch (e0) { done = false }
    if (done) return 0
    var refund = 0
    var txt = ''
    try { txt = String(p.persistentData.getString(PARTS_KEY) || '') } catch (e1) { txt = '' }
    if (txt) {
      try {
        var d = JSON.parse(txt)
        if (d && d.owned && d.owned.length !== undefined) {
          var seen = {}
          for (var i = 0; i < d.owned.length; i++) {
            var id = String(d.owned[i] || '')
            if (!id || seen[id]) continue
            seen[id] = true
            var pb = F.partOf(id)
            if (!pb) continue
            var oldPr = Number(F.PART_OLD_PRICE_V2[pb.base] || 0)
            var newPr = Number(pb.price || 0)
            if (oldPr > newPr) refund += (oldPr - newPr)
          }
        }
      } catch (e2) {}
    }
    // ① 플래그 먼저 (환불·저장 실패와 무관하게 재지급 경로를 닫는다)
    try { p.persistentData.putInt(PARTS_REFUND_V3_KEY, 1) } catch (e3) {}
    // ② 차액 > 0 일 때만 지갑 입금 + 안내
    if (refund > 0) {
      var added = depositMoney(p, refund)
      var msg = '§a[낚시] §f파츠 가격 인하 차액 ' + F.comma(refund) + '원이 환불되었습니다. 보유 중인 파츠는 그대로 유지됩니다.'
      try { if (typeof p.tell === 'function') p.tell(Text.of(msg)) } catch (e5) {}
      return added
    }
    return 0
  }
  // ── 파츠 수집·장착 (persistentData fishing_parts_v2) ───────────────
  function loadParts(p) {
    try { migratePartsV1(p) } catch (eM) {}
    try { refundPartsV3(p) } catch (eV3) {}
    var out = { owned: {}, equip: F.defaultPartEquip() }
    var txt = ''
    try { if (p && p.persistentData) txt = String(p.persistentData.getString(PARTS_KEY) || '') } catch (e1) { txt = '' }
    if (txt) {
      try {
        var d = JSON.parse(txt)
        if (d && typeof d === 'object') {
          if (d.owned && d.owned.length !== undefined) {
            for (var i = 0; i < d.owned.length; i++) {
              var pb = F.partOf(String(d.owned[i]))
              if (pb) out.owned[pb.base] = true
            }
          }
          if (d.equip && typeof d.equip === 'object') {
            for (var k = 0; k < F.PART_KINDS.length; k++) {
              var kind = F.PART_KINDS[k]
              var want = F.partOf(String(d.equip[kind] || ''))
              if (want && want.kind === kind) out.equip[kind] = want.base
            }
          }
        }
      } catch (e2) {}
    }
    // 기본 파츠 4종은 언제나 무료 보유
    for (var k2 = 0; k2 < F.PART_KINDS.length; k2++) {
      var dk = F.PART_KINDS[k2]
      out.owned[F.DEFAULT_PART_EQUIP[dk]] = true
    }
    return out
  }
  function saveParts(p, parts) {
    var owned = []
    var kb
    for (kb in parts.owned) { if (Object.prototype.hasOwnProperty.call(parts.owned, kb) && parts.owned[kb]) owned.push(String(kb)) }
    var eq = {}
    for (var i = 0; i < F.PART_KINDS.length; i++) {
      var kind = F.PART_KINDS[i]
      eq[kind] = parts.equip[kind] || F.DEFAULT_PART_EQUIP[kind]
    }
    try { p.persistentData.putString(PARTS_KEY, JSON.stringify({ owned: owned, equip: eq })); return true } catch (e1) { return false }
  }
  function partsEquipMapOf(p) {
    return loadParts(p).equip
  }
  function encodePartsOwned(parts) {
    var out = []
    for (var i = 0; i < F.PARTS_ALL.length; i++) {
      var pb = F.PARTS_ALL[i].base
      if (parts.owned[pb] || Number(F.PARTS_ALL[i].price) <= 0) out.push(pb)
    }
    return out.join(';')
  }
  function encodePartsEquip(parts) {
    var out = []
    for (var i = 0; i < F.PART_KINDS.length; i++) {
      var k = F.PART_KINDS[i]
      out.push(k + '|' + String(parts.equip[k] || F.DEFAULT_PART_EQUIP[k]))
    }
    return out.join(';')
  }

  // ── 타 플레이어 낚시 파츠 외형 동기화 (2026-12-29) ─────────────────
  //   서버가 플레이어의 장착 파츠 { uuid, bobber, line, hook } 를 접속 · 파츠 장착/교체 · 캐스팅(찌 투척) 시
  //   온라인 전체에게 보낸다 → 각 클라가 raks_mobs FishingRodTipPos.setPlayerParts(uuid, bobber, line, hook) 로 저장 →
  //   FishingHookKitRenderer 가 다른 플레이어의 찌·줄 색·바늘·LED 발광을 그 플레이어의 장착 외형 그대로 그린다.
  function playerPartsPayload(p) {
    var eq = loadParts(p).equip
    return {
      uuid: uuidOf(p),
      bobber: String(eq.bobber || F.DEFAULT_PART_EQUIP.bobber),
      line: String(eq.line || F.DEFAULT_PART_EQUIP.line),
      hook: String(eq.hook || F.DEFAULT_PART_EQUIP.hook)
    }
  }
  function sendPlayerParts(target, payload) {
    if (!target || typeof target.sendData !== 'function' || !payload) return false
    try { target.sendData(CH_PLAYER_PARTS, payload); return true } catch (e1) { return false }
  }
  /** 이 플레이어의 장착 파츠를 온라인 전체(본인 포함)에게 브로드캐스트. */
  function broadcastPlayerParts(server, p) {
    if (!p) return 0
    var srv = server || serverOf(p)
    if (!srv) return 0
    var payload = playerPartsPayload(p)
    if (!payload.uuid) return 0
    var all = onlinePlayers(srv)
    var sent = 0
    for (var i = 0; i < all.length; i++) {
      if (sendPlayerParts(all[i], payload)) sent++
    }
    return sent
  }
  /** 새로 접속한 플레이어에게 현재 온라인 모두의 장착 파츠를 보낸다(접속 순서와 무관하게 동기화). */
  function sendAllPlayerPartsTo(server, target) {
    if (!target) return 0
    var srv = server || serverOf(target)
    if (!srv) return 0
    var all = onlinePlayers(srv)
    var sent = 0
    for (var i = 0; i < all.length; i++) {
      var q = all[i]
      if (!q) continue
      var payload = playerPartsPayload(q)
      if (!payload.uuid) continue
      if (sendPlayerParts(target, payload)) sent++
    }
    return sent
  }
  /** 퇴장 플레이어의 동기화 항목 제거 — 클라 PLAYER_PARTS 맵에 남지 않게. */
  function broadcastPlayerPartsRemove(server, uuid) {
    if (!server || !uuid) return 0
    var all = onlinePlayers(server)
    var sent = 0
    for (var i = 0; i < all.length; i++) {
      if (sendPlayerParts(all[i], { uuid: uuid, remove: 1 })) sent++
    }
    return sent
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 소리 · 파티클 연출
  // ══════════════════════════════════════════════════════════════
  // 2026-12-29 형락님 제보("본인만들리는게 아니고 본인빼고 다른사람만들려") 수정:
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  function playSound(p, id, vol, pitch) {
    if (!p) return false
    try {
      if (!SND_SRC_CLS) SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = soundEventOf(id)
      if (ev !== null && typeof p.playNotifySound === 'function') {
        // 🔊 18번 사운드 믹서: '낚시' 배율 — 음소거·0% 면 재생하지 않는다
        var fsc = 1
        try { var raF = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (raF && raF.srv && typeof raF.srv.scale === 'function') fsc = raF.srv.scale(p, 'fishing') } catch (eRa) {}
        if (!(fsc > 0)) return true
        p.playNotifySound(ev, SND_SRC_CLS.PLAYERS, Number(vol) * fsc, Number(pitch))
        return true
      }
    } catch (e1) {}
    return false
  }
  // ── 포획 성공 사운드 라우팅 (2026-12-28 형락님 "물고기 잡았을때 주변사람들소리나는거 전설 신화아니면 안나게해") ──
  //   · 전설(legendary)·신화(mythic): 주변 플레이어 모두에게 (level.playSound(null, ...) — 본인 포함)
  //   · 일반(common)·고급(uncommon)·희귀(rare): 본인 포함 완전 무음 (재생 호출 안 함 — 2026-12-28 최종 확정)
  var SND_EV_CLS = null, SND_SRC_CLS = null, RL_CLS2 = null
  function soundEventOf(id) {
    try {
      if (!SND_EV_CLS) SND_EV_CLS = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!RL_CLS2) RL_CLS2 = Java.loadClass('net.minecraft.resources.ResourceLocation')
      return SND_EV_CLS.createVariableRangeEvent(RL_CLS2.parse(String(id)))
    } catch (e0) { return null }
  }
  function playSoundSelf(p, id, vol, pitch) {
    return playSound(p, id, vol, pitch)
  }
  function playSoundNearby(p, id, vol, pitch) {
    if (!p) return false
    try {
      if (!SND_SRC_CLS) SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = soundEventOf(id)
      var lv = p.level
      if (ev !== null && lv && typeof lv.playSound === 'function') {
        // 🔊 18번 사운드 믹서: '낚시' 배율을 받는 사람마다 곱해 보낸다 (실패 시 원래 브로드캐스트)
        try { var raN = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (raN && raN.srv && typeof raN.srv.playAt === 'function' && raN.srv.playAt(lv, p.x, p.y, p.z, ev, SND_SRC_CLS.PLAYERS, Number(vol), Number(pitch), 'fishing')) return true } catch (eRa) {}
        lv.playSound(null, p.x, p.y, p.z, ev, SND_SRC_CLS.PLAYERS, Number(vol), Number(pitch))
        return true
      }
    } catch (e2) {}
    return playSoundSelf(p, id, vol, pitch)
  }
  function isBroadcastCatchGrade(gid) { return gid === 'legendary' || gid === 'mythic' }
  //   2026-12-28 최종 확정 — "일반 고급 희귀는 본인에게도 안 들리게": 전설·신화가 아니면 포획 성공음 자체를 재생하지 않는다.
  function playCatchSound(p, gid, id, vol, pitch) {
    if (!isBroadcastCatchGrade(gid)) return false
    return playSoundNearby(p, id, vol, pitch)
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
  //   찌(waterline) 월드 좌표에 직접 파티클을 뿌린다 — 2026-12-28 형락님 "물에 떠있는 찌에 물고기가 무는게 아닌 이상한 곳 물고":
  //   기존에는 모든 입질·포획 파티클이 플레이어 위치(posOf(p)) 기준이라 둑에 선 플레이어 주변에서 터졌다. 이제 실제 bobber 좌표(hookPos)를 쓴다.
  function spawnParticlesAt(p, x, y, z, name, count, spread, speed) {
    if (!p) return false
    var lv = levelOf(p)
    if (!lv || typeof lv.sendParticles !== 'function') return false
    var pt = particleOf(name)
    if (!pt) return false
    var n = Math.floor(Number(count))
    if (!(n > 0)) return false
    var sp = Number(spread)
    if (isNaN(sp) || sp < 0) sp = 0.4
    var v = Number(speed)
    if (isNaN(v)) v = 0.05
    try {
      lv.sendParticles(pt, Number(x), Number(y), Number(z), n, sp, sp * 0.6, sp, v)
      return true
    } catch (e1) { return false }
  }
  //   hookPos = { x, y, z } 찌 엔티티의 실제 월드 좌표(수면). 없으면 플레이어 위치 폴백.
  function playBiteHint(p, grade, hookPos) {
    var gid = grade.id
    var hp = hookPos || null
    if (hp && isFinite(Number(hp.x)) && isFinite(Number(hp.y)) && isFinite(Number(hp.z))) {
      var wx = Number(hp.x), wy = Number(hp.y), wz = Number(hp.z)
      if (gid === 'mythic') {
        playSound(p, 'minecraft:block.bell.use', 0.30, 1.5)
        playSound(p, 'minecraft:ui.toast.challenge_complete', 0.30, 1.15)
        spawnParticlesAt(p, wx, wy + 0.15, wz, 'END_ROD', 24, 0.6, 0.04)
        spawnParticlesAt(p, wx, wy + 0.1, wz, 'HAPPY_VILLAGER', 24, 0.7, 0.0)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'SPLASH', 14, 0.45, 0.1)
      } else if (gid === 'legendary') {
        playSound(p, 'minecraft:block.bell.use', 0.28, 1.2)
        playSound(p, 'minecraft:entity.experience_orb.pickup', 0.22, 1.5)
        spawnParticlesAt(p, wx, wy + 0.15, wz, 'END_ROD', 14, 0.55, 0.04)
        spawnParticlesAt(p, wx, wy + 0.1, wz, 'HAPPY_VILLAGER', 14, 0.6, 0.0)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'SPLASH', 10, 0.45, 0.1)
      } else if (gid === 'rare') {
        playSound(p, 'minecraft:entity.experience_orb.pickup', 0.22, 1.35)
        playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.24, 1.1)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'BUBBLE', 10, 0.35, 0.05)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'SPLASH', 8, 0.4, 0.08)
      } else if (gid === 'uncommon') {
        playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.25, 1.15)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'BUBBLE', 6, 0.3, 0.05)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'SPLASH', 8, 0.35, 0.08)
      } else {
        playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.20, 1.0)
        spawnParticlesAt(p, wx, wy + 0.05, wz, 'SPLASH', 6, 0.3, 0.06)
      }
      return
    }
    if (gid === 'mythic') {
      playSound(p, 'minecraft:block.bell.use', 0.30, 1.5)
      playSound(p, 'minecraft:ui.toast.challenge_complete', 0.30, 1.15)
      spawnParticles(p, 'END_ROD', 24, 0.7, 0.04, 1.2)
      spawnParticles(p, 'HAPPY_VILLAGER', 24, 0.8, 0.0, 1.0)
      spawnParticles(p, 'SPLASH', 14, 0.5, 0.1, 0.5)
    } else if (gid === 'legendary') {
      playSound(p, 'minecraft:block.bell.use', 0.28, 1.2)
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.22, 1.5)
      spawnParticles(p, 'END_ROD', 14, 0.6, 0.04, 1.2)
      spawnParticles(p, 'HAPPY_VILLAGER', 14, 0.7, 0.0, 1.0)
      spawnParticles(p, 'SPLASH', 10, 0.5, 0.1, 0.5)
    } else if (gid === 'rare') {
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.22, 1.35)
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.24, 1.1)
      spawnParticles(p, 'BUBBLE', 10, 0.4, 0.05, 0.8)
      spawnParticles(p, 'SPLASH', 8, 0.45, 0.08, 0.5)
    } else if (gid === 'uncommon') {
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.25, 1.15)
      spawnParticles(p, 'BUBBLE', 6, 0.35, 0.05, 0.8)
      spawnParticles(p, 'SPLASH', 8, 0.4, 0.08, 0.5)
    } else {
      playSound(p, 'minecraft:entity.fishing_bobber.splash', 0.20, 1.0)
      spawnParticles(p, 'SPLASH', 6, 0.35, 0.06, 0.5)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7) 장력 밀당 미니게임 세션 (서버 권위)
  // ══════════════════════════════════════════════════════════════
  var sessions = {}
  var lastResults = {}   // key → { at, sid, data } — 마지막 결과 패킷 3초 보관(클라 타임아웃 재요청 재전송용)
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
    for (var k in sessions) { if (Object.prototype.hasOwnProperty.call(sessions, k)) n++ }
    return n
  }
  // 2026-12-26 형락님 — "아쉽게 놓쳤어요... 까지만 적고 뒤에는 지우고" : 사유별 뒷문장 없이 한 문장으로 통일
  var FAIL_SHORT = '아쉽게 놓쳤어요...'
  var FAIL_TEXT = {
    escaped: FAIL_SHORT,
    timeout: FAIL_SHORT,
    moved: FAIL_SHORT,
    dead: FAIL_SHORT,
    gui: FAIL_SHORT,
    logout: FAIL_SHORT,
    left_water: FAIL_SHORT
  }
  function sendStart(p, s) {
    try {
      p.sendData(CH_START, {
        sid: s.id,
        grade: s.grade.id,
        gradeName: s.grade.name,
        rounds: 1,
        hint: s.grade.hint,
        introMs: s.introMs,
        rodLevel: s.rod.level,
        rodName: s.rod.name,
        baitName: s.bait ? s.bait.name : '',
        baitLeft: s.baitLeft
      })
    } catch (e1) { logOnce('send_start', e1) }
  }
  function sendRound(p, s) {
    var r = s.round
    try {
      p.sendData(CH_ROUND, {
        sid: s.id,
        round: 0,
        rounds: 1,
        grade: s.grade.id,
        gradeName: s.grade.name,
        introMs: s.introMs,
        half: r.half,
        boxWidth: r.boxWidth,
        zoneRate: r.zoneRate,
        swingAmp: r.swingAmp,
        swingFreq: r.swingFreq,
        burstAmp: r.burstAmp,
        burstFreq: r.burstFreq,
        phase1: r.phase1,
        phase2: r.phase2,
        cursorV: r.cursorV,
        cursorAccel: r.cursorAccel,
        chargeRate: r.chargeRate,
        decayRate: r.decayRate,
        timeLimit: r.timeLimit,
        lo: r.lo,
        span: r.span,
        rodK: r.rodK,
        boxMult: s.mods.boxMult,
        rodBoxMult: s.mods.rodBoxMult,
        baitBoxMult: s.mods.baitBoxMult,
        chargeMult: s.mods.chargeMult,
        decayMult: s.mods.decayMult,
        lineSave: s.mods.lineSave || 0,
        startProgress: F.TENSION.startProgress,
        cursorStart: F.round3(F.TENSION.cursorStart),
        t0: F.round3(Number(r.t0) || 0),
        gain: F.round3(Number(r.gain) || 1),
        patLevel: Math.floor(Number(r.patLevel) || 0),
        patSeed: Math.floor(Number(r.patSeed) || 0),
        wallHalf: F.round3(Number(r.wallHalf) || 0)
      })
    } catch (e1) { logOnce('send_round', e1) }
  }
  function sendState(p, s) {
    var st = s.state
    try {
      p.sendData(CH_STATE, {
        sid: s.id,
        round: 0,
        introMs: s.introMs,
        t: Math.round(st.t * 1000),
        cursor: F.round3(st.x),
        zone: F.round3(st.zone),
        half: F.round3(st.halfEff),
        progress: F.round3(st.progress),
        hold: s.hold ? 1 : 0,
        lineSaveLeft: Math.max(0, Math.floor(Number(s.lineSaveLeft) || 0))   // 2027-01-01 — 서버 권위 줄 끊김 방지 잔여 횟수(되감기 복구 값 포함 그대로)
      })
      s.lastStateAt = Date.now()
    } catch (e1) { logOnce('send_state', e1) }
  }
  function sendFeedback(p, s, kind) {
    try {
      // 2027-01-01 — 줄 끊김 방지 발동(feedback 'linesave') 순간의 서버 권위 잔여 횟수를 함께 실어 보낸다(클라 1회 차감 대신 이 값으로 정확히 맞춤)
      p.sendData(CH_FEEDBACK, { sid: s.id, round: 0, kind: String(kind || ''), lineSaveLeft: Math.max(0, Math.floor(Number(s.lineSaveLeft) || 0)) })
    } catch (e1) {}
  }
  function sendResult(p, s, outcome, reason, roll, recInfo, given, extra) {
    try {
      var ex = extra || {}
      var d = {
        sid: s.id,
        outcome: outcome,
        reason: reason || '',
        reasonText: reason ? (FAIL_TEXT[reason] || FAIL_SHORT) : '',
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
        given: 0,
        firstBonus: 0,
        worldRecord: 0,
        worldSize: 0,
        worldHolder: '',
        completed: 0,
        completePaid: 0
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
      if (ex.firstBonus) d.firstBonus = ex.firstBonus
      if (ex.worldRecord) { d.worldRecord = 1; d.worldSize = ex.worldSize || 0; d.worldHolder = ex.worldHolder || '' }
      if (ex.completed) { d.completed = 1; d.completePaid = ex.completePaid || 0 }
      lastResults[s.key] = { at: Date.now(), sid: s.id, data: d }
      p.sendData(CH_RESULT, d)
    } catch (e1) { logOnce('send_result', e1) }
  }

  //   opts = { rod: 낚싯대 정의, bait: 미끼 정의 또는 null, baitLeft: 남은 미끼 수,
  //            origin: 미니게임 기준 위치(플레이어), hookPos: 찌 위치, hookWater/hookBiome: 찌가 착수한 물/바이옴 }
  function startMinigame(p, server, fish, grade, opts) {
    var key = uuidOf(p)
    if (!key) return false
    if (sessions[key]) return false
    var o = opts || {}
    var rod = o.rod || F.DEFAULT_ROD
    var bait = o.bait || null
    var parts = o.parts || F.resolveParts(null)
    var mods = F.modsOf(rod, bait, parts)
    // 2026-12-29 — 패턴 엔진 v2: mods 를 넘겨 실제 포획 범위 반폭(wallHalf) 기준으로 안쪽 여백 [wallHalf+0.03, 1−wallHalf−0.03] 안에서만 움직인다(끝벽 정체 방지).
    var round = F.makeTensionRound(grade.id, Math.random, mods)
    // C-2 (2026-12-29) → 2026-12-29 재변경: 형락님 "물고기 입질와서 물었는데 안당겨도 미끼 사라지게해"
    //   · 이제 미끼 소모는 hookWatchTick 의 '입질(bite) 순간' 1회로 옮겼다 (안 당기고 놓쳐도 이미 소모).
    //   · 여기(startMinigame)에서는 혹시 입질 감지 전에 낚아챈 경우(o.baitConsumed 가 아니면)에만 폴백으로 1개 소모한다.
    //   · 이미 입질 때 소모했으면 o.baitConsumed=true → 다시 차감하지 않는다(중복 차감 0회).
    var baitLeft = o.baitLeft !== undefined ? o.baitLeft : 0
    var baitAlreadyConsumed = !!o.baitConsumed
    if (bait && !baitAlreadyConsumed) {
      try {
        var bf = findBaitSlot(p)
        if (bf && bf.bait && bf.bait.base === bait.base) {
          if (consumeFoundBait(p, bf)) baitLeft = baitCountOf(p, bait.base)
        }
      } catch (eBait) { logOnce('bait_consume', eBait) }
    }
    var now = Date.now()
    var pos = posOf(p) || { x: 0, y: 0, z: 0 }
    var origin = o.origin || pos
    var st = F.newTensionState(round)
    st.halfEff = F.tensionHalf(round, mods)
    var s = {
      id: newSessionId(),
      key: key,
      name: nameOf(p),
      fish: fish,
      grade: grade,
      rod: rod,
      bait: bait,
      baitLeft: baitLeft,
      baitConsumed: !!bait,
      mods: { boxMult: mods.boxMult, rodBoxMult: mods.rodBoxMult, baitBoxMult: mods.baitBoxMult, chargeMult: mods.chargeMult, decayMult: mods.decayMult, sizeBias: mods.sizeBias, lineSave: mods.lineSave || 0 },
      round: round,
      state: st,
      hold: false,
      hist: [],               // 25ms 서브스텝 스냅샷 — onInputPacket 지연 보정(되감기)용
      lineSaveUsed: false,    // 줄 끊김 방지 1회라도 발동했는가(완벽 포획 불가 · 호환용)
      lineSaveLeft: Math.max(0, Math.floor(Number(mods.lineSave) || 0)),   // 줄 끊김 방지 잔여 횟수 — 라운드당 파츠 lineSave 만큼(합사 PE 1 · 플루오로 2 · 티타늄 3)
      introMs: F.TENSION.introMs,
      roundStartedAt: now,
      startedAt: now,
      expiresAt: now + Number(round.timeLimit) + F.TENSION.introMs + 8000,
      lastStepAt: now,
      lastStateAt: now,
      lastInputAt: 0,
      lowest: st.progress,
      everLeftBox: false,     // 시작 0.25초 유예 이후 포획 범위(inBox)를 한 번이라도 벗어났는가 — 완벽 포획 판정(줄 끊김 방지 발동 시에도 true)
      origin: origin,
      hookPos: o.hookPos || null,
      hookWater: o.hookWater || '',
      hookBiome: o.hookBiome || '',
      dim: dimOf(p),
      ended: false
    }
    sessions[key] = s
    sendStart(p, s)
    sendRound(p, s)
    sendState(p, s)
    playBiteHint(p, grade, o.hookPos || null)
    // 2026-12-26 형락님 — '일반/고급/희귀/전설/신화 입질!' 안내 문구 제거(등급 색·미니게임은 유지)
    return true
  }

  function finishFail(server, p, s, reason) {
    if (!s || s.ended) return
    s.ended = true
    try { delete sessions[s.key] } catch (eD) {}
    var msg = FAIL_TEXT[reason] || FAIL_TEXT.escaped
    try { if (p) p.tell(Text.of('§7[낚시] ' + msg)) } catch (e1) {}
    try { if (p) playSound(p, 'minecraft:entity.villager.no', 0.20, 1.0) } catch (e2) {}
    if (p) sendResult(p, s, 'fail', reason, null, null, false, null)
  }

  function finishSuccess(server, p, s) {
    if (!s || s.ended) return
    s.ended = true
    try { delete sessions[s.key] } catch (eD) {}
    // C-2 (2026-12-29 변경) — 미끼는 입질(bite) 순간(또는 폴백으로 startMinigame)에서 이미 1개 소모했다. 성공 시 중복 차감 없음.
    // 완벽 포획 = 유예(0.25초) 이후 한 번도 포획 범위를 벗어나지 않았고(everLeftBox=false) + 진행도 최저점도 0.20 이상
    var perfect = !s.everLeftBox && s.lowest >= PERFECT_FLOOR
    var fish = s.fish
    var roll = F.rollCatch(fish, Math.random(), Math.random(), perfect, s.mods.sizeBias)
    var recInfo = recordCatch(p, fish, roll)
    var extra = { firstBonus: 0, worldRecord: false, worldSize: 0, worldHolder: '', completed: false, completePaid: 0 }
    var st = makeFishStack(fish, roll, recInfo)
    var given = false
    var mailed = false
    if (st) {
      given = giveStack(p, st)
      if (!given) {
        // M-1 — 인벤이 가득 차 지급하지 못하면 우편으로 폴백
        mailed = sendItemByMail(server, p, st, '물고기 우편 도착', '인벤토리가 가득 차 배달하지 못한 물고기를 우편으로 보내드렸어요.')
        if (mailed) {
          try { p.tell(Text.of('§e[낚시] 인벤토리가 가득 차 물고기를 우편으로 보내드렸어요. (/우편함)')) } catch (eM0) {}
        }
      }
    } else {
      try { p.tell(Text.of('§c[낚시] 물고기 데이터를 만들지 못해 지급하지 못했어요. 운영자에게 알려 주세요.')) } catch (eM1) {}
    }
    if (mailed) extra.mailed = true

    // 도감 첫 등록 보너스
    if (recInfo.first) {
      var bonus = Number(F.FISHING.firstBonus[fish.grade] || 0)
      var bpaid = depositMoney(p, bonus)
      extra.firstBonus = bpaid
    }
    // 서버 최대 cm 신기록
    var wrec = updateWorldRecord(server, p, fish, roll)
    if (wrec.isRecord) {
      extra.worldRecord = true
      extra.worldSize = roll.sizeCm
      extra.worldHolder = s.name
    }
    // 22종 전종 완성
    var comp = { granted: false, paid: 0 }
    if (recInfo.discovered >= F.FISH.length) comp = completeCodex(server, p)
    if (comp.granted) { extra.completed = true; extra.completePaid = comp.paid }

    var nameStr = F.itemName(fish, roll.tier)
    // 포획 성공 연출 — 찌가 있던 수면(hookPos)이 있으면 그곳에, 없으면 플레이어 위치에 뿌린다
    var fhp = s.hookPos || null
    var atHook = !!(fhp && isFinite(Number(fhp.x)) && isFinite(Number(fhp.y)) && isFinite(Number(fhp.z)))
    var gid = s.grade.id
    if (perfect) {
      // 포획 성공 효과음 — 너무 커서 기존의 약 35% 볼륨으로 낮춤 (2026-12-26)
      playCatchSound(p, gid, 'minecraft:ui.toast.challenge_complete', 0.35, 1.25)
      playCatchSound(p, gid, 'minecraft:entity.player.levelup', 0.25, 1.3)
      if (atHook) {
        spawnParticlesAt(p, Number(fhp.x), Number(fhp.y) + 0.2, Number(fhp.z), 'END_ROD', 18, 0.55, 0.04)
        spawnParticlesAt(p, Number(fhp.x), Number(fhp.y) + 0.15, Number(fhp.z), 'HAPPY_VILLAGER', 18, 0.6, 0.0)
        spawnParticlesAt(p, Number(fhp.x), Number(fhp.y) + 0.05, Number(fhp.z), 'SPLASH', 14, 0.45, 0.1)
      } else {
        spawnParticles(p, 'END_ROD', 18, 0.6, 0.04, 1.2)
        spawnParticles(p, 'HAPPY_VILLAGER', 18, 0.7, 0.0, 1.0)
        spawnParticles(p, 'SPLASH', 14, 0.5, 0.1, 0.5)
      }
    } else {
      playCatchSound(p, gid, 'minecraft:entity.player.levelup', 0.25, 1.0)
      playCatchSound(p, gid, 'minecraft:entity.experience_orb.pickup', 0.25, 1.2)
      if (atHook) {
        spawnParticlesAt(p, Number(fhp.x), Number(fhp.y) + 0.05, Number(fhp.z), 'SPLASH', 12, 0.45, 0.1)
        spawnParticlesAt(p, Number(fhp.x), Number(fhp.y) + 0.1, Number(fhp.z), 'HAPPY_VILLAGER', 8, 0.5, 0.0)
      } else {
        spawnParticles(p, 'SPLASH', 12, 0.5, 0.1, 0.5)
        spawnParticles(p, 'HAPPY_VILLAGER', 8, 0.5, 0.0, 1.0)
      }
    }
    var head = perfect ? '§d§l★ 완벽 포획! ★' : '§a[낚시] 포획 성공!'
    var summary = nameStr + ' §r§7— §f' + F.fmt1(roll.sizeCm) + ' cm §7/ §f' + F.fmt2(roll.weightKg) + ' kg §7· §e' + F.comma(roll.price) + '원'
    try { p.tell(Text.of(head + ' §r' + summary + (recInfo.isRecord ? ' §6★' : ''))) } catch (e3) {}
    if (recInfo.isRecord) {
      var recMsg = recInfo.first
        ? '§6★ 도감 첫 등록! §f' + fish.name + ' §7— 최고 기록 ' + F.fmt1(recInfo.bestSize) + ' cm / ' + F.fmt2(recInfo.bestWeight) + ' kg §8(발견 ' + recInfo.discovered + '/' + F.FISH.length + ')'
        : '§6★ 개인 최고 기록 갱신! §f' + fish.name + ' §7— 최고 ' + F.fmt1(recInfo.bestSize) + ' cm / ' + F.fmt2(recInfo.bestWeight) + ' kg'
      try { p.tell(Text.of(recMsg)) } catch (e4) {}
      playCatchSound(p, gid, 'minecraft:ui.toast.challenge_complete', 0.25, 1.0)
    }
    if (extra.firstBonus > 0) {
      try { p.tell(Text.of('§e🎁 도감 첫 등록 보너스! §f+' + F.comma(extra.firstBonus) + '원 §7계좌 입금 §8(발견 ' + recInfo.discovered + '/' + F.FISH.length + ')')) } catch (e5) {}
    }
    // 전체 방송 · 축하음 — 2026-12-26 형락님: "월척낚은건 공지올리지말고 서버신기록갱신만" · "신화나 전설잡으면 공지도해주고"
    //                     · "누가 월척축하음 그거 신화나 전설잡으면 나게해주고"
    //   → 일반 월척(roll.tier === 'whale')은 전체 공지·축하음 없음(본인 알림만).
    //   → 전체 공지 + 축하 벨(볼륨 0.3)은 전설·신화 등급 포획일 때만. 서버 신기록 갱신은 등급과 무관하게 아래에서 따로 전체 공지.
    if (isBroadcastCatchGrade(gid)) {
      var bcol = gid === 'mythic' ? '§d' : '§6'
      var bmsg = bcol + '🎣 [낚시] §f' + s.name + '님이 ' + nameStr + ' §f(을)를 낚았습니다! §7(' +
        F.fmt1(roll.sizeCm) + ' cm · ' + F.fmt2(roll.weightKg) + ' kg)' + (perfect ? ' §d★완벽 포획' : '')
      broadcast(server, bmsg)
      playSoundNearby(p, 'minecraft:block.bell.use', 0.3, 1.2)
    }
    // 서버 신기록 전체 방송
    if (wrec.isRecord) {
      var prevTxt = wrec.prevSize > 0 ? (' §8(이전 ' + F.fmt1(wrec.prevSize) + ' cm' + (wrec.prevHolder ? ' · ' + wrec.prevHolder : '') + ')') : ''
      broadcast(server, '§6§l🏆 [낚시 신기록] §r§f' + s.name + '님이 ' + nameStr + ' §f' + F.fmt1(roll.sizeCm) + ' cm 서버 최고 기록을 갱신했습니다!' + prevTxt)
      playCatchSound(p, gid, 'minecraft:ui.toast.challenge_complete', 0.35, 1.1)
    }
    // 22종 전종 완성
    if (comp.granted) {
      try { p.tell(Text.of('§6§l🎉 낚시 도감 ' + F.FISH.length + '종 전종 완성! §r§f칭호 §b[' + F.FISHING.completeTitle + '] §f+ §e' + F.comma(comp.paid) + '원 §f+ §6황금 떡밥 ' + F.FISHING.completeGoldenBait + '개')) } catch (e6) {}
      try { p.tell(Text.of('§7/프로필 에서 [낚시왕] 칭호를 착용할 수 있어요. (프로필 목록은 다음 접속 때 갱신됩니다)')) } catch (e7) {}
      broadcast(server, '§6§l🎉 [낚시] §r§f' + s.name + '님이 낚시 도감 ' + F.FISH.length + '종을 모두 완성해 칭호 §b[낚시왕]§f을 얻었습니다!')
      playCatchSound(p, gid, 'minecraft:ui.toast.challenge_complete', 0.35, 1.3)
    }
    // 낚시대회 집계
    try { contestOnCatch(server, p, fish, roll) } catch (eC) { logOnce('contest_catch', eC) }
    sendResult(p, s, perfect ? 'perfect' : 'caught', '', roll, recInfo, given, extra)
  }

  function onInputPacket(p, server, data) {
    if (!p || !data) return
    var key = uuidOf(p)
    if (!key) return
    var s = sessions[key]
    if (!s || s.ended) return
    var sid = nbtStr(data, 'sid', '')
    if (!sid || sid !== s.id) return
    var roundNo = Math.floor(nbtNum(data, 'round', -1))
    if (roundNo !== 0) return
    var now = Date.now()
    var hold = nbtNum(data, 'hold', 0) > 0
    // 클라 로컬 시각(ms) — hold 가 바뀐 순간의 클라 시뮬레이션 t. 있으면 그 시점으로 되감아 적용(C-3 지연 보정).
    //   ★ 't' 키가 아예 없는 구형/타 패킷은 getInt(없는 키)=0 을 유효값으로 오인하지 않도록 존재 여부를 먼저 확인한다.
    var hasT = false
    try { hasT = (typeof data.contains === 'function') ? !!data.contains('t') : (data.t !== undefined) } catch (eHT) { hasT = false }
    var clientT = hasT ? nbtNum(data, 't', -1) : -1
    var res
    if (isFinite(clientT) && clientT >= 0 && s.state.t > 0.001) {
      var targetT = clientT / 1000
      if (targetT > s.state.t) targetT = s.state.t
      if (targetT < 0) targetT = 0
      res = rewindAndApply(s, targetT, hold, now)
    } else {
      // 클라 t 가 없을 때: 도착 시각 기준 — 새 hold 를 먼저 반영하고 지금까지 적분한다.
      if (s.hold !== hold) s.hold = hold
      res = stepSession(s, now)
    }
    if (res === 'win') { finishSuccess(server, p, s); return }
    if (res === 'lose') { finishFail(server, p, s, 'escaped'); return }
    if (res === 'timeout') { finishFail(server, p, s, 'timeout'); return }
    if (s.pendingLineSave) {
      s.pendingLineSave = false
      sendFeedback(p, s, 'linesave')
    }
    if (s.hold !== hold) s.hold = hold
    s.lastInputAt = now
    // 2027-01-01 — 되감기(rewindAndApply)로 줄 끊김 방지 잔여 횟수·진행도가 복구/재계산된 직후 최신 권위 상태를 즉시 내려 준다(틱 주기 100ms 기다리지 않음)
    sendState(p, s)
  }
  //   서버 틱 적분. 'win' | 'lose' | 'timeout' | 'run'
  //   ★ 2026-12-28 C-3 — 클라가 보낸 로컬 시각(clientT ms)으로 지연 보정: 도착보다 lag 만큼 전 시점(targetT)으로
  //   스냅샷을 되감고 새 hold 로 지금까지 다시 적분한다(안전 클램프 0~0.5초). 클라 t 가 없거나 이상하면 보정 없이 지금 반영.
  function stepSession(s, now) {
    var introEnd = s.roundStartedAt + s.introMs
    if (now <= introEnd) { s.lastStepAt = now; return 'run' }
    var from = s.lastStepAt
    if (from < introEnd) from = introEnd
    var dtMs = now - from
    if (dtMs <= 0) return 'run'
    if (dtMs > 500) dtMs = 500
    s.lastStepAt = now
    var rem = dtMs
    var stepMs = F.TENSION.substepMs
    while (rem > 0) {
      var d = rem > stepMs ? stepMs : rem
      rem -= d
      F.stepTension(s.round, s.state, s.hold, d / 1000, s.mods)
      if (s.state.progress < s.lowest) s.lowest = s.state.progress
      // 완벽 포획 — 시작 0.25초 유예 이후에 포획 범위(inBox)를 한 틱이라도 벗어나면 everLeftBox = true (복귀해도 완벽 아님)
      if (!s.state.inside && s.state.t >= PERFECT_GRACE_SEC) s.everLeftBox = true
      // 줄 끊김 방지 — 진행도가 0에 닿는 순간, 잔여 횟수(lineSaveLeft)가 1회 이상일 때 1회 소모하고 0.10로 구제 (발동하면 포획 범위를 벗어난 것 → 완벽 아님)
      if (s.state.progress <= F.TENSION.loseAt && Number(s.lineSaveLeft || 0) > 0) {
        s.lineSaveLeft = Number(s.lineSaveLeft) - 1
        s.lineSaveUsed = true
        s.state.progress = F.FISHING.lineSaveProgress
        if (s.state.progress < s.lowest) s.lowest = s.state.progress
        s.everLeftBox = true
        s.pendingLineSave = true
      }
      if (s.hist) {
        s.hist.push({ t: s.state.t, x: s.state.x, v: s.state.v, zone: s.state.zone, progress: s.state.progress, inside: s.state.inside, halfEff: s.state.halfEff, lowest: s.lowest, everLeftBox: s.everLeftBox, lineSaveLeft: s.lineSaveLeft })
        if (s.hist.length > 80) s.hist.shift()
      }
      if (s.state.progress >= F.TENSION.winAt) return 'win'
      if (s.state.progress <= F.TENSION.loseAt) return 'lose'
      if (s.state.t * 1000 > Number(s.round.timeLimit)) return 'timeout'
    }
    return 'run'
  }
  //   지연 보정 — targetT(초) 시점의 스냅샷으로 되감은 뒤 newHold 로 now 까지 재적분
  function rewindAndApply(s, targetT, newHold, now) {
    var introEnd = s.roundStartedAt + s.introMs
    if (now <= introEnd) { s.hold = newHold; s.lastStepAt = now; return 'run' }
    var curT = s.state.t
    var lag = curT - targetT
    if (!(lag > 0.02)) { var r0 = stepSession(s, now); if (r0 !== 'run') return r0; s.hold = newHold; return 'run' }
    if (lag > 0.5) lag = 0.5       // 안전 클램프 — 너무 오래된 입력은 0.5초까지만 되감는다
    targetT = curT - lag
    var snap = null
    var si = -1
    if (s.hist) {
      for (var i = s.hist.length - 1; i >= 0; i--) {
        if (s.hist[i].t <= targetT + 0.0001) { snap = s.hist[i]; si = i; break }
      }
    }
    if (!snap) { var r1 = stepSession(s, now); if (r1 !== 'run') return r1; s.hold = newHold; return 'run' }
    s.state.t = snap.t
    s.state.x = snap.x
    s.state.v = snap.v
    s.state.zone = snap.zone
    s.state.progress = snap.progress
    s.state.inside = snap.inside
    s.state.halfEff = snap.halfEff
    s.lowest = snap.lowest
    s.everLeftBox = !!snap.everLeftBox
    if (snap.lineSaveLeft !== undefined) s.lineSaveLeft = snap.lineSaveLeft
    s.hist = s.hist.slice(0, si + 1)
    s.hold = newHold
    s.lastStepAt = introEnd + snap.t * 1000
    return stepSession(s, now)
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
    NetworkEvents.dataReceived(CH_INPUT, function (event) {
      safe('input', function () {
        var p = event.player
        var server = event.server || serverOf(p)
        onInputPacket(p, server, event.data)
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
    // M-4 — 클라 타임아웃 시 상태/결과 재요청에 응답: 진행 중이면 상태를 다시 보내고,
    //      방금 끝난 세션이면 3초 안에 한해 마지막 결과 패킷을 재전송한다.
    NetworkEvents.dataReceived(CH_RESYNC, function (event) {
      safe('resync', function () {
        var p = event.player
        if (!p) return
        var key = uuidOf(p)
        if (!key) return
        var sid = nbtStr(event.data, 'sid', '')
        var s = sessions[key]
        if (s && !s.ended && (!sid || sid === s.id)) {
          sendState(p, s)
          return
        }
        var lr = lastResults[key]
        if (lr && lr.data && Date.now() - lr.at <= RESULT_KEEP_MS) {
          if (!sid || sid === lr.sid) {
            try { p.sendData(CH_RESULT, lr.data) } catch (eR) {}
            return
          }
        }
        // 결과가 없으면 상태 패킷도 돌려줘 클라가 바로 정리할 수 있게 한다
        if (s && !s.ended) sendState(p, s)
      })
    })
  } catch (eNet) {
    logOnce('net', eNet)
  }

  // ══════════════════════════════════════════════════════════════
  // 8) 바닐라 FishingHook(찌) 감시 · 낚아챔(ItemFishedEvent) → 장력 미니게임
  //    커스텀 낚싯대 10종은 raks_mobs 의 RaksFishingRodItem(FishingRodItem) 이라
  //    우클릭 → 실제 찌(FishingHook) 투척·낚싯줄·물에 뜸·물거품 접근·찌 잠김(입질)·회수(우클릭)를 바닐라가 그대로 처리한다.
  //    여기서는 ① 찌가 물에 처음 닿은 순간 찌 위치(hook.blockPosition()) 기준으로 강/바다를 판정해 안내하고,
  //    수역이 아니면 0.9초 뒤 찌를 자동 회수한다. ② 입질 중 우클릭으로 낚아챈 순간 발화하는 ItemFishedEvent 에서
  //    드랍을 취소하고 같은 찌 위치 기준으로 어종을 뽑아 장력 미니게임을 연다(커스텀 5종은 자기 낚싯대 단계 보정).
  // ══════════════════════════════════════════════════════════════
  var hookSeen = {}    // key → { notified, bad, badSince, water, biome, hooked, biteConsumed, baitBase, biteAt }

  // 2026-12-29 — 실제 '입질(bite)' 판정: 바닐라 FishingHook 의 동기화 플래그 DATA_BITING(boolean) 이다.
  //   · 물고기가 찌를 향해 다가오는 접근 단계(timeUntilHooked > 0)에서는 false — 이때는 절대 미끼를 차감하지 않는다.
  //   · 찌가 들어가 물린 확정 순간(입질 윈도우 20~40틱)에만 true 가 된다 → 이 상승 순간에 미끼 1개 소모.
  //   · 접근자를 이름 대신 타입(EntityDataAccessor 중 값이 java.lang.Boolean 인 것)으로 찾아 리맵 환경에서도 안전.
  var biteAccCache = null
  var biteAccTried = false
  function hookBiting(hook) {
    if (!hook) return false
    try {
      if (!biteAccTried) {
        biteAccTried = true
        try {
          var flds = hook.getClass().getDeclaredFields()
          for (var i = 0; i < flds.length; i++) {
            var f = flds[i]
            try {
              if (!java.lang.reflect.Modifier.isStatic(f.getModifiers())) continue
              if (String(f.getType().getName()) !== 'net.minecraft.network.syncher.EntityDataAccessor') continue
              f.setAccessible(true)
              var acc = f.get(null)
              var v = null
              try { v = hook.getEntityData().get(acc) } catch (eV) { continue }
              var cn = ''
              try { cn = String(v.getClass().getName()) } catch (eN) { cn = '' }
              if (cn === 'java.lang.Boolean') {
                biteAccCache = acc
                try { console.info(TAG + ' 입질 감지 접근자 확보: ' + String(f.getName())) } catch (eLog) {}
                break
              }
            } catch (eF) {}
          }
        } catch (eC) {}
        if (!biteAccCache) { try { console.error(TAG + ' DATA_BITING 접근자를 찾지 못했습니다 — 입질 감지 비활성(미니게임 시작 시 폴백 차감)') } catch (eLog2) {} }
      }
      if (!biteAccCache) return false
      var cur = hook.getEntityData().get(biteAccCache)
      return cur === true || String(cur) === 'true'
    } catch (e0) { return false }
  }
  function hookWatchTick(server) {
    if (!server) return
    var now = Date.now()
    var players = onlinePlayers(server)
    if (!players) return
    var aliveKeys = {}
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var key = uuidOf(p)
      if (!key) continue
      var hook = null
      try { hook = p.fishing } catch (e1) { hook = null }
      if (!hook) {
        if (hookSeen[key]) { try { delete hookSeen[key] } catch (eD) {} }
        continue
      }
      // 2026-12-26 — 기본 낚싯대(minecraft:fishing_rod)의 찌는 건드리지 않는다(바닐라 낚시 그대로 · 액션바/자동 회수 없음).
      //   커스텀 낚싯대(Lv.1~10)를 든 플레이어의 찌만 감시한다.
      if (!holdingCustomRod(p)) {
        if (hookSeen[key]) { try { delete hookSeen[key] } catch (eD2) {} }
        continue
      }
      aliveKeys[key] = true
      var st = hookSeen[key]
      if (!st) {
        st = hookSeen[key] = { notified: false, bad: false, badSince: 0, water: '', biome: '', hooked: false, biteConsumed: false, baitBase: '', biteAt: 0 }
        // 2026-12-29 — 캐스팅(찌 투척) 순간 내 장착 파츠를 전체에 동기화(늦게 접속·놓친 패킷 보완)
        try { broadcastPlayerParts(server, p) } catch (eCast) {}
      }
      var inWater = false
      try { inWater = !!hook.isInWater() } catch (e2) {}
      if (!inWater) continue
      if (!st.notified) {
        st.notified = true
        var hp = blockPosOfHook(hook)
        var ctx = contextOfAt(levelOf(p), hp, p)
        st.water = ctx.water
        st.biome = ctx.biome
        if (ctx.water) {
          actionBar(p, '§b🎣 찌가 물에 떴습니다... §7입질을 기다려 보세요' + (ctx.rain ? ' §8(비 보너스)' : ''))
        } else {
          st.bad = true
          st.badSince = now
          actionBar(p, '§c바다나 강에서만 낚시할 수 있어요')
        }
      }
      if (st.bad && now - st.badSince > 900) {
        // 수역이 아닌 곳에 찌가 떴으면 안내 뒤 자동 회수 (discard → FishingHook.remove → player.fishing = null)
        try { hook.discard() } catch (e4) {}
        try { delete hookSeen[key] } catch (e5) {}
      }
      // 2026-12-29 형락님 "물고기 입질와서 물었는데 안당겨도 미끼 사라지게해" → "입질와서 달려오고있는동안은 아니다"
      //   · 실제 입질 = DATA_BITING(biting) 플래그가 true 가 되는 순간(찌가 들어가 물림). 접근 단계(timeUntilHooked>0, biting=false)에서는 차감 X.
      //   · 이 상승 순간에 미끼 1개를 바로 소모한다 — 이후 안 당기고 놓쳐도(바닐라가 입질을 리셋해도) 이미 소모된 상태.
      //   · 놓치면(바닐라가 biting=false 로 되돌리면) 다음 입질 때 다시 소모한다. 낚아챈 뒤 미니게임 시작(startMinigame)에서는 biteConsumed 로 중복 차감을 막는다.
      if (!st.bad) {
        var hookedNow = hookBiting(hook)
        if (hookedNow && !st.hooked) {
          st.hooked = true
          if (st.water) {
            try {
              var bfB = findBaitSlot(p)
              if (bfB && bfB.bait) {
                if (consumeFoundBait(p, bfB)) {
                  st.biteConsumed = true
                  st.baitBase = String(bfB.bait.base || '')
                  st.biteAt = now
                  actionBar(p, '§e🎣 입질! 미끼 1개 소모 — 우클릭으로 낚아채세요')
                }
              }
            } catch (eBite) { logOnce('bite_bait', eBite) }
          }
        } else if (!hookedNow && st.hooked) {
          // 놓친 입질 — 바닐라가 찌를 다시 뜨게 하면 다음 입질 때 미끼를 또 소모한다
          st.hooked = false
          st.biteConsumed = false
          st.baitBase = ''
        }
      }
    }
    for (var k in hookSeen) {
      if (!Object.prototype.hasOwnProperty.call(hookSeen, k)) continue
      if (!aliveKeys[k]) { try { delete hookSeen[k] } catch (e6) {} }
    }
  }
  //   parts: F.resolveParts(equipMap) — 바늘 등급 가중·대어 치우침 반영, bait: 미끼 정의 또는 null
  function rollFishFor(p, ctx, rod, bait, rain, parts) {
    var luck = luckLevelOf(p)
    var hookEff = (parts && parts.hook && parts.hook.effects) ? parts.hook.effects : null
    var gm = F.combineGradeMult(bait ? bait.effects.gradeMult : null, hookEff ? hookEff.gradeMult : null)
    var grade = F.pickGrade(Math.random(), luck, rain, gm)
    var fish = null
    var tries = 0
    while (!fish && tries < 8) {
      fish = F.pickFish(grade.id, ctx, Math.random())
      if (!fish) {
        // 이 물 종류에 그 등급 어종이 없으면(예: 바다에 전설 황금잉어만 있는 경우 등) 한 단계 낮춰 다시 뽑는다
        grade = F.pickGrade(Math.random() * 0.999, 0, rain, gm)
        fish = F.pickFish(grade.id, ctx, Math.random())
      }
      tries++
    }
    if (!fish) {
      // 2026-12-29 시간·날씨 완전 차단 뒤 빈 조합 폴백 — 지금 ctx(수역·시간·날씨)에 실제로 맞는 어종을 최우선으로 고른다.
      //   (예: 강 · 맑음 · 전설 — 전설 강 어종은 비 오는 강 전용 '황금 잉어' 뿐이라 전설 풀이 빈다 → 다른 등급/맞는 어종으로)
      for (var fi = 0; fi < F.FISH.length; fi++) {
        var ff = F.FISH[fi]
        if (F.habitatWeight(ff.habitat, ctx) > 0) {
          fish = ff
          var fg = F.gradeOf(ff.grade)
          if (fg) grade = fg
          break
        }
      }
    }
    if (!fish) {
      fish = F.FISH[0]
    }
    return { grade: grade, fish: fish }
  }

  // ── 바닐라 낚싯대 + 커스텀 10종(FishingRodItem) 공통: 입질 중 우클릭으로 낚아챌 때 발화 ──
  function onFished(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) { p = null }
    if (!p) { try { p = event.player } catch (e1) { p = null } }
    if (!p) return
    var key = uuidOf(p)
    if (!key) return
    var drops = null
    try { drops = event.getDrops() } catch (e2) { drops = null }
    var clearDrops = function () {
      try { if (drops && typeof drops.clear === 'function') drops.clear() } catch (e4) {}
      try { event.setCanceled(true) } catch (e5) {}
    }
    if (sessions[key]) { clearDrops(); return }

    // 2026-12-26 형락님 — 기본 낚싯대(minecraft:fishing_rod)는 가로채지 않는다: 드랍 취소·미니게임·미끼 소모 없이
    //   바닐라 낚시 그대로(기본 마크 물고기·쓰레기·보물). 커스텀 낚싯대(Lv.1~10)만 우리 53종 미니게임을 연다.
    migratePlayerRods(p)   // 2026-12-28 — 1.5.66 의 fish_rod_lv 6~10 낚싯대는 레벨에 맞는 신규 아이템으로 먼저 승계
    var rod = rodOfPlayer(p)
    if (!rod) return

    // ── 찌 위치(hook.blockPosition()) 기준 바이옴·비 판정 — 서 있는 곳이 아니라 찌가 떨어진 곳 ──
    var hook = null
    try { hook = event.getHookEntity() } catch (eH) { hook = null }
    var hpos = blockPosOfHook(hook)
    var lv = levelOf(p)
    var pp = null
    try { if (p && typeof p.blockPosition === 'function') pp = p.blockPosition() } catch (ePP) {}
    var ctx = contextOfAt(lv, hpos || pp, p)
    if (!ctx.water) {
      clearDrops()
      actionBar(p, '§c바다나 강에서만 낚시할 수 있어요')
      return
    }
    clearDrops()
    // 내구도 무제한 — 커스텀 낚싯대 10종은 내구도를 소모하지 않는다(raks_mobs RaksFishingRodItem · 구버전 내구도 차감 호출 제거, 2026-12-26).

    var parts = F.resolveParts(partsEquipMapOf(p))
    var found = findBaitSlot(p)
    var bait = found ? found.bait : null
    // 2026-12-29 — 입질 순간(bite) 이미 미끼를 1개 소모한 상태를 hookSeen 에서 읽는다 (중복 차감 0회)
    var biteConsumed = false
    var biteBaitBase = ''
    try {
      var hsF = hookSeen[uuidOf(p)]
      if (hsF && hsF.biteConsumed) { biteConsumed = true; biteBaitBase = String(hsF.baitBase || '') }
    } catch (eHs) {}
    // 마지막 미끼가 입질 때 소모돼 슬롯이 비었어도, 그 입질에 쓴 미끼 보정은 유지한다
    if (!bait && biteConsumed && biteBaitBase) {
      var bbF = null
      try { bbF = F.baitByBase(biteBaitBase) } catch (eBb) { bbF = null }
      if (bbF) bait = bbF
    }
    // rod = 위에서 확인한 커스텀 낚싯대(레벨 1~10) — 자기 단계 보정 · parts(찌·릴·줄·바늘) 합산
    var pick = rollFishFor(p, ctx, rod, bait, ctx.rain, parts)
    // C-2 (2026-12-29) — 미끼 차감: 입질 때 이미 소모(biteConsumed)했으면 여기서 다시 차감하지 않는다.
    var baitLeft = bait ? baitCountOf(p, bait.base) : 0
    var server = serverOf(p)
    // ── 찌(waterline)의 실제 월드 좌표 — 입질·물보라 파티클을 이 지점(hookPos)에 뿌린다(플레이어 위치 아님) ──
    var hx = NaN, hy = NaN, hz = NaN
    if (hook) {
      try { hx = Number(hook.getX()) } catch (eHX) {}
      try { hy = Number(hook.getY()) } catch (eHY) {}
      try { hz = Number(hook.getZ()) } catch (eHZ) {}
    }
    if (!(isFinite(hx) && isFinite(hy) && isFinite(hz)) && hpos) {
      try { hx = Number(hpos.getX()) + 0.5; hy = Number(hpos.getY()) + 0.25; hz = Number(hpos.getZ()) + 0.5 } catch (eHP) {}
    }
    var hposData = (isFinite(hx) && isFinite(hy) && isFinite(hz)) ? { x: hx, y: hy, z: hz } : null
    startMinigame(p, server, pick.fish, pick.grade, {
      rod: rod, bait: bait, baitLeft: baitLeft, parts: parts,
      baitConsumed: biteConsumed,
      hookPos: hposData, hookWater: ctx.water, hookBiome: ctx.biome
    })
    // 찌는 이미 회수됨(player.fishing = null) → 낚싯대 모델은 자동으로 대기 모델(rod_<key>.json)로 돌아간다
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

  // ── 서버 틱: 미니게임 안전 종료 · 장력 적분 · 찌(FishingHook) 감시 · 대회 자동 마감 ──
  // 40틱(2초)마다 온라인 플레이어의 옛 파츠 v1/낚싯대 세이브를 정리한다(접속 직후 · UI 안 열어도 반영).
  var migTickN = 0
  function migrateTick(server) {
    migTickN++
    if (migTickN % 40 !== 0) return
    var players = onlinePlayers(server)
    if (!players) return
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p) continue
      try { migratePartsV1(p) } catch (e1) {}
      try { refundPartsV3(p) } catch (e1b) {}
      try { migratePlayerRods(p) } catch (e2) {}
    }
  }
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
      // (L-1) 예전의 죽은 left_water 검사는 제거 — 물 종류는 onFished 에서 이미 확인했고 세션엔 지/바다만 들어온다.
      if (now > s.expiresAt) { finishFail(server, p, s, 'timeout'); continue }
      var res = stepSession(s, now)
      if (res === 'win') { finishSuccess(server, p, s); continue }
      if (res === 'lose') { finishFail(server, p, s, 'escaped'); continue }
      if (res === 'timeout') { finishFail(server, p, s, 'timeout'); continue }
      if (s.pendingLineSave) { s.pendingLineSave = false; sendFeedback(p, s, 'linesave') }
      if (now - s.lastStateAt >= F.TENSION.stateIntervalMs) sendState(p, s)
    }
  }
  try {
    ServerEvents.tick(function (event) {
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (!server) return
        safetyTick(server)
        hookWatchTick(server)
        contestTick(server)
        migrateTick(server)
      })
    })
  } catch (eTick) { logOnce('tick_reg', eTick) }
  try {
    ServerEvents.loaded(function (event) {
      safe('loaded', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (server) ensureTitleDefs(server)
      })
    })
  } catch (eLoaded) { logOnce('loaded_reg', eLoaded) }
  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        var p = event.player
        if (!p) return
        // 2026-12-28 — 파츠 v1(1.5.66) 1회 환불 후 초기화 · 옛 낚싯대(fish_rod_lv 6~10)를 신규 10종 아이템으로 승계
        try { migratePartsV1(p) } catch (eMP0) {}
        try { refundPartsV3(p) } catch (eMP1) {}
        try { migratePlayerRods(p) } catch (eMR0) {}
        deliverPendingPrizes(serverOf(p), p)
        // 도감을 이미 다 채웠는데 완성 보상 기록이 없으면 지금이라도 준다
        var rec = loadRecords(p)
        if (discoveredCount(rec) >= F.FISH.length && !isCompleted(p)) completeCodex(serverOf(p), p)
        // 2026-12-29 — 내 장착 파츠를 전체에 알리고, 온라인 모두의 파츠를 나에게도 보낸다(타 플레이어 찌·줄·바늘 외형 동기화)
        try { broadcastPlayerParts(serverOf(p), p) } catch (ePP0) {}
        try { sendAllPlayerPartsTo(serverOf(p), p) } catch (ePP1) {}
      })
    })
  } catch (eLogin) { logOnce('login_reg', eLogin) }
  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout_parts', function () {
        var p = event.player
        if (!p) return
        broadcastPlayerPartsRemove(serverOf(p), uuidOf(p))
      })
    })
  } catch (eLogout) { logOnce('logout_reg', eLogout) }

  // ══════════════════════════════════════════════════════════════
  // 9) OP 낚시대회 (30분 · 무게/크기 · 즉시 마감 · 1~3등 보상)
  // ══════════════════════════════════════════════════════════════
  function loadContest(server) {
    var txt = ''
    try { if (server && server.persistentData) txt = String(server.persistentData.getString(CONTEST_KEY) || '') } catch (e1) { txt = '' }
    if (!txt) return null
    try {
      var d = JSON.parse(txt)
      if (d && typeof d === 'object' && d.active) return d
    } catch (e2) {}
    return null
  }
  function saveContest(server, c) {
    try {
      server.persistentData.putString(CONTEST_KEY, c ? JSON.stringify(c) : '')
      return true
    } catch (e1) { return false }
  }
  //   2026-12-26 — /낚시대회 4모드: weight(총합 무게) · size(단일 최대 크기) · grade(최고 등급) · score(등급 점수 합산)
  function contestSorted(c) {
    var arr = []
    var k
    if (!c || !c.entries) return arr
    for (k in c.entries) {
      if (!Object.prototype.hasOwnProperty.call(c.entries, k)) continue
      var e = c.entries[k]
      arr.push({
        key: k, name: e.name, value: Number(e.value) || 0, count: Number(e.count) || 0, fishName: e.fishName || '',
        grade: e.grade || '', gRank: Number(e.gRank) || 0,
        size: Number(e.size) || 0, weight: Number(e.weight) || 0,
        bestSize: Number(e.bestSize) || 0, bestWeight: Number(e.bestWeight) || 0
      })
    }
    var mode = c.mode || 'weight'
    if (mode === 'grade') {
      // 최고 등급 → 크기 → 무게 → 마리수 → 이름순 (결정적)
      arr.sort(function (a, b) {
        if (b.gRank !== a.gRank) return b.gRank - a.gRank
        if (b.bestSize !== a.bestSize) return b.bestSize - a.bestSize
        if (b.bestWeight !== a.bestWeight) return b.bestWeight - a.bestWeight
        if (b.count !== a.count) return b.count - a.count
        return String(a.name) < String(b.name) ? -1 : (String(a.name) > String(b.name) ? 1 : 0)
      })
    } else {
      // 무게 · 크기 · 점수 — 값 내림차순 → 마리수 → 이름순 (결정적)
      arr.sort(function (a, b) {
        if (b.value !== a.value) return b.value - a.value
        if (b.count !== a.count) return b.count - a.count
        return String(a.name) < String(b.name) ? -1 : (String(a.name) > String(b.name) ? 1 : 0)
      })
    }
    return arr
  }
  //   e = 항목({ value, grade, bestSize, size, weight }) — 값 표시 문자열
  function contestValueText(c, e) {
    var mode = c ? c.mode : 'weight'
    var it = e || {}
    var v = Number(it.value) || 0
    if (mode === 'size') return F.fmt1(v) + ' cm'
    if (mode === 'score') return String(Math.round(v)) + '점'
    if (mode === 'grade') {
      var g = F.gradeOf(String(it.grade || ''))
      var cm = Number(it.bestSize) || Number(it.size) || 0
      return (g ? g.name : '-') + ' ' + F.fmt1(cm) + 'cm'
    }
    return F.fmt2(v) + ' kg'
  }
  // ── 낚시대회 실시간 현황판 HUD (2026-12-26) ─────────────────────────
  //   대회가 진행 중일 때만 1초마다 모든 온라인 플레이어에게 보낸다. 끝나면 active:0 을 보내 숨긴다.
  //   rows: '순위|닉네임|값(무게/크기)|물고기이름|마리수' 를 \n 으로 이은 TOP 5 · myRank/myText/myCount = 내 순위(5위 밖이면 클라가 하단 1줄 표시)
  var contestHudLastAt = 0
  function contestHudPayload(c, p) {
    var now = Date.now()
    var arr = contestSorted(c)
    var rows = []
    for (var i = 0; i < arr.length && i < 5; i++) {
      var e = arr[i]
      var nm = String(e.name || '').replace(/[|\n\r]/g, ' ')
      var fn = String(e.fishName || '').replace(/[|\n\r]/g, ' ')
      rows.push((i + 1) + '|' + nm + '|' + contestValueText(c, e) + '|' + fn + '|' + (Number(e.count) || 0))
    }
    var myKey = p ? uuidOf(p) : ''
    var myRank = 0
    var myEntry = null
    var myCount = 0
    for (var j = 0; j < arr.length; j++) {
      if (arr[j].key === myKey) { myRank = j + 1; myEntry = arr[j]; myCount = arr[j].count; break }
    }
    return {
      active: 1,
      mode: String(c.mode || 'weight'),
      label: String(F.FISHING.contestModes[c.mode] || c.mode),
      remainMs: Math.max(0, Math.round(Number(c.endsAt) - now)),
      rows: rows.join('\n'),
      total: arr.length,
      myRank: myRank,
      myCount: myCount,
      myText: myRank > 0 ? contestValueText(c, myEntry) : ''
    }
  }
  function sendContestHud(p, c) {
    if (!p || !c) return false
    try { p.sendData(CH_CONTEST_HUD, contestHudPayload(c, p)); return true } catch (e1) { return false }
  }
  function sendContestHudAll(server, c) {
    if (!server || !c) return 0
    var all = onlinePlayers(server)
    for (var i = 0; i < all.length; i++) sendContestHud(all[i], c)
    return all.length
  }
  function hideContestHud(server) {
    if (!server) return
    var all = onlinePlayers(server)
    for (var i = 0; i < all.length; i++) {
      try { all[i].sendData(CH_CONTEST_HUD, { active: 0 }) } catch (e1) {}
    }
  }
  function startContest(server, mode, byName) {
    var existing = loadContest(server)
    if (existing) return { ok: false, msg: '이미 낚시대회가 진행 중입니다. (/낚시대회 현황 · /낚시대회 종료)' }
    var now = Date.now()
    var c = {
      active: true,
      mode: mode,
      startedAt: now,
      endsAt: now + F.FISHING.contestMs,
      entries: {},
      startedBy: byName || ''
    }
    saveContest(server, c)
    var label = F.FISHING.contestModes[mode] || mode
    broadcast(server, '§6🎣 [낚시대회] §f' + label + ' 대회 시작! §730분 동안 바다·강에서 잡은 물고기로 겨룹니다. §8(모드: 무게·크기·등급·점수 · /낚시대회 현황 · /낚시대회 종료)')
    contestHudLastAt = now
    sendContestHudAll(server, c)
    return { ok: true, contest: c }
  }
  //   4모드 집계 — weight: 총합 무게 · size: 단일 최대 크기 · grade: 최고 등급 1마리(등급→크기→무게→마리수)
  //               · score: 등급 점수 합산 (common 1 · uncommon 3 · rare 10 · legendary 30 · mythic 100)
  function contestOnCatch(server, p, fish, roll) {
    var c = loadContest(server)
    if (!c) return
    var now = Date.now()
    if (now > c.endsAt) return
    var key = uuidOf(p)
    if (!key) return
    var mode = c.mode || 'weight'
    var e = c.entries[key] || { name: nameOf(p), value: 0, count: 0, fishName: '', grade: '', gRank: 0, size: 0, weight: 0, bestSize: 0, bestWeight: 0 }
    e.name = nameOf(p)
    e.count = (Number(e.count) || 0) + 1
    var gid = String(fish.grade || 'common')
    var gRank = Number(F.FISHING.contestGradeRank[gid])
    if (!isFinite(gRank)) gRank = 0
    var cm = F.round1(roll.sizeCm)
    var kg = F.round2(roll.weightKg)
    if (cm > (Number(e.size) || 0)) e.size = cm
    if (kg > (Number(e.weight) || 0)) e.weight = kg
    if (mode === 'size') {
      if (cm > (Number(e.value) || 0)) { e.value = cm; e.fishName = fish.name; e.grade = gid; e.gRank = gRank }
    } else if (mode === 'grade') {
      // 최고 등급 1마리 기준 — 등급이 높으면 교체, 같으면 크기 큰 쪽, 같으면 무게 큰 쪽
      var better = false
      if (gRank > (Number(e.gRank) || 0)) better = true
      else if (gRank === (Number(e.gRank) || 0)) {
        if (cm > (Number(e.bestSize) || 0) + 0.0001) better = true
        else if (Math.abs(cm - (Number(e.bestSize) || 0)) <= 0.0001 && kg > (Number(e.bestWeight) || 0) + 0.0001) better = true
      }
      if (better) {
        e.gRank = gRank; e.grade = gid; e.bestSize = cm; e.bestWeight = kg; e.fishName = fish.name; e.value = gRank
      }
    } else if (mode === 'score') {
      var sc = Number(F.FISHING.contestScore[gid])
      if (!isFinite(sc)) sc = 0
      e.value = (Number(e.value) || 0) + sc
      if (gRank >= (Number(e.gRank) || 0)) { e.gRank = gRank; e.grade = gid }
    } else {
      e.value = F.round2((Number(e.value) || 0) + kg)
    }
    c.entries[key] = e
    saveContest(server, c)
    // 기록이 갱신되면 현황판을 바로 다시 보낸다
    sendContestHudAll(server, c)
  }
  function contestStatusLines(server, c) {
    var now = Date.now()
    var lines = []
    var label = F.FISHING.contestModes[c.mode] || c.mode
    lines.push('§6🎣 [낚시대회] §f' + label + ' §7— 남은 시간 §e' + F.fmtTime(c.endsAt - now))
    var arr = contestSorted(c)
    if (!arr.length) { lines.push('§7아직 기록이 없습니다.'); return lines }
    for (var i = 0; i < arr.length && i < 5; i++) {
      var medal = i === 0 ? '§6🥇' : (i === 1 ? '§7🥈' : (i === 2 ? '§c🥉' : '§8 ' + (i + 1) + '위'))
      var extra = ''
      if (c.mode === 'grade') extra = ' §8(' + contestValueText(c, arr[i]) + (arr[i].fishName ? ' · ' + arr[i].fishName : '') + ')'
      else if (c.mode === 'size' && arr[i].fishName) extra = ' §8(' + arr[i].fishName + ')'
      lines.push(' ' + medal + ' §f' + arr[i].name + ' §7— §b' + contestValueText(c, arr[i]) + ' §8· ' + arr[i].count + '마리' + extra)
    }
    return lines
  }
  function addPendingPrize(server, uuid, name, money, golden) {
    var txt = ''
    try { txt = String(server.persistentData.getString(CONTEST_PENDING_KEY) || '') } catch (e1) { txt = '' }
    var arr = []
    if (txt) { try { arr = JSON.parse(txt) || [] } catch (e2) { arr = [] } }
    arr.push({ uuid: uuid, name: name, money: money, golden: golden })
    try { server.persistentData.putString(CONTEST_PENDING_KEY, JSON.stringify(arr)) } catch (e3) {}
  }
  function deliverPendingPrizes(server, p) {
    if (!server || !p) return 0
    var txt = ''
    try { txt = String(server.persistentData.getString(CONTEST_PENDING_KEY) || '') } catch (e1) { txt = '' }
    if (!txt) return 0
    var arr = []
    try { arr = JSON.parse(txt) || [] } catch (e2) { return 0 }
    var my = uuidOf(p)
    var keep = []
    var paidCount = 0
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i]
      if (!it) continue
      if (String(it.uuid) !== my) { keep.push(it); continue }
      var paid = depositMoney(p, Number(it.money) || 0)
      var given = 0
      if (Number(it.golden) > 0) given = giveItemId(p, 'kubejs:bait_golden', Number(it.golden))
      paidCount++
      try { p.tell(Text.of('§6🏆 [낚시대회] §f보상 지급! §e' + F.comma(paid) + '원' + (given > 0 ? ' §7+ §6황금 떡밥 ' + given + '개' : ''))) } catch (e4) {}
    }
    if (paidCount > 0) {
      try { server.persistentData.putString(CONTEST_PENDING_KEY, JSON.stringify(keep)) } catch (e5) {}
    }
    return paidCount
  }
  function finishContest(server, auto) {
    var c = loadContest(server)
    if (!c) return { ok: false, lines: ['§7진행 중인 낚시대회가 없습니다.'] }
    var now = Date.now()
    c.active = false
    c.endedAt = now
    saveContest(server, null)
    hideContestHud(server)
    var arr = contestSorted(c)
    var label = F.FISHING.contestModes[c.mode] || c.mode
    var lines = []
    lines.push('§6🏆 [낚시대회] ' + label + ' 대회 ' + (auto ? '마감 (30분 경과)' : '종료') + '!')
    if (!arr.length) {
      lines.push('§7참가 기록이 없어 보상 없이 마감되었습니다.')
      for (var li0 = 0; li0 < lines.length; li0++) broadcast(server, lines[li0])
      return { ok: true, lines: lines, winners: [] }
    }
    var winners = []
    var totalMs = Math.max(1, now - Number(c.startedAt || now))
    var mins = Math.floor(totalMs / 60000)
    var secs = Math.floor((totalMs % 60000) / 1000)
    lines.push('§7진행 시간 ' + mins + '분 ' + secs + '초 · 참가 ' + arr.length + '명')
    for (var i = 0; i < arr.length && i < 5; i++) {
      var rank = i + 1
      var row = ' ' + rank + '위 §f' + arr[i].name + ' §7— §b' + contestValueText(c, arr[i]) + ' §8(' + arr[i].count + '마리)'
      if (c.mode === 'grade') row += ' §8· ' + (arr[i].fishName || '') + ' ' + F.fmt2(arr[i].bestWeight) + 'kg'
      else if (c.mode === 'size' && arr[i].fishName) row += ' §8· ' + arr[i].fishName
      if (rank <= 3) {
        var prize = F.FISHING.contestRankPrize[rank - 1]
        winners.push({ rank: rank, uuid: arr[i].key, name: arr[i].name, value: arr[i].value, money: prize.money, golden: prize.golden })
        var online = findPlayer(server, arr[i].key)
        if (online) {
          var paid = depositMoney(online, prize.money)
          var given = prize.golden > 0 ? giveItemId(online, 'kubejs:bait_golden', prize.golden) : 0
          try { online.tell(Text.of('§6🏆 [낚시대회] §f' + rank + '위 보상! §e' + F.comma(paid) + '원' + (given > 0 ? ' §7+ §6황금 떡밥 ' + given + '개' : ''))) } catch (e1) {}
          row += ' §e+ ' + F.comma(prize.money) + '원' + (prize.golden > 0 ? '·황금 떡밥 ' + prize.golden + '개' : '')
        } else {
          addPendingPrize(server, arr[i].key, arr[i].name, prize.money, prize.golden)
          row += ' §8(오프라인 — 다음 접속 때 지급)'
        }
      }
      lines.push(row)
    }
    // 채팅은 줄 단위로 보낸다 (한 줄에 \n 을 넣으면 일부 클라이언트에서 줄바꿈되지 않음)
    for (var li = 0; li < lines.length; li++) broadcast(server, lines[li])
    return { ok: true, lines: lines, winners: winners }
  }
  function contestTick(server) {
    if (!server) return
    var c = loadContest(server)
    if (!c) return
    var cnow = Date.now()
    if (cnow >= Number(c.endsAt)) { finishContest(server, true); return }
    // 실시간 현황판 — 1초마다 모든 온라인 플레이어에게 (남은 시간·TOP 5·내 순위)
    if (cnow - contestHudLastAt >= 1000) {
      contestHudLastAt = cnow
      sendContestHudAll(server, c)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 10) 판매 · 도감 · 상점 · 낚시대회 명령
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
    var st = mainHandOf(p)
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
  //   채팅 도감 — 서버 최고 기록(cb)까지 한 줄씩
  function showGuide(p) {
    var rec = loadRecords(p)
    var wrec = loadWorldRecords(serverOf(p))
    var disc = discoveredCount(rec)
    try { p.tell(Text.of('§b🎣 물고기도감 §7— 발견 §f' + disc + '§7/' + F.FISH.length + '종 §8(/낚시도감 UI 로 보기)')) } catch (e1) {}
    var gids = ['common', 'uncommon', 'rare', 'legendary', 'mythic']
    for (var gi = 0; gi < gids.length; gi++) {
      var g = F.gradeOf(gids[gi])
      if (!g) continue
      try { p.tell(Text.of(g.color + '§l[' + g.name + ']')) } catch (e2) {}
      var list = F.fishListForGrade(g.id)
      for (var i = 0; i < list.length; i++) {
        var fish = list[i]
        var r = rec[fish.base]
        var w = wrec[fish.base]
        var wTxt = (w && w.holderName) ? ' §6🏆 ' + F.fmt1(w.cm) + 'cm ' + w.holderName : ''
        var line
        if (r) {
          line = ' §f' + F.itemName(fish, r.bestTier) + ' §7— 최고 §f' + F.fmt1(r.size) + ' cm §7/ §f' + F.fmt2(r.weight) + ' kg §8· ' + r.count + '마리' + wTxt
        } else {
          line = ' §8' + fish.name + ' — 미발견 §7(' + (F.HABITAT_LABEL[fish.habitat] || '강 · 바다') + ')' + wTxt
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
  function srcIsOp(ctx) {
    try { if (ctx && ctx.source && typeof ctx.source.hasPermission === 'function') return !!ctx.source.hasPermission(2) } catch (e1) {}
    var p = playerOfCtx(ctx)
    try { if (p && typeof p.hasPermission === 'function') return !!p.hasPermission(2) } catch (e2) {}
    return false
  }
  function cmdContestStart(ctx, mode) {
    var p = playerOfCtx(ctx)
    var server = p ? serverOf(p) : null
    if (!server) return 0
    if (!srcIsOp(ctx)) { try { p.tell(Text.of('§c[낚시대회] OP 전용 명령어입니다.')) } catch (e0) {}; return 0 }
    var res = startContest(server, mode, p ? nameOf(p) : '')
    if (!res.ok) { try { p.tell(Text.of('§c[낚시대회] ' + res.msg)) } catch (e1) {} }
    return res.ok ? 1 : 0
  }
  function cmdContestStatus(ctx) {
    var p = playerOfCtx(ctx)
    if (!p) return 0
    var server = serverOf(p)
    var c = loadContest(server)
    if (!c) { try { p.tell(Text.of('§7[낚시대회] 진행 중인 대회가 없습니다. §8(OP: /낚시대회 시작 무게 | 크기 | 등급 | 점수)')) } catch (e0) {}; return 0 }
    var lines = contestStatusLines(server, c)
    for (var i = 0; i < lines.length; i++) {
      try { p.tell(Text.of(lines[i])) } catch (e1) {}
    }
    return 1
  }
  function cmdContestStop(ctx) {
    var p = playerOfCtx(ctx)
    if (!p) return 0
    if (!srcIsOp(ctx)) { try { p.tell(Text.of('§c[낚시대회] OP 전용 명령어입니다.')) } catch (e0) {}; return 0 }
    var res = finishContest(serverOf(p), false)
    if (!res.ok) { try { p.tell(Text.of(res.lines[0])) } catch (e1) {}; return 0 }
    return 1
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
          showGuide(p)
          try { p.sendData(CH_CODEX_OPEN, { tab: 'codex' }) } catch (eG) {}
          return 1
        })
        event.register(guideRoot)
        var shopRoot = C.literal('낚시상점').executes(function (ctx) {
          var p = playerOfCtx(ctx)
          if (!p) return 0
          try { p.sendData(CH_SHOP_OPEN, { tab: 'shop' }) } catch (eS) {}
          return 1
        })
        event.register(shopRoot)
        var opReq = function (source) { try { return source.hasPermission(2) } catch (e0) { return false } }
        var contestRoot = C.literal('낚시대회')
          .executes(function (ctx) {
            var p = playerOfCtx(ctx)
            if (!p) return 0
            try { p.tell(Text.of('§6🎣 [낚시대회] §f사용법: §e/낚시대회 시작 무게 | 크기 | 등급 | 점수 §7· §e/낚시대회 현황 §7· §e/낚시대회 종료')) } catch (e1) {}
            return 1
          })
          .then(C.literal('시작').requires(opReq)
            .then(C.literal('무게').executes(function (ctx) { return cmdContestStart(ctx, 'weight') }))
            .then(C.literal('크기').executes(function (ctx) { return cmdContestStart(ctx, 'size') }))
            .then(C.literal('등급').executes(function (ctx) { return cmdContestStart(ctx, 'grade') }))
            .then(C.literal('점수').executes(function (ctx) { return cmdContestStart(ctx, 'score') })))
          .then(C.literal('현황').executes(function (ctx) { return cmdContestStatus(ctx) }))
          .then(C.literal('종료').requires(opReq).executes(function (ctx) { return cmdContestStop(ctx) }))
        event.register(contestRoot)
      } catch (eReg) { logOnce('cmd_reg', eReg) }
    })
  } catch (eCmd) { logOnce('cmd', eCmd) }

  // ══════════════════════════════════════════════════════════════
  // 11) 물고기 판매 화면 — 목록·개별 판매·전체 판매 (서버 검증)
  // ══════════════════════════════════════════════════════════════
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
    try { bal = walletBalance(p) } catch (e0) { bal = -1 }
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
      try { st.setCount(0) } catch (e2) {}
    }
    playSound(p, 'minecraft:entity.experience_orb.pickup', 0.20, 1.2)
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

  // ══════════════════════════════════════════════════════════════
  // 12) 낚시 상점 — 미끼 5종 · 낚싯대 Lv.1 1종 구매 (Lv.2~10 강화는 커스텀 탭 · 서버 권위)
  // ══════════════════════════════════════════════════════════════
  function encodeShopRods(p) {
    var own = ownedRodLevels(p)
    var parts = []
    for (var i = 0; i < F.RODS.length; i++) {
      var r = F.RODS[i]
      parts.push(String(r.level) + '|' + String(own[r.level] || 0))
    }
    return parts.join(';')
  }
  function encodeShopBaits(p) {
    var parts = []
    for (var i = 0; i < F.BAITS.length; i++) {
      var b = F.BAITS[i]
      parts.push(String(b.base) + '|' + String(baitCountOf(p, b.base)))
    }
    return parts.join(';')
  }
  function sendShopState(p, msg, msgKind) {
    if (!p || typeof p.sendData !== 'function') return
    var bal = -1
    try { bal = walletBalance(p) } catch (e0) { bal = -1 }
    try {
      p.sendData(CH_SHOP_STATE, {
        balance: bal,
        rods: encodeShopRods(p),
        baits: encodeShopBaits(p),
        msg: msg ? String(msg) : '',
        msgKind: msgKind ? String(msgKind) : ''
      })
    } catch (e1) { logOnce('shop_state', e1) }
  }
  var shopBusy = {}
  function shopRateOk(p) {
    var key = uuidOf(p)
    var now = Date.now()
    if (shopBusy[key] && now - shopBusy[key] < 250) return false
    shopBusy[key] = now
    return true
  }
  function shopBuy(p, baseRaw, qtyRaw) {
    if (!p) return 0
    if (!shopRateOk(p)) { sendShopState(p, '', ''); return 0 }
    var base = String(baseRaw || '')
    var bait = F.baitByBase(base)
    if (bait) {
      var qty = Math.floor(Number(qtyRaw))
      if (!isFinite(qty) || qty < 1) qty = 1
      if (qty > 10) qty = 10
      var cost = bait.price * qty
      var wd = withdrawMoney(p, cost)
      if (!wd.ok) {
        sendShopState(p, '잔액이 부족해요. (' + F.comma(cost) + '원 필요 · 보유 ' + F.comma(Math.max(0, walletBalance(p))) + '원)', 'err')
        return 0
      }
      var given = giveItemId(p, bait.id, qty)
      if (given < qty) {
        // 인벤이 꽉 차 못 준 만큼 돌려준다
        depositMoney(p, bait.price * (qty - given))
      }
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.20, 1.3)
      var msg = bait.name + ' ' + given + '개 구매 완료! -' + F.comma(bait.price * given) + '원 (보유 ' + baitCountOf(p, bait.base) + '개)'
      try { p.tell(Text.of('§a[낚시상점] §f' + msg)) } catch (e1) {}
      sendShopState(p, msg, 'ok')
      return 1
    }
    var rod = F.rodByLevel(0)
    var rid = F.normId(base)
    var rodDef = F.ROD_BY_ID[rid] || null
    if (rodDef) {
      // Lv.1 나무 낚싯대 1종만 상점에서 직접 구매(5,000원). Lv.2~10 은 [낚싯대 커스텀 › 강화]에서 원(돈)으로만.
      if (rodDef.level !== 1) {
        sendShopState(p, 'Lv.2~10 낚싯대는 [낚싯대 커스텀 › 강화] 탭에서 원(돈)으로 강화해 만들 수 있어요.', 'err')
        return 0
      }
      var own = ownedRodLevels(p)
      if (own[1] > 0) {
        sendShopState(p, '이미 Lv.1 ' + rodDef.name + '을 보유하고 있어요. 강화는 [낚싯대 커스텀 › 강화] 탭에서 해요.', 'err'); return 0
      }
      var costR = rodDef.price
      var wdR = withdrawMoney(p, costR)
      if (!wdR.ok) {
        sendShopState(p, '잔액이 부족해요. (' + F.comma(costR) + '원 필요 · 보유 ' + F.comma(Math.max(0, walletBalance(p))) + '원)', 'err')
        return 0
      }
      var givenR = giveItemId(p, rodDef.id, 1)
      if (givenR < 1) {
        depositMoney(p, costR)
        sendShopState(p, '인벤토리에 빈 칸이 없어 구매를 취소했어요.', 'err')
        return 0
      }
      var msgR = 'Lv.1 ' + rodDef.name + ' 구매 완료! -' + F.comma(costR) + '원'
      try { p.tell(Text.of('§a[낚시상점] §f' + msgR)) } catch (e2) {}
      sendShopState(p, msgR, 'ok')
      return 1
    }
    sendShopState(p, '알 수 없는 상품이에요.', 'err')
    return 0
  }
  // 구버전 패킷(fishing:shop_upgrade) 호환 — 이제 업그레이드는 [낚싯대 커스텀 › 강화] 탭에서 한다.
  function shopUpgrade(p, toRaw) {
    if (!p) return 0
    if (!shopRateOk(p)) { sendShopState(p, '', ''); return 0 }
    sendShopState(p, '낚싯대 업그레이드는 [낚싯대 커스텀 › 강화] 탭으로 옮겨졌어요. (Lv.1~10 · 실패 시 레벨 유지 · 하락·파괴 없음)', 'err')
    return 0
  }
  try {
    NetworkEvents.dataReceived(CH_SHOP_REQ, function (event) {
      safe('shop_req', function () {
        var p = event.player
        if (!p) return
        sendShopState(p, '', '')
      })
    })
    NetworkEvents.dataReceived(CH_SHOP_BUY, function (event) {
      safe('shop_buy', function () {
        var p = event.player
        if (!p) return
        shopBuy(p, nbtStr(event.data, 'id', ''), nbtNum(event.data, 'qty', 1))
      })
    })
    NetworkEvents.dataReceived(CH_SHOP_UPGRADE, function (event) {
      safe('shop_upgrade', function () {
        var p = event.player
        if (!p) return
        shopUpgrade(p, nbtNum(event.data, 'to', 0))
      })
    })
  } catch (eShopNet) { logOnce('shop_net', eShopNet) }

  // ══════════════════════════════════════════════════════════════
  // 12-2) 낚싯대 커스텀 탭(4탭 허브 3번째) — 서브탭 6개: [강화][찌][릴][낚싯줄][바늘][미끼] (2026-12-28)
  //     fishing:rod_request  → fishing:rod_state
  //     fishing:rod_equip    { bait }        — 미끼 장착/교체/해제
  //     fishing:rod_enhance  {}              — 낚싯대 강화(Lv.1~10 · 원(돈)만 · 성공/유지만 · 250ms 레이트리밋)
  //     fishing:part_buy     { id }          — 파츠 구매(원 차감)
  //     fishing:part_equip   { id }          — 파츠 장착
  //   rod_state: { equip, balance, rods, baits, rodLv, rodBase, rodName, nextLv, nextBase, nextName, nextCost, nextSucc, nextStay,
  //                partsOwned, partsEquip, stBox, stCharge, stDecay, stBite, stBig, stLine, msg, msgKind }
  // ══════════════════════════════════════════════════════════════
  function rodStatePayload(p) {
    try { migratePartsV1(p) } catch (eMP) {}
    try { migratePlayerRods(p) } catch (eMR) {}
    var bal = -1
    try { bal = walletBalance(p) } catch (e0) { bal = -1 }
    var eq = loadEquip(p)
    var parts = loadParts(p)
    var res = F.resolveParts(parts.equip)
    var best = findBestRodSlot(p)
    var curDef = best ? best.def : null
    // 종합 스탯 카드 — 장착 5종(낚싯대 + 찌 + 릴 + 낚싯줄 + 바늘) 합산 · 미끼 제외
    var mods = F.modsOf(curDef || F.DEFAULT_ROD, null, res)
    var nextDef = curDef ? F.rodByLevel(curDef.level + 1) : null
    var odds = curDef ? F.enhanceOdds(curDef.level) : null
    return {
      equip: eq.bait || '',
      balance: bal,
      rods: encodeShopRods(p),
      baits: encodeShopBaits(p),
      rodLv: curDef ? curDef.level : 0,
      rodBase: curDef ? curDef.base : '',
      rodName: curDef ? curDef.name : '',
      nextLv: nextDef ? nextDef.level : 0,
      nextBase: nextDef ? nextDef.base : '',
      nextName: nextDef ? nextDef.name : '',
      nextCost: odds ? Number(odds.cost) : 0,
      nextSucc: odds ? Number(odds.succ) : 0,
      nextStay: odds ? Number(odds.stay) : 0,
      partsOwned: encodePartsOwned(parts),
      partsEquip: encodePartsEquip(parts),
      stBox: F.round3(mods.boxMult),
      stCharge: F.round3(mods.chargeMult),
      stDecay: F.round3(mods.decayMult),
      stBite: F.round3(mods.biteMult),
      stBig: F.round3(mods.sizeBias),
      stLine: Number(mods.lineSave || 0),
      msg: '',
      msgKind: ''
    }
  }
  function sendRodState(p, msg, msgKind) {
    if (!p || typeof p.sendData !== 'function') return
    try {
      var d = rodStatePayload(p)
      d.msg = msg ? String(msg) : ''
      d.msgKind = msgKind ? String(msgKind) : ''
      p.sendData(CH_ROD_STATE, d)
    } catch (e1) { logOnce('rod_state', e1) }
  }
  function rodEquip(p, baseRaw) {
    if (!p) return 0
    var base = String(baseRaw === undefined || baseRaw === null ? '' : baseRaw)
    if (base) {
      var b = F.baitByBase(base)
      if (!b) { sendRodState(p, '알 수 없는 미끼예요.', 'err'); return 0 }
      if (baitCountOf(p, b.base) <= 0) { sendRodState(p, b.name + '가 없어요. 낚시 상점에서 먼저 구매해 주세요.', 'err'); return 0 }
      saveEquip(p, { bait: b.base })
      playSound(p, 'minecraft:entity.experience_orb.pickup', 0.20, 1.15)
      var msg = b.name + ' 장착 완료! 다음 입질부터 이 미끼를 우선 사용해요.'
      try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e1) {}
      sendRodState(p, msg, 'ok')
      return 1
    }
    saveEquip(p, { bait: '' })
    playSound(p, 'minecraft:ui.button.click', 0.20, 0.9)
    var msg2 = '미끼 장착을 해제했습니다.'
    try { p.tell(Text.of('§a[낚시] §f' + msg2)) } catch (e2) {}
    sendRodState(p, msg2, 'ok')
    return 1
  }
  var rodBusy = {}
  function rodRateOk(p) {
    var key = uuidOf(p)
    var now = Date.now()
    if (rodBusy[key] && now - rodBusy[key] < ENHANCE_COOLDOWN_MS) return false
    rodBusy[key] = now
    if (Object.keys(rodBusy).length > MAX_TAPS_SAVE) {
      for (var k in rodBusy) { if (now - rodBusy[k] > 60000) delete rodBusy[k] }
    }
    return true
  }
  // ── 낚싯대 강화(Lv.1~10) — 원(돈)만 · 성공/유지만 · 하락·파괴 0% ──
  function rodEnhance(p) {
    if (!p) return 0
    if (!rodRateOk(p)) { sendRodState(p, '', ''); return 0 }
    var best = findBestRodSlot(p)
    if (!best) {
      sendRodState(p, '강화할 낚싯대가 없어요. 낚시 상점에서 Lv.1 나무 낚싯대를 먼저 구매해 주세요.', 'err')
      return 0
    }
    var cur = best.def
    var odds = F.enhanceOdds(cur.level)
    if (!odds) {
      sendRodState(p, '이미 최고 단계(Lv.10 ★각성)예요.', 'err')
      return 0
    }
    var cost = Number(odds.cost)
    var wd = withdrawMoney(p, cost)
    if (!wd.ok) {
      sendRodState(p, '잔액이 부족해요. (' + F.comma(cost) + '원 필요 · 보유 ' + F.comma(Math.max(0, walletBalance(p))) + '원)', 'err')
      return 0
    }
    var roll = Math.floor(Math.random() * 100)
    var outcome = F.enhanceRoll(cur.level, roll)
    if (outcome === 'success') {
      var next = F.rodByLevel(cur.level + 1)
      var ok = applyRodLevelAt(p, best.slot, cur, next)
      if (!ok) {
        depositMoney(p, cost)
        sendRodState(p, '낚싯대를 교체하지 못해 비용을 돌려드렸어요. 잠시 후 다시 시도해 주세요.', 'err')
        return 0
      }
      playSound(p, 'minecraft:entity.player.levelup', 0.25, 1.35)
      var msg = '강화 성공! ' + cur.name + ' → ' + next.name + ' (-' + F.comma(cost) + '원)'
      try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e1) {}
      sendRodState(p, msg, 'ok')
      return 1
    }
    // 유지 — 레벨·낚싯대 그대로 (하락·파괴 없음)
    playSound(p, 'minecraft:block.anvil.land', 0.25, 1.2)
    var msgS = '강화 유지 — ' + cur.name + ' 그대로예요. (-' + F.comma(cost) + '원)'
    try { p.tell(Text.of('§7[낚시] §f' + msgS)) } catch (e2) {}
    sendRodState(p, msgS, 'stay')
    return 2
  }
  // ── 파츠 구매/장착 ──
  function partBuy(p, baseRaw) {
    if (!p) return 0
    if (!rodRateOk(p)) { sendRodState(p, '', ''); return 0 }
    var part = F.partOf(String(baseRaw || ''))
    if (!part) { sendRodState(p, '알 수 없는 파츠예요.', 'err'); return 0 }
    var parts = loadParts(p)
    if (parts.owned[part.base] || Number(part.price) <= 0) { sendRodState(p, '이미 보유한 파츠예요.', 'err'); return 0 }
    var price = Number(part.price)
    var wd = withdrawMoney(p, price)
    if (!wd.ok) {
      sendRodState(p, '잔액이 부족해요. (' + F.comma(price) + '원 필요 · 보유 ' + F.comma(Math.max(0, walletBalance(p))) + '원)', 'err')
      return 0
    }
    parts.owned[part.base] = true
    if (!saveParts(p, parts)) {
      depositMoney(p, price)
      sendRodState(p, '파츠를 저장하지 못해 비용을 돌려드렸어요.', 'err')
      return 0
    }
    var msg = F.KIND_LABEL[part.kind] + ' ' + part.name + ' 구매 완료! -' + F.comma(price) + '원'
    try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e1) {}
    sendRodState(p, msg, 'ok')
    return 1
  }
  function partEquip(p, baseRaw) {
    if (!p) return 0
    if (!rodRateOk(p)) { sendRodState(p, '', ''); return 0 }
    var part = F.partOf(String(baseRaw || ''))
    if (!part) { sendRodState(p, '알 수 없는 파츠예요.', 'err'); return 0 }
    var parts = loadParts(p)
    if (!parts.owned[part.base] && Number(part.price) > 0) {
      sendRodState(p, '아직 보유하지 않은 파츠예요. 먼저 구매해 주세요.', 'err'); return 0
    }
    parts.equip[part.kind] = part.base
    saveParts(p, parts)
    playSound(p, 'minecraft:entity.experience_orb.pickup', 0.20, 1.15)
    var msg = F.KIND_LABEL[part.kind] + ' ' + part.name + ' 장착 완료!'
    try { p.tell(Text.of('§a[낚시] §f' + msg)) } catch (e1) {}
    // 2026-12-29 — 파츠 교체를 전체에 알린다(다른 플레이어 화면의 내 찌·줄·바늘 즉시 갱신)
    try { broadcastPlayerParts(serverOf(p), p) } catch (ePB) {}
    sendRodState(p, msg, 'ok')
    return 1
  }
  try {
    NetworkEvents.dataReceived(CH_ROD_REQUEST, function (event) {
      safe('rod_req', function () {
        var p = event.player
        if (!p) return
        sendRodState(p, '', '')
        // 2026-12-29 — 낚시 UI 열 때도 내 장착 파츠를 전체에 재동기화(접속 직후 브로드캐스트를 놓친 경우 보완)
        try { broadcastPlayerParts(serverOf(p), p) } catch (ePB2) {}
      })
    })
    NetworkEvents.dataReceived(CH_ROD_EQUIP, function (event) {
      safe('rod_equip', function () {
        var p = event.player
        if (!p) return
        rodEquip(p, nbtStr(event.data, 'bait', ''))
      })
    })
    NetworkEvents.dataReceived(CH_ROD_ENHANCE, function (event) {
      safe('rod_enhance', function () {
        var p = event.player
        if (!p) return
        rodEnhance(p)
      })
    })
    NetworkEvents.dataReceived(CH_PART_BUY, function (event) {
      safe('part_buy', function () {
        var p = event.player
        if (!p) return
        partBuy(p, nbtStr(event.data, 'id', ''))
      })
    })
    NetworkEvents.dataReceived(CH_PART_EQUIP, function (event) {
      safe('part_equip', function () {
        var p = event.player
        if (!p) return
        partEquip(p, nbtStr(event.data, 'id', ''))
      })
    })
  } catch (eRodNet) { logOnce('rod_net', eRodNet) }

  // ══════════════════════════════════════════════════════════════
  // 13) 낚시 도감 화면 상태 (53종 · 내 최고 기록 · 서버 최고 cm 보유자)
  // ══════════════════════════════════════════════════════════════
  function encodeCodexRows(p) {
    var rec = loadRecords(p)
    var wrec = loadWorldRecords(serverOf(p))
    var lines = []
    for (var i = 0; i < F.FISH.length; i++) {
      var f = F.FISH[i]
      var r = rec[f.base]
      var w = wrec[f.base]
      var holder = (w && w.holderName) ? String(w.holderName).replace(/\|/g, '/').replace(/\n/g, ' ') : ''
      lines.push(f.base + '|' + (r ? '1' : '0') + '|' + (r ? Math.floor(Number(r.count) || 0) : 0) + '|' +
        (r ? F.round1(Number(r.size) || 0) : 0) + '|' + (r ? F.round2(Number(r.weight) || 0) : 0) + '|' +
        (r && r.bestTier ? String(r.bestTier) : 'normal') + '|' +
        (w ? F.round1(Number(w.cm) || 0) : 0) + '|' + holder)
    }
    return lines.join('\n')
  }
  function sendCodexState(p, msg) {
    if (!p || typeof p.sendData !== 'function') return
    var rec = loadRecords(p)
    var disc = discoveredCount(rec)
    try {
      p.sendData(CH_CODEX_STATE, {
        rows: encodeCodexRows(p),
        discovered: disc,
        total: F.FISH.length,
        completed: isCompleted(p) ? 1 : 0,
        title: F.FISHING.completeTitle,
        rewardMoney: F.FISHING.completeMoney,
        rewardBait: F.FISHING.completeGoldenBait,
        msg: msg ? String(msg) : ''
      })
    } catch (e1) { logOnce('codex_state', e1) }
  }
  try {
    NetworkEvents.dataReceived(CH_CODEX_REQ, function (event) {
      safe('codex_req', function () {
        var p = event.player
        if (!p) return
        sendCodexState(p, '')
      })
    })
  } catch (eCodexNet) { logOnce('codex_net', eCodexNet) }

  // QA·다른 서버 스크립트와 값 공유 없이 닫힌 상태를 유지한다.
  try {
    console.info(TAG + '서버 v2 준비 완료 — 물고기 ' + F.FISH.length + '종 · 미끼 ' + F.BAITS.length + ' · 낚싯대 ' + F.RODS.length +
      ' · 세션 ' + sessionCount() + ' · /물고기판매 · /물고기도감 · /낚시상점 · /낚시대회')
  } catch (eI) {}
})()
