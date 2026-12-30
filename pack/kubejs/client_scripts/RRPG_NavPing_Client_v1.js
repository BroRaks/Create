// kubejs/client_scripts/RRPG_NavPing_Client_v1.js
// 📍 RRPG 길 안내 3D 위치 핑 HUD (v1 · 2026-12-20)
// 필요: kubejs/startup_scripts/RRPG_World_Shared_v1.js · 같은 폴더의 RRPG_Map_Client_v1.js (상태 st.nav 를 공유)
//
// ── 하는 일 ───────────────────────────────────────────────────
//   · 길 안내(nav)가 켜져 있고 kubejs:rrpg 차원에 있을 때, 다른 화면(Screen)이 열려 있지 않으면
//     RenderGuiEvent$Post(모든 바닐라 HUD 뒤)에서 목적지까지의 3D 위치 핑을 그린다.
//   · 시야 안  : 카메라 위치·시선(yaw/pitch)·FOV 로 목적지 (tx, 68, tz) 를 화면에 3D→2D 투영한다.
//                골드 핀(다이아몬드 머리 + 꼬리) + 에메랄드 코어 + 금색 펄스 링 + 반투명 다크 배지
//                (목적지 이름 · 실시간 거리 '142m') 를 그린다. 거리는 매 프레임 플레이어 (px,pz) 와 핑의 수평 거리.
//   · 시야 밖  : 화면 가장자리 안전 여백(좌우 28px · 상하 36px) 안으로 핑을 클램프하고,
//                어느 쪽을 보면 되는지 금색 화살표(포인터) + 이름·거리 배지를 안쪽에 붙여 그린다.
//                뒤쪽(카메라 뒤)은 상대 방위(yaw 차이)의 좌우 + 상대 고도로 가장자리를 고른다.
//   · 사라짐   : 지도 등 Screen 이 열리면 안 그림 · F1(hideGui) · 길 안내 중지/완료(state nav 빈 값) ·
//                다른 차원(클라 실제 차원 또는 state.dim 이 kubejs:rrpg 가 아님) · 도착 반경 6블록 안.
//   · 통신은 하지 않는다 — RRPG_Map_Client_v1.js 가 rrpg:map_state 로 받아 둔 W.cli.state().nav 를 읽기만 한다.
//
// Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 · 블록 안 var 금지.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[RRPG핑] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG핑] '
  var DIM = W.DIM
  var DONE_R = W.NAV_DONE_R
  var PING_Y = 68             // 목적지 핑 높이 (마을 지표 y=64 · 발 y=65 · 사람 눈높이 ~66.6 위)
  var NEAR = 0.05             // 카메라 앞 최소 깊이
  var MARGIN_X = 28           // 가장자리 클램프 안전 여백 (GUI px)
  var MARGIN_Y = 36
  var PULSE_MS = 1400         // 펄스 링 주기
  var DEG = Math.PI / 180
  var RAD2DEG = 180 / Math.PI
  var DEFAULT_FOV = 70

  // HUD 편집(2026-12-31) — 길 안내 핑 위젯 등록 · 숨김/이동/배율
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null
  var WIDGET_ID = 'nav_ping'
  var WIDGET_LABEL = '길 안내 핑'
  var HE_BOX_W = 150
  var HE_BOX_H = 46

  var C = {
    ink: (0xFF1A1710 | 0),
    inkSoft: (0xFF2A2620 | 0),
    bg: (0xD9141A18 | 0),
    bgHi: (0xE61E2520 | 0),
    border: (0xFF8E9A5B | 0),      // 올리브 테두리
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    goldDk: (0xFF9A7220 | 0),
    emerald: (0xFF35C97A | 0),
    emeraldHi: (0xFF8CF0B4 | 0),
    cream: (0xFFF4F1EA | 0),
    shadow: (0x66000000 | 0)
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var lastView = { active: false, arrived: false, mode: '', x: 0, y: 0, dist: 0, distText: '', name: '', dirX: 0, dirY: 0, edge: '', front: false, w: 0, h: 0 }
  var errOnce = {}

  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 순수 수학 — 거리 · 투영 · 가장자리 클램프 (QA 단위 검사 대상)
  // ══════════════════════════════════════════════════════════════
  function fmtDist(d) {
    var n = Number(d)
    if (!isFinite(n) || n < 0) n = 0
    return Math.round(n) + 'm'
  }
  // 각도 차이를 (-180, 180] 로 정규화 — 양수 = 오른쪽(시계 방향)
  function normYaw(deg) {
    var d = Number(deg) || 0
    d = d % 360
    if (d > 180) d -= 360
    if (d <= -180) d += 360
    return d
  }
  // 마인크래프트 카메라 기저 — yaw 0 = +Z(남쪽), yaw 90 = -X(서쪽), pitch 양수 = 아래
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
    // up = right × forward
    var ux = 0 * fz - rz * fy
    var uy = rz * fx - rx * fz
    var uz = rx * fy - 0 * fx
    return { fx: fx, fy: fy, fz: fz, rx: rx, ry: 0, rz: rz, ux: ux, uy: uy, uz: uz }
  }
  // 중심(cx,cy)에서 방향(dirX,dirY)으로 쏜 반직선이 안전 사각형[x0..x1, y0..y1]과 만나는 가장자리 점
  function clampEdge(cx, cy, dirX, dirY, w, h, mx, my) {
    var out = { x: cx, y: cy, edge: '', dirX: dirX, dirY: dirY }
    var x0 = mx, x1 = w - mx, y0 = my, y1 = h - my
    if (x1 < x0) { x0 = cx; x1 = cx }
    if (y1 < y0) { y0 = cy; y1 = cy }
    var dx = Number(dirX) || 0, dy = Number(dirY) || 0
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) dy = 1
    var t = Infinity
    var tx, ty
    if (dx > 0) { tx = (x1 - cx) / dx; if (tx >= 0 && tx < t) t = tx }
    else if (dx < 0) { tx = (x0 - cx) / dx; if (tx >= 0 && tx < t) t = tx }
    if (dy > 0) { ty = (y1 - cy) / dy; if (ty >= 0 && ty < t) t = ty }
    else if (dy < 0) { ty = (y0 - cy) / dy; if (ty >= 0 && ty < t) t = ty }
    if (!isFinite(t)) t = 0
    var ex = cx + dx * t
    var ey = cy + dy * t
    if (dx === 0 && dy === 0) { ex = cx; ey = cy }
    if (ex < x0) ex = x0
    if (ex > x1) ex = x1
    if (ey < y0) ey = y0
    if (ey > y1) ey = y1
    var hitL = dx < 0 && Math.abs(ex - x0) < 0.75
    var hitR = dx > 0 && Math.abs(ex - x1) < 0.75
    var hitT = dy < 0 && Math.abs(ey - y0) < 0.75
    var hitB = dy > 0 && Math.abs(ey - y1) < 0.75
    var edge = ''
    if (hitL) edge = 'left'
    else if (hitR) edge = 'right'
    else if (hitT) edge = 'top'
    else if (hitB) edge = 'bottom'
    out.x = ex; out.y = ey; out.edge = edge
    out.dirX = dx; out.dirY = dy
    return out
  }
  // 핑 계산 — q: { navX, navZ, navName, px, py, pz, camX, camY, camZ, yaw, pitch, fov, w, h, pingY }
  function computePing(q) {
    var out = { active: false, arrived: false, mode: '', x: 0, y: 0, dist: 0, distText: '', name: '', dirX: 0, dirY: 0, edge: '', front: false, ndcX: 0, ndcY: 0, depth: 0, relYaw: 0, relElev: 0, w: 0, h: 0 }
    if (!q) return out
    var w = Number(q.w), h = Number(q.h)
    out.w = w; out.h = h
    if (!(w > 0) || !(h > 0)) return out
    var tx = Number(q.navX), tz = Number(q.navZ)
    var px = Number(q.px), pz = Number(q.pz)
    if (!isFinite(tx) || !isFinite(tz) || !isFinite(px) || !isFinite(pz)) return out
    var name = String(q.navName === undefined || q.navName === null ? '' : q.navName)
    out.name = name || '목표'
    var dx = tx - px, dz = tz - pz
    var dist = Math.sqrt(dx * dx + dz * dz)
    out.dist = dist
    out.distText = fmtDist(dist)
    if (dist <= DONE_R) { out.arrived = true; return out }

    var cyaw = Number(q.yaw)
    var cpitch = Number(q.pitch)
    if (!isFinite(cyaw)) cyaw = 0
    if (!isFinite(cpitch)) cpitch = 0
    var fov = Number(q.fov)
    if (!(fov >= 20 && fov <= 130)) fov = DEFAULT_FOV
    var camX = Number(q.camX), camY = Number(q.camY), camZ = Number(q.camZ)
    if (!isFinite(camX)) camX = px
    if (!isFinite(camZ)) camZ = pz
    if (!isFinite(camY)) { camY = Number(q.py); if (!isFinite(camY)) camY = 65; camY = camY + 1.62 }
    var ty = Number(q.pingY)
    if (!isFinite(ty)) ty = PING_Y

    var b = camBasis(cyaw, cpitch)
    var vx = tx - camX, vy = ty - camY, vz = tz - camZ
    var xr = vx * b.rx + vy * b.ry + vz * b.rz
    var yr = vx * b.ux + vy * b.uy + vz * b.uz
    var zr = vx * b.fx + vy * b.fy + vz * b.fz
    out.depth = zr

    var cx = w / 2, cy = h / 2
    var targetYaw = Math.atan2(-dx, dz) * RAD2DEG
    var relYaw = normYaw(targetYaw - cyaw)
    var hdistCam = Math.sqrt(vx * vx + vz * vz)
    var elev = hdistCam > 1e-6 ? Math.atan2(ty - camY, hdistCam) * RAD2DEG : 90
    var relElev = elev + cpitch
    out.relYaw = relYaw
    out.relElev = relElev

    var x0 = MARGIN_X, x1 = w - MARGIN_X, y0 = MARGIN_Y, y1 = h - MARGIN_Y
    if (x1 < x0) { x0 = cx; x1 = cx }
    if (y1 < y0) { y0 = cy; y1 = cy }

    if (zr > NEAR) {
      var tanH = Math.tan(fov * DEG / 2)
      var aspect = w / h
      var ndcX = (xr / zr) / (tanH * aspect)
      var ndcY = (yr / zr) / tanH
      out.front = true
      out.ndcX = ndcX; out.ndcY = ndcY
      var sx = cx + ndcX * cx
      var sy = cy - ndcY * cy
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) {
        out.active = true; out.mode = 'in'; out.x = sx; out.y = sy
        return out
      }
      // 시야 앞이지만 화면 밖 — 중심→투영점 방향으로 가장자리에 클램프
      var ddx = sx - cx, ddy = sy - cy
      var cl = clampEdge(cx, cy, ddx, ddy, w, h, MARGIN_X, MARGIN_Y)
      out.active = true; out.mode = 'edge'
      out.x = cl.x; out.y = cl.y; out.edge = cl.edge
      out.dirX = cl.dirX; out.dirY = cl.dirY
      return out
    }
    // 카메라 뒤쪽 — 상대 방위의 좌우 + 상대 고도로 가장자리 방향을 정한다
    var bx = relYaw >= 0 ? 1 : -1
    var by = -Math.sin(relElev * DEG) * 0.9
    var cb = clampEdge(cx, cy, bx, by, w, h, MARGIN_X, MARGIN_Y)
    out.active = true; out.mode = 'edge'; out.front = false
    out.x = cb.x; out.y = cb.y; out.edge = cb.edge
    out.dirX = cb.dirX; out.dirY = cb.dirY
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, col | 0) } catch (e) { return false }
    return true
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
  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strWidth(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strWidth(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }
  // 꽉 찬 다이아몬드 — dy 행마다 (2*half+1) 폭
  function drawDiamond(g, cx, cy, r, color) {
    var x = Math.round(cx), y = Math.round(cy)
    var rr = Math.round(Number(r) || 0)
    if (rr <= 0) { fillRect(g, x, y, 1, 1, color); return }
    var dy, half
    for (dy = -rr; dy <= rr; dy++) {
      half = rr - Math.abs(dy)
      fillRect(g, x - half, y + dy, half * 2 + 1, 1, color)
    }
  }
  // 속 빈 다이아몬드 링 1px — 펄스 링
  function drawDiamondRing(g, cx, cy, r, color) {
    var x = Math.round(cx), y = Math.round(cy)
    var rr = Math.round(Number(r) || 0)
    if (rr <= 0) return
    var dy, half
    for (dy = -rr; dy <= rr; dy++) {
      half = rr - Math.abs(dy)
      fillRect(g, x - half, y + dy, 1, 1, color)
      if (half > 0) fillRect(g, x + half, y + dy, 1, 1, color)
    }
  }
  // 핀 꼬리 — 위(yTop)에서 아래(yTip)로 좁아지는 픽셀 삼각형
  function drawTail(g, cx, yTop, yTip, halfAtTop, color) {
    var x = Math.round(cx)
    var top = Math.round(yTop)
    var tip = Math.round(yTip)
    var h = tip - top
    if (h <= 0) return
    var k, half
    for (k = 0; k < h; k++) {
      half = Math.round(halfAtTop * (1 - k / h))
      fillRect(g, x - half, top + k, half * 2 + 1, 1, color)
    }
  }
  function addEdgeX(xs, x1, y1, x2, y2, y) {
    if ((y1 <= y && y2 >= y) || (y2 <= y && y1 >= y)) {
      if (Math.abs(y2 - y1) < 1e-9) { xs.push(x1); xs.push(x2) }
      else xs.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1))
    }
  }
  // 임의 방향 삼각형을 행별 가로 런으로 래스터화한다 (화살표 포인터용)
  function fillTriangle(g, ax, ay, bx, by, cx, cy, color) {
    var minY = Math.floor(Math.min(ay, by, cy))
    var maxY = Math.ceil(Math.max(ay, by, cy))
    if (maxY - minY > 64) return
    var y, xs, lo, hi, x0, x1
    for (y = minY; y <= maxY; y++) {
      xs = []
      addEdgeX(xs, ax, ay, bx, by, y)
      addEdgeX(xs, bx, by, cx, cy, y)
      addEdgeX(xs, cx, cy, ax, ay, y)
      if (xs.length < 2) continue
      lo = xs[0]; hi = xs[0]
      for (var i = 1; i < xs.length; i++) {
        if (xs[i] < lo) lo = xs[i]
        if (xs[i] > hi) hi = xs[i]
      }
      x0 = Math.round(lo); x1 = Math.round(hi)
      if (x1 >= x0) fillRect(g, x0, y, x1 - x0 + 1, 1, color)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 배지 · 핀 · 화살표 그리기
  // ══════════════════════════════════════════════════════════════
  function badgeMetrics(font, name, distText) {
    var nm = fitText(font, name, 112)
    var nw = strWidth(font, nm)
    var dw = strWidth(font, distText)
    var padX = 6, gap = 6, dot = 5
    return { w: padX + dot + 4 + nw + gap + dw + padX, h: 15, nm: nm, nw: nw, dw: dw, padX: padX, gap: gap, dot: dot }
  }
  function drawBadge(g, font, x, y, name, distText) {
    var m = badgeMetrics(font, name, distText)
    var bx = Math.round(x), by = Math.round(y)
    // 그림자
    fillRect(g, bx + 1, by + 2, m.w, m.h, C.shadow)
    // 몸통 (모서리 1px 뗀 둥근 느낌) — 반투명 다크
    fillRect(g, bx + 1, by, m.w - 2, m.h, C.bg)
    fillRect(g, bx, by + 1, m.w, m.h - 2, C.bg)
    // 올리브 테두리
    fillRect(g, bx + 1, by, m.w - 2, 1, C.border)
    fillRect(g, bx + 1, by + m.h - 1, m.w - 2, 1, C.border)
    fillRect(g, bx, by + 1, 1, m.h - 2, C.border)
    fillRect(g, bx + m.w - 1, by + 1, 1, m.h - 2, C.border)
    // 금색 다이아몬드 글머리
    drawDiamond(g, bx + m.padX + 2, by + 7, 2, C.gold)
    // 이름(크림) + 실시간 거리(에메랄드)
    var tx = bx + m.padX + m.dot + 4
    drawStr(g, font, m.nm, tx, by + 3, C.cream, true)
    var dx = bx + m.w - m.padX - m.dw
    drawStr(g, font, distText, dx, by + 3, C.emeraldHi, true)
    return m
  }
  function drawPin(g, x, y, pulse) {
    var hx = Math.round(x)
    var tipY = Math.round(y)
    var hy = tipY - 13
    // 펄스 링 — 시야 안에서만, 위로 퍼지며 옅어짐
    if (pulse >= 0 && pulse < 1) {
      var rr = Math.round(10 + pulse * 10)
      var alpha = Math.round((1 - pulse) * 0.5 * 255)
      if (alpha > 6) drawDiamondRing(g, hx, hy, rr, ((alpha << 24) | 0x00FFD86B) | 0)
    }
    // 어두운 외곽 실루엣 → 금색 몸통 → 에메랄드 코어
    drawTail(g, hx, hy + 3, tipY, 4, C.ink)
    drawDiamond(g, hx, hy, 7, C.ink)
    drawTail(g, hx, hy + 3, tipY - 1, 3, C.gold)
    drawDiamond(g, hx, hy, 5, C.gold)
    drawDiamond(g, hx, hy, 3, C.goldHi)
    drawDiamond(g, hx, hy, 2, C.emerald)
    fillRect(g, hx - 2, hy - 2, 1, 1, C.cream)
  }
  function drawEdgeArrow(g, ex, ey, dirX, dirY) {
    var len = Math.sqrt(dirX * dirX + dirY * dirY)
    var ux = dirX, uy = dirY
    if (!(len > 1e-6)) { ux = 0; uy = -1; len = 1 }
    ux = ux / len; uy = uy / len
    var px = -uy, py = ux
    var ax = ex + ux * 10, ay = ey + uy * 10
    var bx = ex - ux * 4, by = ey - uy * 4
    // 외곽(어두운) → 금색 화살촉
    fillTriangle(g, ax + ux * 2.2, ay + uy * 2.2, bx + px * 7 - ux * 1.2, by + py * 7 - uy * 1.2, bx - px * 7 - ux * 1.2, by - py * 7 - uy * 1.2, C.ink)
    fillTriangle(g, ax, ay, bx + px * 5, by + py * 5, bx - px * 5, by - py * 5, C.gold)
    // 안쪽 에메랄드 점
    drawDiamond(g, ex - ux * 1.5, ey - uy * 1.5, 2, C.emerald)
  }
  function pulseAt(now) {
    var t = now % PULSE_MS
    if (t < 0) t += PULSE_MS
    return t / PULSE_MS
  }
  function drawPing(g, font, v, now) {
    var w = v.w, h = v.h
    if (v.mode === 'in') {
      drawPin(g, v.x, v.y, pulseAt(now))
      var m = badgeMetrics(font, v.name, v.distText)
      var bx = Math.round(v.x - m.w / 2)
      var by = Math.round(v.y - 13 - 12 - m.h)
      if (by < 4) by = Math.round(v.y + 6)
      if (bx < 4) bx = 4
      if (bx + m.w > w - 4) bx = w - 4 - m.w
      if (bx < 4) bx = 4
      if (by + m.h > h - 4) by = h - 4 - m.h
      drawBadge(g, font, bx, by, v.name, v.distText)
      return
    }
    // 가장자리 — 화살표는 바깥(시야 방향)을 향하고 배지는 안쪽에 붙인다
    drawEdgeArrow(g, v.x, v.y, v.dirX, v.dirY)
    var em = badgeMetrics(font, v.name, v.distText)
    var ex = v.x, ey = v.y
    var bxx, byy
    if (v.edge === 'left') { bxx = ex + 13; byy = ey - em.h / 2 }
    else if (v.edge === 'right') { bxx = ex - 13 - em.w; byy = ey - em.h / 2 }
    else if (v.edge === 'top') { bxx = ex - em.w / 2; byy = ey + 13 }
    else { bxx = ex - em.w / 2; byy = ey - 13 - em.h }
    if (bxx < 4) bxx = 4
    if (bxx + em.w > w - 4) bxx = w - 4 - em.w
    if (bxx < 4) bxx = 4
    if (byy < 4) byy = 4
    if (byy + em.h > h - 4) byy = h - 4 - em.h
    drawBadge(g, font, bxx, byy, v.name, v.distText)
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 마인크래프트 상태 읽기 (카메라 · 시선 · FOV · 화면 크기 · 차원)
  // ══════════════════════════════════════════════════════════════
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try { if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) } } catch (e0) { sw = 0; sh = 0 }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) { sw = 0; sh = 0 }
    }
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    return { w: sw, h: sh }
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
    var out = { x: NaN, y: NaN, z: NaN, yaw: NaN, pitch: NaN, fov: readFov() }
    var got = false
    // 1순위: 게임 카메라(3인칭 포함 실제 시점)
    try {
      var gr = mc.gameRenderer
      if (gr) {
        var cam = gr.getMainCamera()
        if (cam) {
          var p = cam.getPosition()
          var cx = vecX(p), cy = vecY(p), cz = vecZ(p)
          var yaw = Number(cam.getYRot()), pitch = Number(cam.getXRot())
          if (isFinite(cx) && isFinite(cy) && isFinite(cz) && isFinite(yaw) && isFinite(pitch)) {
            out.x = cx; out.y = cy; out.z = cz; out.yaw = yaw; out.pitch = pitch
            got = true
          }
        }
      }
    } catch (e1) { got = false }
    // 2순위: 플레이어 눈 위치 + 시선각
    if (!got) {
      try {
        var pl = mc.player
        var ep = pl.getEyePosition()
        var ex = vecX(ep), ey = vecY(ep), ez = vecZ(ep)
        var pyaw = Number(pl.getYRot()), ppitch = Number(pl.getXRot())
        if (isFinite(ex) && isFinite(ey) && isFinite(ez)) {
          out.x = ex; out.y = ey; out.z = ez
          out.yaw = isFinite(pyaw) ? pyaw : 0
          out.pitch = isFinite(ppitch) ? ppitch : 0
          got = true
        }
      } catch (e2) { got = false }
    }
    return out
  }
  function readPlayerPos() {
    var out = { x: NaN, y: NaN, z: NaN }
    try {
      var pl = mc.player
      try { out.x = Number(pl.getX()); out.y = Number(pl.getY()); out.z = Number(pl.getZ()) } catch (e0) {}
      if (!isFinite(out.x)) { try { out.x = Number(pl.x) } catch (e1) {} }
      if (!isFinite(out.y)) { try { out.y = Number(pl.y) } catch (e2) {} }
      if (!isFinite(out.z)) { try { out.z = Number(pl.z) } catch (e3) {} }
    } catch (e4) {}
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
    if (!out || out === 'undefined') {
      try {
        var pl = mc.player
        var lv2 = pl.level
        if (lv2) { try { out = String(lv2.dimension().location()) } catch (e3) {} }
      } catch (e4) {}
    }
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgDim(id) {
    return String(id || '').indexOf(DIM) >= 0
  }

  // ══════════════════════════════════════════════════════════════
  // 5) HUD 렌더 (RenderGuiEvent$Post)
  // ══════════════════════════════════════════════════════════════
  function heEditing() {
    return !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
  }
  // 핑이 그려지는 화면 박스 — 실제 핑(view)이 있으면 그 자리, 없으면 기본 자리(화면 위쪽 가운데)
  function pingBox(v, sw, sh) {
    var w = HE_BOX_W, h = HE_BOX_H
    if (v && v.active && isFinite(Number(v.x)) && isFinite(Number(v.y))) {
      var cx = Number(v.x)
      var cy = Number(v.y) - (v.mode === 'in' ? 20 : 0)
      var bx = Math.round(cx - w / 2)
      var by = Math.round(cy - h / 2)
      if (bx < 2) bx = 2
      if (bx + w > sw - 2) bx = Math.max(2, sw - 2 - w)
      if (by < 2) by = 2
      if (by + h > sh - 2) by = Math.max(2, sh - 2 - h)
      return { x: bx, y: by, w: w, h: h }
    }
    return { x: Math.round((sw - w) / 2), y: Math.round(sh * 0.30), w: w, h: h }
  }
  // HUD 편집 중 실사용 길 안내가 없을 때 보여 주는 데모 핑 (실제 drawPing 을 그대로 쓴다)
  function demoView(sw, sh) {
    var b = pingBox(null, sw, sh)
    var cx = b.x + b.w / 2
    var cy = b.y + b.h / 2 + 20
    return { active: true, arrived: false, mode: 'in', x: cx, y: cy, dist: 120, distText: '120m', name: '목표', dirX: 0, dirY: 0, edge: '', front: true, ndcX: 0, ndcY: 0, depth: 10, relYaw: 0, relElev: 0, w: sw, h: sh }
  }
  function onHud(event) {
    lastView.active = false
    lastView.arrived = false
    var g = evGui(event)
    if (!g) return
    if (!mc) return
    try { if (!mc.player) return } catch (eP) { return }
    var editing = heEditing()
    try { if (mc.screen != null && !editing) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var st = (W.cli && typeof W.cli.state === 'function') ? W.cli.state() : null
    var navOn = !!(st && st.nav && st.nav.on)
    var size = null
    var view = null
    if (navOn) {
      // 차원 확인 — state.dim 과 클라 실제 차원 모두 kubejs:rrpg 여야 한다
      var sd = String(st.dim || '')
      var dimOk = (!sd || isRrpgDim(sd))
      if (dimOk) {
        var cd = clientDimId()
        if (cd && !isRrpgDim(cd)) dimOk = false
      }
      if (dimOk) {
        size = screenSize(g)
        var cam = readCamera()
        var pl = readPlayerPos()
        if (isFinite(pl.x) && isFinite(pl.z)) {
          view = computePing({
            navX: st.nav.x, navZ: st.nav.z, navName: st.nav.name,
            px: pl.x, py: pl.y, pz: pl.z,
            camX: cam.x, camY: cam.y, camZ: cam.z,
            yaw: cam.yaw, pitch: cam.pitch, fov: cam.fov,
            w: size.w, h: size.h, pingY: PING_Y
          })
          lastView = view
          if (!view.active) view = null
        }
      }
    }
    if (!view) {
      if (!editing) return
      if (!size) size = screenSize(g)
      view = demoView(size.w, size.h)
    }
    if (!size) size = screenSize(g)
    // HUD 편집(2026-12-31) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      try { heOff = HudEditApi.getOffset(WIDGET_ID, size.w, size.h) } catch (eO) { heOff = null }
      if (heOff && heOff.hidden) return
    }
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var box = pingBox(view, size.w, size.h)
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, WIDGET_ID, box.x, box.y, box.w, box.h)
    }
    try { drawPing(g, font, view, Date.now()) } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eEp) {} }
    }
  }

  // 이벤트 등록 — 모든 바닐라 HUD 뒤(Post). 실패해도 게임에는 영향 없게 감싼다.
  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      try { onHud(event) } catch (e) { logOnce('hud', e) }
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
    } catch (e2) {
      try { console.error(TAG + 'RenderGuiEvent$Post 등록 실패: ' + e2) } catch (e3) {}
    }
  }

  // 클라 다리 — QA·다른 스크립트용 (기존 W.cli 객체에 속성만 얹는다)
  if (W.cli && typeof W.cli === 'object') {
    W.cli.ping = {
      compute: computePing,
      camBasis: camBasis,
      normYaw: normYaw,
      clampEdge: clampEdge,
      fmtDist: fmtDist,
      last: function () { return lastView },
      box: function (sw, sh) { return pingBox(lastView && lastView.active ? lastView : null, sw, sh) },
      demoView: demoView,
      drawAt: function (g, font, view, now) { drawPing(g, font, view, now) }
    }
  } else {
    console.error(TAG + 'W.cli 가 없습니다 — RRPG_Map_Client_v1.js 를 먼저 불러와야 합니다.')
  }

  // HUD 편집 등록(2026-12-31) — 길 안내 핑 (화면 위 3D 목표 핀+거리 배지 · 숨김/이동/배율)
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register(WIDGET_ID, {
        label: WIDGET_LABEL,
        bounds: function (sw, sh) {
          if (lastView && lastView.active) return pingBox(lastView, sw, sh)
          return pingBox(null, sw, sh)
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 (3D 위치 핑 · 시야 안 핀+배지 · 시야 밖 가장자리 화살표 · 실시간 거리 · RenderGuiEvent$Post)')
})()
