// kubejs/client_scripts/RpgDetail_Client_v1.js
// 📊 「내 정보」 능력치 상세 수신 — 클라이언트 (v1 · 2026-12-30)
//
//   필요: kubejs/startup_scripts/RpgDetail_Shared_v1.js (global.RpgDetail · CH · CH_REQ)
//         kubejs/server_scripts/RpgDetail_Server_v1.js (rpg:detail 서버 발신)
//   · 서버가 rpg:detail 로 보낸 출처별 분해 스냅샷을 받아 global.RpgDetail.cli.state() 로 제공한다.
//   · global.RpgDetail.cli.request() → 서버에 rpg:detail_req { act: 'sync' } 를 보낸다.
//   · 소비: client_scripts/Menu_Client_v1.js 「능력치」 · 「상세 정보」 탭
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var RD = (typeof global !== 'undefined' && global) ? global.RpgDetail : null
  if (!RD) {
    console.error('[능력치상세] kubejs/startup_scripts/RpgDetail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[능력치상세] '
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }

  var myState = null
  var myStateAt = 0

  // 서버와 같은 이름의 숫자 필드 + 문자열 필드
  var NUM_FIELDS = [
    'inRrpg', 'level',
    'atk', 'ranged', 'critC', 'critD', 'cdr', 'aspd', 'hp', 'def', 'dr', 'kb',
    'mana', 'manaMax', 'mreg', 'move', 'dodge', 'critMult',
    'atk_a', 'atk_g', 'atk_p', 'atk_t',
    'crit_a', 'crit_g', 'crit_p', 'crit_t',
    'critd_a', 'critd_g', 'critd_p', 'critd_t',
    'cdr_a', 'cdr_g', 'cdr_p', 'cdr_t',
    'aspd_a', 'aspd_g', 'aspd_p', 'aspd_t',
    'hp_a', 'hp_g', 'hp_p', 'hp_t',
    'def_a', 'def_g', 'def_p', 'def_t',
    'mana_a', 'mana_g', 'mana_p', 'mana_t',
    'mreg_a', 'mreg_g', 'mreg_p', 'mreg_t',
    'move_a', 'move_g', 'move_p', 'move_t',
    'dodge_a', 'dodge_g', 'dodge_p', 'dodge_t'
  ]

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) || 0
    } catch (e0) {}
    try {
      if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key)) || 0
    } catch (e1) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e0) {}
    try { return String(data[key] === undefined || data[key] === null ? '' : data[key]) } catch (e1) {}
    return ''
  }

  function request() {
    try {
      var pl = mc ? mc.player : null
      if (pl && typeof pl.sendData === 'function') {
        pl.sendData(RD.CH_REQ, { act: 'sync' })
        return true
      }
    } catch (eReq) { try { console.error(TAG + 'sync 요청 실패: ' + eReq) } catch (eReq2) {} }
    return false
  }

  try {
    NetworkEvents.dataReceived(RD.CH, function (event) {
      try {
        var d = event.data
        var st = { nick: nbtStr(d, 'nick'), title: nbtStr(d, 'title'), job: nbtStr(d, 'job'), adv: nbtStr(d, 'adv') }
        for (var i = 0; i < NUM_FIELDS.length; i++) {
          var k = NUM_FIELDS[i]
          st[k] = nbtNum(d, k, 0)
        }
        st.inRrpg = st.inRrpg !== 0
        if (!st.title) st.title = '없음'
        myState = st
        myStateAt = Date.now()
      } catch (eRecv) { try { console.error(TAG + 'rpg:detail 처리 오류: ' + eRecv) } catch (eRecv2) {} }
    })
  } catch (eReg) { console.error(TAG + ' rpg:detail 등록 실패: ' + eReg) }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function (event) {
        myState = null
        myStateAt = 0
        request()
      })
    }
  } catch (eLogin) {}

  try {
    RD.cli.state = function () { return myState }
    RD.cli.stateAt = function () { return myStateAt }
    RD.cli.request = function () { return request() }
    RD.cli.clear = function () { myState = null; myStateAt = 0 }
    RD.cli.fields = NUM_FIELDS
  } catch (eCli) {}
})()
