// kubejs/client_scripts/EquipCompare_Client_v1.js
// ⚖️ 장비 자동 비교 — 마우스를 올린 장비와 '같은 부위에 지금 장착 중인 장비'의 스탯 차이를 계산한다 (2026-12-31 · 추가 9번)
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js        (분류·종류·보너스 — global.ForgeShared)
//   kubejs/startup_scripts/RpgGearStats_Shared_v1.js (부위·무기/방어구 RRPG 수치 — global.RpgGearStats)
//   kubejs/client_scripts/Tooltip_Client_v1.js        ([장착 중 비교] 블록을 카드에 그린다 — global.ForgeShared.tooltipDebug)
//   kubejs/client_scripts/EquipCompare_Client_v1.js   ← 이 파일
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   Tooltip_Client_v1.js 의 등급 카드가 [장착 중 비교] 블록을 그릴 때 RpgGearStats.cli.equipCompare(stack) 를 부른다.
//   돌려주는 값: { slot, slotLabel, status, equippedName, rows:[{label, dir, value, prio}] }
//     status = 'compare' — 비교 줄 있음 (상승 ▲ 초록 / 하락 ▼ 빨강, 변화 없는 스탯은 넣지 않는다)
//              'empty'   — 그 부위가 비어 있음 (장착 중 없음 · 올린 장비의 스탯을 ▲ 로 보여 준다)
//              'same'    — 마우스 올린 것이 장착 중인 그 장비와 같은 물건
//              'noDiff'  — 다른 장비지만 비교하는 스탯이 모두 같음
//   비교 부위: MAINHAND(무기) · OFFHAND(방패 등 보조손) · HEAD · CHEST · LEGS · FEET 자동 매칭.
//   비교 스탯: 공격력 · 방어력 · 공격 속도 · 강화(+N) 는 카드에 보이는 수치(rrpgStatsOf)와 같은 출처,
//             최대 체력 · 최대 마나 · 마나 재생 · 치명타 확률/피해 · 쿨타임 감소 · 이동 속도 · 방어 강도 …
//             는 아이템에 실제로 붙은 속성 모디파이어(forEachModifier) 에서 읽는다. 실제로 값이 있는 것만.
//   생활 월드 · RRPG 차원 어느 쪽이든 Tooltip 카드가 보여 주는 값과 같은 기준으로 비교한다.
//
// ── 상점·거래소 연결 (15번 · 2026-12-31) ─────────────────────────
//   상점(Shop_Client_v21.js)·거래소(Exchange_Client_v1.js)는 바닐라 툴팁 대신 자체 텍스트 툴팁을 그린다.
//   두 화면은 RpgGearStats.cli.equipCompareBlock(stack) 을 불러 같은 비교 결과를 [장착 중 비교] 블록으로 붙인다.
//     돌려주는 값: { head:'[장착 중 비교]', right:'무기 · vs 철 검', status, slotLabel, equippedName,
//                    rows:[{ key, label, dir, value, text:'▲ +1' }] } — 비장비·플레이어 없음이면 null
//   비교 계산은 여기 compareInner 하나만 쓰므로 툴팁 카드·상점·거래소가 같은 수치를 보여 준다.
//
// ── Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 새 global 키 만들지 않는다(RpgGearStats.cli 에만 붙인다) ──
(function () {
  var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
  if (!GS || !GS.cli) {
    console.error('[장비비교] RpgGearStats_Shared_v1.js 가 없습니다 — 장비 비교 툴팁을 표시하지 않습니다.')
    return
  }
  var TAG = '[장비비교]'
  var S = (typeof global !== 'undefined' && global) ? global.ForgeShared : null
  var SAFE_LOGGED = {}
  function safe(label, fn) {
    try { return fn() } catch (e) {
      var msg = TAG + ' ' + label + ': ' + e
      if (!SAFE_LOGGED[msg]) { SAFE_LOGGED[msg] = true; try { console.error(msg) } catch (e2) {} }
    }
    return undefined
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  var EquipmentSlotCls = null
  try { EquipmentSlotCls = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eS) { EquipmentSlotCls = null }

  // ── 부위 표 ──────────────────────────────────────────────────────
  //   갑옷 4부위 이름은 모험 상점 RS-A(투구·갑옷·바지·신발)와 같은 표기로 통일한다 (2027-01-01 · 개선 19번).
  //   (기존: 흉갑·각반·부츠 → 상점 상세·필터와 비교 박스 부위명 불일치)
  var ARMOR_SLOTS = ['', 'HEAD', 'CHEST', 'LEGS', 'FEET']
  var SLOT_LABEL = { MAINHAND: '무기', OFFHAND: '보조손', HEAD: '투구', CHEST: '갑옷', LEGS: '바지', FEET: '신발' }
  var SLOT_FIELDS = { MAINHAND: 'mainHandItem', HEAD: 'headArmorItem', CHEST: 'chestArmorItem', LEGS: 'legsArmorItem', FEET: 'feetArmorItem' }
  var SLOT_INV_INDEX = { MAINHAND: -1, OFFHAND: 40, FEET: 36, LEGS: 37, CHEST: 38, HEAD: 39 }
  var MAX_ROWS = 6

  // ── 스탯 표시 이름 · 순서 · 단위 ─────────────────────────────────
  //   카드에 이미 있는 공격력·방어력·공격 속도(attack_damage·attack_speed·armor) 는 따로 읽으므로 여기서는 뺀다.
  var ATTR_LABEL = {
    max_health: '최대 체력', movement_speed: '이동 속도', armor_toughness: '방어 강도',
    knockback_resistance: '넉백 저항', attack_knockback: '공격 넉백', luck: '행운',
    mining_efficiency: '채굴 효율', block_break_speed: '블록 파괴 속도', submerged_mining_speed: '수중 채굴 속도',
    oxygen_bonus: '산소 보너스', water_movement_efficiency: '수중 이동',
    fall_damage_multiplier: '낙하 피해 배율', safe_fall_distance: '안전 낙하 거리',
    step_height: '오르기 높이', jump_strength: '점프 강도', gravity: '중력', scale: '크기',
    entity_interaction_range: '상호작용 거리', block_interaction_range: '블록 상호작용 거리',
    max_mana: '최대 마나', mana_regen: '마나 재생', cooldown_reduction: '쿨타임 감소',
    crit_chance: '치명타 확률', crit_damage: '치명타 피해', spell_power: '주문력',
    cast_time_reduction: '시전 시간 감소', fire_spell_power: '화염 주문력', ice_spell_power: '냉기 주문력',
    lightning_spell_power: '번개 주문력', holy_spell_power: '신성 주문력', blood_spell_power: '혈마법 주문력',
    evocation_spell_power: '환영 주문력', nature_spell_power: '자연 주문력', eldritch_spell_power: '비전 주문력',
    max_absorb: '최대 흡수 체력', burning_time: '화상 지속 시간', sneaking_speed: '잠행 속도',
    explosion_knockback_resistance: '폭발 넉백 저항'
  }
  var ATTR_PRIO = {
    max_health: 4, max_mana: 5, mana_regen: 6, crit_chance: 7, crit_damage: 8, cooldown_reduction: 9,
    movement_speed: 10, spell_power: 12, armor_toughness: 13, knockback_resistance: 14,
    attack_knockback: 15, mining_efficiency: 16, luck: 17
  }
  // 0~1 비율 값(×100 해서 %)로 보여 주는 속성
  var ATTR_PCT = {
    movement_speed: 1, crit_chance: 1, crit_damage: 1, cooldown_reduction: 1, cast_time_reduction: 1,
    spell_power: 1, fire_spell_power: 1, ice_spell_power: 1, lightning_spell_power: 1, holy_spell_power: 1,
    blood_spell_power: 1, evocation_spell_power: 1, nature_spell_power: 1, eldritch_spell_power: 1,
    fall_damage_multiplier: 1, water_movement_efficiency: 1, sneaking_speed: 1
  }
  var SKIP_PATHS = { attack_damage: 1, attack_speed: 1, armor: 1 }

  // ── 작은 도우미 ───────────────────────────────────────────────────
  function has(o, k) { return o && Object.prototype.hasOwnProperty.call(o, k) }
  function roundTo(v, digits) {
    var f = Math.pow(10, digits)
    return Math.round(Number(v) * f) / f
  }
  function trimNum(v) {
    var n = roundTo(v, 2)
    if (!isFinite(n)) return '0'
    if (Math.abs(n) < 0.0000001) n = 0
    return String(n)
  }
  function fmtDelta(d, unit) {
    var v = Number(d) || 0
    var sign = v > 0 ? '+' : (v < 0 ? '-' : '')
    var abs = Math.abs(v)
    if (unit === 'pct') return sign + trimNum(abs * 100) + '%'
    return sign + trimNum(abs)
  }
  function numOrNull(v) {
    var s = String(v === undefined || v === null ? '' : v).trim()
    if (!s) return null
    var n = parseFloat(s)
    return isFinite(n) ? roundTo(n, 2) : null
  }
  function stripColors(s) {
    var out = ''
    var i = 0
    var t = String(s === undefined || s === null ? '' : s)
    while (i < t.length) {
      if (t.charAt(i) === '§') { i += 2; continue }
      out += t.charAt(i)
      i++
    }
    return out
  }
  function compsOfStack(st) {
    var s = ''
    if (!st) return s
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e1) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air' || id === 'undefined' || id === 'null') return ''
    return id
  }
  function hoverNameOf(st) {
    var n = ''
    try { n = String(st.getHoverName().getString()) } catch (e0) { n = '' }
    if (!n) { try { n = String(st.id) } catch (e1) { n = '' } }
    return stripColors(n)
  }

  // ── 현재 RRPG 레벨 · 직업 · 차원 (카드와 같은 기준) ────────────────
  function currentLevel() {
    var lv = 1
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.level !== undefined && st.level !== null) {
          var n = Number(st.level)
          if (isFinite(n) && n >= 1) lv = Math.floor(n)
        }
      }
    } catch (e) {}
    return lv
  }
  function currentJobId() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.job) return String(st.job)
      }
    } catch (e) {}
    return ''
  }
  function isRrpgNow() {
    try {
      if (GS.cli && typeof GS.cli.isRrpg === 'function') return !!GS.cli.isRrpg()
    } catch (e0) {}
    var d = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { d = String(lv.dimension().location()) } catch (e1) { d = '' }
      }
    } catch (e2) { d = '' }
    if (d) return d.indexOf(String(GS.DIM || 'kubejs:rrpg')) >= 0
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st) return !!st.inRrpg
      }
    } catch (e3) {}
    return true
  }

  // ── 부위 판정 ─────────────────────────────────────────────────────
  //   반환: 'MAINHAND' | 'OFFHAND' | 'HEAD' | 'CHEST' | 'LEGS' | 'FEET' | '' (비교 대상 아님)
  function targetSlotOf(id, cat) {
    var slotIdx = 0
    try { slotIdx = Number(GS.armorSlotOf(id)) || 0 } catch (e0) { slotIdx = 0 }
    if (slotIdx >= 1 && slotIdx <= 4) return ARMOR_SLOTS[slotIdx]
    var kind = ''
    try { if (S && typeof S.itemKindOf === 'function') kind = String(S.itemKindOf(id) || '') } catch (e1) { kind = '' }
    if (kind === 'shield') return 'OFFHAND'
    if (cat === 'weapon') return 'MAINHAND'
    if (cat === 'armor' && kind === 'elytra') return 'CHEST'
    return ''
  }

  // 지금 그 부위에 장착 중인 스택 (없으면 null)
  function wornStackOf(slot) {
    if (!mc || !mc.player) return null
    var st = null
    try {
      var es = EquipmentSlotCls ? EquipmentSlotCls[slot] : null
      if (es && typeof mc.player.getItemBySlot === 'function') st = mc.player.getItemBySlot(es)
    } catch (e0) { st = null }
    if (stackId(st)) return st
    try {
      var f = SLOT_FIELDS[slot]
      if (f && mc.player[f]) {
        st = mc.player[f]
        if (stackId(st)) return st
      }
    } catch (e1) {}
    try {
      var inv = mc.player.inventory
      var idx = SLOT_INV_INDEX[slot]
      if (inv && idx >= 0 && typeof inv.getItem === 'function') {
        st = inv.getItem(idx)
        if (stackId(st)) return st
      }
    } catch (e2) {}
    return null
  }

  // ── 아이템에 실제로 붙은 속성 모디파이어 읽기 ─────────────────────
  function attrPathOf(holder) {
    if (holder === null || holder === undefined) return ''
    var s = ''
    try { if (typeof holder.getRegisteredName === 'function') s = String(holder.getRegisteredName()) } catch (e0) { s = '' }
    if (!s || s === 'undefined' || s === 'null' || s.indexOf(' ') >= 0) {
      s = ''
      try {
        if (typeof holder.unwrapKey === 'function') {
          var o = holder.unwrapKey()
          if (o && typeof o.isPresent === 'function' && o.isPresent()) s = String(o.get().location())
        }
      } catch (e1) { s = '' }
    }
    if (!s || s === 'undefined' || s === 'null' || s.indexOf(' ') >= 0) {
      s = ''
      try {
        var v = (typeof holder.value === 'function') ? holder.value() : null
        if (v && typeof v.getDescriptionId === 'function') {
          var d = String(v.getDescriptionId())
          var pre = 'attribute.name.'
          if (d.indexOf(pre) === 0) s = d.substring(pre.length)
        }
      } catch (e2) { s = '' }
    }
    if (!s || s === 'undefined' || s === 'null' || s.indexOf(' ') >= 0) {
      s = ''
      try {
        var raw = String(holder)
        if (raw && raw !== '[object Object]') {
          var m = /([a-z0-9_.-]+:[a-z0-9_.-]+)/.exec(raw)
          if (m) s = m[1]
        }
      } catch (e3) { s = '' }
    }
    if (!s) {
      try {
        var r2 = String(holder)
        if (/^[a-z0-9_]+$/.test(r2)) s = r2
      } catch (e4) { s = '' }
    }
    if (!s) return ''
    // 'minecraft:max_health' · 'max_health' 만 받는다 — '[unregistered]' 같은 값을 속성 이름으로 쓰지 않게
    s = s.toLowerCase()
    if (!/^[a-z0-9_:.-]+$/.test(s)) return ''
    if (s.indexOf(':unregistered') >= 0 || s === 'unregistered') return ''
    var c = s.indexOf(':')
    var path = c >= 0 ? s.substring(c + 1) : s
    if (path.indexOf('generic.') === 0) path = path.substring(8)   // 1.20 표기 방어
    return path
  }

  function extStatsOf(st, slot) {
    var out = {}
    var slotEnum = null
    try { if (EquipmentSlotCls) slotEnum = EquipmentSlotCls[slot] } catch (e0) { slotEnum = null }
    if (!st || !slotEnum || typeof st.forEachModifier !== 'function') return out
    try {
      st.forEachModifier(slotEnum, function (holder, modifier) {
        var path = attrPathOf(holder)
        if (!path || SKIP_PATHS[path]) return
        var amt = 0
        try { amt = (typeof modifier.amount === 'function') ? Number(modifier.amount()) : Number(modifier.amount) } catch (e1) { amt = 0 }
        if (!isFinite(amt) || amt === 0) return
        out[path] = (has(out, path) ? Number(out[path]) : 0) + amt
      })
    } catch (e2) {}
    return out
  }

  // ── 카드에 보이는 수치(공격력·방어력·공격 속도) + 강화 + 기타 속성 ──
  function statsOf(st, slot, id) {
    var out = { atk: null, spd: null, def: null, enh: 0, ext: {} }
    var TD = (typeof global !== 'undefined' && global && global.ForgeShared) ? global.ForgeShared.tooltipDebug : null
    var info = null
    if (TD && typeof TD.infoOf === 'function' && typeof TD.rrpgStatsOf === 'function') {
      try { info = TD.infoOf(st) } catch (e1) { info = null }
    }
    if (info) {
      var rs = null
      try { rs = TD.rrpgStatsOf(info) } catch (e2) { rs = null }
      if (rs) {
        if (rs.hasAttack) out.atk = numOrNull(rs.attack)
        if (rs.hasDefense) out.def = numOrNull(rs.defense)
        if (rs.speedText) out.spd = numOrNull(rs.speedText)
      }
      out.enh = Math.max(0, Math.floor(Number(info.enh) || 0))
    } else {
      // 폴백 — Tooltip 카드가 없을 때도 [공격력]/[방어력] 줄과 custom_data 강화 수치에서 읽는다
      var lines = []
      try { if (GS.cli && typeof GS.cli.tooltipLinesFor === 'function') lines = GS.cli.tooltipLinesFor(st) || [] } catch (eL) { lines = [] }
      var i = 0
      var ln = ''
      var val = ''
      var cut = 0
      for (i = 0; i < lines.length; i++) {
        ln = stripColors(lines[i]).trim()
        if (ln.indexOf('[공격력]') === 0) {
          val = ln.substring(ln.indexOf(']') + 1).trim()
          cut = val.indexOf(' · ')
          if (cut >= 0) val = val.substring(0, cut).trim()
          out.atk = numOrNull(val)
        } else if (ln.indexOf('[방어력]') === 0) {
          val = ln.substring(ln.indexOf(']') + 1).trim()
          cut = val.indexOf(' · ')
          if (cut >= 0) val = val.substring(0, cut).trim()
          out.def = numOrNull(val)
        }
      }
      var txt = compsOfStack(st)
      var mE = /fsys_enh:(-?\d+)/.exec(txt)
      if (mE) out.enh = Math.max(0, parseInt(mE[1], 10) || 0)
    }
    out.ext = extStatsOf(st, slot)
    return out
  }

  // ── 비교 줄 만들기 ───────────────────────────────────────────────
  function extPrio(path) { return has(ATTR_PRIO, path) ? ATTR_PRIO[path] : 30 }
  function extLabel(path) { return has(ATTR_LABEL, path) ? ATTR_LABEL[path] : path }
  function extUnit(path) { return has(ATTR_PCT, path) ? 'pct' : 'flat' }

  function makeRow(key, label, d, unit, prio) {
    return { key: key, label: label, dir: d > 0 ? 1 : -1, value: fmtDelta(d, unit), prio: prio }
  }
  function pushDelta(rows, key, label, a, b, unit, prio) {
    if (a === null || a === undefined || b === null || b === undefined) return
    var d = Number(a) - Number(b)
    if (!isFinite(d)) return
    if (Math.abs(d) < (unit === 'pct' ? 0.0005 : 0.005)) return
    rows.push(makeRow(key, label, d, unit, prio))
  }
  function extKeysOf(a, b) {
    var keys = []
    var k = ''
    for (k in a) if (has(a, k) && keys.indexOf(k) < 0) keys.push(k)
    for (k in b) if (has(b, k) && keys.indexOf(k) < 0) keys.push(k)
    keys.sort(function (x, y) {
      var px = extPrio(x)
      var py = extPrio(y)
      if (px !== py) return px - py
      return x < y ? -1 : (x > y ? 1 : 0)
    })
    return keys
  }
  function extValueOf(o, k) { return has(o, k) ? Number(o[k]) : 0 }

  function diffRows(a, b) {
    var rows = []
    pushDelta(rows, 'atk', '공격력', a.atk, b.atk, 'flat', 1)
    pushDelta(rows, 'def', '방어력', a.def, b.def, 'flat', 2)
    pushDelta(rows, 'spd', '공격 속도', a.spd, b.spd, 'flat', 3)
    var keys = extKeysOf(a.ext, b.ext)
    var i = 0
    var k = ''
    for (i = 0; i < keys.length; i++) {
      k = keys[i]
      pushDelta(rows, 'x:' + k, extLabel(k), extValueOf(a.ext, k), extValueOf(b.ext, k), extUnit(k), extPrio(k) + 20)
    }
    // 강화 수치(+N) — 단계 차이를 ▲/▼ 로
    if (a.enh !== b.enh) rows.push(makeRow('enh', '강화', a.enh - b.enh, 'flat', 45))
    return rows
  }

  function gainRows(a) {
    var rows = []
    if (a.atk !== null && Math.abs(a.atk) > 0.005) rows.push(makeRow('atk', '공격력', a.atk, 'flat', 1))
    if (a.def !== null && Math.abs(a.def) > 0.005) rows.push(makeRow('def', '방어력', a.def, 'flat', 2))
    if (a.spd !== null && Math.abs(a.spd) > 0.005) rows.push(makeRow('spd', '공격 속도', a.spd, 'flat', 3))
    var keys = extKeysOf(a.ext, {})
    var i = 0
    var k = ''
    for (i = 0; i < keys.length; i++) {
      k = keys[i]
      var v = extValueOf(a.ext, k)
      if (Math.abs(v) < (extUnit(k) === 'pct' ? 0.0005 : 0.005)) continue
      rows.push(makeRow('x:' + k, extLabel(k), v, extUnit(k), extPrio(k) + 20))
    }
    return rows
  }

  // ── 마지막 결과 캐시 (호버 중 매 프레임 계산하지 않게) ────────────
  var LAST = { key: '', val: null }

  function buildCompare(st, id, cat, slot, eq, eqId, hoverComps, eqComps) {
    var a = statsOf(st, slot, id)
    var out = {
      slot: slot, slotLabel: has(SLOT_LABEL, slot) ? SLOT_LABEL[slot] : '',
      status: 'compare', equippedName: '', rows: []
    }
    if (!eqId) {
      out.status = 'empty'
      out.rows = gainRows(a)
      if (out.rows.length > MAX_ROWS) out.rows = out.rows.slice(0, MAX_ROWS)
      return out
    }
    var b = statsOf(eq, slot, eqId)
    out.equippedName = (b.enh > 0 ? ('+' + b.enh + ' ') : '') + hoverNameOf(eq)
    if (eqId === id && eqComps === hoverComps) {
      out.status = 'same'
      return out
    }
    var rows = diffRows(a, b)
    if (!rows.length) { out.status = 'noDiff'; return out }
    if (rows.length > MAX_ROWS) rows = rows.slice(0, MAX_ROWS)
    out.rows = rows
    return out
  }

  function compareInner(st) {
    var id = stackId(st)
    if (!id) return null
    if (!mc || !mc.player) return null
    if (!S || typeof S.categoryOf !== 'function') return null
    var cat = ''
    try { cat = String(S.categoryOf(id) || '') } catch (eC) { cat = '' }
    if (cat !== 'weapon' && cat !== 'armor') return null   // 도구·블록·음식 등은 비교하지 않는다
    var slot = targetSlotOf(id, cat)
    if (!slot) return null
    var eq = wornStackOf(slot)
    var eqId = stackId(eq)
    var hoverComps = compsOfStack(st)
    var eqComps = eqId ? compsOfStack(eq) : ''
    var key = id + '|' + hoverComps + '|' + slot + '|' + eqId + '|' + eqComps + '|' +
      currentLevel() + '|' + currentJobId() + '|' + (isRrpgNow() ? 'r' : 'l')
    if (LAST.key === key) return LAST.val
    var out = buildCompare(st, id, cat, slot, eq, eqId, hoverComps, eqComps)
    LAST.key = key
    LAST.val = out
    return out
  }

  // ── 상점·거래소용 비교 블록 (15번) ────────────────────────────────
  //   Tooltip_Client_v1.js compareBlockOf 와 같은 문구·같은 rows 를 돌려준다.
  //   화면(상점·거래소)이 자기 툴팁 색으로 그리기만 하면 된다 — 비교 계산은 다시 만들지 않는다.
  function blockInner(st) {
    var c = compareInner(st)
    if (!c) return null
    var stt = String(c.status || '')
    var sl = String(c.slotLabel || '')
    var right = ''
    if (stt === 'same') right = sl + ' · 장착 중인 장비와 동일'
    else if (stt === 'empty') right = sl + ' · 장착 중 없음'
    else if (stt === 'noDiff') right = sl + ' · 변화 없음'
    else right = sl + ' · vs ' + String(c.equippedName || '')
    var rows = []
    var src = c.rows || []
    var i = 0
    for (i = 0; i < src.length; i++) {
      var dir = src[i].dir > 0 ? 1 : -1
      var val = String(src[i].value)
      rows.push({
        key: (src[i].key === undefined || src[i].key === null) ? '' : String(src[i].key),
        label: String(src[i].label),
        dir: dir,
        value: val,
        text: (dir > 0 ? '▲ ' : '▼ ') + val
      })
    }
    return {
      head: '[장착 중 비교]', right: right, status: stt, slotLabel: sl,
      equippedName: String(c.equippedName || ''), rows: rows
    }
  }

  // RpgGearStats.cli — 기존 객체에만 붙인다 (새 global 키 없음)
  try {
    GS.cli.equipCompare = function (stack) { return safe('equipCompare', function () { return compareInner(stack) }) }
    GS.cli.equipCompareBlock = function (stack) { return safe('equipCompareBlock', function () { return blockInner(stack) }) }
    GS.cli.equipCompareDebug = {
      targetSlotOf: targetSlotOf,
      wornStackOf: wornStackOf,
      statsOf: statsOf,
      extStatsOf: extStatsOf,
      diffRows: diffRows,
      gainRows: gainRows,
      fmtDelta: fmtDelta,
      attrPathOf: attrPathOf,
      blockOf: blockInner
    }
  } catch (eExp) {}

  console.info('[장비비교] 클라 준비 완료 — 장착 중인 같은 부위 장비와 스탯 증감 비교')
})()
