// kubejs/client_scripts/RpgWeapon_Client_v1.js
// ⚔️ RRPG 직업별·레벨별 무기 제한 — 아이템 툴팁 표시 (2026-12-21)
//   필요: startup_scripts/RpgWeapon_Shared_v1.js (분류표 · 필요 레벨 · global.RpgWeapon)
//
// ── 무엇을 보여 주나 ─────────────────────────────────────────────
//   · 직업 전용 무기:  [직업 제한] 전사 전용
//                      [필요 레벨] Lv.15 이상 (RRPG 차원)   /  제한 없음 (Lv.1+)
//   · 공용 기본 검 6종: [공용 무기] 아무 직업이나 사용 가능 · 레벨 제한 없음
//   · 비무기·도구·목록 밖 아이템: 아무 줄도 붙이지 않는다.
//
// ── 툴팁 카드(Tooltip_Client_v1.js)와의 관계 ───────────────────
//   · Tooltip_Client_v1.js 는 ItemTooltipEvent(기본 우선순위)에서 툴팁 줄을 걷어 등급 카드의
//     '그 밖의 정보' 줄로 옮긴다. 이 파일은 그보다 먼저(우선순위 'high') 줄을 붙여서
//     등급 카드가 뜨는 무기는 카드 안에, 그 밖의 무기는 바닐라 툴팁 아래에 그대로 보이게 한다.
//   · 우선순위 등록이 실패하면 기본 등록으로 넘어간다(카드 아이템은 카드 바깥에 보일 수 있다).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(() => {
  var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
  var SK = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!W) {
    console.error('[RPG무기] RpgWeapon_Shared_v1.js 가 없습니다. 무기 툴팁 안내를 표시하지 않습니다.')
    return
  }
  var TAG = '[RPG무기]'
  var SAFE_LOGGED = {}
  function safe(label, fn) {
    try { return fn() } catch (e) {
      var msg = TAG + ' ' + label + ': ' + e
      if (!SAFE_LOGGED[msg]) { SAFE_LOGGED[msg] = true; try { console.error(msg) } catch (e2) {} }
    }
    return undefined
  }

  function textOf(s) {
    var str = String(s === undefined || s === null ? '' : s)
    try { if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') return Text.of(str) } catch (e1) {}
    return str
  }

  // 바닐라 장비 레벨 제한 표(RpgGearStats_Shared) — 있으면 [필요 레벨 Lv.N] 줄은
  // RpgGearStats_Client 가 현재 레벨 색상과 함께 맡는다(중복 줄 방지).
  function gsVanillaReqOf(id) {
    try {
      var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G && typeof G.vanillaWeaponReqLevelOf === 'function') return Number(G.vanillaWeaponReqLevelOf(id)) || 0
    } catch (eG) {}
    return 0
  }

  // 아이템 ID → 툴팁에 붙일 줄 목록 (없으면 빈 배열)
  function tooltipLines(itemId) {
    var id = String(itemId === undefined || itemId === null ? '' : itemId)
    var out = []
    if (!id) return out
    var job = ''
    try { job = W.jobOfItem(id) } catch (e0) { job = '' }
    if (job) {
      var label = ''
      try { label = W.labelOf(job) } catch (e1) { label = '' }
      var req = 1
      try { req = Number(W.reqLevelOf(id)) } catch (e2) { req = 1 }
      if (!isFinite(req) || req < 1) req = 1
      // 스킬 연동 여부 — 이 직업의 액티브 스킬 2종을 한 줄에 함께 보여 준다
      var skillText = ''
      try {
        if (SK && typeof SK.forJob === 'function') {
          var list = SK.forJob(job)
          var names = []
          for (var s = 0; s < list.length; s++) {
            if (list[s] && list[s].name) names.push(String(list[s].name))
          }
          if (names.length) skillText = ' · ' + names.join(' · ')
        }
      } catch (eSkill) { skillText = '' }
      out.push('§c§l[직업 제한] §r§f' + label + ' 전용 §8· §7스킬 연동' + (skillText ? ('§f' + skillText) : ''))
      var gsReq = gsVanillaReqOf(id)
      if (gsReq > 0) {
        // 바닐라 활·석궁·삼지창·철퇴 — [필요 레벨 Lv.N] 줄은 RpgGearStats_Client 가 표시
      } else if (req > 1) {
        out.push('§e§l[필요 레벨] §r§fLv.' + String(Math.floor(req)) + ' 이상 §8(RRPG 차원)')
      } else {
        out.push('§a§l[필요 레벨] §r§f제한 없음 (Lv.1+) §8(RRPG 차원)')
      }
      return out
    }
    var shared = false
    try { shared = !!W.isSharedSword(id) } catch (e3) { shared = false }
    if (shared) {
      if (gsVanillaReqOf(id) > 1) {
        // 바닐라 검 레벨 제한(RRPG 차원)은 RpgGearStats_Client 의 [필요 레벨 Lv.N] 줄이 보여 준다
        out.push('§a§l[공용 무기] §r§7아무 직업이나 사용 가능 · 스킬 연동 없음 §8· RRPG 레벨 제한 있음 §8(RRPG 차원)')
      } else {
        out.push('§a§l[공용 무기] §r§7아무 직업이나 사용 가능 · 레벨 제한 없음 §8· 스킬 연동 없음 §8(RRPG 차원)')
      }
    }
    return out
  }

  function onItemTooltip(event) {
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e1) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e2) { id = '' }
    if (id === 'minecraft:air' || id === 'air') return
    var lines = tooltipLines(id)
    if (!lines.length) return
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e3) { list = null }
    if (!list) return
    for (var i = 0; i < lines.length; i++) {
      try { list.add(textOf(lines[i])) } catch (eAdd) {}
    }
  }

  var handler = function (event) { safe('tooltip', function () { onItemTooltip(event) }) }
  var EVENT = 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent'
  try {
    NativeEvents.onEvent('high', EVENT, handler)
  } catch (eHigh) {
    try {
      NativeEvents.onEvent(EVENT, handler)
    } catch (eNorm) {
      console.error(TAG + ' ItemTooltipEvent 등록 실패: ' + eNorm)
      return
    }
  }
  console.info(TAG + ' 툴팁 준비 완료 — 직업 전용 무기 [직업 제한]·[필요 레벨], 공용 기본 검 [공용 무기]')
})()
