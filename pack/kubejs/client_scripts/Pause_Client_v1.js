// kubejs/client_scripts/Pause_Client_v1.js
// ESC 일시정지 메뉴 — 「ESC-A · 모노 다크 글래스 런처」 (2026-12-30, 형락님 확정 시안)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   ESC 를 누르면 바닐라 PauseScreen 대신 풀스크린 다크 글래스 런처가 뜬다 (게임 화면은 뒤에 비친다).
//     · 좌상단: RAKS CREATE · 핑(ms) 칩
//     · 우상단: 검색(돋보기) · [아이콘 크게] 토글(5열 ↔ 4열·12개/페이지) · X(닫기)
//     · 중앙: 5열×4행 순백 플랫 아이콘 20종 (Phosphor Icons MIT SVG → 192px PNG blit)
//         누르면 각각 명령(/프로필 /상점 /출석 /우편함 /랭킹 /거래소 /파티 ...) 또는
//         클라이언트 훅(MenuCore.cli.openTab · FishingCore.cli.openSell · VoiceGroupShared.cli.requestOpen ·
//         RRPGWorld.cli.open · MenuCore.cli.doCard('rules'))을 실행한다.
//     · 호버: 반투명 화이트 유리 라운드 타일
//     · 하단 좌측: [ESC] 게임으로 돌아가기 · 길게 눌러 순서 편집 · 우측 상단 검색
//     · 하단 우측: 원형 퀵 7개 — 계속하기 · 설정 · 사운드(global.RaksAudio.cli.open) · HUD 편집(global.HudEdit.open) · 우편함 · 채팅 · 나가기(확인 모달)
//   편의 기능 3종 (전부 실제 동작 · esc_menu_prefs.json 저장)
//     1) 검색 필터 — 돋보기 클릭 또는 바로 타이핑 → 한글/영문 라벨·키워드 즉시 필터. ESC/빈값 = 전체 메뉴
//     2) 아이콘 크게 — 5열 기본 ↔ 4열 대형 + 페이지(< >) · 페이지 점
//     3) 순서 편집 — 타일 길게 누르기(0.35초) → 드래그 재배치 · 핀 고정 · [초기화] · [완료] · 변경 즉시 저장
//   ESC = 게임으로 (검색 중이면 검색 닫기 / 편집 중이면 편집 끝내기 / 확인 창이면 닫기), TAB · F1 = HUD 숨기기
//
// ── 검정 사각형 사고 방지 (2026-12-30 형락님 경고) ─────────────────────
//   · 모든 blit 은 blendBegin() → g.blit() → finally blendEnd() 로 감싼다.
//       blendBegin: RenderSystem.enableBlend() · defaultBlendFunc() · setShaderColor(1,1,1,1)
//       blendEnd  : 원래 셰이더 색 복원 + enableBlend/defaultBlendFunc (바닐라 GUI 기본 상태)
//     NeoForge 1.21.1 에서 GL_BLEND 가 꺼진 채 blit 하면 반투명 PNG 의 알파가 무시되어 검정 사각형이 된다
//     (RpgHud_Client_v1.js 1.5.39 인게임 사고와 같은 방어 — 그 파일과 같은 패턴).
//   · pause_launcher/ 모든 PNG 는 8-bit RGBA(straight alpha). TEX_PX 가 실제 PNG 해상도와 1:1.
//   · 배경: renderBackground(g,mx,my,pt){} 로 비우고 render() 첫머리에서 super$renderBackground 를 한 번만 부른다
//     (현행 Pause_Client · Menu_Client · Codex_Client 와 같은 인게임 검증 경로 — 이중 호출 없음).
//     블러 배경 위에 반투명 비네트(fillGradient, 8%~30% 검정)만 얹는다 — 완전 불투명 검정으로 덮지 않는다.
//     super$renderBackground 가 실패한 경우에만 반투명 어둠(0x99080C12 | 0) 폴백.
//
// ── 그리기 규칙 ────────────────────────────────────────────────────
//   · 논리 좌표 1600×900 (시안 목업과 같은 좌표). k = min(sw/1600, sh/900) 로 통째로 확대/축소하고 가운데 정렬.
//       GUI 배율 3 · 1920×1080 → GUI 640×360 → k=0.4 · ox=oy=0 (목업 1920×1080 의 1/3 배율과 같다)
//   · 글자 크기: TS(em) = em * 0.095 — 포즈 k 안에서 drawString 기본 8px 글자가 8·s·k GUI px 이 된다.
//   · 11인자 blit(rl, dx, dy, dw, dh, u, v, uw, vh, texW, texH) · TEX_PX 는 PNG 실제 픽셀.
//   · var 만 · 화살표 함수/템플릿/구조분해 금지 · 8자리 색은 | 0 · drawString 은 시그니처를 명시한다.
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 로 폴백한다 (게임이 죽지 않는다).
//   · global 새 키를 만들지 않는다 (startup 전용 규칙). 다른 스크립트의 global.X 는 읽기만 한다.

