// kubejs/startup_scripts/Greatsword_Shared_v1.js
// 커스텀 대검 1종 — 조합법 없음 (상점/보상/관리자 지급용).
// Better Combat: data/kubejs/weapon_attributes/iron_greatsword.json (claymore 양손 모션)
// 강화/각인: id 토큰 greatsword 로 Forge_Shared 가 weapon/sword 풀로 인식한다.
(() => {
  try {
    StartupEvents.registry('item', event => {
      try {
        var b = event.create('iron_greatsword', 'sword')
        try { b.displayName('철 대검') } catch (e1) {
          try { b.displayName(Text.of('철 대검')) } catch (e2) {}
        }
        // 공격력 12 = baseline 9 + 철 티어 보너스 3 / 공속 0.6 = 4 + (-3.4)
        try { b.attackDamageBaseline(9) } catch (e3) { console.error('[Greatsword] attackDamageBaseline 실패: ' + e3) }
        try { b.speedBaseline(-3.4) } catch (e4) { console.error('[Greatsword] speedBaseline 실패: ' + e4) }
        try {
          b.modifyTier(tier => {
            try { tier.uses = 800 } catch (e5) {}
            try { tier.enchantmentValue = 14 } catch (e6) {}
            try { tier.repairIngredient = 'minecraft:iron_ingot' } catch (e7) {}
          })
        } catch (e8) { console.error('[Greatsword] modifyTier 실패: ' + e8) }
        try { b.tooltip(Text.of('좌클릭 꾹 눌러 차징·떼면 모아베기 / 우클릭 가드 (양손·방패 불가)')) } catch (e9) {
          try { b.tooltip([Text.of('좌클릭 꾹 눌러 차징·떼면 모아베기 / 우클릭 가드 (양손·방패 불가)')]) } catch (e10) {}
        }
      } catch (e) {
        console.error('[Greatsword] 아이템 등록 실패: kubejs:iron_greatsword — ' + e)
      }
    })
  } catch (eReg) {
    console.error('[Greatsword] 대검 등록 실패: ' + eReg)
  }
})()
