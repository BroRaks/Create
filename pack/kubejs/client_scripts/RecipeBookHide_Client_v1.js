// kubejs/client_scripts/RecipeBookHide_Client_v1.js
// 조합대(제작 화면)의 레시피북 버튼을 숨긴다. JEI 검색을 쓰므로 바닐라 레시피북은 필요 없다.
//   · 이전 버전은 ScreenEvent$Init$Post 한 번만 숨겼는데, 화면이 다시 초기화되거나
//     다른 모드가 위젯을 되돌리면 버튼이 다시 보였다 (인벤토리 쪽 Life_Client 는
//     매 렌더마다 숨겨서 멀쩡했다). 그래서 여기도 매 렌더 전에 숨긴다.
//   · 클래스 판정도 getClass() 가 막히는 경우를 대비해 문자열 폴백을 둔다.
//   · 버튼 판정: 20x18 위젯이거나, 메시지에 '제작법'/recipe 가 들어간 위젯.
//   · 인벤토리 화면의 같은 버튼은 Life_Client_v18.js 의 hideRecipeBookButton 이 처리한다.
(() => {
  var logTag = '[RecipeBookHide] '

  function screenClassName(scr) {
    if (!scr) return ''
    try { return String(scr.getClass().getName()) } catch (e) {}
    try { return String(scr) } catch (e2) {}
    return ''
  }

  function isCraftingScreen(scr) {
    if (!scr) return false
    return screenClassName(scr).indexOf('CraftingScreen') >= 0
  }

  function isRecipeButton(w) {
    try {
      var ww = Number(typeof w.getWidth === 'function' ? w.getWidth() : w.width)
      var wh = Number(typeof w.getHeight === 'function' ? w.getHeight() : w.height)
      if (ww === 20 && wh === 18) return true
    } catch (e) {}
    try {
      var msg = w.getMessage()
      var s = msg ? String(msg.getString()) : ''
      if (s.indexOf('제작법') >= 0 || s.toLowerCase().indexOf('recipe') >= 0) return true
    } catch (e2) {}
    return false
  }

  function hideButton(scr) {
    try {
      var lists = []
      try { if (scr.renderables) lists.push(scr.renderables) } catch (e0) {}
      try { if (typeof scr.children === 'function') lists.push(scr.children()) } catch (e1) {}
      for (var l = 0; l < lists.length; l++) {
        var list = lists[l]
        if (!list || typeof list.size !== 'function') continue
        for (var i = 0; i < list.size(); i++) {
          var w = null
          try { w = list.get(i) } catch (e2) { w = null }
          if (!w || !isRecipeButton(w)) continue
          try { w.setTooltip(null) } catch (eT) {}
          try { w.visible = false } catch (eV) {}
          try { w.active = false } catch (eA) {}
          try { w.setX(-1000) } catch (eX) { try { w.x = -1000 } catch (eX2) {} }
          try { w.setY(-1000) } catch (eY) { try { w.y = -1000 } catch (eY2) {} }
        }
      }
    } catch (e) {
      console.error(logTag + '레시피북 버튼 숨기기 실패: ' + e)
    }
  }

  function onNative(className, fn) {
    try {
      NativeEvents.onEvent(className, event => {
        var scr = null
        try { scr = event.getScreen() } catch (e0) { scr = null }
        if (!scr) { try { scr = event.getContainerScreen() } catch (e1) { scr = null } }
        if (isCraftingScreen(scr)) fn(scr)
      })
    } catch (e) {
      console.error(logTag + className + ' 등록 실패: ' + e)
    }
  }

  // 초기화 직후 + 매 렌더 전/후 — 어느 경로로 버튼이 되살아나도 그 프레임에 숨긴다
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Init$Post', hideButton)
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Render$Pre', hideButton)
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', hideButton)
  onNative('net.neoforged.neoforge.client.event.ContainerScreenEvent$Render$Background', hideButton)
})()
