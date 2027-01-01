// kubejs/client_scripts/RpgLevel_Client_v1.js
// ⚔️ RRPG RPG 레벨 시스템 — 클라이언트 (v2 · 2026-12-24 이름표 거리/에임 조건)
//   필요: kubejs/startup_scripts/RpgLevel_Shared_v1.js
//         kubejs/server_scripts/RpgLevel_Server_v1.js
//
//   · 서버가 rpg:mobs 패킷으로 보낸 몹 레벨(엔티티ID:레벨)을 받아 머리 위에
//     이름표 + 체력바를 직접 그린다. (Remnants 이름표는 RRPG 에서 꺼져 있어 중복되지 않는다.)
//   · 2026-12-25 1000030660 스타일 + 3D 월드 좌표 고정: 머리 위 +0.80 블록 고정점을 실제 FOV·카메라 각도로 투영하고
//     크기는 깊이(zr) 기준 월드 크기로 고정 — 깔끔한 이름 · "Lv.X [갑옷 아이콘] 수치 (%)" · 얇고 둥근 빨간 알약 체력바.
//   · 2026-12-24 형락님 표시 규칙 ("멀리서는 안 뜨고 에임 가져다두면 뜨고 가까이가면 자동으로 뜸"):
//       - 멀리 & 에임 없음 : 완전 숨김 (그리지 않음)
//       - 에임(크로스헤어) : 20블록 이내 · 이름 + 체력바만 (Lv·방어력·수치 없음)
//       - 근접            : 7블록 이내 · 풀 정보 (이름 · Lv · 방어력 · 체력바/수치) — 에임 없어도 자동
//       - 보스(가상 체력 풀·최대 체력 250+) : 기존처럼 24블록 안에서 항상 풀 정보
//       - 피격 직후 5초 : 에임 없이도 이름 + 체력바 유지 (전투 중 깜빡임 방지)
//   · 벽 뒤는 가림 검사로 숨긴다 · 길들인 개체는 이름표 없음
//     (서버가 레벨 접두사를 떼므로 자동으로 사라진다).
//   · 레벨 색상: 내 레벨과 비슷하면 흰색 · 3~4 높으면 노랑 · 5 이상 높으면 빨강 ·
//     5 이상 낮으면 회색. 내 레벨은 서버 상태(rpg:state)로 받는다.
//   · 플레이어 상태 수신 + 능력치 탭(Menu_Client)이 쓰는 다리(global.RpgLevel.cli) 제공.
//   · 2026-12-26: 자체 몹 위 이름표+체력바 그리기 OFF (MOB_HEALTHBAR_ENABLED=false) — 형락님
//     "우리 체력바 일단 빼고 Kubejsrpg처럼 체력바 모드 넣어보자" → HealthBars 모드(Fuzs)로 대체.
//     레벨·경험치·스탯·rpg:mobs/rpg:state 수신·R.cli 는 100% 그대로. 다시 켜려면 플래그만 true.
//   · 2026-12-30: 기존 HealthBars 모드 체력바(이름·체력 수치·에메랄드 캡슐)는 그대로 두고,
//     그 바 바로 아래에 [갑옷 아이콘] 방어력 (감소%) 한 줄만 덧그린다 (onArmorHud · 모드 좌표 그대로 복제).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!R) {
    console.error('[RPG레벨] kubejs/startup_scripts/RpgLevel_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG레벨] '
  var DIM = R.DIM
  var SHOW_DIST = 24          // 보스·피격 유지 상한 (기존 표시 거리)
  var AIM_DIST = 20           // 에임(크로스헤어) 시 표시 거리
  var CLOSE_DIST = 7          // 근접 자동 표시 거리 — 에임 없어도 풀 정보
  var HIT_HOLD_MS = 5000      // 피격 직후 이름표 유지 시간
  var DEG = Math.PI / 180
  // 2026-12-25 3D 월드 고정 빌보드 — 설계 px 1칸 = 월드 몇 블록인지 (깊이 zr 기준 px/블록에 곱해 화면 배율로 쓴다)
  //   480×270 · zr 10블록 · FOV70 → pxPerBlock 19.3 → 0.023 × 19.3 = 0.44 (이름표 폭 약 1.5~2블록)
  //   화면 해상도·GUI 배율과 무관하게 월드 물체와 같은 상대 크기로 보인다.
  //   2026-12-25 형락님 "가까이가면 너무 커 좀 줄이자" — 기존의 약 0.62배로 축소 + 근거리 최대 배율 상한.
  var PLATE_WORLD_UNIT = 0.023
  var PLATE_WORLD_UNIT_AIM = 0.020
  var PLATE_MAX_SCALE = 1.85        // ≥ 2.4블록 부터는 이 배율로 고정(코앞에서 과도하게 커지지 않게)
  var PLATE_MAX_SCALE_AIM = 1.50    // 에임 이름표 · ≥ 2.2블록 부터 고정
  // ── 2026-12-26: 우리 자체 몹 위 이름표+체력바 그리기 OFF ─────────────────
  //   형락님 "우리 체력바 일단 빼고 Kubejsrpg처럼 체력바 모드 넣어보자" → KubejsRPG 가 쓰는
  //   HealthBars 모드(Fuzs · pack/mods/healthbars-v21.1.1-mc1.21.1+neoforge.jar)로 대체.
  //   · 끄는 범위: 몹 위 이름표+체력바 표시(onHud JS 폴백 + raks_mobs 자바 렌더러 RpgNameplateRenderer 로의 틱 push)뿐.
  //   · 유지: 레벨·경험치·스탯 계산/저장(서버) · rpg:mobs 수신(mobLevels/mobVitals) · rpg:state/myState · R.cli 능력치 탭 연동 100%.
  //   · 다시 켜려면 이 값을 true 로 — 자바 렌더러는 push 를 받을 때만 그리므로 함께 되살아난다.
  var MOB_HEALTHBAR_ENABLED = false

  var C = {
    ink: (0xE61A1710 | 0),
    bg: (0xB3141A18 | 0),
    border: (0xFF8E9A5B | 0),
    cream: (0xFFF4F1EA | 0),
    yellow: (0xFFF2C94C | 0),
    red: (0xFFFF6B5E | 0),
    grey: (0xFFB8B2A4 | 0),
    hp: (0xFFE5484D | 0),
    hpLow: (0xFFF2C94C | 0),
    hpBg: (0xFF2A0D10 | 0),
    hpEdge: (0xE60E0608 | 0),
    hpText: (0xFFFFF9EC | 0),
    def: (0xFFD7E3EC | 0)
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── 플레이어 상태 ──────────────────────────────────────────────
  var myState = null
  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key))
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }
  function request(act, stat, extra) {
    try {
      var pl = mc.player
      if (pl && typeof pl.sendData === 'function') {
        var payload = { act: String(act || 'sync'), stat: String(stat || ''), token: String(extra || '') }
        pl.sendData(R.CH.REQUEST, payload)
        return true
      }
    } catch (e) { logOnce('request', e) }
    return false
  }
  try {
    NetworkEvents.dataReceived(R.CH.STATE, function (event) {
      try {
        var d = event.data
        myState = {
          level: Math.min(R.MAX_LEVEL, Math.max((R.MIN_LEVEL !== undefined ? R.MIN_LEVEL : 0), Math.floor(nbtNum(d, 'level', 0)))),
          exp: Math.max(0, Math.floor(nbtNum(d, 'exp', 0))),
          need: Math.max(0, Math.floor(nbtNum(d, 'need', 0))),
          points: Math.max(0, Math.floor(nbtNum(d, 'points', 0))),
          str: Math.max(0, Math.floor(nbtNum(d, 'str', 0))),
          vit: Math.max(0, Math.floor(nbtNum(d, 'vit', 0))),
          agi: Math.max(0, Math.floor(nbtNum(d, 'agi', 0))),
          luk: Math.max(0, Math.floor(nbtNum(d, 'luk', 0))),
          inRrpg: nbtNum(d, 'inRrpg', 0) !== 0,
          job: '',
          mana: Math.max(0, Math.floor(nbtNum(d, 'mana', 0))),
          manaMax: Math.max(0, Math.floor(nbtNum(d, 'manaMax', 0))),
          jobCooldownMin: Math.max(0, Math.floor(nbtNum(d, 'jobCooldownMin', 0))),
          adv: '',
          advUnlocked: nbtNum(d, 'advUnlocked', 0) !== 0,
          bossCleared: nbtNum(d, 'bossCleared', 0) !== 0,
          advTickets: Math.max(0, Math.floor(nbtNum(d, 'advTickets', 0))),
          statTickets: Math.max(0, Math.floor(nbtNum(d, 'statTickets', 0))),
          jobTickets: Math.max(0, Math.floor(nbtNum(d, 'jobTickets', 0))),
          skillTickets: Math.max(0, Math.floor(nbtNum(d, 'skillTickets', 0))),
          spInvested: Math.max(0, Math.floor(nbtNum(d, 'spInvested', 0))),
          critChance: nbtNum(d, 'critChance', 0),
          critDmg: nbtNum(d, 'critDmg', 1.5),
          cdr: nbtNum(d, 'cdr', 0),
          manaRegen: nbtNum(d, 'manaRegen', 0)
        }
        try { myState.job = String(d.getString('job') || '') } catch (eJob) {
          try { myState.job = String(d.job || '') } catch (eJob2) {}
        }
        try {
          myState.adv = String(d.getString('adv') || '')
        } catch (eAdv) {
          try { myState.adv = String(d.adv || '') } catch (eAdv2) {}
        }
      } catch (e) { logOnce('state', e) }
    })
  } catch (eReg) { console.error(TAG + 'rpg:state 등록 실패: ' + eReg) }

  var mobLevels = {}
  var mobListRaw = ''
  // 가상 체력 풀(보스 등) — 서버가 id:level:hp:max 로 보내온 표시용 실제 HP
  var mobVitals = {}
  var mobLevelsAt = 0
  // 피격 감지 — 체력 감소(hurtTime)를 보면 5초간 이름표를 유지한다
  var lastHpSeen = {}
  var hitUntil = {}
  var mapsPrunedAt = 0
  try {
    NetworkEvents.dataReceived(R.CH.MOBS, function (event) {
      try {
        var d = event.data
        var list = ''
        try { list = String(d.getString('list') || '') } catch (e0) { list = String(d.list || '') }
        var next = {}
        var nextVital = {}
        if (list) {
          var parts = list.split(',')
          for (var i = 0; i < parts.length; i++) {
            var kv = parts[i].split(':')
            if (kv.length >= 2) next[kv[0]] = Number(kv[1]) || 0
            if (kv.length >= 4) {
              var vMax = Number(kv[3]) || 0
              if (vMax > 0) nextVital[kv[0]] = { hp: Math.max(0, Number(kv[2]) || 0), max: vMax }
            }
          }
        }
        mobLevels = next
        mobListRaw = list
        mobVitals = nextVital
        mobLevelsAt = Date.now()
      } catch (e) { logOnce('mobs', e) }
    })
  } catch (eRegM) { console.error(TAG + 'rpg:mobs 등록 실패: ' + eRegM) }

  try {
    R.cli.state = function () { return myState }
    R.cli.request = function (act, stat, extra) { return request(act, stat, extra) }
    R.cli.sync = function () { return request('sync', '') }
  } catch (eCli) {}

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function (event) {
        myState = null
        mobLevels = {}
        mobListRaw = ''
        mobVitals = {}
        lastHpSeen = {}
        hitUntil = {}
        mapsPrunedAt = 0
        request('sync', '')
      })
    }
  } catch (eLogin) {}

  // ── 그리기 도우미 (RRPG_NavPing_Client 와 같은 방식) ────────────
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

  // ── 카메라 · 투영 (NavPing camBasis 와 같은 기저) ───────────────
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
  // 2026-12-25: 옵션 FOV 대신 게임이 실제로 쓰는(질주·이동속도·효과 보정이 들어간) 그 프레임의 FOV 를 읽는다.
  //   옵션값만 쓰면 달릴 때 화면이 넓어지는 만큼 이름표 위치가 밀려 "시선 따라 흔들"리는 것처럼 보였다.
  function readFov(partialTick) {
    var fov = 70
    try {
      var gr = mc.gameRenderer
      if (gr && typeof gr.getFov === 'function') {
        var cam = null
        try { cam = gr.getMainCamera() } catch (eC) {}
        var pt = Number(partialTick)
        if (!isFinite(pt)) pt = 1
        if (cam) {
          var f2 = Number(gr.getFov(cam, pt, true))
          if (isFinite(f2) && f2 >= 10 && f2 <= 150) return f2
        }
      }
    } catch (eG) {}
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
  function partialTickOf(event) {
    try {
      if (event && typeof event.getPartialTick === 'function') {
        var p = Number(event.getPartialTick())
        if (isFinite(p)) return p
      }
    } catch (e0) {}
    try {
      var t = mc.getTimer()
      if (t) {
        try { var a = Number(t.getGameTimeDeltaPartialTick(true)); if (isFinite(a)) return a } catch (e1) {}
        try { var b = Number(t.getGameTimeDeltaPartialTick(false)); if (isFinite(b)) return b } catch (e2) {}
        try { var c = Number(t.getFrameTime()); if (isFinite(c)) return c } catch (e3) {}
      }
    } catch (e4) {}
    return 1
  }
  function readCamera(partialTick) {
    var out = { x: NaN, y: NaN, z: NaN, yaw: 0, pitch: 0, fov: readFov(partialTick) }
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
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    return { w: sw, h: sh }
  }

  // 벽 가림 검사 — 실패하면 보이는 것으로 친다 (이름표가 아예 사라지는 것보다 낫다)
  var ClipContextCls = null
  var Vec3Cls = null
  var clipTried = false
  function occluded(cam, tx, ty, tz) {
    try {
      if (!clipTried) {
        clipTried = true
        try { ClipContextCls = Java.loadClass('net.minecraft.world.level.ClipContext') } catch (e0) { ClipContextCls = null }
        try { Vec3Cls = Java.loadClass('net.minecraft.world.phys.Vec3') } catch (e1) { Vec3Cls = null }
      }
      if (!ClipContextCls || !Vec3Cls || !mc.level || !mc.player) return false
      var from = new Vec3Cls(cam.x, cam.y, cam.z)
      var to = new Vec3Cls(tx, ty, tz)
      var ctx = new ClipContextCls(from, to,
        ClipContextCls.Block.COLLIDER, ClipContextCls.Fluid.NONE, mc.player)
      var hit = mc.level.clip(ctx)
      if (!hit) return false
      var type = ''
      try { type = String(hit.getType()) } catch (e2) {}
      if (type !== 'BLOCK') return false
      var loc = null
      try { loc = hit.getLocation() } catch (e3) {}
      if (!loc) return true
      var hx = vecX(loc), hy = vecY(loc), hz = vecZ(loc)
      var dx = hx - tx, dy = hy - ty, dz = hz - tz
      // 몹 몸통 바로 앞 블록에 닿은 정도면 가린 것으로 보지 않는다
      return (dx * dx + dy * dy + dz * dz) > 0.64
    } catch (e) {
      return false
    }
  }

  function levelColor(mobLevel) {
    var my = myState ? myState.level : 1
    var diff = mobLevel - my
    if (diff >= 5) return C.red
    if (diff >= 3) return C.yellow
    if (diff <= -5) return C.grey
    return C.cream
  }

  // ── 방어력 · 에임 판정 (2026-12-24) ────────────────────────────
  var AttrsCls = null
  var attrsTried = false
  function defenseOf(ent, mobLevel, bossLike) {
    var v = NaN
    try {
      if (!attrsTried) {
        attrsTried = true
        try { AttrsCls = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (e0) { AttrsCls = null }
      }
      if (AttrsCls) {
        // 2027-01-01 RRPG 몹·보스 방어력 채널 = ARMOR_TOUGHNESS (바닐라 ARMOR 는 0으로 막혀 있다)
        var h = AttrsCls.ARMOR_TOUGHNESS
        if (h !== undefined && h !== null && typeof ent.getAttributeValue === 'function') {
          v = Number(ent.getAttributeValue(h))
        }
      }
    } catch (e1) { v = NaN }
    if (bossLike) {
      if (!isFinite(v) || v < 0) v = 0
      return v
    }
    var lvArmor = 0
    try { lvArmor = Number(R.mobArmorAdd(mobLevel)) } catch (e2) { lvArmor = 0 }
    if (!isFinite(lvArmor) || lvArmor < 0) lvArmor = 0
    // 클라 속성 동기화가 비어 0 으로 보이면 레벨 방어 보정값을 최소치로 쓴다
    if (!isFinite(v) || v < lvArmor) v = lvArmor
    return v
  }
  function fmtDef(v) {
    var n = Number(v)
    if (!isFinite(n) || n < 0) n = 0
    if (n >= 10) return String(Math.round(n))
    if (n >= 1) return String(Math.round(n * 10) / 10)
    return String(Math.round(n * 100) / 100)
  }
  function fmtDefPct(v) {
    var n = Number(v)
    if (!isFinite(n) || n < 0) n = 0
    // RRPG 방어 곡선 def/(def+50) (최대 75%) — RpgGearStats.damageReduction 과 같은 식
    var dr = -1
    try {
      if (typeof global !== 'undefined' && global && global.RpgGearStats && typeof global.RpgGearStats.damageReduction === 'function') {
        dr = Number(global.RpgGearStats.damageReduction(n))
      }
    } catch (eD) {}
    if (!(dr >= 0)) dr = Math.min(0.75, n / (n + 50))
    var pct = dr * 100
    if (pct >= 10) return String(Math.round(pct))
    return String(Math.round(pct * 10) / 10)
  }

  // 크로스헤어(카메라 정면선)가 몹 바운딩 박스와 만나는지 — 슬랩(ray-AABB) 검사
  //   거리에 비례한 아주 작은 여유(pad)로 에임을 살짝 관대하게 잡는다.
  function aimedAtEntity(cam, basis, ex, ey, ez, halfW, height, dist) {
    var pad = 0.22 + dist * 0.018
    var ox = cam.x, oy = cam.y, oz = cam.z
    var dx = basis.fx, dy = basis.fy, dz = basis.fz
    var tmin = 0, tmax = 9999
    // X
    var lo = ex - halfW - pad, hi = ex + halfW + pad
    if (Math.abs(dx) < 1e-7) {
      if (ox < lo || ox > hi) return false
    } else {
      var tx1 = (lo - ox) / dx, tx2 = (hi - ox) / dx
      if (tx1 > tx2) { var sx1 = tx1; tx1 = tx2; tx2 = sx1 }
      if (tx1 > tmin) tmin = tx1
      if (tx2 < tmax) tmax = tx2
      if (tmin > tmax) return false
    }
    // Y
    lo = ey - pad; hi = ey + height + pad
    if (Math.abs(dy) < 1e-7) {
      if (oy < lo || oy > hi) return false
    } else {
      var ty1 = (lo - oy) / dy, ty2 = (hi - oy) / dy
      if (ty1 > ty2) { var sy1 = ty1; ty1 = ty2; ty2 = sy1 }
      if (ty1 > tmin) tmin = ty1
      if (ty2 < tmax) tmax = ty2
      if (tmin > tmax) return false
    }
    // Z
    lo = ez - halfW - pad; hi = ez + halfW + pad
    if (Math.abs(dz) < 1e-7) {
      if (oz < lo || oz > hi) return false
    } else {
      var tz1 = (lo - oz) / dz, tz2 = (hi - oz) / dz
      if (tz1 > tz2) { var sz1 = tz1; tz1 = tz2; tz2 = sz1 }
      if (tz1 > tmin) tmin = tz1
      if (tz2 < tmax) tmax = tz2
      if (tmin > tmax) return false
    }
    return tmax >= 0 && tmin <= AIM_DIST
  }

  function hasEntTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (tags && typeof tags.contains === 'function') return !!tags.contains(tag)
    } catch (e0) {}
    return false
  }
  function isBossEntity(ent, maxHp, vital) {
    if (vital && vital.max > 0) return true
    if (isFinite(maxHp) && maxHp >= 250) return true
    if (hasEntTag(ent, 'rrpg_boss') || hasEntTag(ent, 'rrpg_boss_spore') || hasEntTag(ent, 'rrpg_boss_add') || hasEntTag(ent, 'rrpg_boss_minion')) return true
    return false
  }

  function pruneMobMaps(now) {
    if ((now - mapsPrunedAt) < 10000) return
    mapsPrunedAt = now
    var k
    for (k in hitUntil) {
      if (!hitUntil[k] || hitUntil[k] <= now) { delete hitUntil[k]; delete lastHpSeen[k] }
    }
    var n = 0
    for (k in lastHpSeen) n++
    if (n > 512) { lastHpSeen = {}; hitUntil = {} }
  }

  // ══════════════════════════════════════════════════════════════
  //  이름표 — 1000030660 스타일 (2026-12-25 개편)
  //   · 크고 각진 네모 테두리 박스 제거 — 깔끔한 이름 + "Lv.X [갑옷 아이콘] 40 (14%)" + 얇고 둥근 빨간 알약 체력바
  //   · "방어" 글씨 삭제 → 사진처럼 작은 회색 갑옷(흉갑) 아이콘
  //   · 크기는 화면 px 이 아니라 3D 월드 깊이(zr) 기준 — 머리 위 고정 지점에서 시선을 돌려도 크기·위치가 흔들리지 않는다
  // ══════════════════════════════════════════════════════════════
  // 체력바 색 — 사진처럼 진한 빨강 테두리 + 밝은 빨강 채움(저체력은 주황)
  var HP_EDGE = (0xFF7E1116 | 0)
  var HP_TRACK = (0xFF3A1416 | 0)
  var HP_MAIN = (0xFFD62828 | 0)
  var HP_HI = (0xFFF2584E | 0)
  var HP_LOW_MAIN = (0xFFE0902C | 0)
  var HP_LOW_HI = (0xFFFFC66B | 0)
  // 알약(pill) 모양 채우기 — 설계 px 좌표 · maxW 열까지만 채운다(체력 비율 클리핑)
  function fillPill(g, x, y, w, h, maxW, colMain, colHi) {
    var ww = Math.round(w), hh = Math.round(h), lim = Math.round(maxW)
    if (!(ww > 0) || !(hh > 0) || !(lim > 0)) return
    if (lim > ww) lim = ww
    var r = Math.floor(hh / 2)
    var c, d, half, top, hcol
    for (c = 0; c < lim; c++) {
      top = 0
      hcol = hh
      if (c < r) {
        d = r - c - 0.5
        half = Math.sqrt(Math.max(0, r * r - d * d))
        top = Math.round(r - half)
        hcol = Math.round(r + half) - top
      } else if (c >= ww - r) {
        d = c - (ww - r) + 0.5
        half = Math.sqrt(Math.max(0, r * r - d * d))
        top = Math.round(r - half)
        hcol = Math.round(r + half) - top
      }
      if (hcol <= 0) continue
      fillRect(g, x + c, y + top, 1, hcol, colMain)
      if (hcol >= 3 && colHi) fillRect(g, x + c, y + top, 1, 1, colHi)
    }
  }
  // 얇고 둥근 빨간 알약 체력바 + 가운데 수치
  function drawHpBar(g, font, bx, by, barW, barH, hp, maxHp, hpText) {
    var ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0
    var low = ratio <= 0.3
    fillPill(g, bx, by, barW, barH, barW, HP_EDGE, null)
    if (barW > 2 && barH > 2) {
      fillPill(g, bx + 1, by + 1, barW - 2, barH - 2, barW - 2, HP_TRACK, null)
      var lim = Math.round((barW - 2) * ratio)
      if (lim > 0) fillPill(g, bx + 1, by + 1, barW - 2, barH - 2, lim, low ? HP_LOW_MAIN : HP_MAIN, low ? HP_LOW_HI : HP_HI)
    }
    if (hpText) {
      var tw = strWidth(font, hpText)
      var ty = by + Math.round((barH - 8) / 2)
      drawStr(g, font, hpText, bx + Math.round((barW - tw) / 2), ty, C.hpText, true)
    }
  }
  // 갑옷(흉갑) 아이콘 — "방어" 글씨 대신 (9×9 설계 px 픽셀 아트)
  var ARMOR_ICON = [
    '###...###',
    '#########',
    '#########',
    '.#######.',
    '.#######.',
    '.#######.',
    '..#####..',
    '..##.##..',
    '..##.##..'
  ]
  var ARMOR_ICON_W = 9
  var ARMOR_ICON_H = 9
  function drawArmorIcon(g, x, y) {
    var i, j, row
    // 그림자(외곽선) 한 겹 먼저
    for (i = 0; i < ARMOR_ICON.length; i++) {
      row = ARMOR_ICON[i]
      for (j = 0; j < row.length; j++) {
        if (row.charAt(j) === '#') fillRect(g, x + j + 1, y + i + 1, 1, 1, (0xB01A1C20 | 0))
      }
    }
    for (i = 0; i < ARMOR_ICON.length; i++) {
      row = ARMOR_ICON[i]
      for (j = 0; j < row.length; j++) {
        if (row.charAt(j) === '#') fillRect(g, x + j, y + i, 1, 1, (0xFFDADDE4 | 0))
      }
    }
  }

  // 풀 정보 (근접 ≤7블록 · 보스) — 1000030660 스타일
  //   ① 이름 (크림색 큰 글씨 + 그림자)
  //   ② Lv.X  [갑옷 아이콘]  방어수치 (퍼센트)  ← "방어" 글씨 없음
  //   ③ 얇고 둥근 빨간 알약 체력바 + 가운데 수치 (25 / 30)
  function drawPlateFull(g, font, sx, sy, scale, baseName, mobLevel, defVal, hp, maxHp) {
    var hpText = Math.ceil(Math.max(0, hp)) + ' / ' + Math.ceil(Math.max(1, maxHp))
    var lvText = 'Lv.' + mobLevel
    var defText = fmtDef(defVal) + ' (' + fmtDefPct(defVal) + '%)'
    var nameW = strWidth(font, baseName)
    var lvW = strWidth(font, lvText)
    var defW = strWidth(font, defText)
    var line2W = lvW + 4 + ARMOR_ICON_W + 3 + defW
    var nameScale = 1.15
    var nameSW = Math.round(nameW * nameScale)
    var barW = Math.max(70, nameSW + 8, line2W + 6)
    var totalW = Math.max(barW, nameSW, line2W)
    var barH = 10
    var barY = -barH
    var line2Y = barY - 13
    var nameY = line2Y - 13
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(sx), Math.round(sy), 0)
      g.pose().scale(scale, scale, 1)
      var x0 = -Math.round(totalW / 2)
      // ① 이름 — 큰 크림색 글씨 + 그림자
      try {
        g.pose().pushPose()
        g.pose().translate(-Math.round(nameSW / 2), nameY, 0)
        g.pose().scale(nameScale, nameScale, 1)
        drawStr(g, font, baseName, 0, 0, C.cream, true)
        g.pose().popPose()
      } catch (eName) {
        try { g.pose().popPose() } catch (eName2) {}
        drawStr(g, font, baseName, -Math.round(nameW / 2), nameY, C.cream, true)
      }
      // ② Lv.X (위험도 색) + 갑옷 아이콘 + 방어수치 (퍼센트) — 한 줄 가운데
      var l2x = -Math.round(line2W / 2)
      drawStr(g, font, lvText, l2x, line2Y, levelColor(mobLevel), true)
      drawArmorIcon(g, l2x + lvW + 4, line2Y)
      drawStr(g, font, defText, l2x + lvW + 4 + ARMOR_ICON_W + 3, line2Y, C.hpText, true)
      // ③ 얇고 둥근 빨간 알약 체력바 + 가운데 수치
      drawHpBar(g, font, x0, barY, barW, barH, hp, maxHp, hpText)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      logOnce('plateFull', e)
    }
  }

  // 에임 표시 (7~20블록 · 피격 직후) — 이름 + 얇은 둥근 체력바만 (Lv·방어력·수치 없음)
  function drawPlateAim(g, font, sx, sy, scale, baseName, hp, maxHp) {
    var nameW = strWidth(font, baseName)
    var barH = 6
    var barW = Math.max(38, nameW + 6)
    var barY = -barH
    var nameY = barY - 11
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(sx), Math.round(sy), 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, baseName, -Math.round(nameW / 2), nameY, C.cream, true)
      drawHpBar(g, font, -Math.round(barW / 2), barY, barW, barH, hp, maxHp, '')
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      logOnce('plateAim', e)
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  2026-12-30 — 기존 머리 위 체력바(HealthBars 모드 C안)에 방어력 한 줄 추가
  //   · 지금 몹 위 체력바는 HealthBars 모드(Fuzs)가 그린다(우리 JS 이름표는 OFF).
  //     → 모드가 바를 그리는 엔티티·위치·배율을 그대로 따라가서, 바 바로 아래(2로컬px)에
  //       [갑옷 아이콘] 방어력 (감소%) 한 줄만 덧그린다. 바·이름·체력 수치는 모드가 그대로 그린다.
  //   · 모드 좌표 (healthbars-client.toml + InLevelRenderingHandler 바이트코드 실측):
  //       origin = 엔티티 + EntityAttachment.NAME_TAG + (0, 0.5, 0) → 카메라 회전 → scale(0.025 × renderScale, -…)
  //       renderScale = render_scale(0.5) × (1 + clamp((dist² − r²/4) / (2r²), 0, 2))  (r = player.entityInteractionRange)
  //       체력바: x=0 중심 · 로컬 y = lineHeight(-3) + 8 = 5 .. 10 (높이 5)
  //       → 방어력 줄은 로컬 y = 12 .. 21 (바 아래 2 간격 · 글자 9px)
  //   · 표시 조건도 모드와 같게: 살아있고 · 만피가 아니고(hide_at_full_health) · 16블록 안(은신 8) ·
  //     4블록 안이거나 플레이어 눈↔몹 눈 시야선이 막히지 않음 · 제외 목록(마을주민·NPC·허수아비·갑옷거치대) 아님
  //   · 방어력 = Attributes.ARMOR_TOUGHNESS 실제 값 (2027-01-01 RRPG 방어 개편 — 몹·보스의 RRPG 방어력 저장 채널 · 바닐라 ARMOR 0)
  //     없으면 레벨 보정값(R.mobArmorAdd(L) = (L−1)×0.25)
  //     감소% = RRPG 방어 곡선 def/(def+50) (최대 75%) — RpgGearStats.damageReduction 과 같은 식 (플레이어·몹·보스 공용)
  //            예) 0 → 0% · 4.75 → 8.7% · 8 → 14% · 12 → 19% · 18 → 26% · 45 → 47%
  // ══════════════════════════════════════════════════════════════
  var HB_BAR_Y = 5                 // 모드 체력바 로컬 y 시작 (lineHeight -3 + 8)
  var HB_BAR_H = 5                 // 모드 체력바 높이 (182×5 스프라이트)
  var HB_ARMOR_LINE_Y = HB_BAR_Y + HB_BAR_H + 2   // = 12 — 바 아래 2 간격
  var HB_MOD_RENDER_SCALE = 0.5    // config [level] render_scale
  var HB_MOD_MAX_DIST = 16         // config [level] max_render_distance
  var HB_UNIT = 0.025              // 모드 poseStack.scale(0.025 × renderScale)
  // 플레이어는 RRPG 방어식(def/(def+50))이고 장비 계산은 서버 스냅샷(rpg:gear)이 따로 있어 이름표에는 그리지 않는다
  var HB_EXCLUDED = { 'minecraft:player': 1, 'minecraft:armor_stand': 1, 'minecraft:villager': 1, 'raks_mobs:town_npc': 1, 'raks_mobs:training_dummy': 1 }
  var HB_ATTR_CLS = null
  var hbAttrTried = false
  function entityTypeId(ent) {
    try {
      if (!hbAttrTried) {
        hbAttrTried = true
        try { HB_ATTR_CLS = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (e0) { HB_ATTR_CLS = null }
      }
      if (HB_ATTR_CLS && typeof ent.getType === 'function') {
        var key = HB_ATTR_CLS.ENTITY_TYPE.getKey(ent.getType())
        if (key) return String(key)
      }
    } catch (e1) {}
    return ''
  }
  var HB_ATTACH_CLS = null
  var hbAttachTried = false
  function nameTagAnchor(ent, pt) {
    try {
      if (!hbAttachTried) {
        hbAttachTried = true
        try { HB_ATTACH_CLS = Java.loadClass('net.minecraft.world.entity.EntityAttachment') } catch (e0) { HB_ATTACH_CLS = null }
      }
      if (!HB_ATTACH_CLS || typeof ent.getAttachments !== 'function') return null
      var a = ent.getAttachments().getNullable(HB_ATTACH_CLS.NAME_TAG, 0, ent.getViewYRot(pt))
      if (!a) return null
      var ax = vecX(a), ay = vecY(a), az = vecZ(a)
      if (!isFinite(ax) || !isFinite(ay) || !isFinite(az)) return null
      return { x: ax, y: ay + 0.5, z: az }
    } catch (e1) { return null }
  }
  function renderPosOf(ent, pt) {
    var cx = NaN, cy = NaN, cz = NaN
    try { cx = Number(ent.getX()); cy = Number(ent.getY()); cz = Number(ent.getZ()) } catch (e0) { return null }
    if (!isFinite(cx) || !isFinite(cy) || !isFinite(cz)) return null
    var ox = cx, oy = cy, oz = cz
    try {
      var px = Number(ent.xo), py = Number(ent.yo), pz = Number(ent.zo)
      if (isFinite(px) && isFinite(py) && isFinite(pz)) { ox = px; oy = py; oz = pz }
    } catch (e1) {}
    return { x: ox + (cx - ox) * pt, y: oy + (cy - oy) * pt, z: oz + (cz - oz) * pt }
  }
  var HB_CLIP_CLS = null
  var HB_VEC3_CLS = null
  var hbClipTried = false
  // 모드의 가림 검사(pickVisual → ClipContext VISUAL) 와 같은 규칙 — 시야선이 블록에 막히면 false
  function armorRayClear(ent, pt, eye) {
    try {
      if (!hbClipTried) {
        hbClipTried = true
        try { HB_CLIP_CLS = Java.loadClass('net.minecraft.world.level.ClipContext') } catch (e0) { HB_CLIP_CLS = null }
        try { HB_VEC3_CLS = Java.loadClass('net.minecraft.world.phys.Vec3') } catch (e1) { HB_VEC3_CLS = null }
      }
      if (!HB_CLIP_CLS || !HB_VEC3_CLS || !eye || !mc.level || typeof mc.level.clip !== 'function') return true
      var eep = ent.getEyePosition(pt)
      var tx = vecX(eep), ty = vecY(eep), tz = vecZ(eep)
      if (!isFinite(tx) || !isFinite(ty) || !isFinite(tz)) return true
      var from = new HB_VEC3_CLS(eye.x, eye.y, eye.z)
      var to = new HB_VEC3_CLS(tx, ty, tz)
      var ctx = new HB_CLIP_CLS(from, to, HB_CLIP_CLS.Block.VISUAL, HB_CLIP_CLS.Fluid.NONE, mc.player)
      var hit = mc.level.clip(ctx)
      if (!hit) return true
      var type = ''
      try { type = String(hit.getType()) } catch (e2) {}
      return type === 'MISS'
    } catch (e3) { return true }
  }
  var armorVisCache = {}
  var armorVisPrunedAt = 0
  function armorVisible(ent, key, pt, eye, now) {
    var c = armorVisCache[key]
    if (c && (now - c.at) < 150) return c.v
    var v = armorRayClear(ent, pt, eye)
    armorVisCache[key] = { at: now, v: v }
    return v
  }
  function pruneArmorVis(now) {
    if ((now - armorVisPrunedAt) < 5000) return
    armorVisPrunedAt = now
    var n = 0, k
    for (k in armorVisCache) n++
    if (n > 256) armorVisCache = {}
  }
  function playerEyeOf(pt) {
    try {
      var p = mc.player
      if (p && typeof p.getEyePosition === 'function') {
        var ep = p.getEyePosition(pt)
        var x = vecX(ep), y = vecY(ep), z = vecZ(ep)
        if (isFinite(x) && isFinite(y) && isFinite(z)) return { x: x, y: y, z: z }
      }
    } catch (e0) {}
    return null
  }
  // 방어력 줄 — 모드 로컬 좌표계 그대로: 바 아래 가운데 [9×9 갑옷 아이콘] 수치 (감소%)
  function drawArmorLine(g, font, sx, sy, scale, defVal) {
    var text = fmtDef(defVal) + ' (' + fmtDefPct(defVal) + '%)'
    var tw = strWidth(font, text)
    var totalW = ARMOR_ICON_W + 3 + tw
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(sx), Math.round(sy), 0)
      g.pose().scale(scale, scale, 1)
      var x0 = -Math.round(totalW / 2)
      drawArmorIcon(g, x0, HB_ARMOR_LINE_Y)
      drawStr(g, font, text, x0 + ARMOR_ICON_W + 3, HB_ARMOR_LINE_Y, C.hpText, true)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      logOnce('armorLine', e)
    }
  }
  function onArmorHud(event) {
    if (!mc.player || !mc.level) return
    try { if (mc.screen != null) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var g = null
    try { g = event.getGuiGraphics() } catch (e0) {}
    if (!g) { try { g = event.guiGraphics } catch (e1) {} }
    if (!g) return
    var font = null
    try { font = mc.font } catch (eF) {}
    if (!font) return
    var pt = partialTickOf(event)
    var cam = readCamera(pt)
    if (!isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) return
    var entities = null
    try { entities = mc.level.entitiesForRendering() } catch (eE) { return }
    if (!entities) return
    var it = null
    try { it = entities.iterator() } catch (eI) { return }
    var now = Date.now()
    pruneArmorVis(now)
    // 2026-12-31 프레임 최적화 — 화면 크기·카메라 기저·시야 범위·눈 위치는
    //   실제로 그릴 몹이 처음 나올 때 한 번만 계산한다(그릴 몹이 없으면 계산 자체를 건너뛴다).
    var size = null
    var basis = null
    var tanH = 0
    var aspect = 1
    var range = 3.0
    var eye = null
    var guard = 0
    var drawn = 0
    while (it.hasNext() && guard < 1024 && drawn < 48) {
      guard++
      var ent = it.next()
      if (!ent || ent === mc.player) continue
      // 2026-12-31 프레임 최적화 — 거리 선별을 먼저, 자바 호출 1회(distanceToSqr)로.
      //   기존: 엔티티마다 getHealth/getMaxHealth/getAttributeValue typeof 검사 + getX/Y/Z + isDiscrete.
      //   distanceToSqr 가 없는 엔티티(목/구환경)는 같은 식의 getX/Y/Z 계산으로 폴백한다.
      var distSqr = NaN
      try { distSqr = Number(ent.distanceToSqr(cam.x, cam.y, cam.z)) } catch (eD0) { distSqr = NaN }
      if (isNaN(distSqr)) {
        var ex = NaN, ey = NaN, ez = NaN
        try { ex = Number(ent.getX()); ey = Number(ent.getY()); ez = Number(ent.getZ()) } catch (eP) {}
        if (!isFinite(ex) || !isFinite(ey) || !isFinite(ez)) continue
        var ddx = ex - cam.x, ddy = ey - cam.y, ddz = ez - cam.z
        distSqr = ddx * ddx + ddy * ddy + ddz * ddz
      }
      if (!(distSqr < HB_MOD_MAX_DIST * HB_MOD_MAX_DIST)) continue
      if (typeof ent.getHealth !== 'function' || typeof ent.getMaxHealth !== 'function' || typeof ent.getAttributeValue !== 'function') continue
      var maxDist = HB_MOD_MAX_DIST
      try { if (typeof ent.isDiscrete === 'function' && ent.isDiscrete()) maxDist = Math.floor(maxDist / 2) } catch (eD) {}
      if (distSqr >= maxDist * maxDist) continue
      try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) continue } catch (eA) {}
      try { if (typeof ent.isInvisible === 'function' && ent.isInvisible()) continue } catch (eInv) {}
      var typeId = entityTypeId(ent)
      if (typeId && HB_EXCLUDED[typeId]) continue
      var hp = NaN, maxHp = NaN
      try { hp = Number(ent.getHealth()); maxHp = Number(ent.getMaxHealth()) } catch (eHp) { continue }
      if (!isFinite(hp) || !isFinite(maxHp) || !(maxHp > 0)) continue
      if (!(hp > 0) || hp >= maxHp - 0.0001) continue   // 만피면 HealthBars 모드가 바를 숨긴다 (hide_at_full_health)
      if (!basis) {
        size = screenSize(g)
        basis = camBasis(cam.yaw, cam.pitch)
        tanH = Math.tan(cam.fov * DEG / 2)
        aspect = size.w / size.h
        try { if (mc.player && typeof mc.player.entityInteractionRange === 'function') range = Number(mc.player.entityInteractionRange()) } catch (eR) {}
        if (!isFinite(range) || !(range > 0)) range = 3.0
        eye = playerEyeOf(pt)
      }
      var entId = NaN
      try { entId = Number(ent.getId()) } catch (eId) {}
      var idKey = isFinite(entId) ? String(Math.floor(entId)) : ''
      // 모드의 시야 판정 — 4블록(maxDist/4) 안은 즉시, 그 밖은 플레이어 눈 → 몹 눈 시야선 검사
      var nearR = maxDist / 4
      if (distSqr >= nearR * nearR) {
        if (!idKey) continue
        if (!armorVisible(ent, idKey, pt, eye, now)) continue
      }
      var anchor = nameTagAnchor(ent, pt)
      if (!anchor) continue
      var rp = renderPosOf(ent, pt)
      if (!rp) continue
      var wx = rp.x + anchor.x, wy = rp.y + anchor.y, wz = rp.z + anchor.z
      var dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z
      var zr = dx * basis.fx + dy * basis.fy + dz * basis.fz
      if (!(zr > 0.1)) continue
      var xr = dx * basis.rx + dy * basis.ry + dz * basis.rz
      var yr = dx * basis.ux + dy * basis.uy + dz * basis.uz
      var ndcX = (xr / zr) / (tanH * aspect)
      var ndcY = (yr / zr) / tanH
      if (ndcX < -1.15 || ndcX > 1.15 || ndcY < -1.15 || ndcY > 1.15) continue
      var sx = size.w / 2 + ndcX * (size.w / 2)
      var sy = size.h / 2 - ndcY * (size.h / 2)
      // 모드 renderScale — 0.5 × (1 + clamp((dist² − r²/4) / (2r²), 0, 2))
      var tt = (distSqr - range * range / 4) / (2 * range * range)
      if (!(tt > 0)) tt = 0
      if (tt > 2) tt = 2
      var renderScale = HB_MOD_RENDER_SCALE * (1 + tt)
      var pxPerLocal = (size.h / 2) * HB_UNIT * renderScale / (tanH * zr)
      if (!(pxPerLocal > 0.05)) continue
      // 방어력 = 몹·보스의 RRPG 방어력(Attributes.ARMOR_TOUGHNESS · 없으면 레벨 보정값)
      var mobLv = 0
      if (idKey && mobLevels[idKey]) mobLv = Number(mobLevels[idKey]) || 0
      var bossLike = isFinite(maxHp) && maxHp >= 250
      if (!bossLike) {
        try {
          var tg = ent.getTags()
          if (tg && typeof tg.contains === 'function' &&
            (tg.contains('rrpg_boss') || tg.contains('rrpg_boss_spore') || tg.contains('rrpg_boss_add') || tg.contains('rrpg_boss_minion'))) bossLike = true
        } catch (eTg) {}
      }
      var defVal = defenseOf(ent, mobLv, bossLike)
      drawArmorLine(g, font, sx, sy, pxPerLocal, defVal)
      drawn++
    }
  }

  var occCache = {}
  function onHud(event) {
    if (!MOB_HEALTHBAR_ENABLED) return // 2026-12-26: 자체 몹 체력바 OFF (HealthBars 모드가 그린다)
    if (javaPlate()) return // 자바 렌더러가 그린다 (폴백 시에만 JS 그림)
    var g = null
    try { g = event.getGuiGraphics() } catch (e0) {}
    if (!g) { try { g = event.guiGraphics } catch (e1) {} }
    if (!g || !mc.player || !mc.level) return
    try { if (mc.screen != null) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var dim = clientDimId()
    if (!dim || dim.indexOf(DIM) < 0) { mobLevels = {}; mobVitals = {}; return }
    var now = Date.now()
    if (now - mobLevelsAt > 3000) return
    pruneMobMaps(now)

    var font = null
    try { font = mc.font } catch (eF) {}
    if (!font) return
    var size = screenSize(g)
    var cam = readCamera(partialTickOf(event))
    if (!isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) return
    var basis = camBasis(cam.yaw, cam.pitch)
    var tanH = Math.tan(cam.fov * DEG / 2)
    var aspect = size.w / size.h

    var entities = null
    try { entities = mc.level.entitiesForRendering() } catch (eE) { return }
    if (!entities) return
    var it = null
    try { it = entities.iterator() } catch (eI) { return }
    var drawn = 0
    var guard = 0
    while (it.hasNext() && guard < 512 && drawn < 32) {
      guard++
      var ent = it.next()
      if (!ent || ent === mc.player) continue
      var entId = NaN
      try { entId = Number(ent.getId()) } catch (eId) { continue }
      var idKey = String(Math.floor(entId))
      var mobLevel = mobLevels[idKey]
      if (!mobLevel) continue
      // 프레임 최적화(2026-12-26): 거리 검사를 이름/체력/태그 조회보다 먼저 한다.
      //   기존에는 표시 거리(24블록) 밖 몹까지 매 프레임 getName/getHealth/getTags(최대 6회)를
      //   Rhino→Java 호출로 읽은 뒤에야 거리로 버렸다. 위치 3개만 먼저 읽어 제곱거리로 거른다.
      var ex0 = NaN, ey0 = NaN, ez0 = NaN
      try { ex0 = Number(ent.getX()); ey0 = Number(ent.getY()); ez0 = Number(ent.getZ()) } catch (eP0) {}
      if (!isFinite(ex0)) { try { ex0 = Number(ent.x); ey0 = Number(ent.y); ez0 = Number(ent.z) } catch (eP02) {} }
      if (!isFinite(ex0) || !isFinite(ey0) || !isFinite(ez0)) continue
      var ddx = ex0 - cam.x, ddy = ey0 - cam.y, ddz = ez0 - cam.z
      if (ddx * ddx + ddy * ddy + ddz * ddz > (SHOW_DIST + 2) * (SHOW_DIST + 2)) continue
      // 훈련 허수아비는 기존 표시(별도 빌보드 라벨) 유지 — HUD 이름표 제외
      // 태그 집합은 한 번만 읽어 재사용한다(기존 hasEntTag 호출마다 getTags() 재조회).
      var entTags = null
      try { entTags = ent.getTags() } catch (eTg) { entTags = null }
      var hasTag = function (t) { try { return !!(entTags && entTags.contains(t)) } catch (eHt2) { return false } }
      if (hasTag('rrpg_dummy') || hasTag('rrpg_dummy_label')) continue
      var baseName = ''
      try { baseName = String(ent.getName().getString()) } catch (eN) {}
      if (!baseName) continue
      var hp = NaN, maxHp = NaN
      try { hp = Number(ent.getHealth()); maxHp = Number(ent.getMaxHealth()) } catch (eHp) { continue }
      // 보스 등 가상 체력 풀 개체는 서버가 보낸 실제 HP(16,000/16,000) 로 표시
      var vital = mobVitals[idKey]
      var rawMax = maxHp
      if (vital && vital.max > 0) { hp = vital.hp; maxHp = vital.max }
      if (!isFinite(hp) || !isFinite(maxHp) || hp <= 0) continue
      try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) continue } catch (eA) {}
      try { if (typeof ent.isInvisible === 'function' && ent.isInvisible()) continue } catch (eInv) {}

      // 피격 감지 — 체력이 줄거나 hurtTime 이 켜지면 5초간 이름표 유지
      var prevHp = lastHpSeen[idKey]
      if (prevHp !== undefined && hp < prevHp - 0.01) hitUntil[idKey] = now + HIT_HOLD_MS
      lastHpSeen[idKey] = hp
      try { if (Number(ent.hurtTime) > 0) hitUntil[idKey] = now + HIT_HOLD_MS } catch (eHt) {}

      var ex = ex0, ey = ey0, ez = ez0, eh = 1.8, ew = 0.6
      try { eh = Number(ent.getBbHeight()) || 1.8 } catch (eH2) {}
      try { ew = Number(ent.getBbWidth()) || 0.6 } catch (eW2) {}
      // 2026-12-25: 머리 꼭대기(버섯 갓·곰 머리)보다 여유 있게 위 — 몹에 안 가리게 +0.80 (0.70~0.90 범위)
      var tx = ex, ty = ey + eh + 0.80, tz = ez
      var dx = tx - cam.x, dy = ty - cam.y, dz = tz - cam.z
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (dist > SHOW_DIST || dist < 0.5) continue

      // ── 표시 모드 결정 (2026-12-24) ──
      //   보스·근접(≤7) = 풀 정보 · 에임(≤20)·피격 후 5초 = 이름+체력바만 · 그 외 숨김
      var bossLike = (vital && vital.max > 0) || (isFinite(rawMax) && rawMax >= 250) || hasTag('rrpg_boss') || hasTag('rrpg_boss_spore') || hasTag('rrpg_boss_add') || hasTag('rrpg_boss_minion')
      var isClose = dist <= CLOSE_DIST
      var holdHit = now < (hitUntil[idKey] || 0)
      var mode = ''
      if (bossLike || isClose) mode = 'full'
      else if (dist <= AIM_DIST) {
        if (aimedAtEntity(cam, basis, ex, ey, ez, ew * 0.5, eh, dist)) mode = 'aim'
        else if (holdHit) mode = 'aim'
        else continue
      } else if (holdHit) mode = 'aim'
      else continue

      var zr = dx * basis.fx + dy * basis.fy + dz * basis.fz
      if (zr <= 0.1) continue
      var xr = dx * basis.rx + dy * basis.ry + dz * basis.rz
      var yr = dx * basis.ux + dy * basis.uy + dz * basis.uz
      var ndcX = (xr / zr) / (tanH * aspect)
      var ndcY = (yr / zr) / tanH
      if (ndcX < -1.1 || ndcX > 1.1 || ndcY < -1.1 || ndcY > 1.1) continue
      var sx = size.w / 2 + ndcX * (size.w / 2)
      var sy = size.h / 2 - ndcY * (size.h / 2)
      var __occKey = idKey
      var __occ = occCache[__occKey]
      var __occNow = now
      if (!__occ || (__occNow - __occ.at) > 150) {
        __occ = { at: __occNow, v: occluded(cam, ex, ey + eh * 0.6, ez) }
        occCache[__occKey] = __occ
      }
      if (__occ.v) continue
      // 2026-12-25 3D 월드 좌표 고정 — 화면 깊이(zr) 기준 px/블록으로 크기를 정한다.
      //   · 같은 월드 물체와 똑같이 1/zr 로 커지고 작아진다 → 고개(피치)·시선을 돌려도 이름표만 따로 확대/축소되지 않는다.
      //   · 위치는 카메라가 실제로 쓰는 FOV(getFov — 질주·이동속도 보정 포함)와 yaw/pitch 로 투영해 머리 위 고정점에 붙는다.
      //   · 읽기용 최소 크기만 아래 한계로 잡는다(아주 멀 때).
      var pxPerBlock = (size.h / 2) / (tanH * zr)
      if (mode === 'full') {
        var scaleF = pxPerBlock * PLATE_WORLD_UNIT
        if (scaleF < 0.42) scaleF = 0.42
        if (scaleF > PLATE_MAX_SCALE) scaleF = PLATE_MAX_SCALE
        var defVal = defenseOf(ent, mobLevel, bossLike)
        drawPlateFull(g, font, sx, sy, scaleF, baseName, mobLevel, defVal, hp, maxHp)
      } else {
        var scaleA = pxPerBlock * PLATE_WORLD_UNIT_AIM
        if (scaleA < 0.38) scaleA = 0.38
        if (scaleA > PLATE_MAX_SCALE_AIM) scaleA = PLATE_MAX_SCALE_AIM
        drawPlateAim(g, font, sx, sy, scaleA, baseName, hp, maxHp)
      }
      drawn++
    }
  }

  // ── 자바 이름표 렌더러 (2026-12-26 HUD 모드화 2단계) ──────────────
  //   raks_mobs RpgNameplateRenderer 가 있으면 틱마다 내 레벨+몹 목록 원문을 넘기고
  //   JS onHud 그리기는 건너뛴다. 클래스가 없으면 기존 JS 그리기로 폴백.
  var JavaPlate = null
  var javaPlateTried = false
  function javaPlate() {
    if (!javaPlateTried) {
      javaPlateTried = true
      try {
        var cls = Java.loadClass('com.raks.mobs.client.RpgNameplateRenderer')
        if (cls && typeof cls.push === 'function') JavaPlate = cls
      } catch (eJP) { JavaPlate = null }
    }
    return JavaPlate
  }
  try {
    ClientEvents.tick(function (event) {
      if (!MOB_HEALTHBAR_ENABLED) return // 2026-12-26: 자체 몹 체력바 OFF — 자바 렌더러(RpgNameplateRenderer)도 push 를 못 받아 그리지 않는다
      var jp = javaPlate()
      if (!jp) return
      try { jp.push(myState ? myState.level : 1, mobListRaw || '') } catch (ePush) { logOnce('platePush', ePush) }
    })
  } catch (eTickReg) { logOnce('plateTickReg', eTickReg) }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      try { onHud(event) } catch (e) { logOnce('hud', e) }
      try { onArmorHud(event) } catch (eA) { logOnce('armorHud', eA) }
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
        try { onArmorHud(event) } catch (eA) { logOnce('armorHud', eA) }
      })
    } catch (e2) {
      console.error(TAG + 'RenderGuiEvent$Post 등록 실패: ' + e2)
    }
  }

  console.info(TAG + '클라 v2 준비 완료 (거리/에임 조건 이름표 · 체력바 · RPG 상태 수신)')
})()
