// kubejs/server_scripts/KeyCheat_Server_v1.js
// ⌨️ 인게임 단축키 치트시트 — 서버 (v1 · 2027-01-02)
//   필요: kubejs/client_scripts/KeyCheat_Client_v1.js
//
//   1) /단축키 명령 → 'keycheat:open' 패킷으로 클라 치트시트 화면을 연다
//        · 메뉴 › 조작 안내 의 [단축키 치트시트 열기] 버튼은 클라에서 바로 열고(패킷 왕복 없음),
//          채팅에 /단축키 를 직접 입력한 경우만 이 명령이 받는다.
//        · 화면·데이터는 전부 클라에 있어서 서버는 열기 신호만 보낸다 (권한 제한 없음 · 누구나).
//   2) 새 단축키(키바인드)를 추가하지 않는다 — 기존 키 동작 변경 0.
//
//   채널 이름은 KeyCheat_Client_v1.js 의 NetworkEvents.dataReceived('keycheat:open') 과 같아야 한다.
(function () {
  var logTag = '[단축키] '
  var CH_OPEN = 'keycheat:open'

  // /단축키 — 클라 치트시트 화면 열기
  ServerEvents.commandRegistry(function (event) {
    try {
      var C = event.commands
      var root = C.literal('단축키').executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) { p = null }
        if (!p) return 0
        try { p.sendData(CH_OPEN, {}) } catch (e1) { console.error(logTag + '/단축키 전송 실패: ' + e1) }
        return 1
      })
      event.register(root)
    } catch (eR) {
      console.error(logTag + '/단축키 등록 실패: ' + eR)
    }
  })

  console.info(logTag + '서버 v1 준비 완료 (/단축키 → keycheat:open)')
})()
