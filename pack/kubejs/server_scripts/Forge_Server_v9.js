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
// ── v9-h (2026-12-21) — 직업 무기(신규 커스텀·모드 무기) 전투 반영 보완 ──
//  1) 분류는 Forge_Shared v18 이 global.RpgWeapon 을 읽어 처리한다 — 강화·감정·각인 대상에
//     새 커스텀 무기(도적·궁수·법사·도사)와 모드 무기(대검·창·건틀릿·총/포/취관 등)가 모두 들어온다.
//  2) 궁수 스킬(관통 사격·다중 사격)처럼 활·발사 무기를 들고 직접 피해를 주는 공격에도
//     강화된 활의 화살 피해 보너스(rangedAtk)를 더한다 — 모드 직사 무기 포함.
//     (삼지창은 b.atk 속성 경로라 제외 — 이중 적용 방지)
//
// ── v9-g (2026-12-17) — 주변 월드 연출 · 명령어 OP 전용 고정 ────────
//  형락님: "8번 추가하고 /강화 /각인 /감정 일반유저들 명령어로 할수없고
//          따로 모루랑 마법부여대 등 그런걸로만 할수있게해야해"
//  1) /강화 · /각인 · /감정 루트 명령에 requires(source.hasPermission(2)) —
//     일반 플레이어는 명령으로 창을 열 수 없고, 모루·마법부여대·숫돌 우클릭으로만 연다.
//     OP 는 기존처럼 /강화(유료) · /강화 관리(무료) 모두 사용한다.
//  2) +6강 이상 강화 성공 — 주변에 모루·레벨업·폭죽 소리와 화염·엔드·폭죽 파티클.
//     강화 파괴 — 주변에 모루 파괴음·폭발음과 연기·폭발·용암 파티클.
//     감정 레전드리/신화 — 주변에 등급에 맞는 웅장한 소리와 금빛/보라빛 파티클.
//     ServerLevel.sendParticles(반경 32블록) · Level.playSound(volume 1.5~2.0 → 24~32블록).
//
// ── v9-f (2026-12-16) — 감사 수정 ───────────────────────────────
//  돈 차감 단일 서명+잔액 델타 검증 · 미니게임 서버 토큰(1회용·만료·시도 묶음,
//  보너스는 서버가 센 hit 수) · 모루 거리/쿨다운/관리자 세션 TTL · 파괴방지석은
//  파괴 확률>0 일 때만 소비 · 촉매 차감 실패 시 롤 중단+전액 환불 · 환불 드롭 금지
//  (인벤 공간 없으면 persistentData 큐) · 스탯 폴백 플레이어별 · 방패(왼손)/활·석궁
//  (화살)/도끼(공격+채굴) 실제 효과 · 스택 1개 강제 · writeForge 전 필드 검증 ·
//  custom_data 타 모드 키 보존 · 점검 fail-close · 파괴 확인 서버 토큰/시간.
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
//     · 비용은 ForgeCore(Forge_Shared)의 S.repairQuote — 손상 비율 × 기본가 × 등급 × 강화 보정 × 각인 보정(칸당 +10%),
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
  // 경제 감사 로그 (2026-12-22) — 기록만, 실패해도 거래에 영향 없음
  function auditLog(entry) {
    try { if (global.EconAudit) global.EconAudit.log(entry) } catch (eEA) {}
  }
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
    try {
      var n = Math.floor(Number(st.count))
      return isNaN(n) ? 0 : Math.max(0, n)
    } catch (e) {}
    return 0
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
    if (s.indexOf(F.KEY_ENH) < 0 && s.indexOf(F.KEY_LOCK) < 0 && s.indexOf(F.KEY_SEAL1) < 0 && s.indexOf(F.KEY_GRADE) < 0) return null
    var tag = new McCompoundTag()
    var enh = numInText(s, F.KEY_ENH)
    var lock = numInText(s, F.KEY_LOCK)
    if (enh !== null) tag.putInt(F.KEY_ENH, enh)
    if (lock !== null) tag.putInt(F.KEY_LOCK, lock)
    // 등급·각인 6칸 전부 읽는다 (예전엔 등급/seal3~6 이 마이그레이션에서 사라졌다)
    tag.putString(F.KEY_GRADE, strInText(s, F.KEY_GRADE))
    var keys = [F.KEY_SEAL1, F.KEY_SEAL2, F.KEY_SEAL3, F.KEY_SEAL4, F.KEY_SEAL5, F.KEY_SEAL6]
    for (var i = 0; i < keys.length; i++) tag.putString(keys[i], strInText(s, keys[i]))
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
      entries.push({ id: ids[i], holder: holder, lv: S.clampInt(want[ids[i]], 1, S.slotLvCap ? S.slotLvCap(ids[i]) : 99) })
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
      var lv = S.clampInt(arr[i].lv, 1, S.slotLvCap ? S.slotLvCap(id) : 99)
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
      if (Number(cur[id] || 0) !== S.clampInt(arr[i].lv, 1, S.slotLvCap ? S.slotLvCap(id) : 99)) return false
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
    // 등급 원본이 있었는데 못 읽은 옛 장비는 각인을 지우지 않고 보존 (마이그레이션 소실 방지)
    var preserve = out.grade === S.GRADE_UNID && !!String(gradeRaw || '').trim() &&
      String(gradeRaw).trim().toLowerCase() !== S.GRADE_UNID
    out.slots = S.clampSlots(slots, out.grade, preserve)
    return out
  }

  // 컴포넌트 문자열에서 custom_data 부분만 떼고 새 값으로 다시 붙인다 (최후 수단)
  // 행 방지: 글자 단위 누적(cur += ch) 대신 구간 substring 으로 잘라낸다.
  function splitTopLevel(s, sep) {
    var out = []
    var depth = 0
    var inStr = false
    var escCh = false
    var start = 0
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        if (escCh) escCh = false
        else if (ch === '\\') escCh = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '[' || ch === '{' || ch === '(') { depth++; continue }
      if (ch === ']' || ch === '}' || ch === ')') { depth--; continue }
      if (ch === sep && depth === 0) { out.push(s.substring(start, i)); start = i + 1 }
    }
    if (start < s.length || out.length > 0) out.push(s.substring(start))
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

  var FSYS_KEYS = {}
  FSYS_KEYS[F.KEY_ENH] = 1
  FSYS_KEYS[F.KEY_LOCK] = 1
  FSYS_KEYS[F.KEY_GRADE] = 1
  for (var fk = 0; fk < SLOT_KEYS.length; fk++) FSYS_KEYS[SLOT_KEYS[fk]] = 1

  // 기존 custom_data 문자열에서 우리 키(fsys_*)가 아닌 항목(타 모드 데이터)을 그대로 건진다
  function preservedCustomEntries(comps) {
    var out = []
    var s = String(comps || '')
    var at = s.indexOf('minecraft:custom_data=')
    if (at < 0) return out
    var i = s.indexOf('{', at)
    if (i < 0) return out
    var depth = 0
    var inStr = false
    var esc = false
    var end = -1
    for (var j = i; j < s.length; j++) {
      var ch = s.charAt(j)
      if (inStr) {
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === '\"') inStr = false
        continue
      }
      if (ch === '\"') { inStr = true; continue }
      if (ch === '{' || ch === '[') depth++
      else if (ch === '}' || ch === ']') { depth--; if (depth === 0) { end = j; break } }
    }
    if (end <= i) return out
    var inner = s.substring(i + 1, end)
    var parts = splitTopLevel(inner, ',')
    for (var k = 0; k < parts.length; k++) {
      var part = String(parts[k]).trim()
      if (!part) continue
      var colon = part.indexOf(':')
      var key = colon > 0 ? part.substring(0, colon).trim() : ''
      if (key && FSYS_KEYS[key]) continue
      out.push(part)
    }
    return out
  }

  function customDataText(enh, lock, grade, slots, preserved) {
    var fields = []
    var keep = preserved || []
    for (var p = 0; p < keep.length; p++) fields.push(keep[p])
    fields.push(F.KEY_ENH + ':' + S.clampInt(enh, 0, F.MAX_ENH))
    fields.push(F.KEY_LOCK + ':' + (lock ? 1 : 0))
    fields.push(F.KEY_GRADE + ':\"' + S.gradeIdOf(grade) + '\"')
    for (var i = 0; i < F.MAX_SLOTS; i++) {
      fields.push(SLOT_KEYS[i] + ':\"' + safeSealStr(S.slotText(slots[i])) + '\"')
    }
    return '{' + fields.join(',') + '}'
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
    keep.push('minecraft:custom_data=' + customDataText(enh, lock, grade, slots, preservedCustomEntries(comps)))
    var built = null
    try { built = Item.of(id + '[' + keep.join(',') + ']') } catch (e) { built = null }
    if (!built || isEmptyStack(built)) return null
    try { built.setCount(Math.max(1, countOf(st))) } catch (e2) {}
    return built
  }

  // 성공 여부를 반드시 되읽어서 확인한다 — 강화·잠금·등급·각인 6칸 전부
  function forgeStateMatches(st, enh, lock, grade, slots) {
    var now = stateOf(st)
    if (now.enh !== S.clampInt(enh, 0, F.MAX_ENH)) return false
    if (now.lock !== !!lock) return false
    if (now.grade !== S.gradeIdOf(grade)) return false
    var want = S.clampSlots(slots || S.emptySlots(), now.grade, now.grade === S.GRADE_UNID)
    return S.encodeSlots(now.slots) === S.encodeSlots(want)
  }

  function writeForge(st, enh, lock, grade, slots) {
    if (isEmptyStack(st)) return false
    if (countOf(st) !== 1) return false
    var want = S.clampInt(enh, 0, F.MAX_ENH)
    var gradeId = S.gradeIdOf(grade)
    // 태그를 컴포넌트/별칭에서 얻으면 타 모드 키가 그대로 보존된다.
    // 문자열 파싱으로만 얻은 태그로 덮으면 타 모드 custom_data 가 사라지므로,
    // 보존할 항목이 있으면 여기서 실패시켜 rebuildStack(항목 보존 경로)으로 넘긴다.
    var tag = tagFromComponent(st)
    if (!tag) tag = tagFromAlias(st)
    if (!tag) {
      if (preservedCustomEntries(compsOf(st)).length > 0) return false
      tag = tagFromText(st)
    }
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
          if (forgeStateMatches(st, want, lock, gradeId, slots)) return true
        } catch (e5) {}
      }
      // ② KubeJS 컴포넌트 문자열 쓰기
      try {
        st.set('minecraft:custom_data', tag)
        if (forgeStateMatches(st, want, lock, gradeId, slots)) return true
      } catch (e6) {}
      // ③ KubeJS nbt 별칭
      try {
        st.nbt = tag
        if (forgeStateMatches(st, want, lock, gradeId, slots)) return true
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

  // 은행 계좌 캐시는 UUID 키. null 은 캐싱하지 않는다
  // (예전엔 이름 키 + null 영구 캐싱이라 계좌가 뒤늦게 생겨도 영원히 못 찾았다).
  function accountOf(player) {
    if (!njInit() || !player) return null
    var key = uid(player)
    if (NJ.cache[key]) return NJ.cache[key]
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
    if (acct) NJ.cache[key] = acct
    return acct || null
  }

  function bankBalance(player) {
    var a = accountOf(player)
    if (!a) return -1
    try {
      var bal = Math.floor(Number(a.getBalance()))
      return isNaN(bal) ? -1 : bal
    } catch (e) { return -1 }
  }

  // 돈 차감 — deduct(int, ReasonHolder.IGNORED) 단일 서명만 쓴다.
  // (예전 다중 서명 재시도는 첫 호출이 실제로 빠졌는데 예외/반환값으로 실패로
  //  읽히면 다음 서명이 또 빼서 2~3중 차감이 될 수 있었다.)
  // 성공 판정은 반환값이 아니라 전후 잔액 델타로 한다. 반환: 실제로 빠진 금액.
  function deductBankAmount(player, amount) {
    var a = accountOf(player)
    var need = Math.floor(Number(amount) || 0)
    if (!a || need <= 0) return 0
    if (!NJ.reason || !NJ.reason.IGNORED) {
      warnOnce('bank_reason', 'ReasonHolder.IGNORED 를 찾지 못해 은행 차감을 중단합니다 (fail-close)')
      return 0
    }
    var before = bankBalance(player)
    if (before < need) return 0
    try { a.deduct(need, NJ.reason.IGNORED) } catch (e) {}
    var after = bankBalance(player)
    if (after < 0) return 0
    var taken = before - after
    if (taken < 0) taken = 0
    if (taken > need) {
      // 필요 이상 빠졌으면 초과분을 즉시 되돌리고 필요액만 빠진 것으로 본다
      depositBankAmount(player, taken - need)
      taken = need
    }
    return taken
  }

  function deductBank(player, amount) {
    var need = Math.floor(Number(amount) || 0)
    if (need <= 0) return false
    return deductBankAmount(player, need) === need
  }

  // 환불 입금도 잔액 델타로 검증한다. 반환: 실제로 들어간 금액.
  function depositBankAmount(player, amount) {
    var a = accountOf(player)
    var n = Math.floor(Number(amount) || 0)
    if (!a || n <= 0) return 0
    var before = bankBalance(player)
    if (before < 0) return 0
    try { a.deposit(n) } catch (e) {}
    var after = bankBalance(player)
    if (after < 0) return 0
    var got = after - before
    if (got < 0) got = 0
    return Math.min(got, n)
  }

  function depositBank(player, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (n <= 0) return false
    return depositBankAmount(player, n) === n
  }

  // 은행 잔액 + 금 주괴 환산
  function goldInfo(player) {
    var bal = bankBalance(player)
    var ingots = countId(player, F.SUB_GOLD_ID)
    return { bank: bal, ingots: ingots, total: (bal > 0 ? bal : 0) + ingots * F.SUB_GOLD_VALUE }
  }

  function planGold(player, needRaw) {
    var need = Math.floor(Number(needRaw) || 0)
    var g = goldInfo(player)
    var bankPart = need > 0 ? Math.max(0, Math.min(g.bank, need)) : 0
    var rest = Math.max(0, need - bankPart)
    var ingotsNeeded = Math.ceil(rest / F.SUB_GOLD_VALUE)
    return {
      ok: need > 0 && ingotsNeeded <= g.ingots,
      need: need,
      bank: bankPart,
      ingots: ingotsNeeded,
      // 금 주괴로 낸 초과분(거스름) — payGold 가 은행으로 돌려준다
      change: Math.max(0, ingotsNeeded * F.SUB_GOLD_VALUE - rest),
      changePaid: 0,
      balance: g.bank,
      haveIngots: g.ingots,
      _paid: false,
      _refunded: false
    }
  }

  // 부분 차감 시 이미 낸 것은 전부 되돌리고 false. 성공한 계획만 _paid 가 선다.
  function payGold(player, plan) {
    if (!plan || plan._paid) return !!plan && plan._paid
    var bankTaken = 0
    if (plan.bank > 0) {
      bankTaken = deductBankAmount(player, plan.bank)
      if (bankTaken !== plan.bank) {
        if (bankTaken > 0) refundMoney(player, bankTaken)
        plan._refunded = true
        return false
      }
    }
    if (plan.ingots > 0 && !takeId(player, F.SUB_GOLD_ID, plan.ingots)) {
      if (bankTaken > 0) refundMoney(player, bankTaken)
      plan._refunded = true
      return false
    }
    // 거스름 — 주괴 초과분을 은행으로. 못 넣으면 환불 큐(pending money)에 쌓는다.
    if (plan.change > 0) {
      plan.changePaid = depositBankAmount(player, plan.change)
      if (plan.changePaid < plan.change) queueMoney(player, plan.change - plan.changePaid)
    }
    plan._paid = true
    return true
  }

  // 멱등 환불 — payGold 가 실패해 이미 되돌린 계획, 또는 이미 환불한 계획은 다시 주지 않는다
  // (각인 쪽이 pay 실패 뒤에도 refund 를 부르는 경로가 있어 이중 환불을 여기서 막는다).
  function refundGold(player, plan) {
    if (!plan || !plan._paid || plan._refunded) return true
    plan._refunded = true
    var ok = true
    // 거스름으로 이미 받은 돈은 먼저 회수한다 (같은 틱이라 잔액이 남아 있다)
    if (plan.changePaid > 0) {
      var back = deductBankAmount(player, plan.changePaid)
      if (back < plan.changePaid) {
        // 회수 못 한 만큼은 은행 환불에서 상계한다
        plan.bank = Math.max(0, plan.bank - (plan.changePaid - back))
      }
    }
    if (plan.bank > 0 && !refundMoney(player, plan.bank)) ok = false
    if (plan.ingots > 0 && !giveId(player, F.SUB_GOLD_ID, plan.ingots)) ok = false
    return ok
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
        count: Math.max(1, countOf(st)),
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

  // 재료 차감 — 중간 예외/부분 차감이면 원래 칸 상태로 전부 되돌린다 (원자성)
  function takeId(player, id, n) {
    var need = Math.floor(Number(n) || 0)
    if (need <= 0) return true
    var inv = invOf(player)
    if (!inv) return false
    var beforeTotal = countId(player, id)
    if (beforeTotal < need) return false
    var touched = []   // { i, st, count } 원래 상태 스냅샷
    var left = need
    var failed = false
    for (var i = 0; i < INV_SIZE && left > 0; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { failed = true; break }
      if (isEmptyStack(st)) continue
      if (itemIdOf(st) !== id) continue
      var have = countOf(st)
      if (have <= 0) continue
      var take = Math.min(have, left)
      touched.push({ i: i, st: st, count: have })
      try {
        if (take >= have) inv.setItem(i, Item.of('minecraft:air'))
        else { st.setCount(have - take); inv.setItem(i, st) }
      } catch (e2) { failed = true; break }
      left -= take
    }
    if (!failed && left === 0 && countId(player, id) === beforeTotal - need) return true
    // 실패 — 건드린 칸을 원래 스택/개수로 복원한다
    for (var t = touched.length - 1; t >= 0; t--) {
      try { touched[t].st.setCount(touched[t].count) } catch (e3) {}
      try { inv.setItem(touched[t].i, touched[t].st) } catch (e4) {}
    }
    if (countId(player, id) !== beforeTotal) {
      console.error('[Forge] 재료 차감 복원 실패 ' + id + ' x' + need + ' (' + pkey(player) + ')')
    }
    return false
  }

  // ── 환불 보류 큐 — 발밑 드롭 금지 ─────────────────────────────
  // 인벤토리(0~35)에 공간이 없으면 아이템/돈을 버리지 않고 persistentData 큐에
  // 쌓아 두고, 접속·주기 틱에 공간이 생기면 지급한다.
  var PENDING_GIVE_KEY = 'forge_pending_give'
  var PENDING_MONEY_KEY = 'forge_pending_money'

  function pendingGiveList(player) {
    var out = []
    try {
      var txt = String(player.persistentData.getString(PENDING_GIVE_KEY) || '')
      var parts = txt.split(';')
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue
        var at = parts[i].lastIndexOf(':')
        if (at <= 0) continue
        var cnt = Math.floor(Number(parts[i].substring(at + 1)) || 0)
        if (cnt > 0) out.push({ id: parts[i].substring(0, at), n: cnt })
      }
    } catch (e) {}
    return out
  }

  function savePendingGive(player, list) {
    try {
      var parts = []
      for (var i = 0; i < list.length; i++) {
        if (list[i].n > 0) parts.push(list[i].id + ':' + list[i].n)
      }
      player.persistentData.putString(PENDING_GIVE_KEY, parts.join(';'))
      return true
    } catch (e) { return false }
  }

  // ── 인벤토리 초과분 → 우편함 (/우편함) ─────────────────────────
  function overflowMailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  // 반환: 우편 API 결과({ok, ...}). ok 일 때만 우편함 저장이 확정된 것
  function sendOverflowMail(player, items, title, body, idemKey) {
    if (!items || items.length === 0) return { ok: true, duplicate: true }
    var api = overflowMailApi()
    if (!api) return { ok: false, code: 'no_mail', why: '우편함 시스템을 찾지 못했습니다.' }
    var srv = serverOf(player)
    if (!srv) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var res = null
    try {
      res = api.sendOverflow(srv, {
        toUuid: uid(player), toName: pkey(player), fromLabel: '강화',
        title: title, body: body, items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    return res || { ok: false, code: 'error', why: '우편 발송 중 오류가 났습니다.' }
  }

  function queueGive(player, id, n) {
    var cnt = Math.floor(Number(n) || 0)
    if (cnt <= 0) return true
    // 먼저 우편함으로 보낸다 — 인벤토리가 가득 차도 바닥에 버리지 않는다
    var mailRes = sendOverflowMail(player, [{ id: String(id), count: cnt, name: itemNameOf(id) }],
      '강화 보상',
      '인벤토리가 가득 차 우편함으로 보낸 강화 보상/환불입니다: ' + itemNameOf(id) + ' x' + cnt + '\n/우편함 에서 받아 주세요.',
      '')
    if (mailRes && mailRes.ok) {
      try { player.tell(Text.gold('[강화] 인벤토리가 가득 차 ' + itemNameOf(id) + ' ' + cnt + '개를 우편함으로 보냈습니다. (/우편함)')) } catch (eM) {}
      return true
    }
    // 우편함도 못 쓰는 상황이면 기존 보관 큐에 넣는다 (유실 방지)
    var list = pendingGiveList(player)
    var merged = false
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { list[i].n += cnt; merged = true; break }
    }
    if (!merged) list.push({ id: id, n: cnt })
    if (!savePendingGive(player, list)) {
      console.error('[Forge] 환불 큐 저장 실패 ' + id + ' x' + cnt + ' (' + pkey(player) + ')')
      return false
    }
    try { player.tell(Text.gold('[강화] 인벤토리가 가득 차서 ' + itemNameOf(id) + ' ' + cnt + '개를 보관했습니다. 공간을 비우면 자동으로 받습니다.')) } catch (e) {}
    return true
  }

  function queueMoney(player, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (n <= 0) return true
    try {
      var cur = Math.floor(Number(player.persistentData.getDouble(PENDING_MONEY_KEY)) || 0)
      player.persistentData.putDouble(PENDING_MONEY_KEY, cur + n)
      try { player.tell(Text.gold('[강화] ' + S.goldText(n) + '원 환불이 보류됐습니다. 잠시 후 자동으로 입금됩니다.')) } catch (eT) {}
      return true
    } catch (e) {
      console.error('[Forge] 돈 환불 큐 저장 실패 ' + n + ' (' + pkey(player) + '): ' + e)
      return false
    }
  }

  // 은행 환불 — 입금 델타 검증, 모자라면 큐로 (돈이 사라지지 않게)
  function refundMoney(player, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (n <= 0) return true
    var got = depositBankAmount(player, n)
    if (got >= n) return true
    return queueMoney(player, n - got)
  }

  // 인벤토리 0~35 에 이 아이템(plain 스택)을 몇 개 더 넣을 수 있는지
  function giveCapacity(player, id) {
    var inv = invOf(player)
    if (!inv) return 0
    var cap = 0
    for (var i = 0; i < 36; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e) { break }
      if (isEmptyStack(st) || countOf(st) <= 0) { cap += 64; continue }
      if (itemIdOf(st) !== id) continue
      var comps = compsOf(st)
      if (comps && comps !== '[]') continue
      cap += Math.max(0, 64 - countOf(st))
    }
    return cap
  }

  // 아이템 지급 — 공간이 있을 때만 넣고, 나머지는 큐. 바닥에 버리지 않는다.
  // 반환 true = 전부 지급됐거나 큐에 안전하게 보관됨.
  function giveId(player, id, n) {
    var left = Math.floor(Number(n) || 0)
    if (left <= 0) return true
    var canNow = Math.min(left, giveCapacity(player, id))
    if (canNow > 0) {
      var beforeTotal = countId(player, id)
      var chunkLeft = canNow
      while (chunkLeft > 0) {
        var chunk = Math.min(chunkLeft, 64)
        var st = null
        try { st = Item.of(id) } catch (e) { st = null }
        if (!st || isEmptyStack(st)) break
        try { st.setCount(chunk) } catch (e2) {}
        var added = false
        try { added = !!player.give(st) } catch (e3) { added = false }
        if (!added) {
          try { player.inventory.add(st); added = true } catch (e4) {}
        }
        if (!added) break
        chunkLeft -= chunk
      }
      var delivered = Math.max(0, Math.min(canNow, countId(player, id) - beforeTotal))
      left -= delivered
    }
    if (left <= 0) return true
    return queueGive(player, id, left)
  }

  // 보류 중인 환불(아이템·돈) 지급 시도 — 접속/주기 틱에서 호출
  function deliverPending(player) {
    if (!player) return
    try {
      var money = Math.floor(Number(player.persistentData.getDouble(PENDING_MONEY_KEY)) || 0)
      if (money > 0) {
        var got = depositBankAmount(player, money)
        if (got > 0) player.persistentData.putDouble(PENDING_MONEY_KEY, money - got)
      }
    } catch (eM) {}
    var list = pendingGiveList(player)
    if (list.length === 0) return
    var remain = []
    var changed = false
    for (var i = 0; i < list.length; i++) {
      var cap = giveCapacity(player, list[i].id)
      var giveNow = Math.min(cap, list[i].n)
      if (giveNow > 0) {
        var beforeTotal = countId(player, list[i].id)
        var chunkLeft = giveNow
        while (chunkLeft > 0) {
          var chunk = Math.min(chunkLeft, 64)
          var st = null
          try { st = Item.of(list[i].id) } catch (e) { st = null }
          if (!st || isEmptyStack(st)) break
          try { st.setCount(chunk) } catch (e2) {}
          try { player.give(st) } catch (e3) {
            try { player.inventory.add(st) } catch (e4) {}
          }
          chunkLeft -= chunk
        }
        var delivered = Math.max(0, Math.min(giveNow, countId(player, list[i].id) - beforeTotal))
        if (delivered > 0) changed = true
        list[i].n -= delivered
      }
      if (list[i].n > 0) {
        // 옛 보관 큐에 남은 몫은 우편함으로 이관한다 (성공한 만큼만 큐에서 뺀다)
        var mailRes = sendOverflowMail(player, [{ id: String(list[i].id), count: list[i].n, name: itemNameOf(list[i].id) }],
          '강화 보상',
          '인벤토리가 가득 차 우편함으로 보낸 강화 보상/환불입니다: ' + itemNameOf(list[i].id) + ' x' + list[i].n + '\n/우편함 에서 받아 주세요.',
          '')
        if (mailRes && mailRes.ok) {
          try { player.tell(Text.gold('[강화] 보관 중이던 ' + itemNameOf(list[i].id) + ' ' + list[i].n + '개를 우편함으로 보냈습니다. (/우편함)')) } catch (eM) {}
          list[i].n = 0
          changed = true
        }
      }
      if (list[i].n > 0) remain.push(list[i])
    }
    if (changed) {
      savePendingGive(player, remain)
      syncInv(player)
    }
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
      short: Math.max(0, rest - Math.floor(subHave / F.SUB_STONE_N)),
      _paid: false,
      _refunded: false
    }
  }

  function payStones(player, plan) {
    if (!plan || plan._paid) return !!plan && plan._paid
    if (plan.stone > 0 && !takeId(player, F.ITEM_STONE, plan.stone)) { plan._refunded = true; return false }
    if (plan.stoneSub > 0 && !takeId(player, F.SUB_STONE_ID, plan.stoneSub)) {
      if (plan.stone > 0) giveId(player, F.ITEM_STONE, plan.stone)
      plan._refunded = true
      return false
    }
    plan._paid = true
    return true
  }

  function refundStones(player, plan) {
    if (!plan || !plan._paid || plan._refunded) return true
    plan._refunded = true
    var ok = true
    if (plan.stone > 0 && !giveId(player, F.ITEM_STONE, plan.stone)) ok = false
    if (plan.stoneSub > 0 && !giveId(player, F.SUB_STONE_ID, plan.stoneSub)) ok = false
    return ok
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
      short: Math.max(0, rest - Math.floor(subHave / F.SUB_CRYSTAL_N)),
      _paid: false,
      _refunded: false
    }
  }

  function payCrystals(player, plan) {
    if (!plan || plan._paid) return !!plan && plan._paid
    if (plan.crystal > 0 && !takeId(player, F.ITEM_CRYSTAL, plan.crystal)) { plan._refunded = true; return false }
    if (plan.crystalSub > 0 && !takeId(player, F.SUB_CRYSTAL_ID, plan.crystalSub)) {
      if (plan.crystal > 0) giveId(player, F.ITEM_CRYSTAL, plan.crystal)
      plan._refunded = true
      return false
    }
    plan._paid = true
    return true
  }

  function refundCrystals(player, plan) {
    if (!plan || !plan._paid || plan._refunded) return true
    plan._refunded = true
    var ok = true
    if (plan.crystal > 0 && !giveId(player, F.ITEM_CRYSTAL, plan.crystal)) ok = false
    if (plan.crystalSub > 0 && !giveId(player, F.SUB_CRYSTAL_ID, plan.crystalSub)) ok = false
    return ok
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

  // 표시용 이름 (공지·로그)
  function pkey(player) {
    try { return String(player.name.getString()) } catch (e) {}
    try { return String(player.username) } catch (e2) {}
    return 'player'
  }

  // 내부 상태(세션·캐시·토큰·쿨다운) 키 — 이름 변경/동명이인 충돌 방지용 UUID
  function uid(player) {
    if (!player) return 'none'
    try {
      var u = player.uuid
      if (u) return String(u)
    } catch (e) {}
    try {
      if (typeof player.getUUID === 'function') return String(player.getUUID())
    } catch (e2) {}
    return 'name:' + pkey(player)
  }

  function nowMs() {
    try { return Date.now() } catch (e) {}
    return 0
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
  // 세션 값은 만료 시각(ms). TTL 이 지나면 무료가 자동으로 풀린다.
  var ADMIN_SESSION_TTL_MS = 10 * 60 * 1000
  var ADMIN_SESSION = {}
  var ENGRAVE_ADMIN_SESSION = {}
  var APPRAISE_ADMIN_SESSION = {}

  function sessionAlive(map, player) {
    if (!player) return false
    var exp = Number(map[uid(player)] || 0)
    if (!(exp > nowMs())) {
      if (exp) delete map[uid(player)]
      return false
    }
    return true
  }

  function sessionStart(map, player) {
    if (player) map[uid(player)] = nowMs() + ADMIN_SESSION_TTL_MS
  }

  function sessionTouch(map, player) {
    if (sessionAlive(map, player)) map[uid(player)] = nowMs() + ADMIN_SESSION_TTL_MS
  }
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
    return Number(ADMIN_WIN[uid(player)] || 0)
  }

  // 지금 이 플레이어의 강화가 무료인지 (관리자 창 번호 + 세션 + OP 권한, 전부 필요)
  //   win 을 넘기면 그 창 번호가 지금 열린 관리자 창과 같아야 합니다.
  //   (클라이언트가 보낸 창 번호는 위조될 수 있지만, 일반 창 클라이언트는 0 을 보내므로
  //    "세션이 남아 있어서 OP 강화가 무료" 가 되는 사고는 막힙니다.)
  function freeOf(player, win) {
    if (!player) return false
    if (!sessionAlive(ADMIN_SESSION, player)) return false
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
    delete ADMIN_SESSION[uid(player)]
    ADMIN_WIN[uid(player)] = 0
  }

  // 지금 이 플레이어의 각인이 무료인지 (각인 관리자 세션 + OP 권한, 둘 다 필요)
  function engraveFreeOf(player) {
    if (!player) return false
    if (!sessionAlive(ENGRAVE_ADMIN_SESSION, player)) return false
    return isOp(player)
  }

  // 각인 관리자 세션 시작 — Engrave_Server 의 /각인 관리 에서만 호출
  function setEngraveAdminSession(player) {
    sessionStart(ENGRAVE_ADMIN_SESSION, player)
  }

  function clearEngraveAdminSession(player) {
    if (!player) return
    delete ENGRAVE_ADMIN_SESSION[uid(player)]
  }

  // 지금 이 플레이어의 감정이 무료인지 (/감정 관리 세션 + OP 권한, 둘 다 필요)
  function appraiseFreeOf(player) {
    if (!player) return false
    if (!sessionAlive(APPRAISE_ADMIN_SESSION, player)) return false
    return isOp(player)
  }

  function setAppraiseAdminSession(player) {
    sessionStart(APPRAISE_ADMIN_SESSION, player)
  }

  function clearAppraiseAdminSession(player) {
    if (!player) return
    delete APPRAISE_ADMIN_SESSION[uid(player)]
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

  // 점검 상태 fail-close — 서버/저장소를 못 읽으면 '점검 중'으로 본다
  // (비OP 차단, OP는 기존대로 이용 가능). 읽지 못했다고 잠금이 풀리면 안 된다.
  function maintenanceOn(server, key) {
    if (!server) return true
    try { return Boolean(server.persistentData.getBoolean(key)) } catch (e) { return true }
  }

  function setMaintenance(server, key, on) {
    if (!server) return true
    try { server.persistentData.putBoolean(key, Boolean(on)) } catch (e) { return maintenanceOn(server, key) }
    // 쓴 값을 되읽어 확인 — 저장 실패 시 실제 상태(fail-close 포함)를 돌려준다
    return maintenanceOn(server, key)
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
      if (!q || (actor && uid(q) === uid(actor))) continue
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
    sessionStart(ADMIN_SESSION, player)
    ADMIN_WIN[uid(player)] = adminWinOf(player) + 1
    lastBlock[uid(player)] = null
    OPEN_CTX[uid(player)] = { mode: 'admin', at: nowMs() }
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
    var lb = lastBlock[uid(player)] || null
    var gi = goldInfo(player)
    var bsInfo = blacksmithInfoOf(player)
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
      repairDiscount: bsInfo.pct,
      blacksmithLv: bsInfo.level,
      outcome: res && res.outcome ? String(res.outcome) : '',
      from: res && res.from !== undefined && res.from !== null ? Number(res.from) : -1,
      to: res && res.to !== undefined && res.to !== null ? Number(res.to) : -1,
      msg: String(msg || '')
    }
    player.sendData('forge:open_anvil', data)
  }

  // ── 창 컨텍스트 / 위치 검증 / 패킷 속도 제한 ───────────────────
  // 일반 강화·수리·잠금은 모루 근처에서만. 관리자 창(/강화 관리)과
  // OP 명령(/강화)으로 연 창은 예외. 패킷만 직접 보내는 원격 강화를 막는다.
  var OPEN_CTX = {}
  var ANVIL_RANGE = 7
  var RATE = {}

  function dimOf(player) {
    try {
      var lv = player.level
      if (lv && lv.dimension) return String(lv.dimension.location())
    } catch (e) {}
    try { return String(player.level.dimension) } catch (e2) {}
    return ''
  }

  function posOf(player) {
    var out = null
    try { out = { x: Number(player.x), y: Number(player.y), z: Number(player.z) } } catch (e) { out = null }
    if (!out || isNaN(out.x) || isNaN(out.y) || isNaN(out.z)) {
      try {
        var p = player.position()
        out = { x: Number(p.x()), y: Number(p.y()), z: Number(p.z()) }
      } catch (e2) { out = null }
    }
    if (!out || isNaN(out.x) || isNaN(out.y) || isNaN(out.z)) return null
    return out
  }

  function blockIdAtPos(player, x, y, z) {
    try {
      var lv = player.level
      if (!lv) return ''
      if (typeof lv.kjs$getBlock === 'function' && McBlockPos) {
        var lb = lv.kjs$getBlock(new McBlockPos(x, y, z))
        if (lb) {
          try { var a = String(lb.kjs$getId()); if (a && a.indexOf(':') > 0) return a } catch (e1) {}
          try { var b = String(lb.id); if (b && b.indexOf(':') > 0) return b } catch (e2) {}
        }
      }
      if (McBlockPos && typeof lv.getBlockState === 'function') {
        var st = lv.getBlockState(new McBlockPos(x, y, z))
        var id = String(st.getBlock().kjs$getKey().location())
        if (id && id.indexOf(':') > 0) return id
      }
    } catch (e) {}
    return ''
  }

  // 지금 이 플레이어가 강화 행위를 해도 되는 위치인지 (관리자 무료는 예외)
  function nearAnvil(player, adminFree) {
    if (!player) return false
    if (adminFree) return true
    var ctx = OPEN_CTX[uid(player)]
    if (!ctx) return false
    if (ctx.mode === 'admin') return freeOf(player)
    if (ctx.mode === 'command') return isOp(player)
    if (ctx.mode !== 'anvil') return false
    if (ctx.dim && dimOf(player) && ctx.dim !== dimOf(player)) return false
    var p = posOf(player)
    if (!p) return false
    var dx = p.x - (ctx.x + 0.5)
    var dy = p.y - (ctx.y + 0.5)
    var dz = p.z - (ctx.z + 0.5)
    if (dx * dx + dy * dy + dz * dz > ANVIL_RANGE * ANVIL_RANGE) return false
    var id = blockIdAtPos(player, ctx.x, ctx.y, ctx.z)
    if (id && ANVILS.indexOf(id) < 0) return false
    return true
  }

  // 패킷 쿨다운/속도 제한 — 채널별 최소 간격(ms)
  function packetGate(player, channel, minMs) {
    if (!player) return false
    var key = uid(player)
    var rec = RATE[key]
    if (!rec) { rec = {}; RATE[key] = rec }
    var now = nowMs()
    var last = Number(rec[channel] || 0)
    if (now - last < minMs) return false
    rec[channel] = now
    return true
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
    lastBlock[uid(player)] = rec
    if (mode === 'anvil') {
      OPEN_CTX[uid(player)] = { mode: 'anvil', x: rec.x, y: rec.y, z: rec.z, dim: dimOf(player), at: nowMs() }
    }
  }

  function lastBlockOf(player) {
    if (!player) return null
    return lastBlock[uid(player)] || null
  }

  function clearLastBlock(player) {
    if (!player) return
    lastBlock[uid(player)] = null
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
    if (!stack || countOf(stack) !== 1) return false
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

  // ── 단조 미니게임 서버 토큰 ────────────────────────────────────
  // 클라가 보낸 bonus 는 신뢰하지 않는다. 서버가 토큰+라운드 일정(위치/창)을
  // 발급하고, 라운드별 hit 보고를 순서·타이밍으로 검증해 센 hit 수만 보너스다.
  // 토큰은 1회용·만료·해당 강화 시도(장비/단계/촉매/창)에 묶인다.
  var MG_TOKEN = {}
  var MG_CONFIRM = {}
  var MG_TOKEN_TTL_MS = 90 * 1000
  var MG_CONFIRM_TTL_MS = 20 * 1000
  var MG_CONFIRM_MIN_MS = 600
  var MG_SEQ = 0
  var MG_SPOT_POOL = [
    { fx: 0.16, fy: 0.76 }, { fx: 0.84, fy: 0.76 },
    { fx: 0.18, fy: 0.42 }, { fx: 0.82, fy: 0.42 },
    { fx: 0.24, fy: 0.22 }, { fx: 0.76, fy: 0.22 },
    { fx: 0.12, fy: 0.58 }, { fx: 0.88, fy: 0.58 }
  ]

  function mgNewTokenId() {
    MG_SEQ++
    var a = Math.floor(Math.random() * 0xffffffff)
    var b = Math.floor(Math.random() * 0xffffffff)
    return 'mg' + MG_SEQ.toString(36) + '.' + a.toString(36) + '.' + b.toString(36) + '.' + nowMs().toString(36)
  }

  function mgDeny(player, msg) {
    try { player.sendData('forge:mg_denied', { msg: String(msg || '') }) } catch (e) {}
  }

  // 강화 시도 공통 검증 (mg_begin 과 enhance 가 같은 문을 쓴다)
  // 반환: { stack, state, adminFree, protect, down, luck } 또는 { error: '문구' }
  function validateEnhance(player, key, useProtect, useLuck, useDown, expectId, win) {
    var stack = stackAt(player, key)
    if (!stack) return { error: '장비를 찾지 못했습니다. 인벤토리를 확인해 주세요.' }
    if (!itemMatches(player, key, expectId)) return { error: '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.' }
    if (countOf(stack) !== 1) return { error: '겹쳐 있는 아이템은 강화할 수 없습니다. 1개만 분리해 주세요.' }
    var state = stateOf(stack)
    if (state.lock) return { error: '잠긴 장비입니다. [잠금] 탭에서 먼저 풀어 주세요.' }
    if (state.enh >= F.MAX_ENH) return { error: '이미 +' + F.MAX_ENH + ' 최고 단계입니다.' }
    if (!S.categoryOf(state.itemId)) return { error: '강화할 수 없는 아이템입니다.' }
    var adminFree = freeOf(player, win)
    if (!nearAnvil(player, adminFree)) {
      return { error: '모루 근처에서만 강화할 수 있습니다. 모루를 우클릭해 다시 열어 주세요.' }
    }
    // 촉매 게이트 단일 기준 (공유 effectiveCatalysts) — 파괴 0 구간 방지석,
    // 하락 0 구간 하락방지권, 성공률 못 올리는 구간 보석은 적용/소비하지 않는다
    var eff = S.effectiveCatalysts
      ? S.effectiveCatalysts(state.enh, useProtect, useLuck, useDown)
      : { protect: !!useProtect && S.destroyRate(state.enh) > 0, luck: !!useLuck, downGuard: !!useDown && S.canDown(state.enh) }
    var protect = eff.protect
    var down = eff.downGuard
    var luck = eff.luck
    if (!adminFree) {
      if (protect && countId(player, F.ITEM_PROTECT) < 1) return { error: '파괴 방지석이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.' }
      if (down && countId(player, F.ITEM_DOWN) < 1) return { error: '하락 방지권이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.' }
      if (luck && countId(player, F.ITEM_LUCK) < 1) return { error: '성공률 보석이 없습니다 — 보유 0개. 끄고 다시 시도해 주세요.' }
      var cost = S.costOf(state.enh)
      var gi = goldInfo(player)
      if (!planGold(player, cost.gold).ok) {
        return { error: '금액이 부족합니다 — 필요 ' + S.goldText(cost.gold) + '원 / 보유 ' + S.goldText(gi.total) + '원' }
      }
      var stonePlan = planStones(player, cost.stones)
      if (!stonePlan.ok) {
        var haveStone = countId(player, F.ITEM_STONE) + Math.floor(countId(player, F.SUB_STONE_ID) / F.SUB_STONE_N)
        var lackTxt = stoneShortText(stonePlan)
        return { error: '재료가 부족합니다 — 필요 강화석 ' + cost.stones + '개 / 보유 ' + haveStone + '개' + (lackTxt ? (' (모자란 ' + lackTxt + ')') : '') }
      }
    }
    return { stack: stack, state: state, adminFree: adminFree, protect: protect, down: down, luck: luck }
  }

  function mgParamsKey(key, itemId, enh, protect, down, luck, win) {
    return [key, itemId, enh, protect ? 1 : 0, down ? 1 : 0, luck ? 1 : 0, Number(win) || 0].join('|')
  }

  // 단조 시작 요청 — 파괴 위험이면 서버 확인(더블클릭 방지)을 먼저 거친다
  function runMgBegin(player, key, useProtect, useLuck, useDown, expectId, win, confirm) {
    var v = validateEnhance(player, key, useProtect, useLuck, useDown, expectId, win)
    if (v.error) { mgDeny(player, v.error); return }
    var state = v.state
    var destroy = S.odds(state.enh, v.protect, v.luck, v.down).destroy
    var params = mgParamsKey(key, state.itemId, state.enh, v.protect, v.down, v.luck, win)
    if (destroy > 0 && !v.protect) {
      var rec = MG_CONFIRM[uid(player)]
      var now = nowMs()
      var confirmed = !!confirm && rec && rec.params === params &&
        (now - rec.at) >= MG_CONFIRM_MIN_MS && (now - rec.at) <= MG_CONFIRM_TTL_MS
      if (!confirmed) {
        // 같은 시도의 확인 기록은 처음 시각을 유지한다 (빠른 재클릭이 타이머를
        // 계속 리셋해 영원히 확인이 안 되는 것을 방지)
        if (!rec || rec.params !== params || (now - rec.at) > MG_CONFIRM_TTL_MS) {
          MG_CONFIRM[uid(player)] = { params: params, at: now }
        }
        try {
          player.sendData('forge:confirm_required', {
            msg: '파괴 ' + destroy + '% — 한 번 더 누르면 강화합니다.',
            destroy: destroy
          })
        } catch (e) {}
        return
      }
      delete MG_CONFIRM[uid(player)]
    }
    var rounds = F.MG_ROUNDS || 5
    var schedule = []
    var pool = MG_SPOT_POOL.slice()
    for (var i = 0; i < rounds; i++) {
      var idx = Math.floor(Math.random() * pool.length)
      var spot = pool.splice(idx, 1)[0]
      schedule.push({
        fx: spot.fx, fy: spot.fy,
        window: 550 + Math.floor(Math.random() * 501)
      })
    }
    var token = {
      id: mgNewTokenId(),
      key: key,
      itemId: state.itemId,
      enh: state.enh,
      protect: v.protect,
      down: v.down,
      luck: v.luck,
      win: Number(win) || 0,
      adminFree: v.adminFree,
      schedule: schedule,
      hits: 0,
      reports: 0,
      beginAt: nowMs(),
      lastReportAt: nowMs(),
      expiresAt: nowMs() + MG_TOKEN_TTL_MS
    }
    MG_TOKEN[uid(player)] = token
    var schedText = []
    for (var j = 0; j < schedule.length; j++) {
      schedText.push(schedule[j].fx + ',' + schedule[j].fy + ',' + schedule[j].window)
    }
    try {
      player.sendData('forge:mg_token', {
        token: token.id,
        schedule: schedText.join(';'),
        rounds: rounds
      })
    } catch (e2) { mgDeny(player, '단조를 시작하지 못했습니다. 다시 시도해 주세요.') }
  }

  // 라운드 판정 보고 — 순서·경과 시간·도착 간격을 서버가 검증해 hit 만 센다
  function runMgHit(player, tokenId, round, hit, elapsed) {
    var token = MG_TOKEN[uid(player)]
    if (!token || token.id !== String(tokenId || '')) return
    var now = nowMs()
    if (now > token.expiresAt) { delete MG_TOKEN[uid(player)]; return }
    var r = Math.floor(Number(round))
    if (isNaN(r) || r !== token.reports || r >= token.schedule.length) return
    var sched = token.schedule[r]
    var el = Number(elapsed)
    var interval = now - token.lastReportAt
    var minInterval = r === 0 ? 500 : 420
    // 판정 구간(링이 존 안에 있는 시간) 대략 window*0.55 ~ window*0.77, 지연 여유 포함
    var inZone = !isNaN(el) && el >= sched.window * 0.48 && el <= sched.window * 0.85
    if (hit && inZone && interval >= minInterval) token.hits++
    token.reports++
    token.lastReportAt = now
  }

  function runEnhance(player, key, useProtect, useLuck, useDown, expectId, win, tokenId) {
    // 토큰은 검증 결과와 무관하게 1회용 — 먼저 꺼내서 지운다
    var token = MG_TOKEN[uid(player)]
    delete MG_TOKEN[uid(player)]
    if (!token || token.id !== String(tokenId || '') || nowMs() > token.expiresAt) {
      sendForge(player, '단조 세션이 만료됐습니다. 재료를 쓰지 않았으니 다시 시도해 주세요.')
      return
    }
    if (token.key !== key || token.itemId !== String(expectId || '')) {
      sendForge(player, '단조 대상 장비가 바뀌었습니다. 재료를 쓰지 않았으니 다시 시도해 주세요.')
      return
    }
    // 촉매/창은 토큰에 묶인 값을 쓴다 (패킷 값으로 바꿔치기 불가)
    var v = validateEnhance(player, key, token.protect, token.luck, token.down, expectId, token.win)
    if (v.error) { sendForge(player, v.error); return }
    if (v.state.enh !== token.enh) {
      sendForge(player, '장비 단계가 바뀌었습니다. 재료를 쓰지 않았으니 다시 시도해 주세요.')
      return
    }
    var stack = v.stack
    var state = v.state
    var adminFree = v.adminFree
    var lv = state.enh
    var cost = S.costOf(lv)
    var auditBalBefore = bankBalance(player)
    // 보너스 = 서버가 센 hit 수 (클라 bonus 필드는 읽지 않는다).
    // 너무 빨리 끝난 세션은 hit 를 인정하지 않는다.
    var bonus = 0
    if (nowMs() - token.beginAt >= 2200) bonus = S.mgClampBonus(token.hits)

    // ── 과금 저널 — 예외가 나면 여기 기록된 것만 정확히 환불한다 ──
    var journal = {
      goldPlan: null, stonePlan: null,
      protect: false, down: false, luck: false,
      refunded: false
    }
    function refundJournal() {
      if (journal.refunded || adminFree) return
      journal.refunded = true
      if (journal.protect) giveId(player, F.ITEM_PROTECT, 1)
      if (journal.down) giveId(player, F.ITEM_DOWN, 1)
      if (journal.luck) giveId(player, F.ITEM_LUCK, 1)
      if (journal.stonePlan) refundStones(player, journal.stonePlan)
      if (journal.goldPlan) refundGold(player, journal.goldPlan)
      syncInv(player)
    }

    try {
      if (!adminFree) {
        journal.goldPlan = planGold(player, cost.gold)
        if (!payGold(player, journal.goldPlan)) {
          journal.goldPlan = null
          sendForge(player, '금액을 차감하지 못했습니다. (은행/금 주괴 확인)')
          return
        }
        journal.stonePlan = planStones(player, cost.stones)
        if (!payStones(player, journal.stonePlan)) {
          journal.stonePlan = null
          refundJournal()
          sendForge(player, '강화석을 꺼내지 못했습니다. (낸 것은 돌려드렸습니다)')
          return
        }
      }

      // ── 촉매 — 하나라도 차감 실패하면 롤을 중단하고 전부 환불 ──
      var usedProtect = false
      var usedLuck = false
      var usedDown = false
      if (!adminFree) {
        if (v.protect) {
          if (!takeId(player, F.ITEM_PROTECT, 1)) {
            refundJournal()
            sendForge(player, '파괴 방지석을 꺼내지 못했습니다. (낸 것은 돌려드렸습니다)')
            return
          }
          journal.protect = true
          usedProtect = true
        }
        if (v.down) {
          if (!takeId(player, F.ITEM_DOWN, 1)) {
            refundJournal()
            sendForge(player, '하락 방지권을 꺼내지 못했습니다. (낸 것은 돌려드렸습니다)')
            return
          }
          journal.down = true
          usedDown = true
        }
        if (v.luck) {
          if (!takeId(player, F.ITEM_LUCK, 1)) {
            refundJournal()
            sendForge(player, '성공률 보석을 꺼내지 못했습니다. (낸 것은 돌려드렸습니다)')
            return
          }
          journal.luck = true
          usedLuck = true
        }
      } else {
        usedProtect = v.protect
        usedDown = v.down
        usedLuck = v.luck
      }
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
        refundJournal()
        sendForge(player, '결과를 저장하지 못했습니다.' + (adminFree ? '' : ' (재료는 돌려드렸습니다)'))
        return
      }
      if (adminFree) sessionTouch(ADMIN_SESSION, player)

      refreshPlayer(player)
      // 생활 '대장장이' — 강화를 마칠 때마다 숙련치 (성공 +5 · 유지/하락 +2 · 파괴 +1)
      lifeXp(player, 'blacksmith', blacksmithXpForEnhance(res.outcome))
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
      auditLog({ kind: 'forge_enhance', player: pkey(player), uuid: uid(player), counterparty: '강화',
        item: state.itemId, count: 1, amount: adminFree ? 0 : -cost.gold,
        balanceBefore: auditBalBefore, balanceAfter: bankBalance(player), ref: '',
        note: '+' + lv + ' → +' + res.level + ' · ' + res.outcome + ' · 강화석 ' + (adminFree ? 0 : cost.stones) + '개' +
          (adminFree ? ' · 관리자 무료' : '') + (extras.length ? ' · ' + extras.join(',') : '') })
      sendForge(player, msg, { outcome: res.outcome, from: lv, to: res.level })
      if (res.outcome === 'destroy') {
        safe('announce_destroy', function () { announceDestroy(player, lv, state.itemId, state.grade) })
        safe('world_fx_destroy', function () { worldFxEnhanceDestroy(player) })
      } else if (res.outcome === 'success' && res.level >= SUCCESS_ANNOUNCE_MIN) {
        safe('announce_success', function () { announceSuccess(player, lv, res.level, state.itemId, state.grade) })
        safe('world_fx_success', function () { worldFxEnhanceSuccess(player, res.level) })
      }
    } catch (e) {
      console.error('[Forge] enhance 예외 — 저널 환불: ' + e)
      try { refundJournal() } catch (e2) { console.error('[Forge] 저널 환불 실패: ' + e2) }
      try { sendForge(player, '강화 중 오류가 발생했습니다.' + (adminFree ? '' : ' (낸 것은 돌려드렸습니다)')) } catch (e3) {}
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
  // 주변 월드 연출 (v9-fx, 2026-12-17 형락님 8번)
  //   강화 성공(+6 이상) · 강화 파괴 · 감정 레전드리/신화처럼 큰 순간에만
  //   주변 플레이어(같은 차원, 반경 24~32블록)도 함께 보고 듣는 월드 연출을 뿌린다.
  //   · 파티클: ServerLevel.sendParticles(ParticleOptions, x,y,z, count, dx,dy,dz, speed)
  //     — 1.21.1 바닐라 구현이 반경 32블록 안 플레이어에게 패킷을 보낸다.
  //   · 소리: Level.playSound(Player, x,y,z, SoundEvent, SoundSource, volume, pitch)
  //     — 바닐라 송출 반경이 16×volume 이라 volume 1.5~2.0 이면 24~32블록까지 들린다.
  //   · 연출이 실패해도 강화·감정 결과에는 영향이 없도록 전부 try/catch.
  // ══════════════════════════════════════════════════════════════
  var FX_RADIUS = 32
  var FX_SUCCESS_MIN = SUCCESS_ANNOUNCE_MIN // 6강 이상 성공
  var FX_LEGENDARY = 'legendary'
  var FX_MYTHIC = 'mythic'
  var McParticleTypes = null
  try { McParticleTypes = Java.loadClass('net.minecraft.core.particles.ParticleTypes') } catch (ePt) { McParticleTypes = null }
  var McFxSoundEvents = null
  try { McFxSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSe) { McFxSoundEvents = null }
  var McFxSoundSource = null
  try { McFxSoundSource = Java.loadClass('net.minecraft.sounds.SoundSource') } catch (eSrc) { McFxSoundSource = null }

  // SoundEvents 필드는 1.21.1 에서 SoundEvent 이거나 Holder<SoundEvent> 다 — SoundEvent 로 벗긴다
  function fxSoundOf(name) {
    if (!McFxSoundEvents) return null
    try {
      var v = McFxSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') { var r = v.value(); if (r) return r } } catch (e1) {}
      return v
    } catch (e2) { return null }
  }

  function fxSourceOf(name) {
    if (!McFxSoundSource) return null
    try {
      var s = McFxSoundSource[name]
      return (s === undefined || s === null) ? null : s
    } catch (e) { return null }
  }

  // 같은 차원·반경 32블록 안 플레이어 (월드 레벨을 못 쓸 때의 폴백에도 쓴다)
  function fxPlayersNear(player) {
    var list = []
    try {
      var p0 = posOf(player)
      var d0 = dimOf(player)
      if (!p0) return list
      var all = onlinePlayers(serverOf(player))
      for (var i = 0; i < all.length; i++) {
        var q = all[i]
        if (!q) continue
        if (dimOf(q) !== d0) continue
        var pq = posOf(q)
        if (!pq) continue
        var ddx = pq.x - p0.x, ddy = pq.y - p0.y, ddz = pq.z - p0.z
        if (ddx * ddx + ddy * ddy + ddz * ddz <= FX_RADIUS * FX_RADIUS) list.push(q)
      }
    } catch (e) {}
    return list
  }

  // 월드 사운드 — level.playSound(Player, x,y,z, SoundEvent, SoundSource, vol, pitch)
  function fxPlaySound(player, name, sourceName, volume, pitch) {
    try {
      if (!player) return false
      var ev = fxSoundOf(name)
      if (!ev) return false
      var src = fxSourceOf(sourceName)
      if (!src) return false
      var p = posOf(player)
      if (!p) return false
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      var pt = Number(pitch)
      if (!pt || pt <= 0 || isNaN(pt)) pt = 1
      var lv = null
      try { lv = player.level } catch (eLv) { lv = null }
      if (lv && typeof lv.playSound === 'function') {
        lv.playSound(null, p.x, p.y + 1.0, p.z, ev, src, vol, pt)
        return true
      }
      // 월드 레벨을 못 쓰면 주변 플레이어에게 직접 보낸다
      var near = fxPlayersNear(player)
      var sent = false
      for (var i = 0; i < near.length; i++) {
        var q = near[i]
        if (q && typeof q.playNotifySound === 'function') {
          q.playNotifySound(ev, src, vol, pt)
          sent = true
        }
      }
      return sent
    } catch (e) { return false }
  }

  // 월드 파티클 — level.sendParticles(ParticleOptions, x,y,z, count, dx,dy,dz, speed)
  function fxSpawnParticle(player, name, count, dx, dy, dz, speed, yOff) {
    try {
      if (!player || !McParticleTypes) return false
      var pt = McParticleTypes[name]
      if (pt === undefined || pt === null) return false
      var p = posOf(player)
      if (!p) return false
      var lv = null
      try { lv = player.level } catch (eLv) { lv = null }
      if (!lv || typeof lv.sendParticles !== 'function') return false
      var n = Math.floor(Number(count))
      if (!n || n < 1) n = 1
      var ox = Number(dx), oy = Number(dy), oz = Number(dz), sp = Number(speed)
      if (isNaN(ox)) ox = 0
      if (isNaN(oy)) oy = 0
      if (isNaN(oz)) oz = 0
      if (isNaN(sp)) sp = 0
      var yo = Number(yOff)
      if (isNaN(yo)) yo = 1.0
      lv.sendParticles(pt, p.x, p.y + yo, p.z, n, ox, oy, oz, sp)
      return true
    } catch (e) { return false }
  }

  // +6강 이상 강화 성공 — 모루·레벨업·폭죽 소리 + 화염·엔드·폭죽 파티클 (10강 이상은 조금 더 크게)
  function worldFxEnhanceSuccess(player, toLv) {
    try {
      var to = Number(toLv)
      if (!to || to < FX_SUCCESS_MIN) return false
      var big = to >= 10
      fxPlaySound(player, 'ANVIL_USE', 'PLAYERS', big ? 1.8 : 1.6, 1.0)
      fxPlaySound(player, 'PLAYER_LEVELUP', 'PLAYERS', big ? 2.0 : 1.7, big ? 0.95 : 1.1)
      fxPlaySound(player, 'FIREWORK_ROCKET_TWINKLE', 'PLAYERS', big ? 1.8 : 1.5, big ? 1.0 : 1.15)
      fxSpawnParticle(player, 'FLAME', big ? 30 : 20, 0.55, 0.8, 0.55, 0.02, 1.0)
      fxSpawnParticle(player, 'END_ROD', big ? 40 : 28, 0.75, 0.9, 0.75, 0.05, 1.1)
      fxSpawnParticle(player, 'FIREWORK', big ? 50 : 34, 0.9, 1.0, 0.9, 0.12, 1.2)
      return true
    } catch (e) { return false }
  }

  // 강화 파괴 — 모루 파괴음·폭발음 + 연기·폭발·용암 파티클
  function worldFxEnhanceDestroy(player) {
    try {
      fxPlaySound(player, 'ANVIL_DESTROY', 'PLAYERS', 1.9, 0.9)
      fxPlaySound(player, 'GENERIC_EXPLODE', 'PLAYERS', 2.0, 0.95)
      fxPlaySound(player, 'ITEM_BREAK', 'PLAYERS', 1.5, 0.8)
      fxSpawnParticle(player, 'LARGE_SMOKE', 28, 0.8, 0.9, 0.8, 0.03, 1.0)
      fxSpawnParticle(player, 'EXPLOSION', 4, 0.6, 0.6, 0.6, 0.0, 1.0)
      fxSpawnParticle(player, 'LAVA', 16, 0.6, 0.5, 0.6, 0.0, 0.9)
      fxSpawnParticle(player, 'SMOKE', 20, 0.7, 0.8, 0.7, 0.02, 1.0)
      return true
    } catch (e) { return false }
  }

  // 감정 레전드리/신화 — 등급이 새로 그 등급이 됐을 때만 (prevGrade 와 같으면 조용히)
  function worldFxAppraise(player, grade, prevGrade) {
    try {
      var g = String(grade === undefined || grade === null ? '' : grade)
      if (g !== FX_LEGENDARY && g !== FX_MYTHIC) return false
      var prev = String(prevGrade === undefined || prevGrade === null ? '' : prevGrade)
      if (prev === g) return false
      if (g === FX_MYTHIC) {
        // 신화 — 천둥·토템·엘더 가디언 저주·엔드 포탈 + 보라/금빛 파티클
        fxPlaySound(player, 'LIGHTNING_BOLT_THUNDER', 'WEATHER', 2.0, 1.0)
        fxPlaySound(player, 'TOTEM_USE', 'PLAYERS', 1.9, 0.95)
        fxPlaySound(player, 'ELDER_GUARDIAN_CURSE', 'HOSTILE', 1.6, 0.9)
        fxPlaySound(player, 'END_PORTAL_SPAWN', 'AMBIENT', 1.5, 1.1)
        fxSpawnParticle(player, 'PORTAL', 36, 0.8, 1.0, 0.8, 0.35, 1.2)
        fxSpawnParticle(player, 'REVERSE_PORTAL', 20, 0.6, 0.8, 0.6, 0.1, 1.2)
        fxSpawnParticle(player, 'DRAGON_BREATH', 20, 0.7, 0.7, 0.7, 0.01, 1.0)
        fxSpawnParticle(player, 'END_ROD', 24, 0.9, 1.0, 0.9, 0.06, 1.3)
        fxSpawnParticle(player, 'FIREWORK', 28, 1.0, 1.0, 1.0, 0.14, 1.4)
        fxSpawnParticle(player, 'ENCHANT', 20, 0.8, 0.8, 0.8, 0.2, 1.0)
      } else {
        // 레전드리 — 레벨업·토템·종소리·폭죽 + 금빛 파티클
        fxPlaySound(player, 'PLAYER_LEVELUP', 'PLAYERS', 1.9, 0.9)
        fxPlaySound(player, 'TOTEM_USE', 'PLAYERS', 1.7, 1.1)
        fxPlaySound(player, 'BELL_RESONATE', 'BLOCKS', 1.6, 1.0)
        fxPlaySound(player, 'FIREWORK_ROCKET_TWINKLE', 'PLAYERS', 1.6, 1.0)
        fxSpawnParticle(player, 'FLAME', 26, 0.6, 0.9, 0.6, 0.02, 1.0)
        fxSpawnParticle(player, 'FIREWORK', 32, 0.95, 1.0, 0.95, 0.12, 1.2)
        fxSpawnParticle(player, 'TOTEM_OF_UNDYING', 16, 0.7, 0.9, 0.7, 0.2, 1.1)
        fxSpawnParticle(player, 'ENCHANT', 18, 0.7, 0.8, 0.7, 0.15, 1.0)
        fxSpawnParticle(player, 'END_ROD', 14, 0.7, 0.9, 0.7, 0.04, 1.1)
      }
      return true
    } catch (e) { return false }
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

  function runLock(player, key, wantLock, expectId, win) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다.'); return }
    if (countOf(stack) !== 1) { sendForge(player, '겹쳐 있는 아이템은 잠글 수 없습니다. 1개만 분리해 주세요.'); return }
    if (!nearAnvil(player, freeOf(player, win))) {
      sendForge(player, '모루 근처에서만 잠금을 바꿀 수 있습니다. 모루를 우클릭해 다시 열어 주세요.')
      return
    }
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
  //   · 비용은 서버가 실제 아이템(damage/maxDamage/강화/등급/각인 칸)으로 다시 계산한다
  // ══════════════════════════════════════════════════════════════
  // 생활 '대장장이' 연동 — 강화를 마칠 때마다 숙련치, 수리비는 레벨 비례 할인
  //   · Life_Server_v6 이 global.LifeShared.addLifeXp · blacksmithInfo 를 채운다
  //   · Life 스크립트가 없거나 깨졌으면 술련·할인 없이(0) 그대로 동작한다
  function lifeXp(player, skillId, amount) {
    if (!player) return null
    try {
      var LS = global.LifeShared
      if (LS && typeof LS.addLifeXp === 'function') return LS.addLifeXp(player, skillId, amount)
    } catch (e) {}
    return null
  }

  function blacksmithInfoOf(player) {
    try {
      var LS = global.LifeShared
      if (LS && typeof LS.blacksmithInfo === 'function') {
        var info = LS.blacksmithInfo(player)
        if (info && typeof info.pct === 'number' && isFinite(info.pct)) {
          return { level: Math.max(1, Math.floor(Number(info.level) || 1)), pct: info.pct }
        }
      }
    } catch (e) {}
    return { level: 1, pct: 0 }
  }

  // 강화 결과별 대장장이 숙련치 — 성공 +5 · 유지 +2 · 하락 +2 · 파괴 +1
  function blacksmithXpForEnhance(outcome) {
    if (outcome === 'success') return 5
    if (outcome === 'destroy') return 1
    return 2
  }

  function runRepair(player, key, expectId, win) {
    var stack = stackAt(player, key)
    if (!stack) { sendForge(player, '장비를 찾지 못했습니다. 인벤토리를 확인해 주세요.'); return }
    if (!itemMatches(player, key, expectId)) { sendForge(player, '장비가 다른 칸으로 옮겨졌습니다. 다시 선택해 주세요.'); return }
    if (countOf(stack) !== 1) { sendForge(player, '겹쳐 있는 아이템은 수리할 수 없습니다. 1개만 분리해 주세요.'); return }
    if (!nearAnvil(player, freeOf(player, win))) {
      sendForge(player, '모루 근처에서만 수리할 수 있습니다. 모루를 우클릭해 다시 열어 주세요.')
      return
    }
    var maxDmg = itemMaxDamageOf(stack)
    if (maxDmg <= 0) { sendForge(player, '내구도가 없는 아이템은 수리할 수 없습니다.'); return }
    var dmgBefore = Math.min(maxDmg, itemDamageOf(stack))
    var state = stateOf(stack)
    var bsInfo = blacksmithInfoOf(player)
    var quote = S.repairQuote(state.itemId, dmgBefore, maxDmg, state.enh, state.grade, state.slots, bsInfo.pct)
    // 수리비 NaN/비정상값 방지 — 견적이 숫자가 아니면 과금하지 않는다
    if (!quote || isNaN(Number(quote.gold)) || !isFinite(Number(quote.gold)) || Number(quote.gold) < 0) {
      sendForge(player, '수리비를 계산하지 못했습니다. 잠시 후 다시 시도해 주세요.')
      return
    }
    quote.gold = Math.floor(Number(quote.gold))
    if (dmgBefore <= 0 || !quote.ok || quote.gold <= 0) {
      sendForge(player, '수리할 필요가 없습니다 — 내구도가 가득 찼습니다. (' + maxDmg + ' / ' + maxDmg + ')')
      return
    }

    var adminFree = freeOf(player, win)
    var goldPlan = null
    var auditBalBefore = bankBalance(player)
    if (!adminFree) {
      var gi = goldInfo(player)
      goldPlan = planGold(player, quote.gold)
      if (!goldPlan.ok) {
        sendForge(player, '금액이 부족합니다 — 필요 ' + S.goldText(quote.gold) + '원 / 보유 ' + S.goldText(gi.total) + '원')
        return
      }
      if (!payGold(player, goldPlan)) { sendForge(player, '금액을 차감하지 못했습니다. (은행/금 주괴 확인)'); return }
    }
    try {
      runRepairPaid(player, key, stack, state, quote, maxDmg, adminFree, goldPlan, auditBalBefore)
    } catch (e) {
      console.error('[Forge] repair 예외 — 환불: ' + e)
      if (!adminFree && goldPlan) refundGold(player, goldPlan)
      try { sendForge(player, '수리 중 오류가 발생했습니다.' + (adminFree ? '' : ' (수리비는 돌려드렸습니다)')) } catch (e2) {}
    }
  }

  function runRepairPaid(player, key, stack, state, quote, maxDmg, adminFree, goldPlan, auditBalBefore) {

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

    if (adminFree) sessionTouch(ADMIN_SESSION, player)
    syncInv(player)
    refreshPlayer(player)
    var costTxt = adminFree ? '무료' : (S.goldText(quote.gold) + '원')
    if (!adminFree && Number(quote.discountPct) > 0) costTxt += ' (대장장이 -' + quote.discountPct + '%)'
    var msg = '수리 완료!  ' + itemNameOf(state.itemId) + '  ' + maxDmg + ' / ' + maxDmg + ' (100%)  ·  ' + costTxt
    if (adminFree) msg += '  [관리자 무료]'
    auditLog({ kind: 'forge_repair', player: pkey(player), uuid: uid(player), counterparty: '강화',
      item: state.itemId, count: 1, amount: adminFree ? 0 : -quote.gold,
      balanceBefore: auditBalBefore, balanceAfter: bankBalance(player), ref: '',
      note: '수리 · 내구도 ' + maxDmg + '/' + maxDmg + (adminFree ? ' · 관리자 무료' : '') })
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
    if (!packetGate(event.player, 'refresh', 200)) return
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    sendForge(event.player, '')
  }))

  // 강화 창을 닫으면 관리자 세션도 끝난다 (클라이언트가 닫힐 때 보냄)
  NetworkEvents.dataReceived('forge:close', event => safe('close', () => {
    clearAdminSession(event.player)
    delete OPEN_CTX[uid(event.player)]
    delete MG_TOKEN[uid(event.player)]
    delete MG_CONFIRM[uid(event.player)]
  }))

  // 단조 시작 — 서버 토큰 발급 (파괴 확인 포함)
  NetworkEvents.dataReceived('forge:mg_begin', event => safe('mg_begin', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) { mgDeny(event.player, '점검 중입니다.'); return }
    if (!packetGate(event.player, 'mg_begin', 350)) { mgDeny(event.player, '너무 빠릅니다. 잠시 후 다시 시도해 주세요.'); return }
    runMgBegin(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'protect'), nbtBool(event.data, 'luck'),
      nbtBool(event.data, 'downProtect'), nbtStr(event.data, 'item'), nbtNum(event.data, 'win', 0), nbtBool(event.data, 'confirm'))
  }))

  // 단조 라운드 판정 보고 (서버가 hit 를 센다)
  NetworkEvents.dataReceived('forge:mg_hit', event => safe('mg_hit', () => {
    if (!packetGate(event.player, 'mg_hit', 150)) return
    runMgHit(event.player, nbtStr(event.data, 'token'), nbtNum(event.data, 'round', -1),
      nbtBool(event.data, 'hit'), nbtNum(event.data, 'elapsed', -1))
  }))

  NetworkEvents.dataReceived('forge:mg_cancel', event => safe('mg_cancel', () => {
    var token = MG_TOKEN[uid(event.player)]
    if (token && token.id === nbtStr(event.data, 'token')) delete MG_TOKEN[uid(event.player)]
  }))

  NetworkEvents.dataReceived('forge:enhance', event => safe('enhance', () => {
    // 점검 중 비OP는 재료 차감 전에 차단 (창이 열려 있었거나 패킷을 직접 보내도 마찬가지)
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    if (!packetGate(event.player, 'enhance', 800)) {
      sendForge(event.player, '너무 빠릅니다. 잠시 후 다시 시도해 주세요.')
      return
    }
    // bonus 필드는 읽지 않는다 — 보너스는 서버 토큰에 기록된 hit 수로만 정해진다
    runEnhance(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'protect'), nbtBool(event.data, 'luck'),
      nbtBool(event.data, 'downProtect'), nbtStr(event.data, 'item'), nbtNum(event.data, 'win', 0), nbtStr(event.data, 'token'))
  }))

  // 「분해」는 없어졌습니다 (2026-12-15) — 구버전 클라이언트 패킷이 오더라도
  // 아이템을 꺼내거나 재료·경험치를 지급하지 않고 안내만 합니다.
  NetworkEvents.dataReceived('forge:disassemble', event => safe('disassemble', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    sendForge(event.player, '분해 기능은 없어졌습니다. 모루에서는 강화·수리·잠금만 쓸 수 있습니다.')
  }))

  NetworkEvents.dataReceived('forge:lock', event => safe('lock', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    if (!packetGate(event.player, 'lock', 400)) return
    runLock(event.player, nbtStr(event.data, 'key'), nbtBool(event.data, 'lock'), nbtStr(event.data, 'item'), nbtNum(event.data, 'win', 0))
  }))

  // 수리 — 손상된 장비만. 점검 모드는 강화와 같은 문.
  NetworkEvents.dataReceived('forge:repair', event => safe('repair', () => {
    if (blockIfMaintenance(event.player, FORGE_MAINTENANCE_KEY, '강화')) return
    if (!packetGate(event.player, 'repair', 400)) return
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
        p.tell(Text.gray('  /강화 관리 초기화  ·  재료: ' + names.join(' · ') + ' · 전체(all) — 한글 이름·영문 키 둘 다 가능 (예: 파괴 방지석 10 / protect 10)'))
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
        // 종류는 한글 라벨(공백 포함: '파괴 방지석' 등)과 영문 키(protect 등) 둘 다 받는다.
        // word() 인자 하나로는 공백에서 끊겨 라벨을 못 받으므로, 라벨·키·별칭을
        // 리터럴 노드 체인으로 등록한다 (리터럴이 word() 인자보다 먼저 매칭되고
        // 탭 완성도 된다). 모르는 한 단어 입력은 word() 경로로 받아 종류 목록을 안내한다.
        var doGive = function (ctx, kind) {
          var target = null
          try { target = EA.getPlayer(ctx, 'target') } catch (eT) { target = null }
          if (!target) return 0
          var n = 1
          try { n = IArg.getInteger(ctx, 'count') } catch (eN) { n = 1 }
          if (!kind) {
            var names2 = []
            for (var j = 0; j < S.ADMIN_KINDS.length; j++) {
              names2.push(S.ADMIN_KINDS[j].label + '(' + S.ADMIN_KINDS[j].key + ')')
            }
            try { ctx.source.sendFailure(Text.red('[Forge] 재료 종류: ' + names2.join(' · ') + ' · 전체(all)')) } catch (eF) {}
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
        }
        var targetNode = C.argument('target', EA.player())
        targetNode.then(C.argument('kind', SArg.word())
          .then(C.argument('count', IArg.integer(1, 256))
            .executes(ctx => {
              var kindName = ''
              try { kindName = SArg.getString(ctx, 'kind') } catch (eK) { kindName = '' }
              return doGive(ctx, S.adminKindOf(kindName))
            })
          )
        )
        var kindPhrases = []
        for (var ki = 0; ki < S.ADMIN_KINDS.length; ki++) {
          kindPhrases.push([S.ADMIN_KINDS[ki].label, S.ADMIN_KINDS[ki]])
          kindPhrases.push([S.ADMIN_KINDS[ki].key, S.ADMIN_KINDS[ki]])
        }
        kindPhrases.push(['전체', { all: true }])
        kindPhrases.push(['전부', { all: true }])
        kindPhrases.push(['all', { all: true }])
        // adminKindOf 의 한 단어 별칭도 그대로 (인덱스는 ADMIN_KINDS 순서)
        var kindAliases = [['강화', 0], ['stone', 0], ['방지석', 1], ['보호석', 1],
          ['하락권', 2], ['하락방지권', 2], ['보석', 3], ['성공보석', 3],
          ['결정', 4], ['마력결정', 4]]
        for (var ai = 0; ai < kindAliases.length; ai++) {
          if (S.ADMIN_KINDS[kindAliases[ai][1]]) {
            kindPhrases.push([kindAliases[ai][0], S.ADMIN_KINDS[kindAliases[ai][1]]])
          }
        }
        kindPhrases.forEach(pair => {
          var kindObj = pair[1]
          var node = C.argument('count', IArg.integer(1, 256))
            .executes(ctx => doGive(ctx, kindObj))
          var words = String(pair[0]).split(' ')
          for (var w = words.length - 1; w >= 0; w--) {
            node = C.literal(words[w]).then(node)
          }
          targetNode.then(node)
        })
        GIVE_NODE.then(targetNode)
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
      lastBlock[uid(p)] = null
      OPEN_CTX[uid(p)] = { mode: 'command', at: nowMs() }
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

  // 속성 API 가 실제로 먹혔는지 — 플레이어별 (전역 공유면 한 명의 실패가
  // 다른 사람에게 이중 보정/무보정을 만들었다). 안 먹히면 전투 이벤트에서 직접 보정.
  var ATTR_OK = {}

  function attrOkOf(player) {
    var key = uid(player)
    if (!ATTR_OK[key]) ATTR_OK[key] = { attack: null, armor: null, mine: null }
    return ATTR_OK[key]
  }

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
    var pct = (S.bonusOfItem ? S.bonusOfItem(s.itemId, s.enh, s.slots) : S.bonusOf('tool', s.enh, s.slots)).minePct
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
    // bonusOfItem 정책 그대로: 방패=손 장착 방어, 활/석궁=투사체 공격(rangedAtk,
    // 근접 ATTACK_DAMAGE 속성에 섞지 않는다), 도끼=공격+채굴 이중.
    var out = { atk: 0, rangedAtk: 0, armor: 0, minePct: 0 }
    function bonusItem(itemId, enh, slots) {
      if (S.bonusOfItem) return S.bonusOfItem(itemId, enh, slots)
      var cat = S.categoryOf(itemId)
      var b = S.bonusOf(cat, enh, slots)
      return { atk: b.atk, armor: b.armor, minePct: b.minePct, cat: cat, kind: S.itemKindOf(itemId), applies: '', ranged: false }
    }
    var mh = null
    try { mh = player.mainHandItem } catch (e) {}
    if (!isEmptyStack(mh)) {
      var st = stateOf(mh)
      var b = bonusItem(st.itemId, st.enh, st.slots)
      if (b.applies === 'projectile' || b.ranged) out.rangedAtk += b.atk
      else if (b.applies === 'offhand_or_mainhand') out.armor += b.armor
      else if (b.applies === 'mainhand' || b.cat === 'weapon' || b.cat === 'tool') {
        out.atk += b.atk
        out.minePct += b.minePct
      }
    }
    // 방패는 왼손(오프핸드) 장착 시 방어 합산
    var oh = null
    try { oh = player.offHandItem } catch (eOh) {}
    if (!isEmptyStack(oh)) {
      var os = stateOf(oh)
      var ob = bonusItem(os.itemId, os.enh, os.slots)
      if (ob.applies === 'offhand_or_mainhand') out.armor += ob.armor
    }
    var worn = wornStacks(player)
    for (var i = 0; i < worn.length; i++) {
      var ws = stateOf(worn[i])
      var wb = bonusItem(ws.itemId, ws.enh, ws.slots)
      out.armor += wb.armor
    }
    out.armor = Math.round(out.armor * 100) / 100
    out.atk = Math.round(out.atk * 100) / 100
    out.rangedAtk = Math.round(out.rangedAtk * 100) / 100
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
    // 채굴 경로(아이템 컴포넌트/플레이어 속성)까지 서명에 넣어, 경로가 바뀌면
    // 값이 같아도 다시 걸어 이중 적용(컴포넌트+속성)이 남지 않게 한다
    var sig = b.atk + '/' + b.armor + '/' + b.minePct + '/' + (mineRes > 0 ? 'item' : 'attr')
    var key = uid(player)
    if (!force && APPLIED[key] === sig) return
    APPLIED[key] = sig
    var okMap = attrOkOf(player)
    okMap.attack = applyAttr(player, ATTR_SPECS[0], b.atk)
    okMap.armor = applyAttr(player, ATTR_SPECS[1], b.armor)
    // 채굴 속도 — 아이템 컴포넌트가 1순위, 그 경로를 못 쓰면 플레이어 속성으로 대신 건다
    //   (둘 다 걸리면 두 배가 되므로, 아이템으로 걸었으면 플레이어 쪽은 지운다)
    if (mineRes > 0) okMap.mine = applyAttr(player, ATTR_SPECS[2], 0)
    else okMap.mine = applyAttr(player, ATTR_SPECS[2], b.minePct / 100)
  }

  // 접속/리스폰/사망 때는 속성을 처음부터 다시 건다
  try {
    PlayerEvents.loggedIn(event => safe('login', () => {
      if (!event.player) return
      // v8: 예전 영구 무료 토글 값을 지운다 (이제 읽지 않지만 남아 있으면 혼란만 됨)
      clearAllAdminSessions(event.player)
      try { event.player.persistentData.putBoolean(F.KEY_FREE, false) } catch (eFree) {}
      APPLIED[uid(event.player)] = ''
      refreshPlayer(event.player, true)
      // 보류 중이던 환불(인벤 가득 참 등)을 접속 시 지급
      deliverPending(event.player)
      // 예전 버전에서 각인한 장비(칸만 있고 실제 인첸트 컴포넌트가 빈 것)를 접속할 때 되살린다
      syncEnchantComponents(event.player)
    }))
    PlayerEvents.respawned(event => safe('respawn', () => {
      if (!event.player) return
      APPLIED[uid(event.player)] = ''
      refreshPlayer(event.player, true)
    }))
    PlayerEvents.loggedOut(event => safe('logout', () => {
      if (!event.player) return
      clearAllAdminSessions(event.player)
      var key = uid(event.player)
      delete APPLIED[key]
      delete ATTR_OK[key]
      delete OPEN_CTX[key]
      delete MG_TOKEN[key]
      delete MG_CONFIRM[key]
      delete RATE[key]
      delete NJ.cache[key]
      delete lastBlock[key]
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
    if (player.age % 100 === 0) {
      syncEnchantComponents(player)
      deliverPending(player)
    }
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
      if (bT.armor > 0 && attrOkOf(target).armor === false) {
        var cut = Math.min(0.8, bT.armor * 0.04)
        dmg = dmg * (1 - cut)
        setDamage(event, dmg)
      }
    }

    if (!attacker || attacker === target) return
    var isAttackerPlayer = false
    try { isAttackerPlayer = attacker.isPlayer() } catch (e5) { isAttackerPlayer = false }
    if (!isAttackerPlayer) return

    // ── 때리는 쪽이 플레이어 ──
    var b = gearBonus(attacker)
    // 활/석궁/삼지창 투사체 피해에는 ATTACK_DAMAGE 속성이 실리지 않으므로
    // 강화 공격 보너스를 화살 피해에 직접 더한다 (속성이 먹혀도 마찬가지).
    var direct = null
    try { direct = source.getDirectEntity() } catch (eDir) { direct = null }
    var isProjectile = !!direct && direct !== attacker
    var mhKind = ''
    try {
      var mhStack = attacker.mainHandItem
      if (!isEmptyStack(mhStack)) mhKind = S.itemKindOf(itemIdOf(mhStack))
    } catch (eKind) {}
    var rangedKind = mhKind === 'bow' || mhKind === 'crossbow' || mhKind === 'trident'
    var shootKind = mhKind === 'bow' || mhKind === 'crossbow'
    var projBonus = b.rangedAtk > 0 ? b.rangedAtk : (mhKind === 'trident' ? b.atk : 0)
    if (isProjectile && rangedKind && projBonus > 0) {
      if (!setDamage(event, dmg + projBonus)) warnOnce('dmg_set', '피해량 조절 실패')
    } else if (!isProjectile && shootKind && b.rangedAtk > 0) {
      // 2026-12-21 — 궁수 스킬(관통 사격·다중 사격)처럼 활·발사 무기를 들고 직접 피해를 주는
      // 경우(모드 직사 무기 포함)에도 강화된 활의 화살 피해 보너스를 더한다.
      // (삼지창은 위 b.atk 속성 경로라 여기서 더하지 않는다 — 이중 적용 방지)
      if (!setDamage(event, dmg + b.rangedAtk)) warnOnce('dmg_set', '피해량 조절 실패')
    } else if (!isProjectile && b.atk > 0 && attrOkOf(attacker).attack === false) {
      if (!setDamage(event, dmg + b.atk)) warnOnce('dmg_set', '피해량 조절 실패')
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
    uid: uid,
    nearAnvil: nearAnvil,
    packetGate: packetGate,
    deliverPending: deliverPending,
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
    worldFxEnhanceSuccess: worldFxEnhanceSuccess,
    worldFxEnhanceDestroy: worldFxEnhanceDestroy,
    worldFxAppraise: worldFxAppraise,
    fxPlaySound: fxPlaySound,
    fxSpawnParticle: fxSpawnParticle,
    FX_RADIUS: FX_RADIUS,
    josa: josa,
    isEmptyStack: isEmptyStack,
    itemIdOf: itemIdOf,
    itemNameOf: itemNameOf,
    itemDamageOf: itemDamageOf,
    itemMaxDamageOf: itemMaxDamageOf,
    repairStackToFull: repairStackToFull,
    lifeXp: lifeXp,
    blacksmithInfoOf: blacksmithInfoOf,
    blacksmithXpForEnhance: blacksmithXpForEnhance,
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
