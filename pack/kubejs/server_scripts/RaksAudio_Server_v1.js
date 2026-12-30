// kubejs/server_scripts/RaksAudio_Server_v1.js
// 🔊 18번 — 사운드 개별 볼륨 설정: 서버 쪽 수신·플레이어별 배율 (v1 · 2026-12-30 · main only)
//
// ── 하는 일 ────────────────────────────────────────────────────────
//   · 클라이언트(RaksAudio_Client_v1.js)가 저장한 raks_audio_prefs.json 을 채널 'raks_audio:prefs' 로 받아
//     플레이어 UUID 별로 기억한다(접속할 때마다 다시 보내 주고, 서버 재시작 뒤에는 persistentData 에서 복구).
//   · 서버가 내는 소리(낚시·보스/전투·알림/시스템·생활/제작)의 도우미가 `global.RaksAudio.srv` 로
//     플레이어별 배율을 곱해 재생한다. 로컬 파일 수정이 필요한 파일의 기존 호출처만 한 줄씩 연결했다.
//   · 배율 = 전체(master) × 카테고리, 0(음소거·0%)이면 아예 재생하지 않는다. 받기 전·파싱 실패 = 100%(1.0).
//
// ── 월드 브로드캐스트 배율 (playAt) ───────────────────────────────
//   원래 `level.playSound(null, x,y,z, ev, src, vol, pitch)` 는 바닐라가 vol×16 블록 안 플레이어에게
//   ClientboundSoundPacket(위치·거리 감쇠 포함)을 보낸다. 그 수신자 집합은 그대로 두고,
//   각 플레이어의 배율만 곱한 같은 위치의 패킷을 직접 보낸다 (플레이어별로 다른 볼륨이 가능).
//   패킷 생성이 실패하면 `playNotifySound`(검증된 4인자 바닐라 API)로, 그것도 안 되면 원래 브로드캐스트로 폴백.
//
// ── 네트워크 채널 ─────────────────────────────────────────────────
//   받음: 'raks_audio:prefs'  ← client_scripts/RaksAudio_Client_v1.js sendData
//   보냄: 없음 (서버 → 클라 채널 없음)

