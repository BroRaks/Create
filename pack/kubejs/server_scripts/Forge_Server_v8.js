// kubejs/server_scripts/Forge_Server_v8.js
// ⚒ 모루 강화 — 서버 (강화/분해/잠금 + 강화·각인 효과)
//
// 필요 파일 세트 (v8 — 강화와 각인이 분리됐습니다)
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표·재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_v8.js     (이 파일 — 강화 + 효과 + ForgeCore)
//   kubejs/server_scripts/Engrave_Server_v1.js   (마력 각인 적용/해제)
//   kubejs/client_scripts/Forge_Client_v14.js    (강화 화면)
//   kubejs/client_scripts/Engrave_Client_v1.js   (각인 화면)
//   kubejs/assets/kubejs/...                     (재료 아이템 텍스처·모델·한글 이름)
//   ⚠ 구버전은 지워 주세요: Forge_Server_v7.js · Forge_Client_v13.js
//     (같이 있으면 이벤트가 두 번 걸리고, 구버전의 영구 무료 토글이 되살아납니다)
//
// ── v8 (2026-12-14) ──────────────────────────────────────────────
//  1) OP 무료는 "/강화 관리"로 연 관리자 강화창 세션에서만 적용됩니다.
//     · /강화 관리 (인자 없음) / /강화 관리 무료 on → 관리자 강화창 열기(세션 시작, 무료)
//     · /강화 · 모루 우클릭으로 열면 세션 해제 → OP여도 재료·골드 필요
//     · 창 닫힘(forge:close) 패킷을 받으면 세션 해제, 로그아웃 시에도 해제
//     · 예전 영구 무료 토글(persistentData fsys_admin_free)은 더 이상 읽지 않습니다.
//       (접속 시 옛 값도 지웁니다. 클라이언트 패킷 값은 신뢰하지 않고
//        서버 세션 + 권한(>=2)을 둘 다 확인합니다)
//     · 각인 무료는 "/각인 관리"로 연 관리자 각인창 세션에서만 적용됩니다
//       (Engrave_Server 담당, 세션 저장소는 이 파일 ForgeCore). 일반 각인 창
//       (/각인·마법부여대)은 OP여도 재료(마력 결정·경험치)가 필요합니다.
//       강화/각인 세션은 다른 쪽 창을 열면 서로 해제됩니다.
//  2) 마력 각인 적용/해제·마법부여대 우클릭·/각인 명령은 Engrave_Server_v1.js 로 분리했습니다.
//     채널: engrave:open (서버→클라) / engrave:refresh·engrave:seal·engrave:unseal (클라→서버)
//     단 각인 효과(속성/전투/채굴 이벤트, refreshPlayer 합산)는 이 파일에 그대로 있습니다.
//     공통 헬퍼는 global.ForgeCore 로 노출하고, Engrave_Server 가 호출 시점에 조회해 씁니다.
//  3) 강화 확률·재료·비용·저장 키(fsys_enh/fsys_lock/fsys_seal1/fsys_seal2)는 v7과 같습니다.
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 모루(anvil/chipped/damaged) 우클릭 → 커스텀 강화 UI (Shift+우클릭도 같은 창)
//     · 바닐라 모루 화면은 완전히 막았습니다 (forge:vanilla 패킷도 열지 않음).
//     · 마법부여대 우클릭 → 각인 UI 는 Engrave_Server_v1.js 담당입니다.
//  2) 강화(+0~+20) / 분해 / 잠금 처리 — 모든 검증은 서버에서 다시 한다
//     (클라이언트가 보낸 슬롯 키를 그대로 믿지 않고 실제 아이템을 읽어 확인)
//  3) 강화·각인 효과를 실제 게임 이벤트에 연결
//     · 공격력/방어력/채굴속도/이동속도/최대체력 → 플레이어 속성(AttributeModifier)
//     · 흡혈·보스 추가피해·출혈·번개 → EntityEvents.beforeHurt
//     · 3×3 채굴·자동 제련·자동 재파종·자석 흡입 → BlockEvents.broken / PlayerEvents.tick
//     · 낙하 피해 경감 → EntityEvents.beforeHurt (fall)
//  4) /강화  /강화 관리(관리자 창·무료·지급·초기화)  명령어 (둘 다 OP 전용)
//     /강화 점검 (OP) — 점검 토글. 점검 중 비OP는 강화 창을 열거나 강화·분해·잠금을
//     실행할 수 없고, 열려 있던 창은 강제 종료됩니다. OP는 점검 중에도 이용 가능
//     (관리자 무료 세션도 그대로). 상태는 server.persistentData 'forge_maintenance'
//     에 저장돼 재시작 후에도 유지됩니다. 각인 점검(/각인 점검)은 Engrave_Server 담당.
//  5) 재료 조합법 (강화석·마력 결정·보호 촉매)
//
// ── 강화 (메이플 스타포스식) ─────────────────────────────────────
//   비용: 골드(Numismatics 은행, 없으면 금 주괴 100당 1개) + 강화석
//   +0~+4 실패=유지 / +5~+7 하락 / +8~+14 하락·파괴 확대 / +15~+19 고강화
//   파괴 방지석: 파괴 0% (파괴 몫이 유지로) / 성공률 보석: 성공 +10%p
//   단조 미니게임 보너스: 클라이언트가 보낸 bonus 를 0~5 로 잘라서 성공 +%p
//
// ── 저장 위치 ────────────────────────────────────────────────────
//   아이템의 minecraft:custom_data 컴포넌트 안에
//     fsys_enh   : 강화 수치 (0~20)
//     fsys_lock  : 잠금 (0/1)
//     fsys_seal1 : 첫 번째 각인 id
//     fsys_seal2 : 두 번째 각인 id
//   → 아이템을 옮기거나 상자에 넣어도 값이 따라갑니다.
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Forge] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F
  var INV_SIZE = 41 // 0~35 인벤토리, 36~39 갑옷, 40 왼손
  var OP_LEVEL = 2  // /강화 · /강화 관리 명령어는 OP(권한 2) 전용 — 일반 플레이어는 모루 우클릭으로만 이용 (각인은 Engrave_Server)

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Forge] ' + label + ': ' + e) }
    return undefined
  }

  // ══════════════════════════════════════════════════════════════
  // Java 클래스 (없으면 그 기능만 조용히 꺼진다)
  // ══════════════════════════════════════════════════════════════
  var J = { tried: false, ok: false, error: '' }
  var McCompoundTag = null
  var McCustomData = null
  var McDataComponents = null
  var McBlockPos = null
  var McAABB = null

  function jInit() {
    if (J.tried) return J.ok
    J.tried = true
    var errs = []
    try { McCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e1) { errs.push('CompoundTag') }
    try { McCustomData = Java.loadClass('net.minecraft.world.item.component.CustomData') } catch (e2) { McCustomData = null }
    try { McDataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e3) { McDataComponents = null }
    try { McBlockPos = Java.loadClass('net.minecraft.core.BlockPos') } catch (e4) { McBlockPos = null }
    try { McAABB = Java.loadClass('net.minecraft.world.phys.AABB') } catch (e5) { McAABB = null }
    J.error = errs.join(',')
    J.ok = !!McCompoundTag
    if (!J.ok) console.error('[Forge] NBT 클래스 로드 실패: ' + J.error)
    return J.ok
  }
  jInit()

  // ══════════════════════════════════════════════════════════════
  // NBT / 컴포넌트 헬퍼
  //   1.21.1 은 NBT 대신 data component 를 쓰기 때문에, 쓸 수 있는 경로를
  //   순서대로 시도하고 마지막에는 컴포넌트 문자열을 직접 다시 조립한다.
  // ══════════════════════════════════════════════════════════════
  function isEmptyStack(st) {
    if (!st) return true
    try { return st.isEmpty() } catch (e) {}
    return false
  }

  function itemIdOf(st) {
    if (!st) return ''
    try { return String(st.id) } catch (e) {}
    try { return String(st.getItem()) } catch (e2) {}
    return ''
  }

  function countOf(st) {
    if (!st) return 0
    try { return Math.max(1, Math.floor(Number(st.count) || 1)) } catch (e) {}
    return 1
  }

  // 아이템의 컴포넌트 문자열 ("[minecraft:damage=5,minecraft:custom_data={...}]")
  function compsOf(st) {
    if (!st) return ''
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e2) { v = null } }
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

  // ── 1.21.1 DataComponents 경로 ────────────────────────────────
  function tagFromComponent(st) {
    if (!McCUSTOM_READY()) return null
    try {
      var cd = st.get(McDataComponents.CUSTOM_DATA)
      if (!cd) return null
      if (typeof cd.copyTag === 'function') return cd.copyTag()
      if (cd.tag) return cd.tag
    } catch (e) {}
    return null
  }

  function McCUSTOM_READY() { return !!(McDataComponents && McCustomData) }

  // ── KubeJS nbt 별칭 경로 ──────────────────────────────────────
  function tagFromAlias(st) {
    try {
      var t = st.nbt
      if (!t) return null
      if (typeof t.copy === 'function') return t.copy()
      return t
    } catch (e) {}
    return null
  }

  // ── 컴포넌트 문자열 파싱 (마지막 수단 + 검증용) ────────────────
  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return null
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ }
      else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '\"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '\"') break
      out += ch
      j++
    }
    return out
  }

  function tagFromText(st) {
    if (!McCompoundTag) return null
    var s = compsOf(st)
    if (s.indexOf(F.KEY_ENH) < 0 && s.indexOf(F.KEY_LOCK) < 0 && s.indexOf(F.KEY_SEAL1) < 0) return null
    var tag = new McCompoundTag()
    var enh = numInText(s, F.KEY_ENH)
    var lock = numInText(s, F.KEY_LOCK)
    if (enh !== null) tag.putInt(F.KEY_ENH, enh)
    if (lock !== null) tag.putInt(F.KEY_LOCK, lock)
    tag.putString(F.KEY_SEAL1, strInText(s, F.KEY_SEAL1))
    tag.putString(F.KEY_SEAL2, strInText(s, F.KEY_SEAL2))
    return tag
  }

  function tagOf(st) {
    if (isEmptyStack(st)) return null
    var t = tagFromComponent(st)
    if (t) return t
    t = tagFromAlias(st)
    if (t) return t
    return tagFromText(st)
  }

  function stateOf(st) {
    var out = { itemId: itemIdOf(st), enh: 0, lock: false, seals: [] }
    if (isEmptyStack(st)) return out
    var enh = 0
    var lock = 0
    var s1 = ''
    var s2 = ''
    var tag = tagOf(st)
    if (tag) {
      try { if (tag.contains(F.KEY_ENH)) enh = Number(tag.getInt(F.KEY_ENH)) } catch (e1) {}
      try { if (tag.contains(F.KEY_LOCK)) lock = Number(tag.getInt(F.KEY_LOCK)) } catch (e2) {}
      try { if (tag.contains(F.KEY_SEAL1)) s1 = String(tag.getString(F.KEY_SEAL1)) } catch (e3) {}
      try { if (tag.contains(F.KEY_SEAL2)) s2 = String(tag.getString(F.KEY_SEAL2)) } catch (e4) {}
    } else {
      var txt = compsOf(st)
      var n = numInText(txt, F.KEY_ENH)
      if (n !== null) enh = n
      var l = numInText(txt, F.KEY_LOCK)
      if (l !== null) lock = l
      s1 = strInText(txt, F.KEY_SEAL1)
      s2 = strInText(txt, F.KEY_SEAL2)
    }
    out.enh = S.clampInt(enh, 0, F.MAX_ENH)
    out.lock = Number(lock) > 0
    out.seals = S.decodeSeals(String(s1) + ',' + String(s2))
    return out
  }

  // 컴포넌트 문자열에서 custom_data 부분만 떼고 새 값으로 다시 붙인다 (최후 수단)
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var esc = false
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        cur += ch
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === '\"') inStr = false
        continue
      }
      if (ch === '\"') { inStr = true; cur += ch; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; cur += ch; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; cur += ch; continue }
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue }
      cur += ch
    }
    if (cur.length > 0 || out.length > 0) out.push(cur)
    return out
  }

  function safeSealStr(v) {
    var s = String(v === undefined || v === null ? '' : v)
    var out = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\"' || ch === '\\' || ch === '{' || ch === '}' || ch === ',' || ch === '[' || ch === ']') continue
      out += ch
    }
    return out
  }

  function customDataText(enh, lock, seals) {
    var s1 = safeSealStr(seals[0] || '')
    var s2 = safeSealStr(seals[1] || '')
    return '{' + F.KEY_ENH + ':' + S.clampInt(enh, 0, F.MAX_ENH) +
      ',' + F.KEY_LOCK + ':' + (lock ? 1 : 0) +
      ',' + F.KEY_SEAL1 + ':\"' + s1 + '\"' +
      ',' + F.KEY_SEAL2 + ':\"' + s2 + '\"}'
  }

  function rebuildStack(st, enh, lock, seals) {
    var id = itemIdOf(st)
    if (!id) return null
    var comps = compsOf(st)
    var inner = ''
    if (comps.length > 2 && comps.charAt(0) === '[' && comps.charAt(comps.length - 1) === ']') {
      inner = comps.substring(1, comps.length - 1)
    }
    var parts = inner ? splitTopLevel(inner, ',') : []
    var keep = []
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i]).trim()
      if (!p) continue
      if (p.indexOf('minecraft:custom_data=') === 0) continue
      keep.push(p)
    }
    keep.push('minecraft:custom_data=' + customDataText(enh, lock, seals))
    var built = null
    try { built = Item.of(id + '[' + keep.join(',') + ']') } catch (e) { built = null }
    if (!built || isEmptyStack(built)) return null
    try { built.setCount(countOf(st)) } catch (e2) {}
    return built
  }

  // 성공 여부를 반드시 되읽어서 확인한다
  function writeForge(st, enh, lock, seals) {
    if (isEmptyStack(st)) return false
    var want = S.clampInt(enh, 0, F.MAX_ENH)
    var tag = tagOf(st)
    if (!tag && McCompoundTag) tag = new McCompoundTag()
    if (tag) {
      try { tag.putInt(F.KEY_ENH, want) } catch (e1) {}
      try { tag.putInt(F.KEY_LOCK, lock ? 1 : 0) } catch (e2) {}
      try { tag.putString(F.KEY_SEAL1, safeSealStr(seals[0] || '')) } catch (e3) {}
      try { tag.putString(F.KEY_SEAL2, safeSealStr(seals[1] || '')) } catch (e4) {}
      // ① DataComponents 직접 쓰기
      if (McCUSTOM_READY()) {
        try {
          st.set(McDataComponents.CUSTOM_DATA, McCustomData.of(tag))
          if (numInText(compsOf(st), F.KEY_ENH) === want) return true
        } catch (e5) {}
      }
      // ② KubeJS 컴포넌트 문자열 쓰기
      try {
        st.set('minecraft:custom_data', tag)
        if (numInText(compsOf(st), F.KEY_ENH) === want) return true
      } catch (e6) {}
      // ③ KubeJS nbt 별칭
      try {
        st.nbt = tag
        if (numInText(compsOf(st), F.KEY_ENH) === want) return true
      } catch (e7) {}
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 골드 (Create: Numismatics 은행) — 상점과 같은 계좌 조회 순서
  //   ① BANK.getAccount(player) ② getAccount(uuid) ③ accounts 맵
  //   ④ BankSavedData ⑤ getOrCreateAccount
  //   은행을 못 쓰면 금 주괴(1개 = 100원)로만 결제한다.
  // ══════════════════════════════════════════════════════════════
  var NJ = { tried: false, bank: null, saved: null, acctType: null, reason: null, err: '', cache: {} }

  function njInit() {
    if (NJ.tried) return !!NJ.bank
    NJ.tried = true
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n.BANK
    } catch (e) { NJ.err = String(e) }
    try { NJ.saved = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e1) {}
    try { NJ.acctType = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankAccount$Type') } catch (e2) {}
    try { NJ.reason = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.ReasonHolder') } catch (e3) {}
    if (!NJ.bank) console.error('[Forge] Numismatics BANK 을 찾지 못했습니다 — 골드는 금 주괴로만 결제됩니다: ' + NJ.err)
    return !!NJ.bank
  }
  njInit()

  function accountOf(player) {
    if (!njInit() || !player) return null
    var key = pkey(player)
    if (NJ.cache[key] !== undefined) return NJ.cache[key]
    var uuid = null
    try { uuid = player.uuid } catch (e) {}
    var acct = null
    try { acct = NJ.bank.getAccount(player) } catch (e1) {}
    if (!acct && uuid) { try { acct = NJ.bank.getAccount(uuid) } catch (e2) {} }
    if (!acct && uuid) { try { acct = NJ.bank.accounts.get(uuid) } catch (e3) {} }
    if (!acct && uuid && NJ.saved) {
      try { acct = NJ.saved.load(player.server).getAccounts().get(uuid) } catch (e4) {}
    }
    if (!acct && uuid && NJ.acctType) {
      try { acct = NJ.bank.getOrCreateAccount(uuid, NJ.acctType.PLAYER) } catch (e5) {}
    }
    NJ.cache[key] = acct
    return acct
  }

  function bankBalance(player) {
    var a = accountOf(player)
    if (!a) return -1
    try { return Math.floor(Number(a.getBalance())) } catch (e) { return -1 }
  }

  function deductBank(player, amount) {
    var a = accountOf(player)
    var need = Math.floor(Number(amount) || 0)
    if (!a || need <= 0) return false
    try { if (Number(a.getBalance()) < need) return false } catch (e0) { return false }
    var tries = []
    if (NJ.reason) {
      if (NJ.reason.IGNORED) tries.push(function () { return a.deduct(need, NJ.reason.IGNORED) })
      tries.push(function () { return a.deduct(need, new NJ.reason()) })
    }
    tries.push(function () { return a.deduct(need, false) })
    tries.push(function () { return a.deduct(need) })
    for (var i = 0; i < tries.length; i++) {
      try {
        var r = tries[i]()
        if (r === undefined || r === true) return true
      } catch (e) {}
    }
    return false
  }

  function depositBank(player, amount) {
    var a = accountOf(player)
    var n = Math.floor(Number(amount) || 0)
    if (!a || n <= 0) return false
    try { a.deposit(n); return true } catch (e) {}
    return false
  }

  // 은행 잔액 + 금 주괴 환산
  function goldInfo(player) {
    var bal = bankBalance(player)
    var ingots = countId(player, F.SUB_GOLD_ID)
    return { bank: bal, ingots: ingots, total: (bal > 0 ? bal : 0) + ingots * F.SUB_GOLD_VALUE }
  }

  function planGold(player, need) {
    var g = goldInfo(player)
    var bankPart = Math.max(0, Math.min(g.bank, need))
    var rest = need - bankPart
    var ingotsNeeded = Math.ceil(rest / F.SUB_GOLD_VALUE)
    return {
      ok: ingotsNeeded <= g.ingots,
      bank: bankPart,
      ingots: ingotsNeeded,
      balance: g.bank,
      haveIngots: g.ingots
    }
  }

  function payGold(player, plan) {
    if (plan.bank > 0 && !deductBank(player, plan.bank)) return false
    if (plan.ingots > 0 && !takeId(player, F.SUB_GOLD_ID, plan.ingots)) {
      if (plan.bank > 0) depositBank(player, plan.bank)
      return false
    }
    return true
  }

  function refundGold(player, plan) {
    if (plan.bank > 0) depositBank(player, plan.bank)
    if (plan.ingots > 0) giveId(player, F.SUB_GOLD_ID, plan.ingots)
  }

  // ══════════════════════════════════════════════════════════════
  // 인벤토리 접근
  // ══════════════════════════════════════════════════════════════
  function invOf(player) {
    try { return player.inventory } catch (e) {}
    return null
  }

  function slotIndex(key) {
    var s = String(key || '')
    if (s.indexOf('inv:') !== 0) return -1
    var n = parseInt(s.substring(4), 10)
    if (isNaN(n) || n < 0 || n >= INV_SIZE) return -1
    return n
  }

  function stackAt(player, key) {
    var inv = invOf(player)
    var idx = slotIndex(key)
    if (!inv || idx < 0) return null
    var st = null
    try { st = inv.getItem(idx) } catch (e) { return null }
    if (isEmptyStack(st)) return null
    return st
  }

  function setStackAt(player, key, st) {
    var inv = invOf(player)
    var idx = slotIndex(key)
    if (!inv || idx < 0) return false
    try { inv.setItem(idx, st); return true } catch (e) { console.error('[Forge] 슬롯 저장 실패: ' + e) }
    return false
  }

  function listEquipment(player) {
    var out = []
    var inv = invOf(player)
    if (!inv) return out
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      var id = itemIdOf(st)
      var cat = S.categoryOf(id)
      if (!cat) continue
      var state = stateOf(st)
      out.push({
        key: 'inv:' + i,
        itemId: id,
        enh: state.enh,
        lock: state.lock,
        seals: state.seals,
        cat: cat,
        slot: i,
        worn: i >= 36 && i <= 39,
        off: i === 40
      })
    }
    return out
  }

  // 재료 개수 / 차감
  function countId(player, id) {
    var inv = invOf(player)
    if (!inv) return 0
    var total = 0
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      if (itemIdOf(st) !== id) continue
      total += countOf(st)
    }
    return total
  }

  function takeId(player, id, n) {
    var need = Math.floor(Number(n) || 0)
    if (need <= 0) return true
    var inv = invOf(player)
    if (!inv) return false
    if (countId(player, id) < need) return false
    for (var i = 0; i < INV_SIZE && need > 0; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      if (itemIdOf(st) !== id) continue
      var have = countOf(st)
      var take = Math.min(have, need)
      need -= take
      try {
        if (take >= have) inv.setItem(i, Item.of('minecraft:air'))
        else { st.setCount(have - take); inv.setItem(i, st) }
      } catch (e2) { return false }
    }
    return need === 0
  }

  function giveId(player, id, n) {
    var left = Math.floor(Number(n) || 0)
    if (left <= 0) return true
    var max = 64
    while (left > 0) {
      var chunk = Math.min(left, max)
      var st = null
      try { st = Item.of(id) } catch (e) { return false }
      if (!st || isEmptyStack(st)) return false
      try { st.setCount(chunk) } catch (e2) {}
      var added = false
      try { added = player.give(st) } catch (e3) { added = false }
      if (!added) {
        try { player.inventory.add(st); added = true } catch (e4) {}
      }
      if (!added) {
        try { player.drop(st, false); added = true } catch (e5) {}
      }
      if (!added) return false
      left -= chunk
    }
    return true
  }

  // ── 재료 계획: 커스텀 재료 우선, 모자라면 바닐라 대체 재료 ──────
  function planStones(player, need) {
    var have = countId(player, F.ITEM_STONE)
    var subHave = countId(player, F.SUB_STONE_ID)
    var use = Math.min(have, need)
    var rest = need - use
    var subNeed = rest * F.SUB_STONE_N
    return {
      ok: subNeed <= subHave,
      stone: use,
      stoneSub: subNeed,
      short: Math.max(0, rest - Math.floor(subHave / F.SUB_STONE_N))
    }
  }

  function payStones(player, plan) {
    if (plan.stone > 0 && !takeId(player, F.ITEM_STONE, plan.stone)) return false
    if (plan.stoneSub > 0 && !takeId(player, F.SUB_STONE_ID, plan.stoneSub)) {
      if (plan.stone > 0) giveId(player, F.ITEM_STONE, plan.stone)
      return false
    }
    return true
  }

  function refundStones(player, plan) {
    if (plan.stone > 0) giveId(player, F.ITEM_STONE, plan.stone)
    if (plan.stoneSub > 0) giveId(player, F.SUB_STONE_ID, plan.stoneSub)
  }

  function planCrystals(player, need) {
    var have = countId(player, F.ITEM_CRYSTAL)
    var subHave = countId(player, F.SUB_CRYSTAL_ID)
    var use = Math.min(have, need)
    var rest = need - use
    var subNeed = rest * F.SUB_CRYSTAL_N
    return {
      ok: subNeed <= subHave,
      crystal: use,
      crystalSub: subNeed,
      short: Math.max(0, rest - Math.floor(subHave / F.SUB_CRYSTAL_N))
    }
  }

  function payCrystals(player, plan) {
    if (plan.crystal > 0 && !takeId(player, F.ITEM_CRYSTAL, plan.crystal)) return false
    if (plan.crystalSub > 0 && !takeId(player, F.SUB_CRYSTAL_ID, plan.crystalSub)) {
      if (plan.crystal > 0) giveId(player, F.ITEM_CRYSTAL, plan.crystal)
      return false
    }
    return true
  }

  function refundCrystals(player, plan) {
    if (plan.crystal > 0) giveId(player, F.ITEM_CRYSTAL, plan.crystal)
    if (plan.crystalSub > 0) giveId(player, F.SUB_CRYSTAL_ID, plan.crystalSub)
  }

  function stoneShortText(plan) {
    if (plan.short <= 0) return ''
    return '강화석 ' + plan.short + '개(청금석 ' + (plan.short * F.SUB_STONE_N) + '개)'
  }

  function crystalShortText(plan) {
    if (plan.short <= 0) return ''
    return '마력 결정 ' + plan.short + '개(자수정 ' + (plan.short * F.SUB_CRYSTAL_N) + '개)'
  }


  // 화면 열기 / 새로고침
  // ══════════════════════════════════════════════════════════════
  var lastBlock = {}

  function pkey(player) {
    try { return String(player.name.getString()) } catch (e) {}
    try { return String(player.username) } catch (e2) {}
    return 'player'
  }

  // ── OP 관리자 무료 — 세션 전용 (강화/각인 따로) ─────────────────
  //   강화 무료는 "/강화 관리"로 연 관리자 강화창 세션에서만,
  //   각인 무료는 "/각인 관리"로 연 관리자 각인창 세션에서만 적용됩니다.
  //   · 세션 시작: /강화 관리 (또는 /강화 관리 무료 on) → openAdminForge()
  //                /각인 관리 → Engrave_Server 의 openAdminEngrave()
  //   · 세션 해제: 해당 창 닫기(forge:close / engrave:close 패킷),
  //                일반 창 다시 열기(/강화·모루 / /각인·마법부여대),
  //                다른 쪽 창 열기(강화↔각인 서로 해제), /강화 관리 무료 off, 로그아웃
  //   · 일반 창은 OP여도 재료·비용이 필요합니다.
  //   · 예전 영구 토글(persistentData 의 fsys_admin_free)은 읽지 않습니다.
  //     (접속 시 옛 값을 지워서 구버전 파일이 섞여도 되살아나지 않게 합니다)
  //   · 클라이언트 패킷 값은 신뢰하지 않습니다. 무료 판정은 서버 세션 +
  //     권한(>=2)을 둘 다 확인할 때만 참입니다.
  var ADMIN_SESSION = {}
  var ENGRAVE_ADMIN_SESSION = {}

  // 권한(>=2) 확인 — 환경마다 이름이 달라 쓸 수 있는 경로를 순서대로 본다
  function isOp(player) {
    if (!player) return false
    try { if (typeof player.hasPermissions === 'function') return !!player.hasPermissions(OP_LEVEL) } catch (e) {}
    try { if (typeof player.hasPermission === 'function') return !!player.hasPermission(OP_LEVEL) } catch (e2) {}
    try {
      var lv = player.permissionLevel
      if (lv !== undefined && lv !== null) return Number(lv) >= OP_LEVEL
    } catch (e3) {}
    try {
      if (typeof player.getPermissionLevel === 'function') return Number(player.getPermissionLevel()) >= OP_LEVEL
    } catch (e4) {}
    try {
      if (typeof player.createCommandSourceStack === 'function') {
        var src = player.createCommandSourceStack()
        if (src && typeof src.hasPermission === 'function') return !!src.hasPermission(OP_LEVEL)
      }
    } catch (e5) {}
    return false
  }

  // 지금 이 플레이어의 강화가 무료인지 (서버 세션 + OP 권한, 둘 다 필요)
  function freeOf(player) {
    if (!player) return false
    if (ADMIN_SESSION[pkey(player)] !== true) return false
    return isOp(player)
  }

  function clearAdminSession(player) {
    if (!player) return
    delete ADMIN_SESSION[pkey(player)]
  }

  // 지금 이 플레이어의 각인이 무료인지 (각인 관리자 세션 + OP 권한, 둘 다 필요)
  function engraveFreeOf(player) {
    if (!player) return false
    if (ENGRAVE_ADMIN_SESSION[pkey(player)] !== true) return false
    return isOp(player)
  }

  // 각인 관리자 세션 시작 — Engrave_Server 의 /각인 관리 에서만 호출
  function setEngraveAdminSession(player) {
    if (!player) return
    ENGRAVE_ADMIN_SESSION[pkey(player)] = true
  }

  function clearEngraveAdminSession(player) {
    if (!player) return
    delete ENGRAVE_ADMIN_SESSION[pkey(player)]
  }

  function clearAllAdminSessions(player) {
    clearAdminSession(player)
    clearEngraveAdminSession(player)
  }

  // ── 점검 모드 (/강화 점검 · /각인 점검 토글 — 상점 점검과 같은 방식) ──
  //   상태는 server.persistentData boolean 에 저장돼 재시작 후에도 유지됩니다.
  //   강화/각인은 키가 달라 따로 잠깁니다. 점검 중에도 OP는 이용 가능하고,
  //   관리자 무료 세션(freeOf)은 점검과 무관하게 그대로 동작합니다.
  //   공통 헬퍼는 ForgeCore 로 노출해 Engrave_Server 가 같은 코드를 씁니다.
  var FORGE_MAINTENANCE_KEY = 'forge_maintenance'

  function serverOf(player) {
    if (!player) return null
    try { if (player.server) return player.server } catch (e) {}
    try { if (typeof player.getServer === 'function') return player.getServer() } catch (e2) {}
    return null
  }

  function maintenanceOn(server, key) {
    if (!server) return false
    try { return Boolean(server.persistentData.getBoolean(key)) } catch (e) { return false }
  }

  function setMaintenance(server, key, on) {
    if (!server) return false
    try { server.persistentData.putBoolean(key, Boolean(on)) } catch (e) { return maintenanceOn(server, key) }
    return Boolean(on)
  }

  // 점검 중이고 비OP면 채팅 안내 후 true (호출측은 즉시 return). OP는 점검 중에도 이용 가능.
  function blockIfMaintenance(player, key, label) {
    if (!player) return true
    if (!maintenanceOn(serverOf(player), key) || isOp(player)) return false
    try { player.tell(Text.gold('[' + label + '] 현재 점검 중입니다. 잠시 후 다시 이용해 주세요.')) } catch (e) {}
    return true
  }

  function onlinePlayers(server) {
    var list = []
    if (!server) return list
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) {
      try { src = server.playerList.players } catch (e2) { src = null }
    }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      }
    } catch (e3) {}
    return list
  }

  // 점검 토글 전원 공지 (실행자는 호출측이 따로 안내) + 점검 시작 시 비OP 창 강제 종료
  function announceMaintenance(server, actor, label, on, closeChannel) {
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      var q = players[i]
      if (!q || (actor && pkey(q) === pkey(actor))) continue
      try {
        q.tell(Text.gold(on
          ? ('[' + label + '] 점검을 시작합니다. ' + label + ' 창이 닫힙니다.')
          : ('[' + label + '] 점검이 끝나 ' + label + '을(를) 다시 이용할 수 있습니다.')))
      } catch (e) {}
      if (on && closeChannel && !isOp(q)) {
        try { q.sendData(closeChannel, {}) } catch (e2) {}
      }
    }
  }

  // 관리자 강화창 열기 — 세션을 시작하는 유일한 경로 (OP 전용 명령에서만 호출)
  function openAdminForge(player, msg) {
    if (!player) return
    ADMIN_SESSION[pkey(player)] = true
    lastBlock[pkey(player)] = null
    sendForge(player, msg || '관리자 무료 강화 창입니다 — 이 창에서만 재료·골드 없이 강화합니다. (각인 무료는 /각인 관리 창에서만)')
  }

  // 세션이 해제되면 열려 있는 강화 창에만 알린다 (창을 강제로 열지 않음)
  function notifyAdminState(player) {
    if (!player) return
    try {
      player.sendData('forge:admin_state', { freeAdmin: freeOf(player) ? 1 : 0 })
    } catch (e) {}
  }

  // 인벤토리 변경을 클라이언트에 확실히 알린다 (파괴·재료 차감 직후)
  function syncInv(player) {
    if (!player) return
    try { player.inventory.setChanged() } catch (e) {}
    try { player.containerMenu.broadcastChanges() } catch (e1) {}
    try { player.inventoryMenu.broadcastChanges() } catch (e2) {}
  }

  // res: { outcome, from, to } — 결과를 문구가 아니라 필드로 보낸다
  // freeAdmin 은 세션 기준 표시용 값입니다 (실제 무료 판정은 강화 실행 시 서버가 다시 합니다).
  function sendForge(player, msg, res) {
    if (!player) return
    // 점검 중 비OP에게는 어떤 경로로도 창을 열지 않는다 (모루·지급 등 포함하는 최종 가드)
    if (blockIfMaintenance(player, FORGE_MAINTENANCE_KEY, '강화')) return
    // 강화 창이 열리면 각인 관리자 무료 세션은 끝난다 (다른 창을 열면 해제)
    clearEngraveAdminSession(player)
    var list = listEquipment(player)
    var xp = 0
    try { xp = Number(player.experienceLevel) } catch (e) {}
    var lb = lastBlock[pkey(player)] || null
    var gi = goldInfo(player)
    var data = {
      mode: 'anvil',
      itemsText: S.encodeItems(list),
      stones: countId(player, F.ITEM_STONE),
      stoneSub: countId(player, F.SUB_STONE_ID),
      crystals: countId(player, F.ITEM_CRYSTAL),
      crystalSub: countId(player, F.SUB_CRYSTAL_ID),
      protect: countId(player, F.ITEM_PROTECT),
      downProtect: countId(player, F.ITEM_DOWN),
      luck: countId(player, F.ITEM_LUCK),
      gold: gi.bank,
      goldIngots: gi.ingots,
      goldTotal: gi.total,
      xp: xp,
      hasBlock: lb && lb.mode === 'anvil' ? 1 : 0,
      blockX: lb ? lb.x : 0,
      blockY: lb ? lb.y : 0,
      blockZ: lb ? lb.z : 0,
      freeAdmin: freeOf(player) ? 1 : 0,
      outcome: res && res.outcome ? String(res.outcome) : '',
      from: res && res.from !== undefined && res.from !== null ? Number(res.from) : -1,
      to: res && res.to !== undefined && res.to !== null ? Number(res.to) : -1,
      msg: String(msg || '')
    }
    player.sendData('forge:open_anvil', data)
  }

  function rememberBlock(player, block, mode) {
    var rec = { mode: mode, x: 0, y: 0, z: 0 }
    try {
      var pos = block.pos
      rec.x = Number(pos.getX())
      rec.y = Number(pos.getY())
      rec.z = Number(pos.getZ())
    } catch (e) {
      try {
        rec.x = Math.floor(Number(block.x))
        rec.y = Math.floor(Number(block.y))
        rec.z = Math.floor(Number(block.z))
      } catch (e2) { return }
    }
    lastBlock[pkey(player)] = rec
  }

  function lastBlockOf(player) {
    if (!player) return null
    return lastBlock[pkey(player)] || null
  }

  function clearLastBlock(player) {
    if (!player) return
    lastBlock[pkey(player)] = null
  }

  // ══════════════════════════════════════════════════════════════
  // 강화 / 분해 / 잠금
  // ══════════════════════════════════════════════════════════════
  function rnd100() {
    try { return Math.floor(Math.random() * 100) } catch (e) {}
    return 0
  }

  // 클라이언트가 본 아이템과 실제 슬롯 아이템이 같은지 (빠른 이동으로 다른 장비를 건드리는 사고 방지)
  function itemMatches(player, key, expectId) {
    var want = String(expectId || '')
    if (!want) return true
    var st = stackAt(player, key)
    if (!st) return false
    return itemIdOf(st) === want
  }

  function commitState(player, key, stack, enh, lock, seals) {
    if (writeForge(stack, enh, lock, seals)) return true
    var rebuilt = rebuildStack(stack, enh, lock, seals)
    if (rebuilt && setStackAt(player, key, rebuilt)) return true
    return false
  }

  function runEnhance(player, key, useProtect, useLuck, useDown, expectId, minigameBonus) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다. 인벤토리를 확인해 주세요.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.'); return }
    var state = stateOf(stack)
    if (state.lock) { sendForge(player, '잠긴 장비입니다. [잠금] 탭에서 먼저 풀어 주세요.'); return }
    if (state.enh >= F.MAX_ENH) { sendForge(player, '이미 +' + F.MAX_ENH + ' 최고 단계입니다.'); return }
    var cat = S.categoryOf(state.itemId)
    if (!cat) { sendForge(player, '강화할 수 없는 아이템입니다.'); return }

    var adminFree = freeOf(player)
    var lv = state.enh
    var cost = S.costOf(lv)
    // 단조 미니게임 보너스 — 패킷으로 온 값은 여기서도 0~5 정수로 다시 자른다
    var bonus = S.mgClampBonus ? S.mgClampBonus(minigameBonus) : 0
    // 하락이 안 생기는 구간(+0~+4)에서는 하락 방지권이 아무 일도 하지 않으므로 쓰지 않는다
    var downGuard = !!useDown && S.canDown(lv)
    var wantProtect = !!useProtect
    var wantLuck = !!useLuck

    // ── 재료·골드 검사 (관리자 세션이면 전부 건너뜀 — freeOf 가 세션+권한 확인) ──
    var goldPlan = null
    var stonePlan = null
    if (!adminFree) {
      if (wantProtect && countId(player, F.ITEM_PROTECT) < 1) {
        sendForge(player, '파괴 방지석이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.')
        return
      }
      if (downGuard && countId(player, F.ITEM_DOWN) < 1) {
        sendForge(player, '하락 방지권이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.')
        return
      }
      if (wantLuck && countId(player, F.ITEM_LUCK) < 1) {
        sendForge(player, '성공률 보석이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.')
        return
      }
      var gi = goldInfo(player)
      goldPlan = planGold(player, cost.gold)
      if (!goldPlan.ok) {
        sendForge(player, '금액이 부족합니다 — 필요 ' + S.goldText(cost.gold) + '원 / 보유 ' + S.goldText(gi.total) + '원')
        return
      }
      stonePlan = planStones(player, cost.stones)
      if (!stonePlan.ok) {
        var haveStone = countId(player, F.ITEM_STONE) + Math.floor(countId(player, F.SUB_STONE_ID) / F.SUB_STONE_N)
        var lackTxt = stoneShortText(stonePlan)
        sendForge(player, '재료가 부족합니다 — 필요 강화석 ' + cost.stones + '개 / 보유 ' + haveStone + '개' +
          (lackTxt ? (' (모자란 ' + lackTxt + ')') : ''))
        return
      }
      if (!payGold(player, goldPlan)) { sendForge(player, '금액을 차감하지 못했습니다. (은행/금 주괴 확인)'); return }
      if (!payStones(player, stonePlan)) {
        refundGold(player, goldPlan)
        sendForge(player, '강화석을 꺼내지 못했습니다.')
        return
      }
    }

    // ── 촉매 (관리자 세션은 보유 수량 없이 켠 대로 적용·소모 없음) ──
    var usedProtect = false
    var usedLuck = false
    var usedDown = false
    if (wantProtect) usedProtect = adminFree ? true : takeId(player, F.ITEM_PROTECT, 1)
    if (downGuard) usedDown = adminFree ? true : takeId(player, F.ITEM_DOWN, 1)
    if (wantLuck) usedLuck = adminFree ? true : takeId(player, F.ITEM_LUCK, 1)
    syncInv(player)

    var res = S.enhanceRoll(lv, rnd100(), usedProtect, usedLuck, usedDown, bonus)
    var okWrite = true
    if (res.outcome === 'success' || res.outcome === 'down') {
      okWrite = commitState(player, key, stack, res.level, state.lock, state.seals)
    } else if (res.outcome === 'destroy') {
      okWrite = destroyItem(player, key)
    }
    syncInv(player)
    if (!okWrite) {
      if (!adminFree) {
        refundGold(player, goldPlan)
        refundStones(player, stonePlan)
        if (usedProtect) giveId(player, F.ITEM_PROTECT, 1)
        if (usedDown) giveId(player, F.ITEM_DOWN, 1)
        if (usedLuck) giveId(player, F.ITEM_LUCK, 1)
      }
      sendForge(player, '결과를 저장하지 못했습니다.' + (adminFree ? '' : ' (재료는 돌려드렸습니다)'))
      return
    }

    refreshPlayer(player)
    var extras = []
    if (usedProtect) extras.push('방지석')
    if (usedDown) extras.push('하락방지권')
    if (usedLuck) extras.push('보석')
    if (bonus > 0) extras.push('단조 +' + bonus + '%p')
    var tail = extras.length > 0 ? ('  (' + extras.join('·') + ' 사용)') : ''
    var msg = ''
    if (res.outcome === 'success') {
      msg = '강화 성공!  +' + lv + ' → +' + res.level + tail
      if (res.level >= F.MAX_ENH) msg += '  ★ 최고 단계 달성!'
    } else if (res.outcome === 'down') {
      msg = '강화 실패...  +' + lv + ' → +' + res.level + '  (단계 하락)' + tail
    } else if (res.outcome === 'destroy') {
      msg = '장비가 파괴되었습니다...  +' + lv + ' ' + itemNameOf(state.itemId)
      msg += '  (파괴 방지석을 켜면 막을 수 있습니다)'
    } else {
      msg = '강화 실패...  +' + lv + ' 유지' + tail
    }
    if (adminFree) msg += '  [관리자 무료]'
    sendForge(player, msg, { outcome: res.outcome, from: lv, to: res.level })
  }

  // 파괴된 장비를 슬롯에서 확실히 지운다
  //   setCount(0) → 빈 스택으로 교체 → setChanged + 컨테이너 동기화 → 빈 칸인지 재확인
  var McEquipSlot = null
  try { McEquipSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eEq) { McEquipSlot = null }

  function airStack() {
    try { return Item.of('minecraft:air') } catch (e) {}
    return null
  }

  function destroyItem(player, key) {
    var idx = slotIndex(key)
    var inv = invOf(player)
    if (!inv || idx < 0) return false
    var air = airStack()
    // ① 수량 0
    try {
      var st = inv.getItem(idx)
      if (st && !isEmptyStack(st)) st.setCount(0)
    } catch (e1) {}
    // ② 빈 칸으로 교체
    if (air) { try { inv.setItem(idx, air) } catch (e2) {} }
    // ③ 장비 칸(헬멧·갑옷·바지·신발·왼손)은 장비 슬롯으로도 밀어 준다
    try {
      if (McEquipSlot && air) {
        if (idx === 36) player.setItemSlot(McEquipSlot.HEAD, air)
        else if (idx === 37) player.setItemSlot(McEquipSlot.CHEST, air)
        else if (idx === 38) player.setItemSlot(McEquipSlot.LEGS, air)
        else if (idx === 39) player.setItemSlot(McEquipSlot.FEET, air)
        else if (idx === 40) player.setItemSlot(McEquipSlot.OFFHAND, air)
      }
    } catch (e3) {}
    // ④ 변경 알림
    try { inv.setChanged() } catch (e4) {}
    syncInv(player)
    // ⑤ 정말 비었는지 확인 — 아니면 한 번 더
    var gone = false
    try {
      var after = inv.getItem(idx)
      if (!after || isEmptyStack(after) || countOf(after) <= 0) gone = true
    } catch (e5) {}
    if (!gone) {
      try {
        var blank = airStack()
        if (blank) inv.setItem(idx, blank)
      } catch (e6) {}
      syncInv(player)
      try {
        var after2 = inv.getItem(idx)
        gone = (!after2 || isEmptyStack(after2) || countOf(after2) <= 0)
      } catch (e7) { gone = false }
    }
    return gone
  }

  function runDisassemble(player, key, expectId) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.'); return }
    var state = stateOf(stack)
    if (state.lock) { sendForge(player, '잠긴 장비는 분해할 수 없습니다.'); return }
    var cat = S.categoryOf(state.itemId)
    if (!cat) { sendForge(player, '분해할 수 없는 아이템입니다.'); return }

    var salvage = S.salvageList(state.itemId, state.enh, state.seals)
    var inv = invOf(player)
    try { inv.setItem(slotIndex(key), Item.of('minecraft:air')) } catch (e) {
      sendForge(player, '아이템을 꺼내지 못했습니다.')
      return
    }
    var given = []
    for (var i = 0; i < salvage.items.length; i++) {
      var it = salvage.items[i]
      giveId(player, it.id, it.n)
      given.push(itemNameOf(it.id) + ' ×' + it.n)
    }
    if (salvage.xp > 0) {
      try { player.giveExperiencePoints(salvage.xp) } catch (e) { try { player.addExperiencePoints(salvage.xp) } catch (e2) {} }
    }
    var msg = '분해 완료!  ' + given.join(', ')
    if (salvage.xp > 0) msg += ' · 경험치 +' + salvage.xp
    sendForge(player, msg)
  }

  function itemNameOf(id) {
    var st = null
    try { st = Item.of(id) } catch (e) {}
    if (st && !isEmptyStack(st)) {
      try { return String(st.getHoverName().getString()) } catch (e2) {}
    }
    return String(id)
  }

  function runLock(player, key, wantLock, expectId) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = stateOf(stack)
    if (!commitState(player, key, stack, state.enh, !!wantLock, state.seals)) {
      sendForge(player, '잠금 상태를 저장하지 못했습니다.')
      return
    }
    sendForge(player, (wantLock ? '잠금 설정: ' : '잠금 해제: ') + itemNameOf(state.itemId))
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // KubeJS sendData 는 숫자를 DoubleTag 로 실을 수 있어서 getBoolean 만 믿으면 안 된다
  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key)) return true } catch (e) {}
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key))) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key))) return true } catch (e3) {}
    try { return Boolean(data[key]) } catch (e4) {}
    return false
  }

  // 새로고침은 지금 창(일반/관리자) 세션을 바꾸지 않는다
  NetworkEvents.dataReceived('forge:refresh', event => safe('refresh', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    sendForge(event.player, '')
  }))

  // 강화 창을 닫으면 관리자 세션도 끝난다 (클라이언트가 닫힐 때 보냄)
  NetworkEvents.dataReceived('forge:close', event => safe('close', () => {
    clearAdminSession(event.player)
  }))

  NetworkEvents.dataReceived('forge:enhance', event => safe('enhance', () => {
    // 점검 중 비OP는 재료 차감 전에 차단 (창이 열려 있었거나 패킷을 직접 보내도 마찬가지)
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    runEnhance(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'protect'), nbtBool(event.data, 'luck'),
      nbtBool(event.data, 'downProtect'), nbtStr(event.data, 'item'), nbtNum(event.data, 'bonus', 0))
  }))

  NetworkEvents.dataReceived('forge:disassemble', event => safe('disassemble', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    runDisassemble(event.player, nbtStr(event.data, 'key'), nbtStr(event.data, 'item'))
  }))

  NetworkEvents.dataReceived('forge:lock', event => safe('lock', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    runLock(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'lock'), nbtStr(event.data, 'item'))
  }))

  // 각인 패킷(forge:seal/unseal)은 v8 부터 없습니다 — engrave:seal/unseal 을 Engrave_Server 가 받습니다.

  // v4: 바닐라 모루/인챈트 화면은 완전히 막았습니다.
  //      구버전 화면이 'forge:vanilla' 를 보내도 바닐라 컨테이너를 열지 않고 안내만 합니다.
  NetworkEvents.dataReceived('forge:vanilla', event => safe('vanilla', () => {
    var player = event.player
    if (!player) return
    var mode = nbtStr(event.data, 'mode')
    if (mode === 'enchant') {
      player.tell(Text.gold('[Forge] 바닐라 마법부여대는 사용할 수 없습니다. 마법부여대를 우클릭해 마력 각인 창을 이용해 주세요.'))
    } else {
      player.tell(Text.gold('[Forge] 바닐라 모루는 사용할 수 없습니다. 모루를 우클릭해 강화·분해·잠금을 이용해 주세요.'))
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 블록 우클릭 · 명령어
  // ══════════════════════════════════════════════════════════════
  function cancelEvent(event) {
    try { event.cancel() } catch (e) {
      try { event.canceled = true } catch (e2) {}
    }
  }

  function isShift(player) {
    try { if (typeof player.isShiftKeyDown === 'function') return Boolean(player.isShiftKeyDown()) } catch (e) {}
    try { return Boolean(player.shiftKeyDown) } catch (e2) {}
    return false
  }

  var ANVILS = ['minecraft:anvil', 'minecraft:chipped_anvil', 'minecraft:damaged_anvil']
  ANVILS.forEach(function (blockId) {
    BlockEvents.rightClicked(blockId, event => safe('anvil_click', () => {
      var player = event.player
      if (!player) return
      // Shift 를 눌러도 바닐라로 빠지지 않고 같은 강화 창을 연다.
      // 모루로 여는 창은 일반 창이라 OP여도 재료가 필요하다 (관리자 세션 해제).
      clearAllAdminSessions(player)
      rememberBlock(player, event.block, 'anvil')
      cancelEvent(event)
      sendForge(player, '')
    }))
  })

  // 마법부여대 우클릭(각인 창)은 Engrave_Server_v1.js 가 담당합니다.

  // ══════════════════════════════════════════════════════════════
  // 명령어 — /강화  /강화 관리(OP)   (/각인 은 Engrave_Server_v1.js)
  //   /강화                       일반 강화 창 열기 (OP여도 재료 필요, 세션 해제)
  //   /강화 관리                  관리자 무료 강화 창 열기 (이 창 세션에서만 무료)
  //   /강화 관리 무료 [on|off]    on=관리자 창 열기 / off=세션 해제 (인자 없으면 토글)
  //   /강화 관리 지급             테스트 재료 묶음(본인)
  //   /강화 관리 지급 <플레이어> <종류> <수량>
  //   /강화 관리 초기화           손에 든 장비 강화·각인 초기화
  //   /강화 점검                  점검 토글 (비OP 차단·창 강제 종료, OP는 이용 가능)
  // ══════════════════════════════════════════════════════════════
  var BUNDLE_TEXT = '강화석 16 · 파괴 방지석 6 · 하락 방지권 6 · 성공률 보석 6 · 마력 결정 8'

  function giveBundle(p) {
    giveId(p, F.ITEM_STONE, 16)
    giveId(p, F.ITEM_PROTECT, 6)
    giveId(p, F.ITEM_DOWN, 6)
    giveId(p, F.ITEM_LUCK, 6)
    giveId(p, F.ITEM_CRYSTAL, 8)
    var paid = false
    try { paid = depositBank(p, 10000) } catch (e) {}
    syncInv(p)
    return paid
  }

  function resetHeld(player) {
    var st = null
    try { st = player.mainHandItem } catch (e) {}
    if (isEmptyStack(st)) { player.tell(Text.red('[Forge] 손에 아이템을 들고 사용해 주세요.')); return 0 }
    if (!commitState(player, 'inv:' + hotbarIndex(player), st, 0, false, [])) {
      player.tell(Text.red('[Forge] 초기화하지 못했습니다. 잠금을 먼저 풀어 주세요.'))
      return 0
    }
    refreshPlayer(player)
    player.tell(Text.gold('[Forge] 강화·각인을 초기화했습니다.'))
    return 1
  }

  function kindLabelOf(kind) {
    if (!kind) return ''
    if (kind.all) return '재료 전종'
    return String(kind.label || '')
  }

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    var EA = null
    var IArg = null
    var SArg = null
    try { EA = Java.loadClass('net.minecraft.commands.arguments.EntityArgument') } catch (eA) { EA = null }
    try { IArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (eI) { IArg = null }
    try { SArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType') } catch (eS) { SArg = null }
    var hasArgs = !!(EA && IArg && SArg)

    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }

    // ── /강화 관리 (OP) ──────────────────────────────────────────
    //  인자 타입 해석이 실패해도 /강화 · /각인 은 그대로 살아 있도록 따로 감싼다.
    var ADMIN_NODE = null
    try {
      ADMIN_NODE = C.literal('관리')
      ADMIN_NODE.requires(source => source.hasPermission(OP_LEVEL))
      // 인자 없이 실행하면 관리자 무료 강화 창을 연다 (세션 시작은 여기서만)
      ADMIN_NODE.executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        var names = []
        for (var i = 0; i < S.ADMIN_KINDS.length; i++) names.push(S.ADMIN_KINDS[i].label)
        p.tell(Text.gold('[Forge] 관리자 무료 강화 창 — 이 창에서만 재료·골드 없이 강화합니다. (각인 무료는 /각인 관리 창에서만)'))
        p.tell(Text.gray('  /강화 · 모루 우클릭으로 열면 일반 창(재료 필요) / 창을 닫으면 무료 종료'))
        p.tell(Text.gray('  /강화 관리 무료 off  ·  /강화 관리 지급  ·  /강화 관리 지급 <플레이어> <종류> <수량>  ·  /강화 점검'))
        p.tell(Text.gray('  /강화 관리 초기화  ·  재료: ' + names.join(' · ') + ' · 전체(all)'))
        openAdminForge(p)
        return 1
      })

      // 무료는 영구 토글이 아니라 관리자 창 세션입니다.
      //   on(또는 인자 없이 꺼진 상태) = 관리자 창 열기 / off = 세션 해제
      var FREE_NODE = C.literal('무료')
      FREE_NODE.executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        if (freeOf(p)) {
          clearAdminSession(p)
          p.tell(Text.gold('[Forge] 관리자 무료 세션을 껐습니다. 이제 강화에 재료·골드가 필요합니다.'))
          notifyAdminState(p)
        } else {
          p.tell(Text.gold('[Forge] 관리자 무료 강화 창을 엽니다 — 이 창에서만 무료입니다. (각인 무료는 /각인 관리 창에서만)'))
          openAdminForge(p)
        }
        return 1
      })
      FREE_NODE.then(C.literal('on').executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        p.tell(Text.gold('[Forge] 관리자 무료 강화 창을 엽니다 — 이 창에서만 무료입니다. (각인 무료는 /각인 관리 창에서만)'))
        openAdminForge(p)
        return 1
      }))
      FREE_NODE.then(C.literal('off').executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        clearAdminSession(p)
        p.tell(Text.gold('[Forge] 관리자 무료 세션을 껐습니다. 이제 강화에 재료·골드가 필요합니다.'))
        notifyAdminState(p)
        return 1
      }))
      ADMIN_NODE.then(FREE_NODE)

      var GIVE_NODE = C.literal('지급')
      GIVE_NODE.executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        var paid = giveBundle(p)
        p.tell(Text.gold('[Forge] ' + BUNDLE_TEXT + ' 지급' + (paid ? ' · 10,000원' : ' (은행 없음: 금액은 금 주괴로 결제)')))
        sendForge(p, '테스트 재료를 받았습니다.')
        return 1
      })
      if (hasArgs) {
        GIVE_NODE.then(C.argument('target', EA.player())
          .then(C.argument('kind', SArg.word())
            .then(C.argument('count', IArg.integer(1, 256))
              .executes(ctx => {
                var target = null
                try { target = EA.getPlayer(ctx, 'target') } catch (eT) { target = null }
                if (!target) return 0
                var kindName = ''
                try { kindName = SArg.getString(ctx, 'kind') } catch (eK) { kindName = '' }
                var n = 1
                try { n = IArg.getInteger(ctx, 'count') } catch (eN) { n = 1 }
                var kind = S.adminKindOf(kindName)
                if (!kind) {
                  var names2 = []
                  for (var j = 0; j < S.ADMIN_KINDS.length; j++) names2.push(S.ADMIN_KINDS[j].label)
                  try { ctx.source.sendFailure(Text.red('[Forge] 재료 종류: ' + names2.join(' · ') + ' · 전체')) } catch (eF) {}
                  return 0
                }
                if (kind.all) {
                  for (var k = 0; k < S.ADMIN_KINDS.length; k++) giveId(target, S.ADMIN_KINDS[k].id, n)
                } else {
                  giveId(target, kind.id, n)
                }
                syncInv(target)
                target.tell(Text.gold('[Forge] ' + kindLabelOf(kind) + ' ' + n + '개를 받았습니다.'))
                var actor = asPlayer(ctx)
                if (actor && pkey(actor) !== pkey(target)) {
                  actor.tell(Text.gray('[Forge] ' + pkey(target) + ' 님에게 ' + kindLabelOf(kind) + ' ' + n + '개 지급'))
                }
                try { sendForge(target, '재료를 받았습니다: ' + kindLabelOf(kind) + ' ' + n + '개') } catch (eS2) {}
                return 1
              })
            )
          )
        )
      }
      ADMIN_NODE.then(GIVE_NODE)
      ADMIN_NODE.then(C.literal('초기화').executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        return resetHeld(p)
      }))
    } catch (eAdmin) {
      console.error('[Forge] /강화 관리 명령을 등록하지 못했습니다: ' + eAdmin)
      ADMIN_NODE = null
    }

    // ── /강화 (일반 창 열기 — OP여도 재료 필요) ──
    var root = C.literal('강화')
    root.requires(source => source.hasPermission(OP_LEVEL))
    root.executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      clearAllAdminSessions(p)
      lastBlock[pkey(p)] = null
      sendForge(p, '')
      return 1
    })
    if (ADMIN_NODE) {
      try { root.then(ADMIN_NODE) } catch (eRoot) { console.error('[Forge] /강화 관리 연결 실패: ' + eRoot) }
    }
    // ── /강화 점검 (OP — 루트 requires 가 권한 2를 이미 강제) ──
    try {
      root.then(C.literal('점검').executes(ctx => {
        var p = asPlayer(ctx)
        if (!p) return 0
        var server = null
        try { server = ctx.source.server } catch (eSrv) { server = null }
        if (!server) server = serverOf(p)
        var on = setMaintenance(server, FORGE_MAINTENANCE_KEY, !maintenanceOn(server, FORGE_MAINTENANCE_KEY))
        p.tell(Text.gold(on
          ? '[강화] 점검 모드를 켰습니다. 일반 유저는 강화 창을 열거나 강화할 수 없습니다. (OP는 이용 가능)'
          : '[강화] 점검 모드를 껐습니다. 강화를 다시 이용할 수 있습니다.'))
        try { console.info('[Forge] 점검 모드 ' + (on ? 'ON' : 'OFF') + ' by ' + pkey(p)) } catch (eLog) {}
        announceMaintenance(server, p, '강화', on, 'forge:force_close')
        return 1
      }))
    } catch (eMaint) { console.error('[Forge] /강화 점검 연결 실패: ' + eMaint) }
    event.register(root)

    // /각인 명령은 Engrave_Server_v1.js 가 등록합니다.
  })

  function hotbarIndex(player) {
    try {
      var sel = Number(player.inventory.selected)
      if (!isNaN(sel)) return sel
    } catch (e) {}
    return 0
  }

  // ══════════════════════════════════════════════════════════════
  // 조합법
  // ══════════════════════════════════════════════════════════════
  ServerEvents.recipes(event => {
    safe('recipe_stone', () => {
      event.shapeless('2x ' + F.ITEM_STONE, [
        'minecraft:iron_ingot', 'minecraft:iron_ingot',
        'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli'
      ])
    })
    safe('recipe_crystal', () => {
      event.shapeless('1x ' + F.ITEM_CRYSTAL, [
        'minecraft:amethyst_shard', 'minecraft:amethyst_shard', 'minecraft:amethyst_shard', 'minecraft:amethyst_shard',
        'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli'
      ])
    })
    safe('recipe_protect', () => {
      event.shapeless('1x ' + F.ITEM_PROTECT, [
        F.ITEM_STONE, F.ITEM_STONE, 'minecraft:diamond', 'minecraft:diamond'
      ])
    })
    safe('recipe_down_protect', () => {
      event.shapeless('1x ' + F.ITEM_DOWN, [
        F.ITEM_STONE, F.ITEM_STONE,
        'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli', 'minecraft:lapis_lazuli',
        'minecraft:gold_ingot', 'minecraft:gold_ingot'
      ])
    })
    safe('recipe_luck', () => {
      event.shapeless('1x ' + F.ITEM_LUCK, [
        F.ITEM_STONE, 'minecraft:emerald', 'minecraft:emerald', 'minecraft:amethyst_shard'
      ])
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 실제 효과 — 속성(AttributeModifier)
  // ══════════════════════════════════════════════════════════════
  var A = { tried: false, ok: false }
  var McAttributes = null
  var McModifier = null
  var McOperation = null
  var McRL = null

  function aInit() {
    if (A.tried) return A.ok
    A.tried = true
    try {
      McAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
      McModifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      McOperation = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
      McRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      A.ok = !!(McAttributes && McModifier && McOperation && McRL)
    } catch (e) {
      A.ok = false
      console.error('[Forge] 속성 클래스 로드 실패(강화 수치 효과가 꺼집니다): ' + e)
    }
    return A.ok
  }

  var ATTR_SPECS = [
    { id: 'forge_attack', attr: 'ATTACK_DAMAGE', key: 'atk', op: 'ADD_VALUE' },
    { id: 'forge_armor', attr: 'ARMOR', key: 'armor', op: 'ADD_VALUE' },
    { id: 'forge_mine', attr: 'PLAYER_BLOCK_BREAK_SPEED', key: 'minePct', op: 'ADD_MULTIPLIED_BASE' },
    { id: 'forge_move', attr: 'MOVEMENT_SPEED', key: 'speedPct', op: 'ADD_MULTIPLIED_BASE' },
    { id: 'forge_health', attr: 'MAX_HEALTH', key: 'hp', op: 'ADD_VALUE' }
  ]

  var WARNED = {}
  function warnOnce(key, text) {
    if (WARNED[key]) return
    WARNED[key] = true
    console.error('[Forge] ' + text)
  }

  function attrOf(player, name) {
    if (!aInit()) return null
    var attr = null
    try { attr = McAttributes[name] } catch (e) { attr = null }
    if (!attr) { warnOnce('attr:' + name, '속성 없음: ' + name); return null }
    try { return player.getAttribute(attr) } catch (e2) { warnOnce('inst:' + name, '속성 인스턴스 없음: ' + name) }
    return null
  }

  // 이 환경에서 속성 API 가 실제로 먹히는지 (안 먹히면 전투 이벤트에서 직접 보정한다)
  var ATTR_OK = { attack: null, armor: null }

  function applyAttr(player, spec, value) {
    var inst = attrOf(player, spec.attr)
    if (!inst) return false
    var rl = null
    try { rl = McRL.parse('kubejs:' + spec.id) } catch (e) { rl = null }
    if (!rl) return false
    try { inst.removeModifier(rl) } catch (e2) {}
    var v = Number(value) || 0
    if (v <= 0.0001) return true
    var op = null
    try { op = (spec.op === 'ADD_MULTIPLIED_BASE') ? McOperation.ADD_MULTIPLIED_BASE : McOperation.ADD_VALUE } catch (e3) { op = null }
    if (!op) return false
    try {
      inst.addTransientModifier(new McModifier(rl, v, op))
      return true
    } catch (e4) { warnOnce('mod:' + spec.id, '속성 적용 실패 ' + spec.id + ': ' + e4) }
    return false
  }

  function wornStacks(player) {
    var out = []
    try { if (!isEmptyStack(player.headArmorItem)) out.push(player.headArmorItem) } catch (e1) {}
    try { if (!isEmptyStack(player.chestArmorItem)) out.push(player.chestArmorItem) } catch (e2) {}
    try { if (!isEmptyStack(player.legsArmorItem)) out.push(player.legsArmorItem) } catch (e3) {}
    try { if (!isEmptyStack(player.feetArmorItem)) out.push(player.feetArmorItem) } catch (e4) {}
    return out
  }

  // 지금 착용/장착 상태에서 나오는 효과를 한 번에 계산
  function gearBonus(player) {
    var out = {
      atk: 0, armor: 0, minePct: 0, speedPct: 0, hp: 0, xpPct: 0, fallPct: 0,
      lifesteal: false, boss: false, bleed: false, thunder: false,
      vein: false, smelt: false, replant: false, magnet: false
    }
    var mh = null
    try { mh = player.mainHandItem } catch (e) {}
    if (!isEmptyStack(mh)) {
      var st = stateOf(mh)
      var cat = S.categoryOf(st.itemId)
      var b = S.bonusOf(cat, st.enh, st.seals)
      out.atk += b.atk
      out.minePct += b.minePct
      out.lifesteal = out.lifesteal || b.lifesteal
      out.boss = out.boss || b.boss
      out.bleed = out.bleed || b.bleed
      out.thunder = out.thunder || b.thunder
      out.vein = out.vein || b.vein
      out.smelt = out.smelt || b.smelt
      out.replant = out.replant || b.replant
      out.magnet = out.magnet || b.magnet
      out.xpPct += b.xpPct
    }
    var worn = wornStacks(player)
    for (var i = 0; i < worn.length; i++) {
      var ws = stateOf(worn[i])
      var wb = S.bonusOf('armor', ws.enh, ws.seals)
      out.armor += wb.armor
      out.speedPct += wb.speedPct
      out.hp += wb.hp
      out.xpPct += wb.xpPct
      out.fallPct += wb.fallPct
      out.magnet = out.magnet || wb.magnet
    }
    // 각인 2칸이 모두 같은 계열이어도 합산되도록 (중복 각인은 서버가 막지만 안전하게 한 번 더)
    out.speedPct = Math.min(out.speedPct, 40)
    out.xpPct = Math.min(out.xpPct, 60)
    out.fallPct = Math.min(out.fallPct, 70)
    out.armor = Math.round(out.armor * 100) / 100
    out.atk = Math.round(out.atk * 100) / 100
    return out
  }

  // 마지막으로 적용한 값. 같은 값을 다시 넣었다 뺐다 하면 최대 체력이 잠깐 줄어
  // 현재 체력이 깎일 수 있어서, 값이 바뀔 때만 속성을 다시 건다.
  var APPLIED = {}

  function refreshPlayer(player, force) {
    if (!player) return
    if (!aInit()) return
    var b = gearBonus(player)
    var sig = b.atk + '/' + b.armor + '/' + b.minePct + '/' + b.speedPct + '/' + b.hp
    var key = pkey(player)
    if (!force && APPLIED[key] === sig) return
    APPLIED[key] = sig
    ATTR_OK.attack = applyAttr(player, ATTR_SPECS[0], b.atk)
    ATTR_OK.armor = applyAttr(player, ATTR_SPECS[1], b.armor)
    applyAttr(player, ATTR_SPECS[2], b.minePct / 100)
    applyAttr(player, ATTR_SPECS[3], b.speedPct / 100)
    applyAttr(player, ATTR_SPECS[4], b.hp)
    // 최대 체력이 줄었을 때 현재 체력이 남아 있으면 맞춘다
    try {
      var maxHp = Number(player.maxHealth)
      if (player.health > maxHp) player.health = maxHp
    } catch (e) {}
  }

  // 접속/리스폰/사망 때는 속성을 처음부터 다시 건다
  try {
    PlayerEvents.loggedIn(event => safe('login', () => {
      if (!event.player) return
      // v8: 예전 영구 무료 토글 값을 지운다 (이제 읽지 않지만 남아 있으면 혼란만 됨)
      clearAllAdminSessions(event.player)
      try { event.player.persistentData.putBoolean(F.KEY_FREE, false) } catch (eFree) {}
      APPLIED[pkey(event.player)] = ''
      refreshPlayer(event.player, true)
    }))
    PlayerEvents.respawned(event => safe('respawn', () => {
      if (!event.player) return
      APPLIED[pkey(event.player)] = ''
      refreshPlayer(event.player, true)
    }))
    PlayerEvents.loggedOut(event => safe('logout', () => {
      if (!event.player) return
      clearAllAdminSessions(event.player)
      delete APPLIED[pkey(event.player)]
    }))
  } catch (eLogin) {
    console.error('[Forge] 접속/리스폰 이벤트를 걸지 못했습니다(틱으로 계속 갱신): ' + eLogin)
  }

  PlayerEvents.tick(event => safe('tick', () => {
    var player = event.player
    if (!player) return
    if (player.age % 10 !== 0) return
    refreshPlayer(player)
    var b = gearBonus(player)
    if (b.magnet) magnetTick(player)
  }))

  // 자석 흡입 — 6칸 안의 아이템을 플레이어 쪽으로 끌어온다
  function magnetTick(player) {
    var level = null
    try { level = player.level } catch (e) { return }
    var list = null
    try {
      if (McAABB) {
        var box = new McAABB(player.x - 6, player.y - 4, player.z - 6, player.x + 6, player.y + 4, player.z + 6)
        list = level.getEntitiesWithin(box)
      }
    } catch (e2) { warnOnce('magnet', '자석 흡입 범위 조회 실패: ' + e2); return }
    if (!list) return
    var n = 0
    try { n = list.size() } catch (e3) { n = list.length || 0 }
    for (var i = 0; i < n; i++) {
      var ent = null
      try { ent = (typeof list.get === 'function') ? list.get(i) : list[i] } catch (e4) { continue }
      if (!ent) continue
      var type = ''
      try { type = String(ent.type) } catch (e5) { continue }
      if (type !== 'minecraft:item') continue
      try {
        var ex = Number(ent.x)
        var ey = Number(ent.y)
        var ez = Number(ent.z)
        var dx = Number(player.x) - ex
        var dy = (Number(player.y) + 0.6) - ey
        var dz = Number(player.z) - ez
        ent.setPos(ex + dx * 0.35, ey + dy * 0.35, ez + dz * 0.35)
      } catch (e6) { warnOnce('magnet_move', '자석 흡입 이동 실패: ' + e6); return }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 실제 효과 — 전투
  // ══════════════════════════════════════════════════════════════
  var THUNDER_AT = {}

  // 1.21.1 EntityEvents.beforeHurt 의 이벤트 객체(BeforeLivingEntityHurtKubeEvent)는
  //   getDamage()/setDamage(float) 를 쓴다. (getAmount/setAmount 는 없는 이름)
  function damageOf(event) {
    var v = NaN
    try { v = Number(event.getDamage()) } catch (e) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.damage) } catch (e2) { v = NaN } }
    if (isNaN(v)) { try { v = Number(event.getAmount()) } catch (e3) { v = NaN } }
    if (isNaN(v)) { try { v = Number(event.amount) } catch (e4) { v = NaN } }
    return isNaN(v) ? 0 : v
  }

  function setDamage(event, value) {
    var v = Number(value)
    try { if (typeof event.setDamage === 'function') { event.setDamage(v); return true } } catch (e) {}
    try { event.damage = v; return true } catch (e2) {}
    try { if (typeof event.setAmount === 'function') { event.setAmount(v); return true } } catch (e3) {}
    try { event.amount = v; return true } catch (e4) {}
    return false
  }

  // 때린 주체 찾기 — 1.21.1 의 source 는 DamageSource 원본이라
  //   getEntity()(때린 주체) → getDirectEntity()(화살·폭발 등 실제 원인) 순서로 본다.
  //   예전 KubeJS 래퍼의 source.actual 프로퍼티는 1.21.1 에 없다.
  function attackerOf(source) {
    if (!source) return null
    var e = null
    try { e = source.getEntity() } catch (e1) { e = null }
    if (e) return e
    try { e = source.getDirectEntity() } catch (e2) { e = null }
    return e || null
  }

  function msgIdOf(source) {
    try { if (typeof source.getMsgId === 'function') return String(source.getMsgId()) } catch (e) {}
    try { return String(source.msgId) } catch (e2) {}
    return ''
  }

  function isBossEntity(entity) {
    try {
      if (Number(entity.maxHealth) >= 100) return true
    } catch (e) {}
    var t = ''
    try { t = String(entity.type) } catch (e2) { return false }
    var keys = ['ender_dragon', 'wither', 'warden', 'elder_guardian', 'ravager']
    for (var i = 0; i < keys.length; i++) {
      if (t.indexOf(keys[i]) >= 0) return true
    }
    return false
  }

  function addEffectSafe(entity, id, ticks, amp) {
    try { entity.addEffect(id, ticks, amp); return true } catch (e) {}
    try { entity.potionEffects.add(id, ticks, amp); return true } catch (e2) {}
    return false
  }

  EntityEvents.beforeHurt(event => safe('hurt', () => {
    var target = null
    try { target = event.entity } catch (er0) { target = null }
    if (!target) { try { target = event.getEntity() } catch (er1) { target = null } }
    if (!target) return
    var source = null
    try { source = event.source } catch (er2) { source = null }
    if (!source) { try { source = event.getSource() } catch (er3) { source = null } }
    var attacker = attackerOf(source)
    var dmg = damageOf(event)

    // ── 맞는 쪽이 플레이어: 낙하 피해 경감 ─────────────────────
    var isTargetPlayer = false
    try { isTargetPlayer = target.isPlayer() } catch (e3) { isTargetPlayer = false }
    if (isTargetPlayer && dmg > 0) {
      var bT = gearBonus(target)
      if (bT.armor > 0 && ATTR_OK.armor === false) {
        // 방어력 속성이 적용되지 않는 환경: 바닐라와 같은 1포인트 4% 감소로 직접 계산
        var cut = Math.min(0.8, bT.armor * 0.04)
        dmg = dmg * (1 - cut)
        setDamage(event, dmg)
      }
      if (bT.fallPct > 0 && msgIdOf(source).indexOf('fall') >= 0) {
        var reduced = dmg * (1 - bT.fallPct / 100)
        if (!setDamage(event, reduced)) warnOnce('fall_set', '낙하 피해 조절 실패')
        dmg = reduced
      }
    }

    if (!attacker || attacker === target) return
    var isAttackerPlayer = false
    try { isAttackerPlayer = attacker.isPlayer() } catch (e5) { isAttackerPlayer = false }
    if (!isAttackerPlayer) return
    if (dmg <= 0) return
    var mid = msgIdOf(source)
    if (mid.indexOf('lightning') >= 0) return

    var b = gearBonus(attacker)
    if (!b.lifesteal && !b.boss && !b.bleed && !b.thunder) return

    var out = dmg
    if (b.atk > 0 && ATTR_OK.attack === false) out += b.atk
    if (b.boss && isBossEntity(target)) out = out * (1 + S.BONUS.BOSS_PCT)

    // 출혈 / 번개 (한 번의 공격에 하나만)
    if (b.bleed && rnd100() < S.BONUS.BLEED_CHANCE) {
      addEffectSafe(target, 'minecraft:wither', 60, 0)
    } else if (b.thunder) {
      var now = 0
      try { now = Number(attacker.age) } catch (e6) { now = 0 }
      var last = THUNDER_AT[pkey(attacker)] || -999
      if (now - last > 80 && rnd100() < S.BONUS.THUNDER_CHANCE) {
        THUNDER_AT[pkey(attacker)] = now
        try {
          var lvl = target.level
          lvl.runCommandSilent('summon minecraft:lightning_bolt ' + Number(target.x) + ' ' + Number(target.y) + ' ' + Number(target.z))
        } catch (e7) { warnOnce('thunder', '번개 소환 실패: ' + e7) }
      }
    }

    if (Math.abs(out - dmg) > 0.0001) {
      if (!setDamage(event, out)) warnOnce('dmg_set', '피해량 조절 실패')
    }
    if (b.lifesteal) {
      var heal = out * S.BONUS.LIFESTEAL_PCT
      if (heal > 0) {
        try { attacker.heal(heal) } catch (e9) {}
      }
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 실제 효과 — 채굴 / 농사 / 제련
  // ══════════════════════════════════════════════════════════════
  var CROPS = {
    'minecraft:wheat': 'minecraft:wheat',
    'minecraft:carrots': 'minecraft:carrots',
    'minecraft:potatoes': 'minecraft:potatoes',
    'minecraft:beetroots': 'minecraft:beetroots',
    'minecraft:nether_wart': 'minecraft:nether_wart'
  }

  // 캐면 제련 결과로 바뀌는 드롭 (원석 → 주괴 등)
  var SMELT_MAP = {
    'minecraft:raw_iron': 'minecraft:iron_ingot',
    'minecraft:raw_gold': 'minecraft:gold_ingot',
    'minecraft:raw_copper': 'minecraft:copper_ingot',
    'minecraft:ancient_debris': 'minecraft:netherite_scrap',
    'minecraft:sand': 'minecraft:glass',
    'minecraft:red_sand': 'minecraft:glass',
    'minecraft:cobblestone': 'minecraft:stone',
    'minecraft:clay_ball': 'minecraft:brick',
    'minecraft:wet_sponge': 'minecraft:sponge',
    'minecraft:kelp': 'minecraft:dried_kelp'
  }

  var NO_VEIN = ['minecraft:bedrock', 'minecraft:barrier', 'minecraft:command_block', 'minecraft:obsidian',
    'minecraft:crying_obsidian', 'minecraft:end_portal_frame', 'minecraft:spawner', 'minecraft:chest',
    'minecraft:ender_chest', 'minecraft:reinforced_deepslate']

  function blockedFromVein(id) {
    for (var i = 0; i < NO_VEIN.length; i++) {
      if (NO_VEIN[i] === id) return true
    }
    return false
  }

  function mainHandSeals(player) {
    var mh = null
    try { mh = player.mainHandItem } catch (e) { return [] }
    if (isEmptyStack(mh)) return []
    return stateOf(mh).seals
  }

  function hasSeal(seals, id) {
    for (var i = 0; i < seals.length; i++) {
      if (seals[i] === id) return true
    }
    return false
  }

  function veinBreak(event, player, blockId) {
    if (isShift(player)) return // Shift 를 누르면 한 칸만 (정밀 채굴)
    if (!McBlockPos) return
    var level = event.level
    var pos = null
    try { pos = event.block.pos } catch (e) { return }
    if (!pos) return
    var bx = 0, by = 0, bz = 0
    try { bx = Number(pos.getX()); by = Number(pos.getY()); bz = Number(pos.getZ()) } catch (e2) { return }
    var mh = null
    try { mh = player.mainHandItem } catch (e3) {}
    var broken = 0
    for (var dx = -1; dx <= 1; dx++) {
      for (var dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue
        if (broken >= 8) break
        var nb = null
        try { nb = level.getBlock(bx + dx, by, bz + dz) } catch (e4) { continue }
        if (!nb) continue
        var nid = ''
        try { nid = String(nb.id) } catch (e5) { continue }
        if (!nid || nid === 'minecraft:air' || nid === 'minecraft:cave_air' || nid === 'minecraft:void_air') continue
        if (blockedFromVein(nid)) continue
        // 같은 계열(돌/광석/흙)만 — 나무·작물·유리 등은 건드리지 않는다
        if (!veinSameFamily(blockId, nid)) continue
        try {
          var okTool = true
          try { okTool = mh.isCorrectToolForDrops(nb.blockState) } catch (e6) { okTool = true }
          if (!okTool) continue
          level.destroyBlock(new McBlockPos(bx + dx, by, bz + dz), true, player)
          broken++
        } catch (e7) { warnOnce('vein_break', '3×3 채굴 실패: ' + e7); break }
      }
    }
  }

  function veinSameFamily(baseId, otherId) {
    var base = S.itemPath(baseId)
    var other = S.itemPath(otherId)
    if (base === other) return true
    var fams = [
      ['stone', 'cobblestone', 'deepslate', 'cobbled_deepslate', 'andesite', 'diorite', 'granite', 'tuff', 'calcite', 'dripstone_block', 'basalt', 'blackstone', 'netherrack'],
      ['dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'mud', 'gravel', 'sand', 'red_sand', 'clay'],
      ['coal_ore', 'iron_ore', 'copper_ore', 'gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'emerald_ore',
        'deepslate_coal_ore', 'deepslate_iron_ore', 'deepslate_copper_ore', 'deepslate_gold_ore', 'deepslate_redstone_ore',
        'deepslate_lapis_ore', 'deepslate_diamond_ore', 'deepslate_emerald_ore', 'nether_gold_ore', 'nether_quartz_ore'],
      ['netherrack', 'nether_bricks', 'magma_block', 'soul_sand', 'soul_soil', 'basalt', 'blackstone']
    ]
    for (var i = 0; i < fams.length; i++) {
      var fam = fams[i]
      var hasBase = false
      var hasOther = false
      for (var j = 0; j < fam.length; j++) {
        if (base === fam[j]) hasBase = true
        if (other === fam[j]) hasOther = true
      }
      if (hasBase && hasOther) return true
    }
    return false
  }

  // 자동 제련: 블록이 부순 직후 1틱 뒤, 주변에 떨어진 드롭을 제련 결과로 바꾼다
  function smeltSweep(event, player) {
    var level = event.level
    var pos = null
    try { pos = event.block.pos } catch (e) { return }
    if (!pos) return
    var bx = 0, by = 0, bz = 0
    try { bx = Number(pos.getX()); by = Number(pos.getY()); bz = Number(pos.getZ()) } catch (e2) { return }

    var doSweep = function () {
      if (!McAABB) return
      var list = null
      try {
        var box = new McAABB(bx - 2.2, by - 2.2, bz - 2.2, bx + 3.2, by + 3.2, bz + 3.2)
        list = level.getEntitiesWithin(box)
      } catch (e3) { warnOnce('smelt_scan', '자동 제련 드롭 조회 실패: ' + e3); return }
      if (!list) return
      var n = 0
      try { n = list.size() } catch (e4) { n = list.length || 0 }
      for (var i = 0; i < n; i++) {
        var ent = null
        try { ent = (typeof list.get === 'function') ? list.get(i) : list[i] } catch (e5) { continue }
        if (!ent) continue
        var type = ''
        try { type = String(ent.type) } catch (e6) { continue }
        if (type !== 'minecraft:item') continue
        var st = null
        try { st = ent.item } catch (e7) { st = null }
        if (isEmptyStack(st)) continue
        var sid = itemIdOf(st)
        var result = SMELT_MAP[sid]
        if (!result) continue
        var cnt = countOf(st)
        var newStack = null
        try { newStack = Item.of(result) } catch (e8) { newStack = null }
        if (!newStack || isEmptyStack(newStack)) continue
        try { newStack.setCount(cnt) } catch (e9) {}
        try { ent.setItem(newStack) } catch (e10) {
          try { ent.item = newStack } catch (e11) { warnOnce('smelt_set', '자동 제련 결과 교체 실패: ' + e11) }
        }
      }
    }
    try {
      var server = player.server
      if (server && typeof server.scheduleInTicks === 'function') {
        server.scheduleInTicks(1, doSweep)
        return
      }
    } catch (e12) {}
    doSweep()
  }

  function replant(event, blockId) {
    var crop = CROPS[blockId]
    if (!crop) return
    try {
      var level = event.level
      var pos = event.block.pos
      var target = level.getBlock(pos.getX(), pos.getY(), pos.getZ())
      target.set(crop + '[age=0]')
    } catch (e) { warnOnce('replant', '자동 재파종 실패: ' + e) }
  }

  BlockEvents.broken(event => safe('broken', () => {
    var player = event.player
    if (!player) return
    var seals = mainHandSeals(player)
    if (seals.length === 0) return
    var blockId = ''
    try { blockId = String(event.block.id) } catch (e0) { return }

    if (hasSeal(seals, 'replant') && CROPS[blockId]) replant(event, blockId)
    if (hasSeal(seals, 'smelt')) smeltSweep(event, player)
    if (hasSeal(seals, 'vein')) veinBreak(event, player, blockId)

    // 경험치 보너스 각인 — 블록을 캘 때 가끔 경험치
    var b = gearBonus(player)
    if (b.xpPct > 0 && rnd100() < Math.round(b.xpPct)) {
      try { player.giveExperiencePoints(1) } catch (e5) { try { player.addExperiencePoints(1) } catch (e6) {} }
    }
  }))

  // 몬스터 처치 시 경험치 보너스
  EntityEvents.death(event => safe('death', () => {
    var source = null
    try { source = event.source } catch (er0) { source = null }
    if (!source) { try { source = event.getSource() } catch (er1) { source = null } }
    var killer = attackerOf(source)
    if (!killer) return
    var isPlayer = false
    try { isPlayer = killer.isPlayer() } catch (e2) { isPlayer = false }
    if (!isPlayer) return
    var b = gearBonus(killer)
    if (b.xpPct <= 0) return
    var amount = 1
    try { amount = Math.max(1, Math.round(Number(event.entity.maxHealth) * 0.1 * (b.xpPct / 100))) } catch (e3) { amount = 1 }
    try { killer.giveExperiencePoints(amount) } catch (e4) { try { killer.addExperiencePoints(amount) } catch (e5) {} }
  }))

  // ══════════════════════════════════════════════════════════════
  // ForgeCore — Engrave_Server_v1.js 가 호출 시점에 조회해 쓰는 공통 헬퍼
  //   (로드 순서와 무관하게, 각인 쪽은 global.ForgeCore 를 그때그때 읽습니다.
  //    여기에 없는 헬퍼를 각인 쪽에 복사해 만들지 마세요 — 저장 키/검증이 갈라집니다)
  // ══════════════════════════════════════════════════════════════
  global.ForgeCore = {
    OP_LEVEL: OP_LEVEL,
    INV_SIZE: INV_SIZE,
    safe: safe,
    pkey: pkey,
    isOp: isOp,
    freeOf: freeOf,
    clearAdminSession: clearAdminSession,
    engraveFreeOf: engraveFreeOf,
    setEngraveAdminSession: setEngraveAdminSession,
    clearEngraveAdminSession: clearEngraveAdminSession,
    clearAllAdminSessions: clearAllAdminSessions,
    serverOf: serverOf,
    maintenanceOn: maintenanceOn,
    setMaintenance: setMaintenance,
    blockIfMaintenance: blockIfMaintenance,
    announceMaintenance: announceMaintenance,
    isEmptyStack: isEmptyStack,
    itemIdOf: itemIdOf,
    itemNameOf: itemNameOf,
    countOf: countOf,
    stateOf: stateOf,
    commitState: commitState,
    slotIndex: slotIndex,
    stackAt: stackAt,
    setStackAt: setStackAt,
    itemMatches: itemMatches,
    listEquipment: listEquipment,
    countId: countId,
    takeId: takeId,
    giveId: giveId,
    goldInfo: goldInfo,
    planCrystals: planCrystals,
    payCrystals: payCrystals,
    refundCrystals: refundCrystals,
    crystalShortText: crystalShortText,
    syncInv: syncInv,
    refreshPlayer: refreshPlayer,
    gearBonus: gearBonus,
    rememberBlock: rememberBlock,
    lastBlockOf: lastBlockOf,
    clearLastBlock: clearLastBlock,
    cancelEvent: cancelEvent,
    nbtStr: nbtStr,
    nbtNum: nbtNum,
    nbtBool: nbtBool
  }

  console.info('[Forge] 서버 v8 준비 완료 — 강화 0~' + F.MAX_ENH + ' / 각인 효과 ' + S.SEALS.length + '종(적용은 Engrave_Server) / 재료 ' + F.ITEM_STONE + ' 등')
})()
