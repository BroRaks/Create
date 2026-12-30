// kubejs/client_scripts/RaksAudio_Client_v1.js
// 🔊 18번 — RAKS 사운드 믹서 · 개별 볼륨 설정 (v1 · 2026-12-30 · main only)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · ESC 메뉴(하단 원형 퀵 「사운드」)에서 여는 「사운드 설정」 화면 — 모노 다크 글래스 톤.
//   · 카테고리 6줄: 전체(마스터) · UI / 메뉴 · 알림 / 시스템 · 낚시 · 보스 / 전투 · 생활 / 제작
//       슬라이더(클릭·드래그, 0~100%) · [음소거] 토글 · 값 표시 · 미리듣기 [▶] (전체 줄 제외)
//       하단 [초기화] · [닫기], 우상단 X, ESC 닫기, 좌우 화살표 ±5% (마우스가 올라간 줄)
//   · 바뀐 값은 raks_audio_prefs.json 에 자동 저장(게임 폴더 루트 + kubejs/config 사본)되고
//     채널 'raks_audio:prefs' 로 서버에 보내 서버 소리(낚시·보스/전투·알림/시스템·생활/제작)에도 곱해진다.
//   · 클라이언트 UI 소리(20개 스크립트의 playSfx/sound/playClick)는 각 파일 첫 줄에서
//     global.RaksAudio.cli.playUi(name, pitch) 를 불러 이 파일에서 배율을 곱해 재생한다 (원래 음량 0.25 기준 그대로).
//   · 미리듣기 소리는 전부 실제 바닐라/기존 녹음 원본만 쓴다(합성음 없음):
//       UI_BUTTON_CLICK · UI_TOAST_CHALLENGE_COMPLETE · kubejs:fishing.reel_in(기존 CC0 녹음) · WARDEN_ROAR · PLAYER_LEVELUP
//
// ── 검정 사각형 사고 방지 / 블렌드 가드 (Pause_Client_v1.js 와 같은 패턴) ──
//   · 모든 blit 은 blendBegin() → g.blit() → finally blendEnd() 로 감싼다.
//       blendBegin: RenderSystem.enableBlend() · defaultBlendFunc() · setShaderColor(1,1,1,1)
//       blendEnd  : 이전 셰이더 색 복원 + enableBlend/defaultBlendFunc (바닐라 GUI 기본 상태)
//   · 채우기(fill·fillGradient)도 그리기 시작 전 같은 가드 안에서 한다 — draw() 전체를 blendBegin/blendEnd 로 감싼다.
//   · audio_mixer/ 모든 PNG 는 8-bit RGBA(straight alpha). TEX_PX = PNG 실제 픽셀과 1:1.
//   · 배경: renderBackground(g,mx,my,pt){} 로 비우고 render() 첫머리에서 super$renderBackground 한 번만 부른다.
//     실패하면 반투명 어둠(0x99080C12) 폴백 — 완전 불투명 검정으로 덮지 않는다.
//
// ── 그리기 규칙 ────────────────────────────────────────────────────
//   · 논리 좌표 1600×900 · k = min(sw/1600, sh/900) 통째로 확대/축소 · 가운데 정렬 (Pause_Client_v1.js 와 같은 좌표계)
//   · var 만 · 화살표/템플릿/구조분해/let/const 금지 · 8자리 색은 | 0 · drawString 은 시그니처 명시
//   · global 새 키를 만들지 않는다 — startup_scripts/RaksAudio_Shared_v1.js 의 global.RaksAudio 그릇에 .cli 만 채운다.
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 폴백 (게임이 죽지 않는다).
//
// ── 서버 ───────────────────────────────────────────────────────────
//   받음: 'raks_audio:prefs'  → server_scripts/RaksAudio_Server_v1.js (NetworkEvents.dataReceived)
//   보냄: 이 파일 sendWire() → player.sendData(RA.CHANNEL, wire) (접속 직후 · 값이 바뀔 때)

