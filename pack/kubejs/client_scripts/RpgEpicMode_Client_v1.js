// kubejs/client_scripts/RpgEpicMode_Client_v1.js
// ⚔️ Epic Fight 모드 연동 — 클라이언트 (v1 · 2026-12-25)
//
// ── 무엇을 하나 ─────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 RpgHud 의 ` 핫바 모드(vanillaHotbarMode) 값을 읽어
//       일반 모드(핫바 열림 · vanillaHotbarMode = true)  → mining = 1 → 서버가 Epic Fight VANILLA(Mining) 로 전환
//       전투 모드(핫바 닫힘 · vanillaHotbarMode = false) → mining = 0 → 서버가 Epic Fight EPICFIGHT(Battle) 로 전환
//     이 바뀔 때마다(그리고 차원이 바뀔 때·접속 직후) rpg:epic_mode { mining: 0|1 } 를 서버로 보낸다.
//   · 5초마다 같은 값을 한 번 더 보내 안전하게 맞춘다(서버 RpgEpicMode_Server 가 차원·생존을 다시 검증).
//   · 생활 월드(overworld · nether · end 등)에서는 전투 모드를 쓸 수 없다 (2026-12-25 형락님 확정:
//     "Epic Fight 전투 모드는 모험월드에서만 작동하게해" · "생활월드에서는 못건들게").
//     - 서버 강제(RpgEpicMode_Server)에 더해 클라이언트에서도 LocalPlayerPatch 를 직접 VANILLA 로 되돌린다.
//       서버 동기화만으로는 접속 직후 시야가 전투 모드(다리쪽)로 남는 경우가 있어 이중으로 막는다.
//     - 전환 키(R)는 options/CombatAddonKeys 로 지정 안 함 + canSwitchPlayerMode=false 이고,
//       설령 켜져도 생활 월드에서는 매 틱 검사로 즉시 꺼지므로 토글이 동작하지 않는다.
//     - 생활 월드 진입 시 mining=1 패킷을 한 번 보내 서버 상태도 즉시 맞춘다.
//   · 서버가 모드를 강제하면 Epic Fight 자체 동기화 패킷(SPModifyPlayerData.SetPlayerMode)으로 캐릭터 모드가 바뀐다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/client.log → [RpgEpicMode-클라] 로 시작하는 줄
(function () {
  var TAG = '[RpgEpicMode-클라] '
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var CH = 'rpg:epic_mode'
  var RESEND_EVERY = 100   // 5초

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }

  var EFC = null
  try { EFC = Java.loadClass('yesman.epicfight.world.capabilities.EpicFightCapabilities') } catch (eEfc) { EFC = null }

  var tickN = 0
  var lastSent = ''
  var lastDim = ''
  var failTick = -1
  var errLogged = false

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
  function isRrpgDim(d) {
    return d === DIM || d === DIM_BOSS
  }
  function hotbarModeNow() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarMode === 'function') return !!RL.cli.vanillaHotbarMode()
    } catch (e1) {}
    return false
  }
  function sendMining(p, mining) {
    try {
      if (!p || typeof p.sendData !== 'function') return false
      p.sendData(CH, { mining: mining ? 1 : 0 })
      return true
    } catch (e1) { return false }
  }

  // 생활 월드: 클라이언트 패치를 직접 VANILLA(Mining)로 되돌린다.
  // 이미 VANILLA 면 아무것도 하지 않는다(toVanillaMode 자체도 no-op).
  function forceVanillaClient() {
    if (!EFC) return
    var patch = null
    try { patch = EFC.getCachedLocalPlayerPatch() } catch (e1) { patch = null }
    if (!patch) return
    var epic = false
    try { epic = !!patch.isEpicFightMode() } catch (e2) { epic = false }
    if (!epic) return
    try {
      patch.toVanillaMode(true)
      console.info(TAG + '생활 월드 — 전투 모드 강제 해제(VANILLA)')
    } catch (e3) {
      if (!errLogged) { errLogged = true; console.error(TAG + '전투 모드 강제 해제 실패: ' + e3) }
    }
  }

  function onTick() {
    tickN++
    var p = null
    try { p = mc.player } catch (eP) { p = null }
    if (!p) { lastSent = ''; lastDim = ''; return }
    var dim = clientDimId()
    if (!isRrpgDim(dim)) {
      // 생활 월드: 전투 모드 강제 off + 토글 불가(켜져도 즉시 꺼짐)
      forceVanillaClient()
      if (dim !== lastDim) {
        // 진입 직후 서버 상태도 한 번 맞춘다
        sendMining(p, true)
        lastSent = ''
      }
      lastDim = dim
      return
    }
    lastDim = dim
    var mining = hotbarModeNow()
    var key = dim + '|' + (mining ? '1' : '0')
    var due = (tickN % RESEND_EVERY === 0)
    if (key === lastSent && !due) return
    if (failTick >= 0 && tickN - failTick < 20) return
    if (sendMining(p, mining)) {
      lastSent = key
      failTick = -1
    } else {
      failTick = tickN
      if (!errLogged) { errLogged = true; console.error(TAG + 'rpg:epic_mode 전송 실패') }
    }
  }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { try { onTick() } catch (eT) { if (!errLogged) { errLogged = true; console.error(TAG + 'tick 오류: ' + eT) } } })
    }
  } catch (eReg) {
    console.error(TAG + 'ClientEvents.tick 등록 실패: ' + eReg)
  }

  console.info(TAG + '로드 — RRPG ` 토글(일반/전투) → Epic Fight Mining/Battle 모드 동기화 신호')
})()
