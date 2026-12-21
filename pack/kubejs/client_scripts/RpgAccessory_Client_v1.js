// kubejs/client_scripts/RpgAccessory_Client_v1.js
// 💍 RRPG 장신구 클라이언트 — 아이템 툴팁에 장착 상태·현재 합계 스탯을 덧붙인다 (추가 6 · 2026-12-22)
//   필요: startup_scripts/RpgAccessory_Shared_v1.js (장신구 표 · 합산 · 문구)
//
//   · 아이템 이름/스탯/설명 줄은 RpgAccessory_Shared_v1.js 의 item.tooltip 이 이미 보여 준다.
//     이 파일은 그 아래에
//         [장착] 반지 칸 · 현재 장착 중 / 미장착
//         현재 장착 합계: 공격력 +5 · 최대 체력 +30 …
//     을 붙여 준다 (Tooltip_Client 카드 뒤에 남도록 우선순위 low).
//   · 장착 목록은 클라이언트의 CuriosApi.getCuriosInventory(플레이어) 로 읽는다 —
//     Life_Client_v19.js 장신구 패널과 같은 경로. 모드/플레이어가 없으면 안내 줄만 붙인다.
//   · 새 단축키·화면 없음.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var A = (typeof global !== 'undefined' && global) ? global.RpgAccessory : null
  if (!A) {
    console.error('[RPG장신구] RpgAccessory_Shared_v1.js 가 없습니다. 장신구 툴팁 안내를 표시하지 않습니다.')
    return
  }
  var TAG = '[RPG장신구]'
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

  var CuriosApiCls = null
  try { CuriosApiCls = Java.loadClass('top.theillusivec4.curios.api.CuriosApi') } catch (e0) { CuriosApiCls = null }
  var mc = null
  try {
    var McCls = Java.loadClass('net.minecraft.client.Minecraft')
    if (McCls && typeof McCls.getInstance === 'function') mc = McCls.getInstance()
  } catch (e1) { mc = null }

  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
  }

  // 클라이언트 플레이어의 Curios 장착 장신구 id 목록
  function equippedIds() {
    var out = []
    if (!CuriosApiCls || !mc) return out
    var pl = null
    try { pl = mc.player } catch (e0) { pl = null }
    if (!pl) return out
    try {
      var opt = CuriosApiCls.getCuriosInventory(pl)
      var handler = null
      if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) handler = opt.get()
      else if (opt && typeof opt.orElse === 'function') handler = opt.orElse(null)
      if (!handler) return out
      var equipped = null
      if (typeof handler.getEquippedCurios === 'function') equipped = handler.getEquippedCurios()
      if (!equipped) return out
      var slots = Math.floor(Number(equipped.getSlots()))
      var i
      for (i = 0; i < slots; i++) {
        var id = stackId(equipped.getStackInSlot(i))
        if (id && A.itemOf(id)) out.push(id)
      }
    } catch (e1) {}
    return out
  }

  function tooltipLines(itemId) {
    var it = A.itemOf(itemId)
    if (!it) return []
    var out = []
    var ids = equippedIds()
    var worn = ids.indexOf(it.id) >= 0
    out.push('§8[장착] ' + A.slotLabel(it.slot) + ' 칸 · ' + (worn ? '§a현재 장착 중' : '§7미장착') +
      ' §8(인벤토리 오른쪽 장신구 패널)')
    if (ids.length) {
      var totals = A.totalsFrom(ids)
      var lines = A.totalsLines(totals)
      if (lines.length) out.push('§7현재 장착 합계: §f' + lines.join(' §8· §f'))
    }
    out.push('§8스탯은 RRPG 차원에서만 적용됩니다.')
    return out
  }

  function onItemTooltip(event) {
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e1) {}
    var id = stackId(st)
    if (!id || id === 'minecraft:air' || id === 'air') return
    if (!A.itemOf(id)) return
    var lines = tooltipLines(id)
    if (!lines.length) return
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e2) { list = null }
    if (!list) return
    var i
    for (i = 0; i < lines.length; i++) {
      try { list.add(textOf(lines[i])) } catch (eAdd) {}
    }
  }

  var handler = function (event) { safe('tooltip', function () { onItemTooltip(event) }) }
  var EVENT = 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent'
  try {
    NativeEvents.onEvent('low', EVENT, handler)
  } catch (eLow) {
    try {
      NativeEvents.onEvent(EVENT, handler)
    } catch (eNorm) {
      console.error(TAG + ' ItemTooltipEvent 등록 실패: ' + eNorm)
      return
    }
  }
  console.info(TAG + ' 클라 v1 준비 완료 — 장신구 툴팁에 장착 상태 · 현재 합계 스탯 표시')
})()
