// kubejs/client_scripts/RpgWeaponFx_Client_v1.js
// ⚔️ RRPG 무기 평타 이펙트 — 클라이언트 (v2 · 2026-12-24 · Better Combat 제거 후 바닐라 swing 감지)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 클라이언트 틱마다 바닐라 좌클릭 스윙
//   (player.swinging / swingTime 리셋)을 감지해 서버로 `rpg:weapon_fx` { act:'swing' } 를 보낸다.
//   서버(RpgWeaponFx_Server_v1.js)는 이 신호로 콤보 단계(1→2→3 · 쌍수 1→2→3→4)를 계산하고
//   rpg:combat_motion 패킷을 주변 플레이어에게 브로드캐스트해 3D 참격 이미지(RaksFx)와
//   raks_mobs 독자 무기 모션(CombatMotionClient)을 띄운다.
//   · 90ms 클라이언트 디바운스 + 서버 180ms 쿨타임(SWING_CD_MS) 이중 가드 — 중복 발동 없음.
//   · 바닐라 좌클릭은 ServerboundSwingPacket → 서버 swinging 도 세팅하므로 서버 틱 폴백도 같은 fireSwing 을 탄다.
//   · 생활 월드(overworld · nether · end)에서는 아무 것도 보내지 않는다.
//   · Better Combat / Combat Roll / Player Animation Lib 없이 바닐라 스윙만 사용한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · global 새 키 없음.
(function () {
  var CH = 'rpg:weapon_fx'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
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

  function isRrpgDim(dim) {
    return dim === DIM || dim === DIM_BOSS
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var wasSwinging = false
  var prevSwingTime = 0
  var lastSentAt = 0
  var sentCount = 0

  function onClientTick() {
    try {
      var pl = mc.player
      if (!pl) { wasSwinging = false; prevSwingTime = 0; return }
      var dim = clientDimId()
      if (!isRrpgDim(dim)) { wasSwinging = false; prevSwingTime = 0; return }

      var sw = false
      var stime = 0
      try { sw = !!pl.swinging } catch (eS) { sw = false }
      try { stime = Number(pl.swingTime) } catch (eT) { stime = 0 }
      if (!isFinite(stime)) stime = 0
      var fresh = false
      if (sw) {
        if (!wasSwinging) fresh = true
        else if (stime < prevSwingTime) fresh = true
      }
      wasSwinging = sw
      prevSwingTime = sw ? stime : 0
      if (!fresh) return

      var now = Date.now()
      if (now - lastSentAt < CLIENT_DEBOUNCE_MS) return
      lastSentAt = now
      sentCount++
      try { if (typeof pl.sendData === 'function') pl.sendData(CH, { act: 'swing' }) } catch (eSend) { logOnce('send', eSend) }
    } catch (e) { logOnce('tick', e) }
  }

  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { onClientTick() })
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { wasSwinging = false; prevSwingTime = 0; lastSentAt = 0 })
  } catch (eLogin) {}

  // 점검용 핸들 (파일 지역 변수 — global 에는 아무것도 쓰지 않는다: 클라 스크립트 global 새 키 금지)
  var API = {
    CH: CH,
    CLIENT_DEBOUNCE_MS: CLIENT_DEBOUNCE_MS,
    poll: function () { onClientTick() },
    reset: function () { wasSwinging = false; prevSwingTime = 0; lastSentAt = 0; sentCount = 0 },
    sentCount: function () { return sentCount },
    dimOf: function () { return clientDimId() },
    isRrpgDim: function (d) { return isRrpgDim(d) }
  }

  console.info(TAG + '클라 v2 준비 완료 — 바닐라 swing 감지 → ' + CH + ' (90ms 디바운스 · RRPG/보스 차원 전용)')
})()