(() => {
  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()
  var logTag = '[Pause] '

  var McPauseScreen = null
  try { McPauseScreen = Java.loadClass('net.minecraft.client.gui.screens.PauseScreen') } catch (ePS) { McPauseScreen = null }
  var McEditBox = null
  try { McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox') } catch (eEB) { McEditBox = null }
  var McChatScreen = null
  try { McChatScreen = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (eCS) { McChatScreen = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var FileUtilsCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eFU) { FileUtilsCls = null }
  var GlfwCls = null
  try { GlfwCls = Java.loadClass('org.lwjgl.glfw.GLFW') } catch (eGL) { GlfwCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  var errOnce = {}
  function logOnce(key, err) {
    var k = String(key || '')
    if (errOnce[k]) return
    errOnce[k] = true
    try { console.error(logTag + '[' + k + '] ' + err) } catch (e0) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  1. 기하 (논리 1600×900 — esc_launcher_style_notes / 목업과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var G = {
    W: 1600, H: 900,
    cols: [280, 540, 800, 1060, 1320],
    tops: [136, 298, 460, 622],
    tileHw: 66, tileTop: 3, tileH: 128, tileInset: 24,
    icon: 60, iconDy: 46, labelDy: 106, labelEm: 20.5,
    badgeDx: 26, badgeDy: -24, badgeR: 13,
    lcols: [290, 630, 970, 1310],
    lrows: [226, 448, 670],
    lHw: 72, lTop: 64, lH: 176, licon: 92, llabelDy: 82, llabelEm: 24,
    lbadgeDx: 40, lbadgeDy: -36, lbadgeR: 17, perPage: 12,
    lArrowLx: 30, lArrowRx: 1546, lArrowY: 450,
    pdotCy: 867,
    quickX: [1121, 1187, 1253, 1319, 1385, 1451, 1517], quickCy: 822, quickR: 27, quickIcon: 25,
    brandX: 56, brandY: 42, brandW: 238, brandH: 48,
    searchBtnX: 1287, searchBtnY: 66, searchBtnR: 23,
    sizePillX: 1320, sizePillY: 44, sizePillW: 168, sizePillH: 44,
    closeBtnX: 1521, closeBtnY: 66, closeBtnR: 23,
    sbarX: 330, sbarY: 42, sbarW: 840, sbarH: 54,
    sIconX: 368, sTextX: 400, sCy: 68, sClearX: 1134, sClearY: 69,
    sCountCy: 174, sHintX: 486, sHintY: 592,
    editBarX: 460, editBarY: 38, editBarW: 680, editBarH: 56,
    editResetX: 852, editResetY: 46, editResetW: 134, editResetH: 40,
    editDoneX: 998, editDoneY: 46, editDoneW: 124, editDoneH: 40,
    saveChipX: 1378, saveChipY: 44, saveChipW: 166, saveChipH: 44,
    confirmW: 380, confirmH: 164, confirmBtnW: 124, confirmBtnH: 38,
    hintY: 822
  }

  var COL = {
    white: (0xFFFFFFFF | 0),
    offwhite: (0xFFF5F7FA | 0),
    muted: (0xFFC3CAD6 | 0),
    emeraldHi: (0xFF6EE7B7 | 0),
    dark: (0xFF182026 | 0),
    divider: (0x38FFFFFF | 0),
    softLine: (0x1FFFFFFF | 0),
    veil: (0x99080C12 | 0),
    vigTop: (0x14060A10 | 0),
    vigBot: (0x4D060A10 | 0),
    vigMid: (0x30060A10 | 0),
    modalVeil: (0x99060A10 | 0),
    cardHover: (0x2AF4F8FF | 0),
    glassFallback: (0x8C14171C | 0),
    glassHiFallback: (0xB8262B32 | 0),
    whiteFallback: (0xE6F5F7FA | 0)
  }

  // ══════════════════════════════════════════════════════════════
  //  2. 메뉴 20종 — 일반 플레이어가 쓸 수 있는 명령·화면만 (OP 전용 제외)
  //     kind: 'cmd' = 채팅 명령 전송 · 'hook' = 클라이언트 훅 우선(실패 시 fallback 명령)
  // ══════════════════════════════════════════════════════════════
  var ITEMS = [
    { id: 'profile', label: '프로필', icon: 'ic_profile', kind: 'cmd', arg: '프로필', fallback: '', kw: 'profile 프로필 내정보' },
    { id: 'shop', label: '상점', icon: 'ic_shop', kind: 'cmd', arg: '상점', fallback: '', kw: 'shop 상점 가게' },
    { id: 'attend', label: '출석', icon: 'ic_attend', kind: 'cmd', arg: '출석', fallback: '', kw: 'attendance 출석 체크' },
    { id: 'mail', label: '우편함', icon: 'ic_mail', kind: 'cmd', arg: '우편함', fallback: '', kw: 'mail 우편 편지' },
    { id: 'rank', label: '랭킹', icon: 'ic_rank', kind: 'cmd', arg: '랭킹', fallback: '', kw: 'ranking rank 랭킹 순위' },
    { id: 'exchange', label: '거래소', icon: 'ic_exchange', kind: 'cmd', arg: '거래소', fallback: '', kw: 'exchange auction 거래소 경매' },
    { id: 'party', label: '파티', icon: 'ic_party', kind: 'cmd', arg: '파티', fallback: '', kw: 'party 파티' },
    { id: 'map', label: '지도', icon: 'ic_map', kind: 'hook', arg: 'map', fallback: '대륙지도', kw: 'map 지도 대륙' },
    { id: 'chunk', label: '영토 보호', icon: 'ic_chunk', kind: 'cmd', arg: '청크', fallback: '', kw: 'chunk claim 영토 보호 청크' },
    { id: 'life', label: '생활', icon: 'ic_life', kind: 'cmd', arg: '생활', fallback: '', kw: 'life 생활 수첩' },
    { id: 'stats', label: '능력치', icon: 'ic_stats', kind: 'hook', arg: 'stats', fallback: '', kw: 'stats 능력치 스탯' },
    { id: 'skill', label: '스킬', icon: 'ic_skill', kind: 'hook', arg: 'skill', fallback: '', kw: 'skill 스킬' },
    { id: 'codex', label: '도감', icon: 'ic_codex', kind: 'hook', arg: 'codex', fallback: '', kw: 'codex 도감' },
    { id: 'fishcodex', label: '물고기도감', icon: 'ic_fishcodex', kind: 'cmd', arg: '물고기도감', fallback: '', kw: 'fish codex 물고기 도감 낚시' },
    { id: 'fishshop', label: '낚시 상점', icon: 'ic_fishshop', kind: 'cmd', arg: '낚시상점', fallback: '', kw: 'fish shop 물고기 낚시 상점' },
    { id: 'fishsell', label: '물고기 판매', icon: 'ic_fishsell', kind: 'hook', arg: 'fishsell', fallback: '', kw: 'fish sell 물고기 판매 낚시' },
    { id: 'voice', label: '그룹 보이스', icon: 'ic_voice', kind: 'hook', arg: 'voice', fallback: '그룹', kw: 'voice 그룹 보이스 음성 마이크' },
    { id: 'rename', label: '이름변경', icon: 'ic_rename', kind: 'cmd', arg: '이름변경', fallback: '', kw: 'rename 이름 변경 이름변경' },
    { id: 'menu', label: '메뉴', icon: 'ic_menu', kind: 'cmd', arg: '메뉴', fallback: '', kw: 'menu 메뉴' },
    { id: 'rules', label: '서버 안내', icon: 'ic_rules', kind: 'hook', arg: 'rules', fallback: '메뉴', kw: 'rules guide 서버 안내 규칙' }
  ]

  var QUICK = [
    { id: 'resume', label: '계속하기', icon: 'ic_play' },
    { id: 'settings', label: '설정', icon: 'ic_gear' },
    { id: 'sound', label: '사운드', icon: 'ic_sound' },
    { id: 'hud', label: 'HUD 편집', icon: 'ic_hud' },
    { id: 'mail', label: '우편함', icon: 'ic_mail' },
    { id: 'chat', label: '채팅', icon: 'ic_chat' },
    { id: 'quit', label: '나가기', icon: 'ic_quit' }
  ]

  function defaultOrder() {
    var out = []
    var i
    for (i = 0; i < ITEMS.length; i++) out.push(ITEMS[i].id)
    return out
  }
  function itemById(id) {
    var i
    for (i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  3. 텍스처 — pack/kubejs/assets/kubejs/textures/gui/pause_launcher/
  //     TEX_PX = PNG 실제 픽셀 (gen_textures.py manifest 와 1:1 · QA 가 전수 대조)
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    badge_red: 'kubejs:textures/gui/pause_launcher/badge_red.png',
    brand_pill: 'kubejs:textures/gui/pause_launcher/brand_pill.png',
    btn_dark: 'kubejs:textures/gui/pause_launcher/btn_dark.png',
    btn_dark_hi: 'kubejs:textures/gui/pause_launcher/btn_dark_hi.png',
    btn_white: 'kubejs:textures/gui/pause_launcher/btn_white.png',
    btn_white_hi: 'kubejs:textures/gui/pause_launcher/btn_white_hi.png',
    chip_save: 'kubejs:textures/gui/pause_launcher/chip_save.png',
    circle_btn: 'kubejs:textures/gui/pause_launcher/circle_btn.png',
    circle_btn_hi: 'kubejs:textures/gui/pause_launcher/circle_btn_hi.png',
    clear_btn: 'kubejs:textures/gui/pause_launcher/clear_btn.png',
    confirm_modal: 'kubejs:textures/gui/pause_launcher/confirm_modal.png',
    dot_active: 'kubejs:textures/gui/pause_launcher/dot_active.png',
    dot_idle: 'kubejs:textures/gui/pause_launcher/dot_idle.png',
    dot_red: 'kubejs:textures/gui/pause_launcher/dot_red.png',
    dot_white: 'kubejs:textures/gui/pause_launcher/dot_white.png',
    edit_bar: 'kubejs:textures/gui/pause_launcher/edit_bar.png',
    ic_attend: 'kubejs:textures/gui/pause_launcher/ic_attend.png',
    ic_autosave: 'kubejs:textures/gui/pause_launcher/ic_autosave.png',
    ic_caret_l: 'kubejs:textures/gui/pause_launcher/ic_caret_l.png',
    ic_caret_r: 'kubejs:textures/gui/pause_launcher/ic_caret_r.png',
    ic_chat: 'kubejs:textures/gui/pause_launcher/ic_chat.png',
    ic_check_dark: 'kubejs:textures/gui/pause_launcher/ic_check_dark.png',
    ic_chunk: 'kubejs:textures/gui/pause_launcher/ic_chunk.png',
    ic_close: 'kubejs:textures/gui/pause_launcher/ic_close.png',
    ic_codex: 'kubejs:textures/gui/pause_launcher/ic_codex.png',
    ic_dots: 'kubejs:textures/gui/pause_launcher/ic_dots.png',
    ic_drop: 'kubejs:textures/gui/pause_launcher/ic_drop.png',
    ic_edit: 'kubejs:textures/gui/pause_launcher/ic_edit.png',
    ic_exchange: 'kubejs:textures/gui/pause_launcher/ic_exchange.png',
    ic_fishcodex: 'kubejs:textures/gui/pause_launcher/ic_fishcodex.png',
    ic_fishsell: 'kubejs:textures/gui/pause_launcher/ic_fishsell.png',
    ic_fishshop: 'kubejs:textures/gui/pause_launcher/ic_fishshop.png',
    ic_gear: 'kubejs:textures/gui/pause_launcher/ic_gear.png',
    ic_hand: 'kubejs:textures/gui/pause_launcher/ic_hand.png',
    ic_hud: 'kubejs:textures/gui/pause_launcher/ic_hud.png',
    ic_life: 'kubejs:textures/gui/pause_launcher/ic_life.png',
    ic_mail: 'kubejs:textures/gui/pause_launcher/ic_mail.png',
    ic_map: 'kubejs:textures/gui/pause_launcher/ic_map.png',
    ic_menu: 'kubejs:textures/gui/pause_launcher/ic_menu.png',
    ic_party: 'kubejs:textures/gui/pause_launcher/ic_party.png',
    ic_pin: 'kubejs:textures/gui/pause_launcher/ic_pin.png',
    ic_pin_hi: 'kubejs:textures/gui/pause_launcher/ic_pin_hi.png',
    ic_play: 'kubejs:textures/gui/pause_launcher/ic_play.png',
    ic_profile: 'kubejs:textures/gui/pause_launcher/ic_profile.png',
    ic_quit: 'kubejs:textures/gui/pause_launcher/ic_quit.png',
    ic_rank: 'kubejs:textures/gui/pause_launcher/ic_rank.png',
    ic_rename: 'kubejs:textures/gui/pause_launcher/ic_rename.png',
    ic_reset: 'kubejs:textures/gui/pause_launcher/ic_reset.png',
    ic_rules: 'kubejs:textures/gui/pause_launcher/ic_rules.png',
    ic_search: 'kubejs:textures/gui/pause_launcher/ic_search.png',
    ic_shop: 'kubejs:textures/gui/pause_launcher/ic_shop.png',
    ic_size: 'kubejs:textures/gui/pause_launcher/ic_size.png',
    ic_skill: 'kubejs:textures/gui/pause_launcher/ic_skill.png',
    ic_sound: 'kubejs:textures/gui/audio_mixer/ic_sound.png',
    ic_stats: 'kubejs:textures/gui/pause_launcher/ic_stats.png',
    ic_voice: 'kubejs:textures/gui/pause_launcher/ic_voice.png',
    keycap: 'kubejs:textures/gui/pause_launcher/keycap.png',
    page_arrow: 'kubejs:textures/gui/pause_launcher/page_arrow.png',
    page_arrow_dim: 'kubejs:textures/gui/pause_launcher/page_arrow_dim.png',
    pill_done: 'kubejs:textures/gui/pause_launcher/pill_done.png',
    pill_done_hi: 'kubejs:textures/gui/pause_launcher/pill_done_hi.png',
    pill_reset: 'kubejs:textures/gui/pause_launcher/pill_reset.png',
    pill_reset_hi: 'kubejs:textures/gui/pause_launcher/pill_reset_hi.png',
    pin_chip: 'kubejs:textures/gui/pause_launcher/pin_chip.png',
    quick_circle: 'kubejs:textures/gui/pause_launcher/quick_circle.png',
    quick_circle_hi: 'kubejs:textures/gui/pause_launcher/quick_circle_hi.png',
    search_bar: 'kubejs:textures/gui/pause_launcher/search_bar.png',
    size_pill: 'kubejs:textures/gui/pause_launcher/size_pill.png',
    size_pill_on: 'kubejs:textures/gui/pause_launcher/size_pill_on.png',
    tile_drag: 'kubejs:textures/gui/pause_launcher/tile_drag.png',
    tile_drop: 'kubejs:textures/gui/pause_launcher/tile_drop.png',
    tile_hover: 'kubejs:textures/gui/pause_launcher/tile_hover.png',
    tile_slot: 'kubejs:textures/gui/pause_launcher/tile_slot.png',
    tooltip: 'kubejs:textures/gui/pause_launcher/tooltip.png'
  }
  var TEX_PX = {
    badge_red: [60, 60],
    brand_pill: [476, 96],
    btn_dark: [248, 76],
    btn_dark_hi: [248, 76],
    btn_white: [248, 76],
    btn_white_hi: [248, 76],
    chip_save: [332, 88],
    circle_btn: [92, 92],
    circle_btn_hi: [92, 92],
    clear_btn: [64, 64],
    confirm_modal: [760, 328],
    dot_active: [56, 12],
    dot_idle: [20, 12],
    dot_red: [32, 32],
    dot_white: [24, 24],
    edit_bar: [1360, 112],
    ic_attend: [192, 192],
    ic_autosave: [192, 192],
    ic_caret_l: [192, 192],
    ic_caret_r: [192, 192],
    ic_chat: [192, 192],
    ic_check_dark: [192, 192],
    ic_chunk: [192, 192],
    ic_close: [192, 192],
    ic_codex: [192, 192],
    ic_dots: [192, 192],
    ic_drop: [192, 192],
    ic_edit: [192, 192],
    ic_exchange: [192, 192],
    ic_fishcodex: [192, 192],
    ic_fishsell: [192, 192],
    ic_fishshop: [192, 192],
    ic_gear: [192, 192],
    ic_hand: [192, 192],
    ic_hud: [192, 192],
    ic_life: [192, 192],
    ic_mail: [192, 192],
    ic_map: [192, 192],
    ic_menu: [192, 192],
    ic_party: [192, 192],
    ic_pin: [192, 192],
    ic_pin_hi: [192, 192],
    ic_play: [192, 192],
    ic_profile: [192, 192],
    ic_quit: [192, 192],
    ic_rank: [192, 192],
    ic_rename: [192, 192],
    ic_reset: [192, 192],
    ic_rules: [192, 192],
    ic_search: [192, 192],
    ic_shop: [192, 192],
    ic_size: [192, 192],
    ic_skill: [192, 192],
    ic_sound: [192, 192],
    ic_stats: [192, 192],
    ic_voice: [192, 192],
    keycap: [112, 56],
    page_arrow: [96, 96],
    page_arrow_dim: [96, 96],
    pill_done: [248, 80],
    pill_done_hi: [248, 80],
    pill_reset: [268, 80],
    pill_reset_hi: [268, 80],
    pin_chip: [72, 48],
    quick_circle: [108, 108],
    quick_circle_hi: [108, 108],
    search_bar: [1680, 108],
    size_pill: [336, 88],
    size_pill_on: [336, 88],
    tile_drag: [264, 256],
    tile_drop: [264, 256],
    tile_hover: [264, 256],
    tile_slot: [264, 256],
    tooltip: [240, 72]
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
            // 고해상도 아이콘·유리판을 줄여 그리므로 선형 필터 (MainMenu smoothTexture 와 같은 방식)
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

  // ── 알파 블렌딩 가드 — blit 전마다 블렌드 · 블렌드 함수 · 셰이더 색을 명시한다 ──
  //    (RpgHud_Client_v1.js 1.5.39 사고 때 인게임에서 검증한 패턴 그대로)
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
    // blit 가 내부에서 바꾼 상태를 바닐라 GUI 기본값으로 되돌린다
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }

  // 11인자 blit — 목적 크기와 소스 사각형을 따로 준다. 예외가 나도 finally 로 GL 상태를 되돌린다.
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

  // 9-slice — 모서리는 그대로, 가운데만 늘린다 (호버 타일을 5열·4열·검색 어디서든 같은 둥글기로)
  function txBlit9(g, key, x, y, w, h, inset) {
    var sz = TEX_PX[key]
    if (!sz) return false
    var tw = sz[0], th = sz[1]
    // 텍스처의 논리 기준 크기 = TEX_LOGICAL[key] (타일 132×128 · 텍스처 264×256 → px/logical = 2)
    var base = TEX_LOGICAL[key]
    if (!base) return txBlit(g, key, x, y, w, h)
    var pxu = tw / base[0]
    var pxv = th / base[1]
    var capU = Math.min(tw / 2, Math.round(inset * pxu))
    var capV = Math.min(th / 2, Math.round(inset * pxv))
    var cw = Math.min(w / 2, inset)
    var chh = Math.min(h / 2, inset)
    var ok = true
    var midW = w - cw * 2
    var midH = h - chh * 2
    // 모서리 4
    ok = txBlitUV(g, key, x, y, cw, chh, 0, 0, capU, capV) && ok
    ok = txBlitUV(g, key, x + w - cw, y, cw, chh, tw - capU, 0, capU, capV) && ok
    ok = txBlitUV(g, key, x, y + h - chh, cw, chh, 0, th - capV, capU, capV) && ok
    ok = txBlitUV(g, key, x + w - cw, y + h - chh, cw, chh, tw - capU, th - capV, capU, capV) && ok
    // 변 4
    if (midW > 0) {
      ok = txBlitUV(g, key, x + cw, y, midW, chh, capU, 0, tw - capU * 2, capV) && ok
      ok = txBlitUV(g, key, x + cw, y + h - chh, midW, chh, capU, th - capV, tw - capU * 2, capV) && ok
    }
    if (midH > 0) {
      ok = txBlitUV(g, key, x, y + chh, cw, midH, 0, capV, capU, th - capV * 2) && ok
      ok = txBlitUV(g, key, x + w - cw, y + chh, cw, midH, tw - capU, capV, capU, th - capV * 2) && ok
    }
    // 가운데
    if (midW > 0 && midH > 0) ok = txBlitUV(g, key, x + cw, y + chh, midW, midH, capU, capV, tw - capU * 2, th - capV * 2) && ok
    return ok
  }

  // 가로 3-slice (키캡·툴팁) — 높이는 텍스처 그대로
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

  var TEX_LOGICAL = {
    tile_hover: [132, 128],
    tooltip: [120, 36],
    keycap: [56, 28]
  }

  // ══════════════════════════════════════════════════════════════
  //  4. 그리기 기본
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

  // 글자 — Rhino 에서 6인자 drawString 은 오버로드가 겹쳐 터진다. 시그니처를 명시한다.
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

  // 글자 크기 — 논리 좌표에서 em(px) → 포즈 배율. (목업 Noto px 와 같은 시각 크기)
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

  // 세로 가운데 정렬 (기본 글자 높이 8px → 절반 4px × 배율)
  function drawTextMid(g, font, text, x, cy, scale, color, shadow) {
    drawTextScaled(g, font, text, x, cy - 4 * scale, scale, color, shadow)
  }
  function drawTextCenter(g, font, text, cx, cy, scale, color, shadow) {
    drawTextScaled(g, font, text, cx - textW(font, text, scale) / 2, cy - 4 * scale, scale, color, shadow)
  }

  function trimStr(s) {
    return String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '')
  }

  // ══════════════════════════════════════════════════════════════
  //  5. 저장 — esc_menu_prefs.json
  //     · KubeJS 클래스 필터가 java.io/java.nio 를 막으므로 commons-io FileUtils 를 쓴다
  //       (SkillTab_Client_v1.js v3 와 같은 이유·같은 방식).
  //     · 게임 폴더 루트 esc_menu_prefs.json = 본 저장 (런처 패치가 kubejs/ 를 지워도 유지)
  //       kubejs/config/esc_menu_prefs.json = 사본 (문서에 적힌 경로 — 읽을 때는 루트 → 이 파일 순)
  // ══════════════════════════════════════════════════════════════
  var CFG_NAME = 'esc_menu_prefs.json'
  var prefsLoaded = false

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
  function legacyCfgFile() {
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
    } catch (e) { logOnce('save', e); return false }
  }

  var prefs = { iconSize: 'normal', order: [], pinned: [], updatedAt: 0 }

  function sanitizePrefs(d) {
    var out = { iconSize: 'normal', order: [], pinned: [], updatedAt: 0 }
    if (!d || typeof d !== 'object') { out.order = defaultOrder(); out.pinned = ['profile']; return out }
    if (String(d.iconSize) === 'large') out.iconSize = 'large'
    var def = defaultOrder()
    var ord = []
    var i, id
    if (d.order && typeof d.order.length === 'number') {
      for (i = 0; i < d.order.length; i++) {
        id = String(d.order[i] || '')
        if (itemById(id) && ord.indexOf(id) < 0) ord.push(id)
      }
    }
    for (i = 0; i < def.length; i++) if (ord.indexOf(def[i]) < 0) ord.push(def[i])
    out.order = ord
    var pin = []
    if (d.pinned && typeof d.pinned.length === 'number') {
      for (i = 0; i < d.pinned.length; i++) {
        id = String(d.pinned[i] || '')
        if (ord.indexOf(id) >= 0 && pin.indexOf(id) < 0) pin.push(id)
      }
    } else {
      pin.push('profile')
    }
    out.pinned = pin
    out.updatedAt = Math.floor(Number(d.updatedAt) || 0)
    return out
  }

  function loadPrefs() {
    prefsLoaded = true
    var txt = readTextFile(rootCfgFile())
    if (!txt) txt = readTextFile(legacyCfgFile())
    if (!txt) {
      prefs = sanitizePrefs(null)
      return false
    }
    var d = null
    try { d = JSON.parse(txt) } catch (e0) { d = null }
    if (!d) logOnce('loadPrefs', 'esc_menu_prefs.json 이 깨져 기본값으로 시작합니다')
    prefs = sanitizePrefs(d)
    return true
  }

  function displaySplit() {
    var p = []
    var rest = []
    var i, id
    for (i = 0; i < prefs.order.length; i++) {
      id = prefs.order[i]
      if (prefs.pinned.indexOf(id) >= 0) p.push(id)
      else rest.push(id)
    }
    return { pinned: p, rest: rest }
  }
  function displayIds() {
    var sp = displaySplit()
    return sp.pinned.concat(sp.rest)
  }

  function prefsJson() {
    var od = displayIds()
    var a = []
    var b = []
    var i
    for (i = 0; i < od.length; i++) a.push('"' + od[i] + '"')
    for (i = 0; i < prefs.pinned.length; i++) b.push('"' + prefs.pinned[i] + '"')
    return '{\n' +
      '  "version": 1,\n' +
      '  "iconSize": "' + prefs.iconSize + '",\n' +
      '  "order": [' + a.join(', ') + '],\n' +
      '  "pinned": [' + b.join(', ') + '],\n' +
      '  "updatedAt": ' + Math.floor(Number(prefs.updatedAt) || 0) + '\n' +
      '}\n'
  }

  function savePrefs() {
    prefs.updatedAt = Date.now()
    var txt = prefsJson()
    var ok = writeTextFile(rootCfgFile(), txt)
    try { writeTextFile(legacyCfgFile(), txt) } catch (eL) {}
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  //  6. 화면 상태
  // ══════════════════════════════════════════════════════════════
  var confirmOpen = false
  var hoverId = ''
  var pendingOpenUntil = 0
  var lastClickAt = 0
  var lastClickX = -1
  var lastClickY = -1
  var lastClickId = ''
  var editMode = false
  var dragId = ''
  var dragOver = -1
  var dragVx = 0
  var dragVy = 0
  var press = null            // { id, tileId, t0, x, y, longFired, dragging }
  var page = 0
  var searchOpen = false
  var searchText = ''
  var noticeText = ''
  var noticeUntil = 0
  var screenRef = null
  var searchBox = null
  var LONG_MS = 350

  var LZ = { k: 1, ox: 0, oy: 0, vw: 1600, vh: 900 }

  function layout(sw, sh) {
    var k = Math.min(Number(sw) / G.W, Number(sh) / G.H)
    if (!(k > 0.05)) k = 0.05
    LZ.k = k
    LZ.ox = Math.round((Number(sw) - G.W * k) / 2)
    LZ.oy = Math.round((Number(sh) - G.H * k) / 2)
    LZ.vw = Number(sw) / k
    LZ.vh = Number(sh) / k
    return LZ
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function normalCell(i) {
    return { cx: G.cols[i % 5], top: G.tops[Math.floor(i / 5)] }
  }
  function largeCell(i) {
    return { cx: G.lcols[i % 4], icy: G.lrows[Math.floor(i / 4)] }
  }
  function pageCount() {
    var n = displayIds().length
    var pc = Math.ceil(n / G.perPage)
    return pc < 1 ? 1 : pc
  }
  function clampPage() {
    var pc = pageCount()
    if (page < 0) page = 0
    if (page > pc - 1) page = pc - 1
  }
  function largePageIds() {
    clampPage()
    var ids = displayIds()
    var start = page * G.perPage
    return ids.slice(start, start + G.perPage)
  }

  function searchQuery() { return trimStr(searchText) }
  function searchActive() { return searchOpen && searchQuery().length > 0 }

  function searchMatches(item, q) {
    var s = q.toLowerCase()
    if (String(item.label).toLowerCase().indexOf(s) >= 0) return true
    if (String(item.id).toLowerCase().indexOf(s) >= 0) return true
    if (String(item.kw || '').toLowerCase().indexOf(s) >= 0) return true
    return false
  }
  function searchResults() {
    var q = searchQuery()
    var out = []
    if (!q) return out
    var ids = displayIds()
    var i
    for (i = 0; i < ids.length; i++) {
      var it = itemById(ids[i])
      if (it && searchMatches(it, q)) out.push(it)
    }
    return out
  }
  function searchCell(i, n) {
    if (n <= 5) {
      return {
        cx: 800 + (i - (n - 1) / 2) * 300, icy: 334, icon: 76, labelCy: 418, labelEm: 22,
        hw: 80, boxTop: 280, boxH: 162, badgeDx: 34, badgeDy: -30, badgeR: 15
      }
    }
    var top = 258 + Math.floor(i / 5) * 136
    return {
      cx: G.cols[i % 5], icy: top + 44, icon: 56, labelCy: top + 96, labelEm: 19,
      hw: 66, boxTop: top + 2, boxH: 112, badgeDx: 26, badgeDy: -22, badgeR: 12
    }
  }

  function confirmRects() {
    var cw = G.confirmW
    var ch = G.confirmH
    var cx = 800 - cw / 2
    var cy = 450 - ch / 2
    var okX = cx + cw - 24 - G.confirmBtnW
    var cancelX = okX - 10 - G.confirmBtnW
    var by = cy + ch - 20 - G.confirmBtnH
    return {
      cx: cx, cy: cy,
      ok: { x: okX, y: by, w: G.confirmBtnW, h: G.confirmBtnH },
      cancel: { x: cancelX, y: by, w: G.confirmBtnW, h: G.confirmBtnH }
    }
  }

  function pinBox(tid) {
    var ids = displayIds()
    var idx = ids.indexOf(tid)
    if (idx < 0) return null
    var c = normalCell(idx)
    return { x: c.cx - 62, y: c.top + 10, w: 36, h: 24, cx: c.cx - 44, cy: c.top + 22 }
  }

  function idAtTop(vx, vy) {
    if (editMode) return ''
    if (hit(vx, vy, G.searchBtnX - G.searchBtnR, G.searchBtnY - G.searchBtnR, G.searchBtnR * 2, G.searchBtnR * 2)) return 'search'
    if (hit(vx, vy, G.sizePillX, G.sizePillY, G.sizePillW, G.sizePillH)) return 'size'
    if (hit(vx, vy, G.closeBtnX - G.closeBtnR, G.closeBtnY - G.closeBtnR, G.closeBtnR * 2, G.closeBtnR * 2)) return 'close'
    return ''
  }

  function idAt(vx, vy) {
    var i
    if (confirmOpen) {
      var cr = confirmRects()
      if (hit(vx, vy, cr.ok.x, cr.ok.y, cr.ok.w, cr.ok.h)) return 'confirm:ok'
      if (hit(vx, vy, cr.cancel.x, cr.cancel.y, cr.cancel.w, cr.cancel.h)) return 'confirm:cancel'
      return ''
    }
    for (i = 0; i < QUICK.length; i++) {
      if (hit(vx, vy, G.quickX[i] - G.quickR, G.quickCy - G.quickR, G.quickR * 2, G.quickR * 2)) return 'q:' + QUICK[i].id
    }
    if (editMode) {
      if (hit(vx, vy, G.editResetX, G.editResetY, G.editResetW, G.editResetH)) return 'edit:reset'
      if (hit(vx, vy, G.editDoneX, G.editDoneY, G.editDoneW, G.editDoneH)) return 'edit:done'
      var all = displayIds()
      for (i = 0; i < all.length; i++) {
        var nc = normalCell(i)
        if (hit(vx, vy, nc.cx - G.tileHw, nc.top + G.tileTop, G.tileHw * 2, G.tileH)) {
          if (hit(vx, vy, nc.cx - 62, nc.top + 10, 36, 24)) return 'edit:pin:' + all[i]
          return 'tile:' + all[i]
        }
      }
      return ''
    }
    if (searchOpen) {
      if (searchText && hit(vx, vy, G.sClearX - 16, G.sClearY - 16, 32, 32)) return 's:clear'
      if (hit(vx, vy, G.sbarX, G.sbarY, G.sbarW, G.sbarH)) return 's:bar'
    }
    var top = idAtTop(vx, vy)
    if (top) return top
    if (searchActive()) {
      var res = searchResults()
      for (i = 0; i < res.length; i++) {
        var sc = searchCell(i, res.length)
        if (hit(vx, vy, sc.cx - sc.hw, sc.boxTop, sc.hw * 2, sc.boxH)) return 'tile:' + res[i].id
      }
      return ''
    }
    if (prefs.iconSize === 'large') {
      var lids = largePageIds()
      for (i = 0; i < lids.length; i++) {
        var lc = largeCell(i)
        if (hit(vx, vy, lc.cx - G.lHw, lc.icy - G.lTop, G.lHw * 2, G.lH)) return 'tile:' + lids[i]
      }
      if (hit(vx, vy, G.lArrowLx - 24, G.lArrowY - 24, 48, 48)) return 'page:prev'
      if (hit(vx, vy, G.lArrowRx - 24, G.lArrowY - 24, 48, 48)) return 'page:next'
      return ''
    }
    var ids = displayIds()
    for (i = 0; i < ids.length; i++) {
      var n2 = normalCell(i)
      if (hit(vx, vy, n2.cx - G.tileHw, n2.top + G.tileTop, G.tileHw * 2, G.tileH)) return 'tile:' + ids[i]
    }
    return ''
  }

  // ══════════════════════════════════════════════════════════════
  //  7. 배지 (실제 데이터가 있을 때만 — 가짜 숫자 없음)
  //     · 출석: global.Attendance.cli.state() 의 todayClaimable && !claimedToday && date == 오늘(KST)
  //     · 우편: global.Mail.cli.state() 의 unread > 0
  // ══════════════════════════════════════════════════════════════
  function kstToday() {
    try {
      var t = new Date(Date.now() + 9 * 3600 * 1000)
      var m = t.getUTCMonth() + 1
      var d = t.getUTCDate()
      return String(t.getUTCFullYear()) + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d
    } catch (e) { return '' }
  }
  function mailUnread() {
    var ml = null
    try { ml = (typeof global !== 'undefined' && global) ? global.Mail : null } catch (e0) { ml = null }
    if (!ml || !ml.cli || typeof ml.cli.state !== 'function') return 0
    var ms = null
    try { ms = ml.cli.state() } catch (e1) { ms = null }
    if (!ms) return 0
    var n = Math.floor(Number(ms.unread) || 0)
    return n > 0 ? n : 0
  }
  function attendClaimable() {
    var ga = null
    try { ga = (typeof global !== 'undefined' && global) ? global.Attendance : null } catch (e0) { ga = null }
    if (!ga || !ga.cli || typeof ga.cli.state !== 'function') return false
    var st = null
    try { st = ga.cli.state() } catch (e1) { st = null }
    if (!st) return false
    if (!st.todayClaimable || st.claimedToday) return false
    var d = String(st.date || '')
    if (!d) return false
    return d === kstToday()
  }
  function badgeFor(id) {
    if (id === 'attend') return attendClaimable() ? '1' : ''
    if (id === 'mail') {
      var n = mailUnread()
      if (n <= 0) return ''
      return n > 99 ? '99+' : String(n)
    }
    return ''
  }

  // ══════════════════════════════════════════════════════════════
  //  8. 동작
  // ══════════════════════════════════════════════════════════════
  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      return v
    } catch (e2) { return null }
  }
  function playClick() {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi('UI_BUTTON_CLICK', 1.0) } catch (eRa) {}   // 🔊 18번: UI 배율
    try {
      var ev = soundField('UI_BUTTON_CLICK')
      if (!ev) return
      var inst = null
      try { inst = McSimpleSound.forUI(ev, 1.0) } catch (e1) { inst = McSimpleSound.forUI(ev, 1.0, 0.3) }
      mc.getSoundManager().play(inst)
    } catch (e) {}
  }

  function closeToGame() {
    try { mc.setScreen(null) } catch (e) {}
  }

  function runMenuCommand(cmd) {
    var txt = String(cmd || '')
    if (!txt) return false
    closeToGame()
    try { if (global.UiLoading) global.UiLoading.beforeCommand(txt) } catch (eUL) {}
    try {
      var pl = mc.player
      if (!pl) return false
      var conn = pl.connection
      if (conn && typeof conn.sendCommand === 'function') { conn.sendCommand(txt); return true }
      if (conn && typeof conn.sendUnsignedCommand === 'function') { conn.sendUnsignedCommand(txt); return true }
    } catch (e) {
      logOnce('cmd:' + txt, '명령 전송 실패(' + txt + '): ' + e)
    }
    return false
  }

  function openOptions() {
    try {
      var OptCls = Java.loadClass('net.minecraft.client.gui.screens.options.OptionsScreen')
      var parent = null
      try { parent = mc.screen } catch (e1) { parent = null }
      var scr = new OptCls(parent, mc.options)
      mc.setScreen(scr)
      return true
    } catch (e) {
      logOnce('options', '설정 화면을 열지 못했습니다: ' + e)
    }
    return false
  }

  function openChat() {
    if (!McChatScreen) { showNotice('채팅 화면을 열 수 없어요'); return false }
    try {
      mc.setScreen(new McChatScreen(''))
      return true
    } catch (e) {
      logOnce('chat', '채팅 화면을 열지 못했습니다: ' + e)
      showNotice('채팅 화면을 열 수 없어요')
      return false
    }
  }

  // 사운드 설정 — RaksAudio_Client_v1.js 가 노출한 global.RaksAudio.cli.open(parent) 을 부른다.
  //   부모 화면(이 ESC 메뉴)을 넘겨서, 믹서를 닫으면(ESC·X·닫기) 다시 이 메뉴로 돌아온다.
  //   아직 로드되지 않았거나 없으면 안내만 (새 명령어·키 없음).
  function openSoundMixer() {
    var ra = null
    try { ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null } catch (e0) { ra = null }
    if (!ra || !ra.cli || typeof ra.cli.open !== 'function') {
      showNotice('사운드 설정을 지금은 열 수 없어요 — 잠시 후 다시 시도해 주세요')
      return false
    }
    var ok = false
    try { ok = !!ra.cli.open(screenRef) } catch (e1) { logOnce('soundMixer', e1); ok = false }
    if (!ok) { showNotice('사운드 설정을 열지 못했어요'); return false }
    return true
  }

  // HUD 편집 — 옆 작업(HudEdit_Client_v1.js)이 노출한 global.HudEdit.open() 을 부른다.
  //   아직 로드되지 않았거나 없으면 안내 메시지만 (새 명령어·키 없음).
  function openHudEdit() {
    var he = null
    try { he = (typeof global !== 'undefined' && global) ? global.HudEdit : null } catch (e0) { he = null }
    if (!he || typeof he.open !== 'function') {
      showNotice('HUD 편집을 아직 쓸 수 없어요 — 잠시 후 다시 시도해 주세요')
      return false
    }
    var ok = false
    try { ok = !!he.open() } catch (e1) { logOnce('hudEdit', e1); ok = false }
    if (!ok) { showNotice('HUD 편집을 열지 못했어요'); return false }
    try { if (mc.screen === screenRef) closeToGame() } catch (e2) {}
    return true
  }

  function quitToTitle() {
    try {
      var TitleCls = Java.loadClass('net.minecraft.client.gui.screens.TitleScreen')
      var title = new TitleCls()
      mc.disconnect(title)
      return true
    } catch (e1) {
      logOnce('disconnect', 'disconnect 실패 → 소켓 종료로 폴백: ' + e1)
    }
    try {
      var pl = mc.player
      if (pl) {
        var TextCls = Java.loadClass('net.minecraft.network.chat.Component')
        pl.connection.getConnection().disconnect(TextCls.translatable('menu.disconnect'))
        return true
      }
    } catch (e2) {}
    return false
  }

  function toggleHideGui() {
    try {
      mc.options.hideGui = !mc.options.hideGui
      return true
    } catch (e) { return false }
  }

  function showNotice(msg) {
    noticeText = String(msg || '')
    noticeUntil = Date.now() + 2600
  }

  // 클라이언트 훅 6종 (실패하면 fallback 명령 / 안내)
  function runHook(item) {
    var a = String(item.arg || '')
    var done = false
    try {
      if (a === 'stats' || a === 'skill' || a === 'codex') {
        var mcore = (typeof global !== 'undefined' && global) ? global.MenuCore : null
        if (mcore && mcore.cli && typeof mcore.cli.openTab === 'function') done = !!mcore.cli.openTab(a)
      } else if (a === 'fishsell') {
        var fc = (typeof global !== 'undefined' && global) ? global.FishingCore : null
        if (fc && fc.cli && typeof fc.cli.openSell === 'function') done = !!fc.cli.openSell()
      } else if (a === 'voice') {
        var vg = (typeof global !== 'undefined' && global) ? global.VoiceGroupShared : null
        if (vg && vg.cli && typeof vg.cli.requestOpen === 'function') { vg.cli.requestOpen(); done = true }
      } else if (a === 'map') {
        var rw = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
        if (rw && rw.cli && typeof rw.cli.open === 'function') done = !!rw.cli.open()
      } else if (a === 'rules') {
        var mc2 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
        if (mc2 && mc2.cli && typeof mc2.cli.doCard === 'function') done = !!mc2.cli.doCard('rules')
      }
    } catch (eH) { logOnce('hook:' + a, eH); done = false }
    if (done) {
      // 훅이 화면을 못 바꿨으면(드물게) 우리 창을 닫아 둔다
      try { if (mc.screen === screenRef) closeToGame() } catch (eC) {}
      return true
    }
    if (item.fallback) return runMenuCommand(item.fallback)
    showNotice(item.label + ' 화면을 지금은 열 수 없어요')
    return false
  }

  function openItem(tid) {
    var item = itemById(tid)
    if (!item) return false
    playClick()
    if (item.kind === 'cmd') return runMenuCommand(item.arg)
    return runHook(item)
  }

  // ── 검색 ──
  function focusBox() {
    if (!searchBox || !screenRef) return
    try { screenRef.setFocused(searchBox) } catch (e1) {}
    try { searchBox.setFocused(true) } catch (e2) {}
  }
  function blurBox() {
    if (!searchBox) return
    try { searchBox.setFocused(false) } catch (e1) {}
    if (screenRef) { try { screenRef.setFocused(null) } catch (e2) {} }
  }
  function openSearch() {
    searchOpen = true
    searchText = ''
    if (searchBox) { try { searchBox.setValue('') } catch (e0) {} }
    focusBox()
  }
  function closeSearch() {
    searchOpen = false
    searchText = ''
    if (searchBox) { try { searchBox.setValue('') } catch (e0) {} }
    blurBox()
  }
  function clearSearchBox() {
    searchText = ''
    if (searchBox) { try { searchBox.setValue('') } catch (e0) {} }
    focusBox()
    playClick()
  }
  function toggleSearch() {
    if (searchOpen) closeSearch()
    else openSearch()
  }

  function toggleSize() {
    prefs.iconSize = (prefs.iconSize === 'large') ? 'normal' : 'large'
    page = 0
    savePrefs()
  }
  function pageStep(d) {
    page = page + Number(d)
    clampPage()
  }

  // ── 순서 편집 ──
  function enterEdit() {
    editMode = true
    if (searchOpen) closeSearch()
    dragId = ''
    dragOver = -1
    page = 0
  }
  function exitEdit() {
    dragId = ''
    dragOver = -1
    press = null
    editMode = false
  }
  function startDrag(tid, vx, vy) {
    dragId = tid
    dragVx = vx
    dragVy = vy
    if (press) press.dragging = true
    clampDragOver()
  }
  function clampDragOver() {
    var ids = displayIds()
    var idx = ids.indexOf(dragId)
    if (idx >= 0) dragOver = idx
  }
  function dragMove(vx, vy) {
    dragVx = vx
    dragVy = vy
    var col = Math.round((vx - G.cols[0]) / 260)
    var row = Math.round((vy - G.tops[0]) / 162)
    if (col < 0) col = 0
    if (col > 4) col = 4
    if (row < 0) row = 0
    if (row > 3) row = 3
    dragOver = row * 5 + col
  }
  function moveDisplayItem(id, toIdx) {
    var sp = displaySplit()
    var pi = sp.pinned.indexOf(id)
    var ri = sp.rest.indexOf(id)
    if (pi >= 0) sp.pinned.splice(pi, 1)
    else if (ri >= 0) sp.rest.splice(ri, 1)
    else return false
    var pinN = sp.pinned.length
    var total = pinN + sp.rest.length
    if (toIdx < 0) toIdx = 0
    if (toIdx > total) toIdx = total
    if (toIdx <= pinN) {
      sp.pinned.splice(toIdx, 0, id)
    } else {
      var rIdx = toIdx - pinN
      if (rIdx > sp.rest.length) rIdx = sp.rest.length
      sp.rest.splice(rIdx, 0, id)
    }
    prefs.pinned = sp.pinned
    prefs.order = sp.pinned.concat(sp.rest)
    savePrefs()
    return true
  }
  function togglePin(id) {
    var sp = displaySplit()
    var pi = sp.pinned.indexOf(id)
    var ri = sp.rest.indexOf(id)
    if (pi >= 0) {
      sp.pinned.splice(pi, 1)
      sp.rest.splice(0, 0, id)
    } else if (ri >= 0) {
      sp.rest.splice(ri, 1)
      sp.pinned.splice(0, 0, id)
    } else return false
    prefs.pinned = sp.pinned
    prefs.order = sp.pinned.concat(sp.rest)
    savePrefs()
    return true
  }
  function resetOrder() {
    prefs.order = defaultOrder()
    prefs.pinned = ['profile']
    savePrefs()
  }

  // ── 버튼 동작 (id 하나로 모두 여기로 온다) ──
  function activate(id) {
    var key = String(id || '')
    if (!key) return false
    if (confirmOpen) {
      if (key === 'confirm:ok') { playClick(); confirmOpen = false; quitToTitle(); return true }
      if (key === 'confirm:cancel') { playClick(); confirmOpen = false; return true }
      return true
    }
    if (key === 'q:resume') { playClick(); closeToGame(); return true }
    if (key === 'q:settings') { playClick(); openOptions(); return true }
    if (key === 'q:sound') { playClick(); return openSoundMixer() }
    if (key === 'q:hud') { playClick(); return openHudEdit() }
    if (key === 'q:mail') { playClick(); return runMenuCommand('우편함') }
    if (key === 'q:chat') { playClick(); return openChat() }
    if (key === 'q:quit') { playClick(); confirmOpen = true; return true }
    if (key === 'search') { playClick(); toggleSearch(); return true }
    if (key === 'size') { playClick(); toggleSize(); return true }
    if (key === 'close') { playClick(); closeToGame(); return true }
    if (key === 'page:prev') { playClick(); pageStep(-1); return true }
    if (key === 'page:next') { playClick(); pageStep(1); return true }
    if (key === 's:bar') { focusBox(); return true }
    if (key === 's:clear') { clearSearchBox(); return true }
    if (key === 'edit:reset') { playClick(); resetOrder(); return true }
    if (key === 'edit:done') { playClick(); exitEdit(); return true }
    if (key.indexOf('edit:pin:') === 0) { playClick(); return togglePin(key.substring(9)) }
    if (key.indexOf('tile:') === 0) return openItem(key.substring(5))
    return false
  }

  // ── 누름 · 놓음 (길게 누르기 · 드래그 · 클릭) ──
  function onPress(vx, vy, button) {
    var id = idAt(vx, vy)
    if (!id) {
      if (confirmOpen) { confirmOpen = false; return true }
      return false
    }
    if (id === 's:bar') { focusBox(); return true }
    if (id === 's:clear') { clearSearchBox(); return true }
    if (id.indexOf('edit:pin:') === 0) {
      if (button !== 0) return false
      togglePin(id.substring(9))
      playClick()
      return true
    }
    if (id.indexOf('tile:') === 0) {
      if (button !== 0) return false
      var tid = id.substring(5)
      if (editMode) {
        press = { id: id, tileId: tid, t0: Date.now(), x: vx, y: vy, longFired: true, dragging: true }
        startDrag(tid, vx, vy)
        return true
      }
      press = { id: id, tileId: tid, t0: Date.now(), x: vx, y: vy, longFired: false, dragging: false }
      blurBox()
      return true
    }
    if (button !== 0) return false
    activate(id)
    return true
  }

  function releasePress(vx, vy, button) {
    if (!press) return false
    var p = press
    press = null
    if (Number(button) !== 0) return true
    if (!p.tileId) return true
    if (editMode) {
      if (dragId) {
        var from = displayIds().indexOf(dragId)
        var to = dragOver
        var idDragged = dragId
        dragId = ''
        dragOver = -1
        if (from >= 0 && to >= 0 && to !== from) {
          moveDisplayItem(idDragged, to)
          playClick()
        }
      }
      return true
    }
    if (p.longFired) return true
    var idNow = idAt(vx, vy)
    if (idNow === p.id) openItem(p.tileId)
    return true
  }

  function updatePress() {
    if (!press) return
    if (editMode) return
    if (press.tileId && !press.longFired && Date.now() - press.t0 >= LONG_MS) {
      press.longFired = true
      enterEdit()
      startDrag(press.tileId, press.x, press.y)
    }
  }

  // JavaAdapter.mouseReleased 가 안 불리는 경우를 대비 — GLFW 로 버튼이 이미 떼졌는지 본다
  function glfwDown() {
    try {
      if (!GlfwCls) return -1
      var win = mc.getWindow()
      var handle = null
      try { handle = win.getWindow() } catch (e0) { handle = null }
      if (!handle) return -1
      return Number(GlfwCls.glfwGetMouseButton(handle, 0))
    } catch (e1) { return -1 }
  }

  function serverLabel() {
    try {
      if (mc.hasSingleplayerServer && mc.hasSingleplayerServer()) return '싱글 플레이'
    } catch (e0) {}
    return 'RAKS CREATE'
  }
  function pingText() {
    var ms = -1
    try {
      var pl = mc.player
      if (pl) {
        var conn = null
        try { if (typeof mc.getConnection === 'function') conn = mc.getConnection() } catch (e0) { conn = null }
        if (!conn) conn = pl.connection
        if (conn && typeof conn.getPlayerInfo === 'function') {
          var info = conn.getPlayerInfo(pl.getUUID())
          if (info && typeof info.getLatency === 'function') ms = Math.floor(Number(info.getLatency()))
        }
      }
    } catch (e1) { ms = -1 }
    if (!(ms >= 0)) return '-- ms'
    return String(ms) + 'ms'
  }

  // ══════════════════════════════════════════════════════════════
  //  9. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    // 반투명 비네트만 — 배경(블러)은 super$renderBackground 가 이미 그렸다
    vgrad(g, -LZ.ox / LZ.k, -LZ.oy / LZ.k, LZ.vw, LZ.vh, COL.vigTop, COL.vigBot)
  }

  function drawBrandPill(g, font) {
    blitFB(g, 'brand_pill', G.brandX, G.brandY, G.brandW, G.brandH, COL.glassFallback)
    var cy = G.brandY + 24
    txBlit(g, 'dot_white', G.brandX + 20, cy - 6, 12, 12)
    var tx = G.brandX + 40
    var sc = TS(16)
    var label = serverLabel()
    drawTextMid(g, font, label, tx, cy - 0.6, sc, COL.offwhite, false)
    var w1 = textW(font, label, sc)
    var x2 = tx + w1 + 14
    fillRect(g, x2, cy - 8, 1.6, 16, COL.divider)
    drawTextMid(g, font, pingText(), x2 + 12, cy - 0.4, TS(14), COL.muted, false)
  }

  function drawTopControls(g, font) {
    var sHot = hoverId === 'search' || searchOpen
    blitFB(g, sHot ? 'circle_btn_hi' : 'circle_btn', G.searchBtnX - 23, G.searchBtnY - 23, 46, 46, sHot ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_search', G.searchBtnX - 10.5, G.searchBtnY - 10.5, 21, 21)
    var big = prefs.iconSize === 'large'
    blitFB(g, big ? 'size_pill_on' : 'size_pill', G.sizePillX, G.sizePillY, G.sizePillW, G.sizePillH, big ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_size', G.sizePillX + 26 - 9.5, G.sizePillY + 22 - 9.5, 19, 19)
    drawTextMid(g, font, '아이콘 크게', G.sizePillX + 45, G.sizePillY + 21.4, TS(16.5), COL.offwhite, false)
    var cHot = hoverId === 'close'
    blitFB(g, cHot ? 'circle_btn_hi' : 'circle_btn', G.closeBtnX - 23, G.closeBtnY - 23, 46, 46, cHot ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_close', G.closeBtnX - 10, G.closeBtnY - 10, 20, 20)
  }

  function drawSearchBar(g, font) {
    blitFB(g, 'search_bar', G.sbarX, G.sbarY, G.sbarW, G.sbarH, 0xA62A2F37 | 0)
    txBlit(g, 'ic_search', G.sIconX - 12, 69 - 12, 24, 24)
    var sc = TS(21)
    var q = searchText
    if (q) drawTextMid(g, font, q, G.sTextX, G.sCy, sc, COL.offwhite, false)
    var tw = textW(font, q, sc)
    var cx = G.sTextX + tw + 4
    var blink = true
    try { blink = (Math.floor(Date.now() / 520) % 2) === 0 } catch (eB) { blink = true }
    if (blink) fillRect(g, cx, 55, 2, 27, COL.emeraldHi)
    if (q) {
      blitFB(g, 'clear_btn', G.sClearX - 16, G.sClearY - 16, 32, 32, COL.glassFallback)
      txBlit(g, 'ic_close', G.sClearX - 6.5, G.sClearY - 6.5, 13, 13)
    }
  }

  function drawBadge(g, font, cx, cy, r, txt) {
    if (!txt) return
    var k = r / 13
    txBlit(g, 'badge_red', cx - 15 * k, cy - 15 * k, 30 * k, 30 * k)
    drawTextCenter(g, font, String(txt), cx, cy - 0.4, r * 0.13, COL.white, false)
  }

  // 텍스처가 없거나 blit 이 실패하면 같은 자리에 반투명 fill 로라도 그려 버튼이 사라지지 않게 한다
  function blitFB(g, key, x, y, w, h, col) {
    if (!txBlit(g, key, x, y, w, h)) fillRect(g, x, y, w, h, col)
  }
  function blit9FB(g, key, x, y, w, h, inset, col) {
    if (!txBlit9(g, key, x, y, w, h, inset)) fillRect(g, x, y, w, h, col)
  }

  function drawTileContent(g, font, it, cx, icy, iconSize, labelCy, labelEm, bDx, bDy, bR, hot) {
    txBlit(g, it.icon, cx - iconSize / 2, icy - iconSize / 2, iconSize, iconSize)
    var btxt = badgeFor(it.id)
    if (btxt) drawBadge(g, font, cx + bDx, icy + bDy, bR, btxt)
    drawTextCenter(g, font, it.label, cx, labelCy, TS(labelEm), hot ? COL.white : COL.offwhite, true)
  }

  function drawNormalGrid(g, font) {
    var ids = displayIds()
    var i
    for (i = 0; i < ids.length; i++) {
      var it = itemById(ids[i])
      if (!it) continue
      var c = normalCell(i)
      var hot = hoverId === ('tile:' + it.id)
      if (hot) blit9FB(g, 'tile_hover', c.cx - G.tileHw, c.top + G.tileTop, G.tileHw * 2, G.tileH, G.tileInset, COL.cardHover)
      drawTileContent(g, font, it, c.cx, c.top + G.iconDy, G.icon, c.top + G.labelDy, G.labelEm, G.badgeDx, G.badgeDy, G.badgeR, hot)
    }
  }

  function drawLargeGrid(g, font) {
    var ids = largePageIds()
    var i
    for (i = 0; i < ids.length; i++) {
      var it = itemById(ids[i])
      if (!it) continue
      var c = largeCell(i)
      var hot = hoverId === ('tile:' + it.id)
      if (hot) blit9FB(g, 'tile_hover', c.cx - G.lHw, c.icy - G.lTop, G.lHw * 2, G.lH, G.tileInset, COL.cardHover)
      drawTileContent(g, font, it, c.cx, c.icy, G.licon, c.icy + G.llabelDy, G.llabelEm, G.lbadgeDx, G.lbadgeDy, G.lbadgeR, hot)
    }
    var pages = pageCount()
    if (pages > 1) {
      var canPrev = page > 0
      var canNext = page < pages - 1
      txBlit(g, canPrev ? 'page_arrow' : 'page_arrow_dim', G.lArrowLx - 24, G.lArrowY - 24, 48, 48)
      txBlit(g, 'ic_caret_l', G.lArrowLx - 10, G.lArrowY - 10, 20, 20)
      txBlit(g, canNext ? 'page_arrow' : 'page_arrow_dim', G.lArrowRx - 24, G.lArrowY - 24, 48, 48)
      txBlit(g, 'ic_caret_r', G.lArrowRx - 10, G.lArrowY - 10, 20, 20)
      var total = 0
      var j
      for (j = 0; j < pages; j++) {
        total += (j === page ? 28 : 10)
        if (j > 0) total += 6
      }
      var x = 800 - total / 2
      for (j = 0; j < pages; j++) {
        if (j === page) { txBlit(g, 'dot_active', x, G.pdotCy - 3, 28, 6); x += 28 }
        else { txBlit(g, 'dot_idle', x, G.pdotCy - 3, 10, 6); x += 10 }
        if (j < pages - 1) x += 6
      }
    }
  }

  function drawKeycap(g, font, x, cy, w, label) {
    if (!txBlitH3(g, 'keycap', x, cy - 14, w, 28, 14)) fillRect(g, x, cy - 14, w, 28, COL.glassFallback)
    drawTextCenter(g, font, label, x + w / 2, cy - 0.5, TS(13), COL.offwhite, false)
  }

  function drawSearchResults(g, font) {
    var res = searchResults()
    var n = res.length
    var q = searchQuery()
    if (n > 0) drawTextCenter(g, font, '‘' + q + '’ 검색 결과 ' + n + '개', 800, G.sCountCy, TS(18), COL.muted, false)
    else {
      drawTextCenter(g, font, '‘' + q + '’ 검색 결과 없음', 800, G.sCountCy, TS(18), COL.muted, false)
      drawTextCenter(g, font, '다른 검색어를 입력해 보세요', 800, 380, TS(22), COL.offwhite, false)
    }
    var i
    for (i = 0; i < n; i++) {
      var it = res[i]
      var c = searchCell(i, n)
      var hot = hoverId === ('tile:' + it.id)
      if (hot) blit9FB(g, 'tile_hover', c.cx - c.hw, c.boxTop, c.hw * 2, c.boxH, G.tileInset, COL.cardHover)
      drawTileContent(g, font, it, c.cx, c.icy, c.icon, c.labelCy, c.labelEm, c.badgeDx, c.badgeDy, c.badgeR, hot)
    }
    if (n <= 5) {
      fillRect(g, 360, 532, 880, 1.2, COL.softLine)
      drawKeycap(g, font, G.sHintX, G.sHintY, 52, 'ESC')
      drawTextMid(g, font, '검색어 지우고 전체 메뉴로 돌아가기   ·   결과를 클릭해 바로 열기',
        G.sHintX + 52 + 14, G.sHintY - 0.6, TS(16), COL.muted, false)
    }
  }

  function drawEditBar(g, font) {
    blitFB(g, 'edit_bar', G.editBarX, G.editBarY, G.editBarW, G.editBarH, COL.glassFallback)
    txBlit(g, 'ic_edit', 494 - 9.5, 66 - 9.5, 19, 19)
    drawTextMid(g, font, '순서 편집', 514, 65.4, TS(18.5), COL.offwhite, false)
    var resetHot = hoverId === 'edit:reset'
    blitFB(g, resetHot ? 'pill_reset_hi' : 'pill_reset', G.editResetX, G.editResetY, G.editResetW, G.editResetH, resetHot ? COL.glassHiFallback : COL.glassFallback)
    txBlit(g, 'ic_reset', 872 - 8, 66 - 8, 16, 16)
    drawTextMid(g, font, '초기화', 890, 65.4, TS(15.5), COL.offwhite, false)
    var doneHot = hoverId === 'edit:done'
    blitFB(g, doneHot ? 'pill_done_hi' : 'pill_done', G.editDoneX, G.editDoneY, G.editDoneW, G.editDoneH, COL.whiteFallback)
    txBlit(g, 'ic_check_dark', 1020 - 8, 66 - 8, 16, 16)
    drawTextMid(g, font, '완료', 1038, 65.4, TS(15.5), COL.dark, false)
    txBlit(g, 'chip_save', G.saveChipX, G.saveChipY, G.saveChipW, G.saveChipH)
    txBlit(g, 'ic_autosave', 1400 - 8.5, 66 - 8.5, 17, 17)
    drawTextMid(g, font, '자동 저장', 1418, 65.4, TS(15), COL.offwhite, false)
  }

  function drawEditGrid(g, font) {
    var ids = displayIds()
    var fromIdx = dragId ? ids.indexOf(dragId) : -1
    var i
    for (i = 0; i < ids.length; i++) {
      var it = itemById(ids[i])
      if (!it) continue
      var c = normalCell(i)
      var boxX = c.cx - G.tileHw
      var boxY = c.top + G.tileTop
      if (dragId && i === fromIdx) continue
      if (dragId && i === dragOver && dragOver !== fromIdx) {
        blitFB(g, 'tile_drop', boxX, boxY, G.tileHw * 2, G.tileH, 0x0DFFFFFF | 0)
        txBlit(g, 'ic_drop', c.cx - 15, c.top + 39, 30, 30)
        drawTextCenter(g, font, '여기로 이동', c.cx, c.top + 100, TS(15.5), COL.offwhite, false)
        continue
      }
      if (!txBlit(g, 'tile_slot', boxX, boxY, G.tileHw * 2, G.tileH)) fillRect(g, boxX, boxY, 1.5, G.tileH, COL.softLine)
      drawTileContent(g, font, it, c.cx, c.top + G.iconDy, 58, c.top + G.labelDy - 1, 20, G.badgeDx, G.badgeDy, G.badgeR, false)
      var pinned = prefs.pinned.indexOf(it.id) >= 0
      var pinHot = hoverId === ('edit:pin:' + it.id)
      if (pinned) {
        txBlit(g, 'pin_chip', c.cx - 62, c.top + 10, 36, 24)
        txBlit(g, 'ic_pin_hi', c.cx - 44 - 7.5, c.top + 22 - 7.5, 15, 15)
      } else if (pinHot) {
        txBlit(g, 'pin_chip', c.cx - 62, c.top + 10, 36, 24)
        txBlit(g, 'ic_pin', c.cx - 44 - 7.5, c.top + 22 - 7.5, 15, 15)
      } else {
        txBlit(g, 'ic_dots', c.cx + 48 - 8, c.top + 22 - 8, 16, 16)
      }
    }
    if (dragId) {
      var dit = itemById(dragId)
      if (dit) {
        blitFB(g, 'tile_drag', dragVx - 66, dragVy - 64, 132, 128, COL.cardHover)
        drawTileContent(g, font, dit, dragVx, dragVy - 18, 58, dragVy + 42, 20.5, G.badgeDx, G.badgeDy, G.badgeR, true)
        txBlit(g, 'ic_hand', dragVx + 54 - 15, dragVy + 46 - 15, 30, 30)
      }
    }
  }

  function drawQuick(g, font) {
    var i
    for (i = 0; i < QUICK.length; i++) {
      var q = QUICK[i]
      var cx = G.quickX[i]
      var cy = G.quickCy
      var hot = hoverId === ('q:' + q.id)
      blitFB(g, hot ? 'quick_circle_hi' : 'quick_circle', cx - G.quickR, cy - G.quickR, G.quickR * 2, G.quickR * 2, hot ? COL.glassHiFallback : COL.glassFallback)
      txBlit(g, q.icon, cx - G.quickIcon / 2, cy - G.quickIcon / 2, G.quickIcon, G.quickIcon)
      if (q.id === 'mail' && mailUnread() > 0) txBlit(g, 'dot_red', cx + 18.4 - 8, cy - 18.4 - 8, 16, 16)
    }
    if (!confirmOpen && hoverId.indexOf('q:') === 0) {
      var qi = -1
      for (i = 0; i < QUICK.length; i++) if (('q:' + QUICK[i].id) === hoverId) qi = i
      if (qi >= 0) {
        var label = QUICK[qi].label
        var bw = textW(font, label, TS(15)) + 28
        if (bw < 48) bw = 48
        if (!txBlitH3(g, 'tooltip', G.quickX[qi] - bw / 2, 853, bw, 36, 12)) fillRect(g, G.quickX[qi] - bw / 2, 853, bw, 36, 0xE6080A0D | 0)
        drawTextCenter(g, font, label, G.quickX[qi], 871, TS(15), COL.offwhite, false)
      }
    }
  }

  function drawBottomHint(g, font) {
    var ky = G.hintY
    var keyLabel = 'ESC'
    var keyW = 52
    var text = '게임으로 돌아가기   ·   길게 눌러 순서 편집   ·   우측 상단 검색'
    if (editMode) {
      keyLabel = '길게'
      keyW = 56
      text = '드래그해 순서 이동   ·   핀 아이콘으로 상단 고정   ·   변경 즉시 저장'
    } else if (searchOpen) {
      text = '게임으로 돌아가기   ·   검색으로 메뉴를 바로 찾기'
    } else if (prefs.iconSize === 'large') {
      text = '게임으로 돌아가기   ·   아이콘 크게 모드 (4열 · 12개/페이지)'
    }
    drawKeycap(g, font, 56, ky, keyW, keyLabel)
    drawTextMid(g, font, text, 56 + keyW + 14, ky - 0.6, TS(15), COL.muted, false)
  }

  function drawConfirm(g, font) {
    fillRect(g, -LZ.ox / LZ.k, -LZ.oy / LZ.k, LZ.vw, LZ.vh, COL.modalVeil)
    var c = confirmRects()
    blitFB(g, 'confirm_modal', c.cx, c.cy, G.confirmW, G.confirmH, 0xE60D1116 | 0)
    drawTextMid(g, font, '게임을 나갈까요?', c.cx + 28, c.cy + 38, TS(21), COL.white, false)
    var body = '연결을 끊고 타이틀 화면으로 돌아갑니다.'
    try { if (mc.hasSingleplayerServer()) body = '월드를 저장하고 타이틀 화면으로 돌아갑니다.' } catch (eB) {}
    drawTextMid(g, font, body, c.cx + 28, c.cy + 70, TS(16), COL.muted, false)
    var okHot = hoverId === 'confirm:ok'
    var cancelHot = hoverId === 'confirm:cancel'
    blitFB(g, cancelHot ? 'btn_dark_hi' : 'btn_dark', c.cancel.x, c.cancel.y, G.confirmBtnW, G.confirmBtnH, cancelHot ? COL.glassHiFallback : COL.glassFallback)
    drawTextCenter(g, font, '취소', c.cancel.x + G.confirmBtnW / 2, c.cancel.y + G.confirmBtnH / 2, TS(15.5), COL.offwhite, false)
    blitFB(g, okHot ? 'btn_white_hi' : 'btn_white', c.ok.x, c.ok.y, G.confirmBtnW, G.confirmBtnH, COL.whiteFallback)
    drawTextCenter(g, font, '나가기', c.ok.x + G.confirmBtnW / 2, c.ok.y + G.confirmBtnH / 2, TS(15.5), COL.dark, false)
  }

  function drawNotice(g, font) {
    if (!noticeText) return
    if (Date.now() > noticeUntil) { noticeText = ''; return }
    var w = textW(font, noticeText, TS(16)) + 44
    if (w < 120) w = 120
    if (!txBlitH3(g, 'tooltip', 800 - w / 2, 724, w, 40, 14)) fillRect(g, 800 - w / 2, 724, w, 40, 0xE6080A0D | 0)
    drawTextCenter(g, font, noticeText, 800, 744, TS(16), COL.offwhite, false)
  }

  // 같은 예외가 매 프레임 로그를 덮지 않게 한 번만 남긴다
  var reported = {}
  function reportOnce(key, e) {
    var k = String(key || '')
    if (reported[k]) return
    reported[k] = true
    try { console.error(logTag + '[' + k + '] 오류 — 창은 계속 그립니다: ' + e) } catch (eLog) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  10. 화면
  // ══════════════════════════════════════════════════════════════
  function charCodeOf(ch) {
    if (typeof ch === 'number') return ch
    var s = String(ch)
    if (!s) return 0
    return s.charCodeAt(0)
  }

  function buildScreen() {
    confirmOpen = false
    hoverId = ''
    editMode = false
    dragId = ''
    dragOver = -1
    press = null
    page = 0
    searchOpen = false
    searchText = ''
    noticeText = ''
    return new JavaAdapter(McScreen, {
      init() {
        try { this.super$init() } catch (e) {}
        screenRef = this
        searchBox = null
        try {
          if (McEditBox) {
            var b = new McEditBox(this.font, 0, 0, 120, 12, Text.of(''))
            try { b.setMaxLength(24) } catch (e1) {}
            try { b.setBordered(false) } catch (e2) {}
            try { b.setVisible(true) } catch (e3) {}
            searchBox = b
            if (searchOpen) { try { b.setValue(searchText) } catch (e4) {} }
          }
        } catch (eB) { searchBox = null }
        if (searchOpen) focusBox()
      },

      // render 안에서 직접 부른다 (super$renderBackground 는 이 메서드를 덮어써야 생긴다)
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
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k

        // 놓친 mouseReleased 보정 — GLFW 가 "이미 떼어짐"이면 여기서 처리
        if (press && glfwDown() === 0) releasePress(vmx, vmy, 0)

        hoverId = idAt(vmx, vmy)
        try { if (searchBox) searchText = String(searchBox.getValue() || '') } catch (eST) {}
        updatePress()
        clampPage()

        // 배경 블러를 못 그렸으면 반투명 어둠만 깔아 글자가 읽히게 (불투명 검정 아님)
        if (!bgOK) fillRect(g, 0, 0, sw, sh, COL.veil)

        var font = null
        try { font = this.font } catch (eFont) { font = null }
        if (!font) { try { font = mc.font } catch (eFont2) { font = null } }

        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        try {
          drawBackdrop(g)
          drawBrandPill(g, font)
          if (editMode) {
            drawEditBar(g, font)
            drawEditGrid(g, font)
          } else {
            drawTopControls(g, font)
            if (searchOpen) drawSearchBar(g, font)
            if (searchActive()) drawSearchResults(g, font)
            else if (prefs.iconSize === 'large') drawLargeGrid(g, font)
            else drawNormalGrid(g, font)
          }
          drawQuick(g, font)
          drawBottomHint(g, font)
          if (confirmOpen) drawConfirm(g, font)
          drawNotice(g, font)
        } catch (eDraw) {
          reportOnce('draw', eDraw)
        }

        try { g.pose().popPose() } catch (ePop) {}
      },

      // ESC → 게임으로 / 검색 닫기 / 편집 끝내기 / 확인 창 닫기, TAB·F1 → UI 숨기기
      keyPressed(keyCode, scanCode, modifiers) {
        var code = Number(keyCode)
        if (code === 256) {
          if (confirmOpen) { confirmOpen = false; return true }
          if (editMode) { exitEdit(); return true }
          if (searchOpen) { closeSearch(); return true }
          closeToGame()
          return true
        }
        if (code === 258 || code === 290) { toggleHideGui(); return true }
        if (confirmOpen) {
          if (code === 257 || code === 32) { activate('confirm:ok'); return true }
          return true
        }
        if (searchOpen) {
          var handled = false
          try { handled = !!this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { handled = false }
          if (handled) return true
          // EditBox 가 없을 때의 수동 입력 폴백 — 백스페이스
          if (!searchBox && code === 259 && searchText.length > 0) {
            searchText = searchText.substring(0, searchText.length - 1)
            return true
          }
          return false
        }
        try { return !!this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK2) { return false }
      },

      // 바로 타이핑 → 검색이 열리고 첫 글자가 들어간다
      charTyped(ch, modifiers) {
        if (confirmOpen || editMode) return false
        if (!searchOpen) {
          var code0 = charCodeOf(ch)
          if (code0 < 32) return false
          openSearch()
        }
        if (searchBox) {
          try { return !!this.super$charTyped(ch, modifiers) } catch (eC) { return false }
        }
        var code1 = charCodeOf(ch)
        if (code1 >= 32 && searchText.length < 24) searchText = searchText + String.fromCharCode(code1)
        return true
      },

      mouseClicked(mx, my, button) {
        var sw = Number(this.width)
        var sh = Number(this.height)
        var L = layout(sw, sh)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var id = idAt(vx, vy)
        if (!id) {
          if (confirmOpen) { confirmOpen = false; return true }
          return false
        }
        if (!pressGuard(mx, my, id, button)) return true
        return onPress(vx, vy, Number(button))
      },

      mouseReleased(mx, my, button) {
        if (press) {
          var sw2 = Number(this.width)
          var sh2 = Number(this.height)
          var L2 = layout(sw2, sh2)
          var vx2 = (mx - L2.ox) / L2.k
          var vy2 = (my - L2.oy) / L2.k
          return releasePress(vx2, vy2, button)
        }
        try { return this.super$mouseReleased ? !!this.super$mouseReleased(mx, my, button) : false } catch (eR) { return false }
      },

      mouseDragged(mx, my, button, dx, dy) {
        if (press && editMode && dragId) {
          var sw3 = Number(this.width)
          var sh3 = Number(this.height)
          var L3 = layout(sw3, sh3)
          dragMove((mx - L3.ox) / L3.k, (my - L3.oy) / L3.k)
          return true
        }
        try { return this.super$mouseDragged ? !!this.super$mouseDragged(mx, my, button, dx, dy) : false } catch (eD) { return false }
      },

      removed() {
        if (screenRef === this) screenRef = null
        searchBox = null
        press = null
        dragId = ''
        dragOver = -1
        editMode = false
        searchOpen = false
        confirmOpen = false
      },

      isPauseScreen() {
        return true
      }
    }, Text.of('일시 정지'))
  }

  // 같은 클릭을 두 길(JavaAdapter.mouseClicked · ScreenEvent)로 받아도 한 번만 처리
  function pressGuard(mx, my, id, button) {
    var now = Date.now()
    if (id === lastClickId && Number(button) === 0 && now - lastClickAt < 120 && Math.abs(mx - lastClickX) < 2 && Math.abs(my - lastClickY) < 2) return false
    lastClickAt = now
    lastClickX = mx
    lastClickY = my
    lastClickId = id
    return true
  }

  function openMenu() {
    try {
      if (!prefsLoaded) loadPrefs()
      mc.setScreen(buildScreen())
      return true
    } catch (e) {
      logOnce('open', '메뉴를 열지 못했습니다: ' + e)
      return false
    }
  }

  function isPauseScreen(scr) {
    if (!scr) return false
    try { if (McPauseScreen && (scr instanceof McPauseScreen)) return true } catch (e1) {}
    var n = ''
    try { n = String(scr.getClass().getName()) } catch (e2) { n = '' }
    if (!n) { try { n = String(scr) } catch (e3) { n = '' } }
    return n.indexOf('PauseScreen') >= 0
  }

  // ══════════════════════════════════════════════════════════════
  //  11. 이벤트
  // ══════════════════════════════════════════════════════════════
  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, event => {
        try { fn(event) } catch (e) { logOnce('ev:' + label, label + ' 오류: ' + e) }
      })
      return true
    } catch (e) {
      logOnce('evreg:' + label, className + ' 등록 실패: ' + e)
      return false
    }
  }

  // 1) PauseScreen 이 열리려 하면 취소하고 우리 창을 연다
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Opening', 'opening', event => {
    var scr = null
    try { scr = event.getNewScreen() } catch (e0) { return }
    if (!isPauseScreen(scr)) return
    if (!mc || !mc.player) return
    try { event.setCanceled(true) } catch (eC) {}
    pendingOpenUntil = Date.now() + 3000
  })

  // 2) 다음 틱에 우리 창을 연다 (바닐라 화면이 완전히 닫힌 뒤)
  try {
    ClientEvents.tick(event => {
      if (!pendingOpenUntil) return
      if (Date.now() > pendingOpenUntil) { pendingOpenUntil = 0; return }
      if (!mc || !mc.player) { pendingOpenUntil = 0; return }
      var cur = null
      try { cur = mc.screen } catch (e1) { cur = null }
      if (cur) {
        if (isPauseScreen(cur)) { pendingOpenUntil = 0; openMenu(); return }
        closeToGame()
        return
      }
      pendingOpenUntil = 0
      openMenu()
    })
  } catch (eTick) {
    logOnce('tick', 'ClientEvents.tick 등록 실패: ' + eTick)
  }

  // 3) 클릭 보조 경로 — JavaAdapter.mouseClicked 이 안 불리는 경우를 대비한다
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', 'click', event => {
    var cur = null
    try { cur = mc.screen } catch (e1) { return }
    if (!cur) return
    var n = ''
    try { n = String(cur.getTitle()) } catch (e2) { n = '' }
    if (n.indexOf('일시 정지') < 0) return
    var btn = 0
    try { btn = Number(event.getButton()) } catch (e3) { btn = 0 }
    var mx = 0
    var my = 0
    try { mx = Number(event.getMouseX()) } catch (e4) {}
    try { my = Number(event.getMouseY()) } catch (e5) {}
    var sw = 0
    var sh = 0
    try { sw = Number(cur.width) } catch (e6) {}
    try { sh = Number(cur.height) } catch (e7) {}
    if (!sw || !sh) return
    var L = layout(sw, sh)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var id = idAt(vx, vy)
    if (!id) {
      if (confirmOpen) { confirmOpen = false; try { event.setCanceled(true) } catch (e8) {}; return }
      return
    }
    if (btn !== 0) {
      // 우클릭은 쓰지 않는다 (텍스처·버튼 모두 좌클릭)
      return
    }
    if (!pressGuard(mx, my, id, btn)) { try { event.setCanceled(true) } catch (e9) {}; return }
    try { event.setCanceled(true) } catch (e10) {}
    onPress(vx, vy, btn)
  })

  try { loadPrefs() } catch (eInit) { logOnce('initPrefs', eInit) }

  console.info(logTag + 'ESC 메뉴(ESC-A 모노 다크 글래스 런처) 준비 완료 — 텍스처 ' +
    Object.keys(TEX).length + '종 · 메뉴 ' + ITEMS.length + '개 · 퀵 ' + QUICK.length + '개')
})()
