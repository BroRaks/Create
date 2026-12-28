// kubejs/client_scripts/BlockFactoryBossesJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 Bosses'Rise (Block Factory's Bosses) 아이템 전체를 숨긴다
  //   형락님 지시(2026-12-28): "Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해" +
  //     "Qliphoth Awakening / Aquamirae 넣고 잘막아줘" — 보스 모드 5종 한 세트 · 생활 월드 영향 0.
//   · 기존 CataclysmJeiHide_Client_v1.js · NaturalistJeiHide_Client_v1.js · HybridAquaticJeiHide_Client_v1.js ·
//     BomdJeiHide_Client_v1.js · IronsSpellbooksJeiHide_Client_v1.js · MowzieJeiHide_Client_v1.js 와 같은 방식 —
//     RecipeViewerEvents.removeEntries("item", ...) 에 KubeJS 재료 필터 "@block_factorys_bosses" 와 RegEx "/^block_factorys_bosses:/" 를 둘 다 건다.
//   · Bosses'Rise (Block Factory's Bosses) 은 아이템 키 64 · 블록 키 49 · 엔티티 키 41.
//     조합법은 서버 스크립트 BlockFactoryBossesRecipeBlock_Server_v1.js 가 지운다.
//     이 파일은 JEI 재료 목록(검색창 포함)에 남은 block_factorys_bosses:* 아이템을 지운다 — 모드 jar·아이템 자체는 건드리지 않는다.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[BlockFactoryBossesJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var FILTERS = ["@block_factorys_bosses", "/^block_factorys_bosses:/"]
  try {
    RecipeViewerEvents.removeEntries("item", function (event) {
      // ★ Java 콜백 — var 만
      var done = []
      var failed = []
      for (var i = 0; i < FILTERS.length; i++) {
        try {
          event.remove(FILTERS[i])
          done.push(FILTERS[i])
        } catch (e) {
          failed.push(FILTERS[i] + ": " + e)
        }
      }
      console.info(TAG + "JEI 숨김 요청 " + done.length + "/" + FILTERS.length + "개 필터 (" + done.join(", ") + ")" +
        (failed.length > 0 ? " / 실패 " + failed.length + "건: " + failed.join(" | ") : ""))
    })
  } catch (eReg) {
    console.error(TAG + "RecipeViewerEvents.removeEntries 등록 실패: " + eReg)
  }
  console.info(TAG + "로드 — JEI 에서 block_factorys_bosses 아이템 전체 숨김 (@block_factorys_bosses · /^block_factorys_bosses:/)")
})()
