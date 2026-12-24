// kubejs/client_scripts/RpgDamageNum_Client_v1.js
// 💥 RRPG 플로팅 픽셀 데미지 숫자 — 클라이언트 렌더 (v1 · 2026-12-24)
//   필요: server_scripts/RpgDamageNum_Server_v1.js (raks:dmg_num)
//   참고: RRPG_NavPing_Client_v1.js 의 검증된 3D→2D 카메라 투영(camBasis · readCamera · FOV)을
//         같은 식으로 쓴다.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 서버가 보낸 { x, y, z, d, k:'n'|'c'|'s', s:스킬id, e:대상id } 를 받아
//     RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서만, 화면(Screen)·F1 숨김 상태가 아닐 때 그린다.
//   · 숫자 0~9 는 마크 폰트가 아니라 이 파일에 박힌 5×8 픽셀 글리프로 그린다 (g.fill 사각형).
//       · 굵고 또렷한 두꺼운 흰 외곽선(#FFFFFF · 1칸 두께) + 위→아래 그라데이션.
//       · 일반 타격 : 빨강 → 주황 → 황금 (#E62E2D → #FF6B2B → #FFE066)  ← 사진 1000030627 (위 빨강·아래 주황금)
//       · 치명타   : 1.45배 크게 · 보라 → 마젠타 → 연분홍 (#7A1FFF → #C94BFF → #FFB3FF) ← 사진 1000030654
//       · 스킬 피해: 일반과 같은 주황·빨강 숫자 (치명타일 때만 보라)
//   · 모션: 톡 튀는 팝인(일반 0.60→1.12→1.0 · 치명타 0.50→1.35→1.0) + 짧은 포물선 아크
//           (위로 솟았다 내려오며 옆으로 살짝 흐름) + 0.85초(치명타 1.0초) 끝 38% 구간 페이드아웃.
//   · 같은 대상을 0.28초 안에 여러 번 때리면 좌우/위 오프셋을 돌려 가며 겹치지 않게 띄운다.
//     동시 최대 48개, 만료된 것은 틱마다 정리. 생활 월드에서는 그리지 않고 차원을 나가면 목록을 비운다.
//   · 새 단축키 · 새 아이템 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  var TAG = '[RPG뎀지숫자] '
  var DIM = (R && R.DIM) ? R.DIM : ((S && S.DIM) ? S.DIM : 'kubejs:rrpg')
  var CH_DMG = 'raks:dmg_num'
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  var DEG = Math.PI / 180
  var DEFAULT_FOV = 70

  // ══════════════════════════════════════════════════════════════
  // 0) 픽셀 글리프 · 색 · 모션 상수
  // ══════════════════════════════════════════════════════════════
  var GW = 5                 // 글리프 가로 칸
  var GH = 8                 // 글리프 세로 칸
  var CELL = 3               // 1칸 = 3 GUI px (일반 숫자 높이 = (8+2)·3 = 30px + 외곽선)
  var GAP = 1                // 숫자 사이 간격 = 흰 외곽선 1칸
  var CRIT_SCALE = 1.45      // 치명타 1.45배 크게
  var DUR = 850              // 일반 표시 시간(ms)
  var DUR_CRIT = 1000        // 치명타 표시 시간(ms)
  var POP_N_DUR = 130        // 일반 팝인 시간(ms)
  var POP_C_DUR = 200        // 치명타 팝인 시간(ms)
  var POP_N_START = 0.6      // 일반 팝인 시작 배율
  var POP_N_PEAK = 1.12      // 일반 팝인 최대 배율
  var POP_C_START = 0.5      // 치명타 팝인 시작 배율 (톡 튀는 0.5→1.35→1.0)
  var POP_C_PEAK = 1.35      // 치명타 팝인 최대 배율
  var ARC_N = 28             // 일반 포물선 최고 높이(px)
  var ARC_C = 36             // 치명타 포물선 최고 높이(px)
  var DRIFT_N = 14           // 가로 흐름 최대(px)
  var FADE_START = 0.62      // 이 비율부터 페이드아웃 시작
  var MAX_POPUPS = 48
  var STACK_WINDOW = 280
  var STACK_OFF = [
    [0, 0], [-10, -4], [10, -4], [-18, -8], [18, -8], [0, -12]
  ]
  var OUTLINE_RGB = 0xFFFFFF
  // 3색 스톱: [위, 가운데, 아래]
  var PAL_NORMAL = [[0xE6, 0x2E, 0x2D], [0xFF, 0x6B, 0x2B], [0xFF, 0xE0, 0x66]]
  var PAL_CRIT = [[0x7A, 0x1F, 0xFF], [0xC9, 0x4B, 0xFF], [0xFF, 0xB3, 0xFF]]

  // 0~9 픽셀 글리프 (5칸 × 8행)
  var GLYPHS = {
    '0': ['01110', '10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '10000', '11111'],
    '3': ['01110', '10001', '00001', '00110', '00001', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010', '00010'],
    '5': ['11111', '10000', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['01110', '10000', '10000', '11110', '10001', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00001', '00010', '01100']
  }

  // 숫자별 패턴 표 — fill(8행 문자열) · ring(위아래 1칸씩 더한 10행 · 바깥 외곽선만)
  //   안쪽 구멍(0·4·6·8·9 의 빈칸)은 외곽선을 칠하지 않고 배경이 비쳐 보이게 둔다.
  var PAT = {}
  function glyphOn(rows, r, c) {
    if (r < 0 || r >= GH || c < 0 || c >= GW) return false
    return rows[r].charAt(c) === '1'
  }
  function buildPat(ch) {
    var src = GLYPHS[ch] || GLYPHS['0']
    var RW = GW + 2
    var RH = GH + 2
    var mask = []
    var reach = []
    var r, c
    for (r = 0; r < RH; r++) {
      var mrow = []
      var rrow = []
      for (c = 0; c < RW; c++) {
        mrow.push(glyphOn(src, r - 1, c - 1))
        rrow.push(false)
      }
      mask.push(mrow)
      reach.push(rrow)
    }
    // 바깥(테두리)에서 빈칸을 따라 번져 나간다 — 안쪽 구멍은 닿지 못한다
    var stack = []
    function pushCell(rr, cc) {
      if (rr < 0 || rr >= RH || cc < 0 || cc >= RW) return
      if (mask[rr][cc] || reach[rr][cc]) return
      reach[rr][cc] = true
      stack.push(rr * RW + cc)
    }
    for (c = 0; c < RW; c++) { pushCell(0, c); pushCell(RH - 1, c) }
    for (r = 0; r < RH; r++) { pushCell(r, 0); pushCell(r, RW - 1) }
    while (stack.length > 0) {
      var cur = stack.pop()
      var cr = Math.floor(cur / RW)
      var cc2 = cur - cr * RW
      pushCell(cr - 1, cc2); pushCell(cr + 1, cc2); pushCell(cr, cc2 - 1); pushCell(cr, cc2 + 1)
    }
    // 외곽선 = 바깥에서 닿은 빈칸 중 글리프와 8방향으로 맞닿은 칸
    var ring = []
    for (r = 0; r < RH; r++) {
      var line = ''
      for (c = 0; c < RW; c++) {
        var isRing = false
        if (!mask[r][c] && reach[r][c]) {
          for (var dr = -1; dr <= 1 && !isRing; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var nr = r + dr, nc = c + dc
              if (nr >= 0 && nr < RH && nc >= 0 && nc < RW && mask[nr][nc]) { isRing = true; break }
            }
          }
        }
        line += isRing ? '1' : '0'
      }
      ring.push(line)
    }
    return { fill: src, ring: ring, rw: RW, rh: RH }
  }
  function rowColorsOf(pal) {
    var out = []
    var r, t, a, b, k, col
    for (r = 0; r < GH; r++) {
      t = r / (GH - 1)
      if (t <= 0.5) { a = pal[0]; b = pal[1]; k = t / 0.5 }
      else { a = pal[1]; b = pal[2]; k = (t - 0.5) / 0.5 }
      col = ((Math.round(a[0] + (b[0] - a[0]) * k) << 16) |
             (Math.round(a[1] + (b[1] - a[1]) * k) << 8) |
             Math.round(a[2] + (b[2] - a[2]) * k))
      out.push(col)
    }
    return out
  }
  (function initGlyphs() {
    var d
    for (d = 0; d <= 9; d++) PAT[String(d)] = buildPat(String(d))
  })()
  var ROW_NORMAL = rowColorsOf(PAL_NORMAL)
  var ROW_CRIT = rowColorsOf(PAL_CRIT)
  var RG = ROW_NORMAL.length

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + ' Minecraft 인스턴스를 얻지 못했습니다.'); return }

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
  function hash01(seed) {
    var v = Math.sin(Number(seed) * 12.9898 + 78.233) * 43758.5453
    return v - Math.floor(v)
  }
  function digitTextOf(dmg) {
    var v = Math.round(Number(dmg) || 0)
    if (v < 1) v = 1
    var s = String(v)
    if (s.length > 8) s = s.substring(0, 8)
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
      // 겹침 오프셋 — 같은 대상에 0.28초 안에 또 들어오면 다음 순번
      var skey = entId >= 0 ? ('e' + entId) : (Math.round(x * 2) + '|' + Math.round(z * 2))
      var prevStack = LAST_STACK[skey]
      var n = 0
      if (prevStack && now - prevStack.at < STACK_WINDOW) n = prevStack.n + 1
      LAST_STACK[skey] = { at: now, n: n }
      var off = STACK_OFF[n % STACK_OFF.length]
      var text = digitTextOf(dmg)
      var isCrit = kind === 'c'
      var seed = (entId + 3) * 131 + text.length * 17 + Math.round(dmg * 10) + (now % 100003)
      POPUPS.push({
        x: x, y: y, z: z, dmg: Math.round(dmg), text: text, kind: kind, skillId: skillId,
        entId: entId, at: now, dur: isCrit ? DUR_CRIT : DUR, isCrit: isCrit,
        offX: off[0], offY: off[1], vx: (hash01(seed) * 2 - 1) * DRIFT_N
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
  } catch (eReg1) { console.error(TAG + ' raks:dmg_num 등록 실패: ' + eReg1) }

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
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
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
  // 카메라/엔티티 yaw·pitch — KubeJS 2101.7.2 리맵(getYRot→getYaw) 탈을 피해 순서대로 시도
  function rotYawOf(obj) {
    var v = NaN
    try { if (obj && typeof obj.getYRot === 'function') v = Number(obj.getYRot()) } catch (e0) { v = NaN }
    if (!isFinite(v)) { try { if (obj && typeof obj.getYaw === 'function') v = Number(obj.getYaw()) } catch (e1) { v = NaN } }
    if (!isFinite(v)) { try { if (obj && obj.yRot !== undefined && typeof obj.yRot !== 'function') v = Number(obj.yRot) } catch (e2) { v = NaN } }
    if (!isFinite(v)) { try { if (obj && obj.yaw !== undefined && typeof obj.yaw !== 'function') v = Number(obj.yaw) } catch (e3) { v = NaN } }
    return isFinite(v) ? v : NaN
  }
  function rotPitchOf(obj) {
    var v = NaN
    try { if (obj && typeof obj.getXRot === 'function') v = Number(obj.getXRot()) } catch (e0) { v = NaN }
    if (!isFinite(v)) { try { if (obj && typeof obj.getPitch === 'function') v = Number(obj.getPitch()) } catch (e1) { v = NaN } }
    if (!isFinite(v)) { try { if (obj && obj.xRot !== undefined && typeof obj.xRot !== 'function') v = Number(obj.xRot) } catch (e2) { v = NaN } }
    if (!isFinite(v)) { try { if (obj && obj.pitch !== undefined && typeof obj.pitch !== 'function') v = Number(obj.pitch) } catch (e3) { v = NaN } }
    return isFinite(v) ? v : NaN
  }
  function readCamera() {
    var out = { x: NaN, y: NaN, z: NaN, yaw: 0, pitch: 0, fov: readFov() }
    try {
      var cam = mc.gameRenderer.getMainCamera()
      if (cam) {
        var p = cam.getPosition()
        out.x = vecX(p); out.y = vecY(p); out.z = vecZ(p)
        var cy = rotYawOf(cam), cp = rotPitchOf(cam)
        out.yaw = isFinite(cy) ? cy : 0
        out.pitch = isFinite(cp) ? cp : 0
        if (isFinite(out.x) && isFinite(out.y) && isFinite(out.z)) return out
      }
    } catch (e1) {}
    try {
      var pl = mc.player
      var ep = pl.getEyePosition()
      out.x = vecX(ep); out.y = vecY(ep); out.z = vecZ(ep)
      var py = rotYawOf(pl), pp = rotPitchOf(pl)
      out.yaw = isFinite(py) ? py : 0
      out.pitch = isFinite(pp) ? pp : 0
    } catch (e2) {}
    return out
  }
  var __dimCache = null // 파일별 차원 캐시 (global 대입은 클라 스크립트에서 크래시)
  function clientDimId() {
    var __now = Date.now()
    var __c = __dimCache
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
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // 순수 계산 — QA 단위 검사용: 월드 좌표 → 화면 좌표 (투영만)
  //   반환: { visible, x, y, depth }
  function projectPoint(px, py, pz, camX, camY, camZ, yaw, pitch, fov, w, h) {
    var out = { visible: false, x: 0, y: 0, depth: 0 }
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
    out.visible = true
    out.x = w / 2 + ndcX * (w / 2)
    out.y = h / 2 - ndcY * (h / 2)
    return out
  }
  // 순수 계산 — QA 단위 검사용: 팝업 하나의 시간 상태 (배율 · 알파 · 포물선 오프셋)
  function popupState(ageMs, durMs, isCrit, vx) {
    var age = Number(ageMs)
    var dur = Number(durMs)
    var out = { t: 0, alpha: 1, scale: 1, dx: 0, dy: 0 }
    if (!(dur > 0) || age < 0) { out.alpha = 0; return out }
    var t = age / dur
    if (t > 1) t = 1
    out.t = t
    var popDur = isCrit ? POP_C_DUR : POP_N_DUR
    var s0 = isCrit ? POP_C_START : POP_N_START
    var sp = isCrit ? POP_C_PEAK : POP_N_PEAK
    var pop = 1
    if (age < popDur) {
      var u = age / popDur
      if (u < 0.55) pop = s0 + (sp - s0) * (1 - Math.pow(1 - u / 0.55, 2))
      else pop = sp + (1 - sp) * (1 - Math.pow(1 - (u - 0.55) / 0.45, 2))
    }
    out.scale = (isCrit ? CRIT_SCALE : 1) * pop
    var arc = isCrit ? ARC_C : ARC_N
    out.dy = -4 * arc * t * (1 - t)
    out.dx = (Number(vx) || 0) * t
    var alpha = 1
    if (t > FADE_START) alpha = 1 - (t - FADE_START) / (1 - FADE_START)
    if (alpha < 0) alpha = 0
    if (alpha > 1) alpha = 1
    out.alpha = alpha
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 픽셀 숫자 그리기
  // ══════════════════════════════════════════════════════════════
  // 로컬 칸(col,row) → 화면 사각형 (앵커 cx,cy 중심 · 배율 sc)
  function cellFill(g, ox, oy, sc, col, row, cw, chh, color) {
    var x0 = Math.round(ox + col * CELL * sc)
    var y0 = Math.round(oy + row * CELL * sc)
    var x1 = Math.round(ox + (col + cw) * CELL * sc)
    var y1 = Math.round(oy + (row + chh) * CELL * sc)
    if (!(x1 > x0) || !(y1 > y0)) return
    try { g.fill(x0, y0, x1, y1, color | 0) } catch (e) {}
  }
  // 한 줄 문자열에서 '1' 이 이어진 구간을 찾아 그립니다
  //   row = 칸 줄(로컬), palRow = 그라데이션 행(0..7 · 외곽선은 -1)
  function drawRowRuns(g, ox, oy, sc, rowStr, baseCol, row, palRow, palette, colorFixed, alphaByte) {
    var n = rowStr.length
    var c = 0
    while (c < n) {
      if (rowStr.charAt(c) !== '1') { c++; continue }
      var start = c
      while (c < n && rowStr.charAt(c) === '1') c++
      var col = colorFixed >= 0 ? withAlpha(colorFixed, alphaByte) : withAlpha(palette[palRow] | 0, alphaByte)
      cellFill(g, ox, oy, sc, baseCol + start, row, c - start, 1, col)
    }
  }
  function drawNumber(g, text, isCrit, cx, cy, sc, alpha) {
    var n = text.length
    if (n <= 0) return
    var pal = isCrit ? ROW_CRIT : ROW_NORMAL
    var alphaByte = Math.round(alpha * 255)
    if (alphaByte <= 0) return
    var step = GW + GAP
    var totalW = (n * step + 1) * CELL
    var totalH = (GH + 2) * CELL
    var ox = cx - (totalW * sc) / 2
    var oy = cy - (totalH * sc) / 2
    var i, k, r, pat, rowStr, base
    // (1) 두꺼운 흰 외곽선 — 먼저 깔고
    for (i = 0; i < n; i++) {
      pat = PAT[text.charAt(i)] || PAT['0']
      base = i * step
      for (k = 0; k < pat.rh; k++) {
        rowStr = pat.ring[k]
        if (rowStr.indexOf('1') < 0) continue
        drawRowRuns(g, ox, oy, sc, rowStr, base, k, -1, pal, OUTLINE_RGB, alphaByte)
      }
    }
    // (2) 그라데이션 숫자 — 위에 덮습니다
    for (i = 0; i < n; i++) {
      pat = PAT[text.charAt(i)] || PAT['0']
      base = i * step + 1
      for (r = 0; r < GH; r++) {
        rowStr = pat.fill[r]
        drawRowRuns(g, ox, oy, sc, rowStr, base, r + 1, r, pal, -1, alphaByte)
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) HUD 렌더 (RenderGuiEvent$Post · LOWEST — 다른 HUD 뒤)
  // ══════════════════════════════════════════════════════════════
  function drawPopups(g, now) {
    var i, p, age, st, v, cx, cy
    var size = screenSize(g)
    var w = size.w, h = size.h
    var cam = readCamera()
    if (!isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) return
    var drawn = 0
    for (i = 0; i < POPUPS.length && drawn < MAX_POPUPS; i++) {
      p = POPUPS[i]
      age = now - p.at
      if (age < 0 || age >= p.dur) continue
      st = popupState(age, p.dur, p.isCrit, p.vx)
      if (st.alpha <= 0.01) continue
      v = projectPoint(p.x, p.y, p.z, cam.x, cam.y, cam.z, cam.yaw, cam.pitch, cam.fov, w, h)
      if (!v.visible) continue
      cx = v.x + st.dx + p.offX
      cy = v.y + st.dy + p.offY
      drawNumber(g, p.text, p.isCrit, cx, cy, st.scale, st.alpha)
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
    drawPopups(g, now)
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

  console.info(TAG + '클라 v1 준비 완료 (5×8 픽셀 숫자 · 흰 외곽선 · 일반 빨강→주황→황금 / 치명타 1.45배 보라→마젠타 · 포물선 아크 · 0.85~1.0초 페이드)')
})()
