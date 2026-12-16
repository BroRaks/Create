// kubejs/server_scripts/NoCoinCraft_v1.js
// ⛔ Create: Numismatics 화폐(동전) 제작·환전 조합 차단
//
// 이 파일이 하는 일
//   · 이 팩의 어떤 레시피든 '결과물이 누미스매틱스 동전'인 것을 전부 지운다.
//     (제작대·용광로·Create 가공·석재 절단기·대장장이 등 레시피 종류를 가리지 않는다)
//   · '동전 9개 → 상위 동전 1개' 같은 환전 조합도 결과물이 동전이므로 같이 지워진다.
//   · 동전을 '재료로 쓰는' 레시피(예: 은행 안내서 = 코그 + 강철판 + 종이)는 그대로 둔다.
//     → 은행 터미널·상점·강화·거래에서 동전을 쓰는 정상 플레이에는 영향이 없다.
//
// 확인한 사실 (2026-12-13, 이 팩의 jar 직접 확인)
//   · CreateNumismatics-1.1.0+neoforge-mc1.21.1.jar 의 data/numismatics/recipe/ 54개를 전부 열어 봤다.
//     → 결과물이 동전인 레시피는 0개 (은행 터미널·벤더·카드·예금기·안내서뿐)
//   · 이 팩의 모드 jar 123개 전체에서 결과물이 numismatics 동전인 레시피 JSON 은 0개
//   · 동전은 벤더(Vendor)·은행(Bank Terminal)·관리자 지급으로만 나온다
//   → 그래서 지금 이 순간 지워질 레시피는 없다. 이 파일은
//     나중에 데이터팩·다른 모드·모드 업데이트가 동전 레시피를 들고 들어와도
//     자동으로 막아 두는 '잠금장치'다. 무엇이 걸렸는지는 서버 로그에 남는다.
//
// 로그 보는 곳: logs/kubejs/server.log  →  [NoCoinCraft] 로 시작하는 줄
(() => {
  // Coin enum (Coin.java): SPUR · BEVEL · SPROCKET · COG · CROWN · SUN
  var COIN_IDS = [
    'numismatics:spur',
    'numismatics:bevel',
    'numismatics:sprocket',
    'numismatics:cog',
    'numismatics:crown',
    'numismatics:sun'
  ]
  // 태그로 결과물을 내는 레시피도 함께 막는다 (data/numismatics/tags/item/coins.json)
  var COIN_TAG = '#numismatics:coins'

  function recipeIdOf(r) {
    var id = ''
    try { id = String(r.getId()) } catch (e) { id = '' }
    if (!id) {
      try { id = String(r.id) } catch (e2) { id = '' }
    }
    return id || '(id없음)'
  }

  // 이 필터에 걸리는 레시피 id 를 모은다 (지우기 전에 무엇이 걸리는지 기록용)
  function collectHits(event, filter, label, hits) {
    try {
      event.forEachRecipe(filter, function (r) {
        hits.push(recipeIdOf(r) + ' → ' + label)
      })
    } catch (e) {
      console.warn('[NoCoinCraft] 레시피 목록을 읽지 못했습니다 (' + label + '): ' + e)
    }
  }

  ServerEvents.recipes(event => {
    var hits = []
    var asked = 0
    var failed = []

    // 1) 무엇이 걸리는지 먼저 모은다
    for (var i = 0; i < COIN_IDS.length; i++) {
      collectHits(event, { output: COIN_IDS[i] }, COIN_IDS[i], hits)
    }
    collectHits(event, { output: COIN_TAG }, COIN_TAG, hits)

    // 2) 지운다 — 태그 결과물부터(넓은 쪽), 그 다음 동전 하나씩
    try {
      event.remove({ output: COIN_TAG })
      asked++
    } catch (eTag) {
      failed.push(COIN_TAG + ': ' + eTag)
    }
    for (var j = 0; j < COIN_IDS.length; j++) {
      try {
        event.remove({ output: COIN_IDS[j] })
        asked++
      } catch (eOne) {
        failed.push(COIN_IDS[j] + ': ' + eOne)
      }
    }


    // 3) 실제로 지워졌는지 다시 확인한다 (fail-open 방지)
    //    남아 있으면 레시피 id 로 한 번 더 지우고, 그래도 남으면 오류로 크게 남긴다.
    function collectRemaining() {
      var out = []
      for (var a = 0; a < COIN_IDS.length; a++) {
        collectHits(event, { output: COIN_IDS[a] }, COIN_IDS[a], out)
      }
      collectHits(event, { output: COIN_TAG }, COIN_TAG, out)
      return out
    }
    var remaining = collectRemaining()
    if (remaining.length > 0) {
      for (var m = 0; m < remaining.length; m++) {
        var rid = remaining[m].split(' → ')[0]
        if (!rid || rid === '(id없음)') continue
        try { event.remove({ id: rid }) } catch (eId) {
          failed.push(rid + ': ' + eId)
        }
      }
      var still = collectRemaining()
      if (still.length > 0) {
        console.error('[NoCoinCraft] 동전 제작 레시피가 아직 남아 있습니다 (차단 실패): ' + still.join(' | '))
      } else {
        console.info('[NoCoinCraft] 남아 있던 동전 레시피를 id 로 마저 막았습니다: ' + remaining.join(' | '))
      }
      remaining = still
    }
    // 4) 서버 로그 한 줄 (나중에 무엇이 막혔는지 바로 보이게)
    if (hits.length > 0) {
      console.info('[NoCoinCraft] 동전 제작 레시피 ' + hits.length + '건을 막았습니다: ' + hits.join(' | ') +
        (remaining.length > 0 ? (' / 아직 남음 ' + remaining.length + '건') : ''))
    } else {
      console.info('[NoCoinCraft] 동전을 만드는 레시피가 없습니다 (차단 규칙 ' + asked + '종 대기 중)' +
        (failed.length > 0 ? (' / 실패: ' + failed.join(' | ')) : ''))
    }
  })
})()
