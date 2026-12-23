// kubejs/server_scripts/RpgPotionQuick_Server_v1.js
// 🧪 RRPG 전용 물약 퀵슬롯 서버 — 키 1 = HP 포션 · 키 2 = MP 포션 (v1 · 2026-12-22)
//
//   필요: startup_scripts/RpgPotion_Shared_v1.js (P.CH_QUICK · P.CH_HUD · P.QUICK_SLOTS)
//         server_scripts/RpgPotion_Server_v1.js (P.srv.quickUse — 우클릭과 같은 applyPotion 공유)
//   받는 곳: client_scripts/RpgPotionQuick_Client_v1.js
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 클라가 RRPG 차원(kubejs:rrpg)에서 화면이 닫혀 있을 때만 키 1/2 를 가로채
//     'rpg:potion_quick' { slot: 1|2 } 를 보낸다. 생활 월드에서는 보내지도, 키를 가로채지도 않는다.
//   · 서버는 다시 한 번 검증한다 — RRPG 차원 · 슬롯 1/2 · 같은 플레이어 중복 패킷(250ms) 차단.
//   · 실제 사용은 RpgPotion_Server_v1.js 가 우클릭과 함께 쓰는 P.srv.quickUse(p, 'heal'|'mana') 를
//     그대로 부른다 — 회복량 · 쿨타임(종류 공용 12/15/20초) · 쿨타임 키 · 사운드·파티클이 우클릭과 같다.
//     (인벤토리의 체력/마나 물약을 하급 → 중급 → 상급 순으로 찾아 1개 소모)
//   · 쿨타임 HUD 동기화 — 쿨타임 종료 시각/차원이 바뀐 플레이어에게만 'rpg:potion_hud' 를 보낸다.
//     { hRem, hCd, mRem, mCd, inRrpg }  (남은 ms · 총 쿨타임 ms)
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
  if (!P) {
    try { console.error('[RPG물약퀵] startup_scripts/RpgPotion_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var TAG = '[RPG물약퀵]'
  var DIM = P.DIM || 'kubejs:rrpg'
  var CH_QUICK = P.CH_QUICK || 'rpg:potion_quick'
  var CH_HUD = P.CH_HUD || 'rpg:potion_hud'
  var DEDUPE_MS = 250

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }
  function nbtInt(data, key) {
    if (!data) return 0
    try {
      if (typeof data.getInt === 'function') return Math.floor(Number(data.getInt(key)) || 0)
    } catch (e0) {}
    try { return Math.floor(Number(data[key]) || 0) } catch (e1) {}
    return 0
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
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
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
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
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }

  // ── 중복 패킷 차단 ────────────────────────────────────────────────
  var LAST_USE = {}
  function acceptOnce(p, slot) {
    var uid = uuidStr(p) || 'p'
    var key = uid + '|' + slot
    var now = Date.now()
    if (LAST_USE[key] && now - LAST_USE[key] < DEDUPE_MS) return false
    LAST_USE[key] = now
    return true
  }

  function onQuickRequest(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var data = null
    try { data = event.data } catch (e1) { return }
    if (!data) return
    var slot = Math.floor(num(nbtInt(data, 'slot'), 0))
    var qs = P.quickSlot(slot)
    if (!qs) return
    if (entityDimId(p) !== DIM) return   // 생활 월드 — 무동작 (클라도 보내지 않지만 이중 가드)
    if (!acceptOnce(p, slot)) return
    var b = P.srv || null
    if (!b || typeof b.quickUse !== 'function') {
      warnOnce('bridge', 'RpgPotion_Server_v1.js 의 P.srv.quickUse 가 없습니다 (서버 재시작 필요)')
      return
    }
    try { b.quickUse(p, qs.cat) } catch (eUse) { warnOnce('use_' + slot, eUse) }
  }

  try {
    NetworkEvents.dataReceived(CH_QUICK, function (event) {
      try { onQuickRequest(event) } catch (e) { warnOnce('recv', e) }
    })
  } catch (eReg) { console.error(TAG + ' ' + CH_QUICK + ' 등록 실패: ' + eReg) }

  // ── 쿨타임 HUD 동기화 ────────────────────────────────────────────
  var LAST_SIG = {}
  function stateOf(p, now) {
    var b = P.srv || null
    var st = null
    if (b && typeof b.cooldownState === 'function') {
      try { st = b.cooldownState(p, now) } catch (e0) { st = null }
    }
    if (!st) st = { healRem: 0, healCd: 0, healEnd: 0, manaRem: 0, manaCd: 0, manaEnd: 0 }
    st.inRrpg = entityDimId(p) === DIM ? 1 : 0
    // 생활 월드에서는 HUD 에 쿨타임을 보여 주지 않는다 (쿨타임 자체는 RRPG 쪽에서 계속 흐른다)
    if (!st.inRrpg) { st.healRem = 0; st.healCd = 0; st.healEnd = 0; st.manaRem = 0; st.manaCd = 0; st.manaEnd = 0 }
    return st
  }
  function pushPlayer(p, now) {
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p)
    if (!uid) return
    var st = stateOf(p, now)
    // 서명은 "변할 때만 바뀌는 값"(쿨타임 종료 시각)만 쓴다 — 남은 ms 는 매번 달라지므로 넣지 않는다
    var endH = Math.round(num(st.healEnd, 0))
    var endM = Math.round(num(st.manaEnd, 0))
    var sig = st.inRrpg + '|' + endH + '|' + st.healCd + '|' + endM + '|' + st.manaCd
    if (LAST_SIG[uid] === sig) return
    LAST_SIG[uid] = sig
    try {
      if (typeof p.sendData === 'function') {
        p.sendData(CH_HUD, { hRem: st.healRem, hCd: st.healCd, mRem: st.manaRem, mCd: st.manaCd, inRrpg: st.inRrpg })
      }
    } catch (eSend) { warnOnce('send', eSend) }
  }
  function invalidate(p) {
    var uid = uuidStr(p)
    if (uid) delete LAST_SIG[uid]
  }

  var tickN = 0
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        tickN++
        if (tickN % 10 !== 0) return
        try {
          var server = null
          try { server = event.server } catch (e0) { server = null }
          var now = Date.now()
          var players = playersOf(server)
          var i
          for (i = 0; i < players.length; i++) pushPlayer(players[i], now)
          if (tickN % 600 === 0) {
            for (var k in LAST_USE) {
              if (now - LAST_USE[k] > 10000) delete LAST_USE[k]
            }
          }
        } catch (eTick) { warnOnce('tick', eTick) }
      })
    }
  } catch (eRegTick) { warnOnce('tickReg', eRegTick) }

  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.loggedIn === 'function') {
      PlayerEvents.loggedIn(function (event) {
        try {
          var p = event.player
          invalidate(p)
          pushPlayer(p, Date.now())
        } catch (eL) { warnOnce('login', eL) }
      })
    }
  } catch (eRegLogin) {}

  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.respawned === 'function') {
      PlayerEvents.respawned(function (event) {
        try {
          var p = event.player || event.entity
          invalidate(p)
          pushPlayer(p, Date.now())
        } catch (eR) { warnOnce('respawn', eR) }
      })
    }
  } catch (eRegRespawn) {}

  try {
    if (typeof PlayerEvents !== 'undefined' && PlayerEvents && typeof PlayerEvents.loggedOut === 'function') {
      PlayerEvents.loggedOut(function (event) { invalidate(event.player) })
    }
  } catch (eRegOut) {}

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', function (event) {
        try {
          var ent = null
          try { ent = event.getEntity() } catch (e0) {}
          if (!ent) { try { ent = event.entity } catch (e1) {} }
          invalidate(ent)
          pushPlayer(ent, Date.now())
        } catch (eD) { warnOnce('dim', eD) }
      })
    }
  } catch (eRegDim) {}

  console.info(TAG + ' 서버 v1 로드 완료 — 키 1 HP · 키 2 MP (RRPG 전용 · P.srv.quickUse 공유 · 쿨타임 HUD ' + CH_HUD + ')')
})()
