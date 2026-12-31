// kubejs/server_scripts/Life_Server_v6.js
// 생활 숙련 서버 로직 — 인게임 행동으로 숙련치를 쌓고, 단계를 올리고, 저장한다.
// 필요: kubejs/startup_scripts/Life_Shared_v4.js (표/공용 함수) + kubejs/client_scripts/Life_Client_v19.js (화면)
//
// v6.2 — 인벤토리 장비 등급·레벨순 원클릭 정렬 (2027-01-01 · 17번)
//   · life:sort_inv 에 기본정렬(default) · 등급순(grade) · 레벨순(level) 모드 추가 (기존 name/count/type/merge 그대로)
//   · 등급순: 실제 장비 등급(fsys_grade 7단계) 내림차순 → 강화(+N · fsys_enh) 내림차순 → 장비 종류 → 필요 레벨 내림차순 → 일반 아이템
//   · 레벨순: 실제 필요 레벨(Lv.N) 내림차순 → 등급 → 강화 → 장비 종류 → 일반 아이템
//   · 장비 분류·등급·강화·필요 레벨은 실제 데이터(ForgeCore.stateOf · ForgeShared · RpgJob/RpgGearStats/RpgWeapon 표)만 읽는다
//   · 대상은 메인 가방 9~35번만 — 핫바(0~8) · 갑옷 · 보조손 · Curios 는 건드리지 않는다
//
// v6.1 — v4.2 승급 심사 제거 + 분야별 획득량 밸런스 (2026-12-29 · 형락님 "광질·낚시 안 오르고 걷기는 엄청 오른다")
//   · 승급 심사(life:promote · 재료 납품 · /생활관리 재료) 제거 — 필요 숙련치를 채우면 바로 다음 단계
//   · 10분 기준 체감 획득량을 ~120~180 으로 맞춤: 채광 2배(석탄 4·일반 6·다이아/에메랄드 12·석영 6·고대 잔해 20),
//     벌목 +4 · 농사 +2 · 축산 처치 +4·번식 +5 · 요리 +4 · 낚시 +8 · 대장장이 강화 8/4/2·각인 +6 · 탐험 16→32블록
//     (사냥·건축은 그대로 — 이미 비슷한 밴드)
//   · 누적 숙련치 재계산 1회 마이그레이션(lifeRebalVer) — 승급심사에 막혀 있던 xp 를 단계로 반영(절대 내려가지 않음)
//
// v6 — 생활 10종 (형락님 요청 순서)
//   · 채광 → 벌목 → 농사 → 축산 → 요리 → 낚시 → 건축 → 사냥 → 탐험 → 대장장이
//   · 벌목: 원목(#minecraft:logs)을 캘 때 +4 (v4.2 밸런스: 2 → 4). Lv.20 해금 '찹트리' — 도끼를 들고 웅크리지 않은 상태로
//           원목을 캐면 26방향 BFS 로 연결된 같은 계열 원목을 최대 160개까지 한꺼번에 (도끼 내구도 정상 소모)
//           웅크리기 = 1칸만. 직접 설치한 원목은 설치 기록으로 걸러 숙련·패시브·찹트리 모두 제외
//   · 건축: 건축 블록(판자·계단·반블록·울타리·문·유리·벽돌 등)을 설치할 때 +1 (같은 자리 10분 반복 제외)
//   · 탐험: 20틱마다 이동 거리를 재어 32블록마다 +1. 레벨마다 이동 속도 +0.5% (Attributes.MOVEMENT_SPEED,
//           life_exploration_speed · ADD_MULTIPLIED_BASE, Lv.50 +25%) — 채광 속도와 같은 방식으로 재적용
//   · 대장장이: 강화·각인을 마칠 때마다 조금씩 (Forge·Engrave 가 global.LifeShared.addLifeXp 호출).
//           레벨마다 수리비 -0.5% 할인 (Lv.50 -25%) — Forge_Server 가 blacksmithInfo 로 읽는다
//   · 저장 포맷·기존 데이터는 그대로 — 새 스킬 줄이 없는 예전 값은 Shared.parseSkills 가 1단계·0숙련으로 채운다
//
// v5.1 — 제련(smelting) 제거 (7종 → 6종)
//   · 화로·용광로·훈연기에서 결과물을 꺼낼 때 주던 제련 숙련치·`제련 1개 더` 패시브를 걷어냈다
//     (ItemEvents.smelted · NeoForge ItemSmeltedEvent 연결과 smeltingBonus 함수를 함께 삭제)
//   · 적립 기준은 6종(채광·농사·축산·낚시·요리·사냥) · 단계 합 최대 300
//     · 저장 문자열에 옛 `smelting` 줄이 남아 있어도 Shared.parseSkills 가 무시한다
//
// v5 — 사냥(7번째 생활) · 요리/사냥 해금 특전
//   · 사냥: 적대 몬스터(net.minecraft.world.entity.monster.Monster)를 잡으면 숙련치,
//     가축(ANIMALS)은 축산 그대로 — 두 곳에 같이 들어가지 않는다
//   · 요리 특전: 음식을 먹을 때(ItemEvents.foodEaten) 10단계마다 허기 +1 · 포화도 +1 (Lv.50 +5)
//     바닐라 FoodData.eat 을 그대로 써서 허기 상한 20 · 포화도 ≤ 허기 규칙을 지킨다
//   · 사냥 특전: 10단계마다 최대 체력 +2 (Lv.50 +10) — 채광 채굴 속도와 같은 방식으로
//     접속·리스폰·차원 이동·단계 상승·/생활관리 설정·초기화 때 모디파이어(life:hunting_health)를 다시 맞춘다
//     내려갈 때는 현재 체력이 최대 체력을 넘지 않게 잘라 준다 (올라갈 때 체력을 채우지는 않는다)
//   · 저장 포맷은 그대로 — hunting 줄이 없는 예전 데이터는 shared 가 hunting:1:0 으로 채운다
//
// v4 — 장기 성장 구조(10 → 50단계)
//   · 숙련치 적립은 Shared 의 applyXp 한 곳에서 처리한다 (서버·클라이언트 검사가 같은 함수를 쓴다)
//   · [v4.2 제거] 10 / 20 / 30 / 40단계 승급 심사(재료 납품 · life:promote 패킷 · /생활관리 재료)를 없앴다.
//     이제 필요 숙련치를 다 채우면 막힘 없이 바로 다음 단계로 오른다.
//   · 생활 패시브 — 10/20/30/40/50단계에서 2/4/6/8/10% 확률로 1개 더. 전투·이동·체력 버프는 없다.
//   · /생활관리 설정 <스킬> <1~50> 추가
//
// v3 — 인게임 사진에서 나온 두 가지
//   · 보유 금액: 자체 '원' 지갑(global['RaksWallet']) 잔액을 읽는다 (2026-12-23 Numismatics 제거)
//     (getAccount(uuid) · accounts 맵 · 저장 데이터 · levelLoaded 재로드 · 리플렉션 · 계좌 생성)
//   · 장신구 패널에서 바로 장착/해제: life:curio_click { type, index } → setEquippedCurio
//   · /생활 진단 — 잔액·장신구 슬롯 상태를 인게임에서 확인
//
// v2 — life:open / life:bar_info 에 money 필드 추가 (원 단위 정수, 계좌를 못 찾으면 -1)
//
// 저장: player.persistentData 의 'life_skills' 문자열 키 (v1 포맷 그대로)
//       "mining:3:45\nfarming:1:0\n..."  (스킬:단계:현재숙련치)
//
// 명령
//   /생활                        생활 숙련 화면 열기
//   /생활관리 정보               내 숙련치 보기 (OP)
//   /생활관리 테스트 <스킬> <n>  숙련치 n 만큼 올리기 (OP)
//   /생활관리 설정 <스킬> <1~50>  단계를 직접 바꾸기 (OP)
//   /생활관리 초기화 [스킬]       전체 또는 한 스킬만 1단계로 (OP)
//   /위치 · /위치 켜기·끄기·목록   위치 공유 (파티가 아니어도 켠 사람끼리 좌표 공유, 1초마다)
//   /생활 진단                    잔액·장신구 슬롯 상태 확인
//
// v4.2 — 채광 Lv.10 특전
//   · 채광 단계 10단위 티어마다 채굴 속도 +5% (Lv.10 +5% · Lv.20 +10% … Lv.50 +25%)
//   · 성급함 포션 대신 플레이어 속성 minecraft:player.block_break_speed 에 모디파이어(life:mining_speed)를
//     붙인다 — HUD 아이콘이 뜨지 않고, 클라이언트 예측과 서버 판정이 함께 빨라진다 (1-b 절)
//   · 접속 · 리스폰 · 차원 이동 · 단계 상승 · /생활관리 설정·초기화 때 다시 맞추고, /생활 진단에 지금 수치를 보여 준다
//
// v4.3 — 감사 지적 수정 (동작·UI·저장 포맷 유지)
//   · 직접 설치한 광석·호박·수박은 숙련/패시브 제외 (설치 위치를 서버 데이터에 기록, 최대 2만 개)
//   · 염소 우유 제외, 털깎기·우유는 실제 성공(다음 틱 확인)했을 때만 숙련 지급
//   · life:* 패킷 채널별 쿨다운, 장신구 교체는 벗기기→장착 순서로 검증해 복사 방지
//   · 숙련 읽기 실패 시 덮어쓰지 않음
//   · 우클릭 수확 도구 내구도 소모(실패 시 행운 미적용)·씨앗 차감 검증
//   · 잔액을 모르면 0원이 아닌 '확인 중', 위치 공유는 닉네임이 아닌 UUID 기준(옛 형식은 재켜기 필요)
//
// v4.1 — 농사 Lv.10 특전
//   · 다 자란 작물을 우클릭하면 거두고 그 자리에 자동으로 다시 심는다 (2-b 절)
//   · 다시 심는 씨앗은 방금 나온 드롭에서 1개를 빼서 쓴다 → 아이템이 늘어나지 않는다
//   · 숙련치·패시브·인정 기준은 블록을 부술 때와 똑같다 (broken 이벤트가 오지 않으므로 여기서 직접 준다)
//
// 적립 기준 (v4.2 밸런스 후)
//   채광  광물 블록을 캘 때 (석탄 4 · 일반 6 · 다이아/에메랄드 12 · 네더 석영 6 · 고대 잔해 20)
//   벌목  원목을 캘 때 +4 (찹트리로 캔 원목도 개수만큼)
//   농사  다 자란 작물을 거둘 때 +2 (덜 자란 작물은 인정하지 않는다)
//         Lv.10 이상이면 부수는 대신 우클릭해도 같은 숙련치가 들어간다
//   축산  가축을 잡을 때 +4 · 양털 깎기 +2 · 우유 짜기 +1 · 번식 성공 +5
//   사냥  적대 몬스터를 잡을 때 +4~+150 (좀비·스켈레톤 +5, 엔더맨·블레이즈 +8, 보스는 그 이상)
//   낚시  물고기를 건져 올릴 때 +8 (낚아챔 성공·실패와 무관하게 당긴 순간)
//   요리  제작대에서 음식 아이템을 만들 때 +4
//         Lv.10 이상이면 음식을 먹을 때 추가 허기·포화도가 붙는다 (최대 +5)
//   건축  건축 블록을 설치할 때 +1 (같은 자리 10분 반복 제외)
//   탐험  32블록 이동마다 +1
//   대장장이  강화 마침 성공 +8 · 유지/하락 +4 · 파괴 +2 · 각인 마침 +6
(() => {
  var S = global.LifeShared
  if (!S) {
    console.error('[Life] kubejs/startup_scripts/Life_Shared_v4.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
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

  // 플레이어 객체인지 확인한다.
  //   ⚠ 엔티티의 .player 는 플레이어 객체가 아니라 boolean 이다 (KubeJS EntityKJS.isPlayer()
  //     가 프로퍼티로 노출됨). 그래서 `if (e.player) return e.player` 로 꺼내면 true 가
  //     플레이어인 척 넘어가, 접속 때 이동 속도 모디파이어가
  //     "Cannot find function modifyAttribute in object true" 로 실패했다 (2026-12-20).
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    // 엔티티면 .player 가 boolean true 인 것 자체가 플레이어라는 뜻이다.
    // 플레이어만 있는 inventory 로도 한 번 더 확인한다 (몹은 둘 다 없음).
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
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

  // 플레이어 식별자는 닉네임이 아닌 UUID 로 — 닉네임 변경/재사용으로 남의 설정을 물려받지 않게
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }

  // 패킷 속도 제한 — 채널별 쿨다운(ms). 연타로 잔액 조회(리플렉션 등)가 몰리는 것을 막는다.
  var PACKET_LAST = {}
  function packetOk(p, channel, ms) {
    var key = (uuidStr(p) || playerName(p)) + '|' + channel
    var now = Date.now()
    var last = PACKET_LAST[key]
    if (last && now - last < ms) return false
    PACKET_LAST[key] = now
    // 오래된 기록 정리 (맵이 무한히 커지지 않게)
    var n = 0
    for (var k in PACKET_LAST) n++
    if (n > 1000) {
      for (var k2 in PACKET_LAST) {
        if (now - PACKET_LAST[k2] > 60000) delete PACKET_LAST[k2]
      }
    }
    return true
  }

  function tell(p, text) {
    try { p.tell(text) } catch (e) {}
  }

  // 액션바(화면 아래 짧은 안내) — 생활 보너스가 터졌을 때만 쓴다
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }

  // 소리 — 2026-12-29 형락님 승인 수정([5곳도 같이 수정]):
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  var LIFE_SND_EV_CLS = null, LIFE_SND_SRC_CLS = null, LIFE_SND_RL_CLS = null
  function lifeSoundEventOf(id) {
    try {
      if (!LIFE_SND_EV_CLS) LIFE_SND_EV_CLS = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!LIFE_SND_RL_CLS) LIFE_SND_RL_CLS = Java.loadClass('net.minecraft.resources.ResourceLocation')
      return LIFE_SND_EV_CLS.createVariableRangeEvent(LIFE_SND_RL_CLS.parse(String(id)))
    } catch (e0) { return null }
  }
  function playSound(p, id, vol, pitch) {
    if (!p) return false
    try {
      if (!LIFE_SND_SRC_CLS) LIFE_SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = lifeSoundEventOf(id)
      if (ev !== null && typeof p.playNotifySound === 'function') {
        // 🔊 18번 사운드 믹서: '생활 / 제작' 배율 — 음소거·0% 면 재생하지 않는다
        var lsc = 1
        try { var raL = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (raL && raL.srv && typeof raL.srv.scale === 'function') lsc = raL.srv.scale(p, 'life') } catch (eRa) {}
        if (!(lsc > 0)) return true
        p.playNotifySound(ev, LIFE_SND_SRC_CLS.PLAYERS, Number(vol) * lsc, Number(pitch))
        return true
      }
    } catch (e1) {}
    return false
  }

  // ══════════════════════════════════════════════
  // 인벤토리 — 아이템 개수 세기 · 스냅샷
  // ══════════════════════════════════════════════
  var EMPTY_STACK = null
  function emptyStack() {
    if (EMPTY_STACK) return EMPTY_STACK
    try {
      var C = Java.loadClass('net.minecraft.world.item.ItemStack')
      if (C && C.EMPTY) EMPTY_STACK = C.EMPTY
    } catch (e) { EMPTY_STACK = null }
    return EMPTY_STACK
  }

  function invOf(p) {
    if (!p) return null
    try { var a = p.getInventory(); if (a) return a } catch (e) {}
    try { var b = p.inventory; if (b) return b } catch (e2) {}
    return null
  }

  function invSize(inv) {
    if (!inv) return 0
    try { if (typeof inv.getContainerSize === 'function') return Number(inv.getContainerSize()) } catch (e) {}
    try { if (inv.items && typeof inv.items.size === 'function') return Number(inv.items.size()) } catch (e2) {}
    try { if (typeof inv.getSlots === 'function') return Number(inv.getSlots()) } catch (e3) {}
    return 0
  }

  function invStack(inv, i) {
    if (!inv) return null
    try { return inv.getItem(i) } catch (e) {}
    return null
  }

  function stackId(st) {
    if (!st) return ''
    try { return String(st.id) } catch (e) {}
    try { return String(st.getItem().toString()) } catch (e2) {}
    return ''
  }

  function stackCount(st) {
    if (!st) return 0
    try { return Math.floor(Number(st.getCount())) } catch (e) {}
    try { return Math.floor(Number(st.count)) } catch (e2) {}
    return 0
  }

  function stackEmpty(st) {
    if (!st) return true
    try { return (typeof st.isEmpty === 'function') ? Boolean(st.isEmpty()) : false } catch (e) {}
    return true
  }

  // [{ slot, id, count }] — 빈 칸은 뺀다
  function invSnap(p) {
    var out = []
    var inv = invOf(p)
    if (!inv) return out
    var n = invSize(inv)
    for (var i = 0; i < n; i++) {
      var st = invStack(inv, i)
      if (stackEmpty(st)) continue
      out.push({ slot: i, id: stackId(st), count: stackCount(st) })
    }
    return out
  }

  // ══════════════════════════════════════════════
  // 인벤토리 초과분 → 우편함 (/우편함) — 시스템 지급·반환 전용
  //   일반 채광·농사·사냥 패시브 보너스는 기존처럼 동작한다(우편함 대상 아님).
  // ══════════════════════════════════════════════
  function overflowMailApi() {
    try {
      var m = global.Mail
      if (m && m.srv && typeof m.srv.sendOverflow === 'function') return m.srv
    } catch (e) {}
    return null
  }

  function lifePlayerServer(p) {
    try { var s = p.server; if (s) return s } catch (e) {}
    try { var s2 = p.getServer(); if (s2) return s2 } catch (e2) {}
    return null
  }

  function sendLifeMail(p, items, title, body, idemKey) {
    if (!items || items.length === 0) return { ok: true, duplicate: true }
    var api = overflowMailApi()
    if (!api) return { ok: false, code: 'no_mail', why: '우편함 시스템을 찾지 못했습니다.' }
    var srv = lifePlayerServer(p)
    if (!srv) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var res = null
    try {
      res = api.sendOverflow(srv, {
        toUuid: uuidStr(p), toName: playerName(p), fromLabel: '생활',
        title: title, body: body, items: items, money: 0, idemKey: idemKey || ''
      })
    } catch (e) { res = null }
    return res || { ok: false, code: 'error', why: '우편 발송 중 오류가 났습니다.' }
  }

  // 아이템 주기 — useMail 이 참이면 가방이 꽉 찼을 때 발밑 드롭 대신 우편함으로 보낸다.
  // (useMail 이 없으면 기존처럼 발밑에 떨어뜨린다 — 일반 생활 패시브 보너스)
  function giveItem(p, itemId, count, useMail) {
    var id = String(itemId || '')
    var left = Math.max(1, Math.floor(Number(count) || 1))
    if (!id) return false
    var mailLeft = 0
    while (left > 0) {
      var k = left > 64 ? 64 : left
      var st = null
      try { st = Item.of(id) } catch (e) { st = null }
      if (!st) return false
      try { st.setCount(k) } catch (eSet) {}
      var before = countItemInInv(p, id)
      try { p.getInventory().add(st) } catch (e2) {}
      var added = countItemInInv(p, id) - before
      if (added < 0) added = 0
      if (added > k) added = k
      var rem = k - added
      if (rem > 0) {
        if (useMail) {
          mailLeft += rem
        } else {
          var ds = null
          try { ds = Item.of(id) } catch (eD) { ds = null }
          if (ds) {
            try { ds.setCount(rem) } catch (eSet2) {}
            try { p.drop(ds, false) } catch (e3) {}
          }
        }
      }
      left = left - k
    }
    if (mailLeft > 0) {
      var mailRes = sendLifeMail(p, [{ id: id, count: mailLeft }], '생활 보상',
        '인벤토리가 가득 차 우편함으로 보낸 생활 아이템입니다: ' + id + ' x' + mailLeft + '\n/우편함 에서 받아 주세요.', '')
      if (mailRes && mailRes.ok) {
        try { tell(p, '[생활] 인벤토리가 가득 차 ' + id + ' ' + mailLeft + '개를 우편함으로 보냈습니다. (/우편함)') } catch (eM) {}
      } else {
        // 우편마저 실패하면 유실되지 않게 기존처럼 발밑에 떨어뜨린다
        var ds2 = null
        try { ds2 = Item.of(id) } catch (eD2) { ds2 = null }
        if (ds2) {
          try { ds2.setCount(mailLeft) } catch (eSet3) {}
          try { p.drop(ds2, false) } catch (e4) {}
        }
        return false
      }
    }
    return true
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
  // 보유 금액 — 자체 '원' 지갑 (global['RaksWallet'] · server.persistentData)
  //   2026-12-23: Create: Numismatics 제거에 따라 지갑으로 전환.
  //   지갑은 항상 쓸 수 있으므로 잔액은 0 이상 정수다. 못 읽으면 -1(모름).
  // ══════════════════════════════════════════════
  function njLoad(name) {
    try {
      var c = Java.loadClass(name)
      return c || null
    } catch (e) {
      return null
    }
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

  function walletObj() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }

  function walletServerOf(p) {
    if (!p) return null
    try { if (p.server) return p.server } catch (e) {}
    try { return p.getServer() } catch (e2) {}
    return null
  }

  // 잔액 (원). 지갑을 못 쓰면 -1.
  function moneyOf(p) {
    try {
      var W = walletObj()
      var u = njUuidOf(p)
      var srv = walletServerOf(p)
      if (!W || !W.srv || typeof W.srv.getBalance !== 'function' || !u || !srv) return -1
      var bal = Math.floor(Number(W.getBalance(srv, u)))
      if (isNaN(bal) || bal < 0) return -1
      return bal
    } catch (e) {
      return -1
    }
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

  // 아이템을 가방에 넣고, 안 들어가면 useMail 이 참일 때 우편함으로 보낸다.
  // useMail 이 없으면 기존처럼 발밑에 떨어뜨린다(수확물 팝 대체 등 일반 드롭).
  function giveBack(p, stack, useMail) {
    if (!p || !stack || curioIsEmpty(stack)) return true
    try { p.getInventory().add(stack) } catch (e1) {}
    if (curioIsEmpty(stack)) return true   // 전부 들어갔다
    if (stackCount(stack) <= 0) return true
    if (useMail) {
      var mailRes = sendLifeMail(p, [stack], '생활 아이템 반환',
        '인벤토리가 가득 차 우편함으로 보낸 생활 아이템입니다.\n/우편함 에서 받아 주세요.', '')
      if (mailRes && mailRes.ok) {
        try { tell(p, '[생활] 인벤토리가 가득 차 아이템을 우편함으로 보냈습니다. (/우편함)') } catch (eM) {}
        return true
      }
      // 우편마저 실패하면 유실 방지용으로 기존처럼 떨어뜨린다
    }
    // 일부만 들어갔거나 하나도 못 넣었다 — 남은 개수를 떨어뜨린다
    var dropped = null
    try { dropped = p.drop(stack, false) } catch (e2) { dropped = null }
    if (dropped) return true
    console.error('[Life] 아이템을 돌려주지 못했습니다: ' + stackId(stack) + ' x' + stackCount(stack))
    return false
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

    var worn = curioSlotStack(stacks, i)
    var wornEmpty = curioIsEmpty(worn)

    var carried = null
    if (menu) {
      try { carried = menu.getCarried() } catch (e4) { carried = null }
    }
    var carriedEmpty = curioIsEmpty(carried)

    // 칸을 비우고 실제로 비었는지 확인한다 (저주 등으로 거부되면 false — 이때 아무것도 옮기지 않는다)
    function clearSlot() {
      try { handler.setEquippedCurio(String(type), i, curioEmptyStack()) } catch (eC) { return false }
      return curioIsEmpty(curioSlotStack(stacks, i))
    }
    // 칸에 넣고 실제로 그 아이템이 들어갔는지 확인한다
    function putSlot(stack) {
      try { handler.setEquippedCurio(String(type), i, stack) } catch (eP) { return false }
      var now = curioSlotStack(stacks, i)
      return !curioIsEmpty(now) && stackId(now) === stackId(stack)
    }

    // ① 빈 손으로 눌렀다 — 그 칸의 장신구를 커서로 꺼낸다
    if (carriedEmpty) {
      if (wornEmpty) {
        tell(p, Text.gray('[장신구] ' + curioKind(type) + ' 칸이 비어 있습니다.'))
        return
      }
      var back = null
      try { back = worn.copy() } catch (e6) { back = null }
      if (!back) {
        tell(p, Text.red('[장신구] 아이템을 옮기지 못했습니다.'))
        return
      }
      if (!clearSlot()) {
        // 안 벗겨졌는데 커서로 보내면 복제된다 — 여기서 멈춘다
        tell(p, Text.red('[장신구] 이 장신구는 지금 벗을 수 없습니다.'))
        return
      }
      var handed = false
      if (menu) {
        try {
          menu.setCarried(back)
          var nowCarried = null
          try { nowCarried = menu.getCarried() } catch (e7) { nowCarried = null }
          handed = !curioIsEmpty(nowCarried) && stackId(nowCarried) === stackId(back)
          menu.broadcastChanges()
        } catch (e8) { handed = false }
      }
      if (!handed) {
        // 커서에 못 올렸으면 가방/바닥으로라도 돌려준다 (벗긴 장신구가 사라지지 않게)
        if (!giveBack(p, back, true)) {
          tell(p, Text.red('[장신구] 장신구를 돌려주지 못했습니다. 관리자에게 알려 주세요.'))
          return
        }
        tell(p, Text.green('[장신구] ' + curioKind(type) + ' 칸의 장신구를 꺼냈습니다.'))
        return
      }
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
    if (!one || stackCount(one) !== 1) {
      tell(p, Text.red('[장신구] 아이템을 옮기지 못했습니다.'))
      return
    }

    var oldCopy = null
    if (!wornEmpty) {
      try { oldCopy = worn.copy() } catch (e13) { oldCopy = null }
      if (!oldCopy) {
        tell(p, Text.red('[장신구] 아이템을 옮기지 못했습니다.'))
        return
      }
    }

    // 교체는 '먼저 벗기고 확인 → 그다음 장착하고 확인' 순서로 한다.
    // 한 번에 덮어쓰면 교체가 거부돼도 칸이 비어 있지 않아 성공으로 오인하고,
    // 기존 장신구를 커서로 또 건네 복제가 된다.
    if (!wornEmpty && !clearSlot()) {
      tell(p, Text.red('[장신구] 지금 낀 장신구를 벗을 수 없어 교체하지 못했습니다.'))
      return
    }
    if (!putSlot(one)) {
      // 장착 실패 — 벗겨 둔 기존 장신구를 되돌린다 (칸 복원 실패 시 가방/우편함으로)
      if (oldCopy !== null && !putSlot(oldCopy)) giveBack(p, oldCopy, true)
      tell(p, Text.red('[장신구] ' + itemName + '을(를) 장착하지 못했습니다. (모드가 거절했습니다)'))
      return
    }

    // 커서에서 한 개를 빼고, 벗겨진 장신구는 커서(또는 가방)로 돌려 준다.
    // 차감이 실제로 됐는지 확인한다 — 실패를 삼키면 장착본 + 커서본으로 복제된다.
    var count = 1
    try { count = Number(carried.getCount()) } catch (e15) { count = 1 }
    var deducted = false
    if (count <= 1) {
      if (menu) {
        try {
          menu.setCarried(oldCopy === null ? curioEmptyStack() : oldCopy)
          var afterCarried = null
          try { afterCarried = menu.getCarried() } catch (e16) { afterCarried = null }
          deducted = (oldCopy === null)
            ? curioIsEmpty(afterCarried)
            : (!curioIsEmpty(afterCarried) && stackId(afterCarried) === stackId(oldCopy))
        } catch (e17) { deducted = false }
      }
    } else {
      try { carried.shrink(1) } catch (e18) {}
      var afterCount = -1
      try { afterCount = Number(carried.getCount()) } catch (e19) { afterCount = -1 }
      deducted = (afterCount === count - 1)
      if (deducted && oldCopy !== null) giveBack(p, oldCopy, true)
    }
    if (menu) { try { menu.broadcastChanges() } catch (e20) {} }

    if (!deducted) {
      // 커서에서 못 뺐다 — 방금 장착한 것을 되돌려 복제를 막는다
      console.error('[Life] 장신구 커서 차감 실패 — 장착을 되돌립니다. (' + playerName(p) + ')')
      if (clearSlot()) {
        if (oldCopy !== null && count > 1) {
          // 기존 장신구는 아직 건네지 않았다 — 칸으로 복원 시도, 실패 시 가방/우편함으로
          if (!putSlot(oldCopy)) giveBack(p, oldCopy, true)
        } else if (oldCopy !== null && !putSlot(oldCopy)) {
          giveBack(p, oldCopy, true)
        }
      } else {
        console.error('[Life] 장신구 장착 롤백까지 실패했습니다. (' + playerName(p) + ')')
      }
      tell(p, Text.red('[장신구] 장착을 완료하지 못해 되돌렸습니다. 다시 시도해 주세요.'))
      return
    }

    tell(p, Text.green('[장신구] ' + curioKind(type) + ' 칸에 ' + itemName + '을(를) 장착했습니다.'))
  }

  // ══════════════════════════════════════════════
  // 저장
  // ══════════════════════════════════════════════
  // 숙련 읽기 — 실패하면 null 을 돌려준다.
  // 빈 값(새 플레이어)과 읽기 실패를 구분하지 않으면, 실패한 읽기를 초기값으로 덮어써 숙련이 날아간다.
  // 부르는 쪽은 null 이면 저장하지 말고 중단해야 한다.
  function loadSkills(p) {
    if (!p) return null
    var data = null
    try { data = p.persistentData } catch (e0) { data = null }
    if (!data) return null
    var text = null
    try {
      if (typeof data.getString === 'function') text = String(data.getString(SKILL_KEY) || '')
      else text = nbtStr(data, SKILL_KEY)
    } catch (e) {
      console.error('[Life] 숙련치 읽기 실패 — 덮어쓰지 않습니다: ' + e)
      return null
    }
    if (text === null || text === undefined) return null
    // 알려진 스킬 줄이 숫자로 깨져 있으면 손상으로 보고 보호한다 (초기값으로 덮지 않음)
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var parts = line.split(':')
      if (parts.length < 3 || !S.skillById(String(parts[0]).trim())) continue
      if (isNaN(parseInt(parts[1], 10)) || isNaN(parseInt(parts[2], 10))) {
        console.error('[Life] 숙련치 데이터가 깨져 있어 덮어쓰지 않습니다: ' + line)
        return null
      }
    }
    return S.parseSkills(text)
  }

  function saveSkills(p, skills) {
    if (!p || !skills) return false
    var text = S.skillsToText(skills)
    try {
      p.persistentData.putString(SKILL_KEY, text)
    } catch (e) {
      console.error('[Life] 숙련치 저장 실패: ' + e)
      return false
    }
    // 실제로 써졌는지 되읽어 확인한다 (조용히 실패하면 숙련치가 사라진다)
    try {
      var back = nbtStr(p.persistentData, SKILL_KEY)
      if (back !== text) {
        console.error('[Life] 숙련치 저장 확인 실패 — 쓴 값과 읽은 값이 다릅니다.')
        return false
      }
    } catch (e2) {
      console.error('[Life] 숙련치 저장 확인 실패: ' + e2)
      return false
    }
    return true
  }

  // ══════════════════════════════════════════════
  // v4.2 — 누적 숙련치 재계산 마이그레이션 (유저당 1회 · persistentData 'lifeRebalVer')
  //   저장은 'life_skills' = "스킬:단계:숙련치" 뿐이라 누적(totalXp) 필드가 없다.
  //   → 누적 숙련치 = 1→현재 단계까지 소모한 필요 숙련치 합 + 현재 xp (S.totalXpFor) 로 재구성하고,
  //     S.recalcSkill 로 새 단계를 다시 매긴다. 단계는 '오르는 경우만' 반영한다(max 보호 — 절대 내려가지 않음).
  //   승급 심사에 막혀 need 에서 잘려 있던 xp 도 이때 한 번에 넘어간다.
  //   ※ loadSkills(parseSkills) 가 정산본을 돌려주므로, 여기서는 저장된 원본(noSettle)과 비교한다.
  // ══════════════════════════════════════════════
  var REBAL_KEY = 'lifeRebalVer'
  var REBAL_VER = 1

  function rebalVerOf(p) {
    if (!p) return 0
    try {
      var d = p.persistentData
      if (d && typeof d.getInt === 'function') return Math.floor(Number(d.getInt(REBAL_KEY)) || 0)
    } catch (e1) {}
    try {
      var s = nbtStr(p.persistentData, REBAL_KEY)
      return Math.floor(Number(s) || 0)
    } catch (e2) {}
    return 0
  }

  function setRebalVer(p, v) {
    if (!p) return false
    try { p.persistentData.putInt(REBAL_KEY, v); return true } catch (e1) {}
    try { p.persistentData.putString(REBAL_KEY, String(v)); return true } catch (e2) {}
    return false
  }

  function migrateRebalance(p) {
    if (!p) return null
    if (rebalVerOf(p) >= REBAL_VER) return null
    var skills = loadSkills(p)          // 손상 검사 포함 — 깨진 값이면 null (덮지 않는다)
    if (!skills) return null
    var rawText = ''
    try {
      if (typeof p.persistentData.getString === 'function') rawText = String(p.persistentData.getString(SKILL_KEY) || '')
      else rawText = nbtStr(p.persistentData, SKILL_KEY)
    } catch (eRaw) { rawText = '' }
    var rawSkills = S.parseSkills(rawText, true)
    var raised = []
    var changed = false
    for (var i = 0; i < S.SKILLS.length; i++) {
      var sk = S.SKILLS[i]
      var raw = rawSkills[sk.id] || { level: 1, xp: 0 }
      var oldLv = S.clampLevel(raw.level)
      var oldXp = Math.max(0, Math.floor(Number(raw.xp) || 0))
      var res = S.recalcSkill(sk.id, oldLv, oldXp)
      if (res.level > oldLv || res.xp !== oldXp) {
        skills[sk.id] = { level: res.level, xp: res.xp }
        changed = true
      }
      if (res.level > oldLv) raised.push({ id: sk.id, name: sk.name, from: oldLv, to: res.level })
    }
    if (changed) {
      if (!saveSkills(p, skills)) return null   // 저장 실패 — 플래그를 세우지 않고 다음 기회에 다시
      refreshAttrPerks(p, true)
      if (raised.length > 0) {
        try {
          p.tell(Text.gold('[생활] 그동안 쌓인 숙련치를 합쳐 단계를 다시 계산했습니다.'))
          for (var j = 0; j < raised.length; j++) {
            p.tell(Text.gray('  ' + raised[j].name + ' ' + raised[j].from + '단계 → ' + raised[j].to + '단계'))
          }
        } catch (eN) {}
      }
    }
    setRebalVer(p, REBAL_VER)
    return { changed: changed, raised: raised }
  }

  // ══════════════════════════════════════════════
  // 숙련치 적립 + 단계 상승
  // ══════════════════════════════════════════════
  function addXp(p, skillId, amount) {
    var sk = S.skillById(skillId)
    var none = { levels: 0, level: 1, xp: 0, titles: [], gained: 0 }
    if (!sk || !p) return none
    var amt = Math.floor(Number(amount) || 0)
    if (amt <= 0) return none

    var skills = loadSkills(p)
    if (!skills) return none   // 읽기 실패 — 초기값으로 덮어쓰지 않는다 (패시브도 주지 않음)
    var before = skills[skillId] || { level: 1, xp: 0 }
    var wasLevel = S.clampLevel(before.level)

    // 적립·단계 상승 판정은 Shared 한 곳에서 한다
    var res = S.applyXp(skills, skillId, amt)
    if (!saveSkills(p, skills)) {
      // 저장 못 했으면 오른 것으로 치지 않는다 — 패시브 보너스도 막는다 (saveFailed 표시)
      return { levels: 0, level: wasLevel, xp: Number(before.xp) || 0,
        titles: [], gained: 0, saveFailed: true }
    }

    // 채광 — 단계가 바뀌었으면 채굴 속도 모디파이어를 맞춘다
    // (같은 수치면 applyMiningSpeed 가 아무것도 하지 않는다 — 광석을 캘 때마다 붙이지 않는다)
    if (sk.id === 'mining') applyMiningSpeed(p, res.level, false)
    // 사냥 — 10단계를 넘을 때마다 최대 체력 +2
    if (sk.id === 'hunting') applyHuntingHealth(p, res.level, false)
    // 탐험 — 레벨마다 이동 속도 +0.5%
    if (sk.id === 'exploration') applyExplorationSpeed(p, res.level, false)

    if (res.levels > 0) announce(p, sk, res)
    if (res.level > wasLevel) {
      // 단계가 오를 때마다 짧은 소리 — 과하지 않게 아주 작은 음량
      playSound(p, 'minecraft:entity.player.levelup', 0.25, 1.4)
    }
    return res
  }

  function announce(p, sk, res) {
    try {
      p.tell(Text.gold('★ 생활 숙련 상승! ')
        .append(Text.of(sk.name + ' ' + res.level + '단계 ' + S.levelName(res.level))))
    } catch (e) {}
    for (var i = 0; i < res.titles.length; i++) {
      try {
        p.tell(Text.yellow('  칭호 획득: ').append(Text.of('[' + res.titles[i] + ']'))
          .append(Text.gray(' (프로필 칭호 목록에서 확인)')))
      } catch (e2) {}
    }
    if (res.level < MAX_LEVEL) {
      try {
        var left = S.needFor(sk.id, res.level) - res.xp
        p.tell(Text.gray('  ' + sk.name + ' 다음 단계까지 숙련치 ' + S.fmt(left > 0 ? left : 0) + ' 남았습니다.'))
      } catch (e3) {}
    }
  }

  // ══════════════════════════════════════════════
  // 생활 패시브 — 아주 소소하게 1개 더 (최대 10%)
  //   전투·이동속도·체력 같은 스탯은 절대 건드리지 않는다.
  // ══════════════════════════════════════════════
  function bonusRoll(skillId, level) {
    var pct = S.passiveChance(level)
    if (pct <= 0) return false
    return (Math.random() * 100) < pct
  }

  // 광물 블록 → 실제로 더 나오는 아이템
  function oreDropFor(id) {
    var key = String(id || '')
    if (key.indexOf('ancient_debris') >= 0) return 'minecraft:ancient_debris'
    if (key.indexOf('coal') >= 0) return 'minecraft:coal'
    if (key.indexOf('iron') >= 0) return 'minecraft:raw_iron'
    if (key.indexOf('copper') >= 0) return 'minecraft:raw_copper'
    if (key.indexOf('gold') >= 0) return 'minecraft:raw_gold'
    if (key.indexOf('redstone') >= 0) return 'minecraft:redstone'
    if (key.indexOf('lapis') >= 0) return 'minecraft:lapis_lazuli'
    if (key.indexOf('diamond') >= 0) return 'minecraft:diamond'
    if (key.indexOf('emerald') >= 0) return 'minecraft:emerald'
    if (key.indexOf('quartz') >= 0) return 'minecraft:quartz'
    return ''
  }

  // 다 자란 작물 블록 → 수확물
  function cropDropFor(id) {
    var key = String(id || '')
    if (key === 'minecraft:wheat') return 'minecraft:wheat'
    if (key === 'minecraft:carrots') return 'minecraft:carrot'
    if (key === 'minecraft:potatoes') return 'minecraft:potato'
    if (key === 'minecraft:beetroots') return 'minecraft:beetroot'
    if (key === 'minecraft:nether_wart') return 'minecraft:nether_wart'
    if (key === 'minecraft:cocoa') return 'minecraft:cocoa_beans'
    if (key === 'minecraft:pumpkin') return 'minecraft:pumpkin'
    if (key === 'minecraft:melon') return 'minecraft:melon_slice'
    if (key === 'minecraft:sweet_berry_bush') return 'minecraft:sweet_berries'
    if (key === 'minecraft:torchflower_crop') return 'minecraft:torchflower'
    if (key === 'minecraft:pitcher_crop') return 'minecraft:pitcher_plant'
    return ''
  }

  // 가축 → 부산물 (아는 가축만 — 늑대·고양이 같은 동물에서 가죽이 튀어나오지 않게)
  function animalDropFor(id) {
    var key = String(id || '')
    if (key === 'minecraft:pig' || key === 'minecraft:hoglin') return 'minecraft:porkchop'
    if (key === 'minecraft:chicken') return 'minecraft:feather'
    if (key === 'minecraft:rabbit') return 'minecraft:rabbit_hide'
    if (key === 'minecraft:sheep') return 'minecraft:white_wool'
    if (key === 'minecraft:goat') return 'minecraft:mutton'
    if (key === 'minecraft:cow' || key === 'minecraft:mooshroom') return 'minecraft:leather'
    if (key === 'minecraft:horse' || key === 'minecraft:donkey' || key === 'minecraft:mule' ||
        key === 'minecraft:llama' || key === 'minecraft:trader_llama') return 'minecraft:leather'
    return ''
  }

  function miningBonus(p, blockId, res) {
    if (!res || res.saveFailed || !bonusRoll('mining', res.level)) return
    var item = oreDropFor(blockId)
    if (!item) return
    if (giveItem(p, item, 1)) actionBar(p, '[생활] 광석 +1 (' + S.passiveChance(res.level) + '%)')
  }

  function farmingBonus(p, blockId, res) {
    if (!res || res.saveFailed || !bonusRoll('farming', res.level)) return
    var item = cropDropFor(blockId)
    if (!item) return
    if (giveItem(p, item, 1)) actionBar(p, '[생활] 수확 +1 (' + S.passiveChance(res.level) + '%)')
  }

  function husbandryBonus(p, animalId, res) {
    if (!res || res.saveFailed || !bonusRoll('husbandry', res.level)) return
    var item = animalDropFor(animalId)
    if (!item) return
    if (giveItem(p, item, 1)) actionBar(p, '[생활] 부산물 +1 (' + S.passiveChance(res.level) + '%)')
  }

  function cookingBonus(p, itemId, res) {
    if (!res || res.saveFailed || !bonusRoll('cooking', res.level)) return
    if (!itemId) return
    if (giveItem(p, itemId, 1)) actionBar(p, '[생활] 요리 1개 더! (' + S.passiveChance(res.level) + '%)')
  }

  // 낚시는 아이템 대신 추가 숙련 +2 (물고기 복제보다 안전하다)
  function fishingBonus(p, res) {
    if (!res || res.saveFailed || !bonusRoll('fishing', res.level)) return
    addXp(p, 'fishing', 2)
    actionBar(p, '[생활] 추가 숙련 +2 (' + S.passiveChance(res.level) + '%)')
  }

  // ══════════════════════════════════════════════
  // 0) 직접 설치한 블록은 숙련/패시브 제외
  //   실크터치로 캔 다이아 광석을 설치→파괴 반복하면 숙련 무한 + 패시브 다이아가 순증식한다.
  //   호박도 설치→파괴 반복이 그대로 무한 파밍이다.
  //   그래서 광석·호박·수박을 '설치한 위치'를 서버 데이터에 기록해 두고,
  //   그 자리에서 부술 때는 한 번 제외하고 기록을 지운다. 자연 생성/줄기에서 자란 것은 기록이 없어 정상 지급.
  //   · 저장: server.persistentData 'life_placed_v1' 에 "차원|x|y|z|블록id" 줄 목록 (최대 2만 개, 오래된 것부터 버림)
  //   · 쓰기는 틱에서 5초마다 한 번만 (설치 연타로 매번 긴 문자열을 쓰지 않게), 서버 종료 때도 한 번 더 시도
  //   · 피스톤 이동은 PistonEvent Pre/Post로 기록 좌표를 따라 옮긴다 (아래)
  //   · Create 컨트랩션 이동은 엔티티 합류/이탈 이벤트로 기록을 따라 옮긴다 (아래)
  //   · 한계: 폭발 등으로 사라진 기록, 렌치로 집어 아이템이 된 마인카트 컨트랩션은 추적하지 못한다
  // ══════════════════════════════════════════════
  var PLACED_KEY = 'life_placed_v1'
  var PLACED_MAX = 20000
  var placedCache = null   // { map: {key:1}, order: [key...], dirty: bool }
  var placedServerRef = null

  // 이 KubeJS 빌드에는 Utils.getServer() 가 없다 (호출하면 예외) — 서버 객체는
  // ServerEvents.loaded/tick 의 event.server 로 잡아 둔다. 이게 없으면
  // loadPlaced()가 항상 null 이라 설치 기록 자체가 동작하지 않는다.
  try {
    ServerEvents.loaded(event => { try { placedServerRef = event.server } catch (e) {} })
  } catch (eLoadedPlaced) {}
  try {
    ServerEvents.tick(event => { try { if (event.server) placedServerRef = event.server } catch (e) {} })
  } catch (eTickPlaced) {}

  function placedServer() {
    if (placedServerRef) return placedServerRef
    try { if (Utils.server) return Utils.server } catch (e) {}
    return null
  }

  // 이 KubeJS 빌드에서 level.dimension 은 함수가 아니라 'minecraft:overworld'
  // 문자열로 읽히는 프로퍼티다 (dimension().location() 은 예외). 설치 기록·
  // 피스톤·컨트랩션이 같은 차원 표기를 써야 키가 맞으므로 한 곳에서 뽑는다.
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }

  function blockDimId(block) {
    var dim = ''
    try { dim = levelDimId(block.level) } catch (e1) {}
    if (dim) return dim
    try { dim = levelDimId(block.getLevel()) } catch (e2) {}
    return dim
  }

  function blockCoord(block, axis) {
    var v = null
    try { v = block[axis] } catch (e1) { v = null }
    if (v === null || v === undefined) {
      try {
        var pos = (typeof block.getPos === 'function') ? block.getPos() : block.pos
        if (pos) v = (axis === 'x') ? pos.getX() : (axis === 'y') ? pos.getY() : pos.getZ()
      } catch (e2) { v = null }
    }
    var n = Math.floor(Number(v))
    return isNaN(n) ? null : n
  }

  function placedKeyOf(block, id) {
    var x = blockCoord(block, 'x')
    var y = blockCoord(block, 'y')
    var z = blockCoord(block, 'z')
    if (x === null || y === null || z === null) return ''
    return blockDimId(block) + '|' + x + '|' + y + '|' + z + '|' + String(id)
  }

  function loadPlaced() {
    if (placedCache) return placedCache
    var server = placedServer()
    if (!server || !server.persistentData) return null
    var text = null
    try { text = nbtStr(server.persistentData, PLACED_KEY) } catch (e) { text = null }
    if (text === null) return null   // 아직 못 읽음 — 다음 기회에 다시 (빈 기록으로 덮지 않음)
    var cache = { map: {}, order: [], dirty: false }
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var key = String(lines[i]).trim()
      if (!key || cache.map[key]) continue
      cache.map[key] = 1
      cache.order.push(key)
    }
    while (cache.order.length > PLACED_MAX) {
      var old = cache.order.shift()
      delete cache.map[old]
    }
    placedCache = cache
    return placedCache
  }

  function flushPlaced() {
    if (!placedCache || !placedCache.dirty) return
    var server = placedServer()
    if (!server || !server.persistentData) return
    try {
      server.persistentData.putString(PLACED_KEY, placedCache.order.join('\n'))
      placedCache.dirty = false
    } catch (e) {
      console.error('[Life] 설치 블록 기록 저장 실패: ' + e)
    }
  }

  function isTrackedBlock(block, id) {
    if (id === 'minecraft:pumpkin' || id === 'minecraft:melon') return true
    if (isLogBlock(block, id)) return true      // v6 — 직접 설치한 원목은 벌목 숙련·찹트리 제외
    return isOreBlock(block, id)
  }

  function markPlaced(block, id) {
    var cache = loadPlaced()
    if (!cache) return
    var key = placedKeyOf(block, id)
    if (!key || cache.map[key]) return
    cache.map[key] = 1
    cache.order.push(key)
    while (cache.order.length > PLACED_MAX) {
      var old = cache.order.shift()
      delete cache.map[old]
    }
    cache.dirty = true
  }

  // 설치 기록이 있으면 지우고 true — 그 파괴는 숙련/패시브를 주지 않는다
  function consumePlaced(block, id) {
    var cache = loadPlaced()
    if (!cache) return false
    var key = placedKeyOf(block, id)
    if (!key || !cache.map[key]) return false
    delete cache.map[key]
    var idx = cache.order.indexOf(key)
    if (idx >= 0) cache.order.splice(idx, 1)
    cache.dirty = true
    return true
  }

  try {
    BlockEvents.placed(event => safe('placed_track', () => {
      var block = null
      try { block = event.block } catch (e) { block = null }
      if (!block) return
      var id = ''
      try { id = String(block.id) } catch (e2) { id = '' }
      if (!id || !isTrackedBlock(block, id)) return
      markPlaced(block, id)
    }))
  } catch (ePlaced) {
    console.error('[Life] BlockEvents.placed 를 쓸 수 없어 설치 블록 제외가 꺼졌습니다: ' + ePlaced)
  }

  try {
    ServerEvents.unloaded(event => safe('placed_flush', () => { flushPlaced() }))
  } catch (eUnload) {}

  // 피스톤 이동 추적 — 설치 기록이 블록을 따라간다.
  // Pre(취소 가능, 이동 전)에서 PistonStructureResolver로 실제 밀릴/파괴될 목록을 계산해
  // 보류해 두고, Post(이동 완료 후)가 왔을 때만 기록 좌표를 옮긴다.
  // 다른 모드가 Pre를 취소하거나 이동이 실패하면 Post가 안 와서 기록은 그대로다.
  // 호박·수박은 밀리면 파괴돼 아이템으로 떨어지므로(toDestroy) 기록을 지운다 — 다시 설치하면 새로 기록된다.
  var pendingPiston = {}   // "차원|피스톤x|y|z" -> { at: ms, moves: [[oldKey,newKey]...], destroys: [key...] }
  var BuiltInRegistries = null
  try { BuiltInRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (eReg) { BuiltInRegistries = null }

  function pistonBlockId(level, pos) {
    try {
      var state = level.getBlockState(pos)
      if (!state || state.isAir()) return ''
      if (BuiltInRegistries) return String(BuiltInRegistries.BLOCK.getKey(state.getBlock()))
    } catch (e) {}
    return ''
  }

  function pistonKey(level, pos, id) {
    return levelDimId(level) + '|' + pos.getX() + '|' + pos.getY() + '|' + pos.getZ() + '|' + id
  }

  onNative('net.neoforged.neoforge.event.level.PistonEvent$Pre', 'placed_piston_pre', event => {
    var cache = loadPlaced()
    if (!cache || cache.order.length < 1) return
    var level = event.getLevel()
    var resolver = event.getStructureHelper()
    if (!resolver || !resolver.resolve()) return   // 이동 실패 예정 — Post도 안 온다
    var dir = resolver.getPushDirection()
    var dx = dir.getStepX(), dy = dir.getStepY(), dz = dir.getStepZ()
    var moves = [], destroys = []
    var toPush = resolver.getToPush()
    for (var i = 0; i < toPush.size(); i++) {
      var pos = toPush.get(i)
      var id = pistonBlockId(level, pos)
      if (!id) continue
      var oldKey = pistonKey(level, pos, id)
      if (!cache.map[oldKey]) continue
      var dim = oldKey.split('|')[0]
      moves.push([oldKey, dim + '|' + (pos.getX() + dx) + '|' + (pos.getY() + dy) + '|' + (pos.getZ() + dz) + '|' + id])
    }
    var toDestroy = resolver.getToDestroy()
    for (var j = 0; j < toDestroy.size(); j++) {
      var dpos = toDestroy.get(j)
      var did = pistonBlockId(level, dpos)
      if (!did) continue
      var dkey = pistonKey(level, dpos, did)
      if (cache.map[dkey]) destroys.push(dkey)
    }
    if (moves.length < 1 && destroys.length < 1) return
    var ppos = event.getPos()
    var pkey = pistonKey(level, ppos, '')
    pendingPiston[pkey] = { at: Date.now(), moves: moves, destroys: destroys }
    // 오래된 보류 정리 (Post가 안 온 실패 이동)
    for (var k in pendingPiston) {
      if (Date.now() - pendingPiston[k].at > 5000) delete pendingPiston[k]
    }
  })

  onNative('net.neoforged.neoforge.event.level.PistonEvent$Post', 'placed_piston_post', event => {
    var level = event.getLevel()
    var pkey = pistonKey(level, event.getPos(), '')
    var pending = pendingPiston[pkey]
    if (!pending) return
    delete pendingPiston[pkey]
    if (Date.now() - pending.at > 5000) return
    var cache = loadPlaced()
    if (!cache) return
    // 먼저 전부 지우고 나서 새 좌표로 넣는다 — 줄줄이 밀릴 때(A→B, B→C) 서로 덮지 않게
    var removed = []
    var i, key, idx
    for (i = 0; i < pending.moves.length; i++) {
      key = pending.moves[i][0]
      if (!cache.map[key]) continue
      delete cache.map[key]
      idx = cache.order.indexOf(key)
      if (idx >= 0) cache.order.splice(idx, 1)
      removed.push(pending.moves[i][1])
    }
    for (i = 0; i < pending.destroys.length; i++) {
      key = pending.destroys[i]
      if (!cache.map[key]) continue
      delete cache.map[key]
      idx = cache.order.indexOf(key)
      if (idx >= 0) cache.order.splice(idx, 1)
    }
    for (i = 0; i < removed.length; i++) {
      if (cache.map[removed[i]]) continue
      cache.map[removed[i]] = 1
      cache.order.push(removed[i])
    }
    if (removed.length > 0 || pending.destroys.length > 0) cache.dirty = true
  })

  // Create 컨트랩션 이동 추적 — 설치 기록이 블록을 따라간다.
  // Create 6.0.10 jar 에는 컨트랩션 조립/해체 이벤트가 없다 (api/event 는
  // PipeCollisionEvent·TrackGraphMergeEvent·BlockEntityBehaviourEvent 뿐이고,
  // Contraption/AbstractContraptionEntity 는 이벤트를 쏘지 않는다. 해체는
  // Level.setBlock 직접 호출이라 EntityPlaceEvent 도 안 온다).
  // 그래서 NeoForge 엔티티 라이프사이클로 우회한다:
  //   · 조립: 모든 조립 경로(베어링·기계 피스톤·풀리·갠트리·카트 조립기·엘리베이터·
  //     시계 베어링·열차)가 removeBlocksFromWorld → setPos → addFreshEntity 순서라
  //     EntityJoinLevelEvent(loadedFromDisk=false) 시점에 엔티티 위치/축이 이미
  //     조립 자리로 맞춰져 있다. 이때 컨트랩션 안 광석·호박·수박의 월드 좌표를
  //     계산해 설치 기록이 있으면 기록을 지우고, 로컬 좌표를 엔티티
  //     persistentData('life_placed_contraption')에 보관한다 (엔티티 NBT에 실려
  //     청크 언로드·서버 재시작·차원 이동에도 따라간다).
  //   · 해체: AbstractContraptionEntity.disassemble()이 addBlocksToWorld로 블록을
  //     놓고 discard 하므로, EntityLeaveLevelEvent 시점에 contraption.disassembled
  //     가 true 이고 블록이 이미 월드에 있다. 같은 transform 으로 착지 좌표를
  //     계산하고, 그 자리에 실제로 같은 블록이 있을 때만 기록을 되살린다.
  //     청크 언로드·킬·아이템 픽업으로 떠날 때는 disassembled=false 라 아무것도
  //     하지 않는다 (보관은 엔티티에 그대로 남는다).
  //   · transform 은 makeStructureTransform()이 protected 라, 세 엔티티 타입의
  //     공식을 public API 로 그대로 재현한다 (jar 바이트코드 확인):
  //       offset = BlockPos.containing(getAnchorVec() + (0.5,0.5,0.5))
  //       ControlledContraptionEntity: getRotationAxis() 축에 getAngle(1)도
  //       OrientedContraptionEntity(+열차 Carriage): Y축에 -yaw + getInitialYaw()도
  //       GantryContraptionEntity: 회전 없음
  //     착지 좌표 계산은 StructureTransform.apply(BlockPos) 와 같은 식을 JS 정수
  //     연산으로 재현한다 (각도를 90도 단위로 스냅한 뒤 VecHelper.rotate 의
  //     축별 회전식 적용). StructureTransform 을 직접 만들지 않는 이유는 Rhino
  //     오버로드 해석이 (BlockPos,float,float,float) 대신
  //     (BlockPos,Axis,Rotation,Mirror) 생성자를 골라 예외를 내기 때문이다
  //     (2026-12-16 테스트 서버에서 확인).
  //   · 오탐 방지: 조립 주장(claim)은 ①기록이 계산 좌표에 실제로 있고 ②그 자리
  //     월드 블록이 공기일 때만 한다 (조립 직후엔 removeBlocksFromWorld 로 비어
  //     있다. 열차 엔티티가 나중에 다른 자리에서 나타나는 경우처럼 계산 좌표에
  //     남의 설치 광석이 그대로 서 있으면 주장하지 않는다). 해체 복원은
  //     ①disassembled=true ②착지 자리에 같은 id 블록이 실제로 있을 때만 한다.
  //     그래서 자연 광석이 설치 기록으로 잘못 찍힐 경로가 없다.
  //   · 한계: 렌치로 집어 아이템이 된 마인카트 컨트랩션은 MinecartContraptionItem
  //     이 Contraption.writeNBT 만 저장해 엔티티 persistentData 가 사라지므로
  //     보관이 끊긴다. 이 수정 전에 이미 조립돼 있던 컨트랩션도 기록이 옛 자리에
  //     남아 있어 주장 대상이 아니다 (해체 후 다시 조립하면 그때부터 추적).
  var CONTRAPTION_STASH_KEY = 'life_placed_contraption'
  var BlockPosClass = null
  try { BlockPosClass = Java.loadClass('net.minecraft.core.BlockPos') } catch (eBP) { BlockPosClass = null }

  function contraptionEntityOf(event) {
    var entity = null
    try { entity = event.getEntity() } catch (e) { entity = null }
    if (!entity) return null
    // AbstractContraptionEntity 계열만 getContraption/getAnchorVec 를 가진다
    try {
      if (typeof entity.getContraption !== 'function') return null
      if (typeof entity.getAnchorVec !== 'function') return null
    } catch (e2) { return null }
    return entity
  }

  function contraptionStashData(entity) {
    try {
      var data = entity.getPersistentData()
      if (data) return data
    } catch (e) {}
    try { return entity.persistentData || null } catch (e2) { return null }
  }

  // makeStructureTransform() 재현 — 실패하면 null (추적만 포기, 게임 진행 무영향)
  // 반환: { ox, oy, oz, axis: 'x'|'y'|'z'|null, angle: 90도 단위로 스냅된 각도 }
  function contraptionTransform(entity) {
    var anchorVec = entity.getAnchorVec()
    if (!anchorVec) return null
    var ax = (typeof anchorVec.x === 'number') ? anchorVec.x : Number(anchorVec.x())
    var ay = (typeof anchorVec.y === 'number') ? anchorVec.y : Number(anchorVec.y())
    var az = (typeof anchorVec.z === 'number') ? anchorVec.z : Number(anchorVec.z())
    if (isNaN(ax) || isNaN(ay) || isNaN(az)) return null
    // offset = BlockPos.containing(getAnchorVec() + (0.5,0.5,0.5))
    var t = {
      ox: Math.floor(ax + 0.5), oy: Math.floor(ay + 0.5), oz: Math.floor(az + 0.5),
      axis: null, angle: 0
    }
    var rawAngle = 0
    if (typeof entity.getRotationAxis === 'function' && typeof entity.getAngle === 'function') {
      // ControlledContraptionEntity (베어링·기계 피스톤·풀리·엘리베이터·시계 베어링)
      var axis = entity.getRotationAxis()
      if (!axis) return t
      var axisName = String(axis.getName ? axis.getName() : axis)
      if (axisName !== 'x' && axisName !== 'y' && axisName !== 'z') return null
      t.axis = axisName
      rawAngle = Number(entity.getAngle(1))
    } else if (typeof entity.getInitialYaw === 'function') {
      // OrientedContraptionEntity (카트 조립기·마인카트·열차 CarriageContraptionEntity)
      t.axis = 'y'
      rawAngle = -Number(entity.yaw) + Number(entity.getInitialYaw())
    }
    // 그 외(GantryContraptionEntity)는 회전 없음
    if (isNaN(rawAngle)) return null
    // StructureTransform 생성자의 스냅: round(angle/90)*90 (JS/Java Math.round 동일)
    var snapped = Math.round(rawAngle / 90) * 90
    t.angle = ((snapped % 360) + 360) % 360
    return t
  }

  // StructureTransform.apply(BlockPos) 재현 — 로컬 좌표 → 착지 월드 좌표 [x,y,z]
  // applyWithoutOffset 은 중심 기준 회전이라 정수 로컬 좌표는 그대로 회전하면 된다.
  function contraptionWorldPos(t, lx, ly, lz) {
    var x = lx, y = ly, z = lz
    if (t.axis && t.angle !== 0) {
      var c = (t.angle === 180) ? -1 : 0
      var s = (t.angle === 90) ? 1 : (t.angle === 270) ? -1 : 0
      // VecHelper.rotate 의 축별 식 (sin=s, cos=c)
      if (t.axis === 'x') { var ny = y * c - z * s; z = z * c + y * s; y = ny }
      else if (t.axis === 'y') { var nx = x * c + z * s; z = z * c - x * s; x = nx }
      else if (t.axis === 'z') { var mx = x * c - y * s; y = y * c + x * s; x = mx }
    }
    return [t.ox + x, t.oy + y, t.oz + z]
  }

  function contraptionBlockId(state) {
    try {
      if (!state || state.isAir()) return ''
      if (BuiltInRegistries) return String(BuiltInRegistries.BLOCK.getKey(state.getBlock()))
    } catch (e) {}
    return ''
  }

  function isTrackedContraptionId(id) {
    if (id === 'minecraft:pumpkin' || id === 'minecraft:melon') return true
    if (id.indexOf('_ore') >= 0) return true
    if (id === 'minecraft:ancient_debris') return true
    // isOreBlock 의 c:ores 태그 검사는 KubeJS 블록 래퍼가 필요해 여기선 못 쓴다.
    // 이름에 _ore 가 없는 모드 광석은 컨트랩션 추적에서 빠지지만, 그 경우도
    // 기록이 옛 자리에 남을 뿐 자연 광석을 잘못 찍지는 않는다.
    return false
  }

  onNative('net.neoforged.neoforge.event.entity.EntityJoinLevelEvent', 'placed_contraption_join', event => {
    var entity = contraptionEntityOf(event)
    if (!entity) return
    var level = event.getLevel()
    if (!level || level.isClientSide()) return
    try { if (event.loadedFromDisk()) return } catch (eDisk) { return }
    var contraption = entity.getContraption()
    if (!contraption || contraption.disassembled) return
    var data = contraptionStashData(entity)
    if (!data) return
    if (nbtStr(data, CONTRAPTION_STASH_KEY)) return   // 이미 보관 중 (차원 이동·재합류)
    var cache = loadPlaced()
    if (!cache || cache.order.length < 1) return
    var transform = contraptionTransform(entity)
    if (!transform) return
    var dim = levelDimId(level)
    if (!dim) return
    var stash = []
    var it = contraption.getBlocks().entrySet().iterator()
    while (it.hasNext()) {
      var entry = it.next()
      var info = entry.getValue()
      if (!info) continue
      var id = contraptionBlockId(info.state())
      if (!id || !isTrackedContraptionId(id)) continue
      var local = entry.getKey()
      var wp = contraptionWorldPos(transform, local.getX(), local.getY(), local.getZ())
      var key = dim + '|' + wp[0] + '|' + wp[1] + '|' + wp[2] + '|' + id
      if (!cache.map[key]) continue
      // 조립 직후 그 자리는 비어 있어야 한다 — 블록이 그대로 서 있으면
      // 이 컨트랩션의 블록이 아니므로 주장하지 않는다 (오탐 방지)
      if (!BlockPosClass) return
      var inWorld = ''
      try { inWorld = contraptionBlockId(level.getBlockState(new BlockPosClass(wp[0], wp[1], wp[2]))) } catch (eWorld) { inWorld = '?' }
      if (inWorld) continue
      delete cache.map[key]
      var idx = cache.order.indexOf(key)
      if (idx >= 0) cache.order.splice(idx, 1)
      cache.dirty = true
      stash.push(local.getX() + ',' + local.getY() + ',' + local.getZ() + '|' + id)
    }
    if (stash.length > 0) data.putString(CONTRAPTION_STASH_KEY, stash.join('\n'))
  })

  onNative('net.neoforged.neoforge.event.entity.EntityLeaveLevelEvent', 'placed_contraption_leave', event => {
    var entity = contraptionEntityOf(event)
    if (!entity) return
    var level = event.getLevel()
    if (!level || level.isClientSide()) return
    var contraption = entity.getContraption()
    // 해체로 떠나는 경우만 복원한다 — 청크 언로드/킬/픽업은 보관을 그대로 둔다
    if (!contraption || !contraption.disassembled) return
    var data = contraptionStashData(entity)
    if (!data) return
    var text = nbtStr(data, CONTRAPTION_STASH_KEY)
    if (!text) return
    var cache = loadPlaced()
    if (!cache) return
    var transform = contraptionTransform(entity)
    if (!transform || !BlockPosClass) return
    var dim = levelDimId(level)
    if (!dim) return
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var parts = String(lines[i]).trim().split('|')
      if (parts.length !== 2) continue
      var coords = parts[0].split(',')
      if (coords.length !== 3) continue
      var lx = parseInt(coords[0], 10), ly = parseInt(coords[1], 10), lz = parseInt(coords[2], 10)
      if (isNaN(lx) || isNaN(ly) || isNaN(lz)) continue
      var id = parts[1]
      var wp = contraptionWorldPos(transform, lx, ly, lz)
      // 착지 자리에 실제로 같은 블록이 있을 때만 되살린다 — 막혀서 아이템으로
      // 떨어졌거나 부서진 블록의 기록을 엉뚱한 자리에 남기지 않는다
      var inWorld = ''
      try { inWorld = contraptionBlockId(level.getBlockState(new BlockPosClass(wp[0], wp[1], wp[2]))) } catch (eWorld) { inWorld = '' }
      if (inWorld !== id) continue
      var key = dim + '|' + wp[0] + '|' + wp[1] + '|' + wp[2] + '|' + id
      if (cache.map[key]) continue
      cache.map[key] = 1
      cache.order.push(key)
      while (cache.order.length > PLACED_MAX) {
        var old = cache.order.shift()
        delete cache.map[old]
      }
      cache.dirty = true
    }
    try { data.remove(CONTRAPTION_STASH_KEY) } catch (eRemove) {}
  })

  // ══════════════════════════════════════════════
  // 1) 채광 — 광물 블록
  // ══════════════════════════════════════════════
  function miningXp(id) {
    if (id === 'minecraft:ancient_debris') return 20
    if (id.indexOf('diamond') >= 0 || id.indexOf('emerald') >= 0) return 12
    if (id.indexOf('coal') >= 0) return 4
    if (id.indexOf('nether_quartz') >= 0) return 6
    return 6
  }

  function isOreBlock(block, id) {
    if (id.indexOf('_ore') >= 0) return true
    if (id === 'minecraft:ancient_debris') return true
    // 바닐라에는 통합 'minecraft:ores' 태그가 없다(광물별 *ores 태그만 있음).
    // NeoForge 공통 태그 'c:ores' 가 Create 등에서 제공되므로 그것만 본다.
    // ⚠ 태그 이름에 '#' 을 붙이면 안 된다 — KubeJS 의 hasTag 는 '#' 을 ID 로 파싱하다가
    //    "Could not create ID from '#c:ores'!" 를 던지고, 이 예외는 이 Rhino 빌드에서
    //    JS try/catch 로 잡히지 않아 BlockEvents.broken 핸들러 전체가 매번 죽는다(2026-12-15).
    try { if (block.hasTag('c:ores')) return true } catch (e) {}
    return false
  }

  BlockEvents.broken(event => safe('mining', () => {
    var p = event.player
    if (!p) return
    var id = String(event.block.id)
    if (!isOreBlock(event.block, id)) return
    if (consumePlaced(event.block, id)) return   // 직접 설치한 광석 — 숙련/패시브 없음
    var r = addXp(p, 'mining', miningXp(id))
    miningBonus(p, id, r)
  }))

  // ══════════════════════════════════════════════
  // 1-a) 벌목 — 원목(#minecraft:logs)
  // ══════════════════════════════════════════════
  var CHOP_MAX = 160
  var CHOP_ACTIVE = false
  var ChopBlockPos = null
  try { ChopBlockPos = Java.loadClass('net.minecraft.core.BlockPos') } catch (eCBP) { ChopBlockPos = null }
  var CHOP_NEIGHBORS = []
  ;(function () {
    for (var cx = -1; cx <= 1; cx++) {
      for (var cy = -1; cy <= 1; cy++) {
        for (var cz = -1; cz <= 1; cz++) {
          if (cx === 0 && cy === 0 && cz === 0) continue
          CHOP_NEIGHBORS.push([cx, cy, cz])
        }
      }
    }
  })()

  function isLogSuffix(id) {
    var key = String(id || '')
    return key.indexOf('_log') >= 0 || key.indexOf('_wood') >= 0 ||
      key.indexOf('_stem') >= 0 || key.indexOf('_hyphae') >= 0
  }

  function isLogBlock(block, id) {
    if (!id) return false
    try {
      if (block && typeof block.hasTag === 'function' && block.hasTag('minecraft:logs')) return true
    } catch (e) {}
    return isLogSuffix(id)
  }

  function isLogState(state, id) {
    if (state) {
      try {
        if (typeof state.hasTag === 'function' && state.hasTag('minecraft:logs')) return true
      } catch (e) {}
    }
    return isLogSuffix(id)
  }

  // 같은 계열 원목인지 — 네임스페이스 + 나무 종류 (stripped_ 와 _log/_wood/_stem/_hyphae 를 뗀다)
  //   minecraft:oak_log · minecraft:oak_wood → minecraft:oak
  function logFamilyOf(id) {
    var key = String(id || '')
    var ns = 'minecraft'
    var path = key
    var colon = key.indexOf(':')
    if (colon >= 0) { ns = key.substring(0, colon); path = key.substring(colon + 1) }
    if (path.indexOf('stripped_') === 0) path = path.substring(9)
    var suf = ['_log', '_wood', '_stem', '_hyphae']
    for (var i = 0; i < suf.length; i++) {
      var s = suf[i]
      if (path.length > s.length && path.substring(path.length - s.length) === s) {
        path = path.substring(0, path.length - s.length)
        break
      }
    }
    return ns + ':' + path
  }

  // 원목 한 개 숙련치 (logging.per = 4) — v4.2 밸런스: 2 → 4
  function loggingXp(id) {
    return 4
  }

  function loggingBonus(p, blockId, res) {
    if (!res || res.saveFailed || !bonusRoll('logging', res.level)) return
    if (!blockId) return
    if (giveItem(p, blockId, 1)) actionBar(p, '[생활] 원목 +1 (' + S.passiveChance(res.level) + '%)')
  }

  function isAxeItem(stack) {
    if (!stack || stackEmpty(stack)) return false
    var id = stackId(stack)
    try {
      if (typeof stack.hasTag === 'function' && stack.hasTag('minecraft:axes')) return true
    } catch (e) {}
    if (id.indexOf('_axe') >= 0 || id.indexOf('axe:') >= 0) return true
    return false
  }

  // 좌표의 블록 읽기 — { pos, state, id, block }
  function levelBlockAt(level, x, y, z) {
    if (!level) return null
    try {
      if (!ChopBlockPos) ChopBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
      var pos = new ChopBlockPos(x, y, z)
      var st = level.getBlockState(pos)
      if (!st || st.isAir()) return null
      var id = ''
      try { id = String(st.getBlock().kjs$getKey().location()) } catch (e1) { id = '' }
      if (!id) { try { id = String(st.kjs$getId()) } catch (e2) { id = '' } }
      if (!id) return null
      var lb = null
      try { lb = level.kjs$getBlock(pos) } catch (e3) { lb = null }
      return { pos: pos, state: st, id: id, block: lb }
    } catch (e) {}
    return null
  }

  // 이 자리에 플레이어가 직접 설치한 블록 기록이 있는가 (기록은 지우지 않는다)
  function isPlacedKeyOf(block, id) {
    var cache = loadPlaced()
    if (!cache) return false
    var key = placedKeyOf(block, id)
    if (!key) return false
    return Boolean(cache.map[key])
  }

  // 찹트리 — 원본 원목 주변에서 연결된 같은 계열 원목을 BFS 로 찾아 한꺼번에 캔다
  //   · 최대 CHOP_MAX 개 · 도끼 내구도는 캔 개수만큼 1씩 정상 소모 · 부서지면 멈춘다
  //   · 플레이어가 설치한 원목은 경계로 보고 캐지 않는다
  //   · CHOP_ACTIVE 로 재진입/이벤트 폭주를 막는다
  function chopTreeAround(p, originBlock, originId, held) {
    var out = { blocks: 0, xp: 0 }
    if (CHOP_ACTIVE) return out
    CHOP_ACTIVE = true
    try {
      var level = null
      try { level = originBlock.getLevel() } catch (eL) { level = null }
      if (!level) return out
      var ox = blockCoord(originBlock, 'x')
      var oy = blockCoord(originBlock, 'y')
      var oz = blockCoord(originBlock, 'z')
      if (ox === null || oy === null || oz === null) return out
      var air = airBlockState()
      if (!air) return out
      var fam = logFamilyOf(originId)
      var seen = {}
      var sk0 = ox + '|' + oy + '|' + oz
      seen[sk0] = 1
      var queue = [[ox, oy, oz]]
      var qi = 0
      var targets = []
      while (qi < queue.length && targets.length < CHOP_MAX) {
        var cur = queue[qi]
        qi++
        for (var ni = 0; ni < CHOP_NEIGHBORS.length; ni++) {
          var o = CHOP_NEIGHBORS[ni]
          var nx = cur[0] + o[0]
          var ny = cur[1] + o[1]
          var nz = cur[2] + o[2]
          var k = nx + '|' + ny + '|' + nz
          if (seen[k]) continue
          seen[k] = 1
          var info = levelBlockAt(level, nx, ny, nz)
          if (!info) continue
          if (!isLogBlock(info.block, info.id) && !isLogState(info.state, info.id)) continue
          if (logFamilyOf(info.id) !== fam) continue
          if (info.block && isPlacedKeyOf(info.block, info.id)) continue   // 플레이어가 설치한 원목 — 건드리지 않는다
          targets.push(info)
          queue.push([nx, ny, nz])
          if (targets.length >= CHOP_MAX) break
        }
      }
      var creative = playerCreative(p)
      var broken = 0
      var xp = 0
      for (var ti = 0; ti < targets.length; ti++) {
        var t = targets[ti]
        var lb = t.block
        if (!lb) continue
        if (!creative) {
          if (!held || stackEmpty(held)) break
          if (!consumeToolDurability(p, held)) break   // 내구도 1 소모 실패 — 더 캐지 않는다
        }
        var tool = (held && !stackEmpty(held)) ? held : emptyStack()
        var list = null
        try { list = lb.getDrops(p, tool) } catch (eDrops) { list = null }
        if (!list) continue
        var n = 0
        try { n = Math.floor(Number(list.size())) } catch (eN) { n = 0 }
        try { lb.setBlockState(air, 3) } catch (eSet) { continue }
        var after = freshStateOf(lb)
        if (after && !stateIsAir(after)) continue
        for (var di = 0; di < n; di++) {
          var ds = null
          try { ds = list.get(di) } catch (eG) { ds = null }
          if (stackEmpty(ds)) continue
          try { lb.popItem(ds) } catch (ePop) { giveBack(p, ds) }
        }
        broken = broken + 1
        xp = xp + loggingXp(t.id)
        if (held && stackEmpty(held)) break
      }
      out.blocks = broken
      out.xp = xp
    } catch (e) {
      console.error('[Life] chop_tree: ' + e)
    } finally {
      CHOP_ACTIVE = false
    }
    return out
  }

  BlockEvents.broken(event => safe('logging', () => {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) return
    var block = null
    try { block = event.block } catch (e1) { block = null }
    if (!block) return
    var id = ''
    try { id = String(block.id) } catch (e2) { id = '' }
    if (!id) return
    var st = null
    try { st = block.getBlockState() } catch (e3) { st = null }
    if (!isLogBlock(block, id) && !isLogState(st, id)) return
    if (CHOP_ACTIVE) return
    if (consumePlaced(block, id)) return   // 직접 설치한 원목 — 숙련/패시브/찹트리 없음
    var r = addXp(p, 'logging', loggingXp(id))
    if (r && r.saveFailed) return
    loggingBonus(p, id, r)

    // ── 찹트리: 벌목 Lv.20 이상 · 도끼 · 웅크리지 않음 ──
    var lv = r ? r.level : 1
    if (lv < S.loggingChopLevel()) return
    var crouch = false
    try { crouch = Boolean(p.isCrouching()) } catch (e4) { crouch = false }
    if (crouch) return
    var held = null
    try { held = p.getMainHandItem() } catch (e5) { held = null }
    if (!held || stackEmpty(held) || !isAxeItem(held)) return
    var res = chopTreeAround(p, block, id, held)
    if (res.blocks > 0 && res.xp > 0) {
      var r2 = addXp(p, 'logging', res.xp)
      loggingBonus(p, id, r2)
      actionBar(p, '[벌목] 찹트리 +' + res.blocks + '개')
    }
  }))

  // ══════════════════════════════════
  // 1-b) 채광 특전 — 10단계마다 채굴 속도 +5% (최대 +25%)
  //
  //   성급함(Haste) 포션이 아니라 '플레이어 속성' 으로 준다.
  //     · 물약 효과가 아니므로 화면 오른쪽에 버프 아이콘·파티클이 뜨지 않는다.
  //     · 블록 파괴 속도는 클라이언트가 먼저 계산해 진행도를 그리므로, 물약처럼 서버만 바꾸면
  //       막대가 튀거나 되돌아간다. 속성은 서버가 값을 정해 클라이언트로도 내려가서,
  //       예측과 판정이 같은 수치로 빨라진다.
  //
  //   KubeJS 2101.7.2 (1.21.1) 실제 구현 확인 — LivingEntityKJS
  //     modifyAttribute(Holder, ResourceLocation, double, Operation)
  //        = getAttribute(holder).addTransientModifier(new AttributeModifier(id, amount, op))
  //     removeAttribute(Holder, ResourceLocation)
  //        = getAttribute(holder).removeModifier(id)
  //     addTransientModifier 는 같은 ID 가 이미 있으면 예외를 낸다 → 항상 지우고 다시 붙인다.
  //
  //   모디파이어는 저장되지 않는(transient) 값이다. 그래서 접속 · 리스폰 · 차원 이동 · 단계 상승 ·
  //   /생활관리 설정·초기화 때 레벨에 맞춰 다시 붙인다. 값이 그대로면 다시 붙이지 않는다
  //   (매번 붙이면 속성이 dirty 가 되어 동기화 패킷만 늘어난다). 차원 이동은 클라이언트 플레이어가
  //   새로 만들어지므로 force 로 한 번 확실히 다시 붙여 준다.
  // ══════════════════════════════════
  var MINING_ATTR = {
    holder: undefined,   // undefined = 아직 안 읽어 봄 · null = 없음 · 그 외 = Holder
    id: null,
    op: undefined,
    warned: false,
    label: '채굴 속도',
    perk: '채광'
  }
  var MINING_APPLIED = {}   // uuid -> 지금 붙인 보너스 %(문자열)

  // Attributes.BLOCK_BREAK_SPEED (1.21.1 은 Holder<Attribute>) — 클래스가 늦게 뜨면 다음 기회에 다시 읽는다
  function miningAttrHolder() {
    if (MINING_ATTR.holder !== undefined) return MINING_ATTR.holder
    var C = njLoad('net.minecraft.world.entity.ai.attributes.Attributes')
    if (!C) return undefined
    var h = null
    try { h = C.BLOCK_BREAK_SPEED } catch (e) { h = null }
    if (!h) return undefined
    MINING_ATTR.holder = h
    return h
  }

  function miningModifierId() {
    if (MINING_ATTR.id) return MINING_ATTR.id
    var RL = njLoad('net.minecraft.resources.ResourceLocation')
    if (!RL) return null
    var id = null
    try { id = RL.parse('life:mining_speed') } catch (e) { id = null }
    if (!id) {
      try { id = RL.fromNamespaceAndPath('life', 'mining_speed') } catch (e2) { id = null }
    }
    if (!id) return null
    MINING_ATTR.id = id
    return id
  }

  // 기본값 1.0 에 대한 배율(ADD_MULTIPLIED_BASE)로 붙인다 — 성급함·효율 인첸트와 곱해진다
  function miningOperation() {
    if (MINING_ATTR.op !== undefined) return MINING_ATTR.op
    var C = njLoad('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
    if (!C) return undefined
    var op = null
    try { op = C.ADD_MULTIPLIED_BASE } catch (e) { op = null }
    if (!op) { try { op = C.ADD_MULTIPLIED_TOTAL } catch (e2) { op = null } }
    if (!op) return undefined
    MINING_ATTR.op = op
    return op
  }

  function attributeOf(p, holder) {
    try { var a = p.getAttribute(holder); if (a) return a } catch (e) {}
    try {
      var map = p.attributes
      if (map) { var b = map.getValue(holder); if (b) return b }
    } catch (e2) {}
    return null
  }

  function attrCacheKey(p) {
    var u = njUuidOf(p)
    if (!u) return ''
    try { return String(u) } catch (e) { return '' }
  }

  function attrRemoveModifierLegacy(p, holder, id) {
    try {
      var inst = attributeOf(p, holder)
      if (!inst) return false
      inst.removeModifier(id)
      return true
    } catch (e) {}
    return false
  }

  function attrRemoveModifier(p, holder, id) {
    try {
      p.removeAttribute(holder, id)
      return true
    } catch (e) {}
    return attrRemoveModifierLegacy(p, holder, id)
  }

  // 마지막 실패 원인 — 경고 로그에 한 번만 붙여 실제 예외를 남긴다(2026-12-20)
  var ATTR_LAST_ERR = ''

  function attrAddModifierLegacy(p, holder, id, amount, op) {
    try {
      var AM = njLoad('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = attributeOf(p, holder)
      if (!AM) { ATTR_LAST_ERR = 'AttributeModifier 클래스 없음'; return false }
      if (!inst) { ATTR_LAST_ERR = '속성 인스턴스 없음 (' + holder + ')'; return false }
      inst.addTransientModifier(new AM(id, amount, op))
      return true
    } catch (e) { ATTR_LAST_ERR = 'legacy: ' + e }
    return false
  }

  // 속성 모디파이어 붙이기 — 채광(배율)과 사냥(고정값)이 같은 경로를 쓴다.
  //   fallbackName: 이 빌드가 enum 대신 문자열 연산 이름을 받는 경우의 마지막 시도
  //   warnBox: { warned, label, perk } — 실패 로그를 한 번만 남긴다
  function attrAddModifier(p, holder, id, amount, op, fallbackName, warnBox) {
    if (!p || typeof p === 'boolean') return false
    var lastErr = ''
    try {
      p.modifyAttribute(holder, id, amount, op)
      return true
    } catch (e) { lastErr = 'modifyAttribute: ' + e }
    ATTR_LAST_ERR = ''
    if (attrAddModifierLegacy(p, holder, id, amount, op)) return true
    if (ATTR_LAST_ERR) lastErr = lastErr + ' / ' + ATTR_LAST_ERR
    if (fallbackName) {
      try {
        p.modifyAttribute(holder, id, amount, fallbackName)
        return true
      } catch (e2) { lastErr = lastErr + ' / name: ' + e2 }
    }
    if (warnBox && !warnBox.warned) {
      warnBox.warned = true
      console.error('[Life] ' + (warnBox.label || '속성') + ' 모디파이어를 붙이지 못했습니다 — ' +
        (warnBox.perk || '생활') + ' 특전이 적용되지 않습니다.' + (lastErr ? ' (' + lastErr + ')' : ''))
    }
    return false
  }

  // 채광 레벨에 맞춰 모디파이어를 맞춘다. force = 값이 같아도 다시 붙인다 (차원 이동·리스폰)
  function applyMiningSpeed(p, level, force) {
    if (!p) return false
    var pct = S.miningSpeedPct(level)
    var holder = miningAttrHolder()
    if (holder === undefined) return false       // 아직 클래스를 못 읽었다 — 다음 기회에
    var id = miningModifierId()
    if (!holder || !id) return false
    var key = attrCacheKey(p)
    var mark = String(pct)
    if (!force && key && MINING_APPLIED[key] === mark) return true
    attrRemoveModifier(p, holder, id)
    if (pct <= 0) {
      if (key) MINING_APPLIED[key] = mark
      return true
    }
    var op = miningOperation()
    if (op === undefined) return false
    var ok = attrAddModifier(p, holder, id, Number(pct) / 100, op, 'multiply_base', MINING_ATTR)
    if (ok && key) MINING_APPLIED[key] = mark
    return ok
  }

  // 저장된 채광 레벨을 읽어 맞춘다 (접속·리스폰·차원 이동·초기화)
  function refreshMiningSpeed(p, force) {
    if (!p) return false
    var all = loadSkills(p)
    var cur = all ? all.mining : null
    var lv = cur ? S.clampLevel(cur.level) : 1
    return applyMiningSpeed(p, lv, force)
  }

  // ══════════════════════════════════
  // 사냥 특전 — 10단계마다 최대 체력 +2 (Lv.10 +2 … Lv.50 +10)
  //   채광 채굴 속도와 같은 방식이다: 저장되지 않는(transient) 모디파이어라서
  //   접속 · 리스폰 · 차원 이동 · 단계 상승 · /생활관리 설정·초기화 때 다시 붙인다.
  //   ⚠ 연산은 ADD_VALUE(고정 +2)다 — 채굴 속도의 ADD_MULTIPLIED_BASE 와 다르다.
  //     고정값을 배율로 붙이면 20 × 2 = 40 이 되어 버린다.
  //   · 올릴 때 현재 체력을 채우지는 않는다 (치유 효과가 아니다)
  //   · 내릴 때 현재 체럭이 최대 체력을 넘으면 그만큼 잘라 낸다
  // ══════════════════════════════════
  var HEALTH_ATTR = {
    holder: undefined,
    id: null,
    op: undefined,
    warned: false,
    label: '최대 체력',
    perk: '사냥'
  }
  var HEALTH_APPLIED = {}   // uuid -> 지금 붙인 값(문자열)

  function healthAttrHolder() {
    if (HEALTH_ATTR.holder !== undefined) return HEALTH_ATTR.holder
    var C = njLoad('net.minecraft.world.entity.ai.attributes.Attributes')
    if (!C) return undefined
    var h = null
    try { h = C.MAX_HEALTH } catch (e) { h = null }
    if (!h) return undefined
    HEALTH_ATTR.holder = h
    return h
  }

  function healthModifierId() {
    if (HEALTH_ATTR.id) return HEALTH_ATTR.id
    var RL = njLoad('net.minecraft.resources.ResourceLocation')
    if (!RL) return null
    var id = null
    try { id = RL.parse('life:hunting_health') } catch (e) { id = null }
    if (!id) {
      try { id = RL.fromNamespaceAndPath('life', 'hunting_health') } catch (e2) { id = null }
    }
    if (!id) return null
    HEALTH_ATTR.id = id
    return id
  }

  // ADD_VALUE — 1.21 은 ADD_VALUE, 예전 이름은 ADDITION
  function healthOperation() {
    if (HEALTH_ATTR.op !== undefined) return HEALTH_ATTR.op
    var C = njLoad('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
    if (!C) return undefined
    var op = null
    try { op = C.ADD_VALUE } catch (e) { op = null }
    if (!op) { try { op = C.ADDITION } catch (e2) { op = null } }
    if (!op) return undefined
    HEALTH_ATTR.op = op
    return op
  }

  // 지금 체력이 최대 체력을 넘지 않게 맞춘다 (모디파이어를 내렸을 때)
  function clampHealthNow(p) {
    if (!p) return
    try {
      var max = Number(p.getMaxHealth())
      var cur = Number(p.getHealth())
      if (isNaN(max) || max <= 0) return
      if (!isNaN(cur) && cur > max) p.setHealth(max)
    } catch (e) {}
  }

  // 사냥 레벨에 맞춰 최대 체력 모디파이어를 맞춘다. force = 값이 같아도 다시 붙인다
  function applyHuntingHealth(p, level, force) {
    if (!p) return false
    var amt = S.huntingHealth(level)
    var holder = healthAttrHolder()
    if (holder === undefined) return false       // 아직 클래스를 못 읽었다 — 다음 기회에
    var id = healthModifierId()
    if (!holder || !id) return false
    var key = attrCacheKey(p)
    var mark = String(amt)
    if (!force && key && HEALTH_APPLIED[key] === mark) return true
    attrRemoveModifier(p, holder, id)
    if (amt <= 0) {
      if (key) HEALTH_APPLIED[key] = mark
      clampHealthNow(p)
      return true
    }
    var op = healthOperation()
    if (op === undefined) return false
    var ok = attrAddModifier(p, holder, id, Number(amt), op, 'add_value', HEALTH_ATTR)
    if (ok && key) HEALTH_APPLIED[key] = mark
    clampHealthNow(p)
    return ok
  }

  // 저장된 사냥 레벨을 읽어 맞춘다 (접속·리스폰·차원 이동·초기화)
  function refreshHuntingHealth(p, force) {
    if (!p) return false
    var all = loadSkills(p)
    var cur = all ? all.hunting : null
    var lv = cur ? S.clampLevel(cur.level) : 1
    return applyHuntingHealth(p, lv, force)
  }

  // ══════════════════════════════════
  // 탐험 특전 — 레벨마다 이동 속도 +0.5% (Lv.1 +0.5% … Lv.50 +25%)
  //   채광 속도와 같은 방식: Attributes.MOVEMENT_SPEED (1.21.1 Holder<Attribute>) 에
  //   ADD_MULTIPLIED_BASE 모디파이어(life:exploration_speed, 값 = pct/100)를 붙인다.
  //   저장되지 않는(transient) 값이라 접속 · 리스폰 · 차원 이동 · 단계 상승 · 설정·초기화 때 다시 맞춘다.
  // ══════════════════════════════════
  var EXPLORE_ATTR = {
    holder: undefined,
    id: null,
    op: undefined,
    warned: false,
    label: '이동 속도',
    perk: '탐험'
  }
  var EXPLORE_APPLIED = {}   // uuid -> 지금 붙인 보너스 %(문자열)

  function exploreAttrHolder() {
    if (EXPLORE_ATTR.holder !== undefined) return EXPLORE_ATTR.holder
    var C = njLoad('net.minecraft.world.entity.ai.attributes.Attributes')
    if (!C) return undefined
    var h = null
    try { h = C.MOVEMENT_SPEED } catch (e) { h = null }
    if (!h) return undefined
    EXPLORE_ATTR.holder = h
    return h
  }

  function exploreModifierId() {
    if (EXPLORE_ATTR.id) return EXPLORE_ATTR.id
    var RL = njLoad('net.minecraft.resources.ResourceLocation')
    if (!RL) return null
    var id = null
    try { id = RL.parse('life:exploration_speed') } catch (e) { id = null }
    if (!id) {
      try { id = RL.fromNamespaceAndPath('life', 'exploration_speed') } catch (e2) { id = null }
    }
    if (!id) return null
    EXPLORE_ATTR.id = id
    return id
  }

  function exploreOperation() {
    if (EXPLORE_ATTR.op !== undefined) return EXPLORE_ATTR.op
    var C = njLoad('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
    if (!C) return undefined
    var op = null
    try { op = C.ADD_MULTIPLIED_BASE } catch (e) { op = null }
    if (!op) { try { op = C.ADD_MULTIPLIED_TOTAL } catch (e2) { op = null } }
    if (!op) return undefined
    EXPLORE_ATTR.op = op
    return op
  }

  // 탐험 레벨에 맞춰 이동 속도 모디파이어를 맞춘다. force = 값이 같아도 다시 붙인다
  function applyExplorationSpeed(p, level, force) {
    if (!p) return false
    var pct = S.explorationSpeedPct(level)
    var holder = exploreAttrHolder()
    if (holder === undefined) return false
    var id = exploreModifierId()
    if (!holder || !id) return false
    var key = attrCacheKey(p)
    var mark = String(pct)
    if (!force && key && EXPLORE_APPLIED[key] === mark) return true
    attrRemoveModifier(p, holder, id)
    if (pct <= 0) {
      if (key) EXPLORE_APPLIED[key] = mark
      return true
    }
    var op = exploreOperation()
    if (op === undefined) return false
    var ok = attrAddModifier(p, holder, id, Number(pct) / 100, op, 'multiply_base', EXPLORE_ATTR)
    if (ok && key) EXPLORE_APPLIED[key] = mark
    return ok
  }

  // 저장된 탐험 레벨을 읽어 맞춘다 (접속·리스폰·차원 이동·초기화)
  function refreshExplorationSpeed(p, force) {
    if (!p) return false
    var all = loadSkills(p)
    var cur = all ? all.exploration : null
    var lv = cur ? S.clampLevel(cur.level) : 1
    return applyExplorationSpeed(p, lv, force)
  }

  // 접속·리스폰·차원 이동에서 채광·사냥·탐험 특전을 한 번에 맞춘다
  function refreshAttrPerks(p, force) {
    var a = refreshMiningSpeed(p, force)
    var b = refreshHuntingHealth(p, force)
    var c = refreshExplorationSpeed(p, force)
    return Boolean(a || b || c)
  }

  // 이벤트에서 '진짜 플레이어'를 꺼낸다 — KubeJS 래퍼·네이티브 이벤트 둘 다
  function playerFromEvent(event) {
    var e = null
    try { e = event.player } catch (e1) { e = null }
    if (e) {
      var pl0 = asPlayer(e)
      if (pl0) return pl0
    }
    try { e = event.getEntity() } catch (e2) { e = null }
    if (!e) return null
    var pl = asPlayer(e)
    if (pl) return pl
    try { if (e.persistentData) return e } catch (e3) {}
    return null
  }

  var miningLoginHooked = false
  try {
    PlayerEvents.loggedIn(event => safe('mining_speed_login', () => {
      var p = playerFromEvent(event)
      if (!p) return
      safe('rebalance_migrate', () => migrateRebalance(p))
      refreshAttrPerks(p, true)
    }))
    miningLoginHooked = true
  } catch (eLogin) {
    console.warn('[Life] PlayerEvents.loggedIn 이 없어 네이티브 접속 이벤트로 채광 특전을 맞춥니다: ' + eLogin)
  }
  if (!miningLoginHooked) {
    onNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerLoggedInEvent',
      'mining_speed_login_native', event => {
        var p = playerFromEvent(event)
        if (!p) return
        safe('rebalance_migrate', () => migrateRebalance(p))
        refreshAttrPerks(p, true)
      })
  }

  var miningRespawnHooked = false
  try {
    PlayerEvents.respawned(event => safe('mining_speed_respawn', () => {
      var p = playerFromEvent(event)
      if (p) refreshAttrPerks(p, true)
    }))
    miningRespawnHooked = true
  } catch (eRespawn) {
    console.warn('[Life] PlayerEvents.respawned 가 없어 네이티브 리스폰 이벤트로 채광 특전을 맞춥니다: ' + eRespawn)
  }
  if (!miningRespawnHooked) {
    onNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerRespawnEvent',
      'mining_speed_respawn_native', event => {
        var p = playerFromEvent(event)
        if (p) refreshAttrPerks(p, true)
      })
  }

  // 차원 이동 — 클라이언트 플레이어가 새로 만들어져 속성을 다시 받아야 예측이 맞는다
  onNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent',
    'mining_speed_dimension', event => {
      var p = playerFromEvent(event)
      if (p) refreshAttrPerks(p, true)
    })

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
      if (consumePlaced(event.block, id)) return   // 직접 설치한 호박/수박 — 숙련/패시브 없음
      var rp = addXp(p, 'farming', 2)
      farmingBonus(p, id, rp)
      return
    }
    if (!CROP_IDS[id]) return
    var info = cropAgeInfo(cropStateOf(event.block))
    if (!info) info = cropAgeFromProps(event.block, id)
    if (info) {
      if (info.age >= info.max) {
        var rf = addXp(p, 'farming', 2)
        farmingBonus(p, id, rf)
      }
      return
    }
    // 나이를 읽지 못하는 환경(모드/버전 차이)에서는 작물이면 인정한다 — 콘솔에 한 번만 남긴다
    if (!warnedCropAge) {
      warnedCropAge = true
      console.warn('[Life] 작물 나이를 읽지 못해 다 자란 작물 판정 없이 적립합니다.')
    }
    var rw = addXp(p, 'farming', 2)
    farmingBonus(p, id, rw)
  }))
  var warnedCropAge = false

  // ══════════════════════════════════════════════
  // 2-b) 농사 Lv.10 — 다 자란 작물 우클릭 수확 + 자동 재식재
  //   · 밭 한 칸씩 거둘 때 손이 덜 가게 하는 생활 특전이다 (Lv.10 이상 사용 가능)
  //
  //   복사 버그를 만들지 않기 위한 규칙 (이 순서를 바꾸면 안 된다)
  //     ① 드롭은 반드시 실제 루트 테이블(Block.getDrops — 손에 든 도구 포함)에서 가져온다.
  //        가져오지 못하면(빈 목록/예외) 아무것도 하지 않는다 — 블록을 그대로 두므로 손실도 없다.
  //     ② 다시 심는 씨앗은 '그 드롭 목록'에서 1개를 빼서 쓴다. 드롭에 씨앗이 없으면 다시 심지 않고
  //        공기 블록으로 만든다. 드롭 1개를 재식재 1개로 바꾸는 것이라 아이템 총량이 늘 수 없다.
  //     ③ 블록 상태를 먼저 바꾸고, 월드에서 바뀐 것을 확인한 뒤에야 남은 드롭을 떨어뜨린다.
  //        (확인에 실패하면 드롭을 주지 않는다 — 같은 자리에서 또 거둬지는 복사가 더 위험하다)
  //     ④ broken 이벤트는 블록을 '부술 때'만 오므로, 상태만 바꾸면 숙련치가 두 번 들어가지 않는다.
  //        그래서 여기서 숙련치·패시브를 직접 준다.
  //
  //   일부러 넣지 않은 것
  //     · 수박·호박 — '다시 심기'가 성립하지 않는다 (씨앗이 드롭에 없다)
  //     · 달콤한 열매 덤불 — 바닐라가 이미 우클릭으로 열매만 딴다
  //     · Farmer's Delight 토마토 — 모드가 이미 우클릭 수확을 하고, 줄기·로프 상태가 따로 있다
  // ══════════════════════════════════════════════
  var HARVEST_LEVEL = 10

  // 우클릭 수확을 허용하는 작물 — id → 다시 심는 데 쓸 아이템
  //   바닐라 6종 + Farmer's Delight 의 일반 age 작물(cabbages · onions · rice_panicles)
  var HARVEST_SEED = {
    'minecraft:wheat': 'minecraft:wheat_seeds',
    'minecraft:carrots': 'minecraft:carrot',
    'minecraft:potatoes': 'minecraft:potato',
    'minecraft:beetroots': 'minecraft:beetroot_seeds',
    'minecraft:nether_wart': 'minecraft:nether_wart',
    'minecraft:cocoa': 'minecraft:cocoa_beans',
    'farmersdelight:cabbages': 'farmersdelight:cabbage_seeds',
    'farmersdelight:onions': 'farmersdelight:onion',
    'farmersdelight:rice_panicles': 'farmersdelight:rice'
  }

  function intClass() {
    try { return Java.loadClass('java.lang.Integer') } catch (e) { return null }
  }

  // 지금 블록 상태의 age 값과 최대값 — 블록이 스스로 가진 속성 범위를 그대로 읽는다(모드 작물 호환)
  //   돌려주는 값: { age, max, prop, state } 또는 null
  function ageInfoOf(state) {
    if (!state) return null
    var props = null
    try { props = state.getProperties() } catch (e) { return null }
    if (!props) return null
    var it = null
    try { it = props.iterator() } catch (e2) { return null }
    if (!it) return null
    for (var guard = 0; guard < 16; guard++) {
      var more = false
      try { more = it.hasNext() } catch (e3) { return null }
      if (!more) return null
      var prop = null
      try { prop = it.next() } catch (e4) { return null }
      var name = ''
      try { name = String(prop.getName()) } catch (e5) { name = '' }
      if (name !== 'age') continue
      var cur = -1
      try { cur = Math.floor(Number(state.getValue(prop))) } catch (e6) { return null }
      var max = -1
      try {
        var values = prop.getPossibleValues()
        var vit = values.iterator()
        while (vit.hasNext()) {
          var v = Math.floor(Number(vit.next()))
          if (v > max) max = v
        }
      } catch (e7) { max = -1 }
      if (cur < 0 || max < 0) return null
      return { age: cur, max: max, prop: prop, state: state }
    }
    return null
  }

  // 지금 상태에서 age 만 0 으로 바꾼 상태 — 코코아의 facing 같은 다른 속성은 그대로 둔다
  function zeroAgeState(info) {
    if (!info) return null
    var Int = intClass()
    if (!Int) return null
    try {
      var st = info.state.setValue(info.prop, Int.valueOf(0))
      if (st) return st
    } catch (e) {}
    return null
  }

  function airBlockState() {
    try {
      var B = Java.loadClass('net.minecraft.world.level.block.Blocks')
      if (B && B.AIR) return B.AIR.defaultBlockState()
    } catch (e) {}
    return null
  }

  // LevelBlock 은 상태를 캐시하므로, 정말 바뀌었는지는 월드에서 다시 읽어 확인한다
  function freshStateOf(block) {
    try { return block.getLevel().getBlockState(block.getPos()) } catch (e) {}
    return null
  }

  function stateIsAir(state) {
    if (!state) return false
    try { return Boolean(state.isAir()) } catch (e) {}
    return false
  }

  function cropSound(block, planting) {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SRC = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = planting ? SE.ITEM_CROP_PLANT : SE.BLOCK_CROP_BREAK
      if (!ev) return false
      block.getLevel().playSound(null, block.getPos(), ev, SRC.BLOCKS,
        planting ? 0.7 : 0.8, planting ? 1.1 : 0.9)
      return true
    } catch (e) {}
    return false
  }

  function cropParticles(block) {
    try {
      var PT = Java.loadClass('net.minecraft.core.particles.ParticleTypes')
      var lv = block.getLevel()
      var x = Number(block.getX()) + 0.5
      var y = Number(block.getY()) + 0.4
      var z = Number(block.getZ()) + 0.5
      lv.sendParticles(PT.HAPPY_VILLAGER, x, y, z, 4, 0.25, 0.25, 0.25, 0.0)
      return true
    } catch (e) {}
    return false
  }

  // 우클릭 이벤트를 '처리됨'으로 닫는다 — 이 KubeJS 는 돌려준 결과(EventResult)로 반영한다
  function stopInteraction(event) {
    var r = null
    try { r = event.cancel() } catch (e0) { r = null }
    if (!r) {
      try { r = event.success() } catch (e1) { r = null }
    }
    if (!r) {
      try { event.canceled = true } catch (e2) {}
    }
    return r
  }

  // 아이템에 특정 인첸트가 붙었는지 — 래퍼/원본 어느 쪽으로 읽히든 문자열에서 찾는다
  function stackHasEnchant(stack, part) {
    if (!stack) return false
    var texts = []
    try { texts.push(String(stack.getEnchantments())) } catch (e1) {}
    try { texts.push(String(stack.enchantments)) } catch (e2) {}
    try {
      if (DataComponents && DataComponents.ENCHANTMENTS) {
        texts.push(String(stack.get(DataComponents.ENCHANTMENTS)))
      }
    } catch (e3) {}
    try { texts.push(String(stack.toNBT())) } catch (e4) {}
    try {
      var raw = (typeof stack.getItemStack === 'function') ? stack.getItemStack() : null
      if (raw && raw !== stack) {
        try { texts.push(String(raw.getEnchantments())) } catch (e5) {}
        try {
          if (DataComponents && DataComponents.ENCHANTMENTS) {
            texts.push(String(raw.get(DataComponents.ENCHANTMENTS)))
          }
        } catch (e6) {}
      }
    } catch (e7) {}
    for (var i = 0; i < texts.length; i++) {
      if (texts[i] && texts[i].indexOf(part) >= 0) return true
    }
    return false
  }

  function stackDamageable(stack) {
    if (!stack || stackEmpty(stack)) return false
    try { return Boolean(stack.isDamageableItem()) } catch (e1) {}
    try {
      var raw = (typeof stack.getItemStack === 'function') ? stack.getItemStack() : null
      if (raw) return Boolean(raw.isDamageableItem())
    } catch (e2) {}
    return false
  }

  function playerCreative(p) {
    try { return Boolean(p.isCreative()) } catch (e1) {}
    try { return Boolean(p.creative) } catch (e2) {}
    return false
  }

  // 도구 내구도 1 소모 — 실제로 소모 경로를 탔으면 true (내구 인첸트로 안 닳는 경우도 정상 소모로 본다)
  function consumeToolDurability(p, stack) {
    var targets = []
    try {
      var mainHand = p.getMainHandItem()
      if (mainHand && !stackEmpty(mainHand) && stackId(mainHand) === stackId(stack)) {
        targets.push(mainHand)
      }
    } catch (eMain) {}
    targets.push(stack)
    try {
      var raw = (typeof stack.getItemStack === 'function') ? stack.getItemStack() : null
      if (raw && raw !== stack) targets.push(raw)
    } catch (e0) {}
    var slot = null
    try {
      var ES = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
      if (ES) slot = ES.MAINHAND
    } catch (e1) { slot = null }
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i]
      if (slot) {
        try { t.hurtAndBreak(1, p, slot); return true } catch (e2) {}
      }
      try { t.hurtAndBreak(1, p); return true } catch (e3) {}
    }
    // 마지막 수단 — 손상값을 직접 올리고 실제로 올랐는지 확인한다
    var fb = targets[0]
    try {
      var dmg = Math.floor(Number(fb.getDamageValue()))
      var max = Math.floor(Number(fb.getMaxDamage()))
      if (!isNaN(dmg) && !isNaN(max) && max > 0) {
        if (dmg + 1 >= max) {
          fb.setCount(0)
          return stackEmpty(fb)
        }
        fb.setDamageValue(dmg + 1)
        return Math.floor(Number(fb.getDamageValue())) === dmg + 1
      }
    } catch (e4) {}
    return false
  }

  // 다 자란 작물이면 거두고 다시 심는다. 성공하면 { replant, dropped } 를 돌려준다.
  function harvestRipeCrop(p, block, id, heldItem) {
    var state = cropStateOf(block)
    var info = ageInfoOf(state)
    if (!info) return null
    if (info.age < info.max) return null   // 아직 덜 자랐다 — 바닐라에게 맡긴다

    var seedId = HARVEST_SEED[id] || ''
    function computeDrops(tool) {
      var list = null
      try { list = block.getDrops(p, tool || emptyStack()) } catch (e) { list = null }
      if (!list) return null
      var n = 0
      try { n = Math.floor(Number(list.size())) } catch (e2) { n = 0 }
      if (n < 1) return null
      var seedIdx = -1
      var total = 0
      for (var i = 0; i < n; i++) {
        var st = null
        try { st = list.get(i) } catch (e3) { st = null }
        if (stackEmpty(st)) continue
        var c = stackCount(st)
        if (c < 1) continue
        total = total + c
        if (seedIdx < 0 && seedId && stackId(st) === seedId) seedIdx = i
      }
      if (total < 1) return null
      return { list: list, n: n, seedIdx: seedIdx, total: total }
    }

    var drops = computeDrops(heldItem)
    if (!drops) return null   // 드롭을 못 구하면 아무것도 건드리지 않는다

    // 손에 든 도구 처리
    //   · 실크터치 — 작물 블록 자체가 드롭되는 경로를 막기 위해 빈손 드롭으로 다시 계산한다
    //   · 내구도 있는 도구 — 행운 드롭을 공짜로 얻지 않게 내구도 1을 소모한다.
    //     소모에 실패하면 행운 없는 빈손 드롭으로 다시 계산한다.
    if (heldItem && !stackEmpty(heldItem)) {
      if (stackHasEnchant(heldItem, 'silk_touch')) {
        drops = computeDrops(emptyStack())
        if (!drops) return null
      } else if (stackDamageable(heldItem) && !playerCreative(p)) {
        if (!consumeToolDurability(p, heldItem)) {
          drops = computeDrops(emptyStack())
          if (!drops) return null
        }
      }
    }
    var list = drops.list
    var n = drops.n
    var seedIdx = drops.seedIdx

    var replant = seedIdx >= 0
    var target = replant ? zeroAgeState(info) : null
    if (!target) {
      replant = false
      target = airBlockState()
    }
    if (!target) return null

    // ③ 블록 상태 먼저 바꾸고 확인한다 (확인 실패 = 드롭 없음 → 복사 없음)
    try {
      block.setBlockState(target, 3)
    } catch (e4) {
      console.warn('[Life] 작물 블록 상태를 바꾸지 못했습니다: ' + e4)
      return null
    }
    var after = freshStateOf(block)
    if (replant) {
      var afterInfo = ageInfoOf(after)
      if (!afterInfo || afterInfo.age > 0) {
        console.warn('[Life] 자동 재식재 확인 실패 — 드롭을 주지 않습니다.')
        return null
      }
    } else if (!stateIsAir(after)) {
      console.warn('[Life] 작물 블록 제거 확인 실패 — 드롭을 주지 않습니다.')
      return null
    }

    // ② 다시 심는 씨앗 1개는 드롭에서 덜어 쓴다 — 실제로 줄었는지 확인한다.
    //    차감에 실패하면 그 씨앗 스택은 아예 떨어뜨리지 않는다 (재식재 + 씨앗 전량 = 복사 방지).
    var skipSeedDrop = false
    if (replant && seedIdx >= 0) {
      var seedStack = null
      try { seedStack = list.get(seedIdx) } catch (e5) { seedStack = null }
      if (!seedStack) {
        skipSeedDrop = true
      } else {
        var seedBefore = stackCount(seedStack)
        try {
          if (seedBefore > 1) seedStack.shrink(1)
          else seedStack.setCount(0)
        } catch (e6) {}
        var seedAfter = stackEmpty(seedStack) ? 0 : stackCount(seedStack)
        if (seedAfter !== seedBefore - 1) {
          console.warn('[Life] 재식재 씨앗 차감 확인 실패 — 씨앗 드롭을 건너뜁니다.')
          skipSeedDrop = true
        }
      }
    }

    // 남은 드롭을 그 자리에 떨어뜨린다
    var dropped = 0
    for (var i = 0; i < n; i++) {
      if (skipSeedDrop && i === seedIdx) continue
      var ds = null
      try { ds = list.get(i) } catch (e7) { ds = null }
      if (stackEmpty(ds)) continue
      var dc = stackCount(ds)
      if (dc < 1) continue
      try {
        block.popItem(ds)
        dropped = dropped + dc
      } catch (e8) {
        // 떨어뜨리기 실패 시 가방으로라도 — 수확물이 조용히 사라지지 않게
        if (giveBack(p, ds)) dropped = dropped + dc
      }
    }
    return { replant: replant, dropped: dropped }
  }

  BlockEvents.rightClicked(event => safe('farming_harvest', () => {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) return null
    // 양손에 대해 이벤트가 따로 오므로 주손(MAIN_HAND)만 처리한다
    var hand = ''
    try { hand = String(event.hand) } catch (e1) { hand = '' }
    if (hand.indexOf('OFF') >= 0) return null
    var block = null
    try { block = event.block } catch (e2) { block = null }
    if (!block) return null
    var id = ''
    try { id = String(block.id) } catch (e3) { id = '' }
    if (!HARVEST_SEED[id]) return null

    var allSkills = loadSkills(p)
    var cur = allSkills ? allSkills.farming : null
    var lv = cur ? S.clampLevel(cur.level) : 1
    if (lv < HARVEST_LEVEL) return null

    var held = null
    try { held = event.item } catch (e5) { held = null }
    if (!held) held = emptyStack()

    var res = harvestRipeCrop(p, block, id, held)
    if (!res) return null

    // ④ 블록을 부순 것이 아니므로 broken 이벤트가 오지 않는다 — 여기서 숙련치·패시브를 준다 (v4.2 밸런스: 1 → 2)
    var r = addXp(p, 'farming', 2)
    farmingBonus(p, id, r)

    if (!cropSound(block, false)) playSound(p, 'minecraft:block.crop.break', 0.8, 0.9)
    if (res.replant && !cropSound(block, true)) playSound(p, 'minecraft:item.crop.plant', 0.7, 1.1)
    cropParticles(block)
    return stopInteraction(event)
  }))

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
    try { var w0 = src.player; if (isPlayerLike(w0)) return w0 } catch (e1) {}
    try { var w1 = src.getPlayer(); if (isPlayerLike(w1)) return w1 } catch (e2) {}
    try {
      var c = src.getEntity()
      if (c && isPlayerLike(c)) return c
    } catch (e3) {}
    try {
      var d = src.getDirectEntity()
      if (d && isPlayerLike(d)) return d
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
    var r = addXp(p, 'husbandry', 4)
    husbandryBonus(p, id, r)
  }))

  // ══════════════════════════════════════════════
  // 3-b) 사냥 — 적대 몬스터 처치 (축산과 겹치지 않게)
  //   · 1.21.1 의 적대 몹은 net.minecraft.world.entity.monster.Monster 를 상속한다
  //     (좀비·스켈레톤·크리퍼·거미·엔더맨·블레이즈·위더·약탈자 …)
  //   · 가축(ANIMALS)은 축산에서 처리하므로 여기서는 건너뛴다 (호글린도 가축으로 친다)
  //   · 엔더 드래곤은 Monster 가 아니라 Mob 이라 ID 로 따로 인정한다
  //   · 클래스 instanceof 가 안 되는 환경을 위해 알려진 ID 목록을 함께 본다
  // ══════════════════════════════════════════════
  var MonsterCls = null
  try { MonsterCls = Java.loadClass('net.minecraft.world.entity.monster.Monster') } catch (eMon) { MonsterCls = null }

  var HOSTILE_IDS = {
    'minecraft:zombie': 1, 'minecraft:husk': 1, 'minecraft:drowned': 1, 'minecraft:zombie_villager': 1,
    'minecraft:skeleton': 1, 'minecraft:stray': 1, 'minecraft:bogged': 1, 'minecraft:wither_skeleton': 1,
    'minecraft:creeper': 1, 'minecraft:spider': 1, 'minecraft:cave_spider': 1, 'minecraft:silverfish': 1,
    'minecraft:endermite': 1, 'minecraft:enderman': 1, 'minecraft:witch': 1, 'minecraft:slime': 1,
    'minecraft:magma_cube': 1, 'minecraft:blaze': 1, 'minecraft:ghast': 1, 'minecraft:phantom': 1,
    'minecraft:pillager': 1, 'minecraft:vindicator': 1, 'minecraft:evoker': 1, 'minecraft:ravager': 1,
    'minecraft:vex': 1, 'minecraft:illusioner': 1, 'minecraft:guardian': 1, 'minecraft:elder_guardian': 1,
    'minecraft:shulker': 1, 'minecraft:warden': 1, 'minecraft:wither': 1, 'minecraft:ender_dragon': 1,
    'minecraft:breeze': 1
  }

  function isHostile(e, id) {
    if (MonsterCls) {
      try { if (e instanceof MonsterCls) return true } catch (e1) {}
    }
    return Boolean(HOSTILE_IDS[String(id || '')])
  }

  // 처치 숙련치 — 흔한 몹 +5, 까다로운 몹 +8, 보스는 크게 (사냥 per = 5)
  function huntingXpFor(id) {
    var key = String(id || '')
    if (key === 'minecraft:ender_dragon') return 150
    if (key === 'minecraft:wither') return 80
    if (key === 'minecraft:warden') return 40
    if (key === 'minecraft:elder_guardian') return 30
    if (key === 'minecraft:ravager') return 12
    if (key === 'minecraft:evoker') return 12
    if (key === 'minecraft:blaze') return 8
    if (key === 'minecraft:enderman') return 8
    if (key === 'minecraft:witch') return 6
    if (key === 'minecraft:slime' || key === 'minecraft:magma_cube') return 4
    return 5
  }

  // 적대 몹 → 전리품 (사냥 패시브 '전리품 +1'. 아는 몹만 — 엉뚝한 아이템이 나오지 않게)
  function huntingDropFor(id) {
    var key = String(id || '')
    if (key.indexOf('zombie') >= 0 || key === 'minecraft:husk' || key === 'minecraft:drowned') return 'minecraft:rotten_flesh'
    if (key.indexOf('skeleton') >= 0 || key === 'minecraft:stray' || key === 'minecraft:bogged') return 'minecraft:bone'
    if (key === 'minecraft:creeper') return 'minecraft:gunpowder'
    if (key === 'minecraft:spider' || key === 'minecraft:cave_spider') return 'minecraft:string'
    if (key === 'minecraft:enderman') return 'minecraft:ender_pearl'
    if (key === 'minecraft:blaze') return 'minecraft:blaze_powder'
    if (key === 'minecraft:slime') return 'minecraft:slime_ball'
    if (key === 'minecraft:magma_cube') return 'minecraft:magma_cream'
    if (key === 'minecraft:ghast') return 'minecraft:ghast_tear'
    if (key === 'minecraft:phantom') return 'minecraft:phantom_membrane'
    if (key === 'minecraft:witch') return 'minecraft:redstone'
    return ''
  }

  function huntingBonus(p, mobId, res) {
    if (!res || res.saveFailed || !bonusRoll('hunting', res.level)) return
    var item = huntingDropFor(mobId)
    if (!item) return
    if (giveItem(p, item, 1)) actionBar(p, '[생활] 전리품 +1 (' + S.passiveChance(res.level) + '%)')
  }

  EntityEvents.death(event => safe('hunting_death', () => {
    var p = attackerOf(event)
    if (!p) return
    var e = event.entity
    if (!e) return
    var id = entityIdOf(e)
    if (!id) return
    if (ANIMALS[id]) return              // 가축은 축산이 맡는다
    if (!isHostile(e, id)) return
    var r = addXp(p, 'hunting', huntingXpFor(id))
    huntingBonus(p, id, r)
  }))

  function asPlayer(e) {
    if (!e || typeof e === 'boolean') return null
    if (isPlayerLike(e)) return e
    // 이벤트 래퍼처럼 .player 에 실제 플레이어 객체가 들어 있는 경우만 꺼낸다.
    // 엔티티의 .player 는 boolean(isPlayer)이라 isPlayerLike 로 걸러진다.
    try { if (isPlayerLike(e.player)) return e.player } catch (err) {}
    return null
  }

  // 같은 동작을 연타해도 1초에 한 번만 인정한다 (우유 짜기·털 깎기 도배 방지)
  var lastAction = {}
  function actionOnce(key) {
    var now = Date.now()
    if (lastAction[key] && now - lastAction[key] < 1000) return false
    lastAction[key] = now
    var n = 0
    for (var k in lastAction) n++
    if (n > 1000) {
      for (var k2 in lastAction) {
        if (now - lastAction[k2] > 60000) delete lastAction[k2]
      }
    }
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

  // 상호작용 이벤트는 '시도' 시점에 온다 — 실제로 성공했는지는 다음 틱에 확인하고 그때 숙련을 준다.
  // (염소 우유·아기 양 털깎기처럼 바닐라가 거절하는 행동에 숙련이 나가지 않게)
  var pendingActions = []
  function queueVerify(key, verifyFn) {
    for (var i = 0; i < pendingActions.length; i++) {
      if (pendingActions[i].key === key) return false
    }
    pendingActions.push({ key: key, due: Date.now() + 75, fn: verifyFn })
    return true
  }
  function processPendingActions() {
    if (pendingActions.length < 1) return
    var now = Date.now()
    for (var i = pendingActions.length - 1; i >= 0; i--) {
      if (pendingActions[i].due > now) continue
      var entry = pendingActions[i]
      pendingActions.splice(i, 1)
      safe('husbandry_verify', entry.fn)
    }
  }

  function countItemInInv(p, itemId) {
    var snap = invSnap(p)
    var total = 0
    for (var i = 0; i < snap.length; i++) {
      if (snap[i].id === itemId) total += snap[i].count
    }
    return total
  }

  function entityBaby(e) {
    try { return Boolean(e.isBaby()) } catch (err) { return false }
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
      var uid = uuidStr(p) || playerName(p)

      if (held === 'minecraft:shears' && tid === 'minecraft:sheep') {
        if (entityBaby(target)) return   // 아기 양은 털을 깎을 수 없다
        var sheared = false
        try { sheared = Boolean(target.isSheared()) } catch (e4) {}
        if (sheared) return
        if (!actionOnce('shear|' + uid)) return
        queueVerify('shear|' + uid, () => {
          var nowSheared = false
          try { nowSheared = Boolean(target.isSheared()) } catch (e5) {}
          if (!nowSheared || entityBaby(target)) return   // 실제로 깎였을 때만
          var rs = addXp(p, 'husbandry', 2)
          husbandryBonus(p, 'minecraft:sheep', rs)
        })
        return
      }
      // 우유 — 바닐라에서 실제로 짤 수 있는 소·버섯소만 (염소는 우유를 짤 수 없다)
      if (held === 'minecraft:bucket' && (tid === 'minecraft:cow' || tid === 'minecraft:mooshroom')) {
        if (entityBaby(target)) return
        if (!actionOnce('milk|' + uid)) return
        var bucketsBefore = countItemInInv(p, 'minecraft:bucket')
        var milkBefore = countItemInInv(p, 'minecraft:milk_bucket')
        queueVerify('milk|' + uid, () => {
          // 빈 양동이가 줄었거나 우유 양동이가 늘었을 때만 성공으로 본다
          // (크리에이티브는 양동이가 소모되지 않으므로 예외)
          var ok = playerCreative(p)
            || countItemInInv(p, 'minecraft:milk_bucket') > milkBefore
            || countItemInInv(p, 'minecraft:bucket') < bucketsBefore
          if (!ok) return
          addXp(p, 'husbandry', 1)
        })
      }
    })

  // 번식 성공
  onNative('net.neoforged.neoforge.event.entity.living.BabyEntitySpawnEvent',
    'husbandry_breed', event => {
      var p = null
      try { p = event.getCausedByPlayer() } catch (e) {}
      p = asPlayer(p)
      if (!p) return
      addXp(p, 'husbandry', 5)
    })

  // ══════════════════════════════════════════════
  // 4) 낚시
  // ══════════════════════════════════════════════
  onNative('net.neoforged.neoforge.event.entity.player.ItemFishedEvent', 'fishing', event => {
    var p = null
    try { p = event.getEntity() } catch (e) {}
    p = asPlayer(p)
    if (!p) return
    var r = addXp(p, 'fishing', 8)
    fishingBonus(p, r)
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
      var r = addXp(p, 'cooking', 4)
      var outId = ''
      try { outId = String(out.id) } catch (ec) { outId = '' }
      cookingBonus(p, outId, r)
    }))
  } catch (e) {
    console.error('[Life] ItemEvents.crafted 를 쓸 수 없어 요리 숙련이 꺼졌습니다: ' + e)
  }

  // ══════════════════════════════════════════════
  // 5-b) 요리 해금 특전 — 먹을 때 포만감 보너스
  //   · 요리 10단계 티어마다 허기 +1 · 포화도 +1 (Lv.10 +1 … Lv.50 +5)
  //   · 바닐라 FoodData.eat(허기, 포화계수) 를 그대로 쓴다 — 허기 상한 20 과
  //     '포화도 ≤ 허기' 규칙을 바닐라가 지켜 준다. eat(1, 0.5) = 허기 +1 · 포화도 +1.
  //   · 이미 배부르면(허기 20) 더하지 않는다 — 어차피 바닐라가 먹지 못한다
  //   · KubeJS 2101.7.2 의 ItemEvents.foodEaten (FoodEatenKubeEvent: entity · item)
  // ══════════════════════════════════════════════
  function foodDataOf(p) {
    if (!p) return null
    try { var fd = p.getFoodData(); if (fd) return fd } catch (e1) {}
    try { var fd2 = p.foodData; if (fd2) return fd2 } catch (e2) {}
    return null
  }

  function cookingLevelOf(p) {
    var skills = loadSkills(p)
    if (!skills) return 0
    var cur = skills.cooking
    return cur ? S.clampLevel(cur.level) : 1
  }

  // 티어만큼 허기·포화도를 더한다. 더한 허기 양을 돌려준다 (0 = 변화 없음)
  function applyCookingSatiety(p, amount) {
    var add = Math.floor(Number(amount) || 0)
    if (!p || add <= 0) return 0
    var fd = foodDataOf(p)
    if (!fd) return 0
    var before = 0
    try { before = Math.floor(Number(fd.getFoodLevel()) || 0) } catch (e0) { return 0 }
    if (before >= 20) return 0
    try {
      // eat(허기, 포화계수) — 포화도는 허기 × 계수 × 2 만큼 오른다 (0.5 → 허기와 같게)
      fd.eat(add, 0.5)
      var after = Math.floor(Number(fd.getFoodLevel()) || 0)
      if (after > 20) after = 20
      var gained = after - before
      return gained > 0 ? gained : 0
    } catch (e1) {}
    // eat 이 없는 구현을 위한 대체 경로 — 허기 상한 20 · 포화도 ≤ 허기
    try {
      var cur = Math.floor(Number(fd.getFoodLevel()) || 0)
      var next = cur + add
      if (next > 20) next = 20
      fd.setFoodLevel(next)
      try {
        var sat = Number(fd.getSaturationLevel()) || 0
        var satNext = sat + add
        if (satNext > next) satNext = next
        fd.setSaturation(satNext)
      } catch (e3) {}
      return next - cur
    } catch (e2) {}
    return 0
  }

  function onFoodEaten(event) {
    var p = asPlayer(evEntity(event))
    if (!p) return
    var lv = cookingLevelOf(p)
    var add = S.cookingSatiety(lv)
    if (add <= 0) return
    var gained = applyCookingSatiety(p, add)
    if (gained > 0) actionBar(p, '[요리] 포만감 +' + add + ' (요리 ' + lv + '단계)')
  }

  var cookingEatenHooked = false
  try {
    ItemEvents.foodEaten(event => safe('cooking_eaten', () => onFoodEaten(event)))
    cookingEatenHooked = true
  } catch (eEaten) {
    console.error('[Life] ItemEvents.foodEaten 을 쓸 수 없어 요리 포만감 특전을 네이티브 이벤트로 대체합니다: ' + eEaten)
  }
  if (!cookingEatenHooked) {
    // 아주 예전 KubeJS 처럼 ItemEvents.foodEaten 이 없을 때만 NeoForge 이벤트로 대신한다
    onNative('net.neoforged.neoforge.event.entity.living.LivingEntityUseItemEvent$Finish',
      'cooking_eaten_native', event => {
        var stack = null
        try { stack = event.getItem() } catch (e1) {}
        if (!stack || stackEmpty(stack) || !stackIsFood(stack)) return
        onFoodEaten(event)
      })
  }

  // ══════════════════════════════════════════════
  // 6) 건축 — 건축 블록 설치
  //   · 판자·계단·반블록·울타리·문·트랩도어·양털·테라코타·벽돌·유리 등 (태그 + 이름 접미사)
  //   · 같은 플레이어가 같은 좌표에 10분 안에 다시 설치하면 숙련을 주지 않는다 (설치→파괴 반복 방지)
  //   · 직접 설치한 원목은 설치 기록(placed_track)에 남아 벌목 숙련·찹트리에서 빠진다
  // ══════════════════════════════════════════════
  var BUILD_AWARD = {}
  var BUILD_AWARD_MAX = 20000
  var BUILD_AWARD_MS = 10 * 60 * 1000
  var BUILD_TAGS = ['minecraft:planks', 'minecraft:stairs', 'minecraft:slabs', 'minecraft:walls',
    'minecraft:fences', 'minecraft:fence_gates', 'minecraft:doors', 'minecraft:trapdoors',
    'minecraft:wool', 'minecraft:terracotta', 'minecraft:stone_bricks', 'minecraft:signs',
    'minecraft:buttons', 'minecraft:pressure_plates', 'minecraft:logs']

  function isBuildingBlock(block, id) {
    var key = String(id || '')
    if (!key) return false
    if (block) {
      for (var i = 0; i < BUILD_TAGS.length; i++) {
        try {
          if (typeof block.hasTag === 'function' && block.hasTag(BUILD_TAGS[i])) return true
        } catch (e) {}
      }
    }
    var suf = ['_planks', '_slab', '_stairs', '_wall', '_fence', '_fence_gate', '_door', '_trapdoor',
      '_sign', '_button', '_pressure_plate', '_bricks', '_glass', '_glass_pane', '_terracotta', '_wool',
      '_carpet', '_concrete', '_pillar', '_beam', '_post']
    for (var j = 0; j < suf.length; j++) {
      var s = suf[j]
      if (key.length > s.length && key.substring(key.length - s.length) === s) return true
    }
    if (key === 'minecraft:glass' || key === 'minecraft:bricks' || key === 'minecraft:stone' ||
        key === 'minecraft:cobblestone' || key === 'minecraft:stone_bricks' || key === 'minecraft:quartz_block' ||
        key === 'minecraft:prismarine' || key === 'minecraft:bookshelf') return true
    return false
  }

  function buildingBonus(p, blockId, res) {
    if (!res || res.saveFailed || !bonusRoll('building', res.level)) return
    if (!blockId) return
    if (giveItem(p, blockId, 1)) actionBar(p, '[생활] 건축 자재 +1 (' + S.passiveChance(res.level) + '%)')
  }

  try {
    BlockEvents.placed(event => safe('building_place', () => {
      var p = playerFromEvent(event)
      if (!p) return
      var block = null
      try { block = event.block } catch (e0) { block = null }
      if (!block) return
      var id = ''
      try { id = String(block.id) } catch (e1) { id = '' }
      if (!id || !isBuildingBlock(block, id)) return
      var bx = blockCoord(block, 'x')
      var by = blockCoord(block, 'y')
      var bz = blockCoord(block, 'z')
      if (bx === null || by === null || bz === null) return
      var key = (uuidStr(p) || playerName(p)) + '|' + blockDimId(block) + '|' + bx + '|' + by + '|' + bz
      var now = Date.now()
      var prev = BUILD_AWARD[key]
      if (prev && now - prev < BUILD_AWARD_MS) return   // 같은 자리 반복 설치 — 숙련 없음
      if (!prev) {
        var cnt = 0
        for (var k in BUILD_AWARD) cnt++
        if (cnt > BUILD_AWARD_MAX) {
          for (var k2 in BUILD_AWARD) {
            if (now - BUILD_AWARD[k2] > BUILD_AWARD_MS) delete BUILD_AWARD[k2]
          }
          if (cnt > BUILD_AWARD_MAX * 1.2) {
            var cut = 0
            for (var k3 in BUILD_AWARD) {
              delete BUILD_AWARD[k3]
              cut++
              if (cut > 10000) break
            }
          }
        }
      }
      BUILD_AWARD[key] = now
      var r = addXp(p, 'building', 1)
      buildingBonus(p, id, r)
    }))
  } catch (eBP) {
    console.error('[Life] BlockEvents.placed 를 쓸 수 없어 건축 숙련이 꺼졌습니다: ' + eBP)
  }

  // ══════════════════════════════════════════════
  // 7) 탐험 — 이동 거리 (32블록마다 +1 · v4.2 밸런스: 16 → 32, 걷기로 너무 빨리 오르던 것 완화)
  //   · 서버 틱에서 1초마다 온라인 플레이어의 이동 거리를 잰다
  //   · 한 번에 128블록 넘게 이동(텔레포트)했거나 차원이 바뀌면 거리를 초기화한다
  //   · 레벨마다 이동 속도 +0.5% — applyExplorationSpeed 가 Attributes.MOVEMENT_SPEED 를 맞춘다
  // ══════════════════════════════════════════════
  var EXPLORE_STEP_BLOCKS = 32
  var EXPLORE_MAX_JUMP = 128
  var exploreTrack = {}

  function explorationBonus(p, res) {
    if (!res || res.saveFailed || !bonusRoll('exploration', res.level)) return
    addXp(p, 'exploration', 2)
    actionBar(p, '[생활] 추가 숙련 +2 (' + S.passiveChance(res.level) + '%)')
  }

  function explorePosOf(p) {
    var x = 0
    var y = 0
    var z = 0
    try {
      x = Number(p.getX())
      y = Number(p.getY())
      z = Number(p.getZ())
    } catch (e) { return null }
    if (isNaN(x) || isNaN(y) || isNaN(z)) return null
    return { x: x, y: y, z: z, dim: dimOf(p) }
  }

  function exploreTick(server) {
    var online = onlinePlayers(server)
    for (var i = 0; i < online.length; i++) {
      var p = online[i]
      var key = attrCacheKey(p)
      if (!key) continue
      var cur = explorePosOf(p)
      if (!cur) continue
      var prev = exploreTrack[key]
      var sameDim = Boolean(prev && prev.dim === cur.dim)
      var st = { x: cur.x, y: cur.y, z: cur.z, dim: cur.dim, dist: sameDim ? (prev.dist || 0) : 0 }
      exploreTrack[key] = st
      if (!sameDim) continue
      var dx = cur.x - prev.x
      var dy = cur.y - prev.y
      var dz = cur.z - prev.z
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (!(d > 0.5) || d > EXPLORE_MAX_JUMP) { st.dist = 0; continue }
      var spectator = false
      try { spectator = Boolean(p.isSpectator()) } catch (eSp) { spectator = false }
      if (spectator) { st.dist = 0; continue }
      st.dist = (st.dist || 0) + d
      var steps = 0
      while (st.dist >= EXPLORE_STEP_BLOCKS && steps < 12) {
        st.dist = st.dist - EXPLORE_STEP_BLOCKS
        steps = steps + 1
        var r = addXp(p, 'exploration', 1)
        explorationBonus(p, r)
      }
    }
  }

  // ══════════════════════════════════════════════
  // 위치 공유 — 파티(FTB 팀)가 아니어도 켠 사람끼리 좌표가 보인다
  //   /위치            켜기/끄기
  //   /위치 켜기 · 끄기 · 목록
  //   20틱(1초)마다 켠 사람이 2명 이상이면 life:pos 로 좌표를 나눠 준다
  // ══════════════════════════════════════════════
  var SHARE_KEY = 'life_pos_share'
  var shareCache = null   // { byUuid: {uuid: 이름}, legacy: {소문자이름: 이름} }

  // 저장 형식: "uuid|이름" 줄 목록.
  // 옛 형식(닉네임만 있는 줄)은 legacy 로 따로 둔다 — 닉네임을 물려받은 다른 계정이
  // 위치 공유를 자동으로 상속받지 않도록, 본인이 /위치 켜기 를 다시 눌러야 UUID 로 옮겨진다.
  function loadSharers(server) {
    if (shareCache) return shareCache
    var out = { byUuid: {}, legacy: {} }
    try {
      var text = nbtStr(server.persistentData, SHARE_KEY)
      var lines = String(text).split('\n')
      for (var i = 0; i < lines.length; i++) {
        var line = String(lines[i]).trim()
        if (!line) continue
        var bar = line.indexOf('|')
        if (bar > 0) {
          var uuid = line.substring(0, bar).trim()
          var name = line.substring(bar + 1).trim()
          if (uuid && name) out.byUuid[uuid] = name
        } else {
          out.legacy[line.toLowerCase()] = line
        }
      }
      shareCache = out // 성공했을 때만 기억한다 ( 초기 틱에 persistentData 가 없을 수 있음 )
    } catch (e) {
      return out
    }
    return out
  }

  function saveSharers(server, sharers) {
    var lines = []
    for (var uuid in sharers.byUuid) lines.push(uuid + '|' + sharers.byUuid[uuid])
    for (var k in sharers.legacy) lines.push(sharers.legacy[k])
    try { server.persistentData.putString(SHARE_KEY, lines.join('\n')) } catch (e) {}
    return lines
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

  // 관전 모드·투명 상태인 플레이어는 위치 공유에서도 좌표를 보내지 않는다 (2026-12-29)
  function isHiddenSharer(p) {
    var hidden = false
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e0) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e1) { }
    return hidden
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
      var uuid = uuidStr(p)
      if (isHiddenSharer(p)) continue
      if (uuid && sharers.byUuid[uuid]) {
        // 닉네임이 바뀌었으면 표시 이름만 최신으로 (설정 자체는 UUID 로 유지)
        if (sharers.byUuid[uuid] !== playerName(p)) sharers.byUuid[uuid] = playerName(p)
        active.push(p)
      }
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
    processPendingActions()   // 털깎기·우유 성공 확인 (다음 틱)
    if (shareTicks % 100 === 0) safe('placed_flush', () => flushPlaced())
    if (shareTicks % 20 !== 0) return
    safe('share_tick', () => {
      var server = null
      try { server = event.server } catch (e) {}
      if (!server) return
      shareTick(server)
      safe('explore_tick', () => exploreTick(server))
    })
  })

  // ══════════════════════════════════════════════
  // 화면으로 보내기
  // ══════════════════════════════════════════════
  function sendLife(p, msg) {
    safe('rebalance_migrate', () => migrateRebalance(p))
    var skills = loadSkills(p)
    if (!skills) {
      tell(p, Text.red('[생활] 숙련치를 읽지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      return
    }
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
    if (!event.player || !packetOk(event.player, 'request_open', 300)) return
    sendLife(event.player, '')
  }))

  // 인벤토리 위 프로필 바가 "생활 합계 Lv" 를 보여 줄 때 쓰는 가벼운 요청
  NetworkEvents.dataReceived('life:bar', event => safe('bar', () => {
    var p = event.player
    if (!p || !packetOk(p, 'bar', 1000)) return
    var skills = loadSkills(p)
    if (!skills) return   // 0 으로 덮지 않는다 — 클라이언트는 마지막 값을 유지한다
    p.sendData('life:bar_info', {
      total: S.stageSum(skills),
      levelsText: S.skillsToText(skills),
      money: moneyOf(p)
    })
  }))

  // 인벤토리 장신구 패널에서 칸을 눌렀을 때
  NetworkEvents.dataReceived('life:curio_click', event => safe('curio_click', () => {
    var p = event.player
    if (!p || !packetOk(p, 'curio_click', 150)) return
    var type = nbtStr(event.data, 'type')
    if (!type || type.length > 64 || !/^[a-z0-9_:\-]+$/.test(type)) return
    curioClick(p, type, nbtNum(event.data, 'index', -1))
  }))

  // ══════════════════════════════════════════════
  // 인벤토리 정렬 (life:sort_inv) — 메인 인벤토리(9~35)만, 핫바·갖옷·보조손은 건드리지 않는다.
  //   같은 아이템+컴포넌트는 먼저 합치고, 모드에 따라 재배열한다.
  //   v6.2 — 기본정렬(default) · 등급순(grade) · 레벨순(level) 추가 (2027-01-01 · 17번 인벤토리 장비 등급·레벨순 원클릭 정렬)
  //     · 등급순 : 실제 장비 등급(fsys_grade) 내림차순 → 강화(+N · fsys_enh) 내림차순 → 장비 종류 → 필요 레벨 내림차순 → 일반 아이템
  //     · 레벨순 : 실제 필요 레벨(Lv.N) 내림차순 → 등급 → 강화 → 장비 종류 → 일반 아이템
  //     · 기본정렬: 종류(아이템 ID) 오름차순 → 이름 → 수량 많은 순(기존 종류순에 이름·수량 보정만 더한 기본 정렬)
  //     · 값은 실제 데이터만 읽는다: ForgeCore.stateOf(등급·강화) · ForgeShared.categoryOf/itemKindOf(장비 분류) ·
  //       RpgJob/RpgGearStats/RpgWeapon 필요 레벨 표. 표에 없는 장비의 레벨은 지어내지 않고 -1(미지)로 둔다.
  //   merge 모드는 합치기만 하고 순서는 첫 등장 순서를 유지한다.
  //   쓰기 전 백업 사본을 뜨고, 총 개수가 어긋나면 롤백한다.
  // ══════════════════════════════════════════════
  var ItemStackCls = null
  try { ItemStackCls = Java.loadClass('net.minecraft.world.item.ItemStack') } catch (eIS) { ItemStackCls = null }

  // ── 정렬용 장비 메타 읽기 (실제 데이터만) ──────────────────────
  var SORT_GRADE_IDS = ['normal', 'uncommon', 'rare', 'epic', 'unique', 'legendary', 'mythic']

  function sortGlobal(name) {
    try {
      if (typeof global === 'undefined' || !global) return null
      var v = global[name]
      return v ? v : null
    } catch (e) {}
    return null
  }

  function sortCompText(st) {
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e0) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e1) { s = '' }
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e2) {}
    }
    return s
  }

  function sortNumInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return null
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ } else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function sortStrInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '"') break
      out += ch
      j++
    }
    return out
  }

  // 등급 id 정규화 — ForgeShared.gradeIdOf 가 있으면 그걸 쓰고, 없으면 알려진 7단계 id 만 받는다.
  function sortGradeId(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim().toLowerCase()
    if (!s) return 'unidentified'
    var FS = sortGlobal('ForgeShared')
    if (FS && typeof FS.gradeIdOf === 'function') {
      try { return String(FS.gradeIdOf(raw) || 'unidentified') } catch (e) {}
    }
    for (var i = 0; i < SORT_GRADE_IDS.length; i++) {
      if (SORT_GRADE_IDS[i] === s) return s
    }
    return 'unidentified'
  }

  // 등급 순위 0~7 (unidentified=0 · normal=1 … mythic=7) — ForgeShared.gradeIndex 와 같은 값
  function sortGradeRank(gradeId) {
    var FS = sortGlobal('ForgeShared')
    if (FS && typeof FS.gradeIndex === 'function') {
      try {
        var n = Number(FS.gradeIndex(gradeId))
        if (isFinite(n) && n >= 0) return Math.floor(n)
      } catch (e) {}
    }
    for (var i = 0; i < SORT_GRADE_IDS.length; i++) {
      if (SORT_GRADE_IDS[i] === gradeId) return i + 1
    }
    return 0
  }

  // 장비 상태(등급·강화) — ForgeCore.stateOf 우선, 실패하면 컴포넌트 문자열에서 직접 읽는다
  function sortGearState(st) {
    var gradeRaw = ''
    var enh = 0
    var read = false
    try {
      var FC = sortGlobal('ForgeCore')
      if (FC && typeof FC.stateOf === 'function') {
        var si = FC.stateOf(st)
        if (si) { gradeRaw = String(si.grade || ''); enh = Number(si.enh) || 0; read = true }
      }
    } catch (eFC) { read = false }
    if (!read) {
      var txt = sortCompText(st)
      var n = sortNumInText(txt, 'fsys_enh')
      if (n !== null) enh = n
      gradeRaw = sortStrInText(txt, 'fsys_grade')
    }
    var gid = sortGradeId(gradeRaw)
    return { gradeId: gid, grade: sortGradeRank(gid), enh: Math.max(0, Math.floor(enh || 0)) }
  }

  // 장비 분류 — ForgeShared.categoryOf (weapon/armor/tool/''). 없으면 장비 아님으로 본다.
  function sortCategoryOf(itemId) {
    var FS = sortGlobal('ForgeShared')
    if (FS && typeof FS.categoryOf === 'function') {
      try { return String(FS.categoryOf(itemId) || '') } catch (e) {}
    }
    return ''
  }

  // 장비 종류 순위 — 무기(0~) → 방어구(10~) → 도구(20~) → 기타(90)
  //   무기: 검 · 활 · 석궁 · 삼지창 · 철퇴 · 기타 / 방어구: 투구 · 갑옷 · 바지 · 신발 · 방패 · 겉날개
  //   도구: 곡괭이 · 도끼 · 삽 · 괭이 · 낚싯대 · 가위 · 기타
  function sortGearKindRank(itemId, cat) {
    var kind = ''
    var FS = sortGlobal('ForgeShared')
    if (FS && typeof FS.itemKindOf === 'function') {
      try { kind = String(FS.itemKindOf(itemId) || '') } catch (e) {}
    }
    var base = 90
    var kr = 9
    if (cat === 'weapon') {
      base = 0
      if (kind === 'sword') kr = 0
      else if (kind === 'bow') kr = 1
      else if (kind === 'crossbow') kr = 2
      else if (kind === 'trident') kr = 3
      else if (kind === 'mace') kr = 4
      else kr = 5
    } else if (cat === 'armor') {
      base = 10
      if (kind === 'helmet') kr = 0
      else if (kind === 'chestplate') kr = 1
      else if (kind === 'leggings') kr = 2
      else if (kind === 'boots') kr = 3
      else if (kind === 'shield') kr = 4
      else if (kind === 'elytra') kr = 5
      else kr = 6
    } else if (cat === 'tool') {
      base = 20
      if (kind === 'pickaxe') kr = 0
      else if (kind === 'axe') kr = 1
      else if (kind === 'shovel') kr = 2
      else if (kind === 'hoe') kr = 3
      else if (kind === 'fishing_rod') kr = 4
      else if (kind === 'shears') kr = 5
      else kr = 6
    }
    return base + kr
  }

  // 실제 필요 레벨 — 표에 있을 때만 값, 없으면 -1 (지어내지 않는다)
  //   직업 방어구(Lv.5/10/15/20 · RpgJob.gearReqLevelOf) → 바닐라·공용 방어구(RpgGearStats.rrpgTableArmorReqLevelOf)
  //   → 바닐라 무기(RpgGearStats.vanillaWeaponReqLevelOf) → 직업·모드·커스텀 무기(RpgWeapon.REQ_LEVEL)
  function sortReqLevelOf(itemId) {
    var J = sortGlobal('RpgJob')
    var W = sortGlobal('RpgWeapon')
    var GS = sortGlobal('RpgGearStats')
    var n = 0
    if (J && typeof J.gearReqLevelOf === 'function') {
      try { n = Number(J.gearReqLevelOf(itemId)); if (isFinite(n) && n > 0) return Math.floor(n) } catch (e1) {}
    }
    if (GS && typeof GS.rrpgTableArmorReqLevelOf === 'function') {
      try { n = Number(GS.rrpgTableArmorReqLevelOf(itemId)); if (isFinite(n) && n > 0) return Math.floor(n) } catch (e2) {}
    }
    if (GS && typeof GS.vanillaWeaponReqLevelOf === 'function') {
      try { n = Number(GS.vanillaWeaponReqLevelOf(itemId)); if (isFinite(n) && n > 0) return Math.floor(n) } catch (e3) {}
    }
    if (W) {
      try {
        if (W.REQ_LEVEL && W.REQ_LEVEL[itemId] !== undefined) {
          var rv = Number(W.REQ_LEVEL[itemId])
          if (isFinite(rv) && rv >= 0) return Math.floor(rv)
        }
      } catch (e4) {}
      try {
        if (typeof W.reqLevelOf === 'function') {
          var wl = Number(W.reqLevelOf(itemId))
          if (isFinite(wl) && wl > 1) return Math.floor(wl)
        }
      } catch (e5) {}
    }
    return -1
  }

  function sortMetaOf(tmpl, id) {
    var cat = sortCategoryOf(id)
    var gs = sortGearState(tmpl)
    var isGear = cat !== '' || gs.grade > 0 || gs.enh > 0
    return {
      isGear: isGear,
      grade: gs.grade,
      enh: gs.enh,
      gearRank: isGear ? sortGearKindRank(id, cat) : 90,
      req: isGear ? sortReqLevelOf(id) : -1
    }
  }

  function sameStack(a, b) {
    if (!a || !b) return false
    try {
      if (ItemStackCls && typeof ItemStackCls.isSameItemSameComponents === 'function') {
        return Boolean(ItemStackCls.isSameItemSameComponents(a, b))
      }
    } catch (e) {}
    // 폴백 — 아이디만 같으면 같은 것으로 본다 (컴포넌트 다른 장비는 개수 1이라 합쳐도 손해가 없다)
    return stackId(a) === stackId(b) && stackCount(a) > 0
  }

  function stackName(st) {
    try { return String(st.getHoverName().getString()) } catch (e) {}
    return stackId(st)
  }

  function stackMax(st) {
    var m = 64
    try { m = Math.floor(Number(st.getMaxStackSize())) } catch (e) {}
    if (!(m >= 1)) m = 64
    return m
  }

  function sortInventory(p, mode) {
    var inv = invOf(p)
    if (!inv) return false
    var FIRST = 9
    var LAST = 35
    // 백업 + 수집
    var backup = []
    var groups = []   // { template, total, name, id, order }
    var totalBefore = 0
    var i
    for (i = FIRST; i <= LAST; i++) {
      var st = invStack(inv, i)
      if (stackEmpty(st)) { backup.push(null); continue }
      var copy = null
      try { copy = st.copy() } catch (eC) { copy = null }
      if (!copy) return false   // 되돌릴 수 없으면 시작하지 않는다
      backup.push(copy)
      totalBefore += stackCount(st)
      var found = null
      for (var gi = 0; gi < groups.length; gi++) {
        if (sameStack(groups[gi].template, st)) { found = groups[gi]; break }
      }
      if (found) {
        found.total += stackCount(st)
      } else {
        var tmpl = null
        try { tmpl = st.copy() } catch (eT) { tmpl = null }
        if (!tmpl) return false
        var gid = stackId(st)
        var meta = null
        if (mode === 'grade' || mode === 'level') meta = sortMetaOf(tmpl, gid)
        if (!meta) meta = { isGear: false, grade: 0, enh: 0, gearRank: 90, req: -1 }
        groups.push({ template: tmpl, total: stackCount(st), name: stackName(st), id: gid, order: groups.length,
          isGear: meta.isGear, grade: meta.grade, enh: meta.enh, gearRank: meta.gearRank, req: meta.req })
      }
    }
    if (groups.length === 0) return true
    // 정렬
    if (mode === 'name') {
      groups.sort(function (a, b) {
        if (a.name !== b.name) return a.name < b.name ? -1 : 1
        return a.order - b.order
      })
    } else if (mode === 'count') {
      groups.sort(function (a, b) {
        if (a.total !== b.total) return b.total - a.total
        return a.order - b.order
      })
    } else if (mode === 'type') {
      groups.sort(function (a, b) {
        if (a.id !== b.id) return a.id < b.id ? -1 : 1
        return a.order - b.order
      })
    } else if (mode === 'default') {
      // 기본정렬 — 종류(아이템 ID) → 이름 → 수량 많은 순
      groups.sort(function (a, b) {
        if (a.id !== b.id) return a.id < b.id ? -1 : 1
        if (a.name !== b.name) return a.name < b.name ? -1 : 1
        if (a.total !== b.total) return b.total - a.total
        return a.order - b.order
      })
    } else if (mode === 'grade' || mode === 'level') {
      // 등급순 / 레벨순 — 장비가 모두 먼저, 일반 아이템은 종류 → 수량 → 이름
      //   등급순: 등급 내림차순 → 강화 내림차순 → 장비 종류 → 필요 레벨 내림차순
      //   레벨순: 필요 레벨 내림차순 → 등급 내림차순 → 강화 내림차순 → 장비 종류
      groups.sort(function (a, b) {
        if (a.isGear !== b.isGear) return a.isGear ? -1 : 1
        if (!a.isGear) {
          if (a.id !== b.id) return a.id < b.id ? -1 : 1
          if (a.total !== b.total) return b.total - a.total
          if (a.name !== b.name) return a.name < b.name ? -1 : 1
          return a.order - b.order
        }
        if (mode === 'grade') {
          if (a.grade !== b.grade) return b.grade - a.grade
          if (a.enh !== b.enh) return b.enh - a.enh
          if (a.gearRank !== b.gearRank) return a.gearRank - b.gearRank
          if (a.req !== b.req) return b.req - a.req
        } else {
          if (a.req !== b.req) return b.req - a.req
          if (a.grade !== b.grade) return b.grade - a.grade
          if (a.enh !== b.enh) return b.enh - a.enh
          if (a.gearRank !== b.gearRank) return a.gearRank - b.gearRank
        }
        if (a.name !== b.name) return a.name < b.name ? -1 : 1
        if (a.id !== b.id) return a.id < b.id ? -1 : 1
        return a.order - b.order
      })
    }
    // 스택으로 펼치기
    var out = []
    var totalAfter = 0
    for (var oi = 0; oi < groups.length; oi++) {
      var g = groups[oi]
      var max = stackMax(g.template)
      var remain = g.total
      while (remain > 0) {
        var n = Math.min(max, remain)
        var piece = null
        try { piece = g.template.copy(); piece.setCount(n) } catch (eP) { piece = null }
        if (!piece) return false
        out.push(piece)
        totalAfter += n
        remain -= n
      }
    }
    if (totalAfter !== totalBefore || out.length > (LAST - FIRST + 1)) return false
    // 쓰기 (빈 칸은 EMPTY, null 금지)
    var empty = emptyStack()
    try {
      for (i = FIRST; i <= LAST; i++) {
        var idx = i - FIRST
        inv.setItem(i, idx < out.length ? out[idx] : empty)
      }
      if (typeof inv.setChanged === 'function') inv.setChanged()
    } catch (eW) {
      console.error('[Life] 인벤토리 정렬 쓰기 실패, 롤백: ' + eW)
      try {
        for (i = FIRST; i <= LAST; i++) {
          inv.setItem(i, backup[i - FIRST] ? backup[i - FIRST] : empty)
        }
        if (typeof inv.setChanged === 'function') inv.setChanged()
      } catch (eR) {
        console.error('[Life] 인벤토리 정렬 롤백 실패: ' + eR)
      }
      return false
    }
    // 화면 동기화
    try { if (p.containerMenu) p.containerMenu.broadcastChanges() } catch (eB) {}
    try { if (p.inventoryMenu) p.inventoryMenu.broadcastChanges() } catch (eB2) {}
    return true
  }

  NetworkEvents.dataReceived('life:sort_inv', event => safe('sort_inv', () => {
    var p = event.player
    if (!p || !packetOk(p, 'sort_inv', 300)) return
    var mode = nbtStr(event.data, 'mode')
    if (mode !== 'name' && mode !== 'count' && mode !== 'type' && mode !== 'merge' &&
        mode !== 'default' && mode !== 'grade' && mode !== 'level') return
    if (!sortInventory(p, mode)) {
      tell(p, Text.red('[정렬] 인벤토리를 정리하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    }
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
    if (!skills) {
      tell(p, Text.red('[생활] 숙련치를 읽지 못해 설정을 중단했습니다.'))
      return
    }
    var lv = S.clampLevel(level)
    skills[skillId] = { level: lv, xp: 0 }
    if (!saveSkills(p, skills)) {
      tell(p, Text.red('[생활] 숙련치 저장에 실패했습니다.'))
      return
    }
    if (skillId === 'mining') applyMiningSpeed(p, lv, false)
    if (skillId === 'hunting') applyHuntingHealth(p, lv, false)
    if (skillId === 'exploration') applyExplorationSpeed(p, lv, false)
    sendLife(p, S.skillById(skillId).name + ' ' + lv + '단계 ' + S.levelName(lv) + '(으)로 설정했습니다.')
  }

  function resetSkills(p, skillId) {
    var skills = null
    if (skillId) {
      skills = loadSkills(p)
      if (!skills) {
        tell(p, Text.red('[생활] 숙련치를 읽지 못해 초기화를 중단했습니다.'))
        return
      }
      skills[skillId] = { level: 1, xp: 0 }
    } else {
      skills = S.emptySkills()
    }
    if (!saveSkills(p, skills)) {
      tell(p, Text.red('[생활] 숙련치 저장에 실패했습니다.'))
      return
    }
    // 채광·사냥을 초기화했으면 특전도 0 으로 (다른 스킬만 초기화하면 그 값 그대로)
    refreshAttrPerks(p, false)
    sendLife(p, skillId ? (S.skillById(skillId).name + ' 숙련을 초기화했습니다.') : '모든 생활 숙련을 초기화했습니다.')
  }

  function infoLines(p) {
    var skills = loadSkills(p)
    if (!skills) return ['생활 숙련을 읽지 못했습니다.']
    var lines = []
    lines.push('생활 숙련 — 단계 합 ' + S.stageSum(skills) + ' / ' + (S.SKILLS.length * MAX_LEVEL) +
      ' · 상점 판매 보너스 +' + S.sellBonusPct(skills) + '% (총합 레벨 10당 +1%)')
    for (var i = 0; i < S.SKILLS.length; i++) {
      var sk = S.SKILLS[i]
      var cur = skills[sk.id] || { level: 1, xp: 0 }
      var need = cur.level >= MAX_LEVEL ? 0 : S.needFor(sk.id, cur.level)
      var line = '  ' + sk.name + ': ' + cur.level + '단계 ' + S.levelName(cur.level) +
        ' · 숙련치 ' + S.fmt(cur.xp) + (need > 0 ? (' / ' + S.fmt(need)) : ' (최고 단계)') +
        ' · 보너스 ' + S.passiveChance(cur.level) + '%'
      lines.push(line)
    }
    return lines
  }

  // Rhino: try 블록 안에서 선언한 함수는 호이스팅되지 않으므로 밖에 var 함수로 둔다
  var registerAdmin = function (C) {
    var node = C.literal('생활관리')
    var StringArgumentType = null
    var IntegerArgumentType = null
    // Brigadier 인자 클래스는 com.mojang.brigadier.arguments 쪽에 있다
    // (net.minecraft.commands.arguments.StringArgumentType·IntegerArgumentType 은 없는 클래스)
    try { StringArgumentType = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType') } catch (e1) {}
    try { IntegerArgumentType = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (e2) {}

    node = node.executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      if (!isOp(p)) { tell(p, Text.red('OP만 사용할 수 있는 명령입니다.')); return 0 }
      var lines = infoLines(p)
      for (var i = 0; i < lines.length; i++) tell(p, Text.of(lines[i]))
      tell(p, Text.gray('사용법: /생활관리 테스트 <스킬> <숙련치> · 설정 <스킬> <1~50> · 초기화 [스킬] · 정보'))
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
              var cur = skills ? skills[id] : { level: 1, xp: 0 }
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
    var W = walletObj()
    var wReady = !!(W && W.srv && typeof W.srv.getBalance === 'function')
    var bal = moneyOf(p)
    var size = -1
    try {
      if (wReady) { var all = W.getAll(walletServerOf(p)); size = 0; for (var wk in all) if (Object.prototype.hasOwnProperty.call(all, wk)) size++ }
    } catch (e2) { size = -1 }
    lines.push('지갑: ' + (wReady ? 'ok' : '없음') + ' · 잔액: ' + (bal >= 0 ? (bal + '원') : '모름') + ' · 지갑 인원: ' + size)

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

    // 채광 채굴 속도 — 지금 붙어 있는 값이 실제로 속성에 반영됐는지 확인
    var mall = loadSkills(p)
    var mcur = mall ? mall.mining : null
    var mlv = mcur ? S.clampLevel(mcur.level) : 1
    var mline = '채광 특전: Lv.' + mlv + ' → 채굴 속도 +' + S.miningSpeedPct(mlv) + '%'
    var mh = miningAttrHolder()
    if (!mh) {
      mline += ' · 속성: 읽지 못함'
    } else {
      var total2 = -1
      try { total2 = Number(p.getAttributeTotalValue(mh)) } catch (e5) { total2 = -1 }
      if (isNaN(total2) || total2 < 0) {
        var inst2 = attributeOf(p, mh)
        if (inst2) { try { total2 = Number(inst2.getValue()) } catch (e6) { total2 = -1 } }
      }
      mline += ' · 속성 총값 ' + (total2 >= 0 ? total2.toFixed(3) : '모름')
    }
    lines.push(mline)

    // 사냥 최대 체력 — 지금 붙인 값과 실제 최대·현재 체력
    var hall = loadSkills(p)
    var hcur = hall ? hall.hunting : null
    var hlv = hcur ? S.clampLevel(hcur.level) : 1
    var hline = '사냥 특전: Lv.' + hlv + ' → 최대 체력 +' + S.huntingHealth(hlv)
    var hh = healthAttrHolder()
    if (!hh) {
      hline += ' · 속성: 읽지 못함'
    } else {
      var tmax = -1
      try { tmax = Number(p.getAttributeTotalValue(hh)) } catch (e7) { tmax = -1 }
      if (isNaN(tmax) || tmax < 0) {
        var inst3 = attributeOf(p, hh)
        if (inst3) { try { tmax = Number(inst3.getValue()) } catch (e8) { tmax = -1 } }
      }
      hline += ' · 최대 ' + (tmax >= 0 ? tmax.toFixed(1) : '모름')
      try { hline += ' · 현재 ' + Number(p.getHealth()).toFixed(1) } catch (e9) {}
    }
    lines.push(hline)

    // 탐험 이동 속도 — 지금 붙은 보너스와 실제 속성 총값
    var eall = loadSkills(p)
    var ecur = eall ? eall.exploration : null
    var elv = ecur ? S.clampLevel(ecur.level) : 1
    var eline = '탐험 특전: Lv.' + elv + ' → 이동 속도 +' + S.explorationSpeedPct(elv) + '%'
    var eh = exploreAttrHolder()
    if (!eh) {
      eline += ' · 속성: 읽지 못함'
    } else {
      var etotal = -1
      try { etotal = Number(p.getAttributeTotalValue(eh)) } catch (e10) { etotal = -1 }
      if (isNaN(etotal) || etotal < 0) {
        var einst = attributeOf(p, eh)
        if (einst) { try { etotal = Number(einst.getValue()) } catch (e11) { etotal = -1 } }
      }
      eline += ' · 속성 총값 ' + (etotal >= 0 ? etotal.toFixed(3) : '모름')
    }
    lines.push(eline)

    // 대장장이 — 지금 수리비 할인
    var ball = loadSkills(p)
    var bcur = ball ? ball.blacksmith : null
    var blv = bcur ? S.clampLevel(bcur.level) : 1
    lines.push('대장장이 특전: Lv.' + blv + ' → 수리비 -' + S.blacksmithDiscountPct(blv) + '%')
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
      var uuid = uuidStr(p)
      if (!uuid) {
        tell(p, Text.red('위치 공유 설정을 저장할 수 없습니다. (UUID를 읽지 못함)'))
        return 0
      }
      if (on) sharers.byUuid[uuid] = playerName(p)
      else delete sharers.byUuid[uuid]
      delete sharers.legacy[playerName(p).toLowerCase()]   // 옛 닉네임 형식 기록은 정리한다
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
        var uuid = uuidStr(p)
        var on = Boolean(uuid && sharers.byUuid[uuid])
        return applyShare(ctx, !on)
      })
      .then(C.literal('켜기').executes(ctx => applyShare(ctx, true)))
      .then(C.literal('끄기').executes(ctx => applyShare(ctx, false)))
      .then(C.literal('목록').executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        var sharers = loadSharers(ctx.source.server)
        var names = []
        for (var uuid2 in sharers.byUuid) names.push(sharers.byUuid[uuid2])
        var legacyCount = 0
        for (var k in sharers.legacy) legacyCount++
        tell(p, Text.gold('위치 공유 중: ' + (names.length > 0 ? names.join(', ') : '아무도 없습니다')))
        if (legacyCount > 0) {
          tell(p, Text.gray('옛 형식으로 켜 둔 ' + legacyCount + '명은 /위치 켜기 를 다시 눌러야 공유됩니다.'))
        }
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

  // 다른 서버 스크립트(Forge·Engrave)가 대장장이 숙련을 올릴 때 쓰는 문
  //   global.LifeShared 는 startup(Life_Shared_v4.js)이 만든 객체 — 거기에 속성만 채운다
  S.addLifeXp = function (player, skillId, amount) {
    try { return addXp(player, skillId, amount) } catch (eBridge) { return null }
  }
  S.blacksmithInfo = function (player) {
    try {
      if (!player) return { level: 1, pct: 0 }
      var skills = loadSkills(player)
      var cur = skills ? skills.blacksmith : null
      var lv = cur ? S.clampLevel(cur.level) : 1
      return { level: lv, pct: S.blacksmithDiscountPct(lv) }
    } catch (eInfo) { return { level: 1, pct: 0 } }
  }

  // 지갑(global['RaksWallet'])이 잔액을 바꿀 때마다 온라인 플레이어에게 금액을 밀어 준다.
  // life:bar_info 와 같은 모양 — 클라이언트는 받는 즉시 인벤토리 금액을 바꾼다.
  S.pushMoneyBar = function (player) {
    try {
      if (!player) return false
      var skills = loadSkills(player)
      if (!skills) return false
      player.sendData('life:bar_info', {
        total: S.stageSum(skills),
        levelsText: S.skillsToText(skills),
        money: moneyOf(player)
      })
      return true
    } catch (ePush) { return false }
  }

  console.info('[Life] 생활 숙련 서버 스크립트(v6 · 10종·찹트리·탐험 이속·대장장이 수리 할인) 준비 완료 (스킬 ' + S.SKILLS.length + '종, 최고 ' + MAX_LEVEL + '단계)')
})()
