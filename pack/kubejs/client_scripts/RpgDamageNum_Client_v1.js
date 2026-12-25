// kubejs/client_scripts/RpgDamageNum_Client_v1.js
// 💥 RRPG 메이플 스타일 플로팅 데미지 숫자 — 클라이언트 렌더 (v2 · 2026-12-25)
//   필요: server_scripts/RpgDamageNum_Server_v1.js (raks:dmg_num)
//         assets/kubejs/textures/gui/dmg_maple_normal.png · dmg_maple_crit.png · dmg_maple_burst.png
//   참고: RRPG_NavPing_Client_v1.js 의 검증된 3D→2D 카메라 투영(camBasis · readCamera · FOV)을 같은 식으로 쓴다.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 서버가 보낸 { x, y, z, d, k:'n'|'c'|'s', s:스킬id, e:대상id } 를 받아
//     RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서만, 화면(Screen)·F1 숨김 상태가 아닐 때 그린다.
//   · 2026-12-25 형락님 제보("데미지 뜨는 게 이름표에 가려서 잘 안 보임" · "데미지 스타일 메이플꺼 똑같이 글씨체도"):
//       ① 자리 — 서버가 몹 몸통~가슴 높이(키의 0.45~0.65배) · 좌우 0.45~0.95블록 랜덤으로 보내므로
//          머리 위 이름표/체력바와 겹치지 않는다. 같은 대상 연타는 아래 STACK_OFF 로 더 흩뿌린다.
//       ② 최상단 레이어 — 이름표(RpgLevel_Client) · HUD 들도 RenderGuiEvent$Post 의 LOWEST 를 쓴다.
//          KubeJS 는 같은 우선순위 리스너를 스크립트 로드 순서(알파벳)대로 부르므로, 로드 때 등록하면
//          RpgDamageNum(알파벳 D)이 RpgLevel(L)보다 먼저 그려져 이름표에 덮인다.
//          → 리스너 등록을 첫 클라이언트 틱으로 미뤄(TOP_DEFER) 모든 로드-시점 리스너 뒤에 붙인다.
//            그래서 이름표 · 보스바 · 돈 HUD · 채팅 카드 위, 화면 맨 마지막에 숫자가 그려진다.
//       ③ 메이플 스타일 글씨체 — 마크 픽셀 5×8 글리프(g.fill) 대신, 메이플스토리 폰트(Maplestory Bold)로
//          만든 스프라이트 아틀라스(assets/kubejs/textures/gui/dmg_maple_*.png)를 g.blit 로 그린다.
//            · 일반 타격 : 둥글고 굵은 숫자 · 주황→황금 그라데이션 · 위쪽 밝은 노랑/흰 광택 ·
//                          두꺼운 다크 브라운 라운드 외곽선 + 드롭 섀도
//            · 치명타   : 1.40배 크게 · 핑크/화이트 코어→마젠타→네온 퍼플 · 흰 링 + 짙은 보라 이중 외곽선 ·
//                          팡! 터지는 12갈래 스타버스트(dmg_maple_burst.png)가 190ms 번쩍임
//            · 스킬 피해 : 일반과 같은 주황·황금 숫자 (치명타일 때만 보라)
//   · 모션: 전체 포물선 아크(일반 28px · 치명타 36px) + 가로 흐름, 자릿수마다
//           팝인 지연(DIGIT_POP_STAGGER) · 물결(WAVE_STAGGER/WAVE_DUR/WAVE_AMP) · 짝/홀 계단 높이(STEP)로
//           메이플처럼 자릿수가 엇갈리며 팡팡 뜬다. 0.85초(치명타 1.0초) 끝 38% 구간 페이드아웃
//           (페이드아웃은 RenderSystem.setShaderColor(1,1,1,alpha) 로 blit 알파를 낮춘다).
//   · 크기 — 일반 숫자 칸 높이 34 GUI px(잉크 ≈24px) · 치명타 1.40배(47.6px) · 스타버스트 126px 고정
//     (거리 무관). 2026-12-25 형락님 "3인칭일때 데미지뜨는 UI가 너무크다" → 3인칭(뒤/앞)에서만
//     THIRD_PERSON_SCALE 0.70배로 줄인다 (일반 23.8px · 치명타 33.3px · 스타버스트 88.2px).
//     1인칭은 기존 크기 그대로. 시점 판정 실패 시 기존 크기(1.0)로 그린다.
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
  // 0) 아틀라스 · 크기 · 모션 상수
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/'
  var ATLAS_NORMAL = { file: 'dmg_maple_normal.png', w: 658, h: 80, rl: null, ok: -1, retryAt: 0 }
  var ATLAS_CRIT = { file: 'dmg_maple_crit.png', w: 658, h: 80, rl: null, ok: -1, retryAt: 0 }
  var BURST = { file: 'dmg_maple_burst.png', w: 128, h: 128, rl: null, ok: -1, retryAt: 0 }
  var UV_H = 80              // 아틀라스 글리프 칸 높이(texture px)
  var DIGIT_H = 34           // 일반 숫자 칸 높이 (GUI px · 잉크 ≈ 24px · 1인칭 기준)
  var CRIT_SCALE = 1.40      // 치명타 1.40배 크게
  var THIRD_PERSON_SCALE = 0.70  // 3인칭 크기 배율 (일반 34→23.8px · 치명타 47.6→33.3px · 스타버스트 126→88.2px)
  var GLYPH_UV = {           // 숫자별 [u(아틀라스 x), w(칸 폭), adv(다음 칸까지 전진)] — texture px
    '0': [0, 70, 56], '1': [72, 52, 38], '2': [126, 65, 51], '3': [193, 65, 51], '4': [260, 69, 55],
    '5': [331, 61, 47], '6': [394, 65, 51], '7': [461, 60, 46], '8': [523, 68, 54], '9': [593, 65, 51]
  }
  var DUR = 850              // 일반 표시 시간(ms)
  var DUR_CRIT = 1000        // 치명타 표시 시간(ms)
  var POP_N_DUR = 130        // 일반 팝인 시간(ms)
  var POP_C_DUR = 200        // 치명타 팝인 시간(ms)
  var POP_N_START = 0.6      // 일반 팝인 시작 배율
  var POP_N_PEAK = 1.12      // 일반 팝인 최대 배율
  var POP_C_START = 0.5      // 치명타 팝인 시작 배율 (톡 튀는 0.5→1.35→1.0)
  var POP_C_PEAK = 1.35      // 치명타 팝인 최대 배율
  var DIGIT_POP_STAGGER = 12 // 자릿수 팝인 지연(ms) — 왼쪽부터 차례로 톡톡
  var WAVE_STAGGER = 24      // 자릿수 물결 지연(ms)
  var WAVE_DUR = 210         // 자릿수 물결 한 번 길이(ms)
  var WAVE_AMP_N = 7         // 일반 자릿수 물결 높이(px)
  var WAVE_AMP_C = 10        // 치명타 자릿수 물결 높이(px)
  var STEP_N = 2             // 일반 짝/홀 자릿수 계단 높이(px)
  var STEP_C = 3             // 치명타 짝/홀 자릿수 계단 높이(px)
  var ARC_N = 28             // 일반 포물선 최고 높이(px)
  var ARC_C = 36             // 치명타 포물선 최고 높이(px)
  var DRIFT_N = 14           // 가로 흐름 최대(px)
  var FADE_START = 0.62      // 이 비율부터 페이드아웃 시작
  var BURST_DUR = 190        // 치명타 스타버스트 번쩍임(ms)
  var BURST_START = 0.55     // 스타버스트 시작 배율
  var BURST_PEAK = 1.35      // 스타버스트 최대 배율
  var BURST_SIZE = 126       // 스타버스트 크기 (GUI px, 배율 1 기준)
  var MAX_POPUPS = 48
  var STACK_WINDOW = 280
  var STACK_OFF = [
    [0, 0], [-10, -4], [10, -4], [-18, -8], [18, -8], [0, -12]
  ]

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + ' Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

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
  // 2) 카메라 투영 (NavPing 과 같은 기저)
  // ══════════════════════════════════════════════════════════════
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
  // 시점 배율 — 3인칭(뒤/앞)이면 THIRD_PERSON_SCALE, 1인칭·판정 실패면 1.0 (기존 크기)
  function viewScale() {
    try {
      var opt = mc.options
      var ct = null
      if (opt && typeof opt.getCameraType === 'function') ct = opt.getCameraType()
      else if (opt && opt.cameraType !== undefined && typeof opt.cameraType !== 'function') ct = opt.cameraType
      if (ct !== null && ct !== undefined) {
        var name = String(ct)
        if (name.indexOf('THIRD_PERSON') >= 0) return THIRD_PERSON_SCALE
        if (name.indexOf('FIRST_PERSON') >= 0) return 1
      }
    } catch (e0) {}
    try {
      var cam = mc.gameRenderer.getMainCamera()
      if (cam && typeof cam.isDetached === 'function' && cam.isDetached()) return THIRD_PERSON_SCALE
    } catch (e1) {}
    return 1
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
  // 순수 계산 — QA 단위 검사용: 팝인 곡선 (1 = 원래 크기)
  function popCurveOf(age, isCrit) {
    var popDur = isCrit ? POP_C_DUR : POP_N_DUR
    var s0 = isCrit ? POP_C_START : POP_N_START
    var sp = isCrit ? POP_C_PEAK : POP_N_PEAK
    var a = Number(age)
    if (!(a > 0)) return s0
    if (a >= popDur) return 1
    var u = a / popDur
    if (u < 0.55) return s0 + (sp - s0) * (1 - Math.pow(1 - u / 0.55, 2))
    return sp + (1 - sp) * (1 - Math.pow(1 - (u - 0.55) / 0.45, 2))
  }
  // 순수 계산 — QA 단위 검사용: 팝업 하나의 시간 상태 (전체 배율 · 알파 · 포물선 오프셋)
  function popupState(ageMs, durMs, isCrit, vx) {
    var age = Number(ageMs)
    var dur = Number(durMs)
    var out = { t: 0, alpha: 1, scale: 1, pop: 1, dx: 0, dy: 0 }
    if (!(dur > 0) || age < 0) { out.alpha = 0; return out }
    var t = age / dur
    if (t > 1) t = 1
    out.t = t
    out.pop = popCurveOf(age, isCrit)
    out.scale = (isCrit ? CRIT_SCALE : 1) * out.pop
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
  // 자릿수 i 의 팝 배율 — 자릿수마다 DIGIT_POP_STAGGER 씩 늦게 톡톡 튄다
  function digitPop(i, age, isCrit) {
    var a2 = Number(age) - Number(i) * DIGIT_POP_STAGGER
    if (a2 < 0) a2 = 0
    return popCurveOf(a2, isCrit)
  }
  // 자릿수 i 의 세로 물결 + 계단 오프셋 (GUI px · 위가 음수)
  function digitWave(i, age, isCrit) {
    var amp = isCrit ? WAVE_AMP_C : WAVE_AMP_N
    var step = isCrit ? STEP_C : STEP_N
    var w = (Number(age) - Number(i) * WAVE_STAGGER) / WAVE_DUR
    var wv = 0
    if (w > 0 && w < 1) wv = -amp * Math.sin(Math.PI * w)
    return wv + (((Number(i) & 1) === 1) ? -step : 0)
  }
  // 치명타 스타버스트 상태
  function burstState(age) {
    var out = { show: false, scale: 1, alpha: 0 }
    var a = Number(age)
    if (!(a >= 0) || a >= BURST_DUR) return out
    var u = a / BURST_DUR
    out.show = true
    out.scale = BURST_START + (BURST_PEAK - BURST_START) * (1 - Math.pow(1 - u, 2))
    out.alpha = Math.pow(1 - u, 1.25)
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 텍스처 blit (알파 페이드 = RenderSystem.setShaderColor)
  // ══════════════════════════════════════════════════════════════
  //   NeoForge 1.21.1 RenderGuiEvent$Post 는 앞선 GUI 레이어가 남긴 GL 상태를 물려받아
  //   GL_BLEND 가 꺼져 있을 수 있다 (RpgHud_Client_v1.js 1.5.39 인게임 사고 · 같은 방어).
  //   → blit 전에 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,alpha) 를 명시하고,
  //     끝나면 원래 셰이더 색으로 되돌린다.
  function colorBegin(alpha) {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (e0) { prev = null }
    try { RenderSysCls.enableBlend() } catch (e1) { logOnce('blendOn', e1) }
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
    var a = Number(alpha)
    if (!(a >= 0)) a = 0
    if (a > 1) a = 1
    try { RenderSysCls.setShaderColor(1, 1, 1, a) } catch (e3) { logOnce('shaderColor', e3) }
    return prev
  }
  function colorEnd(prev) {
    if (!RenderSysCls) return
    if (prev && prev.length >= 4) {
      try { RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3]) } catch (e0) {}
    } else {
      try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (e1) {}
    }
    try { RenderSysCls.enableBlend() } catch (e2) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e3) {}
  }
  function rlOf(info) {
    if (info.rl) return info.rl
    if (!McRL) return null
    try {
      var rl = null
      if (typeof McRL.parse === 'function') rl = McRL.parse(TEX_BASE + info.file)
      else rl = new McRL(TEX_BASE + info.file)
      info.rl = rl
      return rl
    } catch (e) { logOnce('rl', e); return null }
  }
  function texReady(info) {
    if (info.ok === 1) return true
    var now = Date.now()
    if (info.ok === 0 && (now - info.retryAt) < 5000) return false
    var ok = false
    try {
      var rl = rlOf(info)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e) { ok = false }
    info.ok = ok ? 1 : 0
    info.retryAt = now
    return ok
  }
  function blitTex(g, rl, x, y, w, h, u, v, uw, vh, tw, th, alpha) {
    var a = Number(alpha)
    if (!(a > 0.004)) return false
    if (a > 1) a = 1
    if (!(w > 0) || !(h > 0) || !(uw > 0) || !(vh > 0)) return false
    var x0 = Math.round(x), y0 = Math.round(y)
    var w0 = Math.round(w), h0 = Math.round(h)
    if (!(w0 > 0)) w0 = 1
    if (!(h0 > 0)) h0 = 1
    var prev = colorBegin(a)
    var ok = false
    try {
      try {
        g.blit(rl, x0, y0, w0, h0, u, v, uw, vh, tw, th)
        ok = true
      } catch (e1) { logOnce('blit', e1) }
    } finally { colorEnd(prev) }
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 메이플 스타일 숫자 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBurst(g, cx, cy, age, alpha, vScale) {
    var bs = burstState(age)
    if (!bs.show) return
    if (!texReady(BURST)) return
    var rl = rlOf(BURST)
    if (!rl) return
    var s = BURST_SIZE * bs.scale * (vScale || 1)
    blitTex(g, rl, cx - s / 2, cy - s / 2, s, s, 0, 0, BURST.w, BURST.h, BURST.w, BURST.h, alpha * bs.alpha)
  }
  function drawNumber(g, p, cx, cy, age, alpha, vScale) {
    var text = p.text
    var n = text.length
    if (n <= 0 || alpha <= 0.004) return
    var isCrit = p.isCrit
    var at = isCrit ? ATLAS_CRIT : ATLAS_NORMAL
    if (!texReady(at)) return
    var rl = rlOf(at)
    if (!rl) return
    var baseScale = (isCrit ? CRIT_SCALE : 1) * (vScale || 1)
    var hNom = DIGIT_H * baseScale
    var k = hNom / UV_H
    var i, ch, gl
    var total = 0
    for (i = 0; i < n; i++) {
      ch = text.charAt(i)
      gl = GLYPH_UV[ch] || GLYPH_UV['0']
      total += (i === n - 1) ? gl[1] : gl[2]
    }
    var xCur = cx - (total * k) / 2
    for (i = 0; i < n; i++) {
      ch = text.charAt(i)
      gl = GLYPH_UV[ch] || GLYPH_UV['0']
      var pop = digitPop(i, age, isCrit)
      var hi = hNom * pop
      var kk = hi / UV_H
      var wi = gl[1] * kk
      var slotCx = xCur + (gl[1] * k) / 2
      var dy = digitWave(i, age, isCrit) * (vScale || 1)
      blitTex(g, rl, slotCx - wi / 2, cy + dy - hi / 2, wi, hi, gl[0], 0, gl[1], UV_H, at.w, at.h, alpha)
      xCur += gl[2] * k
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5) HUD 렌더 (RenderGuiEvent$Post · 첫 틱에 LOWEST 로 맨 마지막 등록)
  // ══════════════════════════════════════════════════════════════
  function drawPopups(g, now) {
    var i, p, age, st, v, cx, cy
    var size = screenSize(g)
    var w = size.w, h = size.h
    var cam = readCamera()
    if (!isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) return
    var vScale = viewScale()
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
      if (p.isCrit) drawBurst(g, cx, cy, age, st.alpha, vScale)
      drawNumber(g, p, cx, cy, age, st.alpha, vScale)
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

  // ★ 최상단 레이어 (2026-12-25) — 등록을 첫 클라이언트 틱으로 미룬다.
  //   KubeJS 는 (RenderGuiEvent$Post · LOWEST) 리스너 하나에 스크립트별 콜백을 로드 순서(알파벳)로 담는다.
  //   로드 때 등록하면 RpgDamageNum(D) 이 RpgLevel(L · 몬스터 이름표)보다 먼저 그려져 이름표에 덮인다.
  //   첫 틱은 모든 클라 스크립트가 로드된 뒤이므로, 그때 등록하면 리스트 맨 끝 = 화면 맨 마지막에 그려진다.
  var TOP_DEFER = true
  var hudRegistered = false
  function registerHudNow() {
    if (hudRegistered) return
    hudRegistered = true
    try {
      NativeEvents.onEvent('LOWEST', POST_EVENT, function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onHud(event) } catch (e) { logOnce('hud', e) }
        })
      } catch (e2) {
        logOnce('hudReg', e2)
      }
    }
  }
  if (!TOP_DEFER) registerHudNow()

  // 틱 — 첫 틱에 HUD 등록(TOP_DEFER) · 1초마다 만료 팝업 정리
  var tickN = 0
  var tickHookOK = false
  try {
    if (ClientEvents.tick) {
      ClientEvents.tick(function () {
        if (!hudRegistered) registerHudNow()
        tickN++
        if (tickN % 20 !== 0) return
        try { prune(Date.now()) } catch (e) { logOnce('tick', e) }
      })
      tickHookOK = true
    }
  } catch (eTick) {}
  if (!tickHookOK) registerHudNow()

  console.info(TAG + '클라 v2 준비 완료 (메이플 스타일 아틀라스 숫자 · 일반 주황→황금 / 치명타 1.40배 보라·스타버스트 · 자릿수 물결 · 최상단 레이어)')
})()
