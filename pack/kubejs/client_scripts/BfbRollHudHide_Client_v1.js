// kubejs/client_scripts/BfbRollHudHide_Client_v1.js
// 🙈 Block Factory's Bosses 구르기 HUD(초록 `>>` 아이콘 + 숫자) 숨김 — 클라이언트
//    (2026-12-29 형락님 "이거 구르기 아이콘 제거" · 사진: 핫바 오른쪽 초록 `>> 2`)
//
// ── 원인 — pack/mods/block_factorys_bosses-2.1.2-neo-1.21.1.jar 바이트코드로 확인 ──
//   · 핫바 오른쪽 초록 `>>` 와 그 옆 숫자(2)는 Block Factory's Bosses(Bosses'Rise) 의 구르기(Dodge Roll) HUD 다.
//       · 아이콘 텍스처 assets/block_factorys_bosses/textures/gui/roll/dash_green.png (18×18) = 초록 `>>`
//       · net.unusual.block_factorys_bosses.event.ClientEvents.renderGUI(RenderGuiEvent$Pre)
//           → 첫 줄에서 ClientConfiguration.ROLL_GUI.get() 이 false 면 즉시 return (아이콘·숫자 모두 0픽셀)
//           → true 면 ClientEvents.renderGUIManaged(GuiGraphics) 가 dash_*.png (18×18) + RollAttachment.rollCount() 숫자를 그린다
//       · 모드 client 설정 항목: [Rolling] "Will there be a GUI element displaying current roll count" (기본 true)
//     · 숫자는 아이콘 텍스처가 아니라 같은 함수에서 font.drawString 으로 그리므로, 텍스처만 투명하게 하면 숫자가 남는다.
//       ROLL_GUI 를 false 로 꺼야 아이콘·숫자가 한 번에 둘 다 안 그려진다.
//
// ── 왜 config 파일을 팩에 넣지 않고 스크립트로 하나 ──
//   · client 설정 파일(config/block_factorys_bosses-client.toml)은 팩 패처의 보존 대상(config/*-client.toml)이라
//     이미 이 모드를 한 번 실행한 기존 유저 PC에는 팩 파일이 덮어써지지 않는다(모드 기본값 true 로 계속 보임).
//   · 그래서 유저 설정 파일은 건드리지 않고, 켜져 있는 동안 ROLL_GUI 값만 false 로 고정한다.
//     NeoForge 21.1 ModConfigSpec$ConfigValue.set(T) 은 로드된 설정과 캐시 값만 바꾸고 파일 저장은 하지 않는다(save() 를 따로 불러야 저장).
//
// ── 범위 ──
//   · HUD 표시만 끈다. 구르기 동작·충전(RollAttachment)·키·서버 차단(BfbDodgeBlock_Server_v1.js)은 그대로.
//   · 설정 스펙이 아직 로드되기 전이면 set() 이 예외를 던지므로, 접속(loggedIn)과 매 틱 다시 확인해 false 로 맞춘다.
//   · 이미 false 면 20틱(1초)에 한 번만 확인한다.
//
// ── Rhino 주의 ─────────────────────────────────────────────────
//   IIFE 안 var 만 · 화살표 함수/템플릿 없음. 모드 클래스가 없는 환경(정적 로드 스모크)에서는 조용히 넘어간다.
(function () {
  var TAG = '[BfbRollHudHide] '

  var ClientConfigCls = null
  try { ClientConfigCls = Java.loadClass('net.unusual.block_factorys_bosses.configuration.ClientConfiguration') } catch (e0) { ClientConfigCls = null }
  if (!ClientConfigCls) {
    console.warn(TAG + 'ClientConfiguration 클래스를 찾지 못해 구르기 HUD 숨김을 건너뜁니다.')
    return
  }

  var applied = false
  var warnLogged = false
  var ticks = 0

  function warnOnce(msg, err) {
    if (warnLogged) return
    warnLogged = true
    try { console.warn(TAG + msg + (err ? ' — ' + err : '')) } catch (e) {}
  }

  function rollGuiConfig() {
    var cv = null
    try { cv = ClientConfigCls.ROLL_GUI } catch (e1) { cv = null }
    return cv
  }

  function isFalse(v) {
    if (v === false) return true
    var s = ''
    try { s = String(v) } catch (e) { s = '' }
    return s === 'false'
  }

  function enforceRollGuiOff() {
    var cv = rollGuiConfig()
    if (!cv) { warnOnce('ROLL_GUI 설정 항목을 찾지 못했습니다.'); return false }
    var cur = null
    try { cur = cv.get() } catch (e2) { cur = null }
    if (isFalse(cur)) {
      if (!applied) {
        applied = true
        try { console.info(TAG + '구르기 HUD 아이콘·숫자 숨김 유지 (ROLL_GUI=false)') } catch (eL) {}
      }
      return true
    }
    try {
      cv.set(false)
    } catch (e3) {
      warnOnce('ROLL_GUI=false 적용 실패(설정 로드 전이면 다음 틱에 다시 시도)', e3)
      return false
    }
    var after = null
    try { after = cv.get() } catch (e4) { after = null }
    if (isFalse(after)) {
      if (!applied) {
        applied = true
        try { console.info(TAG + '구르기 HUD 아이콘·숫자 숨김 적용: ROLL_GUI ' + String(cur) + '→false') } catch (eL2) {}
      }
      return true
    }
    return false
  }

  try { enforceRollGuiOff() } catch (eInit) {}

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function () {
        try { enforceRollGuiOff() } catch (eLi) {}
      })
    }
  } catch (eRegL) {}

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && ClientEvents.tick) {
      ClientEvents.tick(function () {
        ticks++
        if (applied && (ticks % 20) !== 0) return
        try { enforceRollGuiOff() } catch (eT) {}
      })
    }
  } catch (eRegT) {}
})()
