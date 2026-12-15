// kubejs/server_scripts/Forge_Server_v9.js
// ⚒ 모루 강화 — 서버 (강화/수리/잠금 + 인첸트 컴포넌트 기록 + 화면 헬퍼)
//
// 필요 파일 세트 (v9 — 감정·각인 분리)
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표·등급·재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_v9.js     (이 파일 — 강화 + 인첸트 기록 + ForgeCore)
//   kubejs/server_scripts/Appraise_Server_v2.js  (숫돌 감정)
//   kubejs/server_scripts/Engrave_Server_v2.js   (마법부여대 랜덤 각인)
//   kubejs/client_scripts/Forge_Client_v15.js    (강화 · 수리 · 잠금 화면 + 툴팁)
//   kubejs/client_scripts/Appraise_Client_v1.js  (감정 화면)
//   kubejs/client_scripts/Engrave_Client_v1.js   (각인 화면)
//   kubejs/assets/kubejs/...                     (재료 아이템 텍스처·모델·한글 이름)
//   ⚠ 구버전은 지워 주세요: Forge_Server_v8.js · Forge_Client_v14.js
//     Appraise_Server_v1.js · Engrave_Server_v1.js
//     (같이 있으면 이벤트가 두 번 걸리고, 구버전의 영구 무료 토글이 되살아납니다)
//
// ── v9-e (2026-12-15) — 바닐라 모루·마법부여대·숫돌 창 차단 '근본 수정' ──
//  형락님: "인첸트 테이블하고 모루 아직도 열면 기본 마크 창떠"
//         "모루는 각인창 뜨다가 꺼지면서 기본 마크 모루창으로 바뀌어"
//  1) 진짜 원인 — KubeJS 의 event.cancel() 은 EventExit **예외를 던져** 핸들러를 즉시
//     빠져나가고, KubeJS 가 그 예외를 받아 PlayerInteractEvent.RightClickBlock
//     .setCanceled(true) (→ useBlock=FALSE · useItem=FALSE) 로 바꿔 줍니다.
//     그런데 예전 코드는 try { event.cancel() } catch (e) { … } 로 감쌌고,
//     rhino 는 Java 예외를 JS catch 에서 그대로 잡으므로 **예외가 먹혀 취소가
//     통째로 사라졌습니다.** → 서버가 AnvilBlock.useWithoutItem 을 실행해
//     바닐라 AnvilMenu 를 열고, 우리 창을 덮어썼습니다(각인·감정도 같은 헬퍼였다).
//  2) 수정 — cancel 은 try/catch 없이, 창 열기 뒤 **마지막** 문장으로.
//  3) 이중 방어 — NeoForge 원본 RightClickBlock(LOWEST)에 직접
//     setUseBlock(FALSE) · setUseItem(FALSE) · setCanceled(true) 를 거는 하드 가드
//     (installClickGuard). KubeJS 취소 경로와 무관하게 바닐라 사용을 막습니다.
//  4) 삼중 방어 — 클라 Forge_Client_v15.js 의 ScreenEvent$Opening 가드
//     (정확히 바닐라 AnvilScreen / EnchantmentScreen 만 차단).
//  5) 양손(MAIN_HAND/OFF_HAND) 모두에서 취소하지만 창은 MAIN_HAND 에서만 엽니다.
//
// ── v9-d (2026-12-15) — 6강 이상 강화 성공 축하 공지 ─────────────
//  형락님: "6강부터는 성공할때 성공 축하 메시지 뜨게해줘"
//  1) 강화 성공(success) 이고 목표 단계가 +6 이상(+5 → +6 ~ +19 → +20)이면
//     서버 전체 채팅에 축하 공지를 한 줄 올립니다 (announceSuccess).
//     · [강화 성공] 형락 님이 +5 → +6 [레어] 다이아몬드 검 강화에 성공했습니다! 축하합니다!
//     · 색: 머리말 초록 · 이름 금색 · 단계 +N → +N+1(노랑) · [등급] 아이템(등급 색) · 마무리 초록
//  2) +5 이하(+0 → +1 ~ +4 → +5) 성공과 유지(stay)·하락(down)·파괴(destroy)에는 축하 공지가
//     나가지 않습니다 (개인 결과 알림만). 파괴는 v9-c 의 [강화 파괴] 공지가 그대로 나갑니다.
//  3) 보내는 경로는 announceDestroy 와 같습니다 — MinecraftServer.tell, 실패하면 접속자에게 tell.
//
// ── v9-c (2026-12-15) — 강화 파괴 전원 공지 ──────────────────────
//  형락님: "강화하다 파괴되면 채팅창에 누가 몇강시도 하다 터졌다고 공지올라오게"
//  1) 강화 결과가 파괴(destroy)일 때만 서버 전체 채팅에 한 줄 올립니다 (announceDestroy).
//     · 플레이어 이름 · 시도한 단계(+6 → +7) · [등급] 아이템 이름 · "산산조각 났습니다!"
//     · 색: 머리말 빨강 · 이름 금색 · 단계 노랑 · 등급·아이템은 등급 색
//     · 미감정(unidentified) 아이템은 등급 꼬리표를 붙이지 않습니다.
//  2) 성공·유지·하락에서는 나가지 않습니다. 개인 결과 알림(forge:open_anvil msg)과
//     아이템 파괴 처리는 그대로입니다.
//  3) 보내는 경로는 MinecraftServer.tell(Component) — 실패하면 접속자에게 직접 tell.
//
// ── v9-b (2026-12-15) — 「분해」 제거 ──────────────────────────────
//  형락님: "분해기능 빼버려"
//  1) 분해 처리(runDisassemble)를 지웠습니다 — 장비가 사라지고 재료·경험치가 돌아오는
//     경로가 더 이상 없습니다. 공용 표(SALVAGE·salvageList)도 Forge_Shared에서 걷어냈습니다.
//  2) forge:disassemble 패킷은 구버전 클라이언트 대비 안내만 하고 아무것도 하지 않습니다.
//  3) 잠금은 강화·각인을 막습니다 (분해가 없어졌으므로 툴팁·문구도 그렇게 정리).
//
// ── v9 (2026-12-15) ──────────────────────────────────────────────
//  1) 모루 창에 「수리」 탭이 붙었습니다 (forge:repair).
//     · 손상된(damage > 0) 장비만 수리. 내구도가 가득 찬 장비는 거절합니다.
//     · 비용은 ForgeCore(Forge_Shared)의 S.repairQuote — 손상 비율 × 기본가 × 등급 × 강화 보정,
//       최소 1,000원. 관리자 무료 세션(/강화 관리)이면 0원.
//     · stack.setDamageValue(0) 으로 내구도를 100% 복구하고, fsys_enh/fsys_lock/fsys_grade/
//       fsys_seal1~6 과 minecraft:enchantments 는 건드리지 않습니다 (복구 뒤 한 번 더 확인).
//     · 잠긴 장비도 수리할 수 있습니다 (잠금은 강화·각인만 막습니다).
//     · 점검 모드(/강화 점검)는 강화와 같은 문을 씁니다.
//  2) 장비 목록 패킷에 dmg(손상도)·maxDmg(최대 내구도)가 같이 실립니다.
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
//  2) 마력 각인 적용/해제·마법부여대 우클릭·/각인 명령은 Engrave_Server_v2.js 로 분리했습니다.
//     채널: engrave:open (서버→클라) / engrave:refresh·engrave:roll·engrave:clear (클라→서버)
//     각인 효과는 진짜 마법부여 컴포넌트라 이 파일이 이벤트로 흉내내지 않습니다.
//     공통 헬퍼는 global.ForgeCore 로 노출하고, Engrave/Appraise 서버가 호출 시점에 조회해 씁니다.
//  3) 강화 확률·재료·비용과 저장 키(fsys_enh/fsys_lock/fsys_grade/fsys_seal1~6)를 씁니다.
//
// ── 이 파일이 하는 일 ─────────────────────────────────────────────
//  1) 모루(anvil/chipped/damaged) 우클릭 → 커스텀 강화 UI (Shift+우클릭도 같은 창)
//     · 바닐라 모루 화면은 완전히 막았습니다 (forge:vanilla 패킷도 열지 않음).
//     · 숫돌(grindstone) 우클릭 → 감정 UI (Appraise_Server_v2.js)
//     · 마법부여대 우클릭 → 각인 UI (Engrave_Server_v2.js)
//  2) 강화(+0~+20) / 수리 / 잠금 처리 — 모든 검증은 서버에서 다시 한다
//     (클라이언트가 보낸 슬롯 키를 그대로 믿지 않고 실제 아이템을 읽어 확인)
//  3) 강화 효과를 실제 게임 이벤트에 연결
//     · 공격력/방어력/채굴속도 → 플레이어 속성(AttributeModifier) + 피해 보정
//     · 각인(마법부여) 효과는 진짜 minecraft:enchantments 컴포넌트가 담당하므로
//       예전 커스텀 각인(흡혈·보스·출혈·번개·3×3·자동제련·재파종·자석·낙하·경험치)은 걷어냈습니다.
//  4) /강화  /강화 관리(관리자 창·무료·지급·초기화)  명령어 (둘 다 OP 전용)
//     /강화 점검 (OP) — 점검 토글. 점검 중 비OP는 강화 창을 열거나 강화·수리·잠금을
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
//     fsys_enh    : 강화 수치 (0~20)
//     fsys_lock   : 잠금 (0/1)
//     fsys_grade  : 감정 등급 (unidentified/normal/…/mythic)
//     fsys_seal1~6: 각인 칸 — "인첸트id@레벨" (빈 칸은 "")
//   → 아이템을 옮기거나 상자에 넣어도 값이 따라갑니다.
//   실제 인첸트 효과는 같은 아이템의 minecraft:enchantments 컴포넌트에 함께 기록됩니다
//   (applyEnchantComponent — 칸 목록을 그대로 다시 쓰고, 우리가 관리하지 않는
//    기존 인첸트는 지우지 않고 남깁니다).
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

  // ══════════════════════════════════════════════════════════════
  // 인첸트 컴포넌트 (1.21.1 실제 API — jar 바이트코드로 확인한 것만 씀)
  //   · 읽기 : stack.getOrDefault(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY)
  //            ItemEnchantments.keySet() · getLevel(Holder) · size()
  //   · 쓰기 : stack.remove(ENCHANTMENTS) → stack.set(ENCHANTMENTS, ItemEnchantments.EMPTY)
  //            → stack.enchant(Holder, int) 로 하나씩  ← ★ 시드(set EMPTY)가 필수
  //            (1.21.1 의 updateEnchantments 는 stack.get(ENCHANTMENTS) 가 null 이면
  //             아무것도 쓰지 않고 EMPTY 를 돌려준다 — remove 만 하고 enchant 하면 전부 무시)
  //   · Holder 얻기 : server.registryAccess().registryOrThrow(Registries.ENCHANTMENT)
  //            .getHolder(ResourceLocation) → Optional<Holder.Reference>
  //            Holder.getRegisteredName() · value().getMaxLevel()
  // ══════════════════════════════════════════════════════════════
  // ⚠ McDataComponents 는 위 jInit() 에서 이미 var 로 선언·로드했다.
  //   같은 스코프(이 IIFE)에서 `var` 를 또 쓰면 Rhino 가 파스 단계에서
  //   TypeError: redeclaration of var McDataComponents 로 **파일 전체를 버린다**
  //   (2026-12-15 22:10 실서버 로그). 그래서 여기서는 다시 선언하지 않는다.
  var McItemEnch = null
  var McRegistries = null
  var McResLoc = null
  try { McItemEnch = Java.loadClass('net.minecraft.world.item.enchantment.ItemEnchantments') } catch (eIE) { McItemEnch = null }
  try { McRegistries = Java.loadClass('net.minecraft.core.registries.Registries') } catch (eRG) { McRegistries = null }
  try { McResLoc = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McResLoc = null }

  var ENCH_REG = null
  var ENCH_HOLDER_CACHE = {}

  // 마법부여 레지스트리 ( Registry<Enchantment> )
  function enchantRegistry(player) {
    if (ENCH_REG) return ENCH_REG
    if (!McRegistries) return null
    try {
      var server = player ? player.server : null
      if (!server) return null
      var reg = server.registryAccess().registryOrThrow(McRegistries.ENCHANTMENT)
      if (reg) { ENCH_REG = reg; return reg }
    } catch (e) { warnOnce('ench_reg', '마법부여 레지스트리를 읽지 못했습니다: ' + e) }
    return null
  }

  function resLoc(id) {
    if (!McResLoc) return null
    try { if (typeof McResLoc.tryParse === 'function') return McResLoc.tryParse(String(id)) } catch (e1) {}
    try { return McResLoc.parse(String(id)) } catch (e2) {}
    return null
  }

  function enchantHolderOf(player, id) {
    var key = S.normEnchId(id)
    if (!key) return null
    if (ENCH_HOLDER_CACHE[key]) return ENCH_HOLDER_CACHE[key]
    var reg = enchantRegistry(player)
    if (!reg) return null
    var holder = null
    try {
      var rl = resLoc(key)
      if (!rl) return null
      var opt = reg.getHolder(rl)
      if (opt) {
        if (typeof opt.isPresent === 'function') { if (opt.isPresent()) holder = opt.get() }
        else holder = opt
      }
    } catch (e3) { warnOnce('ench_holder', '인첸트 조회 실패 ' + key + ': ' + e3) }
    if (!holder) return null
    ENCH_HOLDER_CACHE[key] = holder
    return holder
  }

  // 레지스트리의 실제 최대 레벨 (없으면 0 — 후보에서 빠짐)
  function enchantMaxLevelOf(player, id) {
    var holder = enchantHolderOf(player, id)
    if (!holder) return 0
    try { return Number(holder.value().getMaxLevel()) } catch (e) { return 0 }
  }

  // Holder → 'minecraft:sharpness'
  function holderIdOf(holder) {
    if (!holder) return ''
    try {
      var s = holder.getRegisteredName()
      if (s) return String(s)
    } catch (e1) {}
    try {
      var k = holder.unwrapKey()
      if (k && typeof k.isPresent === 'function' && k.isPresent()) return String(k.get().location())
    } catch (e2) {}
    return ''
  }

  // 지금 아이템에 붙어 있는 인첸트 { id: 레벨 }
  function readEnchantLevels(stack) {
    var out = {}
    if (!stack || isEmptyStack(stack)) return out
    if (!McDataComponents || !McItemEnch) return out
    try {
      var got = stack.getOrDefault(McDataComponents.ENCHANTMENTS, McItemEnch.EMPTY)
      if (!got) return out
      var keys = got.keySet()
      var it = keys.iterator()
      while (it.hasNext()) {
        var h = it.next()
        var id = holderIdOf(h)
        if (!id) continue
        out[id] = Number(got.getLevel(h))
      }
    } catch (e) { warnOnce('ench_read', '인첸트 읽기 실패: ' + e) }
    return out
  }

  function enchantCountOf(stack) {
    if (!stack) return 0
    if (!McDataComponents || !McItemEnch) return 0
    try {
      var got = stack.getOrDefault(McDataComponents.ENCHANTMENTS, McItemEnch.EMPTY)
      return got ? Number(got.size()) : 0
    } catch (e) { return 0 }
  }

  // ══════════════════════════════════════════════════════════════
  // 인첸트 컴포넌트 쓰기 — 2026-12-15 형락님 버그("각인 효과가 안 나온다")의 실제 원인
  //
  //  ⚠ 1.21.1 `ItemStack#enchant(Holder, int)` 는 내부적으로
  //     `EnchantmentHelper.updateEnchantments(stack, …)` 로 들어가는데, 그 함수는
  //     (1.21.1 jar 바이트코드 직접 확인)
  //         type = getComponentType(stack)      // ENCHANTMENTS (마법부여 책이면 STORED_)
  //         cur  = stack.get(type)              // 컴포넌트가 없으면 null
  //         if (cur == null) return ItemEnchantments.EMPTY    ← **아무것도 쓰지 않는다**
  //         … Mutable 로 고쳐 stack.set(type, …)
  //     입니다. 즉 **컴포넌트를 remove 로 비운 뒤 enchant 를 부르면 전부 조용히 무시**됩니다.
  //     예전 코드는 remove → enchant → (검증 실패) → commitState 가 결과를 무시 →
  //     custom_data(fsys_seal)에만 각인이 남아 툴팁엔 보이는데 실제 효과는 0 이었습니다.
  //  → 컴포넌트를 먼저 EMPTY 로 '존재'하게 만든 뒤 하나씩 붙이고(③),
  //    붙일 것이 없으면 컴포넌트를 지웁니다(빈 {} 패치를 남기지 않음).
  //    Holder 를 먼저 전부 찾아 두므로, 중간에 실패해도 컴포넌트를 반쯤 지우지 않습니다.
  // ══════════════════════════════════════════════════════════════
  function writeEnchantLevels(player, stack, want) {
    if (!stack || isEmptyStack(stack)) return false
    if (!McDataComponents || !McItemEnch) return false
    // 마법부여 책은 컴포넌트가 STORED_ENCHANTMENTS 라서 이 경로에서 다루지 않는다 (각인 대상 아님)
    if (itemIdOf(stack) === 'minecraft:enchanted_book') return true

    var ids = []
    var k = ''
    for (k in want) {
      if (want.hasOwnProperty(k)) ids.push(String(k))
    }
    if (ids.length === 0) {
      try { stack.remove(McDataComponents.ENCHANTMENTS); return true } catch (e0) {}
      try { stack.set(McDataComponents.ENCHANTMENTS, McItemEnch.EMPTY); return true } catch (e1) {}
      warnOnce('ench_clear', '인첸트 컴포넌트를 비우지 못했습니다')
      return false
    }

    // ① Holder 를 먼저 전부 찾는다 — 하나라도 없으면 쓰기 전에 실패한다
    var entries = []
    for (var i = 0; i < ids.length; i++) {
      var holder = enchantHolderOf(player, ids[i])
      if (!holder) {
        warnOnce('ench_holder_' + ids[i], '마법부여를 찾지 못했습니다: ' + ids[i])
        return false
      }
      entries.push({ id: ids[i], holder: holder, lv: S.clampInt(want[ids[i]], 1, 99) })
    }

    // ② 컴포넌트를 비우고 '존재'하게 만든다 — 없으면 enchant 가 아무 것도 쓰지 않는다 (위 ⚠)
    //   remove 로 먼저 지워(우리가 모르는 인첸트까지) EMPTY 로 다시 만든다. 둘 다 실패하면 실패.
    var seeded = false
    try { stack.remove(McDataComponents.ENCHANTMENTS); seeded = true } catch (e2a) {}
    try { stack.set(McDataComponents.ENCHANTMENTS, McItemEnch.EMPTY); seeded = true } catch (e2b) {}
    if (!seeded) {
      try { stack.set('minecraft:enchantments', McItemEnch.EMPTY); seeded = true } catch (e3) { seeded = false }
    }
    if (!seeded) {
      warnOnce('ench_seed', '인첸트 컴포넌트를 만들지 못했습니다')
      return false
    }

    // ③ 하나씩 붙인다 (enchant 는 '더하기'라 ②로 비워 둔 상태에서 붙인다)
    for (var jj = 0; jj < entries.length; jj++) {
      try {
        stack.enchant(entries[jj].holder, entries[jj].lv)
      } catch (e4) {
        warnOnce('ench_apply', '인첸트 적용 실패 ' + entries[jj].id + ': ' + e4)
        return false
      }
    }
    return true
  }

  // 우리가 관리하지 않는 마법부여 중 '서버에서 쓰지 않는 것'(수선)만 골라낸다
  //   (id 를 코드에 박지 않고 BLOCKED_ENCHANTS 를 그대로 쓴다)
  function hasBlockedEnchant(levels) {
    if (!levels) return false
    var k = ''
    for (k in levels) {
      if (!levels.hasOwnProperty(k)) continue
      if (S.isBlockedEnchant && S.isBlockedEnchant(k)) return true
    }
    return false
  }

  function dropBlockedEnchants(levels) {
    if (!levels) return 0
    var dropped = 0
    var k = ''
    var doomed = []
    for (k in levels) {
      if (!levels.hasOwnProperty(k)) continue
      if (S.isBlockedEnchant && S.isBlockedEnchant(k)) doomed.push(k)
    }
    for (var i = 0; i < doomed.length; i++) {
      delete levels[doomed[i]]
      dropped++
    }
    return dropped
  }

  // 칸 목록을 실제 인첸트 컴포넌트로 다시 쓴다.
  //   prevSlots 에 있던(=우리가 관리하던) 인첸트는 지우고 새 칸 목록으로 다시 붙이며,
  //   우리가 관리하지 않는 인첸트(루트 상자·명령어로 생긴 것)는 그대로 둔다.
  function applyEnchantComponent(player, stack, slots, prevSlots) {
    if (!stack || isEmptyStack(stack)) return false
    if (!McDataComponents || !McItemEnch) return false
    var cur = readEnchantLevels(stack)
    // 서버에서 쓰지 않는 마법부여(수선)는 이미 붙어 있어도 여기서 지운다 — 다시 붙이지 않는다
    dropBlockedEnchants(cur)
    var prev = prevSlots || []
    var prevIds = []
    for (var p = 0; p < prev.length; p++) {
      if (!prev[p] || !prev[p].id) continue
      var pid = S.normEnchId(prev[p].id)
      if (!pid) continue
      prevIds.push(pid)
      delete cur[pid]
    }
    var arr = slots || []
    var entries = []
    for (var i = 0; i < arr.length; i++) {
      if (!arr[i] || !arr[i].id) continue
      var id = S.normEnchId(arr[i].id)
      if (!id) continue
      if (S.isBlockedEnchant && S.isBlockedEnchant(id)) continue
      // 후보표에 있어도 실제 레지스트리에 없으면 '효과 없는 각인'이 되므로 조용히 넘기지 않는다
      if (!enchantHolderOf(player, id)) {
        warnOnce('ench_missing_' + id, '마법부여를 찾지 못했습니다: ' + id)
        return false
      }
      var lv = S.clampInt(arr[i].lv, 1, 99)
      cur[id] = lv
      entries.push({ id: id, lv: lv })
    }
    if (!writeEnchantLevels(player, stack, cur)) return false
    // 되읽기 검증 — 칸의 인첸트가 그 레벨로 있고, 지운 칸의 인첸트는 사라졌는지
    var after = readEnchantLevels(stack)
    for (var j = 0; j < entries.length; j++) {
      if (Number(after[entries[j].id] || 0) !== entries[j].lv) {
        warnOnce('ench_verify', '인첸트 검증 실패 ' + entries[j].id + ' (기대 ' + entries[j].lv + ' / 실제 ' + after[entries[j].id] + ')')
        return false
      }
    }
    for (var q = 0; q < prevIds.length; q++) {
      var keep = false
      for (var r = 0; r < entries.length; r++) {
        if (entries[r].id === prevIds[q]) keep = true
      }
      if (!keep && Number(after[prevIds[q]] || 0) > 0) {
        warnOnce('ench_stale', '지운 각인이 컴포넌트에 남아 있습니다: ' + prevIds[q])
        return false
      }
    }
    if (hasBlockedEnchant(after)) {
      warnOnce('ench_blocked', '서버에서 쓰지 않는 마법부여가 인첸트 컴포넌트에 남아 있습니다')
      return false
    }
    return true
  }

  // 칸 목록과 실제 컴포넌트가 이미 같은지 (수선이 없고, 칸의 인첸트가 그 레벨로 들어 있는지)
  function enchantComponentMatches(stack, slots) {
    if (!stack || isEmptyStack(stack)) return false
    if (!McDataComponents || !McItemEnch) return false
    var cur = readEnchantLevels(stack)
    if (hasBlockedEnchant(cur)) return false
    var arr = slots || []
    for (var i = 0; i < arr.length; i++) {
      if (!arr[i] || !arr[i].id) continue
      var id = S.normEnchId(arr[i].id)
      if (!id) continue
      if (S.isBlockedEnchant && S.isBlockedEnchant(id)) continue
      if (Number(cur[id] || 0) !== S.clampInt(arr[i].lv, 1, 99)) return false
    }
    return true
  }

  // 이미 각인된 장비의 custom_data(fsys_seal1~6) → 실제 minecraft:enchantments 보정
  //   · 2026-12-15 이전에 각인한 장비는 컴포넌트가 비어 있다 — 창을 열거나 접속할 때 되살린다
  //   · fsys_seal 이 하나도 없는 장비(일반 장비·다른 모드 아이템)는 절대 건드리지 않는다
  function syncEnchantComponents(player) {
    var out = { seen: 0, fixed: 0, failed: 0 }
    if (!player) return out
    if (!McDataComponents || !McItemEnch) return out
    var inv = invOf(player)
    if (!inv) return out
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      // 빠른 통과 — custom_data 가 없으면 fsys_* 도 없다 (st.nbt 변환 비용을 피한다)
      var hasCustom = false
      try { hasCustom = !!st.has(McDataComponents.CUSTOM_DATA) } catch (eH) { hasCustom = false }
      if (!hasCustom) continue
      var state = null
      try { state = stateOf(st) } catch (eS) { continue }
      var hasSeal = false
      for (var s = 0; s < F.MAX_SLOTS; s++) {
        if (state.slots[s] && state.slots[s].id) { hasSeal = true; break }
      }
      if (!hasSeal) continue
      out.seen++
      if (enchantComponentMatches(st, state.slots)) continue
      if (applyEnchantComponent(player, st, state.slots, [])) out.fixed++
      else out.failed++
    }
    if (out.fixed > 0) {
      try { syncInv(player) } catch (e2) {}
      try { console.info('[Forge] 각인 컴포넌트 복구 — ' + pkey(player) + ' 복구 ' + out.fixed + ' / 확인 ' + out.seen + ' / 실패 ' + out.failed) } catch (e3) {}
    }
    return out
  }

  var SLOT_KEYS = [F.KEY_SEAL1, F.KEY_SEAL2, F.KEY_SEAL3, F.KEY_SEAL4, F.KEY_SEAL5, F.KEY_SEAL6]

  function stateOf(st) {
    var out = { itemId: itemIdOf(st), enh: 0, lock: false, grade: S.GRADE_UNID, slots: S.emptySlots() }
    if (isEmptyStack(st)) return out
    var enh = 0
    var lock = 0
    var gradeRaw = ''
    var slotTexts = ['', '', '', '', '', '']
    var tag = tagOf(st)
    if (tag) {
      try { if (tag.contains(F.KEY_ENH)) enh = Number(tag.getInt(F.KEY_ENH)) } catch (e1) {}
      try { if (tag.contains(F.KEY_LOCK)) lock = Number(tag.getInt(F.KEY_LOCK)) } catch (e2) {}
      try { if (tag.contains(F.KEY_GRADE)) gradeRaw = String(tag.getString(F.KEY_GRADE)) } catch (e3) {}
      for (var k = 0; k < SLOT_KEYS.length; k++) {
        try {
          if (tag.contains(SLOT_KEYS[k])) slotTexts[k] = String(tag.getString(SLOT_KEYS[k]))
        } catch (e4) {}
      }
    } else {
      var txt = compsOf(st)
      var n = numInText(txt, F.KEY_ENH)
      if (n !== null) enh = n
      var l = numInText(txt, F.KEY_LOCK)
      if (l !== null) lock = l
      gradeRaw = strInText(txt, F.KEY_GRADE)
      for (var k2 = 0; k2 < SLOT_KEYS.length; k2++) slotTexts[k2] = strInText(txt, SLOT_KEYS[k2])
    }
    out.enh = S.clampInt(enh, 0, F.MAX_ENH)
    out.lock = Number(lock) > 0
    out.grade = S.gradeIdOf(gradeRaw)
    var slots = S.emptySlots()
    for (var s = 0; s < slotTexts.length; s++) slots[s] = S.parseSlotText(slotTexts[s])
    out.slots = S.clampSlots(slots, out.grade)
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

  function customDataText(enh, lock, grade, slots) {
    var out = '{' + F.KEY_ENH + ':' + S.clampInt(enh, 0, F.MAX_ENH) +
      ',' + F.KEY_LOCK + ':' + (lock ? 1 : 0) +
      ',' + F.KEY_GRADE + ':\"' + S.gradeIdOf(grade) + '\"'
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      out += ',' + SLOT_KEYS[i] + ':\"' + safeSealStr(S.slotText(slots[i])) + '\"'
    }
    return out + '}'
  }

  function rebuildStack(st, enh, lock, grade, slots) {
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
    keep.push('minecraft:custom_data=' + customDataText(enh, lock, grade, slots))
    var built = null
    try { built = Item.of(id + '[' + keep.join(',') + ']') } catch (e) { built = null }
    if (!built || isEmptyStack(built)) return null
    try { built.setCount(countOf(st)) } catch (e2) {}
    return built
  }

  // 성공 여부를 반드시 되읽어서 확인한다
  function writeForge(st, enh, lock, grade, slots) {
    if (isEmptyStack(st)) return false
    var want = S.clampInt(enh, 0, F.MAX_ENH)
    var gradeId = S.gradeIdOf(grade)
    var tag = tagOf(st)
    if (!tag && McCompoundTag) tag = new McCompoundTag()
    if (tag) {
      try { tag.putInt(F.KEY_ENH, want) } catch (e1) {}
      try { tag.putInt(F.KEY_LOCK, lock ? 1 : 0) } catch (e2) {}
      try { tag.putString(F.KEY_GRADE, gradeId) } catch (e3) {}
      for (var i = 0; i < F.MAX_SLOTS; i++) {
        try { tag.putString(SLOT_KEYS[i], safeSealStr(S.slotText(slots[i]))) } catch (e4) {}
      }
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
      var mx = itemMaxDamageOf(st)
      var dm = itemDamageOf(st)
      out.push({
        key: 'inv:' + i,
        itemId: id,
        enh: state.enh,
        lock: state.lock,
        grade: state.grade,
        slots: state.slots,
        cat: cat,
        dmg: mx > 0 ? Math.min(dm, mx) : 0,
        maxDmg: mx,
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
  //   · 일반 창은 OP여도 재료·비용이 필요합니다. 일반 진입(/강화 · 모루 우클릭)은
  //     전부 openForgeNormal() 하나를 지나서 무료 세션을 먼저 지웁니다 (2026-12-15 형락님:
  //     "그냥 /강화로 들어가면 관리자여도 재료랑 비용 내야 하고, 관리로 들어가야 안 내는 거로").
  //   · 예전 영구 토글(persistentData 의 fsys_admin_free)은 읽지 않습니다.
  //     (접속 시 옛 값을 지워서 구버전 파일이 섞여도 되살아나지 않게 합니다)
  //   · 클라이언트 패킷 값은 신뢰하지 않습니다. 무료 판정은 서버 세션 +
  //     권한(>=2)을 둘 다 확인할 때만 참입니다.
  var ADMIN_SESSION = {}
  var ENGRAVE_ADMIN_SESSION = {}
  var APPRAISE_ADMIN_SESSION = {}
  // 강화 창 번호 — 관리자 창을 열 때마다 1씩 오르고, 일반 창(/강화·모루)은 0 입니다.
  //   무료 판정은 '세션 + 권한' 만이 아니라 '지금 열려 있는 창 번호'까지 맞아야 참입니다.
  //   (2026-12-15 형락님: "각인은 이제 관리자 무료 풀렸는데 강화는 아직도 걸려있어")
  //   → 예전에는 무료 여부가 서버 메모리의 세션 하나뿐이라, 창이 바뀌거나 세션이 남아 있으면
  //     OP의 일반 강화 창이 무료로 판정될 수 있었습니다. 이제 일반 창은 번호가 0 이라
  //     세션이 남아 있어도 절대 무료가 되지 않습니다.
  var ADMIN_WIN = {}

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

  // 이 플레이어의 관리자 강화 창 번호 (없으면 0)
  function adminWinOf(player) {
    if (!player) return 0
    return Number(ADMIN_WIN[pkey(player)] || 0)
  }

  // 지금 이 플레이어의 강화가 무료인지 (관리자 창 번호 + 세션 + OP 권한, 전부 필요)
  //   win 을 넘기면 그 창 번호가 지금 열린 관리자 창과 같아야 합니다.
  //   (클라이언트가 보낸 창 번호는 위조될 수 있지만, 일반 창 클라이언트는 0 을 보내므로
  //    "세션이 남아 있어서 OP 강화가 무료" 가 되는 사고는 막힙니다.)
  function freeOf(player, win) {
    if (!player) return false
    if (ADMIN_SESSION[pkey(player)] !== true) return false
    if (!isOp(player)) return false
    var w = adminWinOf(player)
    if (w <= 0) return false
    if (win !== undefined && win !== null) {
      if (Number(win) !== w) return false
    }
    return true
  }

  function clearAdminSession(player) {
    if (!player) return
    delete ADMIN_SESSION[pkey(player)]
    ADMIN_WIN[pkey(player)] = 0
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

  // 지금 이 플레이어의 감정이 무료인지 (/감정 관리 세션 + OP 권한, 둘 다 필요)
  function appraiseFreeOf(player) {
    if (!player) return false
    if (APPRAISE_ADMIN_SESSION[pkey(player)] !== true) return false
    return isOp(player)
  }

  function setAppraiseAdminSession(player) {
    if (!player) return
    APPRAISE_ADMIN_SESSION[pkey(player)] = true
  }

  function clearAppraiseAdminSession(player) {
    if (!player) return
    delete APPRAISE_ADMIN_SESSION[pkey(player)]
  }

  function clearAllAdminSessions(player) {
    clearAdminSession(player)
    clearEngraveAdminSession(player)
    clearAppraiseAdminSession(player)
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
  //   창을 열 때마다 창 번호를 하나 올린다 (그 번호가 무료 판정의 열쇠).
  function openAdminForge(player, msg) {
    if (!player) return
    ADMIN_SESSION[pkey(player)] = true
    ADMIN_WIN[pkey(player)] = adminWinOf(player) + 1
    lastBlock[pkey(player)] = null
    sendForge(player, msg || '관리자 무료 강화 창입니다 — 이 창에서만 재료·골드 없이 강화합니다. (각인 무료는 /각인 관리 창에서만)')
  }

  // 일반 강화창 열기 — 무료 세션을 먼저 지우는 유일한 문 (OP여도 재료·골드 필요)
  //   /강화 · 모루 3종 우클릭이 모두 이 함수를 지난다. 무료 판정은 세션(ADMIN_SESSION)과
  //   창 번호(ADMIN_WIN)를 함께 보므로, 여기서 세션을 지우고 번호를 0 으로 만들면
  //   OP여도 freeOf() 가 false 가 된다.
  function openForgeNormal(player, msg) {
    if (!player) return
    clearAllAdminSessions(player)
    sendForge(player, msg || '')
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
  // win 은 지금 열린 창 번호입니다 — 클라이언트는 이 값을 강화·수리 요청에 그대로 되돌려 보내고,
  // 서버는 그 번호가 관리자 창 번호와 같을 때만 무료로 처리합니다 (옛 세션·일반 창 차단).
  function sendForge(player, msg, res) {
    if (!player) return
    // 점검 중 비OP에게는 어떤 경로로도 창을 열지 않는다 (모루·지급 등 포함하는 최종 가드)
    if (blockIfMaintenance(player, FORGE_MAINTENANCE_KEY, '강화')) return
    // 창을 열 때 이미 강화된 도구(예전 저장분 포함)의 채굴 속도 컴포넌트를 맞춘다
    syncAllMine(player)
    // 강화 창이 열리면 각인 관리자 무료 세션은 끝난다 (다른 창을 열면 해제)
    clearEngraveAdminSession(player)
    // 창을 열 때 각인 칸(fsys_seal) ↔ 실제 인첸트 컴포넌트를 먼저 맞춰 둔다
    try { syncEnchantComponents(player) } catch (eSy) {}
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
      win: freeOf(player) ? adminWinOf(player) : 0,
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
  // 강화 / 수리 / 잠금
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

  function commitState(player, key, stack, enh, lock, grade, slots) {
    var prev = stateOf(stack)
    var written = writeForge(stack, enh, lock, grade, slots)
    if (!written) {
      var rebuilt = rebuildStack(stack, enh, lock, grade, slots)
      if (!rebuilt || !setStackAt(player, key, rebuilt)) return false
      stack = rebuilt
    }
    // 실제 마법부여 컴포넌트도 같은 내용으로 맞춘다 (바닐라 효과·툴팁은 이걸로 계산)
    //   ⚠ 실패를 삼키면 '툴팁엔 보이는데 효과는 없는' 장비가 된다 (2026-12-15 버그).
    //     실패하면 칸(custom_data)도 이전 값으로 되돌리고 false 를 돌려준다 → 호출측이 재료를 돌려준다.
    if (!applyEnchantComponent(player, stack, slots, prev.slots)) {
      try { writeForge(stack, prev.enh, prev.lock, prev.grade, prev.slots) } catch (eRb) {}
      try { applyEnchantComponent(player, stack, prev.slots, slots) } catch (eRb2) {}
      return false
    }
    // 도구면 채굴 속도(ATTRIBUTE_MODIFIERS)도 같은 단계로 맞춘다
    syncMineAttr(stack, { itemId: itemIdOf(stack), enh: enh, slots: slots })
    return true
  }

  function runEnhance(player, key, useProtect, useLuck, useDown, expectId, minigameBonus, win) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다. 인벤토리를 확인해 주세요.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.'); return }
    var state = stateOf(stack)
    if (state.lock) { sendForge(player, '잠긴 장비입니다. [잠금] 탭에서 먼저 풀어 주세요.'); return }
    if (state.enh >= F.MAX_ENH) { sendForge(player, '이미 +' + F.MAX_ENH + ' 최고 단계입니다.'); return }
    var cat = S.categoryOf(state.itemId)
    if (!cat) { sendForge(player, '강화할 수 없는 아이템입니다.'); return }

    var adminFree = freeOf(player, win)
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
      okWrite = commitState(player, key, stack, res.level, state.lock, state.grade, state.slots)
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
    // 서버 전체 채팅 공지 — 파괴는 항상, 성공은 목표 6강(+5 → +6) 이상만
    if (res.outcome === 'destroy') {
      safe('announce_destroy', function () { announceDestroy(player, lv, state.itemId, state.grade) })
    } else if (res.outcome === 'success' && res.level >= SUCCESS_ANNOUNCE_MIN) {
      safe('announce_success', function () { announceSuccess(player, lv, res.level, state.itemId, state.grade) })
    }
  }

  // 파괴된 장비를 슬롯에서 확실히 지운다
  //   setCount(0) → 빈 스택으로 교체 → setChanged + 컨테이너 동기화 → 빈 칸인지 재확인
  var McEquipSlot = null
  try { McEquipSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eEq) { McEquipSlot = null }

  // 인벤토리 칸 → EquipmentSlot
  //   1.21.1 플레이어 인벤토리는 36 발 · 37 다리 · 38 가슴 · 39 머리 · 40 왼손이다.
  //   ⚠ 2026-12-16 수정: 예전 표는 36 을 머리, 39 를 발로 잡고 있어서
  //     부츠가 터지면 투구가, 흉갑이 터지면 각반이 함께 사라졌다.
  //     (Player.setItemSlot(HEAD, …) 는 39번 칸에 쓴다 — 파괴된 칸이 아닌 다른 갑옷이 지워졌다.)
  var EQUIP_SLOT_OF_INV = {}
  if (McEquipSlot) {
    try {
      EQUIP_SLOT_OF_INV[36] = McEquipSlot.FEET
      EQUIP_SLOT_OF_INV[37] = McEquipSlot.LEGS
      EQUIP_SLOT_OF_INV[38] = McEquipSlot.CHEST
      EQUIP_SLOT_OF_INV[39] = McEquipSlot.HEAD
      EQUIP_SLOT_OF_INV[40] = McEquipSlot.OFFHAND
    } catch (eMap) {}
  }

  function airStack() {
    try { return Item.of('minecraft:air') } catch (e) {}
    return null
  }

  // 칸이 비었는지 — isEmpty() 가 안 먹는 환경(공기 스택이 남는 경우)까지 본다
  function slotCleared(st) {
    if (!st) return true
    try { if (st.isEmpty()) return true } catch (e) {}
    var id = ''
    try { id = itemIdOf(st) } catch (e2) {}
    if (!id || id === 'minecraft:air' || id === 'air') return true
    try { if (Number(st.count) <= 0) return true } catch (e3) {}
    return false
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
    // ③ 장비 칸만 장비 슬롯으로도 한 번 더 밀어 준다 (발 36 · 다리 37 · 가슴 38 · 머리 39 · 왼손 40)
    try {
      if (McEquipSlot && air) {
        var eq = EQUIP_SLOT_OF_INV[idx]
        if (eq) player.setItemSlot(eq, air)
      }
    } catch (e3) {}
    // ④ 변경 알림
    try { inv.setChanged() } catch (e4) {}
    syncInv(player)
    // ⑤ 정말 비었는지 확인 — 아니면 한 번 더
    var gone = false
    try { gone = slotCleared(inv.getItem(idx)) } catch (e5) {}
    if (!gone) {
      try {
        var blank = airStack()
        if (blank) inv.setItem(idx, blank)
      } catch (e6) {}
      syncInv(player)
      try { gone = slotCleared(inv.getItem(idx)) } catch (e7) { gone = false }
    }
    return gone
  }

  function itemNameOf(id) {
    var st = null
    try { st = Item.of(id) } catch (e) {}
    if (st && !isEmptyStack(st)) {
      try { return String(st.getHoverName().getString()) } catch (e2) {}
    }
    return String(id)
  }

  // ══════════════════════════════════════════════════════════════
  // 강화 파괴 전원 공지 — 파괴(destroy)에서만 나간다
  //   형락님: "강화하다 파괴되면 채팅창에 누가 몇강시도 하다 터졌다고 공지올라오게"
  //   성공·유지·하락에는 나가지 않는다 (개인 결과 알림만).
  //   예) [강화 파괴] 형락 님이 +6 → +7 강화 도전 중 [레어] 다이아몬드 검이 산산조각 났습니다!
  // ══════════════════════════════════════════════════════════════
  // 등급 → 채팅 색 이름 (Text.<색> 으로만 쓴다 — 32비트 색을 직접 넘기지 않는다)
  var GRADE_TEXT_COLOR = {
    normal: 'gray', uncommon: 'green', rare: 'aqua', epic: 'light_purple',
    unique: 'gold', legendary: 'gold', mythic: 'red', unidentified: 'gray'
  }

  function gradeTextOf(gradeId, s) {
    var gid = S.gradeIdOf(gradeId)
    var fn = GRADE_TEXT_COLOR[gid] || 'gray'
    try {
      if (Text && typeof Text[fn] === 'function') return Text[fn](String(s))
    } catch (e) {}
    return Text.of(String(s))
  }

  // 마지막 글자의 받침 유무로 조사를 고른다 (다이아몬드 검 → "이" / 방패 → "가")
  //   한글이 아닌 글자로 끝나면 "이(가)" 형태로 둔다
  function josa(word, withTail, noTail) {
    var s = String(word === undefined || word === null ? '' : word)
    if (!s) return withTail + '(' + noTail + ')'
    var c = s.charCodeAt(s.length - 1)
    if (isNaN(c) || c < 0xAC00 || c > 0xD7A3) return withTail + '(' + noTail + ')'
    return ((c - 0xAC00) % 28) !== 0 ? withTail : noTail
  }

  // ══════════════════════════════════════════════════════════════
  // 6강 이상 강화 성공 축하 공지 — 목표 단계 +6 부터 서버 전체에 알린다
  //   형락님: "6강부터는 성공할때 성공 축하 메시지 뜨게해줘"
  //   +5 이하 성공·유지·하락·파괴에는 나가지 않는다 (개인 결과 알림만).
  //   예) [강화 성공] 형락 님이 +5 → +6 [레어] 다이아몬드 검 강화에 성공했습니다! 축하합니다!
  // ══════════════════════════════════════════════════════════════
  var SUCCESS_ANNOUNCE_MIN = 6

  function announceSuccess(player, lv, nextLv, itemId, grade) {
    var srv = serverOf(player)
    if (!srv) return
    var from = S.clampInt(Number(lv) || 0, 0, F.MAX_ENH)
    var to = S.clampInt(Number(nextLv) || (from + 1), 0, F.MAX_ENH)
    if (to < SUCCESS_ANNOUNCE_MIN) return
    var who = pkey(player)
    var step = '+' + from + ' → +' + to
    var item = itemNameOf(itemId)
    var gid = S.gradeIdOf(grade)
    var tag = gid === S.GRADE_UNID ? '' : ('[' + S.gradeName(gid) + '] ')
    var line = null
    try {
      line = Text.green('[강화 성공] ')
        .append(Text.gold(who))
        .append(Text.gray(' 님이 '))
        .append(Text.yellow(step))
        .append(Text.gray(' '))
        .append(gradeTextOf(gid, tag + item))
        .append(Text.green(' 강화에 성공했습니다! 축하합니다!'))
    } catch (eC) { line = null }
    if (!line) line = Text.green('[강화 성공] ' + who + ' 님이 ' + step + ' ' + tag + item + ' 강화에 성공했습니다! 축하합니다!')
    try { srv.tell(line); return } catch (e1) {}
    // MinecraftServer.tell 이 없는 환경이면 접속자에게 직접 보낸다
    var players = onlinePlayers(srv)
    for (var i = 0; i < players.length; i++) {
      try { players[i].tell(line) } catch (e2) {}
    }
  }

  function announceDestroy(player, lv, itemId, grade) {
    var srv = serverOf(player)
    if (!srv) return
    var who = pkey(player)
    var from = S.clampInt(Number(lv) || 0, 0, F.MAX_ENH)
    var to = Math.min(F.MAX_ENH, from + 1)
    var step = '+' + from + ' → +' + to
    var item = itemNameOf(itemId)
    var gid = S.gradeIdOf(grade)
    var tag = gid === S.GRADE_UNID ? '' : ('[' + S.gradeName(gid) + '] ')
    var tail = josa(item, '이', '가') + ' 산산조각 났습니다!'
    var line = null
    try {
      line = Text.red('[강화 파괴] ')
        .append(Text.gold(who))
        .append(Text.gray(' 님이 '))
        .append(Text.yellow(step))
        .append(Text.gray(' 강화 도전 중 '))
        .append(gradeTextOf(gid, tag + item))
        .append(Text.red(tail))
    } catch (eC) { line = null }
    if (!line) line = Text.red('[강화 파괴] ' + who + ' 님이 ' + step + ' 강화 도전 중 ' + tag + item + tail)
    try { srv.tell(line); return } catch (e1) {}
    // MinecraftServer.tell 이 없는 환경이면 접속자에게 직접 보낸다
    var players = onlinePlayers(srv)
    for (var i = 0; i < players.length; i++) {
      try { players[i].tell(line) } catch (e2) {}
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 수리 — 내구도 읽기 / 가득 채우기
  //   1.21.1 은 손상도가 minecraft:damage 컴포넌트입니다. KubeJS 는 그걸
  //   damageValue / getDamageValue() / setDamageValue() 로 감싸 주므로,
  //   쓸 수 있는 경로를 순서대로 시도하고 **실제 값을 되읽어** 확인합니다.
  // ══════════════════════════════════════════════════════════════
  function itemDamageOf(st) {
    if (!st) return 0
    try {
      if (typeof st.getDamageValue === 'function') {
        var a = Number(st.getDamageValue())
        if (!isNaN(a)) return Math.max(0, Math.floor(a))
      }
    } catch (e) {}
    try {
      var b = st.damageValue
      if (b !== undefined && b !== null) {
        var n = Number(b)
        if (!isNaN(n)) return Math.max(0, Math.floor(n))
      }
    } catch (e2) {}
    return 0
  }

  function itemMaxDamageOf(st) {
    if (!st) return 0
    try {
      if (typeof st.getMaxDamage === 'function') {
        var a = Number(st.getMaxDamage())
        if (!isNaN(a) && a > 0) return Math.floor(a)
      }
    } catch (e) {}
    try {
      var b = st.maxDamage
      if (b !== undefined && b !== null) {
        var n = Number(b)
        if (!isNaN(n) && n > 0) return Math.floor(n)
      }
    } catch (e2) {}
    try {
      var it = st.item
      if (it) {
        var m = Number(it.maxDamage)
        if (!isNaN(m) && m > 0) return Math.floor(m)
      }
    } catch (e3) {}
    return 0
  }

  // 내구도를 가득 채운다 — 손상도만 0 으로 (다른 컴포넌트는 건드리지 않는다)
  function repairStackToFull(st) {
    if (isEmptyStack(st)) return false
    if (itemMaxDamageOf(st) <= 0) return false
    if (itemDamageOf(st) <= 0) return true
    var paths = []
    paths.push(function () { if (typeof st.setDamageValue === 'function') st.setDamageValue(0) })
    paths.push(function () { st.damageValue = 0 })
    paths.push(function () { if (typeof st.setDamage === 'function') st.setDamage(0) })
    paths.push(function () { st.set('minecraft:damage', 0) })
    paths.push(function () { st.remove('minecraft:damage') })
    for (var i = 0; i < paths.length; i++) {
      try { paths[i]() } catch (e) {}
      if (itemDamageOf(st) <= 0) return true
    }
    return itemDamageOf(st) <= 0
  }

  function runLock(player, key, wantLock, expectId) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    var state = stateOf(stack)
    if (!commitState(player, key, stack, state.enh, !!wantLock, state.grade, state.slots)) {
      sendForge(player, '잠금 상태를 저장하지 못했습니다.')
      return
    }
    sendForge(player, (wantLock ? '잠금 설정: ' : '잠금 해제: ') + itemNameOf(state.itemId))
  }

  // ══════════════════════════════════════════════════════════════
  // 수리 — 손상된 장비의 내구도를 100% 로 (강화·각인·잠금은 그대로)
  //   · 잠긴 장비도 수리할 수 있다 (잠금은 강화·각인만 막는다)
  //   · 비용은 서버가 실제 아이템(damage/maxDamage/강화/등급)으로 다시 계산한다
  // ══════════════════════════════════════════════════════════════
  function runRepair(player, key, expectId, win) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다. 인벤토리를 확인해 주세요.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.'); return }
    var maxDmg = itemMaxDamageOf(stack)
    if (maxDmg <= 0) { sendForge(player, '내구도가 없는 아이템은 수리할 수 없습니다.'); return }
    var dmgBefore = Math.min(maxDmg, itemDamageOf(stack))
    var state = stateOf(stack)
    var quote = S.repairQuote(state.itemId, dmgBefore, maxDmg, state.enh, state.grade)
    if (dmgBefore <= 0 || !quote.ok) {
      sendForge(player, '수리할 필요가 없습니다 — 내구도가 가득 찼습니다. (' + maxDmg + ' / ' + maxDmg + ')')
      return
    }

    var adminFree = freeOf(player, win)
    var goldPlan = null
    if (!adminFree) {
      var gi = goldInfo(player)
      goldPlan = planGold(player, quote.gold)
      if (!goldPlan.ok) {
        sendForge(player, '금액이 부족합니다 — 필요 ' + S.goldText(quote.gold) + '원 / 보유 ' + S.goldText(gi.total) + '원')
        return
      }
      if (!payGold(player, goldPlan)) { sendForge(player, '금액을 차감하지 못했습니다. (은행/금 주괴 확인)'); return }
    }

    var okRepair = repairStackToFull(stack)
    if (okRepair) {
      setStackAt(player, key, stack)
      syncInv(player)
      var after = stackAt(player, key)
      if (!after || itemDamageOf(after) > 0) {
        if (after) repairStackToFull(after)
        after = stackAt(player, key)
        okRepair = !!after && itemDamageOf(after) <= 0
        syncInv(player)
      }
      if (okRepair) {
        // 강화·잠금·등급·각인 칸이 그대로인지 한 번 더 본다 (사라졌으면 되살린다)
        var afterState = stateOf(after)
        var same = (afterState.enh === state.enh) && (afterState.lock === state.lock) &&
          (afterState.grade === state.grade) &&
          (S.encodeSlots(afterState.slots) === S.encodeSlots(state.slots))
        if (!same) {
          commitState(player, key, after, state.enh, state.lock, state.grade, state.slots)
          syncInv(player)
        }
      }
    }
    if (!okRepair) {
      if (!adminFree) refundGold(player, goldPlan)
      sendForge(player, '내구도를 복구하지 못했습니다.' + (adminFree ? '' : ' (수리비는 돌려드렸습니다)'))
      return
    }

    syncInv(player)
    refreshPlayer(player)
    var costTxt = adminFree ? '무료' : (S.goldText(quote.gold) + '원')
    var msg = '수리 완료!  ' + itemNameOf(state.itemId) + '  ' + maxDmg + ' / ' + maxDmg + ' (100%)  ·  ' + costTxt
    if (adminFree) msg += '  [관리자 무료]'
    sendForge(player, msg, { outcome: 'repair', from: -1, to: -1 })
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
  // KubeJS 의 CompoundTag 는 data[key] 로 Tag 객체를 돌려줍니다 (숫자 0 도 truthy).
  //   그래서 예전 마지막 줄 `Boolean(data[key])` 는 **키가 있기만 하면 true** 였고,
  //   클라이언트가 protect:0 / luck:0 / lock:0 / freeAdmin:0 을 보내도 전부 켜진 것으로 읽혔습니다.
  //   (2026-12-15 형락님 "강화는 아직도 관리자 무료가 걸려있어" — 무료 표시가 항상 켜져 있던 원인)
  //   지금은 '값'만 본다: getDouble/getInt 가 0 이 아니거나, getBoolean 이 true 이거나,
  //   리터럴 true·1·'1'·'true' 일 때만 참.
  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key)) !== 0) return true } catch (e) {}
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key) === true) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key)) !== 0) return true } catch (e3) {}
    try {
      var v = data[key]
      return v === true || v === 1 || v === '1' || v === 'true'
    } catch (e4) {}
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
      nbtBool(event.data, 'downProtect'), nbtStr(event.data, 'item'), nbtNum(event.data, 'bonus', 0), nbtNum(event.data, 'win', 0))
  }))

  // 「분해」는 없어졌습니다 (2026-12-15) — 구버전 클라이언트 패킷이 오더라도
  // 아이템을 꺼내거나 재료·경험치를 지급하지 않고 안내만 합니다.
  NetworkEvents.dataReceived('forge:disassemble', event => safe('disassemble', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    sendForge(event.player, '분해 기능은 없어졌습니다. 모루에서는 강화·수리·잠금만 쓸 수 있습니다.')
  }))

  NetworkEvents.dataReceived('forge:lock', event => safe('lock', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    runLock(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'lock'), nbtStr(event.data, 'item'))
  }))

  // 수리 — 손상된 장비만. 점검 모드는 강화와 같은 문.
  NetworkEvents.dataReceived('forge:repair', event => safe('repair', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    runRepair(event.player, nbtStr(event.data, 'key'), nbtStr(event.data, 'item'), nbtNum(event.data, 'win', 0))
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
      player.tell(Text.gold('[Forge] 바닐라 모루는 사용할 수 없습니다. 모루를 우클릭해 강화·수리·잠금을 이용해 주세요.'))
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 블록 우클릭 · 명령어
  // ══════════════════════════════════════════════════════════════
  // ── 바닐라 창 차단 (2026-12-15 근본 수정) ───────────────────────────
  //  규칙 1: cancel 은 절대 try/catch 로 감싸지 않는다.
  //          (KubeJS 의 cancel 은 EventExit 예외를 던지고, 감싸면 그 예외가 먹혀
  //           취소가 사라진다 — 바닐라 창이 뜨던 진짜 원인)
  //  규칙 2: cancel 은 핸들러의 마지막 문장이어야 한다 (그 뒤 코드는 실행되지 않는다).
  //  규칙 3: 규칙 1·2 위에 NeoForge 원본 이벤트용 하드 가드(installClickGuard)를 둔다.
  function cancelEvent(event) {
    event.cancel()
  }

  // 블록 id — NeoForge 원본 이벤트에서 지금 클릭한 블록의 '네임스페이스:이름' 을 얻는다.
  //  (레벨이 어느 쪽이든 동작하도록 경로를 세 개 준다 — 하나라도 걸리면 충분하다)
  function blockIdAt(event) {
    var lb = null
    try { lb = event.getLevel().kjs$getBlock(event.getPos()) } catch (e0) { lb = null }
    if (lb) {
      try { var a = String(lb.kjs$getId()); if (a && a.indexOf(':') > 0) return a } catch (e1) {}
      try { var b = String(lb.id); if (b && b.indexOf(':') > 0) return b } catch (e2) {}
    }
    try {
      var k = String(event.getLevel().getBlockState(event.getPos()).getBlock().kjs$getKey().location())
      if (k && k.indexOf(':') > 0) return k
    } catch (e3) {}
    return ''
  }

  // NeoForge 원본 PlayerInteractEvent$RightClickBlock 에 '바닐라 사용 금지'를 못 박는다.
  //   · LOWEST = KubeJS rightClicked(창 열기)가 먼저 돌고 맨 마지막에 온다.
  //   · KubeJS 쪽에서 이미 취소됐다면 이 리스너는 호출되지 않는다(목적은 이미 달성).
  //   · setCanceled(true) 는 바이트코드에서 useBlock/useItem 까지 FALSE 로 넣는다
  //     (NeoForge 21.1.268 RightClickBlock.setCanceled 확인).
  function installClickGuard(blockIds) {
    var RC = null
    var EP = null
    var TS = null
    try { RC = Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock') } catch (e1) { RC = null }
    try { EP = Java.loadClass('net.neoforged.bus.api.EventPriority') } catch (e2) { EP = null }
    try { TS = Java.loadClass('net.neoforged.neoforge.common.util.TriState') } catch (e3) { TS = null }
    if (!RC || !EP || !TS) {
      console.error('[Forge] 바닐라 창 차단 가드를 등록하지 못했습니다 (NeoForge 클래스 로드 실패)')
      return false
    }
    var want = {}
    var i = 0
    for (i = 0; i < blockIds.length; i++) want[blockIds[i]] = 1
    try {
      NativeEvents.onEvent(EP.LOWEST, RC, event => {
        var id = blockIdAt(event)
        if (!id || !want[id]) return
        try { event.setUseBlock(TS.FALSE) } catch (eB) {}
        try { event.setUseItem(TS.FALSE) } catch (eI) {}
        try { event.setCanceled(true) } catch (eC) {}
      })
      return true
    } catch (eR) {
      console.error('[Forge] 바닐라 창 차단 가드 등록 실패: ' + eR)
      return false
    }
  }

  // 양손에 대해 rightClicked 가 따로 오므로, 창은 주손(MAIN_HAND)에서만 연다.
  function isMainHand(event) {
    try {
      var h = String(event.hand)
      if (h.indexOf('OFF') >= 0) return false
      return true
    } catch (e) { return true }
  }

  function isShift(player) {
    try { if (typeof player.isShiftKeyDown === 'function') return Boolean(player.isShiftKeyDown()) } catch (e) {}
    try { return Boolean(player.shiftKeyDown) } catch (e2) {}
    return false
  }

  var ANVILS = ['minecraft:anvil', 'minecraft:chipped_anvil', 'minecraft:damaged_anvil']

  // 0차 방어 — 바닐라 창이 열리면 안 되는 블록 전체(모루 3종 + 마법부여대 + 숫돌)에
  //   NeoForge 원본 이벤트 하드 가드를 건다. Forge_Server 가 로드되면 세 창 모두 이 가드를 쓴다.
  installClickGuard(ANVILS.concat(['minecraft:enchanting_table', 'minecraft:grindstone']))

  ANVILS.forEach(function (blockId) {
    BlockEvents.rightClicked(blockId, event => {
      // 창 열기 → 그 다음 취소. cancel 은 예외로 핸들러를 끝내므로 반드시 마지막.
      if (isMainHand(event)) {
        safe('anvil_click', () => {
          var player = event.player
          if (!player) return
          // Shift 를 눌러도 바닐라로 빠지지 않고 같은 강화 창을 연다.
          // 모루로 여는 창은 일반 창이라 OP여도 재료가 필요하다 (openForgeNormal 이 세션 해제).
          rememberBlock(player, event.block, 'anvil')
          openForgeNormal(player, '')
        })
      }
      cancelEvent(event)   // ← 바닐라 모루창(AnvilMenu) 차단 — 여기서 핸들러가 끝난다
    })
  })

  // 마법부여대 우클릭(각인 창)은 Engrave_Server_v2.js 가 담당합니다.

  // ══════════════════════════════════════════════════════════════
  // 명령어 — /강화  /강화 관리(OP)   (/각인 은 Engrave_Server_v2.js)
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
    if (!commitState(player, 'inv:' + hotbarIndex(player), st, 0, false, S.GRADE_UNID, S.emptySlots())) {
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
      // 일반 창 — OP여도 재료가 필요하다 (openForgeNormal 이 관리자 세션을 지운다)
      lastBlock[pkey(p)] = null
      openForgeNormal(p, '')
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

    // /각인 명령은 Engrave_Server_v2.js 가 등록합니다.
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
    // 채굴 속도는 기본적으로 **아이템** ATTRIBUTE_MODIFIERS 로 건다 (아래 syncMineAttr).
    // 이 줄은 그 경로를 못 쓰는 환경에서만 쓰는 대체 경로입니다.
    // 이름 주의: 1.21.1 Attributes 의 실제 필드는 BLOCK_BREAK_SPEED 이고
    //   PLAYER_BLOCK_BREAK_SPEED 라는 필드는 없습니다 (예전 코드가 이걸 읽어
    //   조용히 아무 모디파이어도 걸지 않았습니다 — 2026-12-16 형락님 제보).
    { id: 'forge_mine', attr: 'BLOCK_BREAK_SPEED', key: 'minePct', op: 'ADD_MULTIPLIED_BASE' }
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

  // ══════════════════════════════════════════════════════════════
  // 도구 채굴 속도 — 아이템의 ATTRIBUTE_MODIFIERS 에 직접 넣는다
  //   (2026-12-16 형락님 "강화가 되어있는데 채굴효율 이 없어 적혀만 있고")
  //
  //   1.21.1 실측 (client.jar 바이트코드 + Mojang 공식 매핑)
  //     · Attributes 에는 BLOCK_BREAK_SPEED(player.block_break_speed, 기본 1.0) 와
  //       MINING_EFFICIENCY(player.mining_efficiency, 기본 0.0) 가 있고
  //       PLAYER_BLOCK_BREAK_SPEED 라는 필드는 없다 → 예전 코드는 없는 필드를 읽어
  //       아무 모디파이어도 걸지 않았다 (툴팁 숫자만 올라가던 원인).
  //     · Player.getDestroySpeed(BlockState) 는
  //         f = 도구 기본 속도
  //         if (f > 1) f += MINING_EFFICIENCY     ← 더하기 (기본 0)
  //         f *= BLOCK_BREAK_SPEED                ← 곱하기 (기본 1) ← '채굴 +X%' 는 이쪽
  //       이므로 +20강(채굴 +120%)은 BLOCK_BREAK_SPEED 에 ADD_MULTIPLIED_BASE 1.2 다.
  //     · BlockBehaviour$BlockStateBase.getDestroyProgress() = getDestroySpeed() / 경도 / (30|100)
  //       이라 이 값이 그대로 블록을 캐는 속도가 된다.
  //     · LivingEntity.detectEquipmentUpdates() 가 장비 스택을 컴포넌트까지 비교해
  //       달라졌을 때만 다시 걸기 때문에, 스택의 컴포넌트를 고치면 다음 틱에 반영된다.
  //   · EquipmentSlotGroup.MAINHAND — 그 도구를 들었을 때만 걸린다.
  //   · 이 경로를 못 쓰는 환경에서만 refreshPlayer 가 플레이어 속성으로 대신 건다
  //     (둘을 같이 걸면 두 배가 되므로 한쪽만 쓴다).
  // ══════════════════════════════════════════════════════════════
  var MI = { tried: false, ok: false }
  var McItemAttrMods = null
  var McItemAttrEntry = null
  var McSlotGroup = null
  var McArrayList = null
  var MINE_MOD_ID = 'kubejs:forge_mine'

  function miInit() {
    if (MI.tried) return MI.ok
    MI.tried = true
    try {
      if (!aInit() || !jInit()) { MI.ok = false; return false }
      McItemAttrMods = Java.loadClass('net.minecraft.world.item.component.ItemAttributeModifiers')
      McItemAttrEntry = Java.loadClass('net.minecraft.world.item.component.ItemAttributeModifiers$Entry')
      McSlotGroup = Java.loadClass('net.minecraft.world.entity.EquipmentSlotGroup')
      McArrayList = Java.loadClass('java.util.ArrayList')
      MI.ok = !!(McItemAttrMods && McItemAttrEntry && McSlotGroup && McArrayList &&
        McDataComponents && McModifier && McOperation && McRL)
      if (!MI.ok) console.error('[Forge] 아이템 속성 클래스가 일부 없습니다 — 도구 채굴 속도가 꺼집니다')
    } catch (e) {
      MI.ok = false
      console.error('[Forge] 아이템 속성 클래스 로드 실패(도구 강화 채굴 속도가 꺼집니다): ' + e)
    }
    return MI.ok
  }

  function rlOf(id) {
    if (!aInit()) return null
    try { return McRL.parse(id) } catch (e) {}
    return null
  }

  function attrHolderOf(name) {
    if (!aInit()) return null
    var h = null
    try { h = McAttributes[name] } catch (e) { h = null }
    if (!h) warnOnce('attr:' + name, '속성 없음: ' + name)
    return h || null
  }

  // List<Entry> → 보통 배열 (Rhino 에서는 size()/get(i) 로만 읽는다)
  function modsListOf(mods) {
    var out = []
    if (!mods) return out
    var list = null
    try { list = mods.modifiers() } catch (e) { list = null }
    if (!list) return out
    var n = 0
    try { n = Number(list.size()) } catch (e2) { n = 0 }
    for (var i = 0; i < n; i++) {
      var en = null
      try { en = list.get(i) } catch (e3) { en = null }
      if (en) out.push(en)
    }
    return out
  }

  function entryModIdOf(entry) {
    var m = null
    try { m = entry.modifier() } catch (e) { m = null }
    if (!m) return ''
    try { return String(m.id()) } catch (e2) {}
    return ''
  }

  // 도구 한 자루의 ATTRIBUTE_MODIFIERS 를 강화 단계에 맞춘다.
  //   · 우리가 넣은 kubejs:forge_mine 만 지우고 다시 넣는다
  //     (기본 컴포넌트의 공격력·공격 속도 줄은 그대로 둔다)
  //   · 강화 0 이면 우리 것만 빼서 원래 도구로 되돌린다
  //   반환: 0 = 아이템 경로를 못 씀 / 1 = 이미 맞음 (아무것도 안 씀) / 2 = 고쳤음
  function syncMineAttr(st, state) {
    if (!miInit()) return 0
    if (isEmptyStack(st)) return 0
    var s = state || stateOf(st)
    if (S.categoryOf(s.itemId) !== 'tool') return 0
    var show = true
    var cur = null
    try { cur = st.get(McDataComponents.ATTRIBUTE_MODIFIERS) } catch (e1) { cur = null }
    if (cur) {
      try { show = !!cur.showInTooltip() } catch (e2) { show = true }
    }
    var keep = []
    var list = modsListOf(cur)
    var have = -1
    for (var i = 0; i < list.length; i++) {
      if (entryModIdOf(list[i]) === MINE_MOD_ID) {
        have = 0
        try { have = Number(list[i].modifier().amount()) } catch (e3) { have = 0 }
        continue
      }
      keep.push(list[i])
    }
    var pct = S.bonusOf('tool', s.enh, s.slots).minePct
    var amount = Math.round(Number(pct) * 100) / 10000
    if (!(amount > 0)) amount = 0
    if (amount <= 0 && have < 0) return 1               // 넣을 것도 뺄 것도 없다
    if (amount > 0 && have >= 0 && Math.abs(have - amount) < 0.000001) return 1  // 이미 맞다
    var jl = new McArrayList()
    for (var k = 0; k < keep.length; k++) jl.add(keep[k])
    if (amount > 0) {
      var holder = attrHolderOf('BLOCK_BREAK_SPEED')
      var rl = rlOf(MINE_MOD_ID)
      var op = null
      try { op = McOperation.ADD_MULTIPLIED_BASE } catch (e4) { op = null }
      var group = null
      try { group = McSlotGroup.MAINHAND } catch (e5) { group = null }
      if (!holder || !rl || !op || !group) {
        warnOnce('mine_parts', '채굴 속도 모디파이어 재료를 만들지 못했습니다(속성/슬롯)')
        return 0
      }
      var mod = null
      var entry = null
      try { mod = new McModifier(rl, amount, op) } catch (e6) { mod = null }
      if (mod) {
        try { entry = new McItemAttrEntry(holder, mod, group) } catch (e7) { entry = null }
      }
      if (!entry) { warnOnce('mine_entry', '채굴 속도 모디파이어를 만들지 못했습니다'); return 0 }
      jl.add(entry)
    }
    var next = null
    try { next = new McItemAttrMods(jl, show) } catch (e8) { next = null }
    if (!next) { warnOnce('mine_mods', 'ATTRIBUTE_MODIFIERS 컴포넌트를 만들지 못했습니다'); return 0 }
    try {
      st.set(McDataComponents.ATTRIBUTE_MODIFIERS, next)
    } catch (e9) {
      warnOnce('mine_set', 'ATTRIBUTE_MODIFIERS 저장 실패: ' + e9)
      return 0
    }
    // 되읽어 확인 — 저장이 안 되는 환경이면 플레이어 속성 대체 경로로 넘긴다
    var back = null
    try { back = st.get(McDataComponents.ATTRIBUTE_MODIFIERS) } catch (e10) { back = null }
    var bl = modsListOf(back)
    var seen = -1
    for (var q = 0; q < bl.length; q++) {
      if (entryModIdOf(bl[q]) === MINE_MOD_ID) {
        seen = 0
        try { seen = Number(bl[q].modifier().amount()) } catch (e11) { seen = 0 }
      }
    }
    if (amount <= 0) return (back && seen < 0) ? 2 : 0
    if (!back || seen < 0) return 0
    return (Math.abs(seen - amount) < 0.000001) ? 2 : 0
  }

  // 손에 든 도구 하나 (틱마다) — 0 이면 아이템 경로를 못 쓰니 플레이어 속성으로 대신 건다
  function syncMainhandMine(player) {
    if (!miInit()) return 0
    var mh = null
    try { mh = player.mainHandItem } catch (e) { return 0 }
    if (isEmptyStack(mh)) return 0
    if (S.categoryOf(itemIdOf(mh)) !== 'tool') return 0
    return syncMineAttr(mh)
  }

  // 창을 열 때 · 이미 강화된 도구(예전 저장분 포함)를 한 번 맞춘다
  function syncAllMine(player) {
    if (!miInit()) return
    var inv = invOf(player)
    if (!inv) return
    var dirty = false
    for (var i = 0; i < INV_SIZE; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st)) continue
      if (S.categoryOf(itemIdOf(st)) !== 'tool') continue
      if (syncMineAttr(st) === 2) {
        try { inv.setItem(i, st) } catch (e2) {}
        dirty = true
      }
    }
    if (dirty) syncInv(player)
  }

  function wornStacks(player) {
    var out = []
    try { if (!isEmptyStack(player.headArmorItem)) out.push(player.headArmorItem) } catch (e1) {}
    try { if (!isEmptyStack(player.chestArmorItem)) out.push(player.chestArmorItem) } catch (e2) {}
    try { if (!isEmptyStack(player.legsArmorItem)) out.push(player.legsArmorItem) } catch (e3) {}
    try { if (!isEmptyStack(player.feetArmorItem)) out.push(player.feetArmorItem) } catch (e4) {}
    return out
  }

  // 지금 착용/장착 상태에서 나오는 강화 보너스 (각인 효과는 바닐라 인첸트가 계산)
  function gearBonus(player) {
    var out = { atk: 0, armor: 0, minePct: 0 }
    var mh = null
    try { mh = player.mainHandItem } catch (e) {}
    if (!isEmptyStack(mh)) {
      var st = stateOf(mh)
      var cat = S.categoryOf(st.itemId)
      var b = S.bonusOf(cat, st.enh, st.slots)
      out.atk += b.atk
      out.minePct += b.minePct
    }
    var worn = wornStacks(player)
    for (var i = 0; i < worn.length; i++) {
      var ws = stateOf(worn[i])
      var wb = S.bonusOf('armor', ws.enh, ws.slots)
      out.armor += wb.armor
    }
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
    // 채굴 속도 — 아이템 ATTRIBUTE_MODIFIERS 는 스택이 바뀌면 MC 가 다시 걸지만,
    //   갓 들게 된 도구·예전 저장분은 컴포넌트가 비어 있으므로 여기서 맞춘다.
    //   (이미 맞으면 syncMineAttr 이 아무것도 쓰지 않는다)
    var mineRes = syncMainhandMine(player)
    if (mineRes === 2) { try { syncInv(player) } catch (eMineSync) {} }
    var sig = b.atk + '/' + b.armor + '/' + b.minePct
    var key = pkey(player)
    if (!force && APPLIED[key] === sig) return
    APPLIED[key] = sig
    ATTR_OK.attack = applyAttr(player, ATTR_SPECS[0], b.atk)
    ATTR_OK.armor = applyAttr(player, ATTR_SPECS[1], b.armor)
    // 채굴 속도 — 아이템 컴포넌트가 1순위, 그 경로를 못 쓰면 플레이어 속성으로 대신 건다
    //   (둘 다 걸리면 두 배가 되므로, 아이템으로 걸었으면 플레이어 쪽은 지운다)
    if (mineRes > 0) ATTR_OK.mine = applyAttr(player, ATTR_SPECS[2], 0)
    else ATTR_OK.mine = applyAttr(player, ATTR_SPECS[2], b.minePct / 100)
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
      // 예전 버전에서 각인한 장비(칸만 있고 실제 인첸트 컴포넌트가 빈 것)를 접속할 때 되살린다
      syncEnchantComponents(event.player)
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
    // 5초마다: 각인 칸(fsys_seal)과 실제 인첸트 컴포넌트가 어긋난 장비를 되살린다
    //   (맞는 장비는 읽기만 하고 아무것도 쓰지 않는다)
    if (player.age % 100 === 0) syncEnchantComponents(player)
  }))

  // ══════════════════════════════════════════════════════════════
  // 강화 수치의 마지막 보정 — 속성(AttributeModifier)이 안 먹는 환경에서만 직접 계산
  //   (각인은 진짜 마법부여라서 이 파일이 손대지 않습니다)
  // ══════════════════════════════════════════════════════════════
  // 1.21.1 EntityEvents.beforeHurt 의 이벤트 객체는 getDamage()/setDamage(float) 를 씁니다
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

  // 때린 주체 찾기 — source.getEntity()(때린 주체) → getDirectEntity()(화살·폭발 등) 순서
  function attackerOf(source) {
    if (!source) return null
    var e = null
    try { e = source.getEntity() } catch (e1) { e = null }
    if (e) return e
    try { e = source.getDirectEntity() } catch (e2) { e = null }
    return e || null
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
    if (dmg <= 0) return

    // ── 맞는 쪽이 플레이어: 방어력 속성이 안 먹으면 1포인트 4% 감소로 직접 계산 ──
    var isTargetPlayer = false
    try { isTargetPlayer = target.isPlayer() } catch (e3) { isTargetPlayer = false }
    if (isTargetPlayer) {
      var bT = gearBonus(target)
      if (bT.armor > 0 && ATTR_OK.armor === false) {
        var cut = Math.min(0.8, bT.armor * 0.04)
        dmg = dmg * (1 - cut)
        setDamage(event, dmg)
      }
    }

    if (!attacker || attacker === target) return
    var isAttackerPlayer = false
    try { isAttackerPlayer = attacker.isPlayer() } catch (e5) { isAttackerPlayer = false }
    if (!isAttackerPlayer) return

    // ── 때리는 쪽이 플레이어: 강화 공격력이 속성으로 안 붙을 때만 직접 더한다 ──
    var b = gearBonus(attacker)
    if (b.atk > 0 && ATTR_OK.attack === false) {
      var out = dmg + b.atk
      if (!setDamage(event, out)) warnOnce('dmg_set', '피해량 조절 실패')
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // ForgeCore — Engrave_Server_v2.js 가 호출 시점에 조회해 쓰는 공통 헬퍼
  //   (로드 순서와 무관하게, 각인 쪽은 global.ForgeCore 를 그때그때 읽습니다.
  //    여기에 없는 헬퍼를 각인 쪽에 복사해 만들지 마세요 — 저장 키/검증이 갈라집니다)
  //
  //   ⚠ KubeJS 1.21 은 **startup 스크립트에서만** global 의 키를 만들 수 있습니다.
  //      예전처럼 여기서 `global.ForgeCore = {...}` 라고 쓰면
  //      "'global' cannot be assigned to in client or server scripts" 로
  //      **이 스크립트 전체가 로드 실패**해서 모루·각인·감정이 전부 죽었습니다(2026-12-15).
  //      → 빈 객체는 Forge_Shared_v5.js(startup)가 만들고, 여기서는 그 객체의
  //        속성만 채웁니다. (키 추가가 아니라 속성 변경이라 서버 스크립트에서도 허용)
  // ══════════════════════════════════════════════════════════════
  var CORE_BOX = null
  try { CORE_BOX = global.ForgeCore } catch (eCoreBox) { CORE_BOX = null }
  if (!CORE_BOX) {
    console.error('[Forge] global.ForgeCore 가 없습니다 — kubejs/startup_scripts/Forge_Shared_v5.js 를 함께 넣고 서버를 재시작해 주세요. (각인·감정이 동작하지 않습니다)')
  }

  var CORE_EXPORT = {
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
    appraiseFreeOf: appraiseFreeOf,
    setAppraiseAdminSession: setAppraiseAdminSession,
    clearAppraiseAdminSession: clearAppraiseAdminSession,
    clearAllAdminSessions: clearAllAdminSessions,
    serverOf: serverOf,
    maintenanceOn: maintenanceOn,
    setMaintenance: setMaintenance,
    blockIfMaintenance: blockIfMaintenance,
    announceMaintenance: announceMaintenance,
    announceDestroy: announceDestroy,
    announceSuccess: announceSuccess,
    SUCCESS_ANNOUNCE_MIN: SUCCESS_ANNOUNCE_MIN,
    josa: josa,
    isEmptyStack: isEmptyStack,
    itemIdOf: itemIdOf,
    itemNameOf: itemNameOf,
    itemDamageOf: itemDamageOf,
    itemMaxDamageOf: itemMaxDamageOf,
    repairStackToFull: repairStackToFull,
    openAdminForge: openAdminForge,
    openForgeNormal: openForgeNormal,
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
    planGold: planGold,
    payGold: payGold,
    refundGold: refundGold,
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
    installClickGuard: installClickGuard,
    blockIdAt: blockIdAt,
    nbtStr: nbtStr,
    nbtNum: nbtNum,
    nbtBool: nbtBool,
    // ── 인첸트 컴포넌트 (감정·각인 서버가 같이 씀) ──
    enchantRegistry: enchantRegistry,
    enchantHolderOf: enchantHolderOf,
    enchantMaxLevelOf: enchantMaxLevelOf,
    holderIdOf: holderIdOf,
    readEnchantLevels: readEnchantLevels,
    enchantCountOf: enchantCountOf,
    applyEnchantComponent: applyEnchantComponent,
    writeEnchantLevels: writeEnchantLevels,
    enchantComponentMatches: enchantComponentMatches,
    // 각인 칸 ↔ 실제 인첸트 컴포넌트 보정 (각인·감정·강화 창을 열 때 / 접속 / 5초마다)
    syncEnchants: syncEnchantComponents
  }

  // ForgeShared 가 만들어 둔 공유 객체에 헬퍼를 채워 넣는다 (키를 새로 만들지 않는다)
  if (CORE_BOX) {
    for (var coreKey in CORE_EXPORT) {
      if (Object.prototype.hasOwnProperty.call(CORE_EXPORT, coreKey)) CORE_BOX[coreKey] = CORE_EXPORT[coreKey]
    }
  }

  console.info('[Forge] 서버 v9 준비 완료 — 강화 0~' + F.MAX_ENH + ' / 수리(내구도 100%) / 감정 등급 ' + S.GRADES.length +
    '단계(숫돌) / 각인은 진짜 마법부여(마법부여대) / 재료 ' + F.ITEM_STONE + ' 등')
})()
