// kubejs/server_scripts/CombatAddonRecipeBlock_Server_v1.js
// 🚫 새 전투 애드온(Epic Fight · Weapons of Miracles · WoM Expansion(womplus · 아이템/레시피 없음 — 안전망) · Sword Soaring · Invincible Lib · Cinematic Cataclysm · FDLib)
//    조합법 전면 제거 — 생활 월드에서 이 모드들의 무기·장비·아이템을 조합/대장장이/제련으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-25): "그리고 생활에서 구조물추가나 자연으로 무기 얻거나 조합으로 만들거나 할수없게막고 JEI도 막고"
//   · 기존 Cataclysm 차단(CataclysmRecipeBlock_Server_v1.js)과 같은 방식 —
//       ServerEvents.recipes 에서 ① 모드(레시피 ID 네임스페이스) 필터 ② 결과 아이템(output) 정규식 필터 둘 다 건다.
//   · Epic Fight 의 네더라이트 승천(smithing) 레시피 5개는 레시피 ID 가 minecraft: 네임스페이스라
//     ① mod 필터로 안 걸린다 → ② output 필터(/epicfight:/)가 잡는다.
//   · WoM 의 bone_meal(발톱 분쇄) 레시피 1개는 결과가 minecraft:bone_meal 이지만 ID 가 wom: 이라 ① 이 잡는다.
//   · 모드 jar·아이템 자체는 지우지 않는다 — RRPG 보스·드롭·상점·직업 무기와는 무관하게 생활 월드 조합만 막는다.
//
// ── 실제 jar 확인 (2026-12-25 · Modrinth 공식 파일 sha1 일치) ─────────
//   · epicfight 21.18.0 : 레시피 31개(data/epicfight/recipe 26 + data/minecraft/recipe 네더라이트 승천 5)
//   · wom 2.0.178       : 레시피 36개 — 결과 35개 wom:* + bone_meal 1
//   · sword_soaring / invincible / cinematiccataclysm / fdlib : 레시피 0개 (그래도 안전망으로 필터 등록)
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [CombatAddonRecipeBlock] 으로 시작하는 줄
(() => {
  var TAG = '[CombatAddonRecipeBlock]'
  var MODS = ['epicfight', 'wom', 'womplus', 'sword_soaring', 'invincible', 'cinematiccataclysm', 'fdlib']
  // KubeJS remove 필터의 output 정규식 — 결과 아이디가 어느 네임스페이스에 속하든 잡는다.
  var OUTPUT_REGEX = /(epicfight|womplus|wom|sword_soaring|invincible|cinematiccataclysm|fdlib):/

  try {
    ServerEvents.recipes(function (event) {
      var i = 0
      for (i = 0; i < MODS.length; i++) {
        // ① 모드(레시피 ID 네임스페이스) 레시피 전부 — 제작·제련·대장장이·석재절단기·커스텀 타입 포함
        try {
          event.remove({ mod: MODS[i] })
        } catch (e1) {
          console.error(TAG + ' mod 필터 제거 실패(' + MODS[i] + '): ' + e1)
        }
      }
      // ② 다른 네임스페이스 레시피 중 결과가 이 모드들 아이템인 것 전부 (Epic Fight 네더라이트 승천 등)
      try {
        event.remove({ output: OUTPUT_REGEX })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + ' 조합법 제거 규칙 등록 (mod: ' + MODS.join(', ') + ' · output 정규식 필터 포함)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