(() => {
  var RA = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
  var TAG = '[RaksAudioSrv] '
  if (!RA) { try { console.error(TAG + 'startup_scripts/RaksAudio_Shared_v1.js 가 먼저 로드되어야 합니다') } catch (e0) {} return }

  var CFG_NBT = 'raks_audio_prefs'
  var store = {}   // uuid → prefs (sanitize 된 객체)

  function warnOnce(key, err) {
    var k = String(key || '')
    if (warnOnce[k]) return
    warnOnce[k] = true
    try { console.error(TAG + '[' + k + '] ' + err) } catch (e0) {}
  }

  function uuidOf(p) {
    if (!p) return ''
    try { var u = p.uuid; if (u !== undefined && u !== null) return String(u) } catch (e0) {}
    try { var u2 = p.getUUID(); if (u2 !== undefined && u2 !== null) return String(u2) } catch (e1) {}
    try { var u3 = p.getStringUuid(); if (u3) return String(u3) } catch (e2) {}
    return ''
  }

  // persistentData 에 문자열 하나만 저장한다 (접속 때 클라가 다시 보내므로 보조 복구용)
  function persist(p, prefs) {
    try {
      if (!p || !p.persistentData) return
      p.persistentData.putString(CFG_NBT, JSON.stringify(RA.toWire(prefs)))
    } catch (e0) { warnOnce('persist', e0) }
  }
  function restore(p) {
    try {
      if (!p || !p.persistentData) return null
      var s = String(p.persistentData.getString(CFG_NBT) || '')
      if (!s) return null
      return RA.fromWire(JSON.parse(s))
    } catch (e0) { return null }
  }

  function prefsOf(p) {
    var u = uuidOf(p)
    if (!u) return RA.defaults()
    var cur = store[u]
    if (cur) return cur
    var r = restore(p)
    if (r) { store[u] = r; return r }
    return RA.defaults()
  }

  // 최종 배율 (0~1) — 마스터·카테고리 음소거/0% 면 0
  function scale(p, cat) {
    try {
      var prefs = prefsOf(p)
      var e = Number(RA.eff(prefs, cat))
      if (!isFinite(e) || e < 0) return 1
      if (e > 1) return 1
      return e
    } catch (e0) { return 1 }
  }

  // 기본 음량에 배율을 곱한 값 (0 이상, NaN 방지)
  function volume(p, cat, baseVol) {
    var b = Number(baseVol)
    if (!isFinite(b) || b < 0) b = 1
    return b * scale(p, cat)
  }

  // ── 클래스 (전부 지연 로드 · 실패해도 원래 소리가 나도록) ─────────
  var PacketCls = null
  var HolderCls = null
  var SoundEventCls = null
  var RLCls = null
  var SoundSourceCls = null
  var clsTried = {}

  function loadCls(key, name) {
    if (clsTried[key]) return clsTried[key] === true ? loadClsCache[key] : null
    clsTried[key] = true
    try { loadClsCache[key] = Java.loadClass(name) } catch (e0) { loadClsCache[key] = null }
    return loadClsCache[key]
  }
  var loadClsCache = {}

  function soundSource(name) {
    var S = loadCls('src', 'net.minecraft.sounds.SoundSource')
    if (!S) return null
    try { var v = S[name]; return (v === undefined || v === null) ? null : v } catch (e0) { return null }
  }

  function eventOfId(id) {
    var A = loadCls('se', 'net.minecraft.sounds.SoundEvent')
    var R = loadCls('rl', 'net.minecraft.resources.ResourceLocation')
    if (!A || !R) return null
    try {
      var rl = null
      try { rl = R.parse(String(id)) } catch (e0) { rl = null }
      if (!rl) return null
      return A.createVariableRangeEvent(rl)
    } catch (e1) { return null }
  }

  // 한 플레이어에게 소리 하나 — 원래 위치 그대로 패킷(거리 감쇠 유지) → 실패 시 playNotifySound
  function sendTo(p, ev, src, x, y, z, vol, pitch) {
    if (!p || !ev) return false
    var P = loadCls('pkt', 'net.minecraft.network.protocol.game.ClientboundSoundPacket')
    var H = loadCls('holder', 'net.minecraft.core.Holder')
    if (P && H) {
      try {
        var holder = H.direct(ev)
        var seed = Math.floor(Math.random() * 2147483647)
        var pkt = new P(holder, src, Number(x), Number(y), Number(z), Number(vol), Number(pitch), seed)
        try {
          var conn = p.connection
          if (conn && typeof conn.send === 'function') { conn.send(pkt); return true }
        } catch (eConn) {}
      } catch (ePkt) { warnOnce('pkt', ePkt) }
    }
    try {
      if (typeof p.playNotifySound === 'function') {
        p.playNotifySound(ev, src, Number(vol), Number(pitch))
        return true
      }
    } catch (eN) {}
    return false
  }

  // 플레이어 한 명 전용 알림음 + 배율 (원래 playNotifySound 를 쓰던 호출처용)
  function playNotify(p, ev, src, baseVol, pitch, cat) {
    if (!p || !ev) return false
    if (!src) src = soundSource('PLAYERS')
    var sc = scale(p, cat)
    if (sc <= 0) return true   // 음소거/0% → 재생하지 않음(처리됨)
    var b = Number(baseVol)
    if (!isFinite(b) || b <= 0) b = 1
    try {
      if (typeof p.playNotifySound === 'function') {
        p.playNotifySound(ev, src, b * sc, Number(pitch))
        return true
      }
    } catch (e0) {}
    return false
  }

  function dimKey(lv) {
    if (!lv) return ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') d = d()
      if (d === undefined || d === null) return ''
      try { if (typeof d.location === 'function') return String(d.location()) } catch (e0) {}
      return String(d)
    } catch (e1) {}
    try { return String(lv.dimension) } catch (e2) {}
    return ''
  }

  function playersOf(server) {
    var out = []
    if (!server) return out
    var src = null
    try { src = server.players } catch (e0) { src = null }
    if (!src) { try { src = server.playerList.players } catch (e1) { src = null } }
    if (!src) return out
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { out.push(pl) })
      }
    } catch (e2) {}
    return out
  }

  function serverOfLevel(level) {
    if (!level) return null
    try { var s = level.server; if (s) return s } catch (e0) {}
    try { var s2 = level.getServer(); if (s2) return s2 } catch (e1) {}
    return null
  }

  // 월드 브로드캐스트(위치 기준) — 받던 사람 집합은 그대로, 각자 배율만 곱해 보낸다.
  //   반환 true = 처리함(보냈거나 전원 음소거). false = 못 함 → 호출처가 원래 방식으로 폴백.
  function playAt(level, x, y, z, ev, src, baseVol, pitch, cat) {
    if (!level || !ev) return false
    if (!src) src = soundSource('PLAYERS')
    var vol = Number(baseVol)
    if (!isFinite(vol) || vol <= 0) vol = 1
    var pt = Number(pitch)
    if (!isFinite(pt) || pt <= 0) pt = 1
    var nx = Number(x), ny = Number(y), nz = Number(z)
    if (!isFinite(nx) || !isFinite(ny) || !isFinite(nz)) return false
    var handled = false
    try {
      var srv = serverOfLevel(level)
      var list = playersOf(srv)
      if (list.length > 0) {
        var dim = dimKey(level)
        var rad = Math.max(16, vol * 16)   // 바닐라 Level.playSound 송출 반경 = 16 × volume
        var rad2 = rad * rad
        for (var i = 0; i < list.length; i++) {
          var q = list[i]
          if (!q) continue
          var qlv = null
          try { qlv = q.level } catch (eL) { qlv = null }
          var qdim = qlv ? dimKey(qlv) : ''
          if (dim && qdim && dim !== qdim) continue
          var dx = Number(q.x) - nx
          var dy = Number(q.y) - ny
          var dz = Number(q.z) - nz
          if (!isFinite(dx) || !isFinite(dy) || !isFinite(dz)) continue
          if (dx * dx + dy * dy + dz * dz > rad2) continue
          handled = true
          var sc = scale(q, cat)
          if (sc <= 0) continue
          sendTo(q, ev, src, nx, ny, nz, vol * sc, pt)
        }
      }
    } catch (eA) { warnOnce('playAt', eA) }
    return handled
  }

  // 사운드 id 문자열 버전 (RpgBossVoid 의 /playsound 명령 대체) — 같은 차원·반경 안 플레이어에게만
  function playAtId(server, soundId, baseVol, pitch, x, y, z, dimId, radius, cat, srcName) {
    if (!server || !soundId) return false
    var ev = eventOfId(soundId)
    if (!ev) return false
    var src = soundSource(srcName || 'HOSTILE')
    var vol = Number(baseVol)
    if (!isFinite(vol) || vol <= 0) vol = 1
    var pt = Number(pitch)
    if (!isFinite(pt) || pt <= 0) pt = 1
    var nx = Number(x), ny = Number(y), nz = Number(z)
    if (!isFinite(nx) || !isFinite(ny) || !isFinite(nz)) return false
    var lim = Number(radius)
    if (!isFinite(lim) || lim <= 0) lim = 80
    var lim2 = lim * lim
    var list = playersOf(server)
    if (list.length === 0) return false
    var handled = false
    for (var i = 0; i < list.length; i++) {
      var q = list[i]
      if (!q) continue
      var qlv = null
      try { qlv = q.level } catch (eL) { qlv = null }
      var qdim = qlv ? dimKey(qlv) : ''
      if (dimId && qdim && String(dimId) !== qdim) continue
      var dx = Number(q.x) - nx
      var dy = Number(q.y) - ny
      var dz = Number(q.z) - nz
      if (!isFinite(dx) || !isFinite(dy) || !isFinite(dz)) continue
      if (dx * dx + dy * dy + dz * dz > lim2) continue
      handled = true
      var sc = scale(q, cat)
      if (sc <= 0) continue
      sendTo(q, ev, src, nx, ny, nz, vol * sc, pt)
    }
    return handled
  }

  // ── 수신: 클라이언트가 저장한 환경설정 ───────────────────────────
  try {
    NetworkEvents.dataReceived(String(RA.CHANNEL), function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        if (!p) { try { p = event.getPlayer() } catch (e1) { p = null } }
        var u = uuidOf(p)
        if (!u) return
        var data = null
        try { data = event.data } catch (e2) { data = null }
        if (!data) return
        var prefs = RA.fromWire(data)
        prefs.updatedAt = Date.now()
        store[u] = prefs
        persist(p, prefs)
      } catch (eR) { warnOnce('recv', eR) }
    })
  } catch (eReg) { warnOnce('reg', eReg) }

  // 접속 시 persistentData 에 남은 설정을 메모리에 올려 둔다 (클라가 다시 보내기 전 공백 방지)
  try {
    PlayerEvents.loggedIn(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        var u = uuidOf(p)
        if (!u) return
        if (!store[u]) {
          var r = restore(p)
          if (r) store[u] = r
        }
      } catch (eL) { warnOnce('login', eL) }
    })
  } catch (eLogin) { warnOnce('reglogin', eLogin) }

  RA.srv = {
    VERSION: 1,
    scale: scale,
    volume: volume,
    playNotify: playNotify,
    playAt: playAt,
    playAtId: playAtId,
    prefsOf: prefsOf,
    // QA 용 (게임에서 쓰지 않음)
    _store: store
  }

  try { console.info(TAG + '사운드 개별 볼륨 — 채널 ' + RA.CHANNEL + ' 수신 준비 완료') } catch (eInfo) {}
})()