(() => {
  var RA = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
  if (!RA) { try { console.error('[RaksAudio] startup_scripts/RaksAudio_Shared_v1.js 가 없습니다') } catch (e0) {} return }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var logTag = '[RaksAudio] '
  var CATS = RA.CATS
  var IDS = RA.IDS

  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (eSc) { McScreen = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var FileUtilsCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eFU) { FileUtilsCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSE) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }
  var McSoundEventCls = null
  try { McSoundEventCls = Java.loadClass('net.minecraft.sounds.SoundEvent') } catch (eSv) { McSoundEventCls = null }
  var McRLCls = null
  try { McRLCls = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRLCls = null }

  var errOnce = {}
  function logOnce(key, err) {
    var k = String(key || '')
    if (errOnce[k]) return
    errOnce[k] = true
    try { console.error(logTag + '[' + k + '] ' + err) } catch (e0) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  1. 기하 (논리 1600×900)
  // ══════════════════════════════════════════════════════════════
  var G = {
    W: 1600, H: 900,
    panelX: 260, panelY: 116, panelW: 1080, panelH: 700,
    brandX: 56, brandY: 42, brandW: 238, brandH: 48,
    titleIconX: 286, titleIconCy: 163, titleIconSize: 28,
    titleX: 310, titleCy: 162, subX: 311, subCy: 194,
    saveChipX: 1138, saveChipY: 142, saveChipW: 166, saveChipH: 44,
    rowX: 300, rowW: 1000, rowH: 70, rowStep: 78, row0Y: 216,
    iconCx: 338, iconCy: 35, iconSize: 34,
    labelX: 372, labelCy: 25, descCy: 49,
    trackX: 724, trackW: 320, trackCy: 35, trackH: 12, knob: 26,
    pctRight: 1124, pctCy: 35,
    muteX: 1140, muteY: 17, muteW: 88, muteH: 36,
    playCx: 1250, playCy: 35, playSize: 36,
    resetX: 1000, resetY: 734, resetW: 134, resetH: 40,
    doneX: 1150, doneY: 734, doneW: 124, doneH: 40,
    closeX: 1521, closeY: 66, closeR: 23,
    hintX: 56, hintY: 850, hintKeyW: 52,
    noticeCy: 754
  }

  var COL = {
    white: (0xFFFFFFFF | 0),
    offwhite: (0xFFF5F7FA | 0),
    muted: (0xFFC3CAD6 | 0),
    dim: (0xFF8E96A3 | 0),
    emeraldHi: (0xFF6EE7B7 | 0),
    red: (0xFFFF7A70 | 0),
    dark: (0xFF182026 | 0),
    divider: (0x38FFFFFF | 0),
    softLine: (0x1FFFFFFF | 0),
    veil: (0x99080C12 | 0),
    vigTop: (0x14060A10 | 0),
    vigBot: (0x4D060A10 | 0),
    glassFallback: (0x8C14171C | 0),
    glassHiFallback: (0xB8262B32 | 0),
    whiteFallback: (0xE6F5F7FA | 0),
    trackFallback: (0x24FFFFFF | 0),
    fillFallback: (0xF26EE7B7 | 0),
    noticeBg: (0xE6080A0D | 0)
  }

  // ══════════════════════════════════════════════════════════════
  //  2. 텍스처 — assets/kubejs/textures/gui/audio_mixer/
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    btn_circle: 'kubejs:textures/gui/audio_mixer/btn_circle.png',
    btn_circle_hi: 'kubejs:textures/gui/audio_mixer/btn_circle_hi.png',
    btn_mute: 'kubejs:textures/gui/audio_mixer/btn_mute.png',
    btn_mute_hi: 'kubejs:textures/gui/audio_mixer/btn_mute_hi.png',
    btn_mute_on: 'kubejs:textures/gui/audio_mixer/btn_mute_on.png',
    brand_pill: 'kubejs:textures/gui/audio_mixer/brand_pill.png',
    chip_save: 'kubejs:textures/gui/audio_mixer/chip_save.png',
    circle_btn: 'kubejs:textures/gui/audio_mixer/circle_btn.png',
    circle_btn_hi: 'kubejs:textures/gui/audio_mixer/circle_btn_hi.png',
    dot_white: 'kubejs:textures/gui/audio_mixer/dot_white.png',
    fill: 'kubejs:textures/gui/audio_mixer/fill.png',
    ic_autosave: 'kubejs:textures/gui/audio_mixer/ic_autosave.png',
    ic_boss: 'kubejs:textures/gui/audio_mixer/ic_boss.png',
    ic_check_dark: 'kubejs:textures/gui/audio_mixer/ic_check_dark.png',
    ic_close: 'kubejs:textures/gui/audio_mixer/ic_close.png',
    ic_fishing: 'kubejs:textures/gui/audio_mixer/ic_fishing.png',
    ic_life: 'kubejs:textures/gui/audio_mixer/ic_life.png',
    ic_master: 'kubejs:textures/gui/audio_mixer/ic_master.png',
    ic_mute: 'kubejs:textures/gui/audio_mixer/ic_mute.png',
    ic_notify: 'kubejs:textures/gui/audio_mixer/ic_notify.png',
    ic_play: 'kubejs:textures/gui/audio_mixer/ic_play.png',
    ic_reset: 'kubejs:textures/gui/audio_mixer/ic_reset.png',
    ic_sound: 'kubejs:textures/gui/audio_mixer/ic_sound.png',
    ic_ui: 'kubejs:textures/gui/audio_mixer/ic_ui.png',
    keycap: 'kubejs:textures/gui/audio_mixer/keycap.png',
    knob: 'kubejs:textures/gui/audio_mixer/knob.png',
    knob_hi: 'kubejs:textures/gui/audio_mixer/knob_hi.png',
    panel: 'kubejs:textures/gui/audio_mixer/panel.png',
    pill_done: 'kubejs:textures/gui/audio_mixer/pill_done.png',
    pill_done_hi: 'kubejs:textures/gui/audio_mixer/pill_done_hi.png',
    pill_reset: 'kubejs:textures/gui/audio_mixer/pill_reset.png',
    pill_reset_hi: 'kubejs:textures/gui/audio_mixer/pill_reset_hi.png',
    row: 'kubejs:textures/gui/audio_mixer/row.png',
    row_hi: 'kubejs:textures/gui/audio_mixer/row_hi.png',
    row_mute: 'kubejs:textures/gui/audio_mixer/row_mute.png',
    track: 'kubejs:textures/gui/audio_mixer/track.png'
  }
  var TEX_PX = {
    btn_circle: [72, 72],
    btn_circle_hi: [72, 72],
    btn_mute: [176, 72],
    btn_mute_hi: [176, 72],
    btn_mute_on: [176, 72],
    brand_pill: [476, 96],
    chip_save: [332, 88],
    circle_btn: [92, 92],
    circle_btn_hi: [92, 92],
    dot_white: [24, 24],
    fill: [640, 24],
    ic_autosave: [192, 192],
    ic_boss: [192, 192],
    ic_check_dark: [192, 192],
    ic_close: [192, 192],
    ic_fishing: [192, 192],
    ic_life: [192, 192],
    ic_master: [192, 192],
    ic_mute: [192, 192],
    ic_notify: [192, 192],
    ic_play: [192, 192],
    ic_reset: [192, 192],
    ic_sound: [192, 192],
    ic_ui: [192, 192],
    keycap: [112, 56],
    knob: [52, 52],
    knob_hi: [52, 52],
    panel: [2160, 1392],
    pill_done: [248, 80],
    pill_done_hi: [248, 80],
    pill_reset: [268, 80],
    pill_reset_hi: [268, 80],
    row: [2000, 140],
    row_hi: [2000, 140],
    row_mute: [2000, 140],
    track: [640, 24]
  }
  var TEX_LOGICAL = {
    keycap: [56, 28]
  }

  var TX = { tried: false, map: {}, fail: 0, smooth: {} }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      var tm = null
      try { tm = mc.getTextureManager() } catch (eTm) { tm = null }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) {
            TX.map[k] = rl
            if (tm && !TX.smooth[k]) {
              TX.smooth[k] = true
              try {
                var tex = tm.getTexture(rl)
                if (tex && typeof tex.setFilter === 'function') tex.setFilter(true, false)
              } catch (eF) {}
            }
          }
        } catch (e1) {}
      }
    } catch (e) {}
  }

  // ── 알파 블렌딩 가드 (Pause_Client_v1.js 와 같은 패턴) ────────────
  var blendErrLogged = false
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) {
      if (!blendErrLogged) { blendErrLogged = true; logOnce('blend', eB) }
    }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }

  function txBlitUV(g, key, dx, dy, dw, dh, u, v, uw, vh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_PX[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0) return true
    var prev = blendBegin()
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, sz[0], sz[1])
      return true
    } catch (e) {
      TX.fail += 1
      delete TX.map[key]
      if (TX.fail <= 3) logOnce('blit:' + key, 'blit 실패(' + key + ') → fill 폴백: ' + e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  function txBlit(g, key, dx, dy, dw, dh) {
    var sz = TEX_PX[key]
    if (!sz) return false
    return txBlitUV(g, key, dx, dy, dw, dh, 0, 0, sz[0], sz[1])
  }

  function txBlitH3(g, key, x, y, w, h, inset) {
    var sz = TEX_PX[key]
    if (!sz) return false
    var tw = sz[0], th = sz[1]
    var base = TEX_LOGICAL[key]
    if (!base) return txBlit(g, key, x, y, w, h)
    var pxu = tw / base[0]
    var capU = Math.min(tw / 2, Math.round(inset * pxu))
    var cw = Math.min(w / 2, inset)
    var midW = w - cw * 2
    var ok = true
    ok = txBlitUV(g, key, x, y, cw, h, 0, 0, capU, th) && ok
    ok = txBlitUV(g, key, x + w - cw, y, cw, h, tw - capU, 0, capU, th) && ok
    if (midW > 0) ok = txBlitUV(g, key, x + cw, y, midW, h, capU, 0, tw - capU * 2, th) && ok
    return ok
  }

  function blitFB(g, key, x, y, w, h, col) {
    if (!txBlit(g, key, x, y, w, h)) fillRect(g, x, y, w, h, col)
  }

  // ══════════════════════════════════════════════════════════════
  //  3. 그리기 기본 (Pause_Client_v1.js 와 같은 헬퍼)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        logOnce('grad', 'fillGradient 불가 → 단색 사용: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topCol)
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  function TS(em) { return Number(em) * 0.112 }

  function textW(font, text, scale) {
    try { return Number(font.width(String(text))) * (scale || 1) } catch (e) { return 0 }
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var sc = Number(scale)
    if (!sc || Math.abs(sc - 1) < 0.005) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      drawStr(g, font, text, x, y, color, shadow)
    }
  }

  function drawTextMid(g, font, text, x, cy, scale, color, shadow) {
    drawTextScaled(g, font, text, x, cy - 4 * scale, scale, color, shadow)
  }
  function drawTextCenter(g, font, text, cx, cy, scale, color, shadow) {
    drawTextScaled(g, font, text, cx - textW(font, text, scale) / 2, cy - 4 * scale, scale, color, shadow)
  }
  function drawTextRight(g, font, text, rightX, cy, scale, color, shadow) {
    drawTextScaled(g, font, text, rightX - textW(font, text, scale), cy - 4 * scale, scale, color, shadow)
  }

  // ══════════════════════════════════════════════════════════════
  //  4. 저장 — raks_audio_prefs.json
  //     · KubeJS 클래스 필터가 java.io/java.nio 를 막으므로 commons-io FileUtils 를 쓴다 (Pause 와 같은 이유)
  //     · 게임 폴더 루트 raks_audio_prefs.json = 본 저장 · kubejs/config/raks_audio_prefs.json = 사본
  //     · 읽을 때는 루트 → 사본 순 · 깨진 JSON 이면 기본값(전부 100%)
  // ══════════════════════════════════════════════════════════════
  var CFG_NAME = String(RA.CFG_FILE || 'raks_audio_prefs.json')
  var prefs = RA.defaults()
  var prefsLoaded = false
  var pendingWire = false
  var saveDueAt = 0
  var saveCount = 0
  var sentCount = 0

  function gameDir() {
    try { var d = mc.gameDirectory; return d ? d : null } catch (e) { return null }
  }
  function rootCfgFile() {
    try {
      var d = gameDir()
      if (!d) return null
      return d.toPath().resolve(CFG_NAME).toFile()
    } catch (e) { return null }
  }
  function copyCfgFile() {
    try {
      var d = gameDir()
      if (!d) return null
      return d.toPath().resolve('kubejs').resolve('config').resolve(CFG_NAME).toFile()
    } catch (e) { return null }
  }
  function readTextFile(f) {
    if (!f || !FileUtilsCls) return ''
    try {
      if (!f.exists()) return ''
      return String(FileUtilsCls.readFileToString(f, 'UTF-8') || '')
    } catch (e) { return '' }
  }
  function writeTextFile(f, text) {
    if (!f || !FileUtilsCls) return false
    try {
      FileUtilsCls.writeStringToFile(f, text, 'UTF-8', false)
      return true
    } catch (e) { logOnce('write', e); return false }
  }

  function loadPrefs() {
    prefsLoaded = true
    var raw = readTextFile(rootCfgFile())
    if (!raw) raw = readTextFile(copyCfgFile())
    if (raw) {
      try { prefs = RA.sanitize(JSON.parse(raw)) } catch (e) { prefs = RA.defaults() }
    } else {
      prefs = RA.defaults()
    }
    pendingWire = true
    return prefs
  }

  function save() {
    prefs.updatedAt = Date.now()
    var text = JSON.stringify(prefs)
    var a = writeTextFile(rootCfgFile(), text)
    writeTextFile(copyCfgFile(), text)
    saveCount += 1
    pendingWire = true
    return a
  }

  function sendWire() {
    try {
      var pl = mc.player
      if (!pl || typeof pl.sendData !== 'function') return false
      pl.sendData(String(RA.CHANNEL), RA.toWire(prefs))
      sentCount += 1
      return true
    } catch (e) { return false }
  }

  function markChanged() {
    prefs.updatedAt = Date.now()
    saveDueAt = Date.now() + 120
    pendingWire = true
  }

  // ══════════════════════════════════════════════════════════════
  //  5. 소리 재생 · 배율
  // ══════════════════════════════════════════════════════════════
  function mult(cat) {
    try {
      var e = Number(RA.eff(prefs, cat))
      if (!isFinite(e) || e < 0) return 1
      if (e > 1) return 1
      return e
    } catch (e0) { return 1 }
  }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try { var inner = v.value; if (inner !== undefined && inner !== null && typeof inner !== 'function') return inner } catch (e2) {}
      return v
    } catch (e3) { return null }
  }

  function resolveSound(name) {
    var s = String(name || '')
    if (!s) return null
    if (s.indexOf(':') >= 0) {
      try {
        if (!McSoundEventCls) McSoundEventCls = Java.loadClass('net.minecraft.sounds.SoundEvent')
        if (!McRLCls) McRLCls = Java.loadClass('net.minecraft.resources.ResourceLocation')
        if (McSoundEventCls && McRLCls) {
          var rl = null
          try { rl = McRLCls.parse(s) } catch (e0) { rl = null }
          if (!rl) return null
          return McSoundEventCls.createVariableRangeEvent(rl)
        }
      } catch (e1) {}
      return null
    }
    return soundField(s)
  }

  // 이름(SoundEvents 필드명 또는 'namespace:id')으로 소리 하나 재생 — 볼륨 = baseVol × 카테고리 배율
  //   배율 0(음소거·0%)이면 아예 재생하지 않고 true(처리됨)를 돌려준다 → 호출처 원래 코드가 울리지 않게.
  function playByName(name, pitch, cat, baseVol) {
    try {
      var e = mult(cat)
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      if (e <= 0) return true
      var ev = resolveSound(name)
      if (!ev) return false
      var b = Number(baseVol)
      if (!b || b <= 0 || isNaN(b)) b = 0.25
      var vol = b * e
      if (vol <= 0) return true
      var played = false
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p, vol) } catch (e1) {
              try { inst = McSimpleSound.forUI(ev, p) } catch (e2) { inst = null }
            }
            if (inst) { mgr.play(inst); played = true }
          }
        }
      } catch (e3) { played = false }
      if (!played) {
        try {
          var pl = mc ? mc.player : null
          if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); played = true }
        } catch (e4) { played = false }
      }
      return played
    } catch (eAll) { return false }
  }

  // 클라이언트 UI 소리 훅 — 원래 `SimpleSoundInstance.forUI(ev, pitch)` = 볼륨 0.25 그대로에 UI 배율만 곱한다
  function playUi(name, pitch) {
    return playByName(name, pitch, 'ui', 0.25)
  }

  function catDef(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]
    return null
  }
  function catIndex(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return i
    return -1
  }

  function preview(cat) {
    var def = catDef(cat)
    if (!def || !def.preview) return false
    if (mult(cat) <= 0) { showNotice('볼륨이 0%예요 — 슬라이더를 올리거나 음소거를 풀어 주세요'); return true }
    var ok = playByName(def.preview, def.pitch, cat, def.vol)
    if (!ok) showNotice('미리듣기 소리를 낼 수 없어요')
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  //  6. 상태 · 동작
  // ══════════════════════════════════════════════════════════════
  var screenRef = null
  var press = null          // { kind: 'slider', cat: id }
  var hoverId = ''
  var hoverRow = ''
  var parentScreen = null
  var noticeText = ''
  var noticeUntil = 0

  function showNotice(msg) {
    noticeText = String(msg || '')
    noticeUntil = Date.now() + 2400
  }

  function setVol(cat, pct) {
    if (cat === 'master') {
      var n = RA.clampPct(pct)
      if (prefs.vol.master === n && !prefs.muted.master) return false
      prefs.vol.master = n
      if (n > 0 && prefs.muted.master) prefs.muted.master = false
      markChanged()
      return true
    }
    if (IDS.indexOf(cat) < 0) return false
    var v = RA.clampPct(pct)
    if (prefs.vol[cat] === v && !prefs.muted[cat]) return false
    prefs.vol[cat] = v
    if (v > 0 && prefs.muted[cat]) prefs.muted[cat] = false
    markChanged()
    return true
  }

  function setMuted(cat, on) {
    if (cat !== 'master' && IDS.indexOf(cat) < 0) return false
    var v = !!on
    if (!!prefs.muted[cat] === v) return false
    prefs.muted[cat] = v
    markChanged()
    return true
  }

  function toggleMute(cat) {
    var now = !prefs.muted[cat]
    setMuted(cat, now)
    showNotice(catDef(cat) ? (catDef(cat).label + (now ? ' 음소거됨' : ' 음소거 해제')) : '')
    return now
  }

  function resetAll() {
    var d = RA.defaults()
    prefs.vol = d.vol
    prefs.muted = d.muted
    markChanged()
    showNotice('모든 볼륨을 기본값 100%로 초기화했어요')
    return true
  }

  function setVolFromX(cat, vx) {
    var pct = ((vx - G.trackX) / G.trackW) * 100
    if (!isFinite(pct)) return false
    return setVol(cat, Math.round(pct))
  }

  function rowTop(i) { return G.row0Y + i * G.rowStep }

  // 마우스(논리 좌표) → 눌린 것 id. 컨트롤이 아니면 'row:<id>' (화살표 키 조절용 · 호버 강조용)
  function idAt(vx, vy) {
    if (hit(vx, vy, G.closeX - G.closeR, G.closeY - G.closeR, G.closeR * 2, G.closeR * 2)) return 'close'
    if (hit(vx, vy, G.resetX, G.resetY, G.resetW, G.resetH)) return 'reset'
    if (hit(vx, vy, G.doneX, G.doneY, G.doneW, G.doneH)) return 'done'
    for (var i = 0; i < CATS.length; i++) {
      var def = CATS[i]
      var top = rowTop(i)
      if (!hit(vx, vy, G.rowX, top, G.rowW, G.rowH)) continue
      if (hit(vx, vy, G.trackX - 12, top + G.trackCy - 16, G.trackW + 24, 32)) return 'track:' + def.id
      if (hit(vx, vy, G.muteX, top + G.muteY, G.muteW, G.muteH)) return 'mute:' + def.id
      if (def.preview && hit(vx, vy, G.playCx - G.playSize / 2, top + G.playCy - G.playSize / 2, G.playSize, G.playSize)) return 'play:' + def.id
      return 'row:' + def.id
    }
    return ''
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function closeScreen() {
    var par = parentScreen
    parentScreen = null
    press = null
    try {
      if (par && typeof par !== 'function' && par !== screenRef) mc.setScreen(par)
      else mc.setScreen(null)
    } catch (e0) { try { mc.setScreen(null) } catch (e1) {} }
    return true
  }

  function onPress(vx, vy, id, button) {
    if (button !== 0) return false
    if (id === 'close' || id === 'done') { closeScreen(); return true }
    if (id === 'reset') { resetAll(); return true }
    if (id.indexOf('track:') === 0) {
      var c1 = id.substring(6)
      press = { kind: 'slider', cat: c1 }
      setVolFromX(c1, vx)
      return true
    }
    if (id.indexOf('mute:') === 0) {
      toggleMute(id.substring(5))
      return true
    }
    if (id.indexOf('play:') === 0) {
      preview(id.substring(5))
      return true
    }
    return false
  }

  function flushNow() {
    saveDueAt = 0
    save()
    sendWire()
    return true
  }

  // ══════════════════════════════════════════════════════════════
  //  7. 레이아웃 · 그리기
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var k = Math.min(sw / G.W, sh / G.H)
    if (!(k > 0)) k = 1
    var ox = Math.round((sw - G.W * k) / 2)
    var oy = Math.round((sh - G.H * k) / 2)
    return { k: k, ox: ox, oy: oy, vw: sw / k, vh: sh / k }
  }
  var LZ = { k: 1, ox: 0, oy: 0, vw: G.W, vh: G.H }

  function drawBackdrop(g) {
    vgrad(g, -LZ.ox / LZ.k, -LZ.oy / LZ.k, LZ.vw, LZ.vh, COL.vigTop, COL.vigBot)
  }

  function drawBrandPill(g, font) {
    blitFB(g, 'brand_pill', G.brandX, G.brandY, G.brandW, G.brandH, COL.glassFallback)
    var cy = G.brandY + 24
    txBlit(g, 'dot_white', G.brandX + 20, cy - 6, 12, 12)
    var sc = TS(16)
    var label = 'RAKS CREATE'
    drawTextMid(g, font, label, G.brandX + 40, cy - 0.6, sc, COL.offwhite, false)
    var w1 = textW(font, label, sc)
    var x2 = G.brandX + 40 + w1 + 12
    fillRect(g, x2, cy - 8, 1.6, 16, COL.divider)
    drawTextMid(g, font, '사운드', x2 + 11, cy - 0.4, TS(14), COL.muted, false)
  }

  function drawHeader(g, font) {
    blitFB(g, 'panel', G.panelX, G.panelY, G.panelW, G.panelH, COL.glassFallback)
    txBlit(g, 'ic_sound', G.titleIconX - G.titleIconSize / 2, G.titleIconCy - G.titleIconSize / 2, G.titleIconSize, G.titleIconSize)
    drawTextMid(g, font, '사운드 설정', G.titleX, G.titleCy, TS(34), COL.offwhite, false)
    drawTextMid(g, font, '카테고리별 볼륨을 조절하세요 · 변경 즉시 자동 저장', G.subX, G.subCy, TS(15), COL.muted, false)
    blitFB(g, 'chip_save', G.saveChipX, G.saveChipY, G.saveChipW, G.saveChipH, COL.glassFallback)
    txBlit(g, 'ic_autosave', G.saveChipX + 26 - 8.5, G.saveChipY + 22 - 8.5, 17, 17)
    drawTextMid(g, font, '자동 저장', G.saveChipX + 44, G.saveChipY + 21.4, TS(15), COL.offwhite, false)
  }

  function drawClose(g) {
    var hot = hoverId === 'close'
    blitFB(g, hot ? 'circle_btn_hi' : 'circle_btn', G.closeX - G.closeR, G.closeY - G.closeR, G.closeR * 2, G.closeR * 2, hot ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_close', G.closeX - 10, G.closeY - 10, 20, 20)
  }

  function drawSliderFill(g, x, cy, pct) {
    if (pct <= 0) return
    var tw = TEX_PX.fill[0], th = TEX_PX.fill[1]
    var uw = Math.max(2, Math.round(tw * pct))
    var dw = G.trackW * pct
    if (!txBlitUV(g, 'fill', x, cy - G.trackH / 2, dw, G.trackH, 0, 0, uw, th)) fillRect(g, x, cy - G.trackH / 2, dw, G.trackH, COL.fillFallback)
  }

  function drawMuteButton(g, font, id, muted, top, hot) {
    var key = muted ? 'btn_mute_on' : (hot ? 'btn_mute_hi' : 'btn_mute')
    blitFB(g, key, G.muteX, top + G.muteY, G.muteW, G.muteH, muted ? (0x8CFF5A50 | 0) : (hot ? COL.glassHiFallback : COL.glassFallback))
    var label = muted ? '음소거됨' : '음소거'
    if (muted) drawTextCenter(g, font, label, G.muteX + G.muteW / 2, top + G.muteY + G.muteH / 2 - 0.4, TS(14.5), COL.white, false)
    else drawTextCenter(g, font, label, G.muteX + G.muteW / 2, top + G.muteY + G.muteH / 2 - 0.4, TS(14.5), COL.offwhite, false)
  }

  function drawRow(g, font, def, i) {
    var id = def.id
    var top = rowTop(i)
    var muted = !!prefs.muted[id]
    var pct = RA.clampPct(prefs.vol[id]) / 100
    var partHot = hoverId === ('track:' + id) || hoverId === ('mute:' + id) || hoverId === ('play:' + id) || hoverId === ('row:' + id)
    blitFB(g, muted ? 'row_mute' : (partHot ? 'row_hi' : 'row'), G.rowX, top, G.rowW, G.rowH, partHot ? COL.glassHiFallback : COL.glassFallback)

    // 아이콘 · 라벨 · 설명
    txBlit(g, def.icon, G.iconCx - G.iconSize / 2, top + G.iconCy - G.iconSize / 2, G.iconSize, G.iconSize)
    var labelColor = muted ? COL.muted : (id === 'master' ? COL.emeraldHi : COL.offwhite)
    drawTextMid(g, font, def.label, G.labelX, top + G.labelCy, TS(21), labelColor, false)
    drawTextMid(g, font, def.desc, G.labelX, top + G.descCy, TS(13.5), COL.muted, false)

    // 슬라이더
    var tcy = top + G.trackCy
    if (!txBlit(g, 'track', G.trackX, tcy - G.trackH / 2, G.trackW, G.trackH)) fillRect(g, G.trackX, tcy - G.trackH / 2, G.trackW, G.trackH, COL.trackFallback)
    if (!muted) drawSliderFill(g, G.trackX, tcy, pct)
    var kx = G.trackX + G.trackW * pct
    var knobHot = hoverId === ('track:' + id) && !muted
    txBlit(g, knobHot ? 'knob_hi' : 'knob', kx - G.knob / 2, tcy - G.knob / 2, G.knob, G.knob)

    // 값(% 또는 음소거)
    var valTxt = muted ? '음소거' : (String(RA.clampPct(prefs.vol[id])) + '%')
    var valCol = muted ? COL.red : (RA.clampPct(prefs.vol[id]) === 0 ? COL.dim : COL.offwhite)
    drawTextRight(g, font, valTxt, G.pctRight, tcy - 0.3, TS(19), valCol, false)

    // 음소거 토글 · 미리듣기
    drawMuteButton(g, font, id, muted, top, hoverId === ('mute:' + id))
    if (def.preview) {
      var pHot = hoverId === ('play:' + id)
      blitFB(g, pHot ? 'btn_circle_hi' : 'btn_circle', G.playCx - G.playSize / 2, tcy - G.playSize / 2, G.playSize, G.playSize, pHot ? COL.glassHiFallback : COL.glassFallback)
      txBlit(g, 'ic_play', G.playCx - 6.5 + 1, tcy - 6.5, 13, 13)
    }
  }

  function drawFooter(g, font) {
    var rHot = hoverId === 'reset'
    blitFB(g, rHot ? 'pill_reset_hi' : 'pill_reset', G.resetX, G.resetY, G.resetW, G.resetH, rHot ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_reset', G.resetX + 26 - 8, G.resetY + 20 - 8, 16, 16)
    drawTextMid(g, font, '초기화', G.resetX + 44, G.resetY + 19.4, TS(15.5), COL.offwhite, false)
    var dHot = hoverId === 'done'
    blitFB(g, dHot ? 'pill_done_hi' : 'pill_done', G.doneX, G.doneY, G.doneW, G.doneH, COL.whiteFallback)
    txBlit(g, 'ic_check_dark', G.doneX + 26 - 8, G.doneY + 20 - 8, 16, 16)
    drawTextMid(g, font, '닫기', G.doneX + 44, G.doneY + 19.4, TS(15.5), COL.dark, false)
  }

  function drawHint(g, font) {
    var ky = G.hintY
    if (!txBlitH3(g, 'keycap', G.hintX, ky - 14, G.hintKeyW, 28, 14)) fillRect(g, G.hintX, ky - 14, G.hintKeyW, 28, COL.glassFallback)
    drawTextCenter(g, font, 'ESC', G.hintX + G.hintKeyW / 2, ky - 0.5, TS(13), COL.offwhite, false)
    drawTextMid(g, font, '닫기   ·   슬라이더 드래그/클릭   ·   마우스 올린 줄에서 ← → ±5%', G.hintX + G.hintKeyW + 14, ky - 0.6, TS(15), COL.muted, false)
  }

  function drawNotice(g, font) {
    if (!noticeText) return
    if (Date.now() > noticeUntil) { noticeText = ''; return }
    var sc = TS(15.5)
    var w = textW(font, noticeText, sc) + 36
    var x = 800 - w / 2
    fillRect(g, x, G.noticeCy - 16, w, 32, COL.noticeBg)
    drawTextCenter(g, font, noticeText, 800, G.noticeCy - 0.5, sc, COL.offwhite, false)
  }

  function drawAll(g, font) {
    drawBackdrop(g)
    drawBrandPill(g, font)
    drawHeader(g, font)
    for (var i = 0; i < CATS.length; i++) drawRow(g, font, CATS[i], i)
    drawFooter(g, font)
    drawClose(g)
    drawHint(g, font)
    drawNotice(g, font)
  }

  var reported = {}
  function reportOnce(k, e) {
    if (reported[k]) return
    reported[k] = true
    try { console.error(logTag + '[' + k + '] 오류 — 창은 계속 그립니다: ' + e) } catch (e0) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  8. 화면 (JavaAdapter Screen)
  // ══════════════════════════════════════════════════════════════
  function buildScreen(parent) {
    parentScreen = parent || null
    press = null
    hoverId = ''
    hoverRow = ''
    noticeText = ''
    return new JavaAdapter(McScreen, {
      init() {
        try { this.super$init() } catch (e) {}
        screenRef = this
      },

      renderBackground(g, mx, my, pt) {},

      render(g, mx, my, pt) {
        var bgOK = false
        try { this.super$renderBackground(g, mx, my, pt); bgOK = true } catch (eBg) { bgOK = false }
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) { try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {} }
        if (!sw || !sh) return
        var L = layout(sw, sh)
        LZ = L
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        hoverId = idAt(vmx, vmy)
        hoverRow = ''
        if (hoverId.indexOf('row:') === 0) hoverRow = hoverId.substring(4)
        else if (hoverId.indexOf('track:') === 0) hoverRow = hoverId.substring(6)
        else if (hoverId.indexOf('mute:') === 0) hoverRow = hoverId.substring(5)
        else if (hoverId.indexOf('play:') === 0) hoverRow = hoverId.substring(5)

        var font = null
        try { font = this.font } catch (eF1) { font = null }
        if (!font) { try { font = mc.font } catch (eF2) { font = null } }

        var prev = blendBegin()
        try {
          if (!bgOK) fillRect(g, 0, 0, sw, sh, COL.veil)
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
          try {
            drawAll(g, font)
          } catch (eDraw) {
            reportOnce('draw', eDraw)
          }
          try { g.pose().popPose() } catch (ePop) {}
        } catch (eOuter) {
          reportOnce('render', eOuter)
        } finally {
          blendEnd(prev)
        }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        var code = Number(keyCode)
        if (code === 256) { closeScreen(); return true }
        if ((code === 263 || code === 262) && hoverRow) {
          var cur = RA.clampPct(prefs.vol[hoverRow])
          var step = (code === 262) ? 5 : -5
          setVol(hoverRow, cur + step)
          return true
        }
        try { return !!this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },

      mouseClicked(mx, my, button) {
        var sw = Number(this.width)
        var sh = Number(this.height)
        var L = layout(sw, sh)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var id = idAt(vx, vy)
        if (!id) { press = null; return false }
        return onPress(vx, vy, id, Number(button))
      },

      mouseDragged(mx, my, button, dx, dy) {
        if (press && press.kind === 'slider') {
          var sw = Number(this.width)
          var sh = Number(this.height)
          var L = layout(sw, sh)
          setVolFromX(press.cat, (mx - L.ox) / L.k)
          return true
        }
        try { return this.super$mouseDragged ? !!this.super$mouseDragged(mx, my, button, dx, dy) : false } catch (eD) { return false }
      },

      mouseReleased(mx, my, button) {
        if (press) {
          press = null
          flushNow()
          return true
        }
        try { return this.super$mouseReleased ? !!this.super$mouseReleased(mx, my, button) : false } catch (eR) { return false }
      },

      removed() {
        if (screenRef === this) screenRef = null
        press = null
      },

      isPauseScreen() {
        return false
      }
    }, Text.of('사운드 설정'))
  }

  function open(parent) {
    try {
      if (!prefsLoaded) loadPrefs()
      var par = (parent === undefined) ? null : parent
      if (par === undefined || par === null) {
        try { par = mc.screen } catch (eP) { par = null }
      }
      if (par === screenRef) par = null
      mc.setScreen(buildScreen(par))
      return true
    } catch (e) {
      logOnce('open', '사운드 설정 화면을 열지 못했습니다: ' + e)
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  9. 틱 — 저장 지연 쓰기 · 서버로 설정 전송 · 접속 시 재전송
  // ══════════════════════════════════════════════════════════════
  try {
    ClientEvents.tick(function (event) {
      try {
        if (saveDueAt && Date.now() >= saveDueAt) {
          saveDueAt = 0
          save()
        }
        if (pendingWire && mc && mc.player) {
          if (sendWire()) pendingWire = false
        }
      } catch (eT) { logOnce('tick', eT) }
    })
  } catch (eTick) { logOnce('regTick', eTick) }

  try {
    ClientEvents.loggedIn(function (event) {
      pendingWire = true
    })
  } catch (eLogin) { logOnce('regLogin', eLogin) }

  var cli = {
    VERSION: 1,
    open: open,
    close: closeScreen,
    mult: mult,
    playUi: playUi,
    playByName: playByName,
    preview: preview,
    prefs: function () { return prefs },
    setVol: setVol,
    setMuted: setMuted,
    toggleMute: toggleMute,
    resetAll: resetAll,
    save: save,
    load: loadPrefs,
    flush: flushNow,
    screen: function () { return screenRef },
    hover: function () { return hoverId },
    notice: function () { return noticeText },
    geom: G,
    tex: TEX,
    texPx: TEX_PX,
    _state: function () {
      return { loaded: prefsLoaded, pendingWire: pendingWire, saveDueAt: saveDueAt, saveCount: saveCount, sentCount: sentCount, parent: !!parentScreen, press: press ? press.cat : '' }
    }
  }
  RA.cli = cli

  try { loadPrefs() } catch (eInit) { logOnce('initPrefs', eInit) }

  try {
    console.info(logTag + '사운드 믹서 준비 완료 — 카테고리 ' + CATS.length + '개 · 텍스처 ' + Object.keys(TEX).length + '종')
  } catch (eInfo) {}
})()
