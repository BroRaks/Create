// kubejs/client_scripts/IronsSpellbooksJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 Iron's Spells 'n Spellbooks(irons_spellbooks 1.21.1-3.16.5) 아이템 전체를 숨긴다
//   · 형락님 지시(2026-12-28): "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"
//   · 기존 CataclysmJeiHide_Client_v1.js · NaturalistJeiHide_Client_v1.js · HybridAquaticJeiHide_Client_v1.js ·
//     BomdJeiHide_Client_v1.js 와 같은 방식 — RecipeViewerEvents.removeEntries("item", ...) 에
//     KubeJS 재료 필터 "@irons_spellbooks" 와 RegEx "/^irons_spellbooks:/" 를 둘 다 건다.
//   · Iron's Spells 3.16.5 은 아이템 키 297개 · 블록 키 27개(블록아이템 포함)가 있다.
//     조합법은 서버 스크립트 IronsSpellbooksRecipeBlock_Server_v1.js 가 지운다.
//     이 파일은 JEI 재료 목록(검색창 포함)에 남은 irons_spellbooks:* 아이템을 지운다 — 모드 jar·아이템 자체는 건드리지 않는다.
//   · irons_lib(라이브러리) · playeranimator(애니메이션 라이브러리) 는 아이템이 없는 순수 라이브러리라 숨길 항목이 없다.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[IronsSpellbooksJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var FILTERS = ["@irons_spellbooks", "/^irons_spellbooks:/"]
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
  console.info(TAG + "로드 — JEI 에서 irons_spellbooks 아이템 전체 숨김 (@irons_spellbooks · /^irons_spellbooks:/)")
})()
