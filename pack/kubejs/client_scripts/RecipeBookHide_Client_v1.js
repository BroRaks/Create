// kubejs/client_scripts/RecipeBookHide_Client_v1.js
// 조합대(제작 화면)의 레시피북 버튼을 숨긴다. JEI 검색을 쓰므로 바닐라 레시피북은 필요 없다.
//   · CraftingScreen 에서 20x18 위젯(레시피북 버튼)을 찾아 visible/active 를 끄고
//     화면 밖으로 밀어 '제작법 보기' 툴팁도 남지 않게 한다.
//   · 인벤토리 화면의 같은 버튼은 Life_Client_v18.js 의 hideRecipeBookButton 이 처리한다.
(() => {
  var logTag = '[RecipeBookHide] '

  function hideButton(scr) {
    try {
      var lists = []
      try { if (scr.renderables) lists.push(scr.renderables) } catch (e0) {}
      try { if (typeof scr.children === 'function') lists.push(scr.children()) } catch (e1) {}
      for (var l = 0; l < lists.length; l++) {
        var list = lists[l]
        if (!list || typeof list.size !== 'function') continue
        for (var i = 0; i < list.size(); i++) {
          var w = list.get(i)
          if (!w) continue
          var ww = Number(typeof w.getWidth === 'function' ? w.getWidth() : w.width)
          var wh = Number(typeof w.getHeight === 'function' ? w.getHeight() : w.height)
          if (ww !== 20 || wh !== 18) continue
          w.visible = false
          w.active = false
          try { w.setX(-1000) } catch (eX) { try { w.x = -1000 } catch (eX2) {} }
          try { w.setY(-1000) } catch (eY) { try { w.y = -1000 } catch (eY2) {} }
          try { w.setTooltip(null) } catch (eT) {}
        }
      }
    } catch (e) {
      console.error(logTag + '레시피북 버튼 숨기기 실패: ' + e)
    }
  }

  function isCraftingScreen(scr) {
    if (!scr) return false
    try {
      var cn = String(scr.getClass().getName())
      return cn === 'net.minecraft.client.gui.screens.inventory.CraftingScreen'
    } catch (e) { return false }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Init$Post', event => {
      var scr = null
      try { scr = event.getScreen() } catch (e0) { scr = null }
      if (isCraftingScreen(scr)) hideButton(scr)
    })
  } catch (e) {
    console.error(logTag + 'ScreenEvent$Init$Post 등록 실패: ' + e)
  }
})()
