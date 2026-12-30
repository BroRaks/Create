// kubejs/client_scripts/RpgDamageNum_Client_v1.js
// 💥 RRPG 플로팅 데미지 숫자 — 클라이언트 렌더 (v5 스킬=물리와 같은 흰색 · 2026-12-31)
//   필요: server_scripts/RpgDamageNum_Server_v1.js (raks:dmg_num)
//         assets/kubejs/textures/gui/dmg_maple_normal.png · back.png · crit.png · heal.png · hurt.png · mana.png
//         assets/kubejs/textures/gui/dmg_maple_burst.png · dmg_maple_burst_skill.png
//         (dmg_maple_skill.png 하늘 아틀라스는 2026-12-31 "하늘색 스킬은 그냥 물리랑똑같이 흰색" 이후 쓰지 않는다)
//   참고: RRPG_NavPing_Client_v1.js 의 검증된 3D→2D 카메라 투영(camBasis · readCamera · FOV)을 같은 식으로 쓴다.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 서버가 보낸 { x, y, z, d, k:'n'|'b'|'c'|'s'|'g'|'p'|'m', s:스킬id, e:대상id, cr:치명타(0/1), ba:백어택(0/1) } 를 받아
//     RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서만, 화면(Screen)·F1 숨김 상태가 아닐 때 그린다.
//   · 2026-12-31 형락님 [4색 규칙] "흰색 일반 · 노랑 백어택 · 보라 치명 · 초록 회복" (+ 파랑 마나회복 · 빨강 본인 피격):
//       · 일반 공격 (n) : 흰색 (dmg_maple_normal) · 1.00배(34px) · 0.85초
//       · 백어택    (b) : 선명한 노랑/골드 (dmg_maple_back) · 1.12배(38px) · 끝에 '!' 강조 · 0.95초
//       · 치명타    (c) : 선명한 보라/바이올렛 (dmg_maple_crit) · 1.40배(47.6px) · '!' ·
//                         보라 스타버스트(dmg_maple_burst) · 톡 튀는 팝인(0.5→1.35→1.0) · 1.0초
//                         스킬 치명타(c + s:스킬id)는 보라 1.30배(44px) + '!' + 밝은 보라 버스트(dmg_maple_burst_skill)
//       · 스킬/마법 (s, 비치명타·비백어택) : 일반(n)과 완전히 똑같이 흰색 (dmg_maple_normal) · 1.00배(34px) · 0.85초
//         (2026-12-31 형락님 "하늘색 스킬은 그냥 물리랑똑같이 흰색" — 아틀라스·크기·표시 시간·모션 모두 일반과 동일. 서버는 k:'s' + s:스킬id 를 그대로 보낸다)
//       · 체력 회복 (g) : 에메랄드 초록 '+' (dmg_maple_heal) · 0.94배(32px) · 0.9초
//       · 마나 회복 (m) : 선명한 파랑/블루 '+' (dmg_maple_mana) · 0.94배(32px) · 0.9초
//       · 본인 피격 (p) : 부드러운 빨강 '-' (dmg_maple_hurt) · 0.96배(32.6px) · 0.8초
//     우선순위: 치명타(보라) > 백어택(노랑) > 일반/스킬(흰색) · 회복/마나/피격은 별도.
//   · 읽기 쉬움 — 모든 아틀라스에 두꺼운 다크 외곽선 + 드롭섀도가 들어 있고, 그 위에 렌더 때
//     숫자 한 겹을 더 어두운 색(0.06,0.05,0.09 · 알파 0.6)으로 (+2, +2.7px) 뒤에 깔아(그림자 패스)
//     밝은 설원·사막·용암 위에서도 또렷하다. 글씨 색(텍스처)은 그대로 두고 알파 페이드만
//     RenderSystem.setShaderColor 로 낮춘다.
//   · 자리 — 서버가 몹 몸통~가슴 높이(키의 0.45~0.65배) · 좌우 0.45~0.95블록 랜덤으로 보내므로
//     머리 위 이름표/체력바와 겹치지 않는다. 회복·본인 피격은 플레이어 몸 높이 0.72배에 뜬다.
//   · 겹침 분산 — 같은 대상을 0.32초 안에 여러 번 때리면 9칸 오프셋(STACK_OFF)을 돌려 가며
//     좌우/위로 흩뿌린다. 전체 포물선 아크 + 가로 흐름 + 자릿수 팝 지연/물결/계단 + 끝 38% 페이드.
//   · 최대 동시 표시 48개. 넘치면 우선순위가 낮은 것부터(일반/스킬 → 회복/피격 → 백어택 → 치명타) 가장 오래된 것을
//     밀어낸다. 광역 사냥에서도 프레임 드랍 없이 상한이 지켜진다.
//   · 최상단 레이어 — 이름표(RpgLevel_Client)·HUD 들도 RenderGuiEvent$Post 의 LOWEST 를 쓴다.
//     KubeJS 는 같은 우선순위 리스너를 스크립트 로드 순서(알파벳)대로 부르므로, 리스너 등록을
//     첫 클라이언트 틱으로 미뤄(TOP_DEFER) 모든 로드-시점 리스너 뒤에 붙인다 → 화면 맨 마지막에 그려진다.
//   · 3인칭(뒤/앞)에서만 THIRD_PERSON_SCALE 0.70배로 줄인다 (1인칭은 기존 크기).
//   · 생활 월드에서는 그리지 않고 차원을 나가면 목록을 비운다. 새 단축키 · 새 아이템 없음.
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
  var ATLAS_NORMAL = { file: 'dmg_maple_normal.png', w: 658, h: 80, rl: null, ok: -1, retryAt: 0 }   // 0 흰색 — 일반 · 스킬(비치명·비백어택)
  var ATLAS_CRIT = { file: 'dmg_maple_crit.png', w: 697, h: 80, rl: null, ok: -1, retryAt: 0 }     // 1 보라 — 치명타(스킬 치명타 포함)
  var ATLAS_HEAL = { file: 'dmg_maple_heal.png', w: 720, h: 80, rl: null, ok: -1, retryAt: 0 }     // 2 초록 +
  var ATLAS_HURT = { file: 'dmg_maple_hurt.png', w: 719, h: 80, rl: null, ok: -1, retryAt: 0 }     // 3 빨강 -
  var ATLAS_BACK = { file: 'dmg_maple_back.png', w: 697, h: 80, rl: null, ok: -1, retryAt: 0 }     // 4 노랑 ! — 백어택
  var ATLAS_MANA = { file: 'dmg_maple_mana.png', w: 720, h: 80, rl: null, ok: -1, retryAt: 0 }     // 5 파랑 +
  //  2026-12-31: 하늘색 스킬 아틀라스(dmg_maple_skill.png) 제거 — 스킬 비치명타는 ATLAS_NORMAL(흰색)을 쓴다
  var ATLASES = [ATLAS_NORMAL, ATLAS_CRIT, ATLAS_HEAL, ATLAS_HURT, ATLAS_BACK, ATLAS_MANA]
  var BURST = { file: 'dmg_maple_burst.png', w: 128, h: 128, rl: null, ok: -1, retryAt: 0 }
  var BURST_SKILL = { file: 'dmg_maple_burst_skill.png', w: 128, h: 128, rl: null, ok: -1, retryAt: 0 }
  var BURSTS = [null, BURST, BURST_SKILL]
  var UV_H = 80              // 아틀라스 글리프 칸 높이(texture px)
  var DIGIT_H = 34           // 일반 숫자 칸 높이 (GUI px · 잉크 ≈ 24px · 1인칭 기준)
  var CRIT_SCALE = 1.40      // 치명타 1.40배 크게
  var SKILL_CRIT_SCALE = 1.30 // 스킬 치명타 (비치명 스킬은 일반과 똑같이 1.00배)
  var BACK_SCALE = 1.12      // 백어택 — 일반보다 살짝 크게
  var HEAL_SCALE = 0.94      // 회복
  var MANA_SCALE = 0.94      // 마나 회복
  var HURT_SCALE = 0.96      // 본인 피격
  var THIRD_PERSON_SCALE = 0.70  // 3인칭 크기 배율
  var GLYPH_DIGITS = {      // 숫자별 [u(아틀라스 x), w(칸 폭), adv(다음 칸까지 전진)] — 5종 아틀라스 공통
    '0': [0, 70, 56], '1': [72, 52, 38], '2': [126, 65, 51], '3': [193, 65, 51], '4': [260, 69, 55],
    '5': [331, 61, 47], '6': [394, 65, 51], '7': [461, 60, 46], '8': [523, 68, 54], '9': [593, 65, 51]
  }
  var GLYPH_BANG = [660, 37, 27]    // '!' — dmg_maple_crit · dmg_maple_back 아틀라스 끝
  var GLYPH_PLUS = [660, 60, 48]    // '+' — dmg_maple_heal 아틀라스 끝
  var GLYPH_MINUS = [660, 59, 47]   // '-' — dmg_maple_hurt 아틀라스 끝
  var DUR = 850              // 일반 · 스킬(비치명·비백어택) 표시 시간(ms)
  var DUR_CRIT = 1000        // 치명타 표시 시간(ms)
  var DUR_BACK = 950         // 백어택 표시 시간(ms)
  var DUR_HEAL = 900         // 회복 표시 시간(ms)
  var DUR_MANA = 900         // 마나 회복 표시 시간(ms)
  var DUR_HURT = 800         // 본인 피격 표시 시간(ms)
  var POP_N_DUR = 130        // 일반 팝인 시간(ms)
  var POP_C_DUR = 200        // 치명타 팝인 시간(ms)
  var POP_N_START = 0.6      // 일반 팝인 시작 배율
  var POP_N_PEAK = 1.12      // 일반 팝인 최대 배율
  var POP_C_START = 0.5      // 치명타 팝인 시작 배율 (톡 튀는 0.5→1.35→1.0)
  var POP_C_PEAK = 1.35      // 치명타 팝인 최대 배율
  var DIGIT_POP_STAGGER = 12 // 자릿수 팝인 지연(ms) — 왼쪽부터 차례로 톡톡
  var WAVE_STAGGER = 24      // 자릿수 물결 지연(ms)
  var WAVE_DUR = 210         // 자릿수 물결 한 번 길이(ms)
  var WAVE_AMP_N = 7         // 일반 · 스킬 자릿수 물결 높이(px)
  var WAVE_AMP_C = 10        // 치명타 자릿수 물결 높이(px)
  var WAVE_AMP_B = 9         // 백어택
  var WAVE_AMP_G = 6         // 회복
  var WAVE_AMP_M = 6         // 마나 회복
  var WAVE_AMP_H = 6         // 본인 피격
  var STEP_N = 2             // 일반 · 스킬 짝/홀 자릿수 계단 높이(px)
  var STEP_C = 3             // 치명타 짝/홀 자릿수 계단 높이(px)
  var STEP_B = 3
  var STEP_G = 2
  var STEP_M = 2
  var STEP_H = 2
  var ARC_N = 28             // 일반 · 스킬 포물선 최고 높이(px)
  var ARC_C = 36             // 치명타 포물선 최고 높이(px)
  var ARC_B = 34             // 백어택
  var ARC_G = 26             // 회복
  var ARC_M = 26             // 마나 회복
  var ARC_H = 22             // 본인 피격
  var DRIFT_N = 14           // 가로 흐름 최대(px) — 일반 · 스킬
  var DRIFT_C = 18
  var DRIFT_B = 18
  var DRIFT_G = 10
  var DRIFT_M = 10
  var DRIFT_H = 10
  var FADE_START = 0.62      // 이 비율부터 페이드아웃 시작
  var BURST_DUR = 190        // 치명타 스타버스트 번쩍임(ms)
  var BURST_START = 0.55     // 스타버스트 시작 배율
  var BURST_PEAK = 1.35      // 스타버스트 최대 배율
  var BURST_SIZE = 126       // 스타버스트 크기 (GUI px, 배율 1 기준)
  var SHADOW_ALPHA = 0.6     // 그림자 패스 알파 배수 (밝은 바탕 대비를 위한 어두운 한 겹)
  var SHADOW_DX = 2          // 그림자 패스 오프셋(px)
  var SHADOW_DY = 2.7
  var BANG_RAISE = 2         // '!' 를 숫자 중심보다 살짝 위로(px)
  var MAX_POPUPS = 48
  var STACK_WINDOW = 320
  var STACK_OFF = [
    [0, 0], [-46, -6], [46, -6], [-80, -14], [80, -14], [0, -30], [-32, -24], [32, -24], [0, -48]
  ]
  var PRIO_NORMAL = 1, PRIO_OTHER = 2, PRIO_BACK = 3, PRIO_CRIT = 4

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
  function parseKind(k) {
    if (k === 'c' || k === 's' || k === 'g' || k === 'p' || k === 'b' || k === 'm') return k
    return 'n'
  }
  function glyphFor(ch) {
    if (ch === '!') return GLYPH_BANG
    if (ch === '+') return GLYPH_PLUS
    if (ch === '-') return GLYPH_MINUS
    return GLYPH_DIGITS[ch] || GLYPH_DIGITS['0']
  }
  function priorityOf(p) { return Number(p && p.prio) || PRIO_NORMAL }
  // 상한을 넘으면 우선순위가 가장 낮은(일반/스킬 → 회복/피격 → 백어택 → 치명타) 것 중 가장 오래된 것을 뺀다
  function pushPopup(p) {
    var i, pr, low, idx
    if (POPUPS.length >= MAX_POPUPS) {
      low = 99
      idx = -1
      for (i = 0; i < POPUPS.length; i++) {
        pr = priorityOf(POPUPS[i])
        if (pr < low) { low = pr; idx = i }
      }
      if (idx >= 0) POPUPS.splice(idx, 1)
      else POPUPS.shift()
    }
    POPUPS.push(p)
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
      var kind = parseKind(dataStr(d, 'k'))
      var skillId = dataStr(d, 's')
      var entId = Math.floor(dataNum(d, 'e', -1))
      var crFlag = dataNum(d, 'cr', 0) >= 0.5
      var baFlag = dataNum(d, 'ba', 0) >= 0.5
      // 구형/변형 패킷 호환: ba:1 이면 백어택으로 올린다 (치명타가 이미 있으면 치명타 우선)
      if (baFlag && (kind === 'n' || kind === 's')) kind = 'b'
      var now = Date.now()
      // 겹침 오프셋 — 같은 대상에 0.32초 안에 또 들어오면 다음 순번
      var skey = entId >= 0 ? ('e' + entId) : (Math.round(x * 2) + '|' + Math.round(z * 2))
      var prevStack = LAST_STACK[skey]
      var n = 0
      if (prevStack && now - prevStack.at < STACK_WINDOW) n = prevStack.n + 1
      LAST_STACK[skey] = { at: now, n: n }
      var off = STACK_OFF[n % STACK_OFF.length]
      var digits = digitTextOf(dmg)
      var text = digits, atkid = 0, baseScale = 1, dur = DUR, arc = ARC_N
      var waveAmp = WAVE_AMP_N, step = STEP_N, drift = DRIFT_N, burstId = 0, prio = PRIO_NORMAL
      var critLike = false
      if (kind === 'g') {
        // 체력 회복 — 에메랄드 초록 '+'
        text = '+' + digits; atkid = 2; baseScale = HEAL_SCALE; dur = DUR_HEAL; arc = ARC_G
        waveAmp = WAVE_AMP_G; step = STEP_G; drift = DRIFT_G; burstId = 0; prio = PRIO_OTHER
      } else if (kind === 'm') {
        // 마나 회복 — 선명한 파랑/블루 '+'
        text = '+' + digits; atkid = 5; baseScale = MANA_SCALE; dur = DUR_MANA; arc = ARC_M
        waveAmp = WAVE_AMP_M; step = STEP_M; drift = DRIFT_M; burstId = 0; prio = PRIO_OTHER
      } else if (kind === 'p') {
        // 본인 피격 — 부드러운 빨강 '-'
        text = '-' + digits; atkid = 3; baseScale = HURT_SCALE; dur = DUR_HURT; arc = ARC_H
        waveAmp = WAVE_AMP_H; step = STEP_H; drift = DRIFT_H; burstId = 0; prio = PRIO_OTHER
      } else if (kind === 'c') {
        // 치명타 — 선명한 보라/바이올렛 + '!' + 보라 스타버스트 (스킬 치명타는 1.30배 · 밝은 보라 버스트)
        atkid = 1
        text = digits + '!'
        if (skillId !== '') {
          baseScale = SKILL_CRIT_SCALE; dur = DUR_CRIT; arc = ARC_C
          waveAmp = WAVE_AMP_C; step = STEP_C; drift = DRIFT_C; burstId = 2
        } else {
          baseScale = CRIT_SCALE; dur = DUR_CRIT; arc = ARC_C
          waveAmp = WAVE_AMP_C; step = STEP_C; drift = DRIFT_C; burstId = 1
        }
        prio = PRIO_CRIT
        critLike = true
      } else if (kind === 'b') {
        // 백어택 — 선명한 노랑/골드 + '!' (스킬이 백어택이어도 노랑)
        text = digits + '!'; atkid = 4; baseScale = BACK_SCALE; dur = DUR_BACK; arc = ARC_B
        waveAmp = WAVE_AMP_B; step = STEP_B; drift = DRIFT_B; burstId = 0; prio = PRIO_BACK
      } else if (kind === 's') {
        // 스킬/마법(비치명타·비백어택) — 2026-12-31 형락님 "하늘색 스킬은 그냥 물리랑똑같이 흰색":
        //   일반(n)과 완전히 같은 흰색 아틀라스(ATLAS_NORMAL) · 1.00배 · 0.85초 · 같은 모션 (아무것도 덮어쓰지 않는다)
        //   cr:1 구형 패킷은 치명타로 처리 (보라 + '!' + 밝은 보라 버스트 · 1.30배)
        if (crFlag) {
          atkid = 1
          text = digits + '!'; baseScale = SKILL_CRIT_SCALE; dur = DUR_CRIT; arc = ARC_C
          waveAmp = WAVE_AMP_C; step = STEP_C; drift = DRIFT_C; burstId = 2; prio = PRIO_CRIT
          critLike = true
        }
      } else {
        // 일반 공격 — 흰색 (스킬 비치명타도 이 기본값 그대로)
        text = digits
      }
      var seed = (entId + 3) * 131 + digits.length * 17 + Math.round(dmg * 10) + (now % 100003)
      pushPopup({
        x: x, y: y, z: z, dmg: Math.round(dmg), digits: digits, text: text, kind: kind, skillId: skillId,
        entId: entId, at: now, dur: dur, atkid: atkid, baseScale: baseScale, critLike: critLike,
        arc: arc, waveAmp: waveAmp, step: step, burstId: burstId, prio: prio,
        offX: off[0], offY: off[1], vx: (hash01(seed) * 2 - 1) * drift
      })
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
  // 시점 배율 — 3인칭(뒤/앞)이면 THIRD_PERSON_SCALE, 1인칭·판정 실패면 1.0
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
  function popCurveOf(age, critLike) {
    var popDur = critLike ? POP_C_DUR : POP_N_DUR
    var s0 = critLike ? POP_C_START : POP_N_START
    var sp = critLike ? POP_C_PEAK : POP_N_PEAK
    var a = Number(age)
    if (!(a > 0)) return s0
    if (a >= popDur) return 1
    var u = a / popDur
    if (u < 0.55) return s0 + (sp - s0) * (1 - Math.pow(1 - u / 0.55, 2))
    return sp + (1 - sp) * (1 - Math.pow(1 - (u - 0.55) / 0.45, 2))
  }
  // 순수 계산 — QA 단위 검사용: 팝업 하나의 시간 상태 (전체 팝업 배율 · 알파 · 포물선 오프셋)
  //   arc 를 넣지 않으면 일반(ARC_N)으로 본다
  function popupState(ageMs, durMs, critLike, vx, arc) {
    var age = Number(ageMs)
    var dur = Number(durMs)
    var out = { t: 0, alpha: 1, scale: 1, pop: 1, dx: 0, dy: 0 }
    if (!(dur > 0) || age < 0) { out.alpha = 0; return out }
    var t = age / dur
    if (t > 1) t = 1
    out.t = t
    out.pop = popCurveOf(age, critLike)
    var arcH = isFinite(Number(arc)) ? Number(arc) : ARC_N
    out.dy = -4 * arcH * t * (1 - t)
    out.dx = (Number(vx) || 0) * t
    var alpha = 1
    if (t > FADE_START) alpha = 1 - (t - FADE_START) / (1 - FADE_START)
    if (alpha < 0) alpha = 0
    if (alpha > 1) alpha = 1
    out.alpha = alpha
    return out
  }
  // 자릿수 i 의 팝 배율 — 자릿수마다 DIGIT_POP_STAGGER 씩 늦게 톡톡 튄다
  function digitPop(i, age, critLike) {
    var a2 = Number(age) - Number(i) * DIGIT_POP_STAGGER
    if (a2 < 0) a2 = 0
    return popCurveOf(a2, critLike)
  }
  // 자릿수 i 의 세로 물결 + 계단 오프셋 (GUI px · 위가 음수)
  function digitWave(i, age, critLike, amp, step) {
    var a = isFinite(Number(amp)) ? Number(amp) : (critLike ? WAVE_AMP_C : WAVE_AMP_N)
    var st = isFinite(Number(step)) ? Number(step) : (critLike ? STEP_C : STEP_N)
    var w = (Number(age) - Number(i) * WAVE_STAGGER) / WAVE_DUR
    var wv = 0
    if (w > 0 && w < 1) wv = -a * Math.sin(Math.PI * w)
    return wv + (((Number(i) & 1) === 1) ? -st : 0)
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
  // 3) 텍스처 blit (알파 페이드 · 그림자 색 = RenderSystem.setShaderColor)
  // ══════════════════════════════════════════════════════════════
  //   NeoForge 1.21.1 RenderGuiEvent$Post 는 앞선 GUI 레이어가 남긴 GL 상태를 물려받아
  //   GL_BLEND 가 꺼져 있을 수 있다 (RpgHud_Client_v1.js 1.5.39 인게임 사고 · 같은 방어).
  //   → blit 전에 enableBlend + defaultBlendFunc + setShaderColor(r,g,b,alpha) 를 명시하고,
  //     끝나면 원래 셰이더 색으로 되돌린다.
  function colorBegin(alpha, tr, tg, tb) {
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
    var r = (tr === undefined || tr === null) ? 1 : Number(tr)
    var g2 = (tg === undefined || tg === null) ? 1 : Number(tg)
    var b = (tb === undefined || tb === null) ? 1 : Number(tb)
    try { RenderSysCls.setShaderColor(r, g2, b, a) } catch (e3) { logOnce('shaderColor', e3) }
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
  function blitTex(g, rl, x, y, w, h, u, v, uw, vh, tw, th, alpha, tr, tg, tb) {
    var a = Number(alpha)
    if (!(a > 0.004)) return false
    if (a > 1) a = 1
    if (!(w > 0) || !(h > 0) || !(uw > 0) || !(vh > 0)) return false
    var x0 = Math.round(x), y0 = Math.round(y)
    var w0 = Math.round(w), h0 = Math.round(h)
    if (!(w0 > 0)) w0 = 1
    if (!(h0 > 0)) h0 = 1
    var prev = colorBegin(a, tr, tg, tb)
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
  // 4) 데미지 숫자 그리기 — 스타일별 아틀라스 · 그림자 패스 · 자릿수 모션
  // ══════════════════════════════════════════════════════════════
  function drawBurst(g, p, cx, cy, age, alpha, vScale) {
    if (!p.burstId) return
    var bs = burstState(age)
    if (!bs.show) return
    var info = BURSTS[p.burstId]
    if (!info) return
    if (!texReady(info)) return
    var rl = rlOf(info)
    if (!rl) return
    var s = BURST_SIZE * bs.scale * (vScale || 1)
    blitTex(g, rl, cx - s / 2, cy - s / 2, s, s, 0, 0, info.w, info.h, info.w, info.h, alpha * bs.alpha)
  }
  // 한 겹 그리기 — 그림자 패스(shadow=true)와 본 글자 패스가 같은 위치 식을 쓴다
  function blitGlyphPass(g, rl, info, p, cx, cy, age, alpha, vScale, shadow) {
    var text = p.text
    var n = text.length
    var i, ch, gl, pop, hi, kk, wi, slotCx, dy
    var baseScale = p.baseScale * (vScale || 1)
    var hNom = DIGIT_H * baseScale
    var k = hNom / UV_H
    var total = 0
    for (i = 0; i < n; i++) {
      gl = glyphFor(text.charAt(i))
      total += (i === n - 1) ? gl[1] : gl[2]
    }
    var xCur = cx - (total * k) / 2
    if (shadow) { xCur += SHADOW_DX; cy += SHADOW_DY }
    var aOut = shadow ? (alpha * SHADOW_ALPHA) : alpha
    for (i = 0; i < n; i++) {
      ch = text.charAt(i)
      gl = glyphFor(ch)
      pop = digitPop(i, age, p.critLike)
      hi = hNom * pop
      kk = hi / UV_H
      wi = gl[1] * kk
      slotCx = xCur + (gl[1] * k) / 2
      dy = digitWave(i, age, p.critLike, p.waveAmp, p.step) * (vScale || 1)
      if (ch === '!') dy -= BANG_RAISE * (vScale || 1)
      if (shadow) blitTex(g, rl, slotCx - wi / 2, cy + dy - hi / 2, wi, hi, gl[0], 0, gl[1], UV_H, info.w, info.h, aOut, 0.06, 0.05, 0.09)
      else blitTex(g, rl, slotCx - wi / 2, cy + dy - hi / 2, wi, hi, gl[0], 0, gl[1], UV_H, info.w, info.h, aOut)
      xCur += gl[2] * k
    }
  }
  function drawNumber(g, p, cx, cy, age, alpha, vScale) {
    if (alpha <= 0.004) return
    var info = ATLASES[p.atkid]
    if (!info) return
    if (!texReady(info)) return
    var rl = rlOf(info)
    if (!rl) return
    // ① 어두운 그림자 한 겹 — 밝은 설원·사막·용암 위에서도 또렷하게
    blitGlyphPass(g, rl, info, p, cx, cy, age, alpha, vScale, true)
    // ② 본 글자 (스타일 색 텍스처 그대로 · 셰이더 알파만 페이드)
    blitGlyphPass(g, rl, info, p, cx, cy, age, alpha, vScale, false)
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
      st = popupState(age, p.dur, p.critLike, p.vx, p.arc)
      if (st.alpha <= 0.01) continue
      v = projectPoint(p.x, p.y, p.z, cam.x, cam.y, cam.z, cam.yaw, cam.pitch, cam.fov, w, h)
      if (!v.visible) continue
      cx = v.x + st.dx + p.offX
      cy = v.y + st.dy + p.offY
      if (p.burstId) drawBurst(g, p, cx, cy, age, st.alpha, vScale)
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

  // ★ 최상단 레이어 — 등록을 첫 클라이언트 틱으로 미룬다 (TOP_DEFER).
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

  console.info(TAG + '클라 v5 준비 완료 (일반·스킬 흰색 / 백어택 노랑+! 1.12배 / 치명타 보라+! 1.40배·보라 버스트 / 회복 초록+ / 마나 파랑+ / 피격 빨강- · 다크 그림자 패스 · 겹침 9칸 · 우선순위 상한 48)')
})()
