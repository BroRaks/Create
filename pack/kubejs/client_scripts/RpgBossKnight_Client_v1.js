// kubejs/client_scripts/RpgBossKnight_Client_v1.js
// ⚔️ 강철 기사(mowziesmobs:ferrous_wroughtnaut) 원작 Mowzie 보스바 숨김 — 우리 보스바(rrpg_knight:boss)만 표시 (2026-12-30)
//
//   · Mowzie's Mobs 1.8.2 는 EntityWroughtnaut 에 자체 보스바(빨강 · 이름 '강철 기사')를 띄운다.
//     서버 RpgBossKnight_Server_v1.js 가 띄우는 KubeJS 보스바는 '강철 기사  Lv.20' (white · notched_10) 이라
//     이름이 정확히 '강철 기사' 인 원작 보스바만 취소한다('Lv.' 가 붙은 우리 보스바는 통과).
//   · 공허의 꽃(RpgBossVoid_Client_v1.js)의 BOMD 보스바 숨김과 같은 방식 — CustomizeGuiOverlayEvent$BossEventProgress.
(function () {
  'use strict'

  var TAG = '[강철기사클라]'
  var EVT_BOSSBAR = 'net.neoforged.neoforge.client.event.CustomizeGuiOverlayEvent$BossEventProgress'

  function hideMowzieBossBar(event) {
    try {
      if (!event) return
      var be = null
      try { be = event.getBossEvent() } catch (e0) { be = null }
      if (!be) return
      var nm = ''
      try { nm = String(be.getName().getString()) } catch (e1) { try { nm = String(be.getName()) } catch (e2) { nm = '' } }
      if (!nm) return
      // 원작 보스바 이름 = 엔티티 커스텀 이름 '강철 기사' (한글 언어 기본 이름은 '강철의 기사' · 영어 'Ferrous Wroughtnaut')
      if (nm !== '강철 기사' && nm !== '강철의 기사' && nm !== 'Ferrous Wroughtnaut') return
      event.setCanceled(true)
    } catch (eC) {
      try { console.error(TAG + ' bossbar 오류: ' + eC) } catch (eL) {}
    }
  }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent(EVT_BOSSBAR, hideMowzieBossBar)
    }
  } catch (eReg) {
    try { console.error(TAG + ' BossEventProgress 등록 실패: ' + eReg) } catch (eL2) {}
  }
})()
