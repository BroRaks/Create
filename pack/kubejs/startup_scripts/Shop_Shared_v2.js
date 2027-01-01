// kubejs/startup_scripts/Shop_Shared_v2.js
// 이전 Shop_Shared_v1.js 는 지우고 넣어 주세요.
// 이 파일을 넣은 뒤에는 게임을 한 번 "재시작"해야 적용됩니다.
// v30 (2027-01-01) — 형락님 "생활에 갑옷 방어구 물건들 다지워": '갑옷' 카테고리 폐지(탭 10종 → 9종).
//   갑옷·방어구 27종은 생활 상점 판매 목록(Shop_Server_v12.js CATALOG_TABLE)에서 빠졌고,
//   자동 분류(classifyItemId)도 갑옷류를 새로 'armor' 로 보내지 않고 'etc'(기타)로 보낸다.
(() => {
  var CATEGORIES = [
    { id: 'all', label: '전체' },
    { id: 'weapon', label: '무기' },
    { id: 'tool', label: '도구' },
    { id: 'potion', label: '포션' },
    { id: 'block', label: '블록' },
    { id: 'food', label: '음식' },
    { id: 'mineral', label: '광물' },
    { id: 'enhance', label: '강화' },
    { id: 'etc', label: '기타' }
  ]

  function classifyItemId(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (id.indexOf('enhance_stone') >= 0 || id.indexOf('magic_crystal') >= 0 || id.indexOf('luck_gem') >= 0 || id.indexOf('down_protect') >= 0 || id.indexOf('protect_stone') >= 0) return 'enhance'
    if (id.indexOf('potion') >= 0 || id.indexOf('tipped_arrow') >= 0 || id.indexOf('experience_bottle') >= 0 || id.indexOf('honey_bottle') >= 0) return 'potion'
    if (id.indexOf('sword') >= 0 || id.indexOf('bow') >= 0 || id.indexOf('crossbow') >= 0 || id.indexOf('trident') >= 0 || id.indexOf('mace') >= 0 || id.indexOf('shield') >= 0 || id.indexOf('arrow') >= 0) return 'weapon'
    // v30: 'armor'(갑옷) 카테고리 폐지 — 갑옷류를 새로 등록해도 이제 'etc'(기타)로 분류된다
    if (id.indexOf('helmet') >= 0 || id.indexOf('cap') >= 0 || id.indexOf('chestplate') >= 0 || id.indexOf('tunic') >= 0 || id.indexOf('leggings') >= 0 || id.indexOf('pants') >= 0 || id.indexOf('boots') >= 0 || id.indexOf('elytra') >= 0) return 'etc'
    if (id.indexOf('pickaxe') >= 0 || id.indexOf('axe') >= 0 || id.indexOf('shovel') >= 0 || id.indexOf('hoe') >= 0 || id.indexOf('shears') >= 0 || id.indexOf('fishing_rod') >= 0 || id.indexOf('flint_and_steel') >= 0 || id.indexOf('brush') >= 0 || id.indexOf('compass') >= 0 || id.indexOf('clock') >= 0 || id.indexOf('spyglass') >= 0 || id.indexOf('wrench') >= 0) return 'tool'
    if (id.indexOf('apple') >= 0 || id.indexOf('bread') >= 0 || id.indexOf('steak') >= 0 || id.indexOf('beef') >= 0 || id.indexOf('porkchop') >= 0 || id.indexOf('chicken') >= 0 || id.indexOf('mutton') >= 0 || id.indexOf('rabbit') >= 0 || id.indexOf('carrot') >= 0 || id.indexOf('potato') >= 0 || id.indexOf('melon') >= 0 || id.indexOf('berry') >= 0 || id.indexOf('berries') >= 0 || id.indexOf('stew') >= 0 || id.indexOf('soup') >= 0 || id.indexOf('cookie') >= 0 || id.indexOf('cake') >= 0 || id.indexOf('pie') >= 0 || id.indexOf('chorus_fruit') >= 0 || id.indexOf('milk') >= 0 || id.indexOf('cod') >= 0 || id.indexOf('salmon') >= 0 || id.indexOf('kelp') >= 0 || id.indexOf('beetroot') >= 0) return 'food'
    if (id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0 || id.indexOf('ingot') >= 0 || id.indexOf('nugget') >= 0 || id.indexOf('raw_') >= 0 || id.indexOf('_ore') >= 0 || id.indexOf('coal') >= 0 || id.indexOf('redstone') >= 0 || id.indexOf('lapis') >= 0 || id.indexOf('quartz') >= 0 || id.indexOf('amethyst') >= 0 || id.indexOf('netherite') >= 0 || id.indexOf('debris') >= 0 || id.indexOf('spur') >= 0 || id.indexOf('bevel') >= 0 || id.indexOf('sprocket') >= 0 || id.indexOf('cog') >= 0 || id.indexOf('crown') >= 0 || id.indexOf('sun') >= 0) return 'mineral'
    if (id.indexOf('stone') >= 0 || id.indexOf('dirt') >= 0 || id.indexOf('grass') >= 0 || id.indexOf('planks') >= 0 || id.indexOf('log') >= 0 || id.indexOf('wood') >= 0 || id.indexOf('glass') >= 0 || id.indexOf('brick') >= 0 || id.indexOf('sand') >= 0 || id.indexOf('gravel') >= 0 || id.indexOf('wool') >= 0 || id.indexOf('concrete') >= 0 || id.indexOf('terracotta') >= 0 || id.indexOf('obsidian') >= 0 || id.indexOf('deepslate') >= 0 || id.indexOf('block') >= 0 || id.indexOf('slab') >= 0 || id.indexOf('stairs') >= 0 || id.indexOf('wall') >= 0 || id.indexOf('fence') >= 0 || id.indexOf('torch') >= 0 || id.indexOf('lantern') >= 0 || id.indexOf('door') >= 0 || id.indexOf('chest') >= 0 || id.indexOf('barrel') >= 0) return 'block'
    return 'etc'
  }

  function formatMoney(n) {
    var num = Math.floor(Number(n) || 0)
    if (num >= 100000000) {
      var eok = Math.floor(num / 100000000)
      var manRest = Math.floor((num % 100000000) / 10000)
      return manRest > 0 ? (eok + '억 ' + manRest + '만') : (eok + '억')
    }
    if (num >= 1000000) {
      return Math.floor(num / 10000) + '만'
    }
    var s = String(num)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  global.ShopShared = {
    CATEGORIES: CATEGORIES,
    classifyItemId: classifyItemId,
    formatMoney: formatMoney
  }
})()
