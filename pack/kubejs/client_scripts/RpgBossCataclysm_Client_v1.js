// kubejs/client_scripts/RpgBossCataclysm_Client_v1.js
// 🏰 Cataclysm 3.33 8종 보스 클라이언트 — 원작 보스바 숨김 + rrpg_boss_cataclysm_fx(채널 rrpg:boss_cataclysm_fx) 수신 훅 (2026-12-30)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 원작 Cataclysm 보스바 숨김 — CustomizeGuiOverlayEvent$BossEventProgress 에서 이름이 8종 보스 이름과
//      정확히 같을 때만 취소한다(우리 통합 보스바는 '말레딕투스  Lv.20' 처럼 'Lv.' 가 붙어 있어 통과).
//   ② 서버(RpgBossCataclysm_Server_v1.js)가 보내는 패킷 rrpg_boss_cataclysm_fx (payload.pkt) 수신:
//        · act 'tele'   — 예고 장판  { shape: circle|ring|cone|line|square|beam, x,y,z, r, inner, w, len, halfDeg, dirRad, durMs, delayMs, color, color2, mode }
//        · act 'impact' — 폭발 장판  { 같은 필드 + durMs(표시 시간) }
//        · act 'shake'  — 화면 흔들림 { power, ms }
//        · act 'phase' | 'enter' | 'victory' | 'wipe' | 'timeout' | 'leave' — 배너/연출 상태
//   ③ 다음 단계 RaksFx 1:1 타일 렌더러가 꽂히면 바로 그려지도록, 수신한 장판을 RaksFx 공개 메서드로 넘기는 훅을 둔다.
//      (지금 raks_mobs 의 RaksFx 에는 cataclysm 전용 타일이 없으므로 없으면 조용히 로그만 남긴다 — 합성음·파티클 없음)
//        · tele   circle→RaksFx.teleCircle(x,y,z,r,dur,delay,color) · ring→teleRing(inner,r) · cone→teleCone(r,halfDeg,dirRad)
//                 line→teleLine(x,y,z,len,w,dirRad,dur,delay,color) · square→teleSquare(r,...) · beam→beamStrike(...)
//        · impact circle→impactCircle · ring→impactRing(inner,r) · cone→impactCone(r,halfDeg,dirRad) · square→impactSquare
//      RaksFx 에 없던 함수는 fxLog 에 'pending' 으로 남아 다음 타일 렌더러가 이 로그/훅을 그대로 이어받는다.
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0 · global 새 키 없음(global.RpgBossSpore.cataclysmCli 속성만).
(function () {
  'use strict'

  var TAG = '[카타클리즘보스UI] '
  var CH = 'rrpg:boss_cataclysm_fx'
  var PKT = 'rrpg_boss_cataclysm_fx'
  var EVT_BOSSBAR = 'net.neoforged.neoforge.client.event.CustomizeGuiOverlayEvent$BossEventProgress'

  // 원작 Cataclysm 이 띄우는 보스바 이름(한글 우리 커스텀 이름 + 영문 기본 이름) — 정확히 일치할 때만 숨긴다
  var HIDDEN_NAMES = {
    '말레딕투스': 1, 'Maledictus': 1,
    '이그니스': 1, 'Ignis': 1,
    '스킬라': 1, 'Scylla': 1,
    '엔더가디언': 1, '엔더 가디언': 1, 'Ender Guardian': 1,
    '하빈저': 1, 'The Harbinger': 1, 'Harbinger': 1,
    '네더라이트몬스트로시티': 1, 'Netherite Monstrosity': 1,
    '고대유물': 1, 'Ancient Remnant': 1, 'Ancient Ancient Remnant': 1,
    '레비아탄': 1, 'The Leviathan': 1, 'Leviathan': 1
  }

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function num(v, def) {
    var n = Number(v)
    return isFinite(n) ? n : def
  }
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e1) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e1) {}
    if (typeof d.getInt === 'function') {
      try {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n2 = Number(d.getInt(key))
          if (isFinite(n2)) return n2
        }
      } catch (e2) {}
    }
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e3) {}
    return defVal
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var fxLog = []             // 최근 수신 이벤트 (QA · 다음 타일 렌더러 인계용)
  var FX_LOG_MAX = 240
  var banner = null          // { at, ms, title, sub, color }
  var shake = null           // { at, ms, power }
  var pendingCount = 0       // RaksFx 에 아직 없는 타일 (다음 단계 렌더러용 대기 수)
  var RaksFx = null
  try { RaksFx = Java.loadClass('com.raks.mobs.client.fx.RaksFx') } catch (eFxCls) { RaksFx = null }

  function pushLog(o) {
    fxLog.push(o)
    if (fxLog.length > FX_LOG_MAX) fxLog.shift()
  }
  // RaksFx 장판 호출 — 없던 함수는 false 를 돌려 pending 으로 남긴다
  function callRaksFx(kind, d, shape, x, y, z, r, inner, w, len, halfDeg, dirRad, durMs, delayMs, color, color2, mode) {
    if (!RaksFx) return false
    try {
      if (kind === 'impact') {
        if (shape === 'square') {
          if (typeof RaksFx.impactSquare === 'function') { RaksFx.impactSquare(x, y, z, r, durMs, delayMs, color, color2); return true }
          return false
        }
        if (shape === 'cone') {
          if (typeof RaksFx.impactCone === 'function') { RaksFx.impactCone(x, y, z, r, halfDeg, dirRad, durMs, delayMs, color); return true }
          return false
        }
        if (shape === 'ring') {
          if (typeof RaksFx.impactRing === 'function') { RaksFx.impactRing(x, y, z, inner, r, durMs, delayMs, color); return true }
          return false
        }
        if (typeof RaksFx.impactCircle === 'function') { RaksFx.impactCircle(x, y, z, r, durMs, delayMs, color); return true }
        return false
      }
      // tele
      if (shape === 'square') {
        if (typeof RaksFx.teleSquare === 'function') { RaksFx.teleSquare(x, y, z, r, durMs, delayMs, color, color2, mode); return true }
        return false
      }
      if (shape === 'ring') {
        if (typeof RaksFx.teleRing === 'function') { RaksFx.teleRing(x, y, z, inner, r, durMs, delayMs, color); return true }
        return false
      }
      if (shape === 'cone') {
        if (typeof RaksFx.teleCone === 'function') { RaksFx.teleCone(x, y, z, r, halfDeg, dirRad, durMs, delayMs, color); return true }
        return false
      }
      if (shape === 'line') {
        if (typeof RaksFx.teleLine === 'function') { RaksFx.teleLine(x, y, z, len, w, dirRad, durMs, delayMs, color); return true }
        return false
      }
      if (shape === 'beam') {
        if (typeof RaksFx.beamStrike === 'function') { RaksFx.beamStrike(x, y, z, r, inner, durMs, delayMs, color, color2); return true }
        return false
      }
      if (typeof RaksFx.teleCircle === 'function') { RaksFx.teleCircle(x, y, z, r, durMs, delayMs, color); return true }
      return false
    } catch (eFx) { warnOnce('raksfx', eFx); return false }
  }
  function applyFx(d, act) {
    var shape = dStr(d, 'shape', 'circle')
    var x = dNum(d, 'x', 0), y = dNum(d, 'y', 64), z = dNum(d, 'z', 0)
    var r = dNum(d, 'r', 1), inner = dNum(d, 'inner', 0), w = dNum(d, 'w', 1), len = dNum(d, 'len', r)
    var halfDeg = dNum(d, 'halfDeg', 60), dirRad = dNum(d, 'dirRad', 0)
    var durMs = dNum(d, 'durMs', act === 'tele' ? 1200 : 700), delayMs = dNum(d, 'delayMs', 0)
    var color = Math.floor(dNum(d, 'color', 0x6FD3FF)) & 0xFFFFFF
    var color2 = Math.floor(dNum(d, 'color2', 0xB8ECFF)) & 0xFFFFFF
    var mode = Math.floor(dNum(d, 'mode', 0))
    var ok = callRaksFx(act, d, shape, x, y, z, r, inner, w, len, halfDeg, dirRad, durMs, delayMs, color, color2, mode)
    if (!ok) pendingCount++
    pushLog({ act: act, boss: dStr(d, 'boss', ''), shape: shape, x: x, y: y, z: z, r: r, inner: inner, w: w, len: len, halfDeg: halfDeg, dirRad: dirRad, durMs: durMs, delayMs: delayMs, color: color, color2: color2, mode: mode, rendered: !!ok })
    return ok
  }

  // ── 패킷 처리 ──────────────────────────────────────────────────
  function onPacketData(d) {
    if (!d) return false
    var act = dStr(d, 'act', '')
    if (!act) return false
    if (act === 'tele' || act === 'impact') return applyFx(d, act)
    if (act === 'shake') {
      shake = { at: Date.now(), ms: Math.max(80, Math.min(600, dNum(d, 'ms', 260))), power: Math.max(0, Math.min(1.2, dNum(d, 'power', 0.6))) }
      pushLog({ act: 'shake', boss: dStr(d, 'boss', ''), power: shake.power, ms: shake.ms })
      return true
    }
    if (act === 'phase' || act === 'enter' || act === 'victory' || act === 'wipe' || act === 'timeout' || act === 'leave') {
      var ms = act === 'enter' ? 1600 : (act === 'victory' ? 4200 : 2800)
      banner = { at: Date.now(), ms: ms, title: dStr(d, 'title', ''), sub: dStr(d, 'sub', ''), color: Math.floor(dNum(d, 'color', 0x6FD3FF)) & 0xFFFFFF }
      pushLog({ act: act, boss: dStr(d, 'boss', ''), title: banner.title, sub: banner.sub })
      return true
    }
    return false
  }
  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return false
    return onPacketData(d)
  }
  function bannerInfo(now) {
    if (!banner) return null
    var t0 = (now === undefined) ? Date.now() : now
    var el = Math.max(0, t0 - banner.at)
    if (el >= banner.ms) { banner = null; return null }
    var a = 1
    var left = banner.ms - el
    if (left < 320) a = left / 320
    if (el < 150) a = Math.min(a, el / 150)
    return { title: banner.title, sub: banner.sub, color: banner.color, alpha: a }
  }
  function shakeInfo(now) {
    if (!shake) return null
    var t0 = (now === undefined) ? Date.now() : now
    var el = Math.max(0, t0 - shake.at)
    if (el >= shake.ms) { shake = null; return null }
    var k = 1 - el / shake.ms
    return { deg: shake.power * 1.4 * k * k, power: shake.power, t: el / shake.ms }
  }

  // ── 원작 Cataclysm 보스바 숨김 ─────────────────────────────────
  function hideCataclysmBossBar(event) {
    try {
      if (!event) return
      var be = null
      try { be = event.getBossEvent() } catch (e0) { be = null }
      if (!be) return
      var nm = ''
      try { nm = String(be.getName().getString()) } catch (e1) { try { nm = String(be.getName()) } catch (e2) { nm = '' } }
      if (!nm) return
      if (!HIDDEN_NAMES[nm]) return
      event.setCanceled(true)
    } catch (eC) {
      try { console.error(TAG + ' bossbar 오류: ' + eC) } catch (eL) {}
    }
  }

  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) { console.error(TAG + ' ' + CH + ' 수신기 등록 실패: ' + eNet) }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent(EVT_BOSSBAR, hideCataclysmBossBar)
    }
  } catch (eReg) {
    try { console.error(TAG + ' BossEventProgress 등록 실패: ' + eReg) } catch (eL2) {}
  }

  // ── QA · 다음 RaksFx 타일 렌더러가 이어받을 훅 — 기존 global.RpgBossSpore 속성만 채운다 ──
  try {
    if (typeof global !== 'undefined' && global && global.RpgBossSpore) {
      global.RpgBossSpore.cataclysmCli = {
        CH: CH,
        PKT: PKT,
        HIDDEN_NAMES: HIDDEN_NAMES,
        onPacketData: onPacketData,
        applyFx: applyFx,
        fxLog: function () { return fxLog.slice() },
        pendingCount: function () { return pendingCount },
        clear: function () { fxLog.length = 0; banner = null; shake = null; pendingCount = 0 },
        bannerInfo: bannerInfo,
        shakeInfo: shakeInfo,
        hideCataclysmBossBar: hideCataclysmBossBar
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '클라 v1 준비 완료 — 원작 Cataclysm 8종 보스바 숨김 · ' + CH + ' (' + PKT + ') 수신 · RaksFx 타일 훅 ' + (RaksFx ? '연결' : '대기(로그)'))
})()
