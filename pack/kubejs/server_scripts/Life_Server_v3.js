// kubejs/server_scripts/Life_Server_v3.js
// 생활 숙련 서버 로직 — 인게임 행동으로 숙련치를 쌓고, 승급시키고, 저장한다.
// 필요: kubejs/startup_scripts/Life_Shared_v1.js (표/공용 함수) + kubejs/client_scripts/Life_Client_v13.js (화면)
//
// v3 — 인게임 사진에서 나온 두 가지
//   · 보유 금액이 "확인 중" 에서 멈추던 것: 상점과 같은 6단계로 Numismatics 계좌를 찾는다
//     (getAccount(uuid) · accounts 맵 · 저장 데이터 · levelLoaded 재로드 · 리플렉션 · 계좌 생성)
//   · 장신구 패널에서 바로 장착/해제: life:curio_click { type, index } → setEquippedCurio
//   · /생활 진단 — 잔액·장신구 슬롯 상태를 인게임에서 확인
//
// v2 — life:open / life:bar_info 에 money 필드 추가 (원 단위 정수, 계좌를 못 찾으면 -1)
//
// 저장: player.persistentData 의 'life_skills' 문자열 키
//       "mining:3:45\nfarming:1:0\n..."  (스킬:단계:현재숙련치)
//
// 명령
//   /생활                        생활 숙련 화면 열기
//   /생활관리 정보               내 숙련치 보기 (OP)
//   /생활관리 테스트 <스킬> <n>  숙련치 n 만큼 올리기 (OP, 승급 알림까지 그대로)
//   /생활관리 설정 <스킬> <단계>  단계를 직접 바꾸기 (OP)
//   /생활관리 초기화 [스킬]       전체 또는 한 스킬만 1단계로 (OP)
//   /위치 · /위치 켜기·끄기·목록   위치 공유 (파티가 아니어도 켠 사람끼리 좌표 공유, 1초마다)
//   /생활 진단                    잔액·장신구 슬롯 상태 확인
//
// 적립 기준
//   채광  광물 블록을 캘 때 (석탄 2 · 일반 3 · 다이아/에메랄드 6 · 고대 잔해 10)
//   농사  다 자란 작물을 거둘 때 +1 (덜 자란 작물은 인정하지 않는다)
//   축산  가축을 잡을 때 +3 · 양털 깎기 +2 · 우유 짜기 +1 · 번식 성공 +4
//   낚시  물고기를 건져 올릴 때 +3
//   요리  제작대에서 음식 아이템을 만들 때 +1
//   제련  화로·용광로·훈연기에서 결과물을 꺼낼 때 +1
(() => {
  var S = global.LifeShared
  if (!S) {
    console.error('[Life] kubejs/startup_scripts/Life_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var SKILL_KEY = 'life_skills'
  var OP_LEVEL = 2
  var MAX_LEVEL = S.MAX_LEVEL

  // ══════════════════════════════════════════════
  // 공통 도구
  // ══════════════════════════════════════════════
  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Life] ' + label + ': ' + e) }
    return undefined
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) return Number(data.getDouble(key))
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // KubeJS 이벤트는 대부분 getEntity()/getItem() 을 프로퍼티로도 읽을 수 있다.
  // 버전에 따라 이름이 달라도 안전하게 꺼내기 위한 도우미.
  function evEntity(event) {
    try { var e = event.entity; if (e) return e } catch (err) {}
    try { var e2 = event.getEntity(); if (e2) return e2 } catch (err2) {}
    try { var e3 = event.player; if (e3) return e3 } catch (err3) {}
    return null
  }

  function evItem(event) {
    try { var s = event.item; if (s) return s } catch (err4) {}
    try { var s2 = event.getItem(); if (s2) return s2 } catch (err5) {}
    try { var s3 = event.output; if (s3) return s3 } catch (err6) {}
    return null
  }

  function playerName(p) {
    try { if (p.username) return String(p.username) } catch (e) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return '?'
  }

  function isOp(p) {
    try { return Boolean(p.hasPermissions(OP_LEVEL)) } catch (e) { return false }
  }

  function tell(p, text) {
    try { p.tell(text) } catch (e) {}
  }

  // 엔티티 종류를 'minecraft:cow' 같은 문자열로 뽑는다.
  // e.type 이 문자열이든 EntityType 이든 'EntityType[minecraft:cow]' 에서 앞뒤를 잘라 낸다.
  function entityIdOf(e) {
    var raw = ''
    try { raw = String(e.type) } catch (err) { raw = '' }
    if (!raw) { try { raw = String(e.getType()) } catch (err2) { raw = '' } }
    var lower = raw.toLowerCase()
    var colon = lower.indexOf(':')
    if (colon < 0) return ''
    var start = colon
    while (start > 0) {
      var ch = lower.charAt(start - 1)
      if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_' || ch === '.' || ch === '-') start--
      else break
    }
    var end = colon + 1
    while (end < lower.length) {
      var c2 = lower.charAt(end)
      if ((c2 >= 'a' && c2 <= 'z') || (c2 >= '0' && c2 <= '9') || c2 === '_' || c2 === '.' || c2 === '-' || c2 === '/') end++
      else break
    }
    return lower.substring(start, end)
  }

  // ══════════════════════════════════════════════
  // 보유 금액 — Create: Numismatics 은행 계좌 (없으면 -1)
  //   v3: 상점(Shop_Server_v11)과 같은 순서로 계좌를 찾는다. v2 는 두 가지만 시도해서,
  //       BANK.accounts 가 아직 비었거나 클래스 로드가 늦으면 인게임에 계속 "확인 중" 이 남았다.
  //     ① 클래스 다시 읽기  ② getAccount(uuid)  ③ BANK.accounts 맵
  //     ④ 저장 데이터(BankSavedData)  ⑤ levelLoaded 재로드  ⑥ 리플렉션
  //     ⑦ 정말 계좌가 없을 때만 getOrCreateAccount (모드와 같은 동작)
  //   실패해도 생활 기능에는 영향이 없게 전부 try/catch.
  // ══════════════════════════════════════════════
  var NJ = {
    numismatics: null, bankSavedData: null,
    classClass: null, uuidClass: null, bank: null, warned: false,
    lastSteps: ''
  }

  function njLoad(name) {
    try {
      var c = Java.loadClass(name)
      return c || null
    } catch (e) {
      return null
    }
  }

  // 모드 클래스는 스크립트가 먼저 돌면 못 읽을 수 있다 — 필요한 것만 계속 다시 본다
  function njClasses() {
    if (!NJ.numismatics) NJ.numismatics = njLoad('dev.ithundxr.createnumismatics.Numismatics')
    if (!NJ.bankSavedData) NJ.bankSavedData = njLoad('dev.ithundxr.createnumismatics.content.backend.BankSavedData')
    if (!NJ.classClass) NJ.classClass = njLoad('java.lang.Class')
    if (!NJ.uuidClass) NJ.uuidClass = njLoad('java.util.UUID')
  }

  function njReadBank() {
    var bank = null
    if (NJ.numismatics) {
      try { bank = NJ.numismatics.BANK } catch (e1) { bank = null }
    }
    if (!bank && NJ.classClass) {
      try {
        bank = NJ.classClass.forName('dev.ithundxr.createnumismatics.Numismatics').getField('BANK').get(null)
      } catch (e2) { bank = null }
    }
    return bank || null
  }

  function njBank() {
    njClasses()
    if (!NJ.bank) NJ.bank = njReadBank()
    if (!NJ.bank && !NJ.warned) {
      NJ.warned = true
      console.info('[Life] Create: Numismatics 은행(BANK)을 아직 읽지 못했습니다 — 잔액을 볼 때마다 다시 시도합니다.')
    }
    return NJ.bank
  }

  function njUuidOf(p) {
    if (!p) return null
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) {
      try { u = p.uuid } catch (e2) { u = null }
    }
    return u || null
  }

  function njAccounts(bank) {
    if (!bank) return null
    try { return bank.accounts || null } catch (e) {}
    return null
  }

  function njMapGet(map, uuid) {
    if (!map || !uuid) return null
    try {
      var a = map.get(uuid)
      if (a) return a
    } catch (e1) {}
    try {
      var s = String(uuid)
      if (s && s !== '[object Object]') {
        var b = map.get(s)
        if (b) return b
      }
    } catch (e2) {}
    return null
  }

  // 오버로드가 애매할 때 — 이름과 인자 수가 맞는 메서드를 하나씩 시도
  function njReflect(bank, name, arg) {
    if (!bank) return null
    try {
      var ms = bank.getClass().getMethods()
      var n = Number(ms.length)
      for (var i = 0; i < n; i++) {
        var m = ms[i]
        var mn = ''
        try { mn = String(m.getName()) } catch (e0) { continue }
        if (mn !== name) continue
        var pc = -1
        try { pc = Number(m.getParameterCount()) } catch (e1) { continue }
        if (pc !== 1) continue
        try {
          var r = m.invoke(bank, arg)
          if (r) return r
        } catch (e2) {}
      }
    } catch (e) {}
    return null
  }

  function njServerOf(p) {
    var s = null
    try { s = p.getServer() } catch (e1) { s = null }
    if (!s) {
      try { s = p.server } catch (e2) { s = null }
    }
    return s || null
  }

  // BANK.accounts 에 없는 계좌를 저장 데이터에서 찾았으면 맵에도 넣어 모드와 같은 계좌를 보게 한다
  function njAdopt(bank, uuid, acct) {
    try {
      var m = njAccounts(bank)
      if (!m) return
      if (!njMapGet(m, uuid)) {
        m.put(uuid, acct)
        try { bank.markBankDirty() } catch (e1) {}
      }
    } catch (e) {}
  }

  // 계좌 하나 — 진단용으로 마지막 경로를 NJ.lastSteps 에 남긴다.
  //   계좌를 새로 만들지는 않는다 (인벤토리를 열었다고 은행 계좌가 생기면 안 된다).
  function njAccount(p) {
    var steps = []
    var bank = njBank()
    if (!bank) { NJ.lastSteps = 'BANK=null'; return null }
    var uuid = njUuidOf(p)
    if (!uuid) { NJ.lastSteps = 'UUID=null'; return null }

    var acct = null
    try { acct = bank.getAccount(uuid) } catch (e1) { acct = null }
    if (acct) steps.push('getAccount(uuid)')
    if (!acct) {
      acct = njMapGet(njAccounts(bank), uuid)
      if (acct) steps.push('accounts.get(uuid)')
    }

    if (!acct && NJ.bankSavedData) {
      try {
        var sd = NJ.bankSavedData.load(njServerOf(p))
        if (sd) acct = njMapGet(sd.getAccounts(), uuid)
      } catch (e2) { acct = null }
      if (acct) {
        steps.push('저장 데이터')
        njAdopt(bank, uuid, acct)
      }
    }

    // accounts 맵이 비어 있으면(월드 로드 이벤트를 놓쳤을 수 있다) 한 번 다시 읽게 한다
    if (!acct) {
      try {
        var m = njAccounts(bank)
        var size = m ? Number(m.size()) : -1
        if (size === 0) {
          var srv = njServerOf(p)
          if (srv) {
            bank.levelLoaded(srv.overworld())
            steps.push('재로드')
            try { acct = bank.getAccount(uuid) } catch (e3) { acct = null }
          }
        }
      } catch (e4) {}
    }

    if (!acct) {
      acct = njReflect(bank, 'getAccount', uuid)
      if (acct) steps.push('리플렉션(uuid)')
    }
    if (!acct) {
      acct = njReflect(bank, 'getAccount', p)
      if (acct) steps.push('리플렉션(player)')
    }

    NJ.lastSteps = steps.length > 0 ? steps.join(' > ') : '찾지 못함'
    return acct || null
  }

  // 잔액 (원). 모르면 -1 · 은행은 읽히는데 계좌가 없으면 0 (모드도 그때 계좌를 만든다)
  function moneyOf(p) {
    try {
      var bank = njBank()
      if (!bank) return -1
      var acct = njAccount(p)
      if (!acct) return 0
      var bal = -1
      try { bal = Math.floor(Number(acct.getBalance())) } catch (e3) { bal = -1 }
      if (isNaN(bal) || bal < 0) return -1
      return bal
    } catch (e) {
      return -1
    }
  }

  // 월드가 새로 로드되면 Numismatics 은행 인스턴스가 바뀔 수 있다 — 잡아 둔 참조를 버린다
  try {
    ServerEvents.loaded(event => {
      NJ.bank = null
      NJ.numismatics = null
      NJ.bankSavedData = null
      NJ.warned = false
    })
  } catch (eLoaded) {
    console.error('[Life] ServerEvents.loaded 등록 실패: ' + eLoaded)
  }

  // ══════════════════════════════════════════════
  // 장신구(Curios) — 인벤토리 옆 패널에서 바로 끼우고 빼기
  //   클라이언트는 "몇 번째 칸을 눌렀다"만 보낸다: life:curio_click { type, index }
  //   서버가 커서에 든 아이템(containerMenu.getCarried())을 보고 옮긴다.
  //     · 커서에 아이템이 있으면 → 그 칸에 장착 (한 개만, 남은 개수는 커서에 그대로)
  //     · 빈 손이면 → 그 칸의 장신구를 커서로 회수
  //   장착은 ICuriosItemHandler#setEquippedCurio 를 쓴다 (모드가 장착/해제 이벤트와 속성 갱신을 처리한다).
  //   칸에 맞는지는 IDynamicStackHandler#isItemValid 로 먼저 확인한다.
  // ══════════════════════════════════════════════
  var CU = { api: null, tried: false, isClass: null }

  var CURIO_KIND_NAME = {
    necklace: '목걸이', ring: '반지', belt: '허리띠', charm: '부적', back: '등',
    head: '머리', hands: '손', feet: '발', body: '몸', bracelet: '팔찌', curio: '장신구'
  }

  function curiousApi() {
    if (CU.tried) return CU.api
    CU.tried = true
    CU.api = njLoad('top.theillusivec4.curios.api.CuriosApi')
    if (!CU.api) CU.tried = false   // 모드가 늦게 뜰 수 있다 — 다음에 다시
    return CU.api
  }

  function curioKind(type) {
    var t = String(type || '').toLowerCase()
    return CURIO_KIND_NAME[t] || t
  }

  function curioEmptyStack() {
    if (!CU.isClass) CU.isClass = njLoad('net.minecraft.world.item.ItemStack')
    if (CU.isClass) {
      try { return CU.isClass.EMPTY } catch (e) {}
    }
    return null
  }

  function curioHandler(p) {
    var api = curiousApi()
    if (!api || !p) return null
    var opt = null
    try { opt = api.getCuriosInventory(p) } catch (e1) { return null }
    if (!opt) return null
    var h = null
    try { h = opt.orElse(null) } catch (e2) { h = null }
    if (!h) {
      try { h = opt.resolve().orElse(null) } catch (e3) { h = null }
    }
    return h || null
  }

  function curioStacks(handler, type) {
    if (!handler) return null
    var opt = null
    try { opt = handler.getStacksHandler(String(type)) } catch (e1) { return null }
    if (!opt) return null
    var h = null
    try { h = opt.orElse(null) } catch (e2) { h = null }
    if (!h) return null
    try { return h.getStacks() } catch (e3) {}
    return null
  }

  // 이 아이템이 낄 수 있는 칸 이름들 (안내 문구용)
  function curioAllowedKinds(stack, p) {
    var out = []
    var api = curiousApi()
    if (!api || !stack) return out
    try {
      var m = api.getItemStackSlots(stack, p.level())
      var it = m.keySet().iterator()
      while (it.hasNext()) out.push(String(it.next()))
    } catch (e) {}
    return out
  }

  function giveBack(p, stack) {
    if (!stack) return
    var ok = false
    try { ok = Boolean(p.getInventory().add(stack)) } catch (e1) { ok = false }
    if (!ok) {
      try { p.drop(stack, false) } catch (e2) {}
    }
  }

  function curioSlotStack(stacks, i) {
    if (!stacks) return null
    try { return stacks.getStackInSlot(i) } catch (e) {}
    return null
  }

  function curioIsEmpty(st) {
    if (!st) return true
    try { return (typeof st.isEmpty === 'function') ? st.isEmpty() : false } catch (e) {}
    return true
  }

  function curioClick(p, type, index) {
    if (!p) return
    var handler = curioHandler(p)
    if (!handler) {
      tell(p, Text.red('[장신구] Curios 모드를 찾지 못했습니다.'))
      return
    }
    var stacks = curioStacks(handler, type)
    if (!stacks) {
      tell(p, Text.red('[장신구] ' + curioKind(type) + ' 칸이 없습니다.'))
      return
    }
    var n = 0
    try { n = Number(stacks.getSlots()) } catch (e0) { n = 0 }
    var i = Math.floor(Number(index))
    if (isNaN(i) || i < 0 || i >= n) {
      tell(p, Text.red('[장신구] 칸 번호가 맞지 않습니다.'))
      return
    }

    var menu = null
    try { menu = p.containerMenu } catch (e1) { menu = null }

    var worn = null
    try { worn = stacks.getStackInSlot(i) } catch (e2) { worn = null }
    var wornEmpty = true
    try { wornEmpty = !worn || (typeof worn.isEmpty === 'function' ? worn.isEmpty() : false) } catch (e3) { wornEmpty = true }

    var carried = null
    if (menu) {
      try { carried = menu.getCarried() } catch (e4) { carried = null }
    }
    var carriedEmpty = true
    try { carriedEmpty = !carried || (typeof carried.isEmpty === 'function' ? carried.isEmpty() : false) } catch (e5) { carriedEmpty = true }

    // ① 빈 손으로 눌렀다 — 그 칸의 장신구를 커서로 꺼낸다
    if (carriedEmpty) {
      if (wornEmpty) {
        tell(p, Text.gray('[장신구] ' + curioKind(type) + ' 칸이 비어 있습니다.'))
        return
      }
      var back = null
      try { back = worn.copy() } catch (e6) { back = worn }
      try {
        handler.setEquippedCurio(String(type), i, curioEmptyStack())
      } catch (e7) {
        tell(p, Text.red('[장신구] 꺼내지 못했습니다: ' + e7))
        return
      }
      // 진짜로 벗겨졌는지 확인 — 안 벗겨졌는데 커서로 보내면 아이템이 복제된다
      if (!curioIsEmpty(curioSlotStack(stacks, i))) {
        tell(p, Text.red('[장신구] 이 장신구는 지금 벗을 수 없습니다.'))
        return
      }
      try {
        if (menu) {
          menu.setCarried(back)
          menu.broadcastChanges()
        }
      } catch (e8) {}
      tell(p, Text.green('[장신구] ' + curioKind(type) + ' 칸의 장신구를 꺼냈습니다.'))
      return
    }

    // ② 커서에 아이템을 들고 눌렀다 — 그 칸에 장착
    var fits = false
    try { fits = Boolean(stacks.isItemValid(i, carried)) } catch (e9) { fits = false }
    var itemName = ''
    try { itemName = String(carried.getHoverName().getString()) } catch (e10) { itemName = '이 아이템' }
    if (!fits) {
      var kinds = curioAllowedKinds(carried, p)
      var hint = ' 장신구 아이템이 아닙니다.'
      if (kinds.length > 0) {
        var labels = []
        for (var k = 0; k < kinds.length; k++) labels.push('[' + curioKind(kinds[k]) + ']')
        hint = ' 낄 수 있는 칸: ' + labels.join(' ')
      }
      tell(p, Text.red('[장신구] ' + itemName + '은(는) ' + curioKind(type) + ' 칸에 낄 수 없습니다.' + hint))
      return
    }

    var one = null
    try { one = carried.copyWithCount(1) } catch (e11) {
      try {
        one = carried.copy()
        one.setCount(1)
      } catch (e12) { one = null }
    }
    if (!one) {
      tell(p, Text.red('[장신구] 아이템을 옮기지 못했습니다.'))
      return
    }

    var oldCopy = null
    if (!wornEmpty) {
      try { oldCopy = worn.copy() } catch (e13) { oldCopy = worn }
    }

    try {
      handler.setEquippedCurio(String(type), i, one)
    } catch (e14) {
      tell(p, Text.red('[장신구] 장착하지 못했습니다: ' + e14))
      return
    }

    // 진짜로 장착됐는지 확인 — 안 됐는데 커서를 비우면 아이템을 잃는다
    if (curioIsEmpty(curioSlotStack(stacks, i))) {
      tell(p, Text.red('[장신구] ' + itemName + '을(를) 장착하지 못했습니다. (모드가 거절했습니다)'))
      return
    }

    // 커서에서 한 개를 빼고, 벗겨진 장신구는 커서(또는 가방)로 돌려 준다
    try {
      var count = 1
      try { count = Number(carried.getCount()) } catch (e15) { count = 1 }
      if (count <= 1) {
        if (menu) menu.setCarried(oldCopy === null ? curioEmptyStack() : oldCopy)
      } else {
        try { carried.shrink(1) } catch (e16) {}
        if (oldCopy !== null) giveBack(p, oldCopy)
      }
      if (menu) menu.broadcastChanges()
    } catch (e17) {}

    tell(p, Text.green('[장신구] ' + curioKind(type) + ' 칸에 ' + itemName + '을(를) 장착했습니다.'))
  }

  // ══════════════════════════════════════════════
  // 저장
  // ══════════════════════════════════════════════
  function loadSkills(p) {
    var text = ''
    try { text = nbtStr(p.persistentData, SKILL_KEY) } catch (e) { text = '' }
    return S.parseSkills(text)
  }

  function saveSkills(p, skills) {
    try {
      p.persistentData.putString(SKILL_KEY, S.skillsToText(skills))
      return true
    } catch (e) {
      console.error('[Life] 숙련치 저장 실패: ' + e)
      return false
    }
  }

  // ══════════════════════════════════════════════
  // 숙련치 적립 + 승급
  // ══════════════════════════════════════════════
  function addXp(p, skillId, amount) {
    var sk = S.skillById(skillId)
    if (!sk || !p) return 0
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return 0

    var skills = loadSkills(p)
    var cur = skills[skillId] || { level: 1, xp: 0 }
    if (cur.level >= MAX_LEVEL) return 0

    cur.xp = Math.max(0, Math.floor(Number(cur.xp) || 0)) + amt
    var levels = 0
    var titles = []
    while (cur.level < MAX_LEVEL) {
      var need = S.needFor(skillId, cur.level)
      if (need <= 0 || cur.xp < need) break
      cur.xp -= need
      cur.level += 1
      levels += 1
      var t = S.titleAt(skillId, cur.level)
      if (t) titles.push(t)
    }
    if (cur.level >= MAX_LEVEL) cur.xp = 0
    skills[skillId] = cur
    saveSkills(p, skills)

    if (levels > 0) announce(p, sk, cur, titles)
    return levels
  }

  function announce(p, sk, cur, titles) {
    try {
      p.tell(Text.gold('★ 생활 숙련 상승! ')
        .append(Text.of(sk.name + ' ' + cur.level + '단계 ' + S.levelName(cur.level))))
    } catch (e) {}
    for (var i = 0; i < titles.length; i++) {
      try {
        p.tell(Text.yellow('  칭호 획득: ').append(Text.of('[' + titles[i] + ']'))
          .append(Text.gray(' (프로필 칭호 목록에서 확인)')))
      } catch (e2) {}
    }
    if (cur.level < MAX_LEVEL) {
      try {
        var left = S.needFor(sk.id, cur.level) - cur.xp
        p.tell(Text.gray('  ' + sk.name + ' 다음 단계까지 숙련치 ' + S.fmt(left > 0 ? left : 0) + ' 남았습니다.'))
      } catch (e3) {}
    }
  }

  // ══════════════════════════════════════════════
  // 1) 채광 — 광물 블록
  // ══════════════════════════════════════════════
  function miningXp(id) {
    if (id === 'minecraft:ancient_debris') return 10
    if (id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0) return 6
    if (id.indexOf('coal') >= 0) return 2
    if (id.indexOf('nether_quartz') >= 0) return 3
    return 3
  }

  function isOreBlock(block, id) {
    if (id.indexOf('_ore') >= 0) return true
    if (id === 'minecraft:ancient_debris') return true
    try { if (block.hasTag('#c:ores') || block.hasTag('#minecraft:ores')) return true } catch (e) {}
    return false
  }

  BlockEvents.broken(event => safe('mining', () => {
    var p = event.player
    if (!p) return
    var id = String(event.block.id)
    if (!isOreBlock(event.block, id)) return
    addXp(p, 'mining', miningXp(id))
  }))

  // ══════════════════════════════════════════════
  // 2) 농사 — 다 자란 작물
  // ══════════════════════════════════════════════
  var CROP_IDS = {
    'minecraft:wheat': 1,
    'minecraft:carrots': 1,
    'minecraft:potatoes': 1,
    'minecraft:beetroots': 1,
    'minecraft:nether_wart': 1,
    'minecraft:cocoa': 1,
    'minecraft:torchflower_crop': 1,
    'minecraft:pitcher_crop': 1,
    'minecraft:sweet_berry_bush': 1
  }
  // 나이(age) 속성이 없는 작물 — 달려 있으면 그 자체로 다 자란 것
  var RIPE_BLOCKS = {
    'minecraft:pumpkin': 1,
    'minecraft:melon': 1
  }

  var AGE_PROPS = []
  var agePropsBroken = false
  function initAgeProps() {
    if (AGE_PROPS.length > 0 || agePropsBroken) return
    try {
      var BSP = Java.loadClass('net.minecraft.world.level.block.state.properties.BlockStateProperties')
      var defs = [['AGE_1', 1], ['AGE_2', 2], ['AGE_3', 3], ['AGE_4', 4], ['AGE_5', 5],
        ['AGE_7', 7], ['AGE_8', 8], ['AGE_15', 15], ['AGE_25', 25]]
      for (var i = 0; i < defs.length; i++) {
        try {
          var prop = BSP[defs[i][0]]
          if (prop) AGE_PROPS.push({ prop: prop, max: defs[i][1] })
        } catch (e) {}
      }
      if (AGE_PROPS.length < 1) agePropsBroken = true
    } catch (e2) {
      agePropsBroken = true
      console.error('[Life] 작물 나이(age) 속성을 읽을 수 없어 농사 숙련은 블록 확인만 합니다: ' + e2)
    }
  }
  initAgeProps()

  function cropStateOf(block) {
    try { if (block && block.blockState) return block.blockState } catch (e) {}
    try { if (block && typeof block.getBlockState === 'function') return block.getBlockState() } catch (e2) {}
    return null
  }

  // { age, max } 또는 null
  function cropAgeInfo(state) {
    if (!state || AGE_PROPS.length < 1) return null
    for (var i = 0; i < AGE_PROPS.length; i++) {
      try {
        var v = state.getValue(AGE_PROPS[i].prop)
        if (v !== null && v !== undefined) return { age: Number(String(v)), max: AGE_PROPS[i].max }
      } catch (e) {}
    }
    return null
  }

  // 작물별 최대 나이 (blockState 경로가 실패했을 때 properties 문자열로 확인)
  var CROP_MAX_AGE = {
    'minecraft:wheat': 7, 'minecraft:carrots': 7, 'minecraft:potatoes': 7,
    'minecraft:beetroots': 3, 'minecraft:nether_wart': 3, 'minecraft:cocoa': 2,
    'minecraft:torchflower_crop': 4, 'minecraft:pitcher_crop': 4, 'minecraft:sweet_berry_bush': 3
  }

  function cropAgeFromProps(block, id) {
    try {
      var props = block.properties
      if (!props) return null
      var raw = null
      try { raw = typeof props.get === 'function' ? props.get('age') : null } catch (e) {}
      if (raw === null || raw === undefined) {
        try { raw = props['age'] } catch (e2) {}
      }
      if (raw === null || raw === undefined) return null
      var max = CROP_MAX_AGE[id]
      if (max === undefined) return null
      return { age: Number(String(raw)), max: max }
    } catch (e3) {}
    return null
  }

  BlockEvents.broken(event => safe('farming', () => {
    var p = event.player
    if (!p) return
    var id = String(event.block.id)
    if (RIPE_BLOCKS[id]) {
      addXp(p, 'farming', 1)
      return
    }
    if (!CROP_IDS[id]) return
    var info = cropAgeInfo(cropStateOf(event.block))
    if (!info) info = cropAgeFromProps(event.block, id)
    if (info) {
      if (info.age >= info.max) addXp(p, 'farming', 1)
      return
    }
    // 나이를 읽지 못하는 환경(모드/버전 차이)에서는 작물이면 인정한다 — 콘솔에 한 번만 남긴다
    if (!warnedCropAge) {
      warnedCropAge = true
      console.warn('[Life] 작물 나이를 읽지 못해 다 자란 작물 판정 없이 적립합니다.')
    }
    addXp(p, 'farming', 1)
  }))
  var warnedCropAge = false

  // ══════════════════════════════════════════════
  // 3) 축산 — 잡기 / 털 깎기 / 우유 / 번식
  // ══════════════════════════════════════════════
  var ANIMALS = {
    'minecraft:cow': 1, 'minecraft:mooshroom': 1, 'minecraft:pig': 1, 'minecraft:sheep': 1,
    'minecraft:chicken': 1, 'minecraft:rabbit': 1, 'minecraft:horse': 1, 'minecraft:donkey': 1,
    'minecraft:mule': 1, 'minecraft:llama': 1, 'minecraft:trader_llama': 1, 'minecraft:goat': 1,
    'minecraft:wolf': 1, 'minecraft:cat': 1, 'minecraft:ocelot': 1, 'minecraft:fox': 1,
    'minecraft:panda': 1, 'minecraft:polar_bear': 1, 'minecraft:turtle': 1, 'minecraft:axolotl': 1,
    'minecraft:frog': 1, 'minecraft:camel': 1, 'minecraft:sniffer': 1, 'minecraft:bee': 1,
    'minecraft:strider': 1, 'minecraft:hoglin': 1
  }

  // 때린 사람 찾기 — 1.21.1 의 death 이벤트 source 는 DamageSource 원본이라
  //   getEntity()(때린 주체) / getDirectEntity() 순서로 확인하고, 예전 KubeJS 래퍼의
  //   player 프로퍼티도 함께 본다.
  function attackerOf(event) {
    var src = null
    try { src = event.source } catch (e0) {}
    if (!src) return null
    try { var w0 = src.player; if (w0) return w0 } catch (e1) {}
    try { var w1 = src.getPlayer(); if (w1) return w1 } catch (e2) {}
    try {
      var c = src.getEntity()
      if (c) {
        if (c.player) return c.player
        if (c.username || c.inventory) return c
      }
    } catch (e3) {}
    try {
      var d = src.getDirectEntity()
      if (d) {
        if (d.player) return d.player
        if (d.username || d.inventory) return d
      }
    } catch (e4) {}
    return null
  }

  EntityEvents.death(event => safe('husbandry_death', () => {
    var p = attackerOf(event)
    if (!p) return
    var e = event.entity
    if (!e) return
    var id = entityIdOf(e)
    if (!ANIMALS[id]) return
    var baby = false
    try { baby = Boolean(e.isBaby()) } catch (err) { baby = false }
    if (baby) return
    addXp(p, 'husbandry', 3)
  }))

  function asPlayer(e) {
    if (!e) return null
    try { if (e.player) return e.player } catch (err) {}
    try { if (e.username || e.inventory) return e } catch (err2) {}
    return null
  }

  // 같은 동작을 연타해도 1초에 한 번만 인정한다 (우유 짜기·털 깎기 도배 방지)
  var lastAction = {}
  function actionOnce(key) {
    var now = Date.now()
    if (lastAction[key] && now - lastAction[key] < 1000) return false
    lastAction[key] = now
    return true
  }

  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, event => safe(label, () => fn(event)))
      return true
    } catch (e) {
      console.error('[Life] ' + className + ' 등록 실패: ' + e)
      return false
    }
  }

  // 양털 깎기 / 우유 짜기 — 우클릭 상호작용
  onNative('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract',
    'husbandry_interact', event => {
      var p = null
      try { p = event.getEntity() } catch (e) {}
      p = asPlayer(p)
      if (!p) return
      var target = null
      try { target = event.getTarget() } catch (e2) {}
      if (!target) return
      var held = ''
      try { held = String(event.getItemStack().id) } catch (e3) {}
      var tid = entityIdOf(target)
      var nm = playerName(p)

      if (held === 'minecraft:shears' && tid === 'minecraft:sheep') {
        var sheared = false
        try { sheared = Boolean(target.isSheared()) } catch (e4) {}
        if (!sheared && actionOnce('shear|' + nm)) addXp(p, 'husbandry', 2)
        return
      }
      if (held === 'minecraft:bucket' && (tid === 'minecraft:cow' || tid === 'minecraft:mooshroom' || tid === 'minecraft:goat')) {
        var baby = false
        try { baby = Boolean(target.isBaby()) } catch (e5) {}
        if (!baby && actionOnce('milk|' + nm)) addXp(p, 'husbandry', 1)
      }
    })

  // 번식 성공
  onNative('net.neoforged.neoforge.event.entity.living.BabyEntitySpawnEvent',
    'husbandry_breed', event => {
      var p = null
      try { p = event.getCausedByPlayer() } catch (e) {}
      p = asPlayer(p)
      if (!p) return
      addXp(p, 'husbandry', 4)
    })

  // ══════════════════════════════════════════════
  // 4) 낚시
  // ══════════════════════════════════════════════
  onNative('net.neoforged.neoforge.event.entity.player.ItemFishedEvent', 'fishing', event => {
    var p = null
    try { p = event.getEntity() } catch (e) {}
    p = asPlayer(p)
    if (!p) return
    addXp(p, 'fishing', 3)
  })

  // ══════════════════════════════════════════════
  // 5) 요리 — 제작대에서 만든 음식
  // ══════════════════════════════════════════════
  var DataComponents = null
  try { DataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e) { DataComponents = null }

  var FOOD_HINTS = ['bread', 'cookie', 'cake', 'stew', 'soup', 'pie', 'sandwich', 'burger', 'salad',
    'cooked_', 'baked_', 'roasted', 'jerky', 'cheese', 'jam', 'juice', 'noodle', 'dough', 'toast',
    'pancake', 'muffin', 'honey_bottle', 'golden_apple', 'golden_carrot', 'sweet_berries',
    'glow_berries', 'melon_slice', 'chorus_fruit', 'dried_kelp', 'suspicious_stew', 'rabbit_stew',
    'mushroom_stew', 'beetroot_soup', 'pumpkin_pie', 'baked_potato', 'apple']

  function stackIsFood(stack) {
    if (!stack) return false
    try {
      if (DataComponents && DataComponents.FOOD && stack.has(DataComponents.FOOD)) return true
    } catch (e) {}
    var id = ''
    try { id = String(stack.id) } catch (e2) { id = '' }
    if (!id) return false
    for (var i = 0; i < FOOD_HINTS.length; i++) {
      if (id.indexOf(FOOD_HINTS[i]) >= 0) return true
    }
    return false
  }

  try {
    ItemEvents.crafted(event => safe('cooking', () => {
      var p = asPlayer(evEntity(event))
      if (!p) return
      var out = evItem(event)
      if (!out || !stackIsFood(out)) return
      addXp(p, 'cooking', 1)
    }))
  } catch (e) {
    console.error('[Life] ItemEvents.crafted 를 쓸 수 없어 요리 숙련이 꺼졌습니다: ' + e)
  }

  // ══════════════════════════════════════════════
  // 6) 제련 — 화로·용광로·훈연기에서 결과물을 꺼낼 때
  // ══════════════════════════════════════════════
  var smeltedOk = false
  try {
    ItemEvents.smelted(event => safe('smelting', () => {
      var p = asPlayer(evEntity(event))
      if (!p) return
      addXp(p, 'smelting', 1)
    }))
    smeltedOk = true
  } catch (e) {
    smeltedOk = false
  }
  if (!smeltedOk) {
    // 아주 예전 KubeJS 처럼 ItemEvents.smelted 가 없을 때만 NeoForge 이벤트로 대신한다
    onNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$ItemSmeltedEvent', 'smelting', event => {
      var p = asPlayer(evEntity(event))
      if (!p) return
      addXp(p, 'smelting', 1)
    })
  }

  // ══════════════════════════════════════════════
  // 위치 공유 — 파티(FTB 팀)가 아니어도 켠 사람끼리 좌표가 보인다
  //   /위치            켜기/끄기
  //   /위치 켜기 · 끄기 · 목록
  //   20틱(1초)마다 켠 사람이 2명 이상이면 life:pos 로 좌표를 나눠 준다
  // ══════════════════════════════════════════════
  var SHARE_KEY = 'life_pos_share'
  var shareCache = null

  function loadSharers(server) {
    if (shareCache) return shareCache
    var out = {}
    try {
      var text = nbtStr(server.persistentData, SHARE_KEY)
      var lines = String(text).split('\n')
      for (var i = 0; i < lines.length; i++) {
        var n = String(lines[i]).trim()
        if (n) out[n.toLowerCase()] = n
      }
      shareCache = out // 성공했을 때만 기억한다 ( 초기 틱에 persistentData 가 없을 수 있음 )
    } catch (e) {
      return out
    }
    return out
  }

  function saveSharers(server, sharers) {
    var names = []
    for (var k in sharers) names.push(sharers[k])
    try { server.persistentData.putString(SHARE_KEY, names.join('\n')) } catch (e) {}
    return names
  }

  function dimOf(p) {
    try { return String(p.level.dimension().location()) } catch (e) {}
    try { return String(p.level().dimension().location()) } catch (e2) {}
    try { return String(p.getLevel().dimension().location()) } catch (e3) {}
    return ''
  }

  function posOf(p) {
    var x = 0
    var y = 0
    var z = 0
    try { x = Math.floor(Number(p.getX())) } catch (e) { x = 0 }
    try { y = Math.floor(Number(p.getY())) } catch (e2) { y = 0 }
    try { z = Math.floor(Number(p.getZ())) } catch (e3) { z = 0 }
    return { x: x, y: y, z: z }
  }

  function onlinePlayers(server) {
    var out = []
    try {
      var list = server.players
      var n = list.size()
      for (var i = 0; i < n; i++) out.push(list.get(i))
    } catch (e) {}
    return out
  }

  function shareTick(server) {
    var sharers = loadSharers(server)
    var online = onlinePlayers(server)
    var active = []
    for (var i = 0; i < online.length; i++) {
      var p = online[i]
      if (sharers[playerName(p).toLowerCase()]) active.push(p)
    }
    if (active.length < 2) return
    for (var a = 0; a < active.length; a++) {
      var target = active[a]
      var lines = []
      for (var b = 0; b < active.length; b++) {
        if (a === b) continue
        var other = active[b]
        var pos = posOf(other)
        lines.push(playerName(other) + '|' + dimOf(other) + '|' + pos.x + '|' + pos.y + '|' + pos.z)
      }
      try {
        target.sendData('life:pos', { posText: lines.join('\n') })
      } catch (e) {}
    }
  }

  var shareTicks = 0
  ServerEvents.tick(event => {
    shareTicks = shareTicks + 1
    if (shareTicks % 20 !== 0) return
    safe('share_tick', () => {
      var server = null
      try { server = event.server } catch (e) {}
      if (!server) { try { server = Utils.getServer() } catch (e2) {} }
      if (!server) return
      shareTick(server)
    })
  })

  // ══════════════════════════════════════════════
  // 화면으로 보내기
  // ══════════════════════════════════════════════
  function sendLife(p, msg) {
    var skills = loadSkills(p)
    try {
      p.sendData('life:open', {
        playerName: playerName(p),
        levelsText: S.skillsToText(skills),
        total: S.stageSum(skills),
        statusMsg: String(msg || ''),
        money: moneyOf(p)
      })
    } catch (e) {
      console.error('[Life] life:open 전송 실패: ' + e)
    }
  }

  NetworkEvents.dataReceived('life:request_open', event => safe('request_open', () => {
    sendLife(event.player, '')
  }))

  // 인벤토리 위 프로필 바가 "생활 합계 Lv" 를 보여 줄 때 쓰는 가벼운 요청
  NetworkEvents.dataReceived('life:bar', event => safe('bar', () => {
    var p = event.player
    var skills = loadSkills(p)
    p.sendData('life:bar_info', {
      total: S.stageSum(skills),
      levelsText: S.skillsToText(skills),
      money: moneyOf(p)
    })
  }))

  // 인벤토리 장신구 패널에서 칸을 눌렀을 때
  NetworkEvents.dataReceived('life:curio_click', event => safe('curio_click', () => {
    var p = event.player
    if (!p) return
    var type = nbtStr(event.data, 'type')
    if (!type) return
    curioClick(p, type, nbtNum(event.data, 'index', -1))
  }))

  // ══════════════════════════════════════════════
  // 명령
  // ══════════════════════════════════════════════
  function resolveSkill(raw) {
    var t = String(raw === undefined || raw === null ? '' : raw).trim()
    if (!t) return ''
    var sk = S.skillById(t.toLowerCase())
    if (sk) return sk.id
    for (var i = 0; i < S.SKILLS.length; i++) {
      if (S.SKILLS[i].name === t) return S.SKILLS[i].id
    }
    return ''
  }

  function skillListText() {
    var parts = []
    for (var i = 0; i < S.SKILLS.length; i++) parts.push(S.SKILLS[i].id + '(' + S.SKILLS[i].name + ')')
    return parts.join(', ')
  }

  function setLevel(p, skillId, level) {
    var skills = loadSkills(p)
    var lv = S.clampLevel(level)
    skills[skillId] = { level: lv, xp: 0 }
    saveSkills(p, skills)
    sendLife(p, S.skillById(skillId).name + ' ' + lv + '단계 ' + S.levelName(lv) + '(으)로 설정했습니다.')
  }

  function resetSkills(p, skillId) {
    var skills = loadSkills(p)
    if (skillId) {
      skills[skillId] = { level: 1, xp: 0 }
    } else {
      skills = S.emptySkills()
    }
    saveSkills(p, skills)
    sendLife(p, skillId ? (S.skillById(skillId).name + ' 숙련을 초기화했습니다.') : '모든 생활 숙련을 초기화했습니다.')
  }

  function infoLines(p) {
    var skills = loadSkills(p)
    var lines = []
    lines.push('생활 숙련 — 단계 합 ' + S.stageSum(skills) + ' / ' + (S.SKILLS.length * MAX_LEVEL))
    for (var i = 0; i < S.SKILLS.length; i++) {
      var sk = S.SKILLS[i]
      var cur = skills[sk.id] || { level: 1, xp: 0 }
      var need = cur.level >= MAX_LEVEL ? 0 : S.needFor(sk.id, cur.level)
      lines.push('  ' + sk.name + ': ' + cur.level + '단계 ' + S.levelName(cur.level) +
        ' · 숙련치 ' + cur.xp + (need > 0 ? (' / ' + need) : ' (최고 단계)') +
        ' · 판매 ' + S.bonusPct(cur.level) + '%')
    }
    return lines
  }

  // Rhino: try 블록 안에서 선언한 함수는 호이스팅되지 않으므로 밖에 var 함수로 둔다
  var registerAdmin = function (C) {
    var node = C.literal('생활관리')
    var StringArgumentType = null
    var IntegerArgumentType = null
    try { StringArgumentType = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType') } catch (e1) {}
    try { IntegerArgumentType = Java.loadClass('net.minecraft.commands.arguments.IntegerArgumentType') } catch (e2) {}

    node = node.executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
      var lines = infoLines(p)
      for (var i = 0; i < lines.length; i++) tell(p, Text.of(lines[i]))
      tell(p, Text.gray('사용법: /생활관리 테스트 <스킬> <숙련치> · 설정 <스킬> <단계> · 초기화 [스킬] · 정보'))
      tell(p, Text.gray('스킬: ' + skillListText()))
      return 1
    })

    node = node.then(C.literal('정보').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
      var lines = infoLines(p)
      for (var i = 0; i < lines.length; i++) tell(p, Text.of(lines[i]))
      return 1
    }))

    if (StringArgumentType && IntegerArgumentType) {
      node = node.then(C.literal('테스트')
        .then(C.argument('skill', StringArgumentType.word())
          .then(C.argument('amount', IntegerArgumentType.integer(1, 1000000))
            .executes(ctx => {
              var p = ctx.source.player
              if (!p) return 0
              if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
              var id = resolveSkill(StringArgumentType.getString(ctx, 'skill'))
              if (!id) {
                tell(p, Text.red('스킬을 찾지 못했습니다. 스킬: ' + skillListText()))
                return 0
              }
              var amt = IntegerArgumentType.getInteger(ctx, 'amount')
              addXp(p, id, amt)
              var skills = loadSkills(p)
              var cur = skills[id]
              tell(p, Text.gray('테스트: ' + S.skillById(id).name + ' +' + amt +
                ' → ' + cur.level + '단계 · 숙련치 ' + cur.xp))
              sendLife(p, '')
              return 1
            }))))

      node = node.then(C.literal('설정')
        .then(C.argument('skill', StringArgumentType.word())
          .then(C.argument('level', IntegerArgumentType.integer(1, MAX_LEVEL))
            .executes(ctx => {
              var p = ctx.source.player
              if (!p) return 0
              if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
              var id = resolveSkill(StringArgumentType.getString(ctx, 'skill'))
              if (!id) {
                tell(p, Text.red('스킬을 찾지 못했습니다. 스킬: ' + skillListText()))
                return 0
              }
              setLevel(p, id, IntegerArgumentType.getInteger(ctx, 'level'))
              return 1
            }))))

      node = node.then(C.literal('초기화')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
          resetSkills(p, '')
          return 1
        })
        .then(C.argument('skill', StringArgumentType.word())
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
            var id = resolveSkill(StringArgumentType.getString(ctx, 'skill'))
            if (!id) {
              tell(p, Text.red('스킬을 찾지 못했습니다. 스킬: ' + skillListText()))
              return 0
            }
            resetSkills(p, id)
            return 1
          })))
    }

    event_registerNode(C, node)
  }

  // /생활 진단 — 잔액·장신구가 왜 안 보이는지 인게임에서 바로 확인
  function diagLines(p) {
    var lines = []
    lines.push('── 생활 진단 ──')
    var bank = njBank()
    var acct = njAccount(p)
    var bal = -1
    if (acct) {
      try { bal = Math.floor(Number(acct.getBalance())) } catch (e1) { bal = -1 }
    }
    lines.push('은행: ' + (bank ? 'ok' : '없음') + ' · 계좌: ' + (acct ? 'ok' : '없음') +
      ' · 잔액: ' + (bal >= 0 ? (bal + '원') : '모름'))
    var size = -1
    try {
      var m = njAccounts(bank)
      size = m ? Number(m.size()) : -1
    } catch (e2) { size = -1 }
    lines.push('계좌 수: ' + size + ' · 경로: ' + NJ.lastSteps)

    var handler = curioHandler(p)
    var total = 0
    var kinds = []
    if (handler) {
      try {
        var map = handler.getCurios()
        var it = map.entrySet().iterator()
        while (it.hasNext()) {
          var en = it.next()
          var kind = String(en.getKey())
          var sh = en.getValue()
          var slots = sh.getStacks()
          var n = Number(slots.getSlots())
          total = total + n
          kinds.push(curioKind(kind) + ' ' + n)
        }
      } catch (e3) {}
    }
    lines.push('장신구: ' + (handler ? (total + '칸 — ' + kinds.join(', ')) : 'Curios 없음'))
    return lines
  }

  var registerRoot = function (C) {
    return C.literal('생활').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      sendLife(p, '')
      return 1
    }).then(C.literal('진단').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      var lines = diagLines(p)
      for (var i = 0; i < lines.length; i++) tell(p, Text.of(lines[i]))
      return 1
    }))
  }

  var registerShare = function (C) {
    var applyShare = function (ctx, on) {
      var p = ctx.source.player
      if (!p) return 0
      var server = ctx.source.server
      var sharers = loadSharers(server)
      var key = playerName(p).toLowerCase()
      if (on) sharers[key] = playerName(p)
      else delete sharers[key]
      saveSharers(server, sharers)
      if (on) {
        tell(p, Text.green('위치 공유를 켰습니다. 같은 설정을 켠 사람끼리 거리·방향이 화면에 보입니다.'))
      } else {
        tell(p, Text.gray('위치 공유를 껐습니다.'))
      }
      return 1
    }
    return C.literal('위치')
      .executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        var sharers = loadSharers(ctx.source.server)
        var on = Boolean(sharers[playerName(p).toLowerCase()])
        return applyShare(ctx, !on)
      })
      .then(C.literal('켜기').executes(ctx => applyShare(ctx, true)))
      .then(C.literal('끄기').executes(ctx => applyShare(ctx, false)))
      .then(C.literal('목록').executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        var sharers = loadSharers(ctx.source.server)
        var names = []
        for (var k in sharers) names.push(sharers[k])
        tell(p, Text.gold('위치 공유 중: ' + (names.length > 0 ? names.join(', ') : '아무도 없습니다')))
        return 1
      }))
  }

  var event_registerNode = null

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    event_registerNode = function (commands, node) {
      try { event.register(node) } catch (e) { console.error('[Life] 명령 등록 실패: ' + e) }
    }
    try {
      event.register(registerRoot(C))
    } catch (e2) {
      console.error('[Life] /생활 등록 실패: ' + e2)
    }
    try {
      event.register(registerShare(C))
    } catch (e4) {
      console.error('[Life] /위치 등록 실패: ' + e4)
    }
    try {
      registerAdmin(C)
    } catch (e3) {
      console.error('[Life] /생활관리 등록 실패: ' + e3)
    }
  })

  console.info('[Life] 생활 숙련 서버 스크립트(v3) 준비 완료 (스킬 ' + S.SKILLS.length + '종, 최고 ' + MAX_LEVEL + '단계)')
})()
