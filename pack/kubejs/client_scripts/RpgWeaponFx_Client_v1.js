// kubejs/client_scripts/RpgWeaponFx_Client_v1.js
// ⚔️ RRPG 무기 평타 이펙트 — 클라이언트 (v1 · 2026-12-23)
//
// ── 왜 필요한가 ──────────────────────────────────────────────────
//   Better Combat 2.4.0 `MinecraftClientInject.pre_doAttack` 은 바닐라 `startAttack` 을 취소하고
//   자체 upswing 만 돌린다. 이 경로는 바닐라 `player.swing()`(= ServerboundSwingPacket)을 보내지
//   않고 `bettercombat:attack_animation` 패킷만 보내며, 서버 `ServerNetwork.handleAttackAnimation`
//   도 `ServerPlayer.swinging` / `swingTime` 을 세팅하지 않는다(바이트코드 확인).
//   → 서버 스크립트 `RpgWeaponFx_Server_v1.js` 가 `swinging` 변화로 감지하던
//     평타 스윙 아크·콤보 1→2→3→4·스윙음이 Better Combat 공격에서는 0% 발동하던 문제.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg)에서 클라이언트 틱마다 Better Combat 의 공격 상태
//   (`MinecraftClient_BetterCombat.getCurrentAttackHand()` — Minecraft 에 믹스인된 API)를 읽어,
//   새 공격(웅크림 없이 새로운 combo/애니메이션)이 시작되면 서버로 `rpg:weapon_fx` { act:'swing' }
//   를 보낸다. 서버는 `NetworkEvents.dataReceived('rpg:weapon_fx')` → 기존 `emitSwing` 경로를 탄다.
//   · Better Combat 이 없거나 API 가 없으면 아무 것도 하지 않는다 → 서버의 바닐라 `swinging` 폴백이 처리.
//   · 보내는 것은 90ms 디바운스 + 서버 180ms 쿨타임(SWING_CD_MS) 이중 가드 — 중복 발동 없음.
//   · 남용 방지: RRPG 차원·플레이어 존재·손에 무기일 때만. 서버도 차원/무기/쿨타임을 다시 검사.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · global 새 키 없음.
(function () {
  var CH = 'rpg:weapon_fx'
  var DIM = 'kubejs:rrpg'
  var TAG = '[RPG무기FX-클라] '
  var CLIENT_DEBOUNCE_MS = 90

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  function clientDimId() {
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var active = false      // 지난 틱에 Better Combat 공격(upswing/후속)이 진행 중이었나
  var lastKey = ''        // (왼손 여부 | combo current/total | animation) — 새 공격 판별 키
  var lastSentAt = 0
  var bcApiWarned = false
  var sentCount = 0

  function readHandKey(hand) {
    var off = false
    var cur = -1
    var tot = -1
    var anim = ''
    try { off = !!hand.isOffHand() } catch (e0) { off = false }
    try {
      var combo = hand.combo()
      if (combo) {
        try { cur = Number(combo.current()) } catch (e1) {}
        try { tot = Number(combo.total()) } catch (e2) {}
      }
    } catch (e3) {}
    try { anim = String(hand.attack().animation()) } catch (e4) { anim = '' }
    return (off ? '1' : '0') + '|' + cur + '/' + tot + '|' + anim
  }

  function onClientTick() {
    try {
      var pl = mc.player
      if (!pl) { active = false; lastKey = ''; return }
      var dim = clientDimId()
      if (!dim || dim.indexOf(DIM) < 0) { active = false; lastKey = ''; return }

      var getHand = null
      try { getHand = mc.getCurrentAttackHand } catch (eG) { getHand = null }
      if (typeof getHand !== 'function') {
        if (!bcApiWarned) {
          bcApiWarned = true
          try { console.info(TAG + 'Better Combat getCurrentAttackHand 가 없어 패킷 감지를 건너뜁니다(서버 swinging 폴백만 사용).') } catch (eI) {}
        }
        return
      }
      var hand = null
      try { hand = mc.getCurrentAttackHand() } catch (eH) { hand = null }
      if (!hand) { active = false; lastKey = ''; return }

      var key = ''
      try { key = readHandKey(hand) } catch (eK) { key = '' }
      var now = Date.now()
      var freshAttack = (!active) || (key !== lastKey)
      if (freshAttack) {
        if (now - lastSentAt >= CLIENT_DEBOUNCE_MS) {
          lastSentAt = now
          sentCount++
          try { if (typeof pl.sendData === 'function') pl.sendData(CH, { act: 'swing' }) } catch (eSend) { logOnce('send', eSend) }
        }
        lastKey = key
      }
      active = true
    } catch (e) { logOnce('tick', e) }
  }

  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { onClientTick() })
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { active = false; lastKey = ''; lastSentAt = 0 })
  } catch (eLogin) {}

  // 점검용 핸들 (파일 지역 변수 — global 에는 아무것도 쓰지 않는다: 클라 스크립트 global 새 키 금지)
  var API = {
    CH: CH,
    CLIENT_DEBOUNCE_MS: CLIENT_DEBOUNCE_MS,
    poll: function () { onClientTick() },
    reset: function () { active = false; lastKey = ''; lastSentAt = 0; sentCount = 0 },
    sentCount: function () { return sentCount },
    dimOf: function () { return clientDimId() }
  }

  console.info(TAG + '클라 v1 준비 완료 — Better Combat getCurrentAttackHand 감지 → ' + CH + ' (90ms 디바운스)')
})()
