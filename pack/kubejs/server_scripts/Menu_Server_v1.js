// kubejs/server_scripts/Menu_Server_v1.js
// 🧭 메뉴 — 서버 (v1 · 2026-12-20)
//   필요: kubejs/startup_scripts/Menu_Shared_v1.js · kubejs/client_scripts/Menu_Client_v1.js
//
//   1) /메뉴 명령  → 'menu:open' 패킷으로 클라 메뉴 화면을 연다
//   2) 'menu:pref'  → 클라가 바꾼 설정 중 서버가 확인해야 하는 값을 플레이어 persistentData 에 저장
//        · cleanupSound (청소 알림음) — ItemCleanup_Server_v1 이 카운트다운 알림음을 보낼 때
//                                        'raks_menu_cleanupSound' 가 '0' 이면 그 플레이어의 소리를 건너뛴다
//      허용 목록(Menu_Shared.PREF_KEYS)에 있는 키만 저장한다.
//
//   채널 이름은 startup_scripts/Menu_Shared_v1.js 의 CH 와 같아야 한다.
(function () {
  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  if (!MC) {
    console.error('[메뉴] kubejs/startup_scripts/Menu_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[메뉴] '
  var CH_PREF = 'menu:pref'
  var CH_OPEN = 'menu:open'
  var ALLOWED = { cleanupSound: true }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  // 1) 설정 동기화 (클라 → 서버)
  NetworkEvents.dataReceived(CH_PREF, function (event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) return
    var d = null
    try { d = event.data } catch (e1) { return }
    var key = nbtStr(d, 'key')
    var val = nbtStr(d, 'value')
    if (!ALLOWED[key]) return
    try {
      p.persistentData.putString(MC.prefStoreKey(key), val === '1' ? '1' : '0')
    } catch (e2) {
      console.error(logTag + '설정 저장 실패(' + key + '): ' + e2)
    }
  })

  // 2) /메뉴 — 메뉴 화면 열기
  ServerEvents.commandRegistry(function (event) {
    try {
      var C = event.commands
      var root = C.literal('메뉴').executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) { p = null }
        if (!p) return 0
        try { p.sendData(CH_OPEN, {}) } catch (e1) { console.error(logTag + '/메뉴 전송 실패: ' + e1) }
        return 1
      })
      event.register(root)
    } catch (eR) {
      console.error(logTag + '/메뉴 등록 실패: ' + eR)
    }
  })

  console.info(logTag + '서버 v1 준비 완료 (/메뉴 · 설정 동기화)')
})()
