// kubejs/client_scripts/RpgCustomWeapons_Client_v1.js
// JEI(레시피 뷰어)에서 RRPG 3D 직업 무기 5종을 숨긴다
//   · kubejs:novice_wooden_sword (초보자 공용 나무검 — RRPG 첫 입장 1회 지급 · Lv.0)
//   · kubejs:warrior_sword · kubejs:rogue_dagger · kubejs:archer_bow · kubejs:mage_staff (4직업 기본 무기 · Lv.5)
//   · 제작 레시피가 없는 지급·상점 전용 무기라 JEI 조합법/검색창에 뜨지 않게 한다.
//   · 2026-12-24 구형 2D 커스텀 RPG 무기 49종 · shaman_talisman 완전 삭제로 숨김 목록도 5종만 남는다.
//   · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries("item", ...) — NoGearCraft_Client_v1.js 와 같은 방식.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
(function () {
  var TAG = "[RpgCustomWeapons/JEI] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  // RpgJob_Shared_v1.js 가 등록하는 3D 직업 무기 5종 — 목록을 고칠 때 두 파일을 함께 고친다.
  var HIDDEN = [
    "kubejs:novice_wooden_sword",   // 초보자 공용 나무검 (RRPG 첫 입장 1회 지급 · 제작 없음) — 2026-12-24
    "kubejs:crescent_twin_daggers", // 초승달 쌍단검 (Lv.10 도적 전용 쌍도 · 상점 전용 · 제작 없음) — 2026-12-25
    "kubejs:warrior_sword",
    "kubejs:rogue_dagger",
    "kubejs:archer_bow",
    "kubejs:mage_staff"
  ]
  try {
    RecipeViewerEvents.removeEntries("item", function (event) {
      var ok = 0
      var fail = []
      for (var i = 0; i < HIDDEN.length; i++) {
        try {
          event.remove(HIDDEN[i])
          ok++
        } catch (e) { fail.push(HIDDEN[i] + ": " + e) }
      }
      console.info(TAG + "JEI 숨김 요청 " + ok + "/" + HIDDEN.length + "종" +
        (fail.length > 0 ? " / 실패 " + fail.length + "건: " + fail.join(" | ") : ""))
    })
  } catch (eReg) {
    console.error(TAG + "RecipeViewerEvents.removeEntries 등록 실패: " + eReg)
  }
})()
