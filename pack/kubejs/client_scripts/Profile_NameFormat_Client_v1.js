// kubejs/client_scripts/Profile_NameFormat_Client_v1.js
// 🏷️ 머리 위 이름표 · 체력바 제목에 프로필 닉네임(칭호 포함) 표시 — KubeJS 클라이언트 (v1 · 2026-12-29)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────────────────
//   · HealthBars 모드는 머리 위 제목으로 LivingEntity.getDisplayName() 을 그대로 그린다.
//       (HealthTracker$EntityDataCache.of → livingEntity.getDisplayName, 시야에 들어온 뒤 틱마다 갱신)
//   · NeoForge 1.21.1 의 Player.getDisplayName() 은 PlayerEvent.NameFormat 를 거쳐 표시명을 만드는데,
//     기본값이 게임 아이디(getName(), 예: MINSOOTV)라서 /프로필 에서 바꾼 닉네임([칭호] 닉네임 · 색 포함)이
//     머리 위에는 안 나온다.
//   · 그래서 클라이언트에서 NameFormat 이벤트를 잡아, 플레이어에게 커스텀 이름(getCustomName())이 있으면
//     그 Component 를 그대로 표시명으로 넘긴다 → 머리 위 체력바 제목(그리고 바닐라 이름표)이 [칭호] 닉네임.
//   · 프로필을 바꾸면 서버 Profile_Server 의 setCustomName 이 엔티티 데이터(DATA_CUSTOM_NAME)로 동기화되지만,
//     클라이언트 Player.displayname 캐시는 저절로 비워지지 않는다.
//       → 1초(20틱)마다 플레이어별 getCustomName() 문자열을 비교해 바뀌었으면 refreshDisplayName() 호출.
//         접속 직후 · 프로필 저장 직후에도 재접속 없이 캐시가 새로 만들어진다.
//   · getCustomName() 이 없거나 빈 문자열이면 아무 것도 하지 않는다(기본 표시명 유지).
//
// ── Rhino 규칙: var 만 · 화살표 함수/템플릿/let/const 금지 ──
(function () {
  'use strict'

  var logTag = '[머리위닉네임] '
  var EVENT_NAME = 'net.neoforged.neoforge.event.entity.player.PlayerEvent$NameFormat'
  var TICK_EVENT = 'net.neoforged.neoforge.client.event.ClientTickEvent$Pre'
  var CHECK_EVERY = 20
  var seen = {}          // 플레이어 UUID → 마지막으로 확인한 getCustomName() 문자열
  var ticks = 0
  var errLogged = false

  function logErr(label, e) {
    if (errLogged) return
    errLogged = true
    try { console.error(logTag + label + ': ' + e) } catch (eLog) { }
  }

  function customNameText(p) {
    try {
      var cn = p.getCustomName()
      if (!cn) return ''
      return String(cn.getString())
    } catch (e) { return '' }
  }

  // PlayerEvent$NameFormat — Player.getDisplayName() 이 표시명을 만들 때마다(캐시가 비었을 때) 불린다.
  function onNameFormat(event) {
    try {
      var p = event.getEntity()
      if (!p) return
      var cn = p.getCustomName()
      if (!cn) return
      var s = String(cn.getString())
      if (!s || s.length === 0) return
      event.setDisplayname(cn)
    } catch (e) { logErr('NameFormat 처리', e) }
  }

  // 20틱마다 — 커스텀 이름이 바뀐 플레이어의 displayname 캐시를 비운다.
  function refreshChanged() {
    var m = mc
    if (!m) return
    var lv = null
    try { lv = m.level } catch (e0) { lv = null }
    if (!lv) return
    var list = null
    try {
      if (typeof lv.players === 'function') list = lv.players()
      else list = lv.players
    } catch (e1) { list = null }
    if (!list) return
    var n = 0
    try {
      if (typeof list.size === 'function' && typeof list.get === 'function') n = Number(list.size())
      else if (list.length !== undefined) n = Number(list.length)
    } catch (e2) { return }
    for (var i = 0; i < n; i++) {
      var p = null
      try { p = typeof list.get === 'function' ? list.get(i) : list[i] } catch (e3) { p = null }
      if (!p) continue
      var key = ''
      try { key = String(p.getUUID()) } catch (e4) { key = '' }
      if (!key) continue
      var cur = customNameText(p)
      if (seen[key] === cur) continue
      seen[key] = cur
      try { p.refreshDisplayName() } catch (e5) { logErr('refreshDisplayName', e5) }
    }
  }

  function onClientTick(event) {
    ticks++
    if (ticks % CHECK_EVERY !== 0) return
    try { refreshChanged() } catch (e) { logErr('틱 갱신', e) }
  }

  try {
    NativeEvents.onEvent(EVENT_NAME, onNameFormat)
    console.info(logTag + '등록 완료 — 머리 위 이름표에 프로필 닉네임(칭호)을 표시합니다.')
  } catch (eReg) {
    console.error(logTag + 'NameFormat 등록 실패: ' + eReg)
  }
  try {
    NativeEvents.onEvent(TICK_EVENT, onClientTick)
  } catch (eRegTick) {
    console.error(logTag + 'ClientTickEvent 등록 실패: ' + eRegTick)
  }
})()
