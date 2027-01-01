// kubejs/client_scripts/HudEdit_Client_v1.js
// 🎛️ HUD 편집 모드 공통 모듈 — 클라이언트 전용 (v1 · 2026-12-30)
//   필요: kubejs/startup_scripts/HudEdit_Shared_v1.js (global.HudEdit 그릇 — startup 전용)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 우리 KubeJS HUD 스크립트들이 global.HudEdit.register(id, { label, bounds }) 로
//      자기 기본 자리·크기를 알려 주면, 편집 화면(상단 [HUD 편집] [초기화] [완료] 바)에서
//      위젯을 드래그로 옮기고 마우스 휠 / + − 키로 크기(0.6~1.6)를 바꾼다.
//   2) 위젯별 { dx, dy, scale, hidden } 을 게임 폴더 루트 raks_hud_layout.json 에 저장한다.
//      · SkillTab_Client_v1.js(raks_skill_keys.json) 와 같은 방식 — commons-io FileUtils +
//        게임 폴더 루트. kubejs/·config/ 안 파일은 런처 패치 때 지워질 수 있고,
//        java.io/java.nio 는 KubeJS 클래스 필터가 막는다.
//      · 파일이 없거나 dx=dy=0 · scale=1 이면 getOffset 은 active=false → 각 HUD 가
//        pose 변환을 아예 하지 않는다(기존과 픽셀 단위 100% 동일).
//      · 예전 이름 config/hud_layout.json · kubejs/config/hud_layout.json
//        · config/raks_hud_layout.json 이 있으면 읽어 와 마이그레이션한다.
//   3) global.HudEdit API (HudEdit_Shared_v1.js 가 만든 객체의 속성만 채운다):
//      · open()            — 편집 화면 열기 (F12 임시 단축키 · 추후 ESC 메뉴 [HUD 편집] 버튼 연결용)
//      · close(commit)     — 편집 화면 닫기 (commit=true 저장)
//      · isEditing()       — 편집 모드 중인지 (HUD 들이 screen 열림 중에도 실시간 미리보기를 그린다)
//      · register(id, meta) — { label, bounds(w,h)->{x,y,w,h}, minScale?, maxScale?, snapX?, snapY? }
//      · getOffset(id[, w, h]) — { dx, dy, scale, hidden, active, x, y, w, h } (화면 경계 클램프 포함)
//      · getBounds(id[, w, h]) — 현재 적용된 화면 좌표 박스
//      · isVisible(id) / getHidden(id) — 표시/숨김 상태 (편집 중에는 작업 중인 live 값, 평소엔 저장 값)
//      · beginPose(g, id, x, y, w, h) / endPose(g) — 오프셋·배율이 있을 때만 pose 를 밀고 되돌린다
//      · getLayout() / reload()
//
// ── 편집 조작 ────────────────────────────────────────────────────
//   · 드래그              — 위젯 이동 (화면 중앙 X/Y 6px 이내면 스냅 + 가이드선, Shift 누르면 자유 이동)
//   · 마우스 휠 / + −     — 위젯 크기 0.05 씩 (0.6 ~ 1.6)
//   · 방향키              — 1px 미세 이동 (Shift+방향키 5px)
//   · 눈 아이콘 버튼       — 그 위젯 표시 ↔ 숨김 (숨긴 위젯은 편집 화면에서 반투명 점선 + [숨김] 배지로 남는다)
//   · 우클릭              — 그 위젯만 기본 위치·크기로 초기화
//   · 가운데 클릭 / H     — 그 위젯 숨김 ↔ 표시 (눈 아이콘과 같은 동작)
//   · [초기화]            — 등록된 모든 위젯을 기본 위치·크기·표시로 초기화
//   · [완료] / Enter      — 저장하고 닫기 · ESC — 저장하지 않고 닫기
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//               블록 안 var 금지 · global 새 키 대입 금지(HE 속성만 채운다).
(function () {
  var HE = (typeof global !== 'undefined' && global) ? global.HudEdit : null
  if (!HE) {
    console.error('[HUD편집] kubejs/startup_scripts/HudEdit_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[HUD편집] '
  var VERSION = Number(HE.VERSION) || 1
  var CFG_FILE = HE.CFG_FILE ? String(HE.CFG_FILE) : 'raks_hud_layout.json'
  var MIN_SCALE = Number(HE.MIN_SCALE) || 0.6
  var MAX_SCALE = Number(HE.MAX_SCALE) || 1.6
  var SCALE_STEP = Number(HE.SCALE_STEP) || 0.05
  var SNAP_PX = Number(HE.SNAP_PX) || 6
  // 화면 경계 클램프 여유 1px — RpgHud 기본 바닥 여백(PADB_D·s = 1px)을 그대로 허용해 기본 위치 0px 오차 보장
  var EDGE_MARGIN = 1
  var GLFW_F12 = 301

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.warn(TAG + 'Minecraft 인스턴스를 얻지 못했습니다 — HUD 편집을 사용할 수 없습니다.')
    return
  }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  var FileUtilsCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (e2) { FileUtilsCls = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── 색 — 모던 다크 (반투명 차콜 + 스틸 블루 + 골드 선택) ──────────
  var COL_BAR_BG = (0xF2141822 | 0)
  var COL_BAR_BORDER = (0xFF344056 | 0)
  var COL_TEXT = (0xFFF2F5FA | 0)
  var COL_TEXT_DIM = (0xFF9AA4B5 | 0)
  var COL_BTN_BG = (0xFF242C3C | 0)
  var COL_BTN_BG_HOVER = (0xFF33405A | 0)
  var COL_BTN_BORDER = (0x663C4A62 | 0)
  var COL_BTN_DONE = (0xFFF2F4F8 | 0)
  var COL_BTN_DONE_HOVER = (0xFFFFFFFF | 0)
  var COL_BTN_DONE_TEXT = (0xFF141924 | 0)
  var COL_ACCENT = (0xFFFFD166 | 0)
  var COL_BOX_FILL = (0x3010141E | 0)
  var COL_BOX_FILL_SEL = (0x38FFD166 | 0)
  var COL_BOX_FILL_HIDDEN = (0x1A8A909C | 0)
  var COL_BOX_BORDER = (0xB07FA6D8 | 0)
  var COL_BOX_BORDER_HOVER = (0xFFE8F0FA | 0)
  var COL_BOX_HIDDEN = (0x99898F9C | 0)
  var COL_CHIP_BG = (0xE80E131D | 0)
  var COL_CHIP_BORDER = (0xCC3C4A62 | 0)
  var COL_CHIP_TEXT = (0xFFF4F6FA | 0)
  var COL_INFO_BG = (0xCC0B0F17 | 0)
  var COL_INFO_TEXT = (0xFFBFD7F5 | 0)
  var COL_INFO_HIDDEN = (0xFFC9CED8 | 0)
  var COL_GUIDE = (0xCCFFD166 | 0)
  var COL_HINT_BG = (0xB80B0E15 | 0)
  var COL_DIVIDER = (0x663A4860 | 0)
  var COL_WHITE_LINE = (0xFFFFFFFF | 0)
  var COL_DARK_INK = (0xFF141924 | 0)
  // 눈 아이콘 토글 버튼 · [숨김] 배지 (2026-12-31)
  var COL_EYE_BG = (0xE8121824 | 0)
  var COL_EYE_BG_HOVER = (0xE82B3850 | 0)
  var COL_EYE_BORDER = (0xCC3C4A62 | 0)
  var COL_EYE_BORDER_HOVER = (0xFFFFFFFF | 0)
  var COL_EYE_OFF_BG = (0xE82C161D | 0)
  var COL_EYE_OFF_BG_HOVER = (0xE844222B | 0)
  var COL_EYE_OFF_BORDER = (0xCCC85C66 | 0)
  var COL_EYE_SCLERA = (0xFFF2F5FA | 0)
  var COL_EYE_IRIS = (0xFF5FA8FF | 0)
  var COL_EYE_PUPIL = (0xFF141924 | 0)
  var COL_EYE_GLINT = (0xFFFFFFFF | 0)
  var COL_EYE_OFF_GLYPH = (0xFF9AA4B5 | 0)
  var COL_EYE_SLASH = (0xFFFF7E70 | 0)
  var COL_BADGE_HIDDEN_BG = (0xE62A151B | 0)
  var COL_BADGE_HIDDEN_BORDER = (0xCCE06A6A | 0)
  var COL_BADGE_HIDDEN_TEXT = (0xFFFFC6BC | 0)
  var EYE_SIZE = 16
  var EYE_GAP = 3

  // ── 상태 ───────────────────────────────────────────────────────
  var registry = []
  var byId = {}
  var saved = {}        // 저장된/확정 배치 { id: { dx, dy, scale, hidden } }
  var live = {}         // 편집 중 작업 배치 (완료할 때만 saved 로 커밋)
  var editing = false
  var currentScreen = null
  var selId = ''
  var hoverId = ''
  var hoverEyeId = ''
  var drag = null
  var snapX = false
  var snapY = false
  var notice = ''
  var noticeUntil = 0
  var warnSave = false

  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) return lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function round1(v) { return Math.round(Number(v) * 10) / 10 }

  function normalizeEntry(raw) {
    var dx = 0, dy = 0, sc = 1, hid = false, n = 0
    if (raw && typeof raw === 'object') {
      n = Number(raw.dx); if (isFinite(n)) dx = round1(n)
      n = Number(raw.dy); if (isFinite(n)) dy = round1(n)
      n = Number(raw.scale); if (isFinite(n) && n > 0) sc = round2(clampNum(n, MIN_SCALE, MAX_SCALE))
      hid = !!raw.hidden
    }
    return { dx: dx, dy: dy, scale: sc, hidden: hid }
  }
  function copyEntry(e) {
    var s = e || {}
    return { dx: Number(s.dx) || 0, dy: Number(s.dy) || 0, scale: (Number(s.scale) > 0) ? Number(s.scale) : 1, hidden: !!s.hidden }
  }
  function copyMap(src) {
    var out = {}
    var k
    for (k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue
      out[k] = copyEntry(src[k])
    }
    return out
  }
  function ensureEntry(map, id) {
    var e = map[id]
    if (!e) { e = { dx: 0, dy: 0, scale: 1, hidden: false }; map[id] = e }
    return e
  }

  // ── 화면 크기 ──────────────────────────────────────────────────
  function screenSize() {
    var w = 0, h = 0
    try {
      var win = mc.getWindow()
      if (win) { w = Number(win.getGuiScaledWidth()); h = Number(win.getGuiScaledHeight()) }
    } catch (e1) {}
    if (!(w > 0) || !(h > 0)) {
      try { if (mc.screen) { w = Number(mc.screen.width); h = Number(mc.screen.height) } } catch (e2) {}
    }
    if (!(w > 0)) w = 480
    if (!(h > 0)) h = 270
    return { w: w, h: h }
  }
  function currentSize() {
    if (currentScreen) {
      var w = Number(currentScreen.width), h = Number(currentScreen.height)
      if (w > 0 && h > 0) return { w: w, h: h }
    }
    return screenSize()
  }
  function isShiftDown() {
    try { if (McScreen && typeof McScreen.hasShiftDown === 'function') return !!McScreen.hasShiftDown() } catch (e) {}
    return false
  }

  // ── 등록 ───────────────────────────────────────────────────────
  function register(id, meta) {
    var sid = String(id === undefined || id === null ? '' : id)
    if (!sid) return false
    var m = meta || {}
    var label = (m.label !== undefined && m.label !== null) ? String(m.label) : sid
    var boundsFn = (typeof m.bounds === 'function') ? m.bounds : null
    var minS = (isFinite(Number(m.minScale)) && Number(m.minScale) > 0) ? Number(m.minScale) : MIN_SCALE
    var maxS = (isFinite(Number(m.maxScale)) && Number(m.maxScale) > 0) ? Number(m.maxScale) : MAX_SCALE
    var entMeta = {
      id: sid, label: label, bounds: boundsFn, minScale: minS, maxScale: maxS,
      snapX: m.snapX !== false, snapY: m.snapY !== false
    }
    var found = false
    var i
    for (i = 0; i < registry.length; i++) {
      if (registry[i].id === sid) { registry[i] = entMeta; found = true; break }
    }
    if (!found) registry.push(entMeta)
    byId[sid] = entMeta
    if (!saved[sid]) saved[sid] = normalizeEntry(saved[sid])
    if (!live[sid]) live[sid] = copyEntry(saved[sid])
    return true
  }

  function defaultBounds(id, w, h) {
    var meta = byId[id]
    var b = null
    if (meta && typeof meta.bounds === 'function') {
      try { b = meta.bounds(w, h) } catch (err) { logOnce('bounds:' + id, err); b = null }
    }
    if (b) {
      var bx = Number(b.x), by = Number(b.y), bw = Number(b.w), bh = Number(b.h)
      if (isFinite(bx) && isFinite(by) && isFinite(bw) && isFinite(bh) && bw > 0 && bh > 0) {
        return { x: bx, y: by, w: bw, h: bh }
      }
    }
    return { x: 0, y: 0, w: 40, h: 20 }
  }

  // 기본 박스(중심 cx,cy)를 기준으로 dx·dy 만큼 옮기고 scale 배율(중심 고정) + 화면 경계 클램프
  function computeEffective(id, entry, w, h) {
    var b = defaultBounds(id, w, h)
    var e = entry || {}
    var sc = (isFinite(Number(e.scale)) && Number(e.scale) > 0) ? Number(e.scale) : 1
    sc = round2(clampNum(sc, MIN_SCALE, MAX_SCALE))
    var dx = isFinite(Number(e.dx)) ? Number(e.dx) : 0
    var dy = isFinite(Number(e.dy)) ? Number(e.dy) : 0
    var hid = !!e.hidden
    var cx = b.x + b.w / 2
    var cy = b.y + b.h / 2
    var nw = b.w * sc
    var nh = b.h * sc
    var minDx = EDGE_MARGIN + nw / 2 - cx
    var maxDx = w - EDGE_MARGIN - nw / 2 - cx
    var minDy = EDGE_MARGIN + nh / 2 - cy
    var maxDy = h - EDGE_MARGIN - nh / 2 - cy
    if (minDx > maxDx) dx = 0
    else if (dx < minDx) dx = minDx
    else if (dx > maxDx) dx = maxDx
    if (minDy > maxDy) dy = 0
    else if (dy < minDy) dy = minDy
    else if (dy > maxDy) dy = maxDy
    dx = round1(dx)
    dy = round1(dy)
    if (dx === 0) dx = 0
    if (dy === 0) dy = 0
    var ex = cx + dx - nw / 2
    var ey = cy + dy - nh / 2
    var active = (!hid) && (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001 || Math.abs(sc - 1) > 0.0001)
    return { x: ex, y: ey, w: nw, h: nh, dx: dx, dy: dy, scale: sc, hidden: hid, active: active, defX: b.x, defY: b.y, defW: b.w, defH: b.h }
  }

  function getOffset(id, w, h) {
    var sid = String(id === undefined || id === null ? '' : id)
    var ww = Number(w), hh = Number(h)
    if (!(ww > 0) || !(hh > 0)) { var sz = screenSize(); ww = sz.w; hh = sz.h }
    var map = editing ? live : saved
    var raw = map[sid] || null
    if (!raw || !byId[sid]) {
      return { dx: 0, dy: 0, scale: 1, hidden: false, active: false, x: 0, y: 0, w: 0, h: 0 }
    }
    var eff = computeEffective(sid, raw, ww, hh)
    return { dx: eff.dx, dy: eff.dy, scale: eff.scale, hidden: eff.hidden, active: eff.active, x: eff.x, y: eff.y, w: eff.w, h: eff.h }
  }
  function getBounds(id, w, h) {
    var sid = String(id === undefined || id === null ? '' : id)
    var ww = Number(w), hh = Number(h)
    if (!(ww > 0) || !(hh > 0)) { var sz = screenSize(); ww = sz.w; hh = sz.h }
    var map = editing ? live : saved
    var eff = computeEffective(sid, map[sid] || null, ww, hh)
    return { x: eff.x, y: eff.y, w: eff.w, h: eff.h, dx: eff.dx, dy: eff.dy, scale: eff.scale, hidden: eff.hidden, active: eff.active }
  }

  // ── 표시/숨김 공통 API (2026-12-31) ────────────────────────────
  //   편집 중에는 작업 중인 live, 평소에는 저장된 배치 기준 — 화면에 그리는 상태와 항상 같다.
  //   등록되지 않은 id 는 기본이 '표시'(hidden=false).
  function getHidden(id) {
    var sid = String(id === undefined || id === null ? '' : id)
    if (!sid) return false
    var map = editing ? live : saved
    var e = map[sid]
    return !!(e && e.hidden)
  }
  function isVisible(id) { return !getHidden(id) }

  // ── HUD 렌더러용 pose 변환 ──────────────────────────────────────
  //   오프셋·배율이 기본값이면 아무것도 하지 않고 false 를 돌려준다(0px 오차 보장).
  function beginPose(g, id, x, y, w, h) {
    if (!g || !g.pose) return false
    var ww = Number(w), hh = Number(h)
    if (!(ww > 0) || !(hh > 0)) return false
    var off = getOffset(id)
    if (!off.active) return false
    var pushed = false
    try {
      var cx = Number(x) + ww / 2
      var cy = Number(y) + hh / 2
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx + off.dx, cy + off.dy, 0)
      g.pose().scale(off.scale, off.scale, 1)
      g.pose().translate(-cx, -cy, 0)
      return true
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      logOnce('beginPose', e)
      return false
    }
  }
  function endPose(g) {
    try { if (g && g.pose) { g.pose().popPose(); return true } } catch (e) {}
    return false
  }

  // ── 저장 파일 (게임 폴더 루트 raks_hud_layout.json) ──────────────
  function fileAt(parts) {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var p = base.toPath()
      var i
      for (i = 0; i < parts.length; i++) p = p.resolve(parts[i])
      return p.toFile()
    } catch (e) { return null }
  }
  function readText(f) {
    if (!f || !FileUtilsCls) return ''
    try {
      if (!f.exists()) return ''
      return String(FileUtilsCls.readFileToString(f, 'UTF-8') || '')
    } catch (e) { return '' }
  }
  function escJson(s) {
    var t = String(s === undefined || s === null ? '' : s)
    var out = ''
    var i, c
    for (i = 0; i < t.length; i++) {
      c = t.charAt(i)
      if (c === '\\') out += '\\\\'
      else if (c === '"') out += '\\"'
      else if (c === '\n') out += '\\n'
      else if (c === '\r') out += '\\r'
      else if (c === '\t') out += '\\t'
      else out += c
    }
    return out
  }
  function parseLayoutText(text) {
    var data = null
    try { data = JSON.parse(String(text)) } catch (e) { data = null }
    if (!data || typeof data !== 'object') return null
    var src = (data.widgets && typeof data.widgets === 'object') ? data.widgets : data
    var out = {}
    var k
    for (k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue
      if (k === 'version') continue
      var raw = src[k]
      if (!raw || typeof raw !== 'object') continue
      out[String(k)] = normalizeEntry(raw)
    }
    return out
  }
  function serializeLayout() {
    var lines = ['{', '  "version": ' + VERSION + ',', '  "widgets": {']
    var ids = []
    var k
    for (k in saved) { if (Object.prototype.hasOwnProperty.call(saved, k)) ids.push(String(k)) }
    ids.sort()
    var i
    for (i = 0; i < ids.length; i++) {
      var e = copyEntry(saved[ids[i]])
      var row = '    "' + escJson(ids[i]) + '": { "dx": ' + round1(e.dx) +
        ', "dy": ' + round1(e.dy) + ', "scale": ' + round2(e.scale) +
        ', "hidden": ' + (e.hidden ? 'true' : 'false') + ' }'
      if (i < ids.length - 1) row += ','
      lines.push(row)
    }
    lines.push('  }')
    lines.push('}')
    lines.push('')
    return lines.join('\n')
  }
  function loadFromDisk() {
    var text = readText(fileAt([CFG_FILE]))
    if (!text) text = readText(fileAt(['config', 'hud_layout.json']))
    if (!text) text = readText(fileAt(['kubejs', 'config', 'hud_layout.json']))
    if (!text) text = readText(fileAt(['config', 'raks_hud_layout.json']))
    if (!text) return false
    var parsed = parseLayoutText(text)
    if (!parsed) return false
    saved = parsed
    if (!editing) live = copyMap(saved)
    return true
  }
  function saveToDisk() {
    var f = fileAt([CFG_FILE])
    if (!f || !FileUtilsCls) {
      if (!warnSave) { warnSave = true; console.warn(TAG + 'HUD 배치를 저장할 수 없습니다 (게임 폴더/FileUtils 없음)') }
      return false
    }
    try {
      FileUtilsCls.writeStringToFile(f, serializeLayout(), 'UTF-8', false)
      return true
    } catch (e) {
      if (!warnSave) { warnSave = true; console.warn(TAG + 'HUD 배치 저장 실패: ' + e) }
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  function fillG(g, x, y, w, h, col) {
    var xi = Math.round(Number(x) || 0), yi = Math.round(Number(y) || 0)
    var wi = Math.round(Number(w) || 0), hi = Math.round(Number(h) || 0)
    if (wi <= 0 || hi <= 0) return
    try { g.fill(xi, yi, xi + wi, yi + hi, col | 0) } catch (e) {}
  }
  function roundFill(g, x, y, w, h, r, col) {
    var xi = Math.round(Number(x) || 0), yi = Math.round(Number(y) || 0)
    var wi = Math.round(Number(w) || 0), hi = Math.round(Number(h) || 0)
    if (wi <= 0 || hi <= 0) return
    var rr = Math.round(Number(r) || 0)
    if (rr * 2 > wi) rr = Math.floor(wi / 2)
    if (rr * 2 > hi) rr = Math.floor(hi / 2)
    if (rr <= 0) { fillG(g, xi, yi, wi, hi, col); return }
    fillG(g, xi, yi + rr, wi, hi - rr * 2, col)
    var i, dy, inset, ix
    for (i = 0; i < rr; i++) {
      dy = rr - i - 0.5
      inset = rr - Math.sqrt(rr * rr - dy * dy)
      ix = Math.ceil(inset)
      fillG(g, xi + ix, yi + i, wi - ix * 2, 1, col)
      fillG(g, xi + ix, yi + hi - 1 - i, wi - ix * 2, 1, col)
    }
  }
  function roundBorder(g, x, y, w, h, r, col) {
    var xi = Math.round(Number(x) || 0), yi = Math.round(Number(y) || 0)
    var wi = Math.round(Number(w) || 0), hi = Math.round(Number(h) || 0)
    if (wi <= 0 || hi <= 0) return
    var rr = Math.round(Number(r) || 0)
    if (rr * 2 > wi) rr = Math.floor(wi / 2)
    if (rr * 2 > hi) rr = Math.floor(hi / 2)
    if (rr <= 0) {
      fillG(g, xi, yi, wi, 1, col)
      fillG(g, xi, yi + hi - 1, wi, 1, col)
      fillG(g, xi, yi, 1, hi, col)
      fillG(g, xi + wi - 1, yi, 1, hi, col)
      return
    }
    var i, dy, inset, ix
    for (i = 0; i < rr; i++) {
      dy = rr - i - 0.5
      inset = rr - Math.sqrt(rr * rr - dy * dy)
      ix = Math.ceil(inset)
      fillG(g, xi + ix, yi + i, 1, 1, col)
      fillG(g, xi + wi - ix - 1, yi + i, 1, 1, col)
      fillG(g, xi + ix, yi + hi - 1 - i, 1, 1, col)
      fillG(g, xi + wi - ix - 1, yi + hi - 1 - i, 1, 1, col)
    }
    fillG(g, xi + rr, yi, wi - rr * 2, 1, col)
    fillG(g, xi + rr, yi + hi - 1, wi - rr * 2, 1, col)
    fillG(g, xi, yi + rr, 1, hi - rr * 2, col)
    fillG(g, xi + wi - 1, yi + rr, 1, hi - rr * 2, col)
  }
  function roundBox(g, x, y, w, h, r, fill, border, borderW) {
    if (fill !== 0) roundFill(g, x, y, w, h, r, fill)
    if (border !== 0) {
      roundBorder(g, x, y, w, h, r, border)
      if (borderW >= 2 && w > 3 && h > 3) roundBorder(g, x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1), border)
    }
  }
  function drawStr(g, font, text, x, y, col, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var xi = Math.round(Number(x) || 0), yi = Math.round(Number(y) || 0)
    var c = col | 0
    var sh = !!shadow
    try { g.drawString(font, s, xi, yi, c, sh); return } catch (e1) {}
    try { g.drawString(font, s, xi, yi, c); return } catch (e2) {}
    try { g.drawString(font, s, xi, yi, c, sh, true) } catch (e3) {}
  }
  function textW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!(w > 0)) w = s.length * 6
    return w
  }
  function fmtSigned(n) {
    var v = Math.round(Number(n) || 0)
    if (v > 0) return '+' + v
    return String(v)
  }

  // ── 상단 바 배치 ────────────────────────────────────────────────
  function barLayout(w) {
    var bw = 240, bh = 30
    var bx = Math.round((w - bw) / 2)
    if (bx < 4) bx = 4
    var by = 8
    var doneW = 46, resetW = 54, gap = 6, pad = 6
    var doneX = bx + bw - pad - doneW
    var resetX = doneX - gap - resetW
    return {
      x: bx, y: by, w: bw, h: bh,
      titleX: bx + 14,
      resetX: resetX, resetY: by + 5, resetW: resetW, resetH: 20,
      doneX: doneX, doneY: by + 5, doneW: doneW, doneH: 20
    }
  }
  function hitRect(mx, my, x, y, w, h) {
    return mx >= x && mx <= x + w && my >= y && my <= y + h
  }
  function rectsOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2
  }

  // ── 위젯 박스 ──────────────────────────────────────────────────
  function liveEntryOf(id) {
    if (!live[id]) live[id] = normalizeEntry(live[id])
    return live[id]
  }
  // 이름 칩 · 좌표 칩의 자리 (그리기와 클릭 판정이 같은 식을 쓴다)
  function chipLayout(ent, eff, font, sw, sh) {
    var x = Math.round(eff.x), y = Math.round(eff.y)
    var bw = Math.max(1, Math.round(eff.w)), bh = Math.max(1, Math.round(eff.h))
    var label = ent.label
    var labelW = Math.ceil(textW(font, label)) + 10
    var nameY = y - 16
    var nameSide = 'above'
    if (nameY < 2) { nameY = y + bh + 3; nameSide = 'below' }
    if (nameY + 14 > sh - 2) { nameY = y + 3; nameSide = 'inside' }
    var nameX = x
    if (nameX + labelW > sw - 2) nameX = sw - 2 - labelW
    if (nameX < 2) nameX = 2
    var info = ''
    var dxi = Math.round(eff.dx), dyi = Math.round(eff.dy)
    if (dxi === 0 && dyi === 0) info += '기본'
    else info += 'X' + fmtSigned(dxi) + ' Y' + fmtSigned(dyi)
    info += ' · ' + Math.round(eff.scale * 100) + '%'
    var infoW = Math.ceil(textW(font, info)) + 10
    var infoX = x + bw - infoW
    if (infoX < 2) infoX = 2
    if (infoX + infoW > sw - 2) infoX = sw - 2 - infoW
    var infoY = 0
    if (nameSide === 'below') {
      // 이름 칩도 아래 — 겹치지 않게 그 밑으로
      infoY = nameY + 16
      if (infoY + 14 > sh - 2) infoY = y + bh - 17
    } else {
      infoY = y + bh + 3
      if (infoY + 14 > sh - 2) {
        if (nameSide === 'above' && nameY - 16 >= 2) infoY = nameY - 16
        else infoY = y + bh - 17
      }
    }
    if (infoY < 2) infoY = 2
    return {
      name: { x: nameX, y: nameY, w: labelW, h: 14 },
      info: { x: infoX, y: infoY, w: infoW, h: 14 },
      label: label, infoText: info
    }
  }
  function widgetAt(mx, my, w, h) {
    var i, ent, eff, cl
    var pad = 2
    for (i = registry.length - 1; i >= 0; i--) {
      ent = registry[i]
      eff = computeEffective(ent.id, liveEntryOf(ent.id), w, h)
      if (hitRect(mx, my, eff.x - pad, eff.y - pad, eff.w + pad * 2, eff.h + pad * 2)) return ent.id
    }
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return ''
    for (i = registry.length - 1; i >= 0; i--) {
      ent = registry[i]
      eff = computeEffective(ent.id, liveEntryOf(ent.id), w, h)
      cl = chipLayout(ent, eff, font, w, h)
      if (hitRect(mx, my, cl.name.x, cl.name.y, cl.name.w, cl.name.h)) return ent.id
      if (hitRect(mx, my, cl.info.x, cl.info.y, cl.info.w, cl.info.h)) return ent.id
    }
    return ''
  }

  // ── 눈(표시/숨김) 버튼 · [숨김] 배지 자리 (그리기와 클릭 판정이 같은 식을 쓴다) ──
  function eyeLayout(ent, eff, font, sw, sh) {
    var cl = chipLayout(ent, eff, font, sw, sh)
    var size = EYE_SIZE
    var x = cl.name.x + cl.name.w + EYE_GAP
    var y = cl.name.y - 1
    var onRight = true
    if (x + size > sw - 2) {
      x = cl.name.x - EYE_GAP - size
      onRight = false
    }
    if (x < 2) x = 2
    if (x + size > sw - 2) x = Math.max(2, sw - 2 - size)
    if (y < 2) y = 2
    if (y + size > sh - 2) y = Math.max(2, sh - 2 - size)
    return { x: Math.round(x), y: Math.round(y), w: size, h: size, side: onRight ? 'right' : 'left' }
  }
  function hiddenBadgeLayout(ent, eff, font, sw, sh) {
    var er = eyeLayout(ent, eff, font, sw, sh)
    var label = '[숨김]'
    var bw = Math.ceil(textW(font, label)) + 8
    var bh = 14
    var x = er.x + er.w + EYE_GAP
    var y = er.y + 1
    if (er.side !== 'right' || x + bw > sw - 2) x = er.x - EYE_GAP - bw
    if (x < 2) x = 2
    if (x + bw > sw - 2) x = Math.max(2, sw - 2 - bw)
    if (y < 2) y = 2
    if (y + bh > sh - 2) y = Math.max(2, sh - 2 - bh)
    return { x: Math.round(x), y: Math.round(y), w: bw, h: bh }
  }
  // 눈 버튼(또는 숨김 배지) 위에 포인터가 있으면 그 위젯 id (위에 그려진 것 우선)
  //   눈 버튼을 배지보다 먼저 판정한다 — 기본 배치에서 위젯들이 겹쳐 이웃 [숨김] 배지가
  //   다른 위젯의 눈 버튼을 덮어도, 눈 버튼을 누르면 반드시 그 눈 버튼의 위젯이 토글된다.
  function eyeAt(mx, my, w, h) {
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return ''
    var i, ent, eff, er, br
    for (i = registry.length - 1; i >= 0; i--) {
      ent = registry[i]
      eff = computeEffective(ent.id, liveEntryOf(ent.id), w, h)
      er = eyeLayout(ent, eff, font, w, h)
      if (hitRect(mx, my, er.x, er.y, er.w, er.h)) return ent.id
    }
    for (i = registry.length - 1; i >= 0; i--) {
      ent = registry[i]
      eff = computeEffective(ent.id, liveEntryOf(ent.id), w, h)
      if (!eff.hidden) continue
      br = hiddenBadgeLayout(ent, eff, font, w, h)
      if (hitRect(mx, my, br.x, br.y, br.w, br.h)) return ent.id
    }
    return ''
  }

  function drawChip(g, font, text, x, y, bg, border, txtCol, maxRight) {
    var tw = textW(font, text)
    var cw = Math.ceil(tw) + 10
    var ch = 14
    var cx = Math.round(x)
    var cy = Math.round(y)
    if (maxRight !== undefined && cx + cw > maxRight) cx = Math.round(maxRight - cw)
    if (cx < 2) cx = 2
    roundFill(g, cx, cy, cw, ch, 5, bg)
    roundBorder(g, cx, cy, cw, ch, 5, border)
    drawStr(g, font, text, cx + 5, cy + 3, txtCol, true)
    return cw
  }

  // 점선 테두리 — 숨긴 위젯 박스 (반투명 점선 + [숨김] 배지)
  function dashedH(g, x1, x2, y, col, dash, gap) {
    var step = dash + gap
    var i, len
    for (i = x1; i < x2; i += step) {
      len = dash
      if (i + len > x2) len = x2 - i
      fillG(g, i, y, len, 1, col)
    }
  }
  function dashedV(g, x, y1, y2, col, dash, gap) {
    var step = dash + gap
    var i, len
    for (i = y1; i < y2; i += step) {
      len = dash
      if (i + len > y2) len = y2 - i
      fillG(g, x, i, 1, len, col)
    }
  }
  function drawDashedBox(g, x, y, w, h, col) {
    var dash = 5, gap = 3
    if (w <= 0 || h <= 0) return
    dashedH(g, x, x + w, y, col, dash, gap)
    dashedH(g, x, x + w, y + h - 1, col, dash, gap)
    dashedV(g, x, y, y + h, col, dash, gap)
    dashedV(g, x + w - 1, y, y + h, col, dash, gap)
  }
  // 눈 아이콘 버튼 — 표시: 열린 눈(푸른 홍채) · 숨김: 회색 눈 + 빨간 사선
  function drawEyeButton(g, r, hidden, hovered) {
    var bx = r.x, by = r.y, s = r.w
    var bg = hidden ? (hovered ? COL_EYE_OFF_BG_HOVER : COL_EYE_OFF_BG) : (hovered ? COL_EYE_BG_HOVER : COL_EYE_BG)
    var bd = hidden ? (hovered ? COL_EYE_BORDER_HOVER : COL_EYE_OFF_BORDER) : (hovered ? COL_EYE_BORDER_HOVER : COL_EYE_BORDER)
    roundFill(g, bx, by, s, s, 5, bg)
    roundBorder(g, bx, by, s, s, 5, bd)
    // 눈 모양(12×6) — 버튼 안 가운데
    var x0 = bx + 2, y0 = by + 5
    var sc = hidden ? COL_EYE_OFF_GLYPH : COL_EYE_SCLERA
    fillG(g, x0 + 3, y0 + 0, 6, 1, sc)
    fillG(g, x0 + 1, y0 + 1, 10, 1, sc)
    fillG(g, x0 + 0, y0 + 2, 12, 2, sc)
    fillG(g, x0 + 1, y0 + 4, 10, 1, sc)
    fillG(g, x0 + 3, y0 + 5, 6, 1, sc)
    if (!hidden) {
      fillG(g, x0 + 4, y0 + 1, 4, 4, COL_EYE_IRIS)
      fillG(g, x0 + 5, y0 + 2, 2, 2, COL_EYE_PUPIL)
      fillG(g, x0 + 4, y0 + 1, 1, 1, COL_EYE_GLINT)
    } else {
      var i
      for (i = 0; i < 10; i++) fillG(g, bx + 3 + i, by + 3 + i, 2, 2, COL_EYE_SLASH)
    }
  }
  function drawHiddenBadge(g, font, r) {
    roundFill(g, r.x, r.y, r.w, r.h, 5, COL_BADGE_HIDDEN_BG)
    roundBorder(g, r.x, r.y, r.w, r.h, 5, COL_BADGE_HIDDEN_BORDER)
    drawStr(g, font, '[숨김]', r.x + 4, r.y + 3, COL_BADGE_HIDDEN_TEXT, true)
  }
  // 이름 칩 · 좌표·배율 칩 · 눈 버튼 · [숨김] 배지 (박스 위에 얹는 것들 — 겹침 재그리기에서도 같은 함수)
  function drawWidgetOverlay(g, font, ent, eff, selected, sw, sh, eyeHover) {
    var hid = !!eff.hidden
    var cl = chipLayout(ent, eff, font, sw, sh)
    drawChip(g, font, cl.label, cl.name.x, cl.name.y, COL_CHIP_BG, selected ? COL_ACCENT : COL_CHIP_BORDER, hid ? COL_TEXT_DIM : COL_CHIP_TEXT, sw - 2)
    drawChip(g, font, cl.infoText, cl.info.x, cl.info.y, COL_INFO_BG, COL_CHIP_BORDER, hid ? COL_INFO_HIDDEN : COL_INFO_TEXT, sw - 2)
    drawEyeButton(g, eyeLayout(ent, eff, font, sw, sh), hid, !!eyeHover)
    if (hid) drawHiddenBadge(g, font, hiddenBadgeLayout(ent, eff, font, sw, sh))
  }

  function drawWidgetBox(g, font, ent, eff, selected, hovered, sw, sh, eyeHover) {
    var x = Math.round(eff.x), y = Math.round(eff.y)
    var bw = Math.max(1, Math.round(eff.w)), bh = Math.max(1, Math.round(eff.h))
    var hid = !!eff.hidden
    if (hid) {
      // 숨긴 위젯 — 반투명 회색 면 + 점선 테두리 (편집 화면에서만 보인다 · 언제든 눈 아이콘으로 다시 켬)
      roundFill(g, x, y, bw, bh, 6, COL_BOX_FILL_HIDDEN)
      drawDashedBox(g, x, y, bw, bh, selected ? COL_ACCENT : (hovered ? COL_BOX_BORDER_HOVER : COL_BOX_HIDDEN))
    } else {
      var fillCol = selected ? COL_BOX_FILL_SEL : COL_BOX_FILL
      var borderCol = selected ? COL_ACCENT : (hovered ? COL_BOX_BORDER_HOVER : COL_BOX_BORDER)
      roundFill(g, x, y, bw, bh, 6, fillCol)
      roundBorder(g, x, y, bw, bh, 6, borderCol)
      if (selected && bw > 3 && bh > 3) roundBorder(g, x + 1, y + 1, bw - 2, bh - 2, 5, borderCol)
    }
    if (selected) {
      var hs = 4
      fillG(g, x - 2, y - 2, hs, hs, COL_ACCENT)
      fillG(g, x + bw - hs + 2, y - 2, hs, hs, COL_ACCENT)
      fillG(g, x - 2, y + bh - hs + 2, hs, hs, COL_ACCENT)
      fillG(g, x + bw - hs + 2, y + bh - hs + 2, hs, hs, COL_ACCENT)
    }
    drawWidgetOverlay(g, font, ent, eff, selected, sw, sh, eyeHover)
  }

  function drawTopBar(g, font, w, mx, my, clicks) {
    var L = barLayout(w)
    roundFill(g, L.x, L.y, L.w, L.h, 9, COL_BAR_BG)
    roundBorder(g, L.x, L.y, L.w, L.h, 9, COL_BAR_BORDER)
    var ty = L.y + Math.round((L.h - 8) / 2)
    // 작은 슬라이더 아이콘 (세로 3줄) — 라벨 왼쪽
    fillG(g, L.x + 12, L.y + 10, 8, 1, COL_ACCENT)
    fillG(g, L.x + 12, L.y + 14, 8, 1, COL_TEXT_DIM)
    fillG(g, L.x + 12, L.y + 18, 8, 1, COL_TEXT_DIM)
    drawStr(g, font, 'HUD 편집', L.titleX, ty, COL_TEXT, true)
    fillG(g, L.resetX - 9, L.y + 8, 1, L.h - 16, COL_DIVIDER)

    var rHov = hitRect(mx, my, L.resetX, L.resetY, L.resetW, L.resetH)
    roundBox(g, L.resetX, L.resetY, L.resetW, L.resetH, 6, rHov ? COL_BTN_BG_HOVER : COL_BTN_BG, rHov ? COL_WHITE_LINE : COL_BTN_BORDER, 1)
    var rtw = textW(font, '초기화')
    drawStr(g, font, '초기화', L.resetX + Math.round((L.resetW - rtw) / 2), L.resetY + Math.round((L.resetH - 8) / 2), COL_TEXT, false)
    clicks(L.resetX, L.resetY, L.resetW, L.resetH, 'reset')

    var dHov = hitRect(mx, my, L.doneX, L.doneY, L.doneW, L.doneH)
    roundFill(g, L.doneX, L.doneY, L.doneW, L.doneH, 6, dHov ? COL_BTN_DONE_HOVER : COL_BTN_DONE)
    var dtw = textW(font, '완료')
    drawStr(g, font, '완료', L.doneX + Math.round((L.doneW - dtw) / 2), L.doneY + Math.round((L.doneH - 8) / 2), COL_BTN_DONE_TEXT, false)
    clicks(L.doneX, L.doneY, L.doneW, L.doneH, 'done')
  }

  function drawHint(g, font, w, h, now) {
    var text = '드래그 이동 · 휠/+− 크기 · 눈 아이콘 표시/숨김 · 우클릭 초기화 · ESC 취소'
    var isNotice = false
    if (notice && now < noticeUntil) { text = notice; isNotice = true }
    var tw = textW(font, text)
    var bw = Math.ceil(tw) + 20
    var bx = Math.round((w - bw) / 2)
    if (bx < 2) bx = 2
    // 상단 바 바로 아래 — 하단 HUD(전투 HUD·돈 HUD)를 가리지 않는다
    var L = barLayout(w)
    var by = L.y + L.h + 4
    if (by + 15 > h - 2) by = h - 17
    roundFill(g, bx, by, bw, 15, 5, COL_HINT_BG)
    if (isNotice) roundBorder(g, bx, by, bw, 15, 5, COL_ACCENT)
    drawStr(g, font, text, bx + 10, by + 4, isNotice ? COL_ACCENT : COL_INFO_TEXT, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 편집 동작
  // ══════════════════════════════════════════════════════════════
  function setNotice(text, ms) {
    notice = String(text || '')
    noticeUntil = Date.now() + (Number(ms) || 1400)
  }
  function resetAllWidgets() {
    var i, id
    for (i = 0; i < registry.length; i++) {
      id = registry[i].id
      live[id] = { dx: 0, dy: 0, scale: 1, hidden: false }
    }
    selId = ''
    snapX = false
    snapY = false
    setNotice('전체 위젯을 기본 위치·크기·표시로 초기화했습니다')
  }
  function resetOneWidget(id) {
    if (!id) return
    live[id] = { dx: 0, dy: 0, scale: 1, hidden: false }
    var meta = byId[id]
    setNotice((meta ? meta.label : id) + ' 초기화')
  }
  function toggleHidden(id) {
    if (!id) return
    var ent = ensureEntry(live, id)
    ent.hidden = !ent.hidden
    var meta = byId[id]
    setNotice((meta ? meta.label : id) + (ent.hidden ? ' 숨김' : ' 표시'))
  }
  function changeScale(id, delta) {
    if (!id) return
    var ent = ensureEntry(live, id)
    var meta = byId[id]
    var lo = meta ? meta.minScale : MIN_SCALE
    var hi = meta ? meta.maxScale : MAX_SCALE
    if (lo < MIN_SCALE) lo = MIN_SCALE
    if (hi > MAX_SCALE) hi = MAX_SCALE
    var ns = round2(clampNum(Number(ent.scale) + Number(delta), lo, hi))
    ent.scale = ns
    var sz = currentSize()
    var eff = computeEffective(id, ent, sz.w, sz.h)
    ent.dx = round1(eff.dx)
    ent.dy = round1(eff.dy)
  }
  function dragWidgetTo(mx, my) {
    if (!drag) return
    var sz = currentSize()
    var w = sz.w, h = sz.h
    var id = drag.id
    var ent = ensureEntry(live, id)
    var rawDx = drag.startDx + (mx - drag.startMx)
    var rawDy = drag.startDy + (my - drag.startMy)
    var b = defaultBounds(id, w, h)
    var dcx = b.x + b.w / 2
    var dcy = b.y + b.h / 2
    var meta = byId[id]
    var shift = isShiftDown()
    snapX = false
    snapY = false
    if (!shift && (!meta || meta.snapX !== false) && Math.abs(dcx + rawDx - w / 2) <= SNAP_PX) {
      rawDx = w / 2 - dcx
      snapX = true
    }
    if (!shift && (!meta || meta.snapY !== false) && Math.abs(dcy + rawDy - h / 2) <= SNAP_PX) {
      rawDy = h / 2 - dcy
      snapY = true
    }
    ent.dx = rawDx
    ent.dy = rawDy
    var eff = computeEffective(id, ent, w, h)
    ent.dx = round1(eff.dx)
    ent.dy = round1(eff.dy)
    if (Math.abs(mx - drag.startMx) > 0.5 || Math.abs(my - drag.startMy) > 0.5) drag.moved = true
  }
  function finish(commit) {
    var was = currentScreen
    if (commit) {
      saved = copyMap(live)
      saveToDisk()
    }
    editing = false
    currentScreen = null
    drag = null
    selId = ''
    hoverId = ''
    hoverEyeId = ''
    snapX = false
    snapY = false
    live = copyMap(saved)
    try { if (was && mc && mc.screen === was) mc.setScreen(null) } catch (e) {}
  }
  function commitAndClose() {
    finish(true)
  }
  function cancelEdit() {
    finish(false)
  }

  function onKeyEvent(event) {
    try {
      var key = 0, action = 0
      try { key = Number(event.getKey()) } catch (e0) { key = Number(event.key) || 0 }
      if (key !== GLFW_F12) return
      try { action = Number(event.getAction()) } catch (e1) { action = Number(event.action) || 0 }
      if (action !== 1) return
      if (!mc || !mc.player) return
      if (mc.screen != null) return
      open()
    } catch (e) { logOnce('keyF12', e) }
  }

  // ══════════════════════════════════════════════════════════════
  // 편집 화면
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init: function () { try { this.super$init() } catch (e) {} },
      renderBackground: function (g, mx, my, pt) {},
      render: function (g, mx, my, pt) {
        var font = null
        try { font = this.font } catch (eF) {}
        if (!font) { try { font = mc.font } catch (eF2) { font = null } }
        if (!font) return
        var w = Number(this.width) || 480
        var h = Number(this.height) || 270
        var clicks = []
        var pushClick = function (x, y, ww, hh, action) { clicks.push({ x: x, y: y, w: ww, h: hh, action: action }) }
        try {
          hoverEyeId = eyeAt(mx, my, w, h)
          hoverId = widgetAt(mx, my, w, h)
          var i, ent, eff
          for (i = 0; i < registry.length; i++) {
            ent = registry[i]
            if (ent.id === selId) continue
            eff = computeEffective(ent.id, liveEntryOf(ent.id), w, h)
            drawWidgetBox(g, font, ent, eff, false, hoverId === ent.id, w, h, hoverEyeId === ent.id)
          }
          if (drag && snapX) fillG(g, Math.round(w / 2), 0, 1, h, COL_GUIDE)
          if (drag && snapY) fillG(g, 0, Math.round(h / 2), w, 1, COL_GUIDE)
          drawTopBar(g, font, w, mx, my, pushClick)
          drawHint(g, font, w, h, Date.now())
          // 상단 바·힌트에 자리가 겹치는 위젯(구역 안내 배너 · 보스 타이머 등)은 이름 칩을,
          // 선택한 위젯은 박스 전체를 바 위에 다시 그려 가려지지 않게 한다.
          var L = barLayout(w)
          var hintBandY = L.y + L.h + 4
          var i2, ent2, eff2, cl2
          for (i2 = 0; i2 < registry.length; i2++) {
            ent2 = registry[i2]
            if (ent2.id === selId) continue
            eff2 = computeEffective(ent2.id, liveEntryOf(ent2.id), w, h)
            if (!rectsOverlap(eff2.x, eff2.y, eff2.w, eff2.h, L.x, L.y, L.w, L.h) &&
                !rectsOverlap(eff2.x, eff2.y, eff2.w, eff2.h, 0, hintBandY, w, 15)) continue
            drawWidgetOverlay(g, font, ent2, eff2, false, w, h, hoverEyeId === ent2.id)
          }
          if (selId && byId[selId]) {
            eff2 = computeEffective(selId, liveEntryOf(selId), w, h)
            drawWidgetBox(g, font, byId[selId], eff2, true, true, w, h, hoverEyeId === selId)
          }
        } catch (eD) { logOnce('render', eD) }
        this.clicks = clicks
      },
      mouseClicked: function (mx, my, button) {
        try { if (this.super$mouseClicked && this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        var w = Number(this.width) || 480, h = Number(this.height) || 270
        var L = barLayout(w)
        if (button === 0) {
          if (hitRect(mx, my, L.doneX, L.doneY, L.doneW, L.doneH)) { commitAndClose(); return true }
          if (hitRect(mx, my, L.resetX, L.resetY, L.resetW, L.resetH)) { resetAllWidgets(); return true }
        }
        // 눈 아이콘 버튼 · [숨김] 배지 — 어느 마우스 버튼이든 표시↔숨김 토글 (드래그 시작 안 함)
        var eyeId = eyeAt(mx, my, w, h)
        if (eyeId) {
          selId = eyeId
          toggleHidden(eyeId)
          return true
        }
        // 위젯 박스가 상단 바 배경과 겹치면 위젯이 우선한다(버튼 [초기화]·[완료]는 위에서 이미 처리)
        var id = widgetAt(mx, my, w, h)
        if (!id) {
          if (button === 0) {
            if (hitRect(mx, my, L.x, L.y, L.w, L.h)) return true
            selId = ''
          }
          return true
        }
        selId = id
        if (button === 0) {
          var ent = ensureEntry(live, id)
          drag = { id: id, startMx: mx, startMy: my, startDx: ent.dx, startDy: ent.dy, moved: false }
          snapX = false
          snapY = false
          return true
        }
        if (button === 1) { resetOneWidget(id); return true }
        if (button === 2) { toggleHidden(id); return true }
        return true
      },
      mouseDragged: function (mx, my, button, dx, dy) {
        if (!drag || button !== 0) return false
        try { dragWidgetTo(mx, my) } catch (eD) { logOnce('drag', eD) }
        return true
      },
      mouseReleased: function (mx, my, button) {
        if (drag && button === 0) {
          drag = null
          snapX = false
          snapY = false
          return true
        }
        return false
      },
      mouseScrolled: function (mx, my, sx, sy) {
        var w = Number(this.width) || 480, h = Number(this.height) || 270
        var id = widgetAt(mx, my, w, h)
        if (!id) id = selId
        if (!id) return false
        selId = id
        if (Number(sy) > 0) changeScale(id, SCALE_STEP)
        else if (Number(sy) < 0) changeScale(id, -SCALE_STEP)
        return true
      },
      keyPressed: function (keyCode, scanCode, modifiers) {
        var k = Number(keyCode) || 0
        if (k === 256) { cancelEdit(); return true }
        if (k === 257) { commitAndClose(); return true }
        var target = selId || hoverId
        if (target) {
          if (k === 61 || k === 334) { changeScale(target, SCALE_STEP); return true }
          if (k === 45 || k === 333) { changeScale(target, -SCALE_STEP); return true }
          if (k === 72) { toggleHidden(target); return true }
          var step = 1
          try { if ((Number(modifiers) & 1) !== 0) step = 5 } catch (eM) {}
          var ent = ensureEntry(live, target)
          var moved = false
          if (k === 262) { ent.dx = Number(ent.dx) - step; moved = true }
          else if (k === 263) { ent.dx = Number(ent.dx) + step; moved = true }
          else if (k === 264) { ent.dy = Number(ent.dy) + step; moved = true }
          else if (k === 265) { ent.dy = Number(ent.dy) - step; moved = true }
          if (moved) {
            var sz = currentSize()
            var eff = computeEffective(target, ent, sz.w, sz.h)
            ent.dx = round1(eff.dx)
            ent.dy = round1(eff.dy)
            return true
          }
        }
        try { if (this.super$keyPressed && this.super$keyPressed(keyCode, scanCode, modifiers)) return true } catch (eK) {}
        return false
      },
      removed: function () {
        if (currentScreen === this) {
          currentScreen = null
          editing = false
          drag = null
          selId = ''
          hoverId = ''
          hoverEyeId = ''
          snapX = false
          snapY = false
          live = copyMap(saved)
        }
      },
      isPauseScreen: function () { return false }
    }, Text.of('HUD 편집'))
  }

  function open() {
    if (editing && currentScreen) return true
    if (!McScreen) {
      console.warn(TAG + 'Screen 클래스를 찾지 못해 HUD 편집을 열 수 없습니다.')
      return false
    }
    loadFromDisk()
    live = copyMap(saved)
    selId = ''
    hoverId = ''
    hoverEyeId = ''
    drag = null
    snapX = false
    snapY = false
    notice = ''
    editing = true
    var scr = null
    try { scr = makeScreen() } catch (eMk) {
      editing = false
      logOnce('makeScreen', eMk)
      return false
    }
    currentScreen = scr
    try { mc.setScreen(scr) } catch (eSet) {
      editing = false
      currentScreen = null
      logOnce('setScreen', eSet)
      return false
    }
    return true
  }

  // ── 시작 — 저장 파일 읽기 ───────────────────────────────────────
  try { loadFromDisk() } catch (eLoad) { logOnce('load', eLoad) }
  live = copyMap(saved)

  // ── F12 임시 진입점 (기존 options.txt·모드 키와 겹치지 않는 키) ─────
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) { onKeyEvent(event) })
    }
  } catch (eRegKey) { logOnce('f12reg', eRegKey) }

  // ══════════════════════════════════════════════════════════════
  // global.HudEdit 공개 API (HE 속성만 채운다 — global 새 키 대입 없음)
  // ══════════════════════════════════════════════════════════════
  HE.open = open
  HE.close = function (commit) { if (editing) finish(!!commit) }
  HE.isEditing = function () { return !!editing }
  HE.register = register
  // HudEdit_Client 보다 먼저 로드된 HUD 스크립트가 startup 임시 register 에 쌓아 둔 등록을 옮긴다 (로드 순서 무관)
  try {
    var hePending = HE._pending
    if (hePending && hePending.length) {
      var hePi
      for (hePi = 0; hePi < hePending.length; hePi++) register(hePending[hePi].id, hePending[hePi].meta)
      hePending.length = 0
    }
  } catch (ePend) { logOnce('pendingReg', ePend) }
  HE.getOffset = getOffset
  HE.getBounds = getBounds
  HE.isVisible = isVisible
  HE.getHidden = getHidden
  HE.beginPose = beginPose
  HE.endPose = endPose
  HE.getLayout = function () { return copyMap(saved) }
  HE.reload = function () { return loadFromDisk() }

  // QA·다른 스크립트가 상태를 읽을 수 있는 다리
  HE.cli = {
    state: function () {
      var ids = []
      var i
      for (i = 0; i < registry.length; i++) ids.push(registry[i].id)
      return {
        editing: !!editing,
        hasScreen: !!currentScreen,
        selId: selId,
        hoverId: hoverId,
        dragging: drag ? drag.id : '',
        snapX: !!snapX,
        snapY: !!snapY,
        notice: notice,
        hoverEyeId: hoverEyeId,
        registry: ids,
        live: copyMap(live),
        saved: copyMap(saved)
      }
    },
    screen: function () { return currentScreen },
    bar: function () { var sz = currentSize(); return barLayout(sz.w) },
    // QA·다른 스크립트용 — 눈 버튼 · [숨김] 배지의 현재 화면 사각형
    eyeRect: function (id) {
      var sid = String(id === undefined || id === null ? '' : id)
      if (!byId[sid]) return null
      var font = null
      try { font = mc.font } catch (eF) { font = null }
      if (!font) return null
      var sz = currentSize()
      var eff = computeEffective(sid, liveEntryOf(sid), sz.w, sz.h)
      var er = eyeLayout(byId[sid], eff, font, sz.w, sz.h)
      return { x: er.x, y: er.y, w: er.w, h: er.h }
    },
    badgeRect: function (id) {
      var sid = String(id === undefined || id === null ? '' : id)
      if (!byId[sid]) return null
      var font = null
      try { font = mc.font } catch (eF) { font = null }
      if (!font) return null
      var sz = currentSize()
      var eff = computeEffective(sid, liveEntryOf(sid), sz.w, sz.h)
      var br = hiddenBadgeLayout(byId[sid], eff, font, sz.w, sz.h)
      return { x: br.x, y: br.y, w: br.w, h: br.h }
    }
  }

  console.info(TAG + '클라 v1 준비 완료 — HUD 편집 모드 (F12 · 드래그/휠/+−/스냅/초기화 · 눈 아이콘 표시/숨김 · ' + CFG_FILE + ')')
})()
