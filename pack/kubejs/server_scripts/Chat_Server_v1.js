// kubejs/server_scripts/Chat_Server_v1.js
// 채팅 확장 서버 — ① 이름 우클릭 메뉴 조회(chat:who) ② 파티 초대(chat:invite) ③ 파티 채팅(chat:party_msg · /파티) ④ 귓속말(chat:whisper_msg · /귓속말 · /답장)
//
// 필요 파일
//   kubejs/client_scripts/Chat_Client_v1.js   (탭·우클릭 팝업 화면)
//   kubejs/server_scripts/Profile_Server_v18.js (칭호·닉네임 데이터 — v17 은 지운다)
//   kubejs/startup_scripts/Life_Shared_v3.js  (생활 6종 단계 — 없으면 생활 정보만 빼고 동작)
//   kubejs/startup_scripts/Profile_Shared_v1.js (색 이름표)
//   FTB Teams(dev.ftb.mods.ftbteams) — 있으면 파티 기능 사용, 없으면 파티 관련만 안내하고 나머지는 그대로
//
// 패킷
//   C→S  chat:who      { name }            상대 정보 조회 (채팅 이름 우클릭)
//   S→C  chat:who_res  { ok, self, name, nick, title, titleColor, titleColor2, nickColor, life, tier, skills,
//                        play, party, partyN, same, canInvite, owned, ownedMax }   (self = 본인 조회 · titleColor=color1 · titleColor2=color2(없으면 ''))
//   C→S  chat:invite   { name }            FTB Teams 파티 초대
//   C→S  chat:party_msg{ msg }             파티에게만 보내는 채팅
//   C→S  chat:whisper_msg{ msg }           마지막 귓속말 상대에게 보내는 채팅 (귓속말 탭 입력)
//   S→C  chat:whisper_peer{ name, nick }   마지막 귓속말 상대 알림 (귓속말 탭 안내 표시용)
//   C→S  chat:title_defs { }               관리자 칭호 정의(고정 색 color1·color2) 요청
//   S→C  chat:title_grades{ map }          { 칭호: "color1|color2" } JSON 문자열 (color2 '' = 단색 기본)
//   C→S  chat:con_sync   { }               보유 콘 팩 요청
//   S→C  chat:con_owned_res{ owned }       보유 콘 팩 id 목록 ("a,b" · free:true 팩은 항상 포함 · 미구매 유료 팩은 빠짐 · 없으면 "")
//   C→S  chat:con        { pack, idx, tab?, target? }
//                                          보유한 콘 보내기 (서버가 보유 검증 후 기록·발행)
//                                          tab: 'all'(기본·전체 발행) · 'party'(파티원에게만) · 'whisper'(target·마지막 귓속말 상대+본인에게만)
//   C→S  chat:con_buy    { pack }          콘 팩 전체 구매 (RaksWallet 차감 · 우사기콘 300,000원 · 잔액 부족 시 거절+안내)
//
// 규칙
//   · 파티 = FTB Teams 의 파티(PartyTeam). 초대는 파티장·임원(TeamRank.OFFICER 이상)만.
//   · 파티 채팅은 파티원에게만 가고, 줄 맨 앞에 보이지 않는 표식(insertion = chat:party)을 달아
//     클라이언트 채팅 탭이 '파티' 로 분류한다. 이름 부분에는 아이디(insertion)가 붙어 우클릭 메뉴가 뜬다.
//   · 귓속말도 같은 방식으로 표식(insertion = chat:whisper)을 달아 '귓속말' 탭으로 분류한다.
//     바닐라 /w · /msg · /tell (단순 이름 대상)은 CommandEvent 에서 가로채 이 경로로 보내고,
//     선택자(@a 등)처럼 가로채지 못한 것은 클라이언트가 번역 키로 분류한다.
//     마지막 귓속말 상대는 서버가 기억한다 (귓속말 탭 입력·/답장 의 목적지).
//   · 모든 처리는 try/catch — FTB Teams 가 없거나 API 가 바뀌어도 일반 채팅은 멀쩡해야 한다.
(() => {
  var TAG = '[Chat] '
  var S = global.LifeShared
  var PS = global.ProfileShared

  var CHAT_COLORS = (PS && PS.CHAT_COLORS) ? PS.CHAT_COLORS : []
  // 칭호 색 팔레트 (28색) — startup Profile_Shared_v1.js TITLE_COLORS 가 원본
  var TITLE_COLORS = (PS && PS.TITLE_COLORS) ? PS.TITLE_COLORS : CHAT_COLORS
  var TITLE_COLOR_HEX = (PS && PS.TITLE_COLOR_HEX) ? PS.TITLE_COLOR_HEX : {}
  var MARK_PARTY = 'chat:party'
  var MARK_WHISPER = 'chat:whisper'
  var CS = global.ChatShared          // 콘 팩 · 토큰 (startup Chat_Shared_v1.js)

  // ───────────────────────── 공용 ─────────────────────────
  function safe(label, fn) {
    try { return fn() } catch (e) { console.error(TAG + label + ': ' + e) }
    return undefined
  }

  function strNbt(nbt, key, defVal) {
    var s = ''
    try { s = String(nbt.getString(key) || '') } catch (e) { s = '' }
    return s || (defVal === undefined ? '' : defVal)
  }

  function nbtStr(data, key, defVal) {
    if (!data) return defVal === undefined ? '' : defVal
    var s = ''
    try { if (typeof data.getString === 'function') s = String(data.getString(key) || '') } catch (e) { s = '' }
    if (!s) {
      try { s = String(data[key] || '') } catch (e2) { s = '' }
    }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s || (defVal === undefined ? '' : defVal)
  }

  function uuidOf(p) {
    if (!p) return null
    try { return p.getUUID() } catch (e1) {}
    try { return p.uuid } catch (e2) {}
    return null
  }

  function usernameOf(p) {
    try { return String(p.username) } catch (e1) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return ''
  }

  // § 색상코드·제어문자 제거 — 닉네임/칭호/메시지에 심어 색을 위조하지 못하게 한다
  function stripCodes(s) {
    return String(s === undefined || s === null ? '' : s).replace(/§[0-9a-fk-orx]/gi, '').replace(/§/g, '').replace(/[\u0000-\u001f\u007f]/g, '')
  }

  // 속도 제한 맵이 무한히 자라지 않게 오래된 항목을 버린다
  function pruneMap(map, now, ttl) {
    var n = 0
    for (var k in map) { n++; if (now - map[k] > ttl) delete map[k] }
    if (n > 512) { for (var k2 in map) delete map[k2] }
  }

  function displayNick(p) {
    var nbt = p.persistentData
    var nick = stripCodes(strNbt(nbt, 'profile_nick', usernameOf(p)))
    return nick || usernameOf(p)
  }

  function findOnline(server, name) {
    var low = String(name || '').toLowerCase()
    if (!low) return null
    var found = null
    server.players.forEach(p => {
      if (String(usernameOf(p)).toLowerCase() === low) found = p
    })
    return found
  }

  function msgOf(err) {
    if (!err) return '알 수 없는 오류'
    try { var m = err.getMessage(); if (m) return String(m) } catch (e) {}
    return String(err)
  }

  // 칭호·닉네임 색 (Profile_Shared 의 색 이름표와 같은 규칙)
  function titleColorHex(id) {
    var k = String(id === undefined || id === null ? '' : id)
    if (!k) return -1
    if (Object.prototype.hasOwnProperty.call(TITLE_COLOR_HEX, k)) return TITLE_COLOR_HEX[k] | 0
    for (var i = 0; i < TITLE_COLORS.length; i++) if (TITLE_COLORS[i].id === k) return TITLE_COLORS[i].hex | 0
    return -1
  }
  // Style.withColor 오버로드가 겹쳐 Rhino 가 모호해할 수 있어 int 시그니처를 먼저 명시한다
  var STYLE_WITH_COLOR_INT = 'withColor(int)'
  function compWithHex(comp, hx) {
    if (!StyleCls) return null
    var none = StyleCls.EMPTY
    var st = null
    try { st = none[STYLE_WITH_COLOR_INT](hx | 0) } catch (e1) { st = null }
    if (!st) { try { st = none.withColor(hx | 0) } catch (e2) { st = null } }
    if (!st) return null
    try { return comp.withStyle(st) } catch (e3) { return null }
  }
  function applyColor(comp, colorId) {
    switch (String(colorId || 'white')) {
      case 'black': return comp.black()
      case 'dark_blue': return comp.darkBlue()
      case 'dark_green': return comp.darkGreen()
      case 'dark_aqua': return comp.darkAqua()
      case 'dark_red': return comp.darkRed()
      case 'dark_purple': return comp.darkPurple()
      case 'gold': return comp.gold()
      case 'gray': return comp.gray()
      case 'dark_gray': return comp.darkGray()
      case 'blue': return comp.blue()
      case 'green': return comp.green()
      case 'aqua': return comp.aqua()
      case 'red': return comp.red()
      case 'light_purple': return comp.lightPurple()
      case 'yellow': return comp.yellow()
      case 'white': return comp.white()
    }
    // 확장 팔레트(신규 hex 색) — 바닐라 16색 밖의 색은 Style.withColor(RGB) 로 입힌다
    var hx = titleColorHex(colorId)
    if (hx >= 0) {
      var colored = compWithHex(comp, hx)
      if (colored) return colored
    }
    return comp.white()
  }

  function chatColorOf(p) {
    var c = strNbt(p.persistentData, 'profile_chat_color', 'white')
    return c || 'white'
  }

  var StyleCls = null
  try { StyleCls = Java.loadClass('net.minecraft.network.chat.Style') } catch (eS) { StyleCls = null }

  // 보이지 않는 분류 표식 — Style.insertion 은 화면에 그려지지 않는다
  // 기존 색·서식은 유지한 채 insertion 만 얹는다 (EMPTY 로 갈면 색이 날아간다)
  function withMark(comp, mark) {
    if (!StyleCls || !comp) return comp
    // KubeJS Rhino 는 MutableComponent.withStyle(Style) 를 오버로드 모호로 던진다 → 시그니처를 명시한다
    //   (comp.withStyle(st) 만 부르면 catch 로 삼켜져 표식이 조용히 사라졌다 — 파티·귓속말 탭 분류·채팅 얼굴·우클릭 메뉴)
    var st = null
    try {
      var cur = null
      try { cur = comp.getStyle() } catch (e1) { cur = null }
      if (cur && typeof cur.withInsertion === 'function') st = cur.withInsertion(String(mark))
      if (!st) st = StyleCls.EMPTY.withInsertion(String(mark))
    } catch (e2) { st = null }
    if (!st) return comp
    try {
      var f = comp['withStyle(net.minecraft.network.chat.Style)']
      if (typeof f === 'function') return comp['withStyle(net.minecraft.network.chat.Style)'](st)
    } catch (e3) {}
    try {
      var merged = st.applyTo(comp.getStyle())
      if (typeof comp.setStyle === 'function') return comp.setStyle(merged)
    } catch (e4) {}
    try { return comp.withStyle(st) } catch (e5) {}
    return comp
  }

  // 채팅에 쓰는 이름 — [칭호] 닉네임 (아이디 삽입 = 우클릭 대상 식별)
  function nameComp(p, withMarkPlayer) {
    var nbt = p.persistentData
    var title = stripCodes(strNbt(nbt, 'profile_title', '없음'))
    var nick = displayNick(p)
    var nickColor = strNbt(nbt, 'profile_nick_color', 'white')
    var titleColor = strNbt(nbt, 'profile_title_color', '')
    var out = Text.of('')
    if (title && title !== '없음') out.append(applyColor(Text.of('[' + title + '] '), titleColor || 'gold'))
    out.append(applyColor(Text.of(nick), nickColor))
    // 이름 칸에만 아이디를 심는다 (메시지 본문은 chat:player 표식을 물려받아 우클릭 대상이 아니다)
    return withMark(out, usernameOf(p))
  }

  function chatLine(p, prefixText, prefixColor, message, mark) {
    var line = Text.of('')
    line = withMark(line, mark)
    // 빈 루트의 표식은 전송 중 떨어질 수 있어 접두사 조각에도 같은 표식을 단다
    if (prefixText) line.append(withMark(applyColor(Text.of(prefixText), prefixColor), mark))
    line.append(nameComp(p, false))
    line.append(Text.gray(' : '))
    line.append(applyColor(Text.of(message), chatColorOf(p)))
    return line
  }

  // 프로필 파일이 없어도 되게 통계는 직접 읽는다
  var McStats = null
  var McRL = null
  try { McStats = Java.loadClass('net.minecraft.stats.Stats') } catch (e1) { McStats = null }
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e2) { McRL = null }

  function playMinutes(p) {
    if (!McStats || !McRL) return -1
    try {
      // CUSTOM.get(rl/문자열) 은 Rhino 제네릭 변환에서 null 이 돼 NPE (실측).
      // Stats 상수 필드만 통과하므로 상수로 조회한다.
      var ticks = Number(p.getStats().get(McStats.CUSTOM.get(McStats.PLAY_TIME)))
      if (isNaN(ticks) || ticks < 0) return -1
      return Math.floor(ticks / 1200)
    } catch (e) {
      return -1
    }
  }

  // 생활 단계 — Life_Shared_v3 가 없으면 null
  function lifeOf(p) {
    if (!S || !S.parseSkills) return null
    var skills = S.parseSkills(strNbt(p.persistentData, 'life_skills', ''))
    var total = S.stageSum(skills)
    var parts = []
    for (var i = 0; i < S.SKILLS.length; i++) {
      var sk = S.SKILLS[i]
      var cur = skills[sk.id]
      parts.push(String(sk.name) + ' ' + (cur ? Math.floor(Number(cur.level) || 1) : 1))
    }
    var avg = S.SKILLS.length > 0 ? Math.round(total / S.SKILLS.length) : 1
    return { total: total, skills: parts.join('|'), tier: String(S.tierName(avg) || '') }
  }

  // ───────────────────────── FTB Teams ─────────────────────────
  var FTB = { tried: false, api: null, rank: null, err: '' }

  function ftbInit() {
    if (FTB.tried) return FTB.api !== null
    FTB.tried = true
    try {
      FTB.api = Java.loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
    } catch (e1) {
      FTB.api = null
      FTB.err = 'FTB Teams 모드가 없습니다'
      return false
    }
    try {
      FTB.rank = Java.loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
    } catch (e2) {
      FTB.rank = null
    }
    return true
  }

  function teamManager() {
    if (!ftbInit()) return null
    try { return FTB.api.api().getManager() } catch (e) { return null }
  }

  // 팀(파티) — 없으면 null
  function teamOf(p) {
    var mgr = teamManager()
    if (!mgr || !p) return null
    try {
      var opt = mgr.getTeamForPlayer(p)
      if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) return opt.get()
    } catch (e) {}
    return null
  }

  function isParty(team) {
    if (!team) return false
    try { return !!team.isPartyTeam() } catch (e) { return false }
  }

  function teamName(team) {
    try { return String(team.getName().getString()) } catch (e1) {}
    try { return String(team.getShortName()) } catch (e2) {}
    return '파티'
  }

  function teamId(team) {
    try { return String(team.getId()) } catch (e1) {}
    try { return String(team.getTeamId()) } catch (e2) {}
    return ''
  }

  function teamMembers(team) {
    try { return Number(team.getMembers().size()) } catch (e) { return 0 }
  }

  function rankOf(team, p) {
    if (!team || !FTB.rank) return null
    try { return team.getRankForPlayer(uuidOf(p)) } catch (e) { return null }
  }

  function canInvite(team, p) {
    if (!isParty(team) || !FTB.rank) return false
    var r = rankOf(team, p)
    if (!r) return false
    try { return !!r.isAtLeast(FTB.rank.OFFICER) } catch (e) { return false }
  }

  // ───────────────────────── chat:who ─────────────────────────
  var lastWho = {}

  // 칭호 보유 수 — Profile_Server_v18 과 같은 데이터(profile_titles · profile_unlocked)를 읽는다
  function titleCounts(p) {
    var out = { owned: 0, max: 0 }
    try {
      var titles = []
      var raw = p.server.persistentData.getList('profile_titles', 8)
      for (var i = 0; i < raw.size(); i++) titles.push(String(raw.getString(i)))
      var owned = {}
      var unl = p.persistentData.getList('profile_unlocked', 8)
      for (var j = 0; j < unl.size(); j++) owned[String(unl.getString(j))] = true
      for (var k = 0; k < titles.length; k++) {
        var parts = titles[k].split('|')
        var name = String(parts[0] || '')
        if (!name || name === '없음') continue
        out.max++
        if (owned[name] || String(parts[2] || '') === 'free') out.owned++
      }
    } catch (e) {}
    return out
  }

  // ───────────────────────── 관리자 칭호 정의 (고정 색 color1 · color2) ─────────
  //   profile_titles 한 항목 = 이름|color1|잠금|조건|아이콘|설명|히든[|color2]
  //   8번째 칸 color2 (선택) — 없음·빈 칸·예전 등급 문자열(common/rare/… )은 ''(단색 기본)으로 본다.
  //     · color2 '' → color1 단색 기본 칭호 (쉬머 없음)
  //     · color2 있음 → color1 ↔ color2 그라데이션 + 1.8초 흰빛 쉬머 (반짝이는 칭호)
  //   칭호 색은 항상 관리자 정의의 color1·color2 만 쓴다 (유저가 고르던 profile_title_color 는 무시).
  function isTitleColorId(id) {
    var k = String(id || '')
    if (!k) return false
    if (titleColorHex(k) >= 0) return true
    for (var i = 0; i < CHAT_COLORS.length; i++) if (CHAT_COLORS[i].id === k) return true
    if (PS && PS.LEGACY_TITLE_COLORS && PS.LEGACY_TITLE_COLORS.indexOf(k) >= 0) return true
    return false
  }
  function readTitleDefs(server) {
    var out = {}
    try {
      var pData = server.persistentData
      if (!pData.contains('profile_titles')) return out
      var raw = pData.getList('profile_titles', 8)
      for (var i = 0; i < raw.size(); i++) {
        var parts = String(raw.getString(i)).split('|')
        var name = String(parts[0] || '')
        if (!name) continue
        var c1 = String(parts[1] || 'gold')
        if (!isTitleColorId(c1)) c1 = 'gold'
        var c2 = String(parts[7] || '')
        if (!isTitleColorId(c2)) c2 = ''
        out[name] = { color1: c1, color2: c2 }
      }
    } catch (e) {}
    return out
  }
  function titleDefOf(server, title) {
    var nm = String(title || '')
    if (!nm || nm === '없음') return null
    var defs = readTitleDefs(server)
    return defs[nm] || null
  }
  // { 칭호: "color1|color2" } — 클라가 칭호 색(단색 기본 / 2색 반짝임)을 맞추는 데 쓴다
  function titleGradesJson(server) {
    var defs = readTitleDefs(server)
    var out = {}
    for (var k in defs) {
      if (Object.prototype.hasOwnProperty.call(defs, k)) out[k] = String(defs[k].color1) + '|' + String(defs[k].color2)
    }
    return JSON.stringify(out)
  }

  // ───────────────────────── 콘(이모티콘) 보유·구매 ─────────────────────────
  function conOwnedList(p) {
    var out = []
    try {
      var raw = p.persistentData.getList('con_owned', 8)
      for (var i = 0; i < raw.size(); i++) out.push(String(raw.getString(i)))
    } catch (e) {}
    return out
  }
  function conOwnedCsv(p) {
    // 예전 정적 콘 팩(달빛 냥냥콘·기본 반응콘·판타지 모험콘)은 삭제됐다 —
    //   persistentData 에 옛 id 가 남아 있어도 지금 CS.PACKS 에 있는 팩만 내려보낸다(클라가 깨진 텍스처를 찾지 않게).
    var raw = conOwnedList(p)
    var list = []
    if (CS && CS.PACKS) {
      for (var i = 0; i < CS.PACKS.length; i++) {
        var pk = CS.PACKS[i]
        if (!pk) continue
        if (pk.free || raw.indexOf(pk.id) >= 0) {
          if (list.indexOf(pk.id) < 0) list.push(pk.id)
        }
      }
    }
    return list.join(',')
  }
  function conHas(p, pack) {
    var pk = CS ? CS.packById(pack) : null
    if (!pk) return false
    if (pk.free) return true
    return conOwnedList(p).indexOf(pk.id) >= 0
  }
  function conGrant(p, packId) {
    var list = conOwnedList(p)
    if (list.indexOf(packId) < 0) list.push(packId)
    try { p.persistentData.put('con_owned', list) } catch (e) {}
  }
  function sendConOwned(p) {
    try { p.sendData('chat:con_owned_res', { owned: conOwnedCsv(p) }) } catch (e) {}
  }
  // 유료 콘 팩 가격 표시용 — RaksWallet.won 이 있으면 "300,000원", 없으면 숫자 + 원
  function conPriceTxt(pk) {
    var n = Math.floor(Number(pk && pk.price) || 0)
    if (n <= 0) return ''
    try {
      var W = global['RaksWallet']
      if (W && typeof W.won === 'function') return String(W.won(n))
    } catch (e) {}
    return String(n) + '원'
  }
  function sendTitleGrades(p) {
    try { p.sendData('chat:title_grades', { map: titleGradesJson(p.server) }) } catch (e) {}
  }

  function whoPayload(viewer, target, sameTeam) {
    var nbt = target.persistentData
    var titleName = stripCodes(strNbt(nbt, 'profile_title', '없음'))
    var tdef = titleDefOf(target.server, titleName)
    var titleColor = tdef ? String(tdef.color1) : ''
    var titleColor2 = tdef ? String(tdef.color2) : ''
    var life = lifeOf(target)
    var mine = sameTeam
    var theirs = teamOf(target)
    // 본인 조회 (2026-12-19) — 정보 보기는 내 프로필로 그대로 답한다. 초대·같은 파티 표시는 끈다
    var self = String(uuidOf(target)) === String(uuidOf(viewer))
    var partyName = ''
    var partyN = 0
    if (isParty(theirs)) {
      partyName = teamName(theirs)
      partyN = teamMembers(theirs)
    }
    var same = 0
    if (!self && mine && theirs && teamId(mine) === teamId(theirs) && teamId(mine) !== '') same = 1
    var myParty = isParty(mine) ? teamName(mine) : ''
    var counts = titleCounts(target)
    return {
      ok: 1,
      self: self ? 1 : 0,
      name: usernameOf(target),
      nick: displayNick(target),
      title: titleName,
      // 칭호 색은 관리자 칭호 정의의 color1·color2만 쓴다 (유저가 고르는 profile_title_color 는 무시)
      titleColor: titleColor,
      titleColor2: titleColor2,
      nickColor: strNbt(nbt, 'profile_nick_color', 'white'),
      life: life ? life.total : 0,
      tier: life ? life.tier : '',
      skills: life ? life.skills : '',
      play: playMinutes(target),
      party: partyName,
      partyN: partyN,
      myParty: myParty,
      same: same,
      owned: counts.owned,
      ownedMax: counts.max,
      canInvite: (!self && canInvite(mine, viewer)) ? 1 : 0
    }
  }

  NetworkEvents.dataReceived('chat:who', event => safe('who', () => {
    var viewer = event.player
    if (!viewer) return
    var name = stripCodes(String(nbtStr(event.data, 'name', '')).trim()).substring(0, 32)
    if (!name) return
    // 대상을 바꿔가며 우회하지 못하게 조회자 기준 0.4초 한 번
    var now = Date.now()
    var key = String(uuidOf(viewer))
    if (lastWho[key] && now - lastWho[key] < 400) return
    lastWho[key] = now
    pruneMap(lastWho, now, 60000)

    var target = findOnline(viewer.server, name)
    if (!target) {
      viewer.tell(Text.gray('[채팅] ' + name + ' 님은 지금 접속해 있지 않습니다.'))
      return
    }
    // 자기 자신도 정상 응답한다 (본인 정보 보기 — 2026-12-19)
    var mine = teamOf(viewer)
    viewer.sendData('chat:who_res', whoPayload(viewer, target, mine))
  }))

  // ───────────────────────── chat:invite ─────────────────────────
  var lastInvite = {}

  // PartyTeam.invite(ServerPlayer, Collection<GameProfile>) — ArrayList 를 못 만들면 JS 배열로
  function profileList(target) {
    var profile = target.getGameProfile()
    try {
      var l = new (Java.loadClass('java.util.ArrayList'))()
      l.add(profile)
      return l
    } catch (e) {
      var arr = []
      arr.push(profile)
      return arr
    }
  }

  NetworkEvents.dataReceived('chat:invite', event => safe('invite', () => {
    var p = event.player
    if (!p) return
    var name = stripCodes(String(nbtStr(event.data, 'name', '')).trim()).substring(0, 32)
    if (!name) return

    var now = Date.now()
    var key = String(uuidOf(p))
    if (lastInvite[key] && now - lastInvite[key] < 1200) return
    lastInvite[key] = now
    pruneMap(lastInvite, now, 60000)

    if (!ftbInit()) {
      p.tell(Text.red('[파티] ' + FTB.err + ' — 파티 초대를 할 수 없습니다.'))
      return
    }
    var mine = teamOf(p)
    if (!isParty(mine)) {
      p.tell(Text.gray('[파티] 파티에 속해 있지 않습니다. /ftbteams 로 파티를 만들 수 있어요.'))
      return
    }
    if (!canInvite(mine, p)) {
      p.tell(Text.red('[파티] 파티장이나 임원만 초대할 수 있습니다.'))
      return
    }
    var target = findOnline(p.server, name)
    if (!target) {
      p.tell(Text.gray('[파티] ' + name + ' 님은 지금 접속해 있지 않습니다.'))
      return
    }
    if (String(uuidOf(target)) === String(uuidOf(p))) {
      p.tell(Text.gray('[파티] 자기 자신은 초대할 수 없습니다.'))
      return
    }
    var theirs = teamOf(target)
    if (isParty(theirs) && teamId(theirs) === teamId(mine)) {
      p.tell(Text.gray('[파티] ' + displayNick(target) + ' 님은 이미 같은 파티입니다.'))
      return
    }
    if (isParty(theirs)) {
      p.tell(Text.gray('[파티] ' + displayNick(target) + ' 님은 이미 다른 파티에 있습니다.'))
      return
    }
    try {
      mine.invite(p, profileList(target))
      p.tell(Text.gold('[파티] ').append(Text.of(displayNick(target))).append(Text.gold(' 님을 초대했습니다.')))
    } catch (err) {
      p.tell(Text.red('[파티] 초대하지 못했습니다: ' + msgOf(err)))
      console.error(TAG + 'invite 실패: ' + err)
    }
  }))

  // ───────────────────────── 파티 채팅 ─────────────────────────
  var lastPartyMsg = {}
  function partyChat(p, rawText) {
    // 줄바꿈·탭은 먼저 공백으로 바꾼다 — stripCodes 가 제어문자를 지우므로 순서를 바꾸면
    //   "여러줄메시지" 처럼 붙여 버린다 (아래 \s+ 정리와 같은 뜻)
    var text = String(rawText || '').replace(/[\r\n\t]/g, ' ')
    text = stripCodes(text).replace(/\s+/g, ' ').trim()
    if (!text) return
    if (text.length > 256) text = text.substring(0, 256)
    // 파티 채팅 스팸 방지 — 0.35초에 한 번 (명령어 /파티 도 같은 제한)
    var nowP = Date.now()
    var keyP = String(uuidOf(p))
    if (lastPartyMsg[keyP] && nowP - lastPartyMsg[keyP] < 350) return
    lastPartyMsg[keyP] = nowP
    pruneMap(lastPartyMsg, nowP, 60000)
    if (!ftbInit()) {
      p.tell(Text.red('[파티] ' + FTB.err + ' — 파티 채팅을 쓸 수 없습니다.'))
      return
    }
    var mine = teamOf(p)
    if (!isParty(mine)) {
      p.tell(Text.gray('[파티] 파티에 속해 있지 않습니다. /ftbteams 로 파티를 만들 수 있어요.'))
      return
    }
    var line = chatLine(p, '[파티] ', 'gold', text, MARK_PARTY)
    var sent = 0
    try {
      mine.getOnlineMembers().forEach(m => {
        try { m.tell(line); sent++ } catch (eM) {}
      })
    } catch (e) {
      p.tell(Text.red('[파티] 파티원에게 보내지 못했습니다: ' + msgOf(e)))
      return
    }
    if (sent === 0) p.tell(line)
  }

  NetworkEvents.dataReceived('chat:party_msg', event => safe('party_msg', () => {
    if (event.player) partyChat(event.player, nbtStr(event.data, 'msg', ''))
  }))


  // ───────────────────────── 귓속말 ─────────────────────────
  var lastWhisperPeer = {}   // uuid -> 마지막 귓속말 상대 아이디
  var lastWhisperMsg = {}

  // 귓속말 표식 안내 — 귓속말 탭에서도 보이게 같은 표식을 단다
  function whisperNotice(p, text, color) {
    var line = withMark(Text.of(''), MARK_WHISPER)
    line.append(withMark(applyColor(Text.of('[귓속말] '), 'light_purple'), MARK_WHISPER))
    line.append(applyColor(Text.of(String(text)), color || 'gray'))
    try { p.tell(line) } catch (e) {}
  }

  function whisperLine(from, to, text, outgoing) {
    var line = withMark(Text.of(''), MARK_WHISPER)
    line.append(withMark(applyColor(Text.of('[귓속말] '), 'light_purple'), MARK_WHISPER))
    if (outgoing) {
      line.append(nameComp(from, false))
      line.append(Text.gray(' → '))
      line.append(nameComp(to, false))
    } else {
      line.append(nameComp(from, false))
    }
    line.append(Text.gray(' : '))
    line.append(applyColor(Text.of(text), chatColorOf(from)))
    return line
  }

  // 실제 귓속말 전달 — 받는 사람 + (본인이 아니면) 보낸 사람에게, 마지막 상대 기억·알림 패킷
  function deliverWhisper(from, to, text) {
    var keyW = String(uuidOf(from))
    var self = String(uuidOf(to)) === keyW
    try {
      to.tell(whisperLine(from, to, text, false))
      if (!self) from.tell(whisperLine(from, to, text, true))
    } catch (e) {
      console.error(TAG + '귓속말 전송 실패: ' + e)
      return false
    }
    lastWhisperPeer[keyW] = usernameOf(to)
    lastWhisperPeer[String(uuidOf(to))] = usernameOf(from)
    try { from.sendData('chat:whisper_peer', { name: usernameOf(to), nick: displayNick(to) }) } catch (e1) {}
    try { to.sendData('chat:whisper_peer', { name: usernameOf(from), nick: displayNick(from) }) } catch (e2) {}
    return true
  }

  // 귓속말 전송 — targetName 이 비면 마지막 상대에게. 처리했으면 true (바닐라 명령 가로채기 판단용)
  function sendWhisper(from, targetName, rawText) {
    var text = String(rawText || '').replace(/[\r\n\t]/g, ' ')
    text = stripCodes(text).replace(/\s+/g, ' ').trim()
    if (!text) return false
    if (text.length > 256) text = text.substring(0, 256)

    var nowW = Date.now()
    var keyW = String(uuidOf(from))
    if (lastWhisperMsg[keyW] && nowW - lastWhisperMsg[keyW] < 250) return true   // 너무 빠름 — 조용히 버린다
    lastWhisperMsg[keyW] = nowW
    pruneMap(lastWhisperMsg, nowW, 60000)

    var wanted = stripCodes(String(targetName || '').trim()).substring(0, 32)
    if (!wanted) wanted = String(lastWhisperPeer[keyW] || '')
    if (!wanted) {
      whisperNotice(from, '귓속말 상대가 없습니다. 먼저 /w 이름 내용 으로 보내세요.', 'gray')
      return true
    }
    var to = findOnline(from.server, wanted)
    if (!to) {
      whisperNotice(from, wanted + ' 님은 지금 접속해 있지 않습니다.', 'gray')
      return true
    }
    deliverWhisper(from, to, text)
    return true
  }

  NetworkEvents.dataReceived('chat:whisper_msg', event => safe('whisper_msg', () => {
    if (event.player) sendWhisper(event.player, nbtStr(event.data, 'name', ''), nbtStr(event.data, 'msg', ''))
  }))

  // 바닐라 /w · /msg · /tell 가로채기 — 단순 이름 대상만 우리 귓속말로 보내고 표식을 단다.
  //   선택자·UUID 등은 바닐라에 맡긴다 (클라이언트가 번역 키로 귓속말 탭에 분류한다).
  //   처리 실패 시에는 취소하지 않아 바닐라 귓속말이 그대로 나간다.
  function onCommandEvent(event) {
    var input = ''
    var source = null
    try {
      var parse = event.getParseResults()
      input = String(parse.getReader().getString() || '')
      source = parse.getContext().getSource()
    } catch (e1) { return }
    var m = input.replace(/^\s+/, '').match(/^(w|msg|tell)\s+([A-Za-z0-9_]{2,16})\s+([\s\S]+)$/)
    if (!m) return
    var sender = null
    try { sender = source.getPlayer() } catch (e2) { sender = null }
    if (!sender) {
      // 콘솔·명령 블록은 바닐라에 맡긴다. 원본 객체에 KubeJS 메서드가 없을 수도 있어
      //   아이디로 접속자 목록에서 다시 찾는다.
      return
    }
    var senderName = ''
    try { senderName = String(sender.getGameProfile().getName()) } catch (e3) { senderName = '' }
    if (!senderName) return
    var server = null
    try { server = source.getServer() } catch (e4) { server = null }
    var from = null
    if (server) {
      try {
        var players = server.getPlayerList().getPlayers()
        for (var i = 0; i < players.size(); i++) {
          var cand = players.get(i)
          var candName = ''
          try { candName = String(cand.getGameProfile().getName()) } catch (e5) { candName = '' }
          if (candName.toLowerCase() === senderName.toLowerCase()) { from = cand; break }
        }
      } catch (e6) { from = null }
    }
    if (!from) from = sender
    // KubeJS 확장 메서드가 없는 객체면 가로채지 않는다 (바닐라 귓속말 유지)
    if (!from || typeof from.tell !== 'function' || !from.server) return
    if (sendWhisper(from, String(m[2]), String(m[3]))) {
      try { event.setCanceled(true) } catch (e7) {}
    }
  }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && NativeEvents.onEvent) {
      NativeEvents.onEvent('net.neoforged.neoforge.event.CommandEvent', event => safe('whisper_cmd', () => onCommandEvent(event)))
    } else {
      console.error(TAG + 'NativeEvents 가 없습니다 — /w 가로채기는 꺼지고 귓속말 탭 분류만 동작합니다.')
    }
  } catch (eCmd) {
    console.error(TAG + 'CommandEvent 등록 실패: ' + eCmd)
  }

  // ───────────────────────── 칭호 정의 · 콘 동기화 패킷 ─────────────────────────
  var lastSync = {}

  NetworkEvents.dataReceived('chat:title_defs', event => safe('title_defs', () => {
    var p = event.player
    if (!p) return
    var now = Date.now()
    var key = String(uuidOf(p))
    if (lastSync[key + ':t'] && now - lastSync[key + ':t'] < 1000) return
    lastSync[key + ':t'] = now
    pruneMap(lastSync, now, 60000)
    sendTitleGrades(p)
  }))

  NetworkEvents.dataReceived('chat:con_sync', event => safe('con_sync', () => {
    var p = event.player
    if (!p) return
    var now = Date.now()
    var key = String(uuidOf(p))
    if (lastSync[key + ':c'] && now - lastSync[key + ':c'] < 800) return
    lastSync[key + ':c'] = now
    pruneMap(lastSync, now, 60000)
    sendConOwned(p)
  }))

  // 접속하면 관리자 칭호 정의(color1·color2)와 보유 콘을 한 번 밀어 준다
  PlayerEvents.loggedIn(event => safe('login_push', () => {
    var p = event.player
    if (!p) return
    sendTitleGrades(p)
    sendConOwned(p)
  }))

  // ───────────────────────── 콘 보내기 (chat:con) ─────────────────────────
  //   서버가 보유 여부를 확인한 뒤에만 본문 토큰(uE100 pack:idx uE101)이 박힌 채팅 줄을 발행한다.
  //   클라 팝업 표시는 표시용 — 권한은 여기 persistentData(con_owned)만 믿는다.
  //   tab: 'party' → 파티원에게만(chatLine [파티] · MARK_PARTY) · 'whisper' → target(없으면 마지막 귓속말 상대)+본인에게만
  //        그 밖(없음·'all') → 전체 발행. 모르는 tab 값은 전체로 본다(권한 상승 없음).
  var lastConMsg = {}

  function conChannelOf(data) {
    var t = ''
    try { t = String(nbtStr(data, 'tab', 'all')).replace(/^\s+|\s+$/g, '').toLowerCase() } catch (e) { t = 'all' }
    if (t.length > 12) t = t.substring(0, 12)
    if (t === 'party') return 'party'
    if (t === 'whisper') return 'whisper'
    return 'all'
  }

  // 귓속말 콘 — 상대 검증(오프라인·대상 없음 안내) 후 보낸 사람·받는 사람에게만 토큰 줄
  function sendConWhisper(p, token, targetRaw) {
    var keyW = String(uuidOf(p))
    var wanted = stripCodes(String(targetRaw || '').trim()).substring(0, 32)
    if (!wanted) wanted = String(lastWhisperPeer[keyW] || '')
    if (!wanted) {
      whisperNotice(p, '귓속말 상대가 없습니다. 먼저 /w 이름 내용 으로 보내세요.', 'gray')
      return
    }
    var to = findOnline(p.server, wanted)
    if (!to) {
      whisperNotice(p, wanted + ' 님은 지금 접속해 있지 않습니다.', 'gray')
      return
    }
    deliverWhisper(p, to, token)
  }

  NetworkEvents.dataReceived('chat:con', event => safe('con', () => {
    var p = event.player
    if (!p) return
    if (!CS) { p.tell(Text.red('[채팅] 콘 정의(Chat_Shared_v1.js)가 없어 콘을 보낼 수 없습니다.')); return }
    var packId = stripCodes(String(nbtStr(event.data, 'pack', '')).trim()).substring(0, 32)
    // idx 는 클라가 숫자 태그로 보낸다 — 1.21.1 CompoundTag.getString 은 숫자 태그에 '' 를 돌려주므로
    // 숫자 태그는 getDouble 로 읽고, 문자열 태그로 오는 경우만 nbtStr 로 읽는다.
    var idx = -1
    try {
      if (event.data && typeof event.data.contains === 'function' && event.data.contains('idx')) {
        idx = Math.floor(Number(event.data.getDouble('idx')))
      } else {
        idx = Math.floor(Number(nbtStr(event.data, 'idx', '-1')))
      }
    } catch (eIdx) { idx = -1 }
    if (!isFinite(idx) || isNaN(idx)) idx = -1
    var pk = CS.packById(packId)
    var ic = pk ? CS.packIcon(packId, idx) : null
    // 없는 팩·번호(삭제된 옛 콘 코드 포함)는 조용히 무시 — 발행·오류 없음
    if (!pk || !ic) return
    var now = Date.now()
    var key = String(uuidOf(p))
    if (lastConMsg[key] && now - lastConMsg[key] < 350) return
    lastConMsg[key] = now
    pruneMap(lastConMsg, now, 60000)
    if (!conHas(p, packId)) {
      var needTxt = conPriceTxt(pk)
      p.tell(Text.gray('[채팅] 아직 보유하지 않은 콘입니다. 콘 팝업에서 먼저 구매해 주세요.' + (needTxt ? ' (' + pk.name + ' ' + needTxt + ')' : '')))
      return
    }
    var ch = conChannelOf(event.data)
    var token = CS.conToken(pk.id, idx)
    if (ch === 'party') {
      // 파티 검증(미가입 안내)·0.35초 스로틀·파티원 발행은 partyChat 이 그대로 맡는다
      partyChat(p, token)
      return
    }
    if (ch === 'whisper') {
      sendConWhisper(p, token, nbtStr(event.data, 'target', ''))
      return
    }
    var line = chatLine(p, '', '', token, 'chat:player')
    try { p.server.tell(line) } catch (e) {
      console.error(TAG + '콘 발행 실패: ' + e)
      p.tell(Text.red('[채팅] 콘을 보내지 못했습니다.'))
    }
  }))

  // ───────────────────────── 콘 팩 구매 (chat:con_buy) ─────────────────────────
  //   팩 전체 구매 — global.RaksWallet.deduct(server, uuid, price) 단일 차감. 성공 시에만 con_owned 에 추가.
  var lastConBuy = {}

  NetworkEvents.dataReceived('chat:con_buy', event => safe('con_buy', () => {
    var p = event.player
    if (!p) return
    if (!CS) { p.tell(Text.red('[채팅] 콘 정의(Chat_Shared_v1.js)가 없어 구매할 수 없습니다.')); return }
    var packId = stripCodes(String(nbtStr(event.data, 'pack', '')).trim()).substring(0, 32)
    var pk = CS.packById(packId)
    // 없는 팩(삭제된 옛 콘 팩 포함) 구매 요청은 무시
    if (!pk) return
    var now = Date.now()
    var key = String(uuidOf(p))
    if (lastConBuy[key] && now - lastConBuy[key] < 900) return
    lastConBuy[key] = now
    pruneMap(lastConBuy, now, 60000)
    if (conHas(p, pk.id)) { sendConOwned(p); p.tell(Text.gray('[채팅] 이미 보유한 콘 팩입니다: ' + pk.name)); return }
    var price = Math.floor(Number(pk.price) || 0)
    var W = null
    try { W = global['RaksWallet'] } catch (eW) { W = null }
    if (!W || typeof W.deduct !== 'function') { p.tell(Text.red('[채팅] 지갑을 사용할 수 없어 구매하지 못했습니다.')); return }
    var res = null
    try { res = W.deduct(p.server, String(uuidOf(p)), price) } catch (eD) { res = null; console.error(TAG + '콘 구매 차감 실패: ' + eD) }
    if (res && res.ok) {
      conGrant(p, pk.id)
      sendConOwned(p)
      p.tell(Text.gold('[채팅] 콘 팩을 구매했습니다: ' + pk.name + ' (' + W.won(price) + ' 차감 · 잔액 ' + W.won(res.balance) + ')'))
    } else {
      var bal = res ? Number(res.balance) || 0 : W.getBalance(p.server, String(uuidOf(p)))
      if (res && res.reason === 'insufficient') {
        p.tell(Text.red('[채팅] 돈이 부족합니다. 필요 ' + W.won(price) + ' · 보유 ' + W.won(bal)))
      } else {
        p.tell(Text.red('[채팅] 구매하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      }
      // 실패해도 보유 목록을 다시 밀어 준다 — 클라가 '구매 요청 중' 상태를 풀고 실패 안내를 띄운다
      sendConOwned(p)
    }
  }))

  // ───────────────────────── /파티 ─────────────────────────
  //  탭을 안 쓰는 사람도 파티에게 말할 수 있게 명령어도 둔다
  var SArgCls = null
  try { SArgCls = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType') } catch (eA) { SArgCls = null }

  ServerEvents.commandRegistry(event => {
    var C = event.commands
    var node = C.literal('파티')
    node.executes(ctx => {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      if (!p) return 0
      var mine = teamOf(p)
      if (isParty(mine)) {
        p.tell(Text.gold('[파티] ').append(Text.of(teamName(mine))).append(Text.gold(' · ' + teamMembers(mine) + '명')))
        p.tell(Text.gray('  /파티 <할 말> 로 파티원에게만 말할 수 있어요.'))
      } else {
        p.tell(Text.gray('[파티] 파티에 속해 있지 않습니다. /ftbteams 로 파티를 만들 수 있어요.'))
      }
      return 1
    })
    if (SArgCls) {
      try {
        node.then(C.argument('msg', SArgCls.greedyString()).executes(ctx => {
          var p = null
          try { p = ctx.source.player } catch (e) { p = null }
          if (!p) return 0
          var text = ''
          try { text = String(SArgCls.getString(ctx, 'msg')) } catch (e2) { text = '' }
          partyChat(p, text)
          return 1
        }))
      } catch (e3) {
        console.error(TAG + '/파티 인자 등록 실패: ' + e3)
      }
    }
    event.register(node)

    // /귓속말 <이름> <할 말> · /답장 <할 말> — 귓속말 탭과 같은 경로
    if (SArgCls) {
      try {
        var wnode = C.literal('귓속말')
        wnode.then(C.argument('target', SArgCls.word()).then(C.argument('msg', SArgCls.greedyString()).executes(ctx => {
          var p2 = null
          try { p2 = ctx.source.player } catch (e) { p2 = null }
          if (!p2) return 0
          var target = ''
          var text2 = ''
          try { target = String(SArgCls.getString(ctx, 'target')) } catch (e2) { target = '' }
          try { text2 = String(SArgCls.getString(ctx, 'msg')) } catch (e3) { text2 = '' }
          sendWhisper(p2, target, text2)
          return 1
        })))
        event.register(wnode)
      } catch (eW) {
        console.error(TAG + '/귓속말 등록 실패: ' + eW)
      }
      try {
        var rnode = C.literal('답장')
        rnode.then(C.argument('msg', SArgCls.greedyString()).executes(ctx => {
          var p3 = null
          try { p3 = ctx.source.player } catch (e) { p3 = null }
          if (!p3) return 0
          var text3 = ''
          try { text3 = String(SArgCls.getString(ctx, 'msg')) } catch (e2) { text3 = '' }
          sendWhisper(p3, '', text3)
          return 1
        }))
        event.register(rnode)
      } catch (eR) {
        console.error(TAG + '/답장 등록 실패: ' + eR)
      }
    }
  })

  console.info(TAG + '채팅 서버 준비 완료 (who·invite·party_msg·whisper) · FTB Teams=' + (ftbInit() ? '있음' : '없음'))
})()
