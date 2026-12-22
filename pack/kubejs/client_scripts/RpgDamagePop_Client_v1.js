// kubejs/client_scripts/RpgDamagePop_Client_v1.js
// ⚔️ RRPG 데미지 숫자 팝업 — 클라이언트 렌더 (v1 · 2026-12-22)
//   필요: server_scripts/RpgDamagePop_Server_v1.js (rpg:dmg_pop)
//   참고: RRPG_NavPing_Client_v1.js 의 검증된 3D→2D 카메라 투영(camBasis · readCamera · FOV)을
//         같은 식으로 쓴다.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 서버가 보낸 { x, y, z, d, k:'n'|'c'|'s', s:스킬id, e:대상id } 를 받아
//     RRPG 차원(kubejs:rrpg)에서만, 화면(Screen)·F1 숨김 상태가 아닐 때 그린다.
//   · 대상 월드 좌표를 카메라 기준으로 3D→2D 투영해, 0.85초(치명타 0.9초) 동안
//     위로 34px 부드럽게 떠오르며 끝부분에서 서서히 사라진다.
//   · 종류별 색: 일반 = 아이보리(#FFF4E0) · 치명타 = 금/주황(#FFBF45, "치명 -48") ·
//     스킬 = 하늘(#8FD8FF). 굵게 보이려고 글자를 두 번 덧그리지 않는다(가짜 bold 금지).
//   · 같은 대상을 0.4초 안에 여러 번 때리면(다중 사격·회전 베기 등) 좌우/위 오프셋을
//     돌려 가며 겹치지 않게 띄운다. 동시 최대 48개, 만료된 것은 매 프레임/틱 정리.
//   · 생활 월드에서는 그리지 않고, 차원을 나가면 목록을 비운다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//               블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var TAG = '[RPG뎀지팝] '
  var DIM = (R && R.DIM) ? R.DIM : 'kubejs:rrpg'
  var CH_DMG = 'rpg:dmg_pop'
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  var DEG = Math.PI / 180
  var DEFAULT_FOV = 70
  var DUR = 850
  var DUR_CRIT = 900
  var RISE = 34
  var MAX_POPUPS = 48
  var STACK_WINDOW = 420
  var STACK_OFF = [
    [0, 0], [-16, -5], [16, -5], [-28, -10], [28, -10], [0, -15], [-16, -23], [16, -23]
  ]
  var COL_NORMAL = (0xFFFFF4E0 | 0)
  var COL_CRIT = (0xFFFFBF45 | 0)
  var COL_SKILL = (0xFF8FD8FF | 0)

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 수신 — 팝업 목록 관리
  // ══════════════════════════════════════════════════════════════
  var POPUPS = []
  var LAST_STACK = {}   // 대상 키 → { at, n } 겹침 오프셋 순번

  function dataNum(d, key, defVal) {
    if (!d) return defVal
    var v = NaN
    try { v = Number(d.getDouble(key)) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(d[key]) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(d.getInt(key)) } catch (e2) { v = NaN } }
    return isNaN(v) ? defVal : v
  }
  function dataStr(d, key) {
    if (!d) return ''
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e0) { s = '' }
    if (!s) { try { s = String(d[key] === undefined || d[key] === null ? '' : d[key]) } catch (e1) { s = '' } }
    if (s === 'null' || s === 'undefined') s = ''
    return s
  }
  function onPacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var x = dataNum(d, 'x', NaN), y = dataNum(d, 'y', NaN), z = dataNum(d, 'z', NaN)
      var dmg = dataNum(d, 'd', 0)
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return
      if (!(dmg > 0)) return
      if (Math.abs(x) > 30000000 || Math.abs(z) > 30000000) return
      var kind = dataStr(d, 'k')
      if (kind !== 'c' && kind !== 's') kind = 'n'
      var skillId = dataStr(d, 's')
      var entId = Math.floor(dataNum(d, 'e', -1))
      var now = Date.now()
      // 겹침 오프셋 — 같은 대상(+같은 자리)에 0.42초 안에 또 들어오면 다음 순번
      var skey = entId >= 0 ? ('e' + entId) : (Math.round(x * 2) + '|' + Math.round(z * 2))
      var prevStack = LAST_STACK[skey]
      var n = 0
      if (prevStack && now - prevStack.at < STACK_WINDOW) n = prevStack.n + 1
      LAST_STACK[skey] = { at: now, n: n }
      var off = STACK_OFF[n % STACK_OFF.length]
      POPUPS.push({
        x: x, y: y, z: z, dmg: Math.round(dmg), kind: kind, skillId: skillId,
        entId: entId, at: now, dur: kind === 'c' ? DUR_CRIT : DUR,
        offX: off[0], offY: off[1]
      })
      if (POPUPS.length > MAX_POPUPS) POPUPS.shift()
      if (Object.keys(LAST_STACK).length > 120) {
        var k
        for (k in LAST_STACK) { if (now - LAST_STACK[k].at > STACK_WINDOW) delete LAST_STACK[k] }
      }
    } catch (e) { logOnce('packet', e) }
  }
  try {
    NetworkEvents.dataReceived(CH_DMG, function (event) { onPacket(event) })
  } catch (eReg1) { console.error(TAG + ' rpg:dmg_pop 등록 실패: ' + eReg1) }

  function prune(now) {
    var w = 0
    var i, p
    for (i = 0; i < POPUPS.length; i++) {
      p = POPUPS[i]
      if (now - p.at < p.dur) { POPUPS[w] = p; w++ }
    }
    POPUPS.length = w
  }
  function clearAll() {
    POPUPS.length = 0
    LAST_STACK = {}
  }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { clearAll() })
  } catch (eLogin) {}

  // ══════════════════════════════════════════════════════════════
  // 2) 그리기 도우미 · 카메라 투영 (NavPing 과 같은 기저)
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
  }
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  var widthCache = {}
  var widthCacheN = 0
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    if (widthCacheN > 400) { widthCache = {}; widthCacheN = 0 }
    widthCache[s] = w
    widthCacheN++
    return w
  }
  function withAlpha(rgb, a) {
    var aa = Math.round(Number(a) || 0)
    if (aa < 0) aa = 0
    if (aa > 255) aa = 255
    return ((aa << 24) | (rgb & 0xFFFFFF)) | 0
  }
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  function camBasis(yawDeg, pitchDeg) {
    var yaw = (Number(yawDeg) || 0) * DEG
    var pitch = (Number(pitchDeg) || 0) * DEG
    var cp = Math.cos(pitch)
    var fx = -Math.sin(yaw) * cp
    var fy = -Math.sin(pitch)
    var fz = Math.cos(yaw) * cp
    var rl = Math.sqrt(fz * fz + fx * fx)
    var rx, rz
    if (rl < 1e-6) { rx = -Math.cos(yaw); rz = -Math.sin(yaw); rl = 1 }
    else { rx = -fz / rl; rz = fx / rl }
    var ux = 0 * fz - rz * fy
    var uy = rz * fx - rx * fz
    var uz = rx * fy - 0 * fx
    return { fx: fx, fy: fy, fz: fz, rx: rx, ry: 0, rz: rz, ux: ux, uy: uy, uz: uz }
  }
  function vecX(v) {
    try { if (v && typeof v.x === 'function') { var a = Number(v.x()); if (isFinite(a)) return a } } catch (e0) {}
    try { var b = Number(v.x); if (isFinite(b)) return b } catch (e1) {}
    return NaN
  }
  function vecY(v) {
    try { if (v && typeof v.y === 'function') { var a = Number(v.y()); if (isFinite(a)) return a } } catch (e0) {}
    try { var b = Number(v.y); if (isFinite(b)) return b } catch (e1) {}
    return NaN
  }
  function vecZ(v) {
    try { if (v && typeof v.z === 'function') { var a = Number(v.z()); if (isFinite(a)) return a } } catch (e0) {}
    try { var b = Number(v.z); if (isFinite(b)) return b } catch (e1) {}
    return NaN
  }
  function readFov() {
    var fov = DEFAULT_FOV
    try {
      var opt = mc.options
      if (opt && typeof opt.fov === 'function') {
        var oi = opt.fov()
        var fv = NaN
        if (oi && typeof oi.get === 'function') fv = Number(oi.get())
        else fv = Number(oi)
        if (isFinite(fv) && fv >= 20 && fv <= 130) fov = fv
      }
    } catch (e0) {}
    return fov
  }
  function readCamera() {
    var out = { x: NaN, y: NaN, z: NaN, yaw: 0, pitch: 0, fov: readFov() }
    try {
      var cam = mc.gameRenderer.getMainCamera()
      if (cam) {
        var p = cam.getPosition()
        out.x = vecX(p); out.y = vecY(p); out.z = vecZ(p)
        out.yaw = Number(cam.getYRot()) || 0
        out.pitch = Number(cam.getXRot()) || 0
        if (isFinite(out.x) && isFinite(out.y) && isFinite(out.z)) return out
      }
    } catch (e1) {}
    try {
      var pl = mc.player
      var ep = pl.getEyePosition()
      out.x = vecX(ep); out.y = vecY(ep); out.z = vecZ(ep)
      out.yaw = Number(pl.getYRot()) || 0
      out.pitch = Number(pl.getXRot()) || 0
    } catch (e2) {}
    return out
  }
  function clientDimId() {
    var __now = Date.now()
    var __c = (typeof global !== 'undefined' && global) ? global.__rrpgDimCache : null
    if (__c && (__now - __c.at) < 250) return __c.id
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    try { if (typeof global !== 'undefined' && global) global.__rrpgDimCache = { id: out, at: __now } } catch (eC) {}
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // 순수 계산 — QA 단위 검사용 (팝업 하나의 화면 좌표·투명도)
  //   q: { px, py, pz, camX, camY, camZ, yaw, pitch, fov, w, h, t }
  //   반환: { visible, x, y, depth, alpha, rise }
  function projectPopup(px, py, pz, camX, camY, camZ, yaw, pitch, fov, w, h, t, offX, offY) {
    var out = { visible: false, x: 0, y: 0, depth: 0, alpha: 1, rise: 0 }
    if (!(w > 0) || !(h > 0)) return out
    var dx = px - camX, dy = py - camY, dz = pz - camZ
    var b = camBasis(yaw, pitch)
    var zr = dx * b.fx + dy * b.fy + dz * b.fz
    out.depth = zr
    if (zr <= 0.15) return out
    var xr = dx * b.rx + dy * b.ry + dz * b.rz
    var yr = dx * b.ux + dy * b.uy + dz * b.uz
    var f = Number(fov)
    if (!(f >= 20 && f <= 130)) f = DEFAULT_FOV
    var tanH = Math.tan(f * DEG / 2)
    var aspect = w / h
    var ndcX = (xr / zr) / (tanH * aspect)
    var ndcY = (yr / zr) / tanH
    if (ndcX < -1.15 || ndcX > 1.15 || ndcY < -1.15 || ndcY > 1.15) return out
    var tt = Number(t)
    if (!(tt >= 0)) tt = 0
    if (tt > 1) tt = 1
    var e = 1 - Math.pow(1 - tt, 3)           // easeOutCubic
    var rise = RISE * e
    var alpha = 1
    if (tt > 0.6) alpha = 1 - (tt - 0.6) / 0.4
    if (alpha < 0) alpha = 0
    if (alpha > 1) alpha = 1
    out.visible = true
    out.x = w / 2 + ndcX * (w / 2) + (Number(offX) || 0)
    out.y = h / 2 - ndcY * (h / 2) + (Number(offY) || 0) - rise
    out.alpha = alpha
    out.rise = rise
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 3) HUD 렌더 (RenderGuiEvent$Post · LOWEST — 다른 HUD 뒤)
  // ══════════════════════════════════════════════════════════════
  function drawPopups(g, font, now) {
    var i, p, age, t, v, text, rgb, col, w0, sc, pop, cx, cy
    var size = screenSize(g)
    var w = size.w, h = size.h
    var cam = readCamera()
    if (!isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) return
    var drawn = 0
    for (i = 0; i < POPUPS.length && drawn < MAX_POPUPS; i++) {
      p = POPUPS[i]
      age = now - p.at
      if (age < 0 || age >= p.dur) continue
      t = age / p.dur
      v = projectPopup(p.x, p.y, p.z, cam.x, cam.y, cam.z, cam.yaw, cam.pitch, cam.fov, w, h, t, p.offX, p.offY)
      if (!v.visible || v.alpha <= 0.01) continue
      if (p.kind === 'c') {
        text = '치명 -' + p.dmg
        rgb = COL_CRIT
      } else if (p.kind === 's') {
        text = '-' + p.dmg
        rgb = COL_SKILL
      } else {
        text = '-' + p.dmg
        rgb = COL_NORMAL
      }
      col = withAlpha(rgb, Math.round(v.alpha * 255))
      // 등장 직후 90ms 동안 살짝 커지며 나타난다 (치명타는 처음부터 조금 크게)
      pop = 0.86 + 0.14 * Math.min(1, age / 90)
      sc = (p.kind === 'c' ? 1.16 : 1.0) * pop
      w0 = strWidth(font, text)
      cx = Math.round(v.x - (w0 * sc) / 2)
      cy = Math.round(v.y)
      // 치명타 — 글자를 복제하지 않고 위·아래 얇은 금빛 광택 라인만 더한다
      if (p.kind === 'c') {
        var glA = Math.round(v.alpha * 150)
        fillRect(g, cx - 2, cy - 4, w0 * sc + 4, 1, withAlpha(0xFFFFD166, glA))
        fillRect(g, cx - 2, cy + Math.round(9 * sc), w0 * sc + 4, 1, withAlpha(0xFFFFD166, glA))
      }
      try {
        g.pose().pushPose()
        g.pose().translate(cx, cy, 0)
        g.pose().scale(sc, sc, 1)
        drawStr(g, font, text, 0, 0, col, true)
        g.pose().popPose()
      } catch (ePose) {
        try { g.pose().popPose() } catch (ePose2) {}
        drawStr(g, font, text, cx, cy, col, true)
      }
      drawn++
    }
  }

  function onHud(event) {
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    try { if (mc.screen != null) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var now = Date.now()
    if (!isRrpgClient()) { if (POPUPS.length > 0) clearAll(); return }
    if (POPUPS.length === 0) return
    prune(now)
    if (POPUPS.length === 0) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    drawPopups(g, font, now)
  }

  function registerHud() {
    try {
      NativeEvents.onEvent('LOWEST', POST_EVENT, function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onHud(event) } catch (e) { logOnce('hud', e) }
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerHud()

  // 틱 정리 — 화면을 안 그리는 동안에도 만료 팝업을 1초마다 털어 둔다
  var tickN = 0
  try {
    if (ClientEvents.tick) {
      ClientEvents.tick(function () {
        tickN++
        if (tickN % 20 !== 0) return
        try { prune(Date.now()) } catch (e) { logOnce('tick', e) }
      })
    }
  } catch (eTick) {}

  console.info(TAG + '클라 v1 준비 완료 (3D→2D 투영 · 0.85~0.9초 상승 페이드 · 일반/치명타/스킬 색 · 다중 타격 겹침 오프셋)')
})()
