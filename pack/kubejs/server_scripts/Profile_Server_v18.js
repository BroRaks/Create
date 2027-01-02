// kubejs/server_scripts/Profile_Server_v18.js
// 필요: kubejs/startup_scripts/Profile_Shared_v1.js
//
// v18 — 채팅 확장(Chat_Server_v1 · Chat_Client_v1)이 이름을 알아볼 수 있게 표식만 더했다.
//   · 이름 컴포넌트에 Style.insertion = 아이디   → 채팅에서 이름 우클릭 = 그 사람 메뉴
//   · 줄 맨 앞 컴포넌트에 Style.insertion = 'chat:player' → 클라이언트 채팅 탭 분류
//     (화면에는 아무것도 안 보인다. 채팅 문구·색·툴팁·칭호 동작은 v17 과 똑같다)
// 칭호 데이터 형식: "이름|색깔|잠금방식|조건문자열"  (v8과 동일, 기존 데이터 그대로 사용)
// 잠금방식: free(기본해금) | locked(관리자 지급) | cond(조건 달성 시 자동 해금)
// 조건문자열: none | 타입@수량 | 타입@대상@수량   (예: mine_count@50, kill_entity@zombie@30)
//
// 칭호 색 (2026-12-30): 유저가 직접 고르던 칭호 색을 없앴다.
//   · 칭호 색은 관리자가 칭호 정의(profile_titles 의 두 번째 칸 color)에서 정한 고정 색 하나만 쓴다.
//   · profile:save · profile:admin_update_player 의 titleColor 입력은 더 이상 받지 않는다.
//   · 예전에 저장된 profile_title_color(유저 선택 색)는 읽지 않고, applyProfile 때 정의 색으로 덮어쓴다.
//     (채팅 확장 Chat_* · 랭킹이 아직 이 키를 읽으므로 정의 색을 그대로 비춰 둔다 — 입력 경로는 없다)
//   · 칭호 데이터 형식(8칸): 이름|색(color1)|잠금|조건|아이콘|설명|히든|color2(보조 색, 선택)
//   · 칭호 스타일(2026-12-30 등급제 폐지): 5등급(일반·희귀·전설·신화·이벤트) 색을 없앴다.
//     - 8번째 칸 color2 가 비어 있음('' · 없음 · 예전 grade 문자열) → color1 단색 기본 칭호 (쉬머 없음)
//     - 8번째 칸 color2 가 유효한 색 id → color1 ↔ color2 그라데이션 + 1.8초 흰빛 쉬머 (반짝이는 칭호)
//
// 잠긴 칭호 진행률 트래커 (2026-12-31 · [10번]):
//   · profile:open 의 titles 한 줄 끝에 두 칸을 더한다 — 10번째 = 트래커 종류(cond · fish · admin), 11번째 = 안내 문구(fish).
//   · 진행률(6번째 칸 '현재/목표')은 획득 조건이 코드에 실제로 있는 잠긴 칭호만 싣는다.
//     - cond  : 조건 해금 칭호 → evalCur 현재 수치
//     - fish  : 낚시 도감 전종 완성 자동 지급 [낚시왕] → fishing_records_v1 의 도감 등록 수 / F.FISH.length
//     - admin : 그 밖의 locked 칭호 → 조건 없음 (클라이언트가 '관리자 부여 전용'으로 표시)
//   · 비밀(히든) 칭호는 예전처럼 '???' 로만 보내고 진행률·조건을 절대 싣지 않는다.
(() => {
  var SHARED = global.ProfileShared
  if (!SHARED) {
    console.error('[Profile] kubejs/startup_scripts/Profile_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  // ───────────────────────── 설정 ─────────────────────────
  var CONFIG = {
    OP_LEVEL: 2,
    NICK_COOLDOWN_SEC: 60,       // 닉네임 변경 쿨다운(OP 제외)
    SAVE_COOLDOWN_MS: 1500,      // 저장 연타 방지(OP 제외)
    NICK_REGEX: /^[가-힣a-zA-Z0-9_ ]{1,16}$/,
    BANNED_NICK_WORDS: ['admin', 'administrator', 'owner', 'moderator', '관리자', '운영자', '오너'], // OP는 무시
    RESERVED_NICKNAMES: ['락스', '락이', '형락'], // 관리자(OP) 전용 예약 닉네임 (일반 유저 차단)
    CHAT_FORMAT_ENABLED: true,   // false 로 두면 채팅 포맷을 건드리지 않음(다른 채팅 모드와 충돌 시)
    MAX_OFFLINE_LISTED: 80,      // 관리 UI에 표시할 최근 접속 오프라인 유저 수
    MAX_LOG: 100,
    MAX_TITLES: 200,             // 칭호 정의 상한 (persistentData 무상한 성장 방지)
    MAX_KNOWN: 1000,             // 접속자 기록 상한 (최근 접속 순으로 유지)
    MAX_PENDING: 500,            // 오프라인 변경 대기열 상한
    BROADCAST_UNLOCK: false,     // true 로 두면 누군가 칭호를 해금할 때 전체 채팅에 알림
    UNLOCK_SOUND: true,          // 해금 시 효과음
    MAX_COUNT: 1000000
  }

  var McStats = Java.loadClass('net.minecraft.stats.Stats')
  var McResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
  var McRegistries = null
  try { McRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (e) {}
  var McStyle = null
  try { McStyle = Java.loadClass('net.minecraft.network.chat.Style') } catch (e2) {}

  var CHAT_COLORS = SHARED.CHAT_COLORS
  // 칭호 색 팔레트 (28색) — Profile_Shared_v1.js TITLE_COLORS 가 원본
  var TITLE_COLORS = SHARED.TITLE_COLORS || CHAT_COLORS
  var TITLE_COLOR_HEX = SHARED.TITLE_COLOR_HEX || {}
  var COND_DEFS = {}
  SHARED.COND_TYPES.forEach(c => { COND_DEFS[c.id] = c })
  var MODE_IDS = SHARED.MODES.map(m => m.id)

  // 1초마다 검사하는 조건 타입
  var TICK_TYPES = {
    reach_level: 1, visit_dim: 1, play_minutes: 1, stat_walk_m: 1, stat_jump: 1,
    stat_fish: 1, stat_breed: 1, stat_trade: 1, stat_custom: 1
  }
  var FORCE_ONE = { visit_dim: 1, advancement: 1 }

  var ORE_ALIAS = {
    diamond_ore: ['deepslate_diamond_ore'],
    iron_ore: ['deepslate_iron_ore'],
    gold_ore: ['deepslate_gold_ore'],
    coal_ore: ['deepslate_coal_ore'],
    copper_ore: ['deepslate_copper_ore'],
    lapis_ore: ['deepslate_lapis_ore'],
    redstone_ore: ['deepslate_redstone_ore'],
    emerald_ore: ['deepslate_emerald_ore']
  }

  var DEFAULT_TITLES = [
    { name: '없음', color: 'white', mode: 'free', cond: 'none', icon: '', desc: '', hidden: false },
    { name: '모험가', color: 'gold', mode: 'free', cond: 'none', icon: '', desc: '', hidden: false },
    { name: '건축가', color: 'aqua', mode: 'locked', cond: 'none', icon: '', desc: '', hidden: false },
    { name: '광부', color: 'gray', mode: 'cond', cond: 'mine_count@50', icon: '', desc: '', hidden: false },
    { name: '사냥꾼', color: 'red', mode: 'cond', cond: 'kill_count@10', icon: '', desc: '', hidden: false }
  ]

  // ───────────────────────── 유틸 ─────────────────────────
  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Profile] ' + label + ': ' + e) }
    return undefined
  }

  function readList(nbt, key) {
    var out = []
    if (!nbt.contains(key)) return out
    var raw = nbt.getList(key, 8)
    for (var i = 0; i < raw.size(); i++) out.push(String(raw.getString(i)))
    return out
  }

  function writeList(nbt, key, arr) {
    nbt.put(key, arr)
  }

  function uuidOf(p) { return String(p.uuid) }
  function strNbt(nbt, key, defVal) { var s = String(nbt.getString(key) || ''); return s || (defVal !== undefined ? defVal : '') }

  function ts() {
    var d = new Date()
    function p(n) { return (n < 10 ? '0' : '') + n }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
  }

  function isChatColor(id) { return CHAT_COLORS.some(c => c.id === id) }
  function titleColorHex(id) {
    var k = String(id === undefined || id === null ? '' : id)
    if (!k) return -1
    if (Object.prototype.hasOwnProperty.call(TITLE_COLOR_HEX, k)) return TITLE_COLOR_HEX[k] | 0
    for (var i = 0; i < TITLE_COLORS.length; i++) if (TITLE_COLORS[i].id === k) return TITLE_COLORS[i].hex | 0
    return -1
  }
  function isTitleColor(id) {
    if (titleColorHex(id) >= 0) return true
    return isChatColor(id) || SHARED.LEGACY_TITLE_COLORS.indexOf(id) >= 0
  }

  // Style.withColor 오버로드(ChatFormatting·TextColor·int)가 겹쳐 Rhino 가 모호해할 수 있어
  // int 시그니처를 먼저 명시하고, 안 되면 일반 호출로 폴백한다 (Party_Server_v2 와 같은 처리)
  var STYLE_WITH_COLOR_INT = 'withColor(int)'
  function styleWithHex(hex) {
    if (!McStyle) return null
    var none = McStyle.EMPTY
    try { return none[STYLE_WITH_COLOR_INT](hex | 0) } catch (e1) {}
    try { return none.withColor(hex | 0) } catch (e2) {}
    return null
  }

  // 칭호 정의가 정한 고정 색 (칭호가 없거나 '없음'이면 '')
  function fixedTitleColor(server, title) {
    if (!title || title === '없음') return ''
    var def = findTitle(server, title)
    return def ? (def.color || 'gold') : ''
  }

  function applyColor(textComp, colorId) {
    switch (colorId) {
      case 'black': return textComp.black()
      case 'dark_blue': return textComp.darkBlue()
      case 'dark_green': return textComp.darkGreen()
      case 'dark_aqua': return textComp.darkAqua()
      case 'dark_red': return textComp.darkRed()
      case 'dark_purple': return textComp.darkPurple()
      case 'gold': return textComp.gold()
      case 'gray': return textComp.gray()
      case 'dark_gray': return textComp.darkGray()
      case 'blue': return textComp.blue()
      case 'green': return textComp.green()
      case 'aqua': return textComp.aqua()
      case 'red': return textComp.red()
      case 'light_purple': return textComp.lightPurple()
      case 'yellow': return textComp.yellow()
      case 'white': return textComp.white()
    }
    // 확장 팔레트(신규 hex 색) — 바닐라 16색 밖의 색은 Style.withColor(RGB) 로 입힌다
    var hx = titleColorHex(colorId)
    if (hx >= 0) {
      var hxStyle = styleWithHex(hx)
      if (hxStyle) {
        try { return textComp.withStyle(hxStyle) } catch (eHx) {}
      }
    }
    return textComp.white()
  }

  function matchId(actualId, targetId) {
    var a = String(actualId || '').toLowerCase()
    var b = String(targetId || '').toLowerCase().trim()
    if (!b) return false
    if (a === b) return true
    if (b.indexOf(':') < 0 && a === 'minecraft:' + b) return true
    return false
  }

  function fullId(id) {
    id = String(id || '').toLowerCase().trim()
    return id.indexOf(':') >= 0 ? id : 'minecraft:' + id
  }

  function normDim(s) {
    s = String(s || '')
    s = s.replace(/^.*\/\s*/, '').replace(/\]$/, '').trim()
    return fullId(s)
  }

  function isCountable(player) {
    if (!player) return false
    if (player.isFake()) return false
    if (player.isCreative() || player.isSpectator()) return false
    return true
  }

  function isOp(player) { return player.hasPermissions(CONFIG.OP_LEVEL) }

  // § 색상코드·제어문자 제거 — 닉네임/칭호/채팅에 심어 색을 위조하지 못하게 한다
  function stripCodes(s) {
    return String(s === undefined || s === null ? '' : s).replace(/§[0-9a-fk-orx]/gi, '').replace(/§/g, '').replace(/[\u0000-\u001f\u007f]/g, '')
  }

  // 패킷 속도 제한 — 실패하는 패킷도 세므로, 실패 연타로 전체 재검사 등을 증폭시킬 수 없다
  var lastPacket = {}
  function packetAllowed(player, kind, intervalMs) {
    var now = Date.now()
    var key = kind + '|' + uuidOf(player)
    if (lastPacket[key] && now - lastPacket[key] < intervalMs) return false
    lastPacket[key] = now
    var n = 0
    for (var k in lastPacket) { n++; if (now - lastPacket[k] > 60000) delete lastPacket[k] }
    if (n > 1024) { for (var k2 in lastPacket) delete lastPacket[k2] }
    return true
  }

  // 보이지 않는 표식 — 채팅 확장(Chat_Client_v1)이 우클릭 대상·탭 분류를 알아보는 데만 쓴다
  // KubeJS Rhino 는 MutableComponent.withStyle(Style) 를 오버로드 모호(ChatFormatting·ChatFormatting[]·Style)로 던진다.
  //   → 예전처럼 comp.withStyle(st) 만 부르면 catch 로 삼켜져 표식이 하나도 붙지 않는다(채팅 얼굴·우클릭 메뉴 먹통).
  //   시그니처를 명시한 메서드를 먼저 부르고, 안 되면 setStyle 로 합친 스타일을 직접 넣는다.
  var STYLE_SET_SIG = 'withStyle(net.minecraft.network.chat.Style)'
  function withInsertion(comp, mark) {
    if (!comp || !McStyle) return comp
    var st = null
    try {
      st = comp.getStyle().withInsertion(String(mark))
    } catch (eS) { st = null }
    if (!st) { try { st = McStyle.EMPTY.withInsertion(String(mark)) } catch (eS2) { st = null } }
    if (!st) return comp
    try {
      var f = comp[STYLE_SET_SIG]
      if (typeof f === 'function') return comp[STYLE_SET_SIG](st)
    } catch (e1) {}
    try {
      var merged = st.applyTo(comp.getStyle())
      if (typeof comp.setStyle === 'function') return comp.setStyle(merged)
    } catch (e2) {}
    try { return comp.withStyle(st) } catch (e3) {}
    return comp
  }

  // ───────────────────────── 캐시 ─────────────────────────
  // 칭호 목록 / 조건 인덱스 / 유저별 해금 목록을 메모리에 캐시 (칭호가 바뀔 때만 무효화)
  var cache = { titles: null, index: null, unlocked: {}, revoked: {} }

  function invalidateAll() {
    cache.titles = null
    cache.index = null
    cache.unlocked = {}
    cache.revoked = {}
  }

  function normalizeCond(cond) {
    if (!cond) return 'none'
    if (cond === 'mine_50') return 'mine_count@50'
    if (cond === 'mine_200') return 'mine_count@200'
    if (cond === 'diamond') return 'mine_block@diamond_ore@1'
    if (cond === 'kill_10') return 'kill_count@10'
    if (cond === 'dragon') return 'kill_entity@ender_dragon@1'
    return cond
  }

  function getTitles(server) {
    if (cache.titles) return cache.titles
    var pData = server.persistentData
    if (!pData.contains('profile_titles')) {
      pData.put('profile_titles', DEFAULT_TITLES.map(t => `${t.name}|${t.color}|${t.mode}|${t.cond}|${t.icon || ''}|${t.desc || ''}|${t.hidden ? '1' : '0'}|${t.color2 || ''}`))
    }
    var raw = readList(pData, 'profile_titles')
    var result = []
    raw.forEach(line => {
      var parts = line.split('|')
      result.push({
        name: parts[0] || '없음',
        color: parts[1] || 'gold',
        mode: parts[2] || 'free',
        cond: normalizeCond(parts[3] || 'none'),
        icon: parts[4] || '',
        desc: parts[5] || '',
        hidden: parts[6] === '1',
        // 8번째 칸 color2 (보조 색, 선택) — 없으면 '' = 단색 기본.
        //   예전 등급 문자열(common/rare/legendary/legend/mythic/event)이나 모르는 값은 ''로 폴백한다.
        color2: (parts[7] && isTitleColor(parts[7])) ? parts[7] : ''
      })
    })
    cache.titles = result
    return result
  }

  function saveTitles(server, titles) {
    server.persistentData.put('profile_titles', titles.map(t => `${t.name}|${t.color}|${t.mode}|${t.cond}|${t.icon || ''}|${t.desc || ''}|${t.hidden ? '1' : '0'}|${t.color2 || ''}`))
    invalidateAll()
  }

  function findTitle(server, name) {
    var target = String(name || '')
    return getTitles(server).find(t => t.name === target) || null
  }

  // ───────────────────────── 조건 파싱 / 평가 ─────────────────────────
  function parseCond(cond) {
    var cp = String(cond || 'none').split('@')
    var type = cp[0]
    var def = COND_DEFS[type]
    if (!def) return null
    var target = ''
    var need
    if (def.needsTarget) {
      target = String(cp[1] || '').toLowerCase().trim()
      need = parseInt(cp[2] || '1', 10)
    } else {
      need = parseInt(cp[1] || def.defaultCount || '1', 10)
    }
    if (FORCE_ONE[type]) need = 1
    if (isNaN(need) || need < 1) need = 1
    return { type: type, target: target, need: need }
  }

  function getIndex(server) {
    if (cache.index) return cache.index
    var idx = { all: [], byType: {}, tick: [] }
    getTitles(server).forEach(t => {
      if (t.mode !== 'cond') return
      var pc = parseCond(t.cond)
      if (!pc) return
      var e = { name: t.name, type: pc.type, target: pc.target, need: pc.need }
      idx.all.push(e)
      if (!idx.byType[e.type]) idx.byType[e.type] = []
      idx.byType[e.type].push(e)
      if (TICK_TYPES[e.type]) idx.tick.push(e)
    })
    cache.index = idx
    return idx
  }

  function getCustomStat(player, statId) {
    try {
      // CUSTOM.get(rl/문자열) 은 Rhino 제네릭 변환에서 null 이 돼 NPE (실측).
      // Stats 상수 필드만 통과하므로 상수로 조회한다. 상수 없는 커스텀 통계는 0.
      var path = fullId(statId)
      var ci = path.indexOf(':')
      if (ci >= 0) path = path.substring(ci + 1)
      var key = path.toUpperCase()
      if (key === 'PLAY_ONE_MINUTE') key = 'PLAY_TIME'
      var loc = McStats[key]
      if (!loc) return 0
      return player.getStats().get(McStats.CUSTOM.get(loc))
    } catch (e) {
      return 0
    }
  }

  function regValue(reg, rl) {
    try {
      var v = reg.getValue(rl)
      if (v !== null && v !== undefined) return v
    } catch (e) {}
    try {
      var w = reg.get(rl)
      if (w !== null && w !== undefined) {
        if (w.isPresent && w.isPresent()) return w.get().value()
        return w
      }
    } catch (e2) {}
    return null
  }

  // 바닐라 통계(소급 적용). kind: mined | killed | used
  function vanillaStat(player, kind, id) {
    try {
      if (!McRegistries) return 0
      var rl = McResourceLocation.parse(fullId(id))
      var reg, type
      if (kind === 'mined') { reg = McRegistries.BLOCK; type = McStats.BLOCK_MINED }
      else if (kind === 'killed') { reg = McRegistries.ENTITY_TYPE; type = McStats.ENTITY_KILLED }
      else { reg = McRegistries.ITEM; type = McStats.ITEM_USED }
      if (!reg.containsKey(rl)) return 0
      var obj = regValue(reg, rl)
      if (obj === null || obj === undefined) return 0
      // PlayerStatsJS 에는 getValue 가 없다 (전용 메서드 사용)
      if (kind === 'mined') return player.getStats().getBlocksMined(obj)
      if (kind === 'killed') return player.getStats().getKilled(obj)
      return player.getStats().getItemsUsed(obj)
    } catch (e) {
      return 0
    }
  }

  function blockIdsFor(target) {
    var t = fullId(target)
    var out = [t]
    if (t.indexOf('minecraft:') === 0) {
      var base = t.substring(10)
      if (ORE_ALIAS[base]) ORE_ALIAS[base].forEach(a => out.push('minecraft:' + a))
    }
    return out
  }

  function blockMatches(blockId, target) {
    var ids = blockIdsFor(target)
    for (var i = 0; i < ids.length; i++) {
      if (matchId(blockId, ids[i])) return true
    }
    return false
  }

  function countItem(player, target) {
    var total = 0
    var inv = player.inventory
    for (var i = 0; i < inv.containerSize; i++) {
      var st = inv.getItem(i)
      if (!st.empty && matchId(st.id, target)) total += st.count
    }
    return total
  }

  function isAdvancementDone(player, advId) {
    try {
      var rl = McResourceLocation.parse(fullId(advId))
      var holder = player.server.getAdvancements().get(rl)
      if (!holder) return false
      return !!player.getAdvancements().getOrStartProgress(holder).isDone()
    } catch (e) {
      return false
    }
  }

  function recordDim(player) {
    var nbt = player.persistentData
    var dim = normDim(player.level.dimension)
    var visited = nbt.getString('stat_dims')
    if (visited.length > 2048) return // 차원 기록이 무상한으로 자라지 않게
    if (visited.indexOf(',' + dim + ',') < 0) {
      nbt.putString('stat_dims', (visited || ',') + dim + ',')
    }
  }

  function playMinutes(player) {
    var ticks = Math.max(getCustomStat(player, 'play_time'), getCustomStat(player, 'play_one_minute'))
    return Math.max(Math.floor(ticks / 1200), player.persistentData.getInt('stat_play_mins'))
  }

  // 현재 진행 값 (바닐라 통계와 자체 카운터 중 큰 값)
  function evalCur(player, e) {
    try {
      var nbt = player.persistentData
      var t = e.target
      switch (e.type) {
        case 'mine_count': return nbt.getInt('stat_mined_blocks')
        case 'mine_block': {
          var sum = 0
          blockIdsFor(t).forEach(id => { sum += vanillaStat(player, 'mined', id) })
          return Math.max(nbt.getInt('stat_blk_' + t), sum)
        }
        case 'kill_count': return nbt.getInt('stat_mob_kills')
        case 'kill_entity': return Math.max(nbt.getInt('stat_mob_' + t), vanillaStat(player, 'killed', t))
        case 'has_item': return countItem(player, t)
        case 'place_block': return Math.max(nbt.getInt('stat_plc_' + t), vanillaStat(player, 'used', t))
        case 'use_item': return Math.max(nbt.getInt('stat_use_' + t), vanillaStat(player, 'used', t))
        case 'reach_level': return Math.max(nbt.getInt('stat_max_level'), player.experienceLevel)
        case 'visit_dim': return nbt.getString('stat_dims').indexOf(',' + fullId(t) + ',') >= 0 ? 1 : 0
        case 'advancement': return isAdvancementDone(player, t) ? 1 : 0
        case 'death_count': return Math.max(nbt.getInt('stat_deaths'), getCustomStat(player, 'deaths'))
        case 'play_minutes': return playMinutes(player)
        case 'stat_walk_m': return Math.floor(getCustomStat(player, 'walk_one_cm') / 100)
        case 'stat_jump': return getCustomStat(player, 'jump')
        case 'stat_fish': return getCustomStat(player, 'fish_caught')
        case 'stat_breed': return getCustomStat(player, 'animals_bred')
        case 'stat_trade': return getCustomStat(player, 'traded_with_villager')
        case 'stat_custom': return getCustomStat(player, t)
        default: return 0
      }
    } catch (err) {
      return 0
    }
  }

  function bump(player, prefix, target) {
    var k = prefix + target
    var v = Math.min(player.persistentData.getInt(k) + 1, CONFIG.MAX_COUNT)
    player.persistentData.putInt(k, v)
    return v
  }

  // ───────────────────────── 해금 / 회수 ─────────────────────────
  function getUnlockedSet(player) {
    var key = uuidOf(player)
    var c = cache.unlocked[key]
    if (c) return c
    var set = new Set(['없음'])
    getTitles(player.server).forEach(t => { if (t.mode === 'free') set.add(t.name) })
    readList(player.persistentData, 'profile_unlocked').forEach(n => set.add(n))
    cache.unlocked[key] = set
    return set
  }

  function getUnlockedTitles(player) {
    return Array.from(getUnlockedSet(player))
  }

  function hasUnlockedTitle(player, titleName) {
    return getUnlockedSet(player).has(titleName)
  }

  function getRevokedSet(player) {
    var key = uuidOf(player)
    var c = cache.revoked[key]
    if (c) return c
    var set = new Set(readList(player.persistentData, 'profile_revoked'))
    cache.revoked[key] = set
    return set
  }

  // 2026-12-29 형락님 승인 수정([5곳도 같이 수정]):
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  var soundBroken = false
  var McSoundEvent = null
  var McSoundSource = null
  function playUnlockSound(player) {
    if (!CONFIG.UNLOCK_SOUND || soundBroken) return
    try {
      if (!player || typeof player.playNotifySound !== 'function') return
      if (!McSoundEvent) McSoundEvent = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!McSoundSource) McSoundSource = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = McSoundEvent.createVariableRangeEvent(McResourceLocation.parse('minecraft:entity.player.levelup'))
      // 🔊 18번 사운드 믹서: '알림 / 시스템' 배율 — 음소거·0% 면 재생하지 않는다
      var psc = 1
      try { var raP = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (raP && raP.srv && typeof raP.srv.scale === 'function') psc = raP.srv.scale(player, 'notify') } catch (eRa) {}
      if (psc > 0) player.playNotifySound(ev, McSoundSource.PLAYERS, 0.6 * psc, 1.2)
    } catch (e) {
      soundBroken = true
    }
  }

  // force=true : 관리자 지급 (회수 기록 해제)   force=false : 조건 달성 자동 해금(회수된 칭호는 재해금 안 됨)
  function unlockTitle(player, titleName, silent, force) {
    var nbt = player.persistentData
    var own = readList(nbt, 'profile_unlocked')
    if (own.indexOf(titleName) >= 0) return false

    var revoked = getRevokedSet(player)
    if (revoked.has(titleName)) {
      if (!force) return false
      revoked.delete(titleName)
      writeList(nbt, 'profile_revoked', Array.from(revoked))
    }

    own.push(titleName)
    writeList(nbt, 'profile_unlocked', own)
    getUnlockedSet(player).add(titleName)

    if (!silent) {
      var found = findTitle(player.server, titleName)
      var color = found ? found.color : 'gold'
      player.tell(
        Text.yellow((found && found.hidden) ? '★ 히든 칭호 해금! ' : '★ 칭호 해금! ')
          .append(applyColor(Text.of(`[${titleName}]`), color))
          .append(Text.gray(' (/프로필 에서 착용 가능)'))
      )
      playUnlockSound(player)
      if (CONFIG.BROADCAST_UNLOCK) {
        player.server.tell(
          Text.yellow('★ ' + player.username + ' 님이 칭호를 해금했습니다: ')
            .append(applyColor(Text.of(`[${titleName}]`), color))
        )
      }
    }
    return true
  }

  function lockTitle(player, titleName) {
    var nbt = player.persistentData
    writeList(nbt, 'profile_unlocked', readList(nbt, 'profile_unlocked').filter(v => v !== titleName))
    var revoked = readList(nbt, 'profile_revoked')
    if (revoked.indexOf(titleName) < 0) revoked.push(titleName)
    writeList(nbt, 'profile_revoked', revoked)
    delete cache.unlocked[uuidOf(player)]
    delete cache.revoked[uuidOf(player)]
    applyProfile(player)
  }

  function checkEntries(player, entries) {
    if (!entries || entries.length === 0) return
    // 크리에이티브/관전에서는 칭호가 해금되지 않는다 (틱·발전과제·로그인 재검사 포함)
    if (!isCountable(player)) return
    var unl = getUnlockedSet(player)
    var rev = getRevokedSet(player)
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i]
      if (unl.has(e.name) || rev.has(e.name)) continue
      if (evalCur(player, e) >= e.need) unlockTitle(player, e.name, false, false)
    }
  }

  function checkAll(player) {
    checkEntries(player, getIndex(player.server).all)
  }

  function progressText(player, t, unl) {
    if (t.mode !== 'cond' || unl.has(t.name)) return ''
    var pc = parseCond(t.cond)
    if (!pc) return ''
    var cur = Math.min(evalCur(player, pc), pc.need)
    return cur + '/' + pc.need
  }

  // ───────────────────────── 잠긴 칭호 진행률 트래커 (2026-12-31 · [10번]) ─────────────────────────
  //   /프로필 칭호 탭의 '잠긴 칭호 진행률 트래커'가 쓰는 값. 획득 조건이 코드에 실제로 있는
  //   잠긴 칭호만 진행률(cur/need)을 싣는다 — 없는 조건을 지어내지 않는다.
  //     · cond  : profile_titles 의 조건 문자열 → evalCur 로 지금 수치 (progressText 그대로)
  //     · fish  : 낚시 도감 전종 완성 자동 지급 칭호 [낚시왕] — Fishing_Server_v1.js 의 completeCodex 가
  //               F.FISH.length 종을 모두 모으면 profile_unlocked 에 넣어 주는 실제 조건
  //               (칭호 정의는 mode locked · cond none 이라 조건 문자열만으로는 알 수 없다)
  //     · admin : 위 둘에 해당하지 않는 locked 칭호 — 직접 획득 조건이 없는 관리자 부여 전용
  //   낚시 기록 키 'fishing_records_v1' 은 Fishing_Server_v1.js 의 REC_KEY 와 같은 키 (읽기만 한다).
  var FISH_REC_KEY = 'fishing_records_v1'
  function fishingCore() {
    try { return (typeof global !== 'undefined' && global) ? global.FishingCore : null } catch (e) { return null }
  }
  function fishingTitleProgress(player) {
    var fc = fishingCore()
    if (!fc || !fc.FISH || !fc.FISH.length) return null
    var txt = ''
    try { txt = String(player.persistentData.getString(FISH_REC_KEY) || '') } catch (e1) { txt = '' }
    var rec = null
    if (txt) { try { rec = JSON.parse(txt) } catch (e2) { rec = null } }
    var n = 0
    if (rec && typeof rec === 'object' && !(rec instanceof Array)) {
      for (var i = 0; i < fc.FISH.length; i++) {
        var base = fc.FISH[i] ? fc.FISH[i].base : ''
        if (base && rec[base]) n++
      }
    }
    return { cur: Math.min(n, fc.FISH.length), need: fc.FISH.length }
  }
  // 잠긴 칭호 한 줄의 트래커 정보 → { kind: ''|'cond'|'fish'|'admin', how, progress: 'cur/need'|'' }
  function trackInfo(player, t, unl) {
    var has = unl.has(t.name)
    if (has || t.mode === 'free') return { kind: '', how: '', progress: '' }
    if (t.hidden) return { kind: '', how: '', progress: '' }   // 비밀 칭호는 공개 전까지 조건을 숨긴다
    if (t.mode === 'cond') {
      return { kind: 'cond', how: '', progress: progressText(player, t, unl) }
    }
    // mode === 'locked' — 코드가 자동으로 지급하는 칭호인지 확인 (낚시 도감 전종 완성)
    var fc = fishingCore()
    var ctitle = (fc && fc.FISHING) ? String(fc.FISHING.completeTitle || '') : ''
    if (ctitle && t.name === ctitle) {
      var fp = fishingTitleProgress(player)
      if (fp) return { kind: 'fish', how: '낚시 도감 ' + fp.need + '종 전종 완성', progress: fp.cur + '/' + fp.need }
    }
    return { kind: 'admin', how: '', progress: '' }
  }

  // 삭제된 칭호 정리 (오프라인 유저도 다음 접속 때 적용)
  function applyPurge(player) {
    var nbt = player.persistentData
    var seen = nbt.getLong('profile_purge_seen')
    var maxTs = seen
    var names = []
    readList(player.server.persistentData, 'profile_purge').forEach(s => {
      var i = s.indexOf('|')
      var t = parseInt(s.substring(0, i), 10)
      if (t > seen) {
        names.push(s.substring(i + 1))
        if (t > maxTs) maxTs = t
      }
    })
    if (names.length === 0) return
    writeList(nbt, 'profile_unlocked', readList(nbt, 'profile_unlocked').filter(n => names.indexOf(n) < 0))
    writeList(nbt, 'profile_revoked', readList(nbt, 'profile_revoked').filter(n => names.indexOf(n) < 0))
    nbt.putLong('profile_purge_seen', maxTs)
    delete cache.unlocked[uuidOf(player)]
    delete cache.revoked[uuidOf(player)]
  }

  // ───────────────────────── 표시 이름 ─────────────────────────
  function sanitizeEquipped(player) {
    var nbt = player.persistentData
    var title = strNbt(nbt, 'profile_title', '')
    if (title && title !== '없음') {
      if (!findTitle(player.server, title) || !hasUnlockedTitle(player, title)) {
        nbt.putString('profile_title', '없음')
      }
    }
  }

  function buildProfileName(player) {
    var nbt = player.persistentData
    var title = stripCodes(strNbt(nbt, 'profile_title', ''))
    var nick = stripCodes(strNbt(nbt, 'profile_nick', String(player.username))) || String(player.username)
    var nickColor = strNbt(nbt, 'profile_nick_color', 'white')

    if (title && title !== '없음') {
      // 칭호 색은 관리자 정의의 고정 색만 쓴다 (profile_title_color 는 읽지 않는다)
      var found = findTitle(player.server, title)
      var titleColor = found ? found.color : 'gold'
      return applyColor(Text.of(`[${title}] `), titleColor).append(applyColor(Text.of(nick), nickColor))
    }
    return applyColor(Text.of(nick), nickColor)
  }

  function applyProfile(player) {
    sanitizeEquipped(player)
    // 예전 유저 선택 칭호 색(profile_title_color)은 버린다 — 정의의 고정 색으로 덮어써서
    // 이 키를 아직 읽는 채팅 확장(Chat_*)·랭킹도 관리자 색을 보게 한다
    safe('title color sync', () => {
      var nbt = player.persistentData
      var want = fixedTitleColor(player.server, strNbt(nbt, 'profile_title', ''))
      if (strNbt(nbt, 'profile_title_color', '') !== want) nbt.putString('profile_title_color', want)
    })
    var display = buildProfileName(player)
    player.setCustomName(display)
    player.setCustomNameVisible(true)
    player.refreshDisplayName()
    try {
      player.refreshTabListName()
    } catch (e) {}
  }

  // ───────────────────────── 닉네임 규칙 ─────────────────────────
  function normNick(raw) {
    return String(raw || '').replace(/\s+/g, ' ').trim()
  }

  function readNickOwners(server) {
    return readList(server.persistentData, 'profile_nick_owner')
  }

  // 닉네임 비교 키 — 기존 저장 방식과 같은 정규화(공백 정리·소문자)
  function nickKeyOf(raw) {
    return normNick(raw).toLowerCase()
  }

  // 공백을 모두 지운 비교 키 — '락 스' 처럼 띄어 쓴 우회까지 잡는다
  function nickCompactKeyOf(raw) {
    return String(raw || '').replace(/\s+/g, '').toLowerCase()
  }

  function isReservedNick(raw) {
    var key = nickKeyOf(raw)
    var compact = nickCompactKeyOf(raw)
    for (var i = 0; i < CONFIG.RESERVED_NICKNAMES.length; i++) {
      var r = CONFIG.RESERVED_NICKNAMES[i]
      if (key === nickKeyOf(r) || compact === nickCompactKeyOf(r)) return true
    }
    return false
  }

  function setNickOwner(server, uuid, username, nick) {
    var lowUser = nickKeyOf(username)
    var lowNick = nickKeyOf(nick || username)
    var list = readNickOwners(server).filter(s => s.substring(s.lastIndexOf('|') + 1) !== uuid)
    list.push(lowUser + '|' + uuid)
    if (lowNick !== lowUser) list.push(lowNick + '|' + uuid)
    writeList(server.persistentData, 'profile_nick_owner', list)
  }

  // 다른 유저가 이미 쓰고 있는 닉네임인지 (자기 자신 uuid 는 제외)
  //   · 서버 저장소 profile_nick_owner 등록부
  //   · 접속 중인 플레이어의 persistentData 'profile_nick'
  //   · 오프라인 유저의 접속 기록 profile_known (접속 중인 유저는 persistentData 가 최신이라 건너뛴다)
  function nickUsedByOther(server, uuid, nick) {
    var key = nickKeyOf(nick)
    if (!key) return false
    var owners = readNickOwners(server)
    for (var i = 0; i < owners.length; i++) {
      var j = owners[i].lastIndexOf('|')
      if (j < 0) continue
      if (owners[i].substring(j + 1) === uuid) continue
      if (nickKeyOf(owners[i].substring(0, j)) === key) return true
    }
    var onlineIds = {}
    var onlineClash = false
    server.players.forEach(p => {
      onlineIds[uuidOf(p)] = true
      if (uuidOf(p) === uuid) return
      var pn = strNbt(p.persistentData, 'profile_nick', String(p.username))
      if (nickKeyOf(pn) === key) onlineClash = true
    })
    if (onlineClash) return true
    var known = readKnown(server)
    for (var k = 0; k < known.length; k++) {
      if (known[k].uuid === uuid) continue
      if (onlineIds[known[k].uuid]) continue
      if (nickKeyOf(known[k].nick || known[k].username) === key) return true
    }
    return false
  }

  // 오류 문구를 돌려주고, 문제 없으면 null
  //   opActor : 예약 닉네임(락스·락이·형락)을 쓸 수 있는 OP 본인/대상 여부
  function checkNick(server, uuid, username, nick, bypassBanned, opActor) {
    if (!CONFIG.NICK_REGEX.test(nick)) return '닉네임은 한글/영문/숫자/_/공백만 쓸 수 있어요 (1~16자).'
    var low = nick.toLowerCase()
    if (!opActor && isReservedNick(nick)) return '해당 닉네임은 관리자(OP)만 사용할 수 있습니다.'
    if (!bypassBanned) {
      for (var i = 0; i < CONFIG.BANNED_NICK_WORDS.length; i++) {
        if (low.indexOf(CONFIG.BANNED_NICK_WORDS[i].toLowerCase()) >= 0) return '사용할 수 없는 단어가 포함되어 있어요.'
      }
    }
    var clash = false
    server.players.forEach(p => {
      if (p.username.toLowerCase() === low && uuidOf(p) !== uuid) clash = true
    })
    // 지금 접속 안 한(과거 접속 기록이 있는) 유저의 아이디도 선점할 수 없다
    if (!clash) {
      var known = findKnownByName(server, nick)
      if (known && known.uuid !== uuid) clash = true
    }
    if (clash) return '다른 유저의 아이디와 같은 닉네임은 쓸 수 없어요.'
    if (nickUsedByOther(server, uuid, nick)) return '이미 사용 중인 닉네임입니다.'
    return null
  }

  function nickCooldownLeft(player) {
    if (isOp(player)) return 0
    var last = player.persistentData.getLong('profile_nick_changed_at')
    var left = CONFIG.NICK_COOLDOWN_SEC * 1000 - (Date.now() - last)
    return left > 0 ? Math.ceil(left / 1000) : 0
  }

  // ───────────────────────── 접속자 기록(오프라인 관리용) ─────────────────────────
  // 한 줄: uuid|username|title|nick|chat|nickColor|titleColor|unlockedCsv|lastSeen
  function snapshotOf(p) {
    var nbt = p.persistentData
    return {
      uuid: uuidOf(p),
      username: String(p.username),
      title: strNbt(nbt, 'profile_title', '없음'),
      nick: strNbt(nbt, 'profile_nick', String(p.username)),
      chatColor: strNbt(nbt, 'profile_chat_color', 'white'),
      nickColor: strNbt(nbt, 'profile_nick_color', 'white'),
      titleColor: '',   // 예전 유저 선택 칭호 색 자리 — 이제 쓰지 않는다 (줄 형식 호환용 빈 칸)
      unlocked: getUnlockedTitles(p),
      lastSeen: Date.now()
    }
  }

  function knownToLine(k) {
    return [k.uuid, k.username, k.title, k.nick, k.chatColor, k.nickColor, k.titleColor, k.unlocked.join(','), k.lastSeen].join('|')
  }

  function lineToKnown(line) {
    var a = line.split('|')
    if (a.length < 9) return null
    return {
      uuid: a[0], username: a[1], title: a[2] || '없음', nick: a[3] || a[1],
      chatColor: a[4] || 'white', nickColor: a[5] || 'white', titleColor: '',   // a[6] 예전 유저 선택 칭호 색 — 읽지 않는다
      unlocked: a[7] ? a[7].split(',') : ['없음'], lastSeen: parseInt(a[8], 10) || 0
    }
  }

  function readKnown(server) {
    var out = []
    readList(server.persistentData, 'profile_known').forEach(l => {
      var k = lineToKnown(l)
      if (k) out.push(k)
    })
    return out
  }

  function writeKnown(server, arr) {
    var list = arr
    if (list.length > CONFIG.MAX_KNOWN) {
      list = list.slice().sort((a, b) => b.lastSeen - a.lastSeen).slice(0, CONFIG.MAX_KNOWN)
    }
    writeList(server.persistentData, 'profile_known', list.map(knownToLine))
  }

  function upsertKnown(player) {
    var server = player.server
    var snap = snapshotOf(player)
    var list = readKnown(server).filter(k => k.uuid !== snap.uuid)
    list.push(snap)
    writeKnown(server, list)
  }

  function findKnownByName(server, name) {
    var low = String(name).toLowerCase()
    var list = readKnown(server)
    for (var i = 0; i < list.length; i++) {
      if (list[i].username.toLowerCase() === low) return list[i]
    }
    return null
  }

  function updateKnown(server, uuid, fn) {
    var list = readKnown(server)
    for (var i = 0; i < list.length; i++) {
      if (list[i].uuid === uuid) { fn(list[i]); break }
    }
    writeKnown(server, list)
  }

  function findOnline(server, name) {
    var low = String(name).toLowerCase()
    var found = null
    server.players.forEach(p => { if (String(p.username).toLowerCase() === low) found = p })
    return found
  }

  // 오프라인 유저에게 줄 변경 사항 대기열: uuid|op|args...
  function addPending(server, uuid, op, args) {
    // 같은 대상의 같은 종류 변경은 최신 것만 남긴다 (대기열 무상한 성장 방지)
    var list = readList(server.persistentData, 'profile_pending').filter(s => {
      var a = s.split('|')
      if (a[0] !== uuid) return true
      if (op === 'U') return a[1] !== 'U'
      return !(a[1] !== 'U' && a[2] === args[0])
    })
    list.push([uuid, op].concat(args).join('|'))
    while (list.length > CONFIG.MAX_PENDING) list.shift()
    writeList(server.persistentData, 'profile_pending', list)
  }

  function adminApplyOnline(target, req) {
    var nbt = target.persistentData
    var server = target.server
    if (req.title !== undefined) {
      // 강제 착용: 그 유저가 이미 쓸 수 있는(보유/기본해금) 칭호 중에서만 끼워줍니다. 지급은 하지 않습니다.
      if (req.title === '없음' || (findTitle(server, req.title) && hasUnlockedTitle(target, req.title))) {
        nbt.putString('profile_title', req.title)
      }
    }
    if (req.nickname !== undefined) {
      var nick = req.nickname || String(target.username)
      nbt.putString('profile_nick', nick)
      setNickOwner(server, uuidOf(target), String(target.username), nick)
    }
    if (req.chatColor !== undefined && isChatColor(req.chatColor)) nbt.putString('profile_chat_color', req.chatColor)
    if (req.nickColor !== undefined && isChatColor(req.nickColor)) nbt.putString('profile_nick_color', req.nickColor)
    applyProfile(target)
    upsertKnown(target)
  }

  function applyPending(player) {
    var server = player.server
    var uuid = uuidOf(player)
    var list = readList(server.persistentData, 'profile_pending')
    if (list.length === 0) return
    var keep = []
    var mine = []
    list.forEach(s => { if (s.indexOf(uuid + '|') === 0) mine.push(s); else keep.push(s) })
    if (mine.length === 0) return
    writeList(server.persistentData, 'profile_pending', keep)
    mine.forEach(s => {
      var a = s.split('|')
      if (a[1] === 'U') {
        // a[4] 는 예전 유저 선택 칭호 색 자리 — 무시한다 (예전 대기열 줄과 형식 호환)
        adminApplyOnline(player, { title: a[2], nickname: a[3], chatColor: a[5], nickColor: a[6] })
      } else if (a[1] === 'G') {
        if (findTitle(server, a[2])) unlockTitle(player, a[2], true, true)
      } else if (a[1] === 'R') {
        lockTitle(player, a[2])
      }
    })
    player.tell(Text.yellow('접속 전에 관리자가 변경한 프로필 내용이 적용되었습니다: ').append(buildProfileName(player)))
  }

  // ───────────────────────── 관리자 로그 ─────────────────────────
  function logAction(server, text) {
    var line = ts() + ' ' + text
    console.info('[Profile] ' + text)
    var list = readList(server.persistentData, 'profile_log')
    list.push(line)
    while (list.length > CONFIG.MAX_LOG) list.shift()
    writeList(server.persistentData, 'profile_log', list)
  }

  // ───────────────────────── 프로필 저장(본인) ─────────────────────────
  // req 의 항목 중 undefined 인 것은 현재 값을 유지합니다.
  function selfSave(player, req) {
    var nbt = player.persistentData
    var server = player.server
    var op = isOp(player)
    var now = Date.now()

    if (!op && now - nbt.getLong('profile_last_save') < CONFIG.SAVE_COOLDOWN_MS) {
      return { ok: false, msg: '너무 빨라요. 잠시 후 다시 시도해 주세요.' }
    }

    var curTitle = strNbt(nbt, 'profile_title', '없음')
    var title = req.title !== undefined ? req.title : curTitle
    if (!findTitle(server, title)) return { ok: false, msg: `존재하지 않는 칭호입니다: ${title}` }
    if (!hasUnlockedTitle(player, title)) return { ok: false, msg: `잠겨 있는 칭호입니다: ${title}` }

    var chatColor = req.chatColor !== undefined ? req.chatColor : strNbt(nbt, 'profile_chat_color', 'white')
    if (!isChatColor(chatColor)) return { ok: false, msg: '사용할 수 없는 채팅 색입니다.' }

    var nickColor = req.nickColor !== undefined ? req.nickColor : strNbt(nbt, 'profile_nick_color', 'white')
    if (!isChatColor(nickColor)) nickColor = strNbt(nbt, 'profile_nick_color', 'white')

    var curNick = strNbt(nbt, 'profile_nick', String(player.username))
    var nick = req.nickname !== undefined ? normNick(req.nickname) : curNick
    if (nick.length === 0) nick = String(player.username)

    var nickChanged = nick !== curNick
    if (nickChanged) {
      var cd = nickCooldownLeft(player)
      if (cd > 0) return { ok: false, msg: `닉네임은 ${cd}초 뒤에 다시 바꿀 수 있어요.` }
    }
    // 닉네임을 바꿀 때는 전체 규칙 검사, 같은 닉네임을 유지해 저장할 때도 OP 전용 예약 닉네임은 막는다
    if (nickChanged || (!op && isReservedNick(nick))) {
      var err = checkNick(server, uuidOf(player), String(player.username), nick, op, op)
      if (err) return { ok: false, msg: err }
    }

    nbt.putString('profile_title', title)
    nbt.putString('profile_nick', nick)
    nbt.putString('profile_chat_color', chatColor)
    nbt.putString('profile_nick_color', nickColor)
    nbt.putLong('profile_last_save', now)
    if (nickChanged) {
      nbt.putLong('profile_nick_changed_at', now)
      setNickOwner(server, uuidOf(player), String(player.username), nick)
    }
    applyProfile(player)
    return { ok: true, chatColor: chatColor }
  }

  function tellSaved(player, chatColor) {
    player.tell(
      Text.green('프로필이 변경되었습니다: ')
        .append(buildProfileName(player))
        .append(Text.gray(' | 채팅색: '))
        .append(applyColor(Text.of('가나다 ABC'), chatColor))
    )
  }

  // ───────────────────────── 칭호 정의 검증 ─────────────────────────
  function idExists(kind, id) {
    try {
      if (!McRegistries) return true
      var rl = McResourceLocation.parse(fullId(id))
      if (kind === 'block') return !!McRegistries.BLOCK.containsKey(rl)
      if (kind === 'entity') return !!McRegistries.ENTITY_TYPE.containsKey(rl)
      if (kind === 'item') return !!McRegistries.ITEM.containsKey(rl)
      if (kind === 'block_or_item') return !!(McRegistries.BLOCK.containsKey(rl) || McRegistries.ITEM.containsKey(rl))
      if (kind === 'stat') return !!McRegistries.CUSTOM_STAT.containsKey(rl)
      return true
    } catch (e) {
      return true
    }
  }

  function validateCond(condRaw) {
    var cp = String(condRaw || '').trim().split('@')
    var def = COND_DEFS[cp[0]]
    if (!def) return { err: '알 수 없는 조건 타입입니다.' }
    var target = ''
    var countStr
    if (def.needsTarget) {
      target = String(cp[1] || '').trim().toLowerCase()
      countStr = cp[2]
      if (!/^[a-z0-9_.\-\/:]+$/.test(target)) return { err: '대상 ID 형식이 올바르지 않습니다. (소문자/숫자/_/./-/:/ 만 가능)' }
      if (!idExists(def.reg, target)) return { err: `존재하지 않는 ID 입니다: ${target}` }
    } else {
      countStr = cp[1]
    }
    var count = parseInt(countStr || def.defaultCount || '1', 10)
    if (isNaN(count) || count < 1 || count > CONFIG.MAX_COUNT) return { err: `수량은 1 ~ ${CONFIG.MAX_COUNT} 사이여야 합니다.` }
    return { cond: def.needsTarget ? `${def.id}@${target}@${count}` : `${def.id}@${count}` }
  }

  function cleanTitleName(raw) {
    return stripCodes(String(raw || '')).replace(/[\|,@]/g, '').replace(/\s+/g, ' ').trim()
  }

  // 칭호 추가/수정 요청 검증 → { err } 또는 { def }
  function validateTitleDef(data, existingName) {
    var name = existingName !== undefined ? existingName : cleanTitleName(data.getString('name'))
    if (name.length === 0) return { err: '칭호 이름을 입력해 주세요.' }
    if (name.length > 12) name = name.substring(0, 12)
    if (name === '없음') return { err: "'없음'은 사용할 수 없는 이름입니다." }

    var color = String(data.getString('color') || 'gold')
    if (!isTitleColor(color)) color = 'gold'

    var mode = String(data.getString('mode') || 'free')
    if (MODE_IDS.indexOf(mode) < 0) return { err: '알 수 없는 해금 방식입니다.' }

    var cond = 'none'
    if (mode === 'cond') {
      var v = validateCond(data.getString('cond'))
      if (v.err) return { err: v.err }
      cond = v.cond
    }
    var icon = String(data.getString('icon') || '').split('|').join('').trim()
    if (icon) {
      if (!idExists('item', icon)) return { err: `존재하지 않는 아이콘 아이템입니다: ${icon}` }
      icon = fullId(icon)
    }
    var desc = String(data.getString('desc') || '').split('|').join('').replace(/[\r\n]/g, ' ').trim().substring(0, 40)
    var hidden = String(data.getString('hidden') || '0') === '1'
    // 8번째 칸 color2 (보조 색・선택) — 빈 값/없음/모르는 값(예전 grade 문자열 포함) → '' = 단색 기본
    var color2Raw = String(data.getString('color2') || '').trim()
    var color2 = (color2Raw && isTitleColor(color2Raw)) ? color2Raw : ''
    var def = { name: name, color: color, color2: color2, mode: mode, cond: cond, icon: icon, desc: desc, hidden: hidden }
    return { def: def }
  }

  // ───────────────────────── 관리 UI 데이터 ─────────────────────────
  // 관리 UI 유저 한 줄: 이름|칭호|닉|채팅색|닉색|해금목록|온라인  (칭호 색은 칭호 정의 고정이라 싣지 않는다)
  function playerLine(name, title, nick, chat, nickColor, unlocked, online) {
    return [name, title, nick, chat, nickColor, unlocked.join(','), online ? '1' : '0'].join('|')
  }

  function buildManagePayload(admin) {
    var server = admin.server
    var titles = getTitles(server)
    var lines = []
    var onlineIds = {}
    server.players.forEach(p => {
      var s = snapshotOf(p)
      onlineIds[s.uuid] = true
      lines.push(playerLine(s.username, s.title, s.nick, s.chatColor, s.nickColor, s.unlocked, true))
    })
    readKnown(server)
      .filter(k => !onlineIds[k.uuid])
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, CONFIG.MAX_OFFLINE_LISTED)
      .forEach(k => {
        lines.push(playerLine(k.username, k.title, k.nick, k.chatColor, k.nickColor, k.unlocked, false))
      })
    return {
      titles: titles.map(t => `${t.name}|${t.color}|${t.mode}|${t.cond}|${t.icon || ''}|${t.desc || ''}|${t.hidden ? '1' : '0'}|${t.color2 || ''}`),
      players: lines
    }
  }

  function sendManage(admin, isOpen) {
    admin.sendData(isOpen ? 'profile:open_manage' : 'profile:manage_refresh', buildManagePayload(admin))
  }

  function openProfile(player) {
    var nbt = player.persistentData
    var titles = getTitles(player.server)
    var unl = getUnlockedSet(player)
    player.sendData('profile:open', {
      title: strNbt(nbt, 'profile_title', '없음'),
      nickname: strNbt(nbt, 'profile_nick', String(player.username)),
      chatColor: strNbt(nbt, 'profile_chat_color', 'white'),
      nickColor: strNbt(nbt, 'profile_nick_color', 'white'),
      nickCd: nickCooldownLeft(player),
      titles: titles.map(t => {
        var has = unl.has(t.name)
        if (t.hidden && !has) return '???|gray|locked|none|0||||1'
        // 10번째 칸 = 트래커 종류(cond · fish · admin), 11번째 칸 = 받은 안내 문구(fish)
        // 12번째 칸 = color2 (2색 반짝임 보조 색 — 없으면 빈 값 · 예전 클라는 11칸까지만 읽는다)
        //   (예전 9칸 그대로 읽어도 되는 덧붙임 — 앞 9칸 의미는 v18 그대로)
        var tr = trackInfo(player, t, unl)
        return `${t.name}|${t.color}|${t.mode}|${t.cond}|${has ? '1' : '0'}|${has ? '' : tr.progress}|${t.icon || ''}|${t.desc || ''}|${t.hidden ? '1' : '0'}|${tr.kind}|${tr.how}|${t.color2 || ''}`
      })
    })
  }

  function recheckOnline(server, doCheck) {
    server.players.forEach(p => {
      safe('recheck', () => {
        sanitizeEquipped(p)
        if (doCheck !== false) checkAll(p)
        applyProfile(p)
      })
    })
  }

  // ───────────────────────── 명령어 ─────────────────────────

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands

    event.register(
      Commands.literal('프로필')
        .executes(ctx => {
          var p0 = ctx.source.getPlayerOrException()
          if (packetAllowed(p0, 'open', 500)) openProfile(p0)
          return 1
        })
        .then(
          Commands.literal('관리')
            .requires(source => source.hasPermission(CONFIG.OP_LEVEL))
            .executes(ctx => {
              sendManage(ctx.source.getPlayerOrException(), true)
              return 1
            })
        )
        .then(
          Commands.literal('로그')
            .requires(source => source.hasPermission(CONFIG.OP_LEVEL))
            .executes(ctx => {
              var p = ctx.source.getPlayerOrException()
              var list = readList(p.server.persistentData, 'profile_log')
              p.tell(Text.gold(`── 프로필 관리 로그 (최근 ${Math.min(10, list.length)}건) ──`))
              list.slice(-10).forEach(l => p.tell(Text.gray(l)))
              return 1
            })
        )
        .then(
          Commands.literal('재검사')
            .requires(source => source.hasPermission(CONFIG.OP_LEVEL))
            .executes(ctx => {
              var p = ctx.source.getPlayerOrException()
              recheckOnline(p.server)
              p.tell(Text.green('접속 중인 모든 유저의 칭호 조건을 다시 검사했습니다.'))
              return 1
            })
        )
    )
  })

  // ───────────────────────── 네트워크 핸들러 ─────────────────────────
  NetworkEvents.dataReceived('profile:save', event => {
    var player = event.player
    if (!packetAllowed(player, 'save', 400)) return
    var req = {
      title: String(event.data.getString('title') || '없음'),
      nickname: String(event.data.getString('nickname') || ''),
      chatColor: String(event.data.getString('chatColor') || 'white'),
      nickColor: String(event.data.getString('nickColor') || 'white')
    }
    var r = selfSave(player, req)
    if (r.ok) tellSaved(player, r.chatColor)
    else player.tell(Text.red(r.msg))
  })

  NetworkEvents.dataReceived('profile:add_title', event => {
    var admin = event.player
    if (!isOp(admin)) return
    if (!packetAllowed(admin, 'admin', 1000)) return
    var server = admin.server
    var v = validateTitleDef(event.data, undefined)
    if (v.err) { admin.tell(Text.red(v.err)); sendManage(admin, false); return }

    var titles = getTitles(server).slice()
    if (titles.some(t => t.name === v.def.name)) {
      admin.tell(Text.red(`이미 존재하는 칭호입니다: ${v.def.name}`))
      sendManage(admin, false)
      return
    }
    if (titles.length >= CONFIG.MAX_TITLES) {
      admin.tell(Text.red('칭호는 최대 ' + CONFIG.MAX_TITLES + '개까지 만들 수 있어요.'))
      sendManage(admin, false)
      return
    }
    if (!v.def.color2) v.def.color2 = ''
    titles.push(v.def)
    saveTitles(server, titles)
    recheckOnline(server, v.def.mode === 'cond')
    logAction(server, `${admin.username} 칭호 추가 [${v.def.name}] ${v.def.mode} ${v.def.cond}${v.def.color2 ? ' 반짝 ' + v.def.color + '↔' + v.def.color2 : ' 단색 ' + v.def.color}`)
    admin.tell(Text.green('새 칭호가 추가되었습니다: ').append(applyColor(Text.of(`[${v.def.name}]`), v.def.color)))
    sendManage(admin, false)
  })

  NetworkEvents.dataReceived('profile:edit_title', event => {
    var admin = event.player
    if (!isOp(admin)) return
    if (!packetAllowed(admin, 'admin', 1000)) return
    var server = admin.server
    var name = String(event.data.getString('name') || '')
    if (!name || name === '없음') return
    var titles = getTitles(server).slice()
    var idx = titles.findIndex(t => t.name === name)
    if (idx < 0) { admin.tell(Text.red(`존재하지 않는 칭호입니다: ${name}`)); sendManage(admin, false); return }

    var v = validateTitleDef(event.data, name)
    if (v.err) { admin.tell(Text.red(v.err)); sendManage(admin, false); return }

    var wasCond = titles[idx].mode === 'cond'
    if (!v.def.color2) v.def.color2 = ''
    titles[idx] = v.def
    saveTitles(server, titles)
    recheckOnline(server, wasCond || v.def.mode === 'cond')
    logAction(server, `${admin.username} 칭호 수정 [${name}] ${v.def.mode} ${v.def.cond}${v.def.color2 ? ' 반짝 ' + v.def.color + '↔' + v.def.color2 : ' 단색 ' + v.def.color}`)
    admin.tell(Text.green('칭호를 수정했습니다: ').append(applyColor(Text.of(`[${name}]`), v.def.color)))
    sendManage(admin, false)
  })

  NetworkEvents.dataReceived('profile:remove_title', event => {
    var admin = event.player
    if (!isOp(admin)) return
    if (!packetAllowed(admin, 'admin', 1000)) return
    var server = admin.server
    var name = String(event.data.getString('name') || '')
    if (!name || name === '없음') return

    saveTitles(server, getTitles(server).filter(t => t.name !== name))

    var purge = readList(server.persistentData, 'profile_purge')
    purge.push(Date.now() + '|' + name)
    while (purge.length > 200) purge.shift()
    writeList(server.persistentData, 'profile_purge', purge)

    server.players.forEach(p => {
      safe('purge', () => {
        applyPurge(p)
        applyProfile(p)
      })
    })

    logAction(server, `${admin.username} 칭호 삭제 [${name}]`)
    admin.tell(Text.yellow(`칭호가 삭제되었습니다: [${name}]`))
    sendManage(admin, false)
  })

  NetworkEvents.dataReceived('profile:admin_update_player', event => {
    var admin = event.player
    if (!isOp(admin)) {
      admin.tell(Text.red('관리자(OP) 권한이 없어요.'))
      return
    }
    if (!packetAllowed(admin, 'admin', 500)) return
    try {
    var server = admin.server

    var targetName = String(event.data.getString('targetName') || '').trim()
    var title = String(event.data.getString('title') || '없음')
    var nickname = normNick(event.data.getString('nickname'))
    var chatColor = String(event.data.getString('chatColor') || 'white')
    var nickColor = String(event.data.getString('nickColor') || 'white')

    if (!findTitle(server, title)) { admin.tell(Text.red(`존재하지 않는 칭호입니다: ${title}`)); sendManage(admin, false); return }
    if (!isChatColor(chatColor)) { admin.tell(Text.red('사용할 수 없는 채팅 색입니다.')); sendManage(admin, false); return }
    if (!isChatColor(nickColor)) nickColor = 'white'

    var target = findOnline(server, targetName)
    if (target) {
      if (!hasUnlockedTitle(target, title)) {
        admin.tell(Text.red(`${target.username} 님이 사용할 수 있는 칭호가 아니에요: [${title}] (먼저 아래 목록에서 지급하세요)`))
        sendManage(admin, false)
        return
      }
      var curNick = strNbt(target.persistentData, 'profile_nick', String(target.username))
      if (nickname.length === 0) nickname = String(target.username)
      if (nickname !== curNick) {
        // 예약 닉네임은 OP 본인(대상이 OP)에게만 허용, 중복 검사는 그대로 적용
        var err = checkNick(server, uuidOf(target), String(target.username), nickname, true, isOp(target))
        if (err) { admin.tell(Text.red(err)); sendManage(admin, false); return }
      }
      adminApplyOnline(target, { title: title, nickname: nickname, chatColor: chatColor, nickColor: nickColor })
      logAction(server, `${admin.username} → ${target.username} 프로필 변경 (착용 칭호 ${title}, 닉네임 ${nickname})`)
      admin.tell(Text.green(`${target.username} 님의 프로필을 변경했습니다: `).append(buildProfileName(target)))
      if (uuidOf(target) !== uuidOf(admin)) {
        target.tell(Text.yellow('관리자에 의해 프로필이 변경되었습니다: ').append(buildProfileName(target)))
      }
      sendManage(admin, false)
      return
    }

    var k = findKnownByName(server, targetName)
    if (!k) { admin.tell(Text.red(`알 수 없는 플레이어입니다: ${targetName}`)); sendManage(admin, false); return }
    var titleDef = findTitle(server, title)
    var usable = (title === '없음') || (titleDef && titleDef.mode === 'free') || k.unlocked.indexOf(title) >= 0
    if (!usable) {
      admin.tell(Text.red(`${k.username} 님이 사용할 수 있는 칭호가 아니에요: [${title}] (먼저 아래 목록에서 지급하세요)`))
      sendManage(admin, false)
      return
    }
    if (nickname.length === 0) nickname = k.username
    if (nickname !== k.nick) {
      // 오프라인 대상은 OP 여부를 확인할 수 없어 예약 닉네임을 허용하지 않는다 (관리자 본인 계정이면 허용)
      var offlineOp = (k.uuid === uuidOf(admin)) && isOp(admin)
      var err2 = checkNick(server, k.uuid, k.username, nickname, true, offlineOp)
      if (err2) { admin.tell(Text.red(err2)); sendManage(admin, false); return }
    }
    setNickOwner(server, k.uuid, k.username, nickname)
    updateKnown(server, k.uuid, rec => {
      rec.title = title
      rec.nick = nickname
      rec.chatColor = chatColor
      rec.nickColor = nickColor
      rec.titleColor = ''
    })
    // 대기열 'U' 형식 유지: uuid|U|칭호|닉|(예전 titleColor 자리=빈 값)|채팅색|닉색
    addPending(server, k.uuid, 'U', [title, nickname, '', chatColor, nickColor])
    logAction(server, `${admin.username} → ${k.username}(오프라인) 프로필 변경 예약 (칭호 ${title}, 닉네임 ${nickname})`)
    admin.tell(Text.yellow(`${k.username} 님은 오프라인이에요. 다음 접속 때 적용됩니다.`))
    sendManage(admin, false)
    } catch (e) {
      console.error('[Profile] admin_update_player error: ' + e)
      admin.tell(Text.red('프로필 저장 중 오류: ' + e))
    }
  })

  NetworkEvents.dataReceived('profile:admin_toggle_unlock', event => {
    var admin = event.player
    if (!isOp(admin)) return
    if (!packetAllowed(admin, 'admin', 500)) return
    var server = admin.server

    var targetName = String(event.data.getString('targetName') || '').trim()
    var titleName = String(event.data.getString('titleName') || '').trim()
    var grant = event.data.getBoolean('grant')

    var def = findTitle(server, titleName)
    if (!def || titleName === '없음') { admin.tell(Text.red(`존재하지 않는 칭호입니다: ${titleName}`)); sendManage(admin, false); return }
    if (def.mode === 'free') { admin.tell(Text.yellow('기본 해금 칭호는 회수할 수 없어요.')); sendManage(admin, false); return }

    var target = findOnline(server, targetName)
    if (target) {
      if (grant) {
        unlockTitle(target, titleName, false, true)
        admin.tell(Text.green(`${target.username} 님에게 [${titleName}] 칭호를 지급했습니다.`))
      } else {
        lockTitle(target, titleName)
        admin.tell(Text.yellow(`${target.username} 님의 [${titleName}] 칭호를 회수했습니다.`))
        if (uuidOf(target) !== uuidOf(admin)) target.tell(Text.yellow(`관리자가 칭호를 회수했습니다: [${titleName}]`))
      }
      logAction(server, `${admin.username} → ${target.username} 칭호 ${grant ? '지급' : '회수'} [${titleName}]`)
      sendManage(admin, false)
      return
    }

    var k = findKnownByName(server, targetName)
    if (!k) { admin.tell(Text.red(`알 수 없는 플레이어입니다: ${targetName}`)); sendManage(admin, false); return }
    updateKnown(server, k.uuid, rec => {
      var i = rec.unlocked.indexOf(titleName)
      if (grant && i < 0) rec.unlocked.push(titleName)
      if (!grant && i >= 0) rec.unlocked.splice(i, 1)
      if (!grant && rec.title === titleName) rec.title = '없음'
    })
    addPending(server, k.uuid, grant ? 'G' : 'R', [titleName])
    logAction(server, `${admin.username} → ${k.username}(오프라인) 칭호 ${grant ? '지급' : '회수'} 예약 [${titleName}]`)
    admin.tell(Text.yellow(`${k.username} 님은 오프라인이에요. 다음 접속 때 ${grant ? '지급' : '회수'}됩니다.`))
    sendManage(admin, false)
  })

  // ───────────────────────── 자동 해금 이벤트 ─────────────────────────
  // 1) 블록 채굴
  BlockEvents.broken(event => {
    var player = event.player
    if (!isCountable(player)) return
    var nbt = player.persistentData
    nbt.putInt('stat_mined_blocks', nbt.getInt('stat_mined_blocks') + 1)

    var idx = getIndex(player.server)
    var list = idx.byType.mine_block
    var toCheck = idx.byType.mine_count ? idx.byType.mine_count.slice() : []
    if (list) {
      var blockId = String(event.block.id)
      var seen = {}
      list.forEach(e => {
        if (!blockMatches(blockId, e.target)) return
        if (!seen[e.target]) {
          seen[e.target] = true
          bump(player, 'stat_blk_', e.target)
        }
        toCheck.push(e)
      })
    }
    checkEntries(player, toCheck)
  })

  // 2) 몹 처치 / 사망
  EntityEvents.death(event => {
    if (event.entity && event.entity.isPlayer()) {
      var dead = event.entity
      if (!dead.isFake()) {
        var dNbt = dead.persistentData
        dNbt.putInt('stat_deaths', dNbt.getInt('stat_deaths') + 1)
        checkEntries(dead, getIndex(dead.server).byType.death_count)
      }
    }

    // 1.21.1 의 source 는 DamageSource 원본 — source.actual 대신 getEntity()/getDirectEntity()
    var killer = null
    try { killer = event.source.getEntity() } catch (e0) { killer = null }
    var direct = null
    if (!killer) { try { direct = event.source.getDirectEntity() } catch (e1) { direct = null } }
    if (!killer && direct) killer = direct
    if (!killer || !killer.isPlayer() || !isCountable(killer)) return

    var kNbt = killer.persistentData
    var isMob = event.entity.isMonster()
    if (isMob) kNbt.putInt('stat_mob_kills', kNbt.getInt('stat_mob_kills') + 1)

    var idx = getIndex(killer.server)
    var toCheck = []
    if (isMob && idx.byType.kill_count) toCheck = idx.byType.kill_count.slice()
    var list = idx.byType.kill_entity
    if (list) {
      var entityType = String(event.entity.type)
      var seen = {}
      list.forEach(e => {
        if (!matchId(entityType, e.target)) return
        if (!seen[e.target]) {
          seen[e.target] = true
          bump(killer, 'stat_mob_', e.target)
        }
        toCheck.push(e)
      })
    }
    checkEntries(killer, toCheck)
  })

  // 3) 아이템 보유
  PlayerEvents.inventoryChanged(event => {
    var player = event.player
    if (!isCountable(player)) return
    var list = getIndex(player.server).byType.has_item
    if (!list) return
    var itemId = String(event.item.id)
    var matched = list.filter(e => matchId(itemId, e.target))
    if (matched.length > 0) checkEntries(player, matched)
  })

  // 4) 블록 설치
  BlockEvents.placed(event => {
    var player = event.player
    if (!isCountable(player)) return
    var list = getIndex(player.server).byType.place_block
    if (!list) return
    var blockId = String(event.block.id)
    var seen = {}
    var matched = []
    list.forEach(e => {
      if (!matchId(blockId, e.target)) return
      if (!seen[e.target]) {
        seen[e.target] = true
        bump(player, 'stat_plc_', e.target)
      }
      matched.push(e)
    })
    checkEntries(player, matched)
  })

  // 5) 아이템 사용(우클릭)
  ItemEvents.rightClicked(event => {
    var player = event.player
    if (!isCountable(player)) return
    var list = getIndex(player.server).byType.use_item
    if (!list) return
    var itemId = String(event.item.id)
    var seen = {}
    var matched = []
    list.forEach(e => {
      if (!matchId(itemId, e.target)) return
      if (!seen[e.target]) {
        seen[e.target] = true
        bump(player, 'stat_use_', e.target)
      }
      matched.push(e)
    })
    checkEntries(player, matched)
  })

  // 6) 1초마다: 레벨 / 차원 / 플레이타임 / 각종 통계
  PlayerEvents.tick(event => {
    var player = event.player
    if (!player || player.age % 20 !== 0 || player.isFake()) return
    if (!isCountable(player)) return // 크리에이티브/관전에서는 레벨·차원 기록도 쌓지 않는다

    var nbt = player.persistentData
    var lv = player.experienceLevel
    if (lv > nbt.getInt('stat_max_level')) nbt.putInt('stat_max_level', lv)
    recordDim(player)

    var idx = getIndex(player.server)
    if (idx.tick.length === 0) return
    checkEntries(player, idx.tick)
  })

  // 7) 발전과제
  PlayerEvents.advancement(event => {
    var player = event.player
    if (!player) return
    var list = getIndex(player.server).byType.advancement
    if (!list) return
    var advId = String(event.advancement.id)
    checkEntries(player, list.filter(e => matchId(advId, e.target)))
  })

  // ───────────────────────── 채팅 / 접속 ─────────────────────────
  PlayerEvents.chat(event => {
    if (!CONFIG.CHAT_FORMAT_ENABLED) return
    var player = event.player
    if (!player) return

    var chatColor = strNbt(player.persistentData, 'profile_chat_color', 'white')
    var rawMsg = stripCodes(String(event.message))

    var nameComp = buildProfileName(player)
    try {
      // 호버 툴팁은 첫 줄([칭호] 닉네임 (아이디))만 — 착용 칭호·보유 칭호 줄은 표시하지 않는다
      // (아이디)는 Chat_Client_v1.js nameFromHover 폴백이 읽으므로 유지한다
      var hoverComp = buildProfileName(player)
        .append(Text.darkGray(` (${player.username})`))

      nameComp = nameComp.hover(hoverComp)
    } catch (e) {}

    // 이름 칸에 아이디를 심는다 — 채팅에서 이름 우클릭 메뉴의 대상이 된다
    nameComp = withInsertion(nameComp, String(player.username))

    // 줄 맨 앞에 분류 표식 (본문은 이 표식을 물려받아 우클릭 대상이 되지 않는다)
    //   빈 루트(Text.of(''))의 표식만 심으면 전송 과정에서 표식이 떨어져 클라이언트가 이 줄을
    //   '시스템'으로 분류할 수 있다(파티 채팅에서 같은 일을 겪어 접두사 조각에도 표식을 단다).
    //   그래서 보이는 조각(구분자·본문)에도 같은 표식을 함께 심는다 — 이름 칸은 아이디 표식(우클릭 대상)을 쓴다.
    var formatted = withInsertion(Text.of(''), 'chat:player')
    var sepComp = withInsertion(Text.gray(' : '), 'chat:player')
    var bodyComp = withInsertion(applyColor(Text.of(rawMsg), chatColor), 'chat:player')
    formatted = formatted
      .append(nameComp)
      .append(sepComp)
      .append(bodyComp)

    player.server.tell(formatted)
    event.cancel()
  })

  // 기존 유저의 누적 통계를 바닐라 통계로 1회 보정
  function seedTotals(player) {
    var nbt = player.persistentData
    if (nbt.getInt('stat_seeded') >= 2) return
    safe('seedTotals', () => {
      if (!McRegistries) return
      var stats = player.getStats()
      var mined = 0
      var kills = 0
      var it = McRegistries.BLOCK.iterator()
      while (it.hasNext()) mined += stats.getBlocksMined(it.next())
      var it2 = McRegistries.ENTITY_TYPE.iterator()
      while (it2.hasNext()) {
        var et = it2.next()
        if (String(et.getCategory()).toLowerCase() === 'monster') kills += stats.getKilled(et)
      }
      nbt.putInt('stat_mined_blocks', Math.max(nbt.getInt('stat_mined_blocks'), mined))
      nbt.putInt('stat_mob_kills', Math.max(nbt.getInt('stat_mob_kills'), kills))
    })
    nbt.putInt('stat_seeded', 2)
  }

  PlayerEvents.loggedIn(event => {
    var player = event.player
    if (!player) return
    var nbt = player.persistentData

    safe('purge', () => applyPurge(player))
    // (예전 v8 칭호 색 gold 되돌림 마이그레이션은 없앴다 — 칭호 색은 이제 항상 정의의 고정 색이고,
    //  applyProfile 의 'title color sync' 가 예전 profile_title_color 값을 정의 색으로 덮어쓴다)
    safe('nick reclaim', () => {
      // 내 아이디를 닉네임으로 선점한 기록이 있으면 회수하고,
      // 내 닉네임이 다른 접속 기록 유저의 아이디와 같으면 아이디로 되돌린다 (사칭 방지)
      var myLow = String(player.username).toLowerCase()
      var owners = readNickOwners(player.server).filter(e => {
        var j = e.lastIndexOf('|')
        return !(e.substring(0, j) === myLow && e.substring(j + 1) !== uuidOf(player))
      })
      writeList(player.server.persistentData, 'profile_nick_owner', owners)
      var myNick = strNbt(nbt, 'profile_nick', String(player.username))
      if (myNick.toLowerCase() !== myLow) {
        var victim = findKnownByName(player.server, myNick)
        if (victim && victim.uuid !== uuidOf(player)) {
          nbt.putString('profile_nick', String(player.username))
          player.tell(Text.yellow('닉네임이 다른 유저의 아이디와 같아 아이디로 되돌렸습니다. /프로필 에서 다시 정해 주세요.'))
        }
      }
    })
    safe('prune titles', () => {
      // 삭제된 칭호 이름이 해금/회수 목록에 무상한으로 남지 않게 정리
      var valid = {}
      getTitles(player.server).forEach(t => { valid[t.name] = true })
      writeList(nbt, 'profile_unlocked', readList(nbt, 'profile_unlocked').filter(n => valid[n]))
      writeList(nbt, 'profile_revoked', readList(nbt, 'profile_revoked').filter(n => valid[n]))
      delete cache.unlocked[uuidOf(player)]
      delete cache.revoked[uuidOf(player)]
    })
    safe('nick registry', () => setNickOwner(player.server, uuidOf(player), String(player.username), strNbt(nbt, 'profile_nick', String(player.username))))
    safe('pending', () => applyPending(player))
    safe('seed', () => seedTotals(player))
    safe('apply', () => applyProfile(player))
    safe('dim', () => recordDim(player))
    safe('check', () => checkAll(player))
    safe('known', () => upsertKnown(player))
  })

  PlayerEvents.loggedOut(event => {
    var player = event.player
    if (!player) return
    safe('logout', () => {
      upsertKnown(player)
      delete cache.unlocked[uuidOf(player)]
      delete cache.revoked[uuidOf(player)]
    })
  })

  PlayerEvents.respawned(event => {
    var player = event.player
    if (!player) return
    safe('respawn', () => applyProfile(player))
  })

  // ───────────────────────── 다른 서버 스크립트용 칭호 지급 다리 (2027-01-02) ─────────────────────────
  //   도감(Codex) 마일스톤 보상처럼 다른 시스템이 /프로필 칭호를 즉시 지급할 때 쓴다.
  //   persistentData(profile_titles · profile_unlocked)를 직접 고치면 캐시(cache.unlocked)가 낡아
  //   /프로필 에 잠긴 칭호로 보이므로, 반드시 이 다리를 통해 unlockTitle 로 해금한다.
  //   · ensureDef(server, name, color, color2, desc) — 없을 때만 잠금(지급) 칭호를 정의에 추가
  //   · grant(player, name, silent) — 아직 없으면 1회 해금 (이미 있으면 false · 중복 지급 0)
  try {
    if (SHARED && SHARED.TitleApi) {
      SHARED.TitleApi.ensureDef = function (server, name, color, color2, desc) {
        if (!server) return false
        var nm = String(name || '')
        if (!nm) return false
        var titles = getTitles(server).slice()
        for (var i = 0; i < titles.length; i++) if (titles[i].name === nm) return false
        var c2 = (color2 && isTitleColor(String(color2))) ? String(color2) : ''
        titles.push({ name: nm, color: String(color || 'gold'), mode: 'locked', cond: 'none', icon: '', desc: String(desc || ''), hidden: false, color2: c2 })
        saveTitles(server, titles)
        return true
      }
      SHARED.TitleApi.hasDef = function (server, name) {
        return !!findTitle(server, String(name || ''))
      }
      SHARED.TitleApi.grant = function (player, name, silent) {
        if (!player || !player.server) return false
        var nm = String(name || '')
        if (!nm || !findTitle(player.server, nm)) return false
        return unlockTitle(player, nm, silent !== false, true)
      }
    }
  } catch (eTitleApi) { console.error('[Profile] TitleApi 준비 실패: ' + eTitleApi) }
})()
