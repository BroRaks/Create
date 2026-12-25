// kubejs/client_scripts/CombatAddonJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 새 전투 애드온 아이템 전부를 숨긴다
//   · 형락님 지시(2026-12-25): "그리고 생활에서 구조물추가나 자연으로 무기 얻거나 조합으로 만들거나 할수없게막고 JEI도 막고"
//   · 기존 CataclysmJeiHide_Client_v1.js 와 같은 방식 —
//       RecipeViewerEvents.removeEntries("item", ...) 에 KubeJS 재료 필터 "@ns" 와 RegEx "/^ns:/" 를 둘 다 건다.
//   · 대상 네임스페이스 (실제 jar mods.toml modId · 아이템 모델 네임스페이스 전수 확인):
//       epicfight (Epic Fight 21.18.0) · wom (Weapons of Miracles 2.0.178) · womplus (WoM Expansion 21.17-1.1.0 · 아이템 없음 — 안전망) ·
//       sword_soaring (Sword Soaring 21.14.2.5) · invincible (Invincible Lib 21.15.8.2) ·
//       fdlib (FDLib 1.0.9) · cinematiccataclysm (Cinematic Cataclysm 1.0.1 · 아이템 없음 — 안전망)
//   · 모드 jar·아이템 자체는 건드리지 않는다 — JEI 목록/검색에서만 숨긴다.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[CombatAddonJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var NAMESPACES = ["epicfight", "wom", "womplus", "sword_soaring", "invincible", "fdlib", "cinematiccataclysm"]
  var FILTERS = []
  var i = 0
  for (i = 0; i < NAMESPACES.length; i++) {
    FILTERS.push("@" + NAMESPACES[i])
    FILTERS.push("/^" + NAMESPACES[i] + ":/")
  }
  try {
    RecipeViewerEvents.removeEntries("item", function (event) {
      // ★ Java 콜백 — var 만
      var done = []
      var failed = []
      for (var j = 0; j < FILTERS.length; j++) {
        try {
          event.remove(FILTERS[j])
          done.push(FILTERS[j])
        } catch (e) {
          failed.push(FILTERS[j] + ": " + e)
        }
      }
      console.info(TAG + "JEI 숨김 요청 " + done.length + "/" + FILTERS.length + "개 필터" +
        (failed.length > 0 ? " / 실패 " + failed.length + "건: " + failed.join(" | ") : ""))
    })
  } catch (eReg) {
    console.error(TAG + "RecipeViewerEvents.removeEntries 등록 실패: " + eReg)
  }
  console.info(TAG + "로드 — JEI 에서 전투 애드온 아이템 전체 숨김 (" + NAMESPACES.join(", ") + ")")
})()
