// kubejs/server_scripts/Mail_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함 — 서버
//    /우편함            우편함 열기 (받은함 / 우편 쓰기)
//    /우편              위와 같음 (짧은 이름)
//    /우편함 관리        (OP) 보관 현황 · 오래된 우편 정리 · 미전달 복구 + 관리 발송 UI 열기
//                       (OP 전용: 서버 전체에게 선물 우편 — 가방·계좌에서 차감하지 않고 지급)
//    /우편함 관리 기록 <플레이어> [페이지]  (OP) 다른 사람 우편 기록 열람 전용
//                       (/우편 관리 기록 · /우편함 기록 도 같음, 콘솔에서도 가능)
//    /우편함 전체발송 <제목> <내용>          (OP) 모든 플레이어에게 시스템 편지
//    /우편함 전체지급 <아이템ID> <수량> [제목] (OP) 모든 플레이어에게 아이템 우편
//
//  ── 복사·증발 방지 설계 (핵심) ─────────────────────────────────
//   1) 편지의 첨부 아이템·돈은 **발송하는 순간 보낸 사람에게서 빠져 서버가 보관**한다.
//      (같은 아이템이 내 가방과 편지에 동시에 있는 순간이 없다 → 복사 불가)
//      가방에서 빼기 전에 발송 저널(mail_h_<hid>, 단계 표시)을 먼저 남기고,
//      서버가 꺼지면 "빼낸 것이 확인된 만큼만" 보낸 사람에게 돌려준다(복사 방지).
//   2) 수령은 **한 번만** 된다.  `claimed`+claimId 를 먼저 잠그고(저장) 넘겨줄
//      목록(mail_o_<oid>)을 기록한 뒤 지급한다. 지급 직전 단계(delivering)를
//      남겨, 지급 도중 꺼진 건은 다시 주지 않는다(복사 방지, 로그 남김).
//      가방 공간이 모자라면 발밑에 떨어뜨리지 않고 보류한다.
//   6) 저장은 항목별 키(mail_m_<id> 등)라 단일 문자열 64KB 한도에 걸리지 않는다.
//      예전 단일 문자열 데이터는 처음 한 번 자동 마이그레이션한다.
//   7) 경매 정산 등 시스템 발송: global.Mail.srv.sendSystemMail(server, {…})
//      멱등 키 지원, 오프라인 수신, 스팸 쿨다운/일일 한도 예외.
//   3) 아이템은 id + data component(NBT) 를 문자열로 그대로 옮긴다 → 인챈트·이름·강화·각인 보존.
//   4) 남의 편지는 수령·삭제할 수 없다(서버가 toUuid 를 확인한다). 클라이언트 값을 믿지 않는다.
//   5) 돈은 자체 '원' 지갑(global['RaksWallet'])에서 발송 시 차감, 수령 시 입금. 저널을 남겨
//      하나라도 실패하면 전액 되돌린다(기본 우편비·송금 수수료까지 전액 환불).
//      v25 물가(2026-12-22): 유저→유저 일반 우편은 기본 발송비 POSTAGE_FEE(500원)와
//      송금액 10,000원 초과분의 5% 송금 수수료(원 단위 내림)를 보내는 사람이 낸다.
//      받는 사람은 송금액 그대로 받고, 시스템·관리자 발송은 수수료 면제.
//      금액 계산은 Mail_Shared_v1.js 의 mailFeeOf(amount) 하나만 쓴다.
//   8) 관리자 기록 원장(mail_log_<id>): 발송 순간 첨부를 스냅샷으로 남긴다.
//      수령하면 편지 본체의 첨부는 비워지므로, 기록은 원장에서만 볼 수 있다.
//      본문은 원장에 넣지 않는다(제목·첨부·수령 여부만). 90일 보관 후 정리.
//      열람은 OP 재검증 + 감사 로그(console.info)를 남기고, 삭제·수령은 불가하다.
//
//  필요: startup_scripts/Mail_Shared_v1.js · client_scripts/Mail_Client_v1.js
//        자체 '원' 지갑 global['RaksWallet'] (2026-12-23 Numismatics 제거)
// ══════════════════════════════════════════════════════════════════════
(function () {
  // 경제 감사 로그 (2026-12-22) — 기록만, 실패해도 거래에 영향 없음
  function auditLog(entry) {
    try { if (global.EconAudit) global.EconAudit.log(entry) } catch (eEA) {}
  }
  var Mail = global.Mail
  if (!Mail) {
    console.error('[우편함] startup_scripts/Mail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CFG = Mail.CFG
  var CH = Mail.CH
  var ACT = Mail.ACT

  // ══════════════════════════════════════════════════════════════
  // 0. 도구
  // ══════════════════════════════════════════════════════════════
  function nowMs() {
    try { return Number(Date.now()) } catch (e) { return 0 }
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[우편함] ' + label + ' → ' + e)
      return undefined
    }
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
      if (typeof data.getDouble === 'function') {
        if (typeof data.contains !== 'function' || data.contains(key)) return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function nbtBool(data, key) {
    if (!data) return false
    try {
      if (typeof data.getBoolean === 'function') return Boolean(data.getBoolean(key))
    } catch (e) {}
    return Boolean(nbtNum(data, key, 0))
  }

  function tell(p, s) {
    if (!p) return
    var text = String(s === undefined || s === null ? '' : s)
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') {
        p.tell(Text.of(text))
        return
      }
    } catch (e) {}
    try { p.tell(text) } catch (e2) {}
  }

  function playerName(p) {
    if (!p) return '?'
    try { if (p.username) return String(p.username) } catch (e) {}
    try { return String(p.getName().getString()) } catch (e2) {}
    return '?'
  }

  function uuidOf(p) {
    if (!p) return ''
    try { if (p.uuid) return String(p.uuid) } catch (e) {}
    try { return String(p.getUUID()) } catch (e2) {}
    return ''
  }

  // ── 프로필 닉네임 (우편 받는 사람 표시용) ─────────────────────
  //   프로필 시스템의 persistentData 'profile_nick' 을 그대로 읽는다.
  //   표시는 "프로필닉 (마크아이디)", 닉네임이 없거나 아이디와 같으면 아이디만.
  function stripNickCodes(s) {
    try { return String(s === undefined || s === null ? '' : s).replace(/§./g, '').trim() } catch (e) { return '' }
  }

  function profileNickOnline(p) {
    if (!p) return ''
    try {
      var nbt = p.persistentData
      if (nbt) {
        var s = stripNickCodes(nbt.getString('profile_nick'))
        if (s) return s
      }
    } catch (e) {}
    return ''
  }

  // 프로필 시스템이 server.persistentData 'profile_known' 에 남긴 접속 기록
  //   uuid|username|title|nick|... — 오프라인 플레이어 닉네임 조회용
  function knownProfiles(server) {
    var out = {}
    try {
      var nbt = server ? server.persistentData : null
      if (!nbt) return out
      try { if (typeof nbt.contains === 'function' && !nbt.contains('profile_known')) return out } catch (eC) {}
      var raw = nbt.getList('profile_known', 8)
      var size = 0
      try { size = Number(raw.size()) } catch (e0) { size = 0 }
      for (var i = 0; i < size && i < 5000; i++) {
        var line = ''
        try { line = String(raw.getString(i) || '') } catch (e1) { line = '' }
        var a = line.split('|')
        if (a.length < 4) continue
        var uname = String(a[1] || '')
        out[String(a[0])] = { username: uname, nick: stripNickCodes(a[3]) || uname }
      }
    } catch (e2) {}
    return out
  }

  // 대상({uuid,name,online})의 프로필 닉네임 — 없으면 ''
  //   known 은 knownProfiles(server) 로 미리 만들어 넘긴다 (없으면 온라인만 조회)
  function profileNickOfTarget(server, t, known) {
    if (!t) return ''
    if (t.online) {
      var op = playerByUuid(server, t.uuid)
      var on = profileNickOnline(op)
      if (on) return on
    }
    if (!t.uuid || !known) return ''
    var k = known[String(t.uuid)]
    if (k && k.nick) return k.nick
    return ''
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
      } else if (typeof src.forEach === 'function') {
        src.forEach(function (pl) { list.push(pl) })
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      }
    } catch (e3) {
      return []
    }
    return list
  }

  function playerByUuid(server, uuid) {
    var want = String(uuid)
    if (!want) return null
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      if (uuidOf(players[i]) === want) return players[i]
    }
    return null
  }

  function isOp(p) {
    if (!p) return false
    try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e0) {}
    try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e1) {}
    return false
  }

  // 명령 소스(CommandSourceStack)와 플레이어 어느 쪽이든 OP(권한 2)인지 확인한다.
  // 관리자 기능은 클라이언트 값을 믿지 않고 서버에서 이 함수로 다시 검증한다.
  function sourceIsOp(source) {
    if (!source) return false
    try {
      if (typeof source.hasPermission === 'function') return Boolean(source.hasPermission(2))
    } catch (e0) {}
    try {
      if (typeof source.hasPermissions === 'function') return Boolean(source.hasPermissions(2))
    } catch (e1) {}
    return false
  }

  function serverOf(p) {
    try { if (p.server) return p.server } catch (e) {}
    try { return p.getServer() } catch (e2) {}
    return null
  }

  // 클릭하면 명령어가 실행되는 채팅 조각 — 실패하면 null
  var McClickEvent = null
  var McClickAction = null
  var McStyle = null
  var McChatFormatting = null
  try { McClickEvent = Java.loadClass('net.minecraft.network.chat.ClickEvent') } catch (e0) { McClickEvent = null }
  try { McClickAction = Java.loadClass('net.minecraft.network.chat.ClickEvent$Action') } catch (e1) { McClickAction = null }
  try { McStyle = Java.loadClass('net.minecraft.network.chat.Style') } catch (e2) { McStyle = null }
  try { McChatFormatting = Java.loadClass('net.minecraft.network.chat.ChatFormatting') } catch (e3) { McChatFormatting = null }

  function clickPart(label, colorName, cmd) {
    try {
      if (McClickEvent && McClickAction && McStyle && McChatFormatting) {
        var fmt = McChatFormatting[colorName]
        var style = McStyle.EMPTY.withColor(fmt).withClickEvent(new McClickEvent(McClickAction.RUN_COMMAND, cmd))
        return Text.of(label).withStyle(style)
      }
    } catch (e) {}
    return null
  }

  // 여러 조각을 한 줄로 — 클릭이 안 되면 명령어를 글자로 보여 준다
  function clickLine(parts) {
    var out = null
    var ok = true
    var i
    try {
      out = Text.of('')
      for (i = 0; i < parts.length; i++) {
        var part = parts[i]
        var t = null
        if (part.cmd) {
          t = clickPart(part.text, part.color || 'GOLD', part.cmd)
          if (!t) ok = false
        }
        out.append(t ? t : Text.of(part.text))
      }
      if (!ok) out.append(Text.of('  (' + parts[parts.length - 1].cmd + ' 를 채팅에 입력)'))
      return out
    } catch (e) {
      return null
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 저장소 (server.persistentData) — 항목별 키 (v2)
  //    예전에는 mail_box 하나의 문자열에 전부 넣어서 64KB(NBT 문자열 한도)를
  //    넘으면 저장이 깨졌다. 이제 항목마다 키를 나눈다.
  //      mail_meta            : V|2|seq|outSeq|인덱스세대…|마이그레이션완료
  //      mail_m_<id>          : 편지 1통 (M 줄 + A 줄들)
  //      mail_o_<oid>         : 수령 넘김 1건 (OB 줄, stage 포함)
  //      mail_h_<hid>         : 발송 저널 1건 (HL 줄 + HI 줄들, stage 포함)
  //      mail_p_<uuid>        : 아는 플레이어 1명
  //      mail_i_<hash>        : 멱등 키 기록 1건
  //      mail_s_<uuid>        : 발송 제한 카운터 1명
//      mail_log_<id>        : 관리자 기록 원장 1통 (제목·첨부 스냅샷·수령/삭제 상태)
  //      mail_idx_<n> 등      : 인덱스 샤드 (id 목록, 샤드당 6KB 이하로 쪼갬)
  //    인덱스는 append-only 다. 삭제는 레코드 키를 지우는 것으로 끝나고
  //    인덱스에 남은 id 는 읽을 때 건너뛴다(주기 정리 때 압축).
  //    레코드가 인덱스보다 먼저 기록되고, 인덱스 append 가 커밋 지점이다.
  //    한 레코드가 18KB 를 넘으면 mail_x~1, mail_x~2 … 로 쪼개 저장한다.
  //    예전 단일 문자열(mail_box/mail_out/mail_hold/mail_people)은
  //    처음 한 번 v2 로 옮기고(마이그레이션) 비운다.
  // ══════════════════════════════════════════════════════════════
  var KEY_BOX = 'mail_box'
  var KEY_OUT = 'mail_out'
  var KEY_HOLD = 'mail_hold'
  var KEY_PEOPLE = 'mail_people'
  var KEY_META = 'mail_meta'
  var CHUNK_AT = 18000
  var SHARD_AT = 6000

  function pdata(server) {
    try { return server ? server.persistentData : null } catch (e) { return null }
  }

  function rawGet(server, key) {
    var data = pdata(server)
    if (!data) return ''
    try { return String(data.getString(key) || '') } catch (e) { return '' }
  }

  function rawPut(server, key, text) {
    var data = pdata(server)
    if (!data) return false
    try {
      data.putString(key, String(text === undefined || text === null ? '' : text))
      return true
    } catch (e) { return false }
  }

  function rawHas(server, key) {
    var data = pdata(server)
    if (!data) return false
    try {
      if (typeof data.contains === 'function') return Boolean(data.contains(key))
    } catch (e) {}
    return rawGet(server, key).length > 0
  }

  function rawRemove(server, key) {
    var data = pdata(server)
    if (!data) return false
    try {
      if (typeof data.remove === 'function') { data.remove(key); return true }
    } catch (e) {}
    return rawPut(server, key, '')
  }

  // 청크 포함 읽기/쓰기/삭제. 쓰기는 읽어 되돌려 확인한다(조용한 절단 방지).
  function readKey(server, key) {
    var head = rawGet(server, key)
    if (!head) return ''
    if (head.indexOf('CH1|') !== 0) return head
    var nl = head.indexOf('\n')
    if (nl < 0) return head
    var n = Math.floor(Mail.numOf(head.substring(4, nl), 0))
    // 행 방지: 저장값이 깨져 청크 수가 비정상적으로 크면 무한에 가까운
    // 문자열 누적 루프가 된다. 상한을 넘으면 깨진 값으로 보고 버린다.
    if (!(n >= 1) || n > 512) return ''
    var parts = [head.substring(nl + 1)]
    for (var i = 1; i < n; i++) parts.push(rawGet(server, key + '~' + i))
    return parts.join('')
  }

  function chunkCountOf(server, key) {
    var head = rawGet(server, key)
    if (head.indexOf('CH1|') !== 0) return 0
    var nl = head.indexOf('\n')
    if (nl < 0) return 0
    var cn = Math.floor(Mail.numOf(head.substring(4, nl), 0))
    return (cn >= 1 && cn <= 512) ? cn : 0
  }

  function writeKey(server, key, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var oldChunks = chunkCountOf(server, key)
    var i
    if (s.length <= CHUNK_AT) {
      if (!rawPut(server, key, s)) return false
      for (i = 1; i < oldChunks; i++) rawRemove(server, key + '~' + i)
      return readKey(server, key) === s
    }
    var parts = []
    for (i = 0; i < s.length; i += CHUNK_AT) parts.push(s.substring(i, i + CHUNK_AT))
    // 본문 조각을 먼저 쓰고 머리를 마지막에 쓴다 — 중간에 꺼지면 옛 값이 남는다.
    for (i = 1; i < parts.length; i++) {
      if (!rawPut(server, key + '~' + i, parts[i])) return false
    }
    if (!rawPut(server, key, 'CH1|' + parts.length + '\n' + parts[0])) return false
    for (i = parts.length; i < oldChunks; i++) rawRemove(server, key + '~' + i)
    return readKey(server, key) === s
  }

  function removeKey(server, key) {
    var n = chunkCountOf(server, key)
    var ok = rawRemove(server, key)
    for (var i = 1; i < n; i++) rawRemove(server, key + '~' + i)
    return ok
  }

  // ── 메타 ──────────────────────────────────────────────────────
  function readMeta(server) {
    var f = Mail.unpackRec(readKey(server, KEY_META))
    var meta = { seq: 0, outSeq: 0, gen: { mail: 0, out: 0, hold: 0, people: 0, idem: 0, log: 0 }, migrated: false }
    if (String(f[0]) !== 'V') return meta
    meta.seq = Math.floor(Mail.numOf(f[2], 0))
    meta.outSeq = Math.floor(Mail.numOf(f[3], 0))
    meta.gen.mail = Math.floor(Mail.numOf(f[4], 0)) ? 1 : 0
    meta.gen.out = Math.floor(Mail.numOf(f[5], 0)) ? 1 : 0
    meta.gen.hold = Math.floor(Mail.numOf(f[6], 0)) ? 1 : 0
    meta.gen.people = Math.floor(Mail.numOf(f[7], 0)) ? 1 : 0
    meta.migrated = String(f[8]) === '1'
    meta.gen.idem = Math.floor(Mail.numOf(f[9], 0)) ? 1 : 0
    meta.gen.log = Math.floor(Mail.numOf(f[10], 0)) ? 1 : 0
    return meta
  }

  function writeMeta(server, meta) {
    return writeKey(server, KEY_META, Mail.packRec([
      'V', 2, Math.floor(Mail.numOf(meta.seq, 0)), Math.floor(Mail.numOf(meta.outSeq, 0)),
      meta.gen.mail, meta.gen.out, meta.gen.hold, meta.gen.people, meta.migrated ? 1 : 0, meta.gen.idem, meta.gen.log || 0
    ]))
  }

  // ── 인덱스 샤드 ───────────────────────────────────────────────
  var IDX_PREFIX = { mail: 'mail_idx_', out: 'mail_oidx_', hold: 'mail_hidx_', people: 'mail_pidx_', idem: 'mail_iidx_', log: 'mail_lidx_' }
  var IDX_PREFIX_B = { mail: 'mail_idxb_', out: 'mail_oidxb_', hold: 'mail_hidxb_', people: 'mail_pidxb_', idem: 'mail_iidxb_', log: 'mail_lidxb_' }

  function idxPrefix(server, name) {
    var meta = readMeta(server)
    return meta.gen[name] ? IDX_PREFIX_B[name] : IDX_PREFIX[name]
  }

  function indexRead(server, name) {
    var prefix = idxPrefix(server, name)
    var ids = []
    var seen = {}
    for (var n = 0; n < 100000; n++) {
      var text = rawGet(server, prefix + n)
      if (!text) {
        if (n === 0 && !rawHas(server, prefix + '0')) break
        if (!rawHas(server, prefix + n)) break
        continue
      }
      var parts = text.split(',')
      for (var i = 0; i < parts.length; i++) {
        var id = String(parts[i])
        if (!id || seen[id]) continue
        seen[id] = 1
        ids.push(id)
      }
    }
    return ids
  }

  function indexShardTexts(ids) {
    var shards = []
    var cur = ''
    for (var i = 0; i < ids.length; i++) {
      var id = String(ids[i])
      if (cur && (cur.length + 1 + id.length) > SHARD_AT) {
        shards.push(cur)
        cur = id
      } else {
        cur = cur ? (cur + ',' + id) : id
      }
    }
    if (cur || shards.length === 0) shards.push(cur)
    return shards
  }

  // 인덱스 끝에 id 들을 붙인다(커밋 지점). 실패하면 마지막 샤드를 되돌린다.
  function indexAppend(server, name, newIds) {
    if (!newIds || newIds.length === 0) return true
    var prefix = idxPrefix(server, name)
    var existing = indexRead(server, name)
    var have = {}
    var i
    for (i = 0; i < existing.length; i++) have[existing[i]] = 1
    var add = []
    for (i = 0; i < newIds.length; i++) {
      var id = String(newIds[i])
      if (!id || have[id]) continue
      have[id] = 1
      add.push(id)
    }
    if (add.length === 0) return true
    var all = existing.concat(add)
    var shards = indexShardTexts(all)
    var oldShards = indexShardTexts(existing)
    // 마지막 기존 샤드부터 다시 쓴다
    var startAt = Math.max(0, oldShards.length - 1)
    var written = []
    for (i = startAt; i < shards.length; i++) {
      if (rawGet(server, prefix + i) === shards[i]) continue
      if (!writeKey(server, prefix + i, shards[i])) {
        for (var k = 0; k < written.length; k++) {
          var wi = written[k]
          writeKey(server, prefix + wi, wi < oldShards.length ? oldShards[wi] : '')
        }
        return false
      }
      written.push(i)
    }
    return true
  }

  // 인덱스를 통째로 교체한다(마이그레이션·압축). 반대 세대 샤드에 쓰고
  // 메타의 세대 표시를 뒤집는 것이 커밋 지점이라 중간에 꺼져도 옛 인덱스가 남는다.
  function indexReplace(server, name, ids) {
    var meta = readMeta(server)
    var nextGen = meta.gen[name] ? 0 : 1
    var prefix = nextGen ? IDX_PREFIX_B[name] : IDX_PREFIX[name]
    var shards = indexShardTexts(ids)
    var i
    for (i = 0; i < shards.length; i++) {
      if (!writeKey(server, prefix + i, shards[i])) return false
    }
    // 새 세대의 남는 옛 샤드 제거
    for (i = shards.length; i < shards.length + 10000; i++) {
      if (!rawHas(server, prefix + i)) break
      rawRemove(server, prefix + i)
    }
    meta.gen[name] = nextGen
    if (!writeMeta(server, meta)) return false
    return true
  }

  // ── 편지 레코드 ───────────────────────────────────────────────
  // flags: 1=시스템(만료·스팸 예외) 2=관리 4=반환 우편
  var FLAG_SYSTEM = 1
  var FLAG_ADMIN = 2
  var FLAG_RETURN = 4

  function newMailRec() {
    return {
      id: '', hid: '', toUuid: '', toName: '', fromUuid: '', fromName: '',
      sentAt: 0, read: false, claimed: false, title: '', body: '', money: 0,
      items: [], idem: '', flags: 0, claimId: '', expiresAt: 0
    }
  }

  function serializeMail(m) {
    var lines = [Mail.packRec([
      'M', m.id, m.hid, m.toUuid, m.toName, m.fromUuid, m.fromName,
      Math.floor(Mail.numOf(m.sentAt, 0)), m.read ? 1 : 0, m.claimed ? 1 : 0,
      m.title, m.body, Math.max(0, Math.floor(Mail.numOf(m.money, 0))),
      m.idem || '', Math.floor(Mail.numOf(m.flags, 0)), m.claimId || '',
      Math.floor(Mail.numOf(m.expiresAt, 0))
    ])]
    for (var k = 0; k < m.items.length; k++) {
      var it = m.items[k]
      lines.push(Mail.packRec(['A', m.id, k, it.id, it.count, it.comps, it.name, it.grade, it.enh]))
    }
    return lines.join('\n')
  }

  function parseMailText(text) {
    var lines = Mail.splitLines(text)
    var m = null
    for (var i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) === 'M' && f.length >= 13) {
        m = newMailRec()
        m.id = String(f[1]); m.hid = String(f[2]); m.toUuid = String(f[3]); m.toName = String(f[4])
        m.fromUuid = String(f[5]); m.fromName = String(f[6])
        m.sentAt = Math.floor(Mail.numOf(f[7], 0))
        m.read = String(f[8]) === '1'; m.claimed = String(f[9]) === '1'
        m.title = String(f[10]); m.body = String(f[11])
        m.money = Math.max(0, Math.floor(Mail.numOf(f[12], 0)))
        m.idem = f.length > 13 ? String(f[13]) : ''
        m.flags = f.length > 14 ? Math.floor(Mail.numOf(f[14], 0)) : 0
        m.claimId = f.length > 15 ? String(f[15]) : ''
        m.expiresAt = f.length > 16 ? Math.floor(Mail.numOf(f[16], 0)) : 0
        continue
      }
      if (String(f[0]) === 'A' && f.length >= 9 && m) {
        var it = {
          idx: Math.floor(Mail.numOf(f[2], 0)), id: String(f[3]),
          count: Math.max(1, Math.floor(Mail.numOf(f[4], 1))), comps: String(f[5]),
          name: String(f[6] || f[3]), grade: String(f[7]), enh: Math.floor(Mail.numOf(f[8], 0))
        }
        it.key = it.id + '\u0001' + Mail.compsKey(it.comps)
        m.items.push(it)
      }
    }
    return (m && m.id) ? m : null
  }

  function mailKey(id) { return 'mail_m_' + String(id) }

  // ── 관리자 기록 원장 (mail_log_<id>) ───────────────────────────
  //   편지 본체는 수령 순간 첨부(items/money)가 비워지고, 삭제·만료되면
  //   레코드 자체가 사라진다. 그래서 발송 순간의 제목·첨부를 따로 스냅샷해
  //   두고 수령/읽음/삭제 상태만 갱신한다. 본문은 넣지 않는다.
  //   보관: 발송 후 LOG_KEEP_DAYS 일이 지나고 수령/삭제가 끝난 기록은 정리.
  //   아직 보관함에 있는 미수령 우편 기록은 기간이 지나도 지우지 않는다.
  var LOG_KEEP_DAYS = 90
  var LOG_PAGE_SIZE = 8

  function logKey(id) { return 'mail_log_' + String(id) }

  function logFromMail(m, seeded) {
    var items = []
    for (var i = 0; i < (m.items || []).length; i++) {
      var it = m.items[i]
      items.push({
        id: String(it.id), count: Math.max(1, Math.floor(Mail.numOf(it.count, 1))),
        name: String(it.name || it.id), grade: String(it.grade || ''),
        enh: Math.floor(Mail.numOf(it.enh, 0))
      })
    }
    return {
      id: String(m.id), toUuid: String(m.toUuid || ''), toName: String(m.toName || ''),
      fromUuid: String(m.fromUuid || ''), fromName: String(m.fromName || ''),
      sentAt: Math.floor(Mail.numOf(m.sentAt, 0)), read: Boolean(m.read),
      claimed: Boolean(m.claimed), claimedAt: 0, title: String(m.title || ''),
      money: Math.max(0, Math.floor(Mail.numOf(m.money, 0))), items: items,
      flags: Math.floor(Mail.numOf(m.flags, 0)),
      expiresAt: Math.floor(Mail.numOf(m.expiresAt, 0)), goneAt: 0,
      // 기능 도입 전에 이미 수령해 첨부가 비워진 편지는 첨부를 알 수 없다
      attachUnknown: Boolean(seeded && m.claimed && items.length === 0 &&
        Math.floor(Mail.numOf(m.money, 0)) === 0)
    }
  }

  function serializeLog(e) {
    var lines = [Mail.packRec([
      'L', e.id, e.toUuid, e.toName, e.fromUuid, e.fromName,
      Math.floor(Mail.numOf(e.sentAt, 0)), e.read ? 1 : 0, e.claimed ? 1 : 0,
      Math.floor(Mail.numOf(e.claimedAt, 0)), e.title,
      Math.max(0, Math.floor(Mail.numOf(e.money, 0))),
      Math.floor(Mail.numOf(e.flags, 0)), Math.floor(Mail.numOf(e.expiresAt, 0)),
      Math.floor(Mail.numOf(e.goneAt, 0)), e.attachUnknown ? 1 : 0
    ])]
    for (var i = 0; i < e.items.length; i++) {
      var it = e.items[i]
      lines.push(Mail.packRec(['LA', it.id, it.count, it.name, it.grade, it.enh]))
    }
    return lines.join('\n')
  }

  function parseLogText(text) {
    var lines = Mail.splitLines(text)
    var e = null
    for (var i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) === 'L' && f.length >= 12) {
        e = {
          id: String(f[1]), toUuid: String(f[2]), toName: String(f[3]),
          fromUuid: String(f[4]), fromName: String(f[5]),
          sentAt: Math.floor(Mail.numOf(f[6], 0)),
          read: String(f[7]) === '1', claimed: String(f[8]) === '1',
          claimedAt: Math.floor(Mail.numOf(f[9], 0)), title: String(f[10]),
          money: Math.max(0, Math.floor(Mail.numOf(f[11], 0))), items: [],
          flags: f.length > 12 ? Math.floor(Mail.numOf(f[12], 0)) : 0,
          expiresAt: f.length > 13 ? Math.floor(Mail.numOf(f[13], 0)) : 0,
          goneAt: f.length > 14 ? Math.floor(Mail.numOf(f[14], 0)) : 0,
          attachUnknown: f.length > 15 ? String(f[15]) === '1' : false
        }
        continue
      }
      if (String(f[0]) === 'LA' && f.length >= 4 && e) {
        e.items.push({
          id: String(f[1]), count: Math.max(1, Math.floor(Mail.numOf(f[2], 1))),
          name: String(f[3] || f[1]), grade: f.length > 4 ? String(f[4]) : '',
          enh: f.length > 5 ? Math.floor(Mail.numOf(f[5], 0)) : 0
        })
      }
    }
    return (e && e.id) ? e : null
  }

  function readLogEntry(server, id) {
    return parseLogText(readKey(server, logKey(id)))
  }

  // 기록 1건 저장. 새로 만든 경우 true (인덱스 append 는 호출자가 모아서 한다)
  function writeLogEntry(server, e) {
    var isNew = !rawHas(server, logKey(e.id))
    if (!writeKey(server, logKey(e.id), serializeLog(e))) return false
    return isNew ? 'new' : 'old'
  }

  // 편지 상태를 원장에 반영한다. 첨부 스냅샷은 처음 기록한 것을 지킨다
  // (수령 후 본체 첨부가 비워져도 원장 첨부는 남는다).
  // opts: { seeded: 도입 전 편지에서 만든 기록, gone: 삭제/정리됨 }
  // 반환: 새로 만든 기록이면 id, 아니면 ''
  function updateLogFromMail(server, m, opts) {
    if (!m || !m.id) return ''
    var o = opts || {}
    var e = readLogEntry(server, m.id)
    if (!e) {
      e = logFromMail(m, Boolean(o.seeded))
      if (o.gone) e.goneAt = nowMs()
      return writeLogEntry(server, e) === 'new' ? e.id : ''
    }
    var wasClaimed = e.claimed
    e.read = Boolean(m.read)
    e.claimed = Boolean(m.claimed)
    if (e.claimed && !wasClaimed && !e.claimedAt) e.claimedAt = nowMs()
    if (o.gone && !e.goneAt) e.goneAt = nowMs()
    // 원장 첨부가 비어 있는데 본체에 첨부가 남아 있으면 채워 넣는다
    if (e.items.length === 0 && e.money === 0 && !e.claimed &&
        ((m.items && m.items.length > 0) || Math.floor(Mail.numOf(m.money, 0)) > 0)) {
      var snap = logFromMail(m, false)
      e.items = snap.items
      e.money = snap.money
      e.attachUnknown = false
    }
    writeLogEntry(server, e)
    return ''
  }

  function appendLogIndex(server, newIds) {
    if (newIds && newIds.length > 0) indexAppend(server, 'log', newIds)
  }

  // 도입 전에 쌓인 보관함 편지를 원장에 옮긴다 (없는 것만, 한 번씩)
  function seedMailLog(server, boxIn) {
    var box = boxIn || loadBox(server)
    var newIds = []
    var made = 0
    for (var i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      if (rawHas(server, logKey(m.id))) continue
      var id = updateLogFromMail(server, m, { seeded: true })
      if (id) { newIds.push(id); made++ }
    }
    appendLogIndex(server, newIds)
    return made
  }

  function loadMailLog(server) {
    var ids = indexRead(server, 'log')
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var e = readLogEntry(server, ids[i])
      if (e) out.push(e)
    }
    return out
  }

  var lastLogPrune = 0

  // 오래된 기록 정리 — 1시간에 한 번만, 보관함에 남은 미수령은 지우지 않는다
  function pruneMailLog(server, force) {
    if (!server) return 0
    var now = nowMs()
    if (!force && lastLogPrune && (now - lastLogPrune) < 3600000) return 0
    lastLogPrune = now
    var ids = indexRead(server, 'log')
    if (ids.length === 0) return 0
    var box = loadBox(server)
    var inBox = {}
    var i
    for (i = 0; i < box.mails.length; i++) inBox[box.mails[i].id] = 1
    var limit = LOG_KEEP_DAYS * 86400000
    var keep = []
    var removed = 0
    for (i = 0; i < ids.length; i++) {
      var e = readLogEntry(server, ids[i])
      if (!e) { removed++; continue }
      var ref = Math.max(e.sentAt, e.claimedAt, e.goneAt)
      var done = e.goneAt > 0 || e.claimed || !inBox[e.id]
      if (done && ref && (now - ref) > limit) {
        removeKey(server, logKey(e.id))
        removed++
        continue
      }
      keep.push(e.id)
    }
    if (removed > 0) {
      indexReplace(server, 'log', keep)
      console.info('[우편함] 오래된 우편 기록 ' + removed + '건 정리 (보관 ' + LOG_KEEP_DAYS + '일)')
    }
    return removed
  }

  // ── 기록 표시 도구 ─────────────────────────────────────────────
  function logCleanText(raw) {
    // 채팅 색상 코드(§) 주입 방지 + 한 줄로
    return Mail.oneLine(String(raw === undefined || raw === null ? '' : raw).replace(/§./g, ''))
  }

  function fmtKst(ms) {
    var t = Math.floor(Mail.numOf(ms, 0))
    if (!t) return '시각 모름'
    var d = new Date(t + 9 * 3600000)
    return d.getUTCFullYear() + '-' + Mail.pad2(d.getUTCMonth() + 1) + '-' +
      Mail.pad2(d.getUTCDate()) + ' ' + Mail.pad2(d.getUTCHours()) + ':' +
      Mail.pad2(d.getUTCMinutes())
  }

  function logKindText(flags) {
    var kinds = []
    if (flags & FLAG_ADMIN) kinds.push('관리')
    else if (flags & FLAG_SYSTEM) kinds.push('시스템')
    if (flags & FLAG_RETURN) kinds.push('반송')
    return kinds.length ? kinds.join('·') : '일반'
  }

  function logAttachText(e) {
    if (e.attachUnknown) return '기록 없음 (기능 도입 전 수령)'
    var parts = []
    for (var i = 0; i < e.items.length; i++) {
      var it = e.items[i]
      var label = logCleanText(it.name) || it.id
      if (it.enh > 0) label += ' +' + it.enh
      if (it.grade) label += ' [' + logCleanText(it.grade) + ']'
      parts.push(label + ' x' + it.count + ' (' + it.id + ')')
    }
    if (e.money > 0) parts.push(Mail.fmtMoney(e.money) + '원')
    return parts.length ? parts.join(', ') : '없음'
  }

  function logStatusText(e) {
    if (e.goneAt > 0) {
      return (e.claimed ? '수령 후 삭제/정리' : '미수령 삭제/만료') + ' (' + fmtKst(e.goneAt) + ')'
    }
    if (e.claimed) return '수령완료' + (e.claimedAt ? ' (' + fmtKst(e.claimedAt) + ')' : '')
    return '미수령'
  }

  // 대상 플레이어의 기록(받은 것 + 보낸 것)을 최신순 페이지로 만든다.
  // 열람 전용 — 여기서 편지를 바꾸는 코드는 없다.
  function adminMailLog(server, targetName, pageIn) {
    seedMailLog(server)
    var want = Mail.trimStr(Mail.oneLine(targetName))
    if (!want) return { ok: false, why: '플레이어 이름을 적어 주세요.' }
    var target = findRecipient(server, want)
    var entries = loadMailLog(server)
    if (!target) {
      // 명부에 없어도 원장에 이름이 남아 있으면 찾는다 (동명이인은 UUID 지정 안내)
      var low = want.toLowerCase()
      var found = {}
      var foundList = []
      for (var i = 0; i < entries.length; i++) {
        var e0 = entries[i]
        var pairs = [[e0.toUuid, e0.toName], [e0.fromUuid, e0.fromName]]
        for (var k = 0; k < pairs.length; k++) {
          var u0 = String(pairs[k][0] || '')
          if (!isUuidLike(u0)) continue
          if (String(pairs[k][1] || '').toLowerCase() !== low) continue
          if (!found[u0]) { found[u0] = 1; foundList.push({ uuid: u0, name: String(pairs[k][1]) }) }
        }
      }
      if (foundList.length === 1) target = foundList[0]
      else if (foundList.length > 1) {
        return { ok: false, why: '"' + want + '" 님이 여러 명입니다. UUID로 지정해 주세요.' }
      }
    }
    if (!target) return { ok: false, why: '"' + want + '" 님을 찾지 못했습니다. (접속한 적 있는 플레이어만 조회됩니다)' }
    var mine = []
    var recv = 0
    var sent = 0
    for (var j = 0; j < entries.length; j++) {
      var e = entries[j]
      var isTo = String(e.toUuid) === String(target.uuid)
      var isFrom = String(e.fromUuid) === String(target.uuid)
      if (!isTo && !isFrom) continue
      mine.push(e)
      if (isTo) recv++
      if (isFrom) sent++
    }
    mine.sort(function (a, b) {
      var d = b.sentAt - a.sentAt
      if (d !== 0) return d
      return Math.floor(Mail.numOf(String(b.id).substring(1), 0)) -
        Math.floor(Mail.numOf(String(a.id).substring(1), 0))
    })
    var pages = Math.max(1, Math.ceil(mine.length / LOG_PAGE_SIZE))
    var page = Math.floor(Mail.numOf(pageIn, 1))
    if (!(page >= 1)) page = 1
    if (page > pages) page = pages
    var lines = []
    lines.push('[우편 기록] ' + logCleanText(target.name) + ' 님 — 총 ' + mine.length +
      '통 (받은 ' + recv + ' · 보낸 ' + sent + ') · ' + page + '/' + pages +
      '페이지 · 최신순 · 열람 전용')
    if (mine.length === 0) {
      lines.push('  기록이 없습니다. (기록은 ' + LOG_KEEP_DAYS + '일 보관, 도입 전 삭제된 우편은 없음)')
    }
    var start = (page - 1) * LOG_PAGE_SIZE
    var end = Math.min(mine.length, start + LOG_PAGE_SIZE)
    for (var n = start; n < end; n++) {
      var m = mine[n]
      var dir = (String(m.toUuid) === String(target.uuid) &&
        String(m.fromUuid) === String(target.uuid)) ? '본인' :
        (String(m.toUuid) === String(target.uuid) ? '받음' : '보냄')
      lines.push((n + 1) + '. [' + dir + '] ' + logCleanText(m.fromName || '?') + ' → ' +
        logCleanText(m.toName || '?') + ' | ' + (logCleanText(m.title) || '(제목 없음)') +
        ' | ' + fmtKst(m.sentAt) + ' KST')
      lines.push('    첨부: ' + logAttachText(m) + ' | ' + logStatusText(m) +
        ' | ' + (m.read ? '읽음' : '안읽음') + ' | ' + logKindText(m.flags) +
        ' | #' + m.id +
        (m.expiresAt && !m.claimed && !m.goneAt ? ' | 만료 ' + fmtKst(m.expiresAt) : ''))
    }
    return {
      ok: true, lines: lines, total: mine.length, recv: recv, sent: sent,
      page: page, pages: pages, targetName: String(target.name), targetUuid: String(target.uuid)
    }
  }

  function loadBox(server) {
    ensureMigrated(server)
    var meta = readMeta(server)
    var ids = indexRead(server, 'mail')
    var box = { seq: meta.seq, mails: [], byId: {}, _snap: {} }
    for (var i = 0; i < ids.length; i++) {
      var text = readKey(server, mailKey(ids[i]))
      if (!text) continue
      var m = parseMailText(text)
      if (!m) continue
      box.mails.push(m)
      box.byId[m.id] = m
      // 행 방지: 스냅샷은 저장된 원문을 그대로 쓴다 (열 때마다 전 우편 재직렬화 방지).
      // 구 형식이면 saveBox 가 한 번 다시 써서 새 형식으로 옮긴다.
      box._snap[m.id] = text
      var num = Math.floor(Mail.numOf(String(m.id).substring(1), 0))
      if (String(m.id).charAt(0) === 'm' && num > box.seq) box.seq = num
    }
    return box
  }

  // 바뀐 편지만 쓴다. 새 편지는 레코드 → 인덱스 append 순으로 커밋하고,
  // 실패하면 이번에 쓴 것을 되돌린다. 삭제는 레코드 키 삭제가 커밋이다.
  function saveBox(server, box) {
    ensureMigrated(server)
    var snap = box._snap || {}
    var current = {}
    var newIds = []
    var changed = []
    var i
    for (i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      current[m.id] = serializeMail(m)
      if (snap[m.id] === undefined) newIds.push(m.id)
      else if (snap[m.id] !== current[m.id]) changed.push(m.id)
    }
    var deleted = []
    for (var oldId in snap) {
      if (current[oldId] === undefined) deleted.push(oldId)
    }
    var writtenNew = []
    var writtenChanged = []
    function rollback() {
      var k
      for (k = 0; k < writtenNew.length; k++) removeKey(server, mailKey(writtenNew[k]))
      for (k = 0; k < writtenChanged.length; k++) writeKey(server, mailKey(writtenChanged[k]), snap[writtenChanged[k]])
    }
    for (i = 0; i < changed.length; i++) {
      if (!writeKey(server, mailKey(changed[i]), current[changed[i]])) { rollback(); return false }
      writtenChanged.push(changed[i])
    }
    for (i = 0; i < newIds.length; i++) {
      if (!writeKey(server, mailKey(newIds[i]), current[newIds[i]])) { rollback(); return false }
      writtenNew.push(newIds[i])
    }
    if (!indexAppend(server, 'mail', newIds)) { rollback(); return false }
    var ok = true
    var deletedOk = []
    var deletedSnap = {}
    for (i = 0; i < deleted.length; i++) deletedSnap[deleted[i]] = snap[deleted[i]]
    for (i = 0; i < deleted.length; i++) {
      if (!removeKey(server, mailKey(deleted[i]))) ok = false
      else { deletedOk.push(deleted[i]); delete snap[deleted[i]] }
    }
    // 관리자 기록 원장 갱신 — 커밋 뒤에만, 실패해도 우편 저장은 되돌리지 않는다
    safe('mail-log', function () {
      var logNew = []
      var li
      for (li = 0; li < newIds.length; li++) {
        var nid = updateLogFromMail(server, box.byId[newIds[li]], {})
        if (nid) logNew.push(nid)
      }
      for (li = 0; li < changed.length; li++) {
        var cid = updateLogFromMail(server, box.byId[changed[li]], { seeded: true })
        if (cid) logNew.push(cid)
      }
      for (li = 0; li < deletedOk.length; li++) {
        var oldMail = parseMailText(deletedSnap[deletedOk[li]] || '')
        if (oldMail) {
          var did = updateLogFromMail(server, oldMail, { seeded: true, gone: true })
          if (did) logNew.push(did)
        } else {
          var entry = readLogEntry(server, deletedOk[li])
          if (entry && !entry.goneAt) {
            entry.goneAt = nowMs()
            writeLogEntry(server, entry)
          }
        }
      }
      appendLogIndex(server, logNew)
    })
    for (var id in current) snap[id] = current[id]
    box._snap = snap
    var meta = readMeta(server)
    if (box.seq > meta.seq) {
      meta.seq = box.seq
      writeMeta(server, meta)
    }
    return ok
  }

  function mailsFor(box, uuid) {
    var out = []
    var u = String(uuid)
    for (var i = 0; i < box.mails.length; i++) {
      if (String(box.mails[i].toUuid) === u) out.push(box.mails[i])
    }
    return out
  }

  function unreadOf(box, uuid) {
    var list = mailsFor(box, uuid)
    var n = 0
    for (var i = 0; i < list.length; i++) if (!list[i].read) n++
    return n
  }

  function hasAttach(m) {
    if (!m) return false
    if (m.items && m.items.length > 0) return true
    return Math.floor(Mail.numOf(m.money, 0)) > 0
  }

  function nextMailId(box) {
    box.seq = Math.floor(Mail.numOf(box.seq, 0)) + 1
    return 'm' + box.seq
  }

  function mailWithHid(box, hid) {
    var h = String(hid)
    if (!h) return null
    for (var i = 0; i < box.mails.length; i++) {
      if (String(box.mails[i].hid) === h) return box.mails[i]
    }
    return null
  }

  function isUuidLike(s) {
    return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(String(s || ''))
  }

  // ── 멱등 키 기록 ──────────────────────────────────────────────
  //   mail_i_<hash> : I|원본키|stage(pending/done)|만든시각|페이로드해시 + 자유 줄들
  function idemKeyOf(rawKey) { return 'mail_i_' + Mail.hashStr(String(rawKey)) }

  function idemGet(server, rawKey) {
    var key = String(rawKey || '')
    if (!key) return null
    var lines = Mail.splitLines(readKey(server, idemKeyOf(key)))
    if (lines.length === 0) return null
    var f = Mail.unpackRec(lines[0])
    if (String(f[0]) !== 'I' || String(f[1]) !== key) return null
    return {
      key: key, stage: String(f[2]), created: Math.floor(Mail.numOf(f[3], 0)),
      hash: String(f[4] || ''), lines: lines.slice(1)
    }
  }

  function idemPut(server, rawKey, stage, hash, lines, created) {
    var key = String(rawKey || '')
    if (!key) return false
    var head = Mail.packRec(['I', key, stage, Math.floor(Mail.numOf(created, nowMs())), hash || ''])
    var all = [head].concat(lines || [])
    var storeKey = idemKeyOf(key)
    var isNew = !rawHas(server, storeKey)
    if (!writeKey(server, storeKey, all.join('\n'))) return false
    if (isNew) indexAppend(server, 'idem', [storeKey.substring(7)])
    return true
  }

  // ── 발송 제한 카운터 ──────────────────────────────────────────
  function dayKeyKst(ms) {
    var d = new Date(Math.floor(Number(ms) || 0) + 9 * 3600000)
    return d.getUTCFullYear() + '-' + Mail.pad2(d.getUTCMonth() + 1) + '-' + Mail.pad2(d.getUTCDate())
  }

  function spamGet(server, uuid) {
    var f = Mail.unpackRec(readKey(server, 'mail_s_' + String(uuid)))
    return {
      day: String(f[1] || ''), count: Math.floor(Mail.numOf(f[2], 0)), last: Math.floor(Mail.numOf(f[3], 0)),
      adminDay: String(f[4] || ''), adminCount: Math.floor(Mail.numOf(f[5], 0)), adminLast: Math.floor(Mail.numOf(f[6], 0))
    }
  }

  function spamPut(server, uuid, rec) {
    return writeKey(server, 'mail_s_' + String(uuid), Mail.packRec([
      'S', rec.day, rec.count, rec.last, rec.adminDay, rec.adminCount, rec.adminLast
    ]))
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 아는 플레이어 명부 (오프라인에게도 보낼 수 있게)
  // ══════════════════════════════════════════════════════════════
  function readPeople(server) {
    ensureMigrated(server)
    var ids = indexRead(server, 'people')
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var f = Mail.unpackRec(readKey(server, 'mail_p_' + ids[i]))
      if (String(f[0]) !== 'P' || f.length < 4) continue
      out.push({ uuid: String(f[1]), name: String(f[2]), lastSeen: Math.floor(Mail.numOf(f[3], 0)) })
    }
    return out
  }

  function rememberPlayer(server, p) {
    var u = uuidOf(p)
    if (!u) return
    ensureMigrated(server)
    var isNew = !rawHas(server, 'mail_p_' + u)
    if (!writeKey(server, 'mail_p_' + u, Mail.packRec(['P', u, playerName(p), nowMs()]))) return
    if (isNew) indexAppend(server, 'people', [u])
  }

  // 서버 전체 대상 — 접속 중인 유저 + 과거에 접속한 모든 오프라인 유저(명부)
  function allTargets(server) {
    var targets = {}
    var list = []
    var online = onlinePlayers(server)
    var i
    for (i = 0; i < online.length; i++) {
      var u = uuidOf(online[i])
      if (!u || targets[u]) continue
      targets[u] = 1
      list.push({ uuid: u, name: playerName(online[i]), online: true, lastSeen: nowMs() })
    }
    var people = readPeople(server)
    for (i = 0; i < people.length; i++) {
      var pu = String(people[i].uuid)
      if (!pu || targets[pu]) continue
      targets[pu] = 1
      list.push({ uuid: pu, name: String(people[i].name), online: false, lastSeen: people[i].lastSeen })
    }
    list.sort(function (a, b) {
      if (a.online !== b.online) return a.online ? -1 : 1
      return Math.floor(Mail.numOf(b.lastSeen, 0)) - Math.floor(Mail.numOf(a.lastSeen, 0))
    })
    return list
  }

  // 받는 사람 찾기 — 접속 중이면 그 사람, 아니면 명부에서
  //   "닉네임 (아이디)" 표시 그대로 적어도 찾고, 프로필 닉네임으로도 찾는다
  function findRecipient(server, name) {
    var want = Mail.trimStr(Mail.oneLine(name))
    if (want.charAt(0) === '@') want = want.substring(1)
    if (!want) return null
    var tries = [want]
    try {
      var m = want.match(/^(.*?)\s*\(([^()]+)\)\s*$/)
      if (m && m[2]) {
        var inner = Mail.trimStr(m[2])
        if (inner && inner.toLowerCase() !== want.toLowerCase()) tries.push(inner)
      }
    } catch (eM) {}
    var known = null
    for (var t = 0; t < tries.length; t++) {
      var w = tries[t]
      if (!w) continue
      if (isUuidLike(w)) {
        var byUuid = findRecipientByUuid(server, w)
        if (byUuid) return byUuid
      }
      var low = w.toLowerCase()
      var online = onlinePlayers(server)
      var i
      for (i = 0; i < online.length; i++) {
        if (playerName(online[i]).toLowerCase() === low) {
          return { uuid: uuidOf(online[i]), name: playerName(online[i]), online: true }
        }
        var onNick = profileNickOnline(online[i])
        if (onNick && onNick.toLowerCase() === low) {
          return { uuid: uuidOf(online[i]), name: playerName(online[i]), online: true }
        }
      }
      var people = readPeople(server)
      for (i = 0; i < people.length; i++) {
        if (String(people[i].name).toLowerCase() === low) {
          return { uuid: String(people[i].uuid), name: String(people[i].name), online: false }
        }
      }
      if (!known) known = knownProfiles(server)
      for (var pu in known) {
        var kp = known[pu]
        if (kp && kp.nick && String(kp.nick).toLowerCase() === low) {
          var byNick = findRecipientByUuid(server, pu)
          if (byNick) return byNick
        }
      }
    }
    return null
  }

  function findRecipientByUuid(server, uuid) {
    var u = String(uuid || '')
    if (!u) return null
    var p = playerByUuid(server, u)
    if (p) return { uuid: u, name: playerName(p), online: true }
    var people = readPeople(server)
    for (var i = 0; i < people.length; i++) {
      if (String(people[i].uuid) === u) return { uuid: u, name: String(people[i].name), online: false }
    }
    return null
  }

  // ── 불투명 참조(ref) — UUID 를 클라이언트에 노출하지 않고 수신자를 지정 ──
  //   서버가 켜질 때마다 바뀌는 소금으로 해시한다. 클라이언트는 ref 만 돌려준다.
  var REF_SALT = String(nowMs()) + ':' + String(Math.random()) + ':' + String(Math.random())

  function refFor(uuid) {
    return 'r' + Mail.hashStr(REF_SALT + '|' + String(uuid)).substring(0, 12)
  }

  function resolveRef(server, ref) {
    var want = String(ref || '')
    if (!want) return null
    var targets = allTargets(server)
    for (var i = 0; i < targets.length; i++) {
      if (refFor(targets[i].uuid) === want) return targets[i]
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 2-b. 예전 단일 문자열 → 항목별 키 마이그레이션 (한 번만)
  // ══════════════════════════════════════════════════════════════
  var MIG_DONE = false
  var MIG_BUSY = false

  function ensureMigrated(server) {
    if (!server || MIG_DONE || MIG_BUSY) return
    var meta = readMeta(server)
    if (meta.migrated) {
      // 마이그레이션 후 남은 예전 문자열이 있으면 비운다(원본은 v2).
      if (rawGet(server, KEY_BOX)) rawPut(server, KEY_BOX, '')
      if (rawGet(server, KEY_OUT)) rawPut(server, KEY_OUT, '')
      if (rawGet(server, KEY_HOLD)) rawPut(server, KEY_HOLD, '')
      if (rawGet(server, KEY_PEOPLE)) rawPut(server, KEY_PEOPLE, '')
      MIG_DONE = true
      return
    }
    var legacyBox = rawGet(server, KEY_BOX)
    var legacyOut = rawGet(server, KEY_OUT)
    var legacyHold = rawGet(server, KEY_HOLD)
    var legacyPeople = rawGet(server, KEY_PEOPLE)
    MIG_BUSY = true
    try {
      if (!legacyBox && !legacyOut && !legacyHold && !legacyPeople) {
        meta.migrated = true
        writeMeta(server, meta)
        MIG_DONE = true
        return
      }
      console.info('[우편함] 예전 저장 형식을 항목별 키로 옮기는 중…')
      var i
      var k
      // 편지
      var mails = []
      var byId = {}
      var seq = meta.seq
      var lines = Mail.splitLines(legacyBox)
      for (i = 0; i < lines.length; i++) {
        var f = Mail.unpackRec(lines[i])
        if (String(f[0]) === 'V') { seq = Math.max(seq, Math.floor(Mail.numOf(f[2], 0))); continue }
        if (String(f[0]) === 'M' && f.length >= 13) {
          var m = newMailRec()
          m.id = String(f[1]); m.hid = String(f[2]); m.toUuid = String(f[3]); m.toName = String(f[4])
          m.fromUuid = String(f[5]); m.fromName = String(f[6])
          m.sentAt = Math.floor(Mail.numOf(f[7], 0))
          m.read = String(f[8]) === '1'; m.claimed = String(f[9]) === '1'
          m.title = String(f[10]); m.body = String(f[11])
          m.money = Math.max(0, Math.floor(Mail.numOf(f[12], 0)))
          // 예전 일반 우편만 만료를 건다(시스템/관리 우편은 건드리지 않는다).
          if (!m.claimed && isUuidLike(m.fromUuid)) {
            m.expiresAt = m.sentAt + CFG.EXPIRE_DAYS * 86400000
          }
          if (m.id && !byId[m.id]) { mails.push(m); byId[m.id] = m }
          continue
        }
        if (String(f[0]) === 'A' && f.length >= 9) {
          var owner = byId[String(f[1])]
          if (!owner) continue
          var it = {
            idx: Math.floor(Mail.numOf(f[2], 0)), id: String(f[3]),
            count: Math.max(1, Math.floor(Mail.numOf(f[4], 1))), comps: String(f[5]),
            name: String(f[6] || f[3]), grade: String(f[7]), enh: Math.floor(Mail.numOf(f[8], 0))
          }
          it.key = it.id + '\u0001' + Mail.compsKey(it.comps)
          owner.items.push(it)
        }
      }
      // 이전 마이그레이션 시도가 중간에 실패한 뒤 새로 쌓인 v2 편지가 있으면 합친다
      var existingMailIds = indexRead(server, 'mail')
      for (i = 0; i < existingMailIds.length; i++) {
        if (byId[existingMailIds[i]]) continue
        var existingMail = parseMailText(readKey(server, mailKey(existingMailIds[i])))
        if (existingMail) { mails.push(existingMail); byId[existingMail.id] = existingMail }
      }
      var mailIds = []
      for (i = 0; i < mails.length; i++) {
        if (!writeKey(server, mailKey(mails[i].id), serializeMail(mails[i]))) throw '편지 기록 실패 ' + mails[i].id
        mailIds.push(mails[i].id)
        var num = Math.floor(Mail.numOf(String(mails[i].id).substring(1), 0))
        if (num > seq) seq = num
      }
      if (!indexReplace(server, 'mail', mailIds)) throw '편지 인덱스 실패'
      // 수령 넘김 목록
      var outIds = []
      var outLines = Mail.splitLines(legacyOut)
      for (i = 0; i < outLines.length; i++) {
        var of = Mail.unpackRec(outLines[i])
        if (String(of[0]) !== 'OB' || of.length < 4) continue
        var oid = 'lo' + i
        var entry = {
          oid: oid, uuid: String(of[1]), name: String(of[2]), kind: String(of[3]),
          money: 0, item: null, stamp: Math.floor(Mail.numOf(of[10], 0)), stage: 'pending', claimId: ''
        }
        if (entry.kind === 'money') {
          entry.money = Math.max(0, Math.floor(Mail.numOf(of[4], 0)))
        } else {
          entry.item = {
            id: String(of[4]), count: Math.max(1, Math.floor(Mail.numOf(of[5], 1))),
            comps: String(of[6]), name: String(of[7] || of[4]), grade: String(of[8]),
            enh: Math.floor(Mail.numOf(of[9], 0))
          }
        }
        if (!writeKey(server, 'mail_o_' + oid, serializeOutbox(entry))) throw '넘김 기록 실패'
        outIds.push(oid)
      }
      var existingOut = outboxEntries(server)
      for (i = 0; i < existingOut.length; i++) {
        if (outIds.indexOf(existingOut[i].oid) >= 0) continue
        if (!writeKey(server, 'mail_o_' + existingOut[i].oid, serializeOutbox(existingOut[i]))) throw '넘김 기록 실패'
        outIds.push(existingOut[i].oid)
      }
      if (!indexReplace(server, 'out', outIds)) throw '넘김 인덱스 실패'
      // 발송 저널 — 예전 기록은 단계가 없어서 'legacy' 로 표시한다.
      //   편지가 이미 있으면 버리고, 없으면 예전처럼 보낸 사람에게 돌려준다.
      var holdGroups = {}
      var holdOrder = []
      var holdLines = Mail.splitLines(legacyHold)
      for (i = 0; i < holdLines.length; i++) {
        var hf = Mail.unpackRec(holdLines[i])
        if (String(hf[0]) !== 'HL' || hf.length < 6) continue
        var hid = String(hf[1])
        if (!holdGroups[hid]) {
          holdGroups[hid] = {
            hid: hid, uuid: String(hf[2]), name: String(hf[3]), stage: 'legacy',
            taken: 0, money: 0, moneyTaken: false, mailId: '', created: nowMs(), items: []
          }
          holdOrder.push(hid)
        }
        var hg = holdGroups[hid]
        if (String(hf[4]) === 'money') {
          hg.money += Math.max(0, Math.floor(Mail.numOf(hf[5], 0)))
          hg.moneyTaken = hg.money > 0
        } else {
          hg.items.push({
            id: String(hf[5]), count: Math.max(1, Math.floor(Mail.numOf(hf[6], 1))),
            comps: String(hf[7]), name: String(hf[8] || hf[5]), grade: String(hf[9]),
            enh: Math.floor(Mail.numOf(hf[10], 0))
          })
        }
      }
      var holdIds = []
      for (i = 0; i < holdOrder.length; i++) {
        var h = holdGroups[holdOrder[i]]
        h.taken = h.items.length
        if (!writeKey(server, 'mail_h_' + h.hid, serializeHold(h))) throw '저널 기록 실패'
        holdIds.push(h.hid)
      }
      var existingHolds = holdEntries(server)
      for (i = 0; i < existingHolds.length; i++) {
        if (holdIds.indexOf(existingHolds[i].hid) >= 0) continue
        if (!writeKey(server, 'mail_h_' + existingHolds[i].hid, serializeHold(existingHolds[i]))) throw '저널 기록 실패'
        holdIds.push(existingHolds[i].hid)
      }
      if (!indexReplace(server, 'hold', holdIds)) throw '저널 인덱스 실패'
      // 명부
      var peopleIds = []
      var peopleLines = Mail.splitLines(legacyPeople)
      for (i = 0; i < peopleLines.length; i++) {
        var pf = Mail.unpackRec(peopleLines[i])
        if (String(pf[0]) !== 'P' || pf.length < 4) continue
        var pu = String(pf[1])
        if (!pu) continue
        if (!writeKey(server, 'mail_p_' + pu, Mail.packRec(['P', pu, String(pf[2]), Math.floor(Mail.numOf(pf[3], 0))]))) throw '명부 기록 실패'
        peopleIds.push(pu)
      }
      var existingPeople = readPeople(server)
      for (i = 0; i < existingPeople.length; i++) {
        if (peopleIds.indexOf(existingPeople[i].uuid) >= 0) continue
        if (!writeKey(server, 'mail_p_' + existingPeople[i].uuid,
          Mail.packRec(['P', existingPeople[i].uuid, existingPeople[i].name, existingPeople[i].lastSeen]))) throw '명부 기록 실패'
        peopleIds.push(existingPeople[i].uuid)
      }
      if (!indexReplace(server, 'people', peopleIds)) throw '명부 인덱스 실패'
      // 완료 표시가 마지막 — 중간에 꺼지면 예전 문자열이 원본으로 남아 다시 옮긴다.
      meta = readMeta(server)
      meta.seq = Math.max(meta.seq, seq)
      meta.migrated = true
      if (!writeMeta(server, meta)) throw '메타 기록 실패'
      rawPut(server, KEY_BOX, '')
      rawPut(server, KEY_OUT, '')
      rawPut(server, KEY_HOLD, '')
      rawPut(server, KEY_PEOPLE, '')
      MIG_DONE = true
      console.info('[우편함] 마이그레이션 완료 — 편지 ' + mails.length + '통 · 넘김 ' + outIds.length +
        '건 · 저널 ' + holdIds.length + '건 · 명부 ' + peopleIds.length + '명')
    } catch (e) {
      // 이번 세션에서는 다시 시도하지 않는다(재시작 때 병합하며 재시도).
      // 계속 재시도하면 그 사이 쌓인 새 우편을 덮을 수 있다.
      MIG_DONE = true
      console.error('[우편함] 마이그레이션 실패(예전 데이터 유지, 재시작 때 재시도) → ' + e)
    } finally {
      MIG_BUSY = false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 화폐 — 자체 '원' 지갑 (global['RaksWallet'] · server.persistentData)
  //    2026-12-23: Create: Numismatics 제거에 따라 지갑으로 전환.
  //    지갑 입금·차감은 한 번의 쓰기로 처리되므로 부분 입금·과다 차감이 없다.
  // ══════════════════════════════════════════════════════════════
  function walletObj() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }

  function walletCtx(p) {
    if (!p) return null
    var W = walletObj()
    if (!W || !W.srv || typeof W.srv.getBalance !== 'function') return null
    var srv = serverOf(p)
    var u = uuidOf(p)
    if (!srv || !u) return null
    return { W: W, srv: srv, uuid: String(u) }
  }

  function balanceOf(p) {
    var c = walletCtx(p)
    if (!c) return -1
    try {
      var b = Math.floor(Number(c.W.getBalance(c.srv, c.uuid)))
      return isNaN(b) ? -1 : b
    } catch (e) { return -1 }
  }

  // 정확히 amt 만큼 입금됐을 때만 true.
  function depositMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var c = walletCtx(p)
    if (!c) {
      console.error('[우편함] 지갑을 찾지 못해 입금할 수 없습니다. (' + playerName(p) + ')')
      return false
    }
    try {
      var res = c.W.deposit(c.srv, c.uuid, amt)
      if (res && res.ok && Math.floor(Number(res.added) || 0) === amt) return true
      console.error('[우편함] 입금 실패 (' + playerName(p) + ', ' + amt + '원, ' + (res ? res.reason : '응답없음') + ')')
    } catch (e) {
      console.error('[우편함] 입금 예외 (' + playerName(p) + ', ' + amt + '원): ' + e)
    }
    return false
  }

  // 정확히 amt 만큼 차감됐을 때만 true. 잔액 부족이면 아무것도 빠지지 않은 상태로 false.
  function deductMoney(p, amount) {
    var amt = Math.floor(Number(amount) || 0)
    if (!(amt > 0)) return true
    var c = walletCtx(p)
    if (!c) return false
    try {
      var res = c.W.deduct(c.srv, c.uuid, amt)
      if (res && res.ok) return true
      if (res && res.reason === 'insufficient') return false
      console.error('[우편함] 출금 실패 (' + playerName(p) + ', ' + amt + '원, ' + (res ? res.reason : '응답없음') + ')')
    } catch (e) {
      console.error('[우편함] 출금 예외 (' + playerName(p) + ', ' + amt + '원): ' + e)
    }
    return false
  }


  // ══════════════════════════════════════════════════════════════
  // 4. 아이템·가방 도구
  // ══════════════════════════════════════════════════════════════
  function invOf(p) {
    try { return p.inventory } catch (e) {}
    return null
  }

  function invSize(inv) {
    var n = -1
    try { n = Number(inv.getContainerSize()) } catch (e) {}
    if (!(n > 0)) {
      try { n = Number(inv.slots.length) } catch (e2) { n = 41 }
    }
    if (!(n > 0)) n = 41
    return Math.floor(n)
  }

  function stackAt(inv, i) {
    var st = null
    try { st = inv.getItem(i) } catch (e) { return null }
    if (!st) return null
    try { if (st.isEmpty()) return null } catch (e2) {}
    return st
  }

  function stackCount(st) {
    if (!st) return 0
    try { return Math.max(0, Math.floor(Number(st.getCount()))) } catch (e) {}
    return 0
  }

  var MAXSTACK_CACHE = {}

  function maxStackOf(rec) {
    var k = String(rec.id) + '\u0001' + Mail.compsKey(rec.comps)
    if (MAXSTACK_CACHE[k] !== undefined) return MAXSTACK_CACHE[k]
    var n = 64
    var st = Mail.makeStack(rec.id, 1, rec.comps)
    if (st) {
      try {
        var ms = Math.floor(Number(st.getMaxStackSize()))
        if (ms >= 1) n = ms
      } catch (e) {}
    }
    MAXSTACK_CACHE[k] = n
    return n
  }

  // 내 가방의 이 칸을 꺼낸다. 실제로 꺼냈는지 확인하고 레코드를 돌려준다.
  function takeSlot(p, slot, wantCount) {
    var inv = invOf(p)
    if (!inv) return null
    var size = invSize(inv)
    var idx = Math.floor(Number(slot))
    if (!(idx >= 0) || idx >= size) return null
    var st = stackAt(inv, idx)
    if (!st) return null
    var rec = Mail.itemRec(st)
    if (!rec) return null
    var want = Math.floor(Number(wantCount) || 0)
    if (want > 0 && want < rec.count) {
      // 일부만 꺼낸다 — 나머지는 칸에 남긴다
      try { st.setCount(rec.count - want) } catch (eP) { return null }
      try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (eP2) {}
      var left = stackAt(inv, idx)
      if (!left || Math.floor(Number(left.getCount())) !== rec.count - want) {
        try { st.setCount(rec.count) } catch (eP3) {}
        return null
      }
      rec.count = want
      return rec
    }
    // ★ inv.setItem(idx, null) 금지 — 바닐라 Inventory.setItem 이
    //   stack.isEmpty() 를 바로 호출해 null 에서 NPE 가 난다 (거래소와 동일, 2026-12-17).
    //   수량을 0 으로 줄여 빈 스택으로 만든다.
    try { st.setCount(0) } catch (e) { return null }
    try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e2) {}
    if (stackAt(inv, idx)) {
      // 수량 0 인데 칸이 안 비워졌으면 빈 스택 객체로 교체해 본다 (null 금지)
      var empty = null
      try { empty = Item.of('minecraft:air') } catch (e3) { empty = null }
      if (empty) {
        try { inv.setItem(idx, empty) } catch (e4) {}
        try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e5) {}
      }
    }
    if (stackAt(inv, idx)) {
      // 비우지 못했다 — 원래 수량으로 되돌리고 실패로 돌린다 (소실 방지)
      try { st.setCount(rec.count) } catch (e6) {}
      try { if (typeof inv.setChanged === 'function') inv.setChanged() } catch (e7) {}
      return null
    }
    return rec
  }

  // 아이템 하나(레코드)를 가방에 넣는다. 발밑에 떨어뜨리지 않는다.
  // 반환: { ok:true } | { ok:false, left: 남은 수량 } — 남은 건 호출자가 보류한다.
  function giveRec(p, rec) {
    if (!p || !rec) return { ok: false, left: Math.max(1, Math.floor(Mail.numOf(rec && rec.count, 1))) }
    var total = Math.max(1, Math.min(CFG.MAX_STACK_COUNT, Math.floor(Mail.numOf(rec.count, 1))))
    if (!Mail.makeStack(rec.id, 1, rec.comps)) return { ok: false, left: total, invalid: true }
    var inv = invOf(p)
    if (!inv) return { ok: false, left: total }
    var max = maxStackOf(rec)
    var left = total
    var guard = 0
    while (left > 0 && guard < 1000) {
      guard++
      var chunk = Math.min(max, left)
      var st = Mail.makeStack(rec.id, chunk, rec.comps)
      if (!st) return { ok: false, left: left, invalid: true }
      var before = stackCount(st)
      try { inv.add(st) } catch (e) {}
      var remain = stackCount(st)
      var added = before - remain
      if (added <= 0) break
      left -= added
      if (remain > 0) break
    }
    if (left <= 0) return { ok: true, left: 0 }
    return { ok: false, left: left }
  }

  // 받을 공간 시뮬레이션 — 가방을 건드리지 않고 빈 칸·같은 스택 여유를 계산한다
  function buildInvSim(p) {
    var inv = invOf(p)
    if (!inv) return null
    // inv.add 가 실제로 쓰는 칸은 핫바+메인(0~35)뿐이다.
    // 갑옷·왼손 칸(36~40)을 빈 공간으로 세면 공간이 있는 것처럼 보여
    // 수령 후 발밑 드롭/부분 지급이 생긴다.
    var size = Math.min(36, invSize(inv))
    var sim = []
    var i
    for (i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) { sim.push(null); continue }
      var rec = Mail.itemRec(st)
      if (!rec) { sim.push({ key: '\u0000unknown' + i, count: 1, max: 1 }); continue }
      sim.push({ key: rec.key, count: rec.count, max: maxStackOf(rec) })
    }
    return sim
  }

  // 시뮬레이션에 목록을 담아 본다. 다 들어가면 sim 에 반영하고 true, 아니면 sim 은 그대로 false.
  function simTryReserve(sim, list) {
    if (!list || list.length === 0) return true
    if (!sim) return false
    var trial = []
    var i
    for (i = 0; i < sim.length; i++) {
      trial.push(sim[i] ? { key: sim[i].key, count: sim[i].count, max: sim[i].max } : null)
    }
    for (var n = 0; n < list.length; n++) {
      var it = list[n]
      if (!Mail.makeStack(it.id, 1, it.comps)) return false
      var left = Math.max(1, Math.min(CFG.MAX_STACK_COUNT, Math.floor(Number(it.count) || 1)))
      var key = it.key ? String(it.key) : (String(it.id) + '\u0001' + Mail.compsKey(it.comps))
      var max = maxStackOf(it)
      for (i = 0; i < trial.length && left > 0; i++) {
        var s = trial[i]
        if (!s || s.key !== key) continue
        var room = s.max - s.count
        if (room <= 0) continue
        var put = Math.min(room, left)
        s.count += put
        left -= put
      }
      for (i = 0; i < trial.length && left > 0; i++) {
        if (trial[i]) continue
        var put2 = Math.min(max, left)
        trial[i] = { key: key, count: put2, max: max }
        left -= put2
      }
      if (left > 0) return false
    }
    for (i = 0; i < trial.length; i++) sim[i] = trial[i]
    return true
  }

  // 받을 공간이 있는지 미리 계산 (가방을 건드리지 않는 시뮬레이션)
  function canFit(p, list) {
    if (!list || list.length === 0) return true
    var sim = buildInvSim(p)
    if (!sim) return false
    return simTryReserve(sim, list)
  }

  function encodeInv(p) {
    var inv = invOf(p)
    if (!inv) return ''
    var size = invSize(inv)
    var out = []
    for (var i = 0; i < size; i++) {
      var st = stackAt(inv, i)
      if (!st) continue
      var rec = Mail.itemRec(st)
      if (!rec) continue
      out.push(Mail.packRec([i, rec.id, rec.count, Mail.visualComps(rec.comps), rec.name, rec.grade, rec.enh]))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 수령 넘김 목록 (mail_o_<oid>) — 지급 전에 먼저 기록한다
  //    stage: pending → (지급 직전) delivering → 지급 후 삭제.
  //    delivering 상태로 남은 건은 지급 도중 꺼진 것으로 보고 다시 주지
  //    않는다(복사 방지). 대신 로그를 남겨 운영자가 확인할 수 있게 한다.
  // ══════════════════════════════════════════════════════════════
  function serializeOutbox(e) {
    if (e.kind === 'money') {
      return Mail.packRec(['OB', e.oid, e.uuid, e.name, 'money', e.money, '', '', '', '', '', e.stamp, e.stage, e.claimId || ''])
    }
    var it = e.item || {}
    return Mail.packRec(['OB', e.oid, e.uuid, e.name, 'item', it.id, it.count, it.comps, it.name, it.grade, it.enh, e.stamp, e.stage, e.claimId || ''])
  }

  function parseOutboxText(text) {
    var f = Mail.unpackRec(Mail.splitLines(text)[0] || '')
    if (String(f[0]) !== 'OB' || f.length < 6) return null
    var e = {
      oid: String(f[1]), uuid: String(f[2]), name: String(f[3]), kind: String(f[4]),
      money: 0, item: null, stamp: Math.floor(Mail.numOf(f[11], 0)),
      stage: String(f[12] || 'pending'), claimId: String(f[13] || '')
    }
    if (e.kind === 'money') {
      e.money = Math.max(0, Math.floor(Mail.numOf(f[5], 0)))
    } else {
      e.item = {
        id: String(f[5]), count: Math.max(1, Math.floor(Mail.numOf(f[6], 1))),
        comps: String(f[7]), name: String(f[8] || f[5]), grade: String(f[9]),
        enh: Math.floor(Mail.numOf(f[10], 0))
      }
      e.item.key = e.item.id + '\u0001' + Mail.compsKey(e.item.comps)
    }
    return e
  }

  function outboxEntries(server) {
    ensureMigrated(server)
    var ids = indexRead(server, 'out')
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var e = parseOutboxText(readKey(server, 'mail_o_' + ids[i]))
      if (e) out.push(e)
    }
    out.sort(function (a, b) { return a.stamp - b.stamp })
    return out
  }

  function outboxCount(server, uuid) {
    var entries = outboxEntries(server)
    var u = String(uuid)
    var n = 0
    for (var i = 0; i < entries.length; i++) if (entries[i].uuid === u) n++
    return n
  }

  function saveOutboxEntry(server, e) {
    return writeKey(server, 'mail_o_' + e.oid, serializeOutbox(e))
  }

  function deleteOutboxEntry(server, oid) {
    return removeKey(server, 'mail_o_' + String(oid))
  }

  // 넘겨줄 목록에 기록한다. claimId 가 있으면 oid 가 결정적이라
  // 같은 수령을 다시 기록해도 중복되지 않는다. 기록이 먼저, 지급은 나중.
  function pushOutbox(server, uuid, name, items, money, claimId) {
    ensureMigrated(server)
    var stamp = nowMs()
    var entries = []
    var i
    for (i = 0; i < (items || []).length; i++) {
      var it = items[i]
      entries.push({
        oid: claimId ? (claimId + '-' + i) : '', uuid: String(uuid), name: String(name),
        kind: 'item', money: 0, stamp: stamp, stage: 'pending', claimId: String(claimId || ''),
        item: {
          id: String(it.id), count: Math.max(1, Math.min(CFG.MAX_STACK_COUNT, Math.floor(Mail.numOf(it.count, 1)))),
          comps: String(it.comps || ''), name: String(it.name || it.id),
          grade: String(it.grade || ''), enh: Math.floor(Mail.numOf(it.enh, 0))
        }
      })
    }
    if (Math.floor(Mail.numOf(money, 0)) > 0) {
      entries.push({
        oid: claimId ? (claimId + '-money') : '', uuid: String(uuid), name: String(name),
        kind: 'money', money: Math.floor(Mail.numOf(money, 0)), item: null,
        stamp: stamp, stage: 'pending', claimId: String(claimId || '')
      })
    }
    if (entries.length === 0) return true
    if (!claimId) {
      var meta = readMeta(server)
      for (i = 0; i < entries.length; i++) {
        meta.outSeq = Math.floor(Mail.numOf(meta.outSeq, 0)) + 1
        entries[i].oid = 'o' + meta.outSeq + '-' + stamp
      }
      writeMeta(server, meta)
    }
    var written = []
    for (i = 0; i < entries.length; i++) {
      if (rawHas(server, 'mail_o_' + entries[i].oid) && readKey(server, 'mail_o_' + entries[i].oid)) continue
      if (!saveOutboxEntry(server, entries[i])) {
        for (var k = 0; k < written.length; k++) deleteOutboxEntry(server, written[k])
        return false
      }
      written.push(entries[i].oid)
    }
    var oids = []
    for (i = 0; i < entries.length; i++) oids.push(entries[i].oid)
    if (!indexAppend(server, 'out', oids)) {
      for (i = 0; i < written.length; i++) deleteOutboxEntry(server, written[i])
      return false
    }
    return true
  }

  // 넘겨줄 목록을 실제로 지급한다. 가방에 안 들어가면 떨어뜨리지 않고 보류한다.
  function deliverOutbox(server, p) {
    var res = { given: 0, dropped: 0, failed: 0, money: 0, left: 0, ambiguous: 0 }
    if (!p) return res
    var u = uuidOf(p)
    if (!u) return res
    reconcileClaims(server, u)
    for (var pass = 0; pass < 3; pass++) {
      var entries = outboxEntries(server)
      var mine = []
      var i
      for (i = 0; i < entries.length; i++) if (entries[i].uuid === u) mine.push(entries[i])
      if (mine.length === 0) break
      var progress = false
      for (i = 0; i < mine.length; i++) {
        var e = mine[i]
        if (e.stage === 'delivering') {
          // 지급 도중 꺼진 흔적 — 이미 줬을 수 있어 다시 주지 않는다(복사 방지)
          console.error('[우편함] 지급 도중 끊긴 기록을 정리합니다(재지급 안 함): ' + e.oid + ' ' +
            (e.kind === 'money' ? (Mail.fmtMoney(e.money) + '원') : (e.item.name + ' x' + e.item.count)) +
            ' → ' + e.name + ' — 못 받았다면 운영자가 확인해 주세요.')
          deleteOutboxEntry(server, e.oid)
          res.ambiguous++
          res.failed++
          progress = true
          continue
        }
        // 기록 먼저: 지급 직전 단계를 남긴다. 기록에 실패하면 주지 않는다.
        e.stage = 'delivering'
        if (!saveOutboxEntry(server, e)) { res.failed++; continue }
        if (e.kind === 'money') {
          if (e.money > 0 && !depositMoney(p, e.money)) {
            e.stage = 'pending'
            saveOutboxEntry(server, e)
            res.failed++
            continue
          }
          res.money += e.money
          deleteOutboxEntry(server, e.oid)
          progress = true
          continue
        }
        var r = giveRec(p, e.item)
        if (r.ok) {
          res.given++
          deleteOutboxEntry(server, e.oid)
          progress = true
          continue
        }
        // 부분 지급/공간 부족 — 남은 수량만 보류로 남긴다(발밑 드롭 없음)
        if (r.left < e.item.count) {
          res.given++
          progress = true
        }
        e.item.count = Math.max(1, r.left)
        e.stage = 'pending'
        saveOutboxEntry(server, e)
        res.failed++
        if (r.invalid) {
          console.error('[우편함] 지급할 수 없는 아이템 기록: ' + e.item.id + ' (' + e.oid + ')')
        }
      }
      if (!progress) break
    }
    res.left = outboxCount(server, u)
    return res
  }

  // 수령 도중 끊긴 편지 정리 — claimed 로 잠겼지만 첨부가 아직 편지에 남아 있으면
  // 결정적 oid 로 넘김 목록을 마저 기록하고 편지를 비운다. (중복 기록 없음)
  function reconcileClaims(server, uuid) {
    var box = loadBox(server)
    var changed = false
    for (var i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      if (uuid && String(m.toUuid) !== String(uuid)) continue
      if (!m.claimed || !m.claimId) continue
      if (m.items.length === 0 && Math.floor(Mail.numOf(m.money, 0)) === 0) continue
      if (!pushOutbox(server, m.toUuid, m.toName, m.items, m.money, m.claimId)) continue
      m.items = []
      m.money = 0
      changed = true
    }
    if (changed) saveBox(server, box)
    return changed
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 발송 저널 (mail_h_<hid>) — 가방에서 빼기 전에 남긴다
  //    stage: prepared → taking → itemsTaken → moneyTaken → mailed
  //           rollback / refunded / legacy(예전 기록)
  //    taken = 가방에서 빼낸 것이 "확인된" 칸 수, moneyTaken = 차감 확인.
  //    복구는 확인된 것만 돌려준다 — 아직 안 뺀 아이템을 복제하지 않는다.
  // ══════════════════════════════════════════════════════════════
  var holdSeq = 0

  function newHoldId() {
    holdSeq++
    return 'h' + nowMs() + '-' + holdSeq + '-' + Mail.hashStr(String(Math.random())).substring(0, 6)
  }

  function serializeHold(h) {
    var lines = [Mail.packRec([
      'HL', h.hid, h.uuid, h.name, h.stage, Math.floor(Mail.numOf(h.taken, 0)),
      Math.max(0, Math.floor(Mail.numOf(h.money, 0))), h.moneyTaken ? 1 : 0,
      h.mailId || '', Math.floor(Mail.numOf(h.created, 0))
    ])]
    for (var i = 0; i < h.items.length; i++) {
      var it = h.items[i]
      lines.push(Mail.packRec(['HI', it.id, it.count, it.comps, it.name, it.grade, it.enh]))
    }
    return lines.join('\n')
  }

  function parseHoldText(text) {
    var lines = Mail.splitLines(text)
    var h = null
    for (var i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (String(f[0]) === 'HL' && f.length >= 6) {
        h = {
          hid: String(f[1]), uuid: String(f[2]), name: String(f[3]), stage: String(f[4]),
          taken: Math.floor(Mail.numOf(f[5], 0)), money: Math.max(0, Math.floor(Mail.numOf(f[6], 0))),
          moneyTaken: String(f[7]) === '1', mailId: String(f[8] || ''),
          created: Math.floor(Mail.numOf(f[9], 0)), items: []
        }
        continue
      }
      if (String(f[0]) === 'HI' && f.length >= 7 && h) {
        h.items.push({
          id: String(f[1]), count: Math.max(1, Math.floor(Mail.numOf(f[2], 1))),
          comps: String(f[3]), name: String(f[4] || f[1]), grade: String(f[5]),
          enh: Math.floor(Mail.numOf(f[6], 0))
        })
      }
    }
    return (h && h.hid) ? h : null
  }

  function holdEntries(server) {
    ensureMigrated(server)
    var ids = indexRead(server, 'hold')
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var h = parseHoldText(readKey(server, 'mail_h_' + ids[i]))
      if (h) out.push(h)
    }
    return out
  }

  // 저널을 먼저 기록한다(레코드 → 인덱스). 실패하면 발송을 시작하지 않는다.
  function holdWrite(server, h) {
    ensureMigrated(server)
    if (!writeKey(server, 'mail_h_' + h.hid, serializeHold(h))) return false
    if (!indexAppend(server, 'hold', [h.hid])) {
      removeKey(server, 'mail_h_' + h.hid)
      return false
    }
    return true
  }

  function holdUpdate(server, h) {
    return writeKey(server, 'mail_h_' + h.hid, serializeHold(h))
  }

  function holdClear(server, hid) {
    return removeKey(server, 'mail_h_' + String(hid))
  }

  // 서버가 꺼졌다 켜졌을 때: 편지가 이미 들어갔으면 저널만 지우고,
  // 아니면 확인된 만큼만 보낸 사람에게 돌려줄 목록에 넣는다.
  function recoverHold(server) {
    ensureMigrated(server)
    var holds = holdEntries(server)
    if (holds.length === 0) return 0
    var box = loadBox(server)
    var healed = 0
    for (var i = 0; i < holds.length; i++) {
      var h = holds[i]
      if (h.stage === 'refunded' || h.stage === 'mailed' || mailWithHid(box, h.hid) ||
          (h.mailId && box.byId[h.mailId])) {
        holdClear(server, h.hid)
        continue
      }
      var takenItems = h.items.slice(0, Math.max(0, Math.min(h.taken, h.items.length)))
      var refundMoney = h.moneyTaken ? h.money : 0
      if (takenItems.length === 0 && refundMoney <= 0) {
        // 아직 아무것도 빼지 않은 단계 — 돌려줄 것이 없다(복사 경로 차단)
        holdClear(server, h.hid)
        continue
      }
      // 멱등 기록을 먼저 남겨 같은 저널을 두 번 환불하지 않는다
      var idemKey = 'holdrefund:' + h.hid
      var prev = idemGet(server, idemKey)
      if (prev && prev.stage === 'done') {
        holdClear(server, h.hid)
        continue
      }
      if (!prev) idemPut(server, idemKey, 'pending', '', [], nowMs())
      if (!pushOutbox(server, h.uuid, h.name, takenItems, refundMoney, 'hold-' + h.hid)) {
        console.error('[우편함] 발송 저널 복구 기록 실패: ' + h.hid)
        continue
      }
      idemPut(server, idemKey, 'done', '', [], prev ? prev.created : nowMs())
      h.stage = 'refunded'
      holdUpdate(server, h)
      holdClear(server, h.hid)
      healed++
    }
    if (healed > 0) console.info('[우편함] 발송 도중 끊긴 우편 ' + healed + '건을 보낸 사람에게 돌려줄 목록에 넣었습니다.')
    return healed
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 상태 전송 (화면) — 최신순, UUID 대신 불투명 ref, 탭에 필요한
  //    섹션만 보낸다(페이로드 축소). 첨부/가방 컴포넌트는 아이콘용만.
  // ══════════════════════════════════════════════════════════════
  function encodeMails(list) {
    var sorted = list.slice()
    sorted.sort(function (a, b) {
      var d = Math.floor(Mail.numOf(b.sentAt, 0)) - Math.floor(Mail.numOf(a.sentAt, 0))
      if (d !== 0) return d
      return Math.floor(Mail.numOf(String(b.id).substring(1), 0)) - Math.floor(Mail.numOf(String(a.id).substring(1), 0))
    })
    var out = []
    for (var i = 0; i < sorted.length; i++) {
      var m = sorted[i]
      out.push(Mail.packRec([
        m.id, m.fromName, Math.floor(Mail.numOf(m.sentAt, 0)),
        m.read ? 1 : 0, m.claimed ? 1 : 0,
        m.title, m.body, Math.max(0, Math.floor(Mail.numOf(m.money, 0))),
        m.items.length, Math.floor(Mail.numOf(m.flags, 0)),
        (hasAttach(m) || (m.claimed && !!m.claimId)) ? 1 : 0
      ]))
    }
    return { text: out.join('\n'), sorted: sorted }
  }

  function encodeAtts(list) {
    var out = []
    for (var i = 0; i < list.length; i++) {
      var m = list[i]
      for (var k = 0; k < m.items.length; k++) {
        var it = m.items[k]
        out.push(Mail.packRec([m.id, k, it.id, it.count, Mail.visualComps(it.comps), it.name, it.grade, it.enh]))
      }
    }
    return out.join('\n')
  }

  // 'ref|아이디|온라인(1/0)|프로필닉네임' — UUID 는 보내지 않는다
  function encodePeople(server, p) {
    var me = uuidOf(p)
    var targets = allTargets(server)
    var known = null
    var out = []
    for (var i = 0; i < targets.length && out.length < 100; i++) {
      if (targets[i].uuid === me) continue
      var nick = profileNickOfTarget(server, targets[i], known)
      if (!nick && !targets[i].online) {
        if (!known) known = knownProfiles(server)
        nick = profileNickOfTarget(server, targets[i], known)
      }
      out.push(Mail.packRec([refFor(targets[i].uuid), targets[i].name, targets[i].online ? 1 : 0, nick]))
    }
    return out.join('\n')
  }

  function encodeTargets(server, list) {
    var known = null
    var out = []
    for (var i = 0; i < list.length; i++) {
      var nick = profileNickOfTarget(server, list[i], known)
      if (!nick && !list[i].online) {
        if (!known) known = knownProfiles(server)
        nick = profileNickOfTarget(server, list[i], known)
      }
      out.push(Mail.packRec([refFor(list[i].uuid), list[i].name, list[i].online ? 1 : 0, nick]))
    }
    return out.join('\n')
  }

  var lastTabByUuid = {}
  var lastStateHashByUuid = {}

  // NBT 문자열은 writeUTF 64KB 한계가 있어 긴 텍스트를 한 필드에 넣으면
  // 패킷 인코딩 실패로 접속이 끊긴다. 거래소와 같은 방식으로 12000자
  // 조각 필드(<key>0.. + <key>Parts)로 나눠 보내고, 원래 필드는 비운다.
  function putChunked(data, key, full) {
    var s = String(full || '')
    var parts = []
    for (var ci = 0; ci < s.length && parts.length < 512; ci += 12000) {
      parts.push(s.substring(ci, ci + 12000))
    }
    if (parts.length === 0) parts.push('')
    data[key + 'Parts'] = parts.length
    for (var pi = 0; pi < parts.length; pi++) data[key + pi] = parts[pi]
    data[key] = ''
  }

  function sendStateTo(server, p, msg, extra) {
    if (!p) return
    var u = uuidOf(p)
    var box = loadBox(server)
    var mine = mailsFor(box, u)
    var opFlag = isOp(p)
    var kind = (extra && extra.kind) ? String(extra.kind) : 'open'
    var tab = (extra && extra.tab) ? String(extra.tab) : (lastTabByUuid[u] || '')
    if (kind === 'admin') tab = 'admin'
    if (kind === 'bulk') tab = 'bulk'
    // 섹션 선택: 열 때는 받은함만 보내고 사람/가방/관리자 명단은 해당 탭으로
    // 옮길 때(refresh+tab) 받는다. 처음부터 전부 보내면 열림이 느려진다.
    var full = kind === 'admin'
    var secPeople = full || tab === 'write'
    var secInv = full || tab === 'write' || tab === 'admin'
    var secAdmin = opFlag && (full || tab === 'admin')
    // 단체 발송(OP) 탭 — 템플릿 목록·대상 인원. 관리 발송 화면에서도 미리 채워 둔다.
    var secBulk = opFlag && (full || tab === 'admin' || tab === 'bulk')
    var targets = (secAdmin || secBulk) ? allTargets(server) : []
    var onlineN = 0
    var ti
    for (ti = 0; ti < targets.length; ti++) if (targets[ti].online) onlineN++
    var enc = encodeMails(mine)
    var data = {
      kind: kind,
      meName: Mail.esc(playerName(p)),
      mailCount: mine.length,
      unread: unreadOf(box, u),
      balance: balanceOf(p),
      mails: enc.text,
      atts: encodeAtts(enc.sorted),
      people: secPeople ? encodePeople(server, p) : '',
      inv: secInv ? encodeInv(p) : '',
      secPeople: secPeople ? 1 : 0,
      secInv: secInv ? 1 : 0,
      secAdmin: secAdmin ? 1 : 0,
      msg: Mail.esc(msg || ''),
      sentOk: (extra && extra.sentOk) ? 1 : 0,
      adminOk: (extra && extra.adminOk) ? 1 : 0,
      adminConfirm: Mail.esc((extra && extra.adminConfirm) ? String(extra.adminConfirm) : ''),
      pending: outboxCount(server, u),
      isOp: opFlag ? 1 : 0,
      adminCount: secAdmin ? targets.length : 0,
      adminOnline: secAdmin ? onlineN : 0,
      adminList: secAdmin ? encodeTargets(server, targets) : '',
      secBulk: secBulk ? 1 : 0,
      bulkAll: secBulk ? targets.length : 0,
      bulkOnline: secBulk ? onlineN : 0,
      bulkTpls: secBulk ? encodeBulkTpls(server) : '',
      bulkOk: (extra && extra.bulkOk) ? 1 : 0,
      bulkConfirm: Mail.esc((extra && extra.bulkConfirm) ? String(extra.bulkConfirm) : ''),
      bulkSummary: Mail.esc((extra && extra.bulkSummary) ? String(extra.bulkSummary) : ''),
      claimResult: (extra && extra.claimResult) ? 1 : 0,
      claimOk: (extra && extra.claimOk) ? 1 : 0,
      claimDone: (extra && extra.claimDone) ? Math.floor(Mail.numOf(extra.claimDone, 0)) : 0,
      claimPartial: (extra && extra.claimPartial) ? Math.floor(Mail.numOf(extra.claimPartial, 0)) : 0,
      claimRemaining: (extra && extra.claimRemaining) ? Math.floor(Mail.numOf(extra.claimRemaining, 0)) : 0,
      now: nowMs()
    }
    var stateHash = Mail.hashStr(data.mails + '\n' + data.atts + '\n' + data.people + '\n' +
      data.inv + '\n' + data.adminList + '|' + data.balance + '|' + data.unread + '|' +
      data.pending + '|' + data.msg + '|' + data.sentOk + '|' + data.adminOk + '|' + data.adminConfirm +
      '|' + data.secBulk + '|' + data.bulkAll + '|' + data.bulkOnline + '|' + data.bulkTpls +
      '|' + data.bulkOk + '|' + data.bulkConfirm + '|' + data.bulkSummary)
    if (extra && extra.refresh && lastStateHashByUuid[u] === stateHash) {
      // 바뀐 게 없으면 본문 목록을 생략한 lite 상태만 보낸다
      data.mails = ''
      data.atts = ''
      data.people = ''
      data.inv = ''
      data.adminList = ''
      data.bulkTpls = ''
      data.secPeople = 0
      data.secInv = 0
      data.secAdmin = 0
      data.secBulk = 0
      data.lite = 1
    } else {
      data.lite = 0
      lastStateHashByUuid[u] = stateHash
    }
    // 길어질 수 있는 목록 텍스트는 조각 전송 (우편/첨부가 쌓이면 64KB 초과)
    putChunked(data, 'mails', data.mails)
    putChunked(data, 'atts', data.atts)
    putChunked(data, 'people', data.people)
    putChunked(data, 'inv', data.inv)
    putChunked(data, 'adminList', data.adminList)
    putChunked(data, 'bulkTpls', data.bulkTpls)
    try {
      p.sendData(CH.STATE, data)
    } catch (e) {
      console.error('[우편함] 상태 전송 실패 → ' + e)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 우편함 열기 · 읽음
  // ══════════════════════════════════════════════════════════════
  var lastRecoverAt = 0
  function openFor(server, p, msg, kind) {
    if (!p) return
    rememberPlayer(server, p)
    // 저널 복구는 1분에 한 번만 (열 때마다 전 우편 재파싱 방지)
    if (nowMs() - lastRecoverAt >= 60000) { lastRecoverAt = nowMs(); recoverHold(server) }
    cleanup(server, false)
    var res = deliverOutbox(server, p)
    var extra = {}
    if (kind === 'refresh') extra.refresh = true
    else if (kind) extra.kind = String(kind)
    if (res.given > 0 || res.money > 0) {
      sendStateTo(server, p, msg || ('[우편함] 남아 있던 첨부를 받았습니다. (아이템 ' + res.given + '칸' +
        (res.money > 0 ? ' · ' + Mail.fmtMoney(res.money) + '원' : '') + ')'), extra)
      return
    }
    sendStateTo(server, p, msg || '', extra)
  }

  function markRead(server, p, mailId) {
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return false
    if (String(m.toUuid) !== uuidOf(p)) return false
    if (m.read) return false
    m.read = true
    saveBox(server, box)
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 발송
  // ══════════════════════════════════════════════════════════════
  // slots 원소: 숫자(칸) 또는 '칸:개수' — 개수 없으면 칸 전체
  function cleanSlots(slots) {
    var out = []
    var seen = {}
    var i
    if (!slots) return out
    for (i = 0; i < slots.length; i++) {
      var raw = String(slots[i])
      var colon = raw.indexOf(':')
      var n = Math.floor(Number(colon >= 0 ? raw.substring(0, colon) : raw))
      var cnt = colon >= 0 ? Math.floor(Number(raw.substring(colon + 1))) : 0
      if (!(n >= 0)) continue
      if (seen[n]) continue
      seen[n] = 1
      out.push({ slot: n, count: cnt > 0 ? cnt : 0 })
      if (out.length >= CFG.MAX_ATTACH) break
    }
    return out
  }

  // 레코드가 실제로 만들 수 있는 아이템인지 검사 (Item.of 검사 포함)
  function validateRec(rec) {
    if (!rec || !rec.id) return false
    var count = Math.floor(Mail.numOf(rec.count, 0))
    if (!(count >= 1) || count > CFG.MAX_STACK_COUNT) return false
    return Boolean(Mail.makeStack(rec.id, 1, rec.comps))
  }

  function normalizeRec(rec, idx) {
    return {
      idx: idx,
      id: String(rec.id),
      count: Math.max(1, Math.min(CFG.MAX_STACK_COUNT, Math.floor(Mail.numOf(rec.count, 1)))),
      comps: String(rec.comps === undefined || rec.comps === null ? '' : rec.comps),
      name: String(rec.name || rec.id),
      grade: String(rec.grade === undefined || rec.grade === null ? '' : rec.grade),
      enh: Math.floor(Mail.numOf(rec.enh, 0)),
      key: String(rec.id) + '\u0001' + Mail.compsKey(rec.comps)
    }
  }

  // ItemStack 이든 레코드({id,count,comps,…})든 레코드로 바꾼다
  function recFromAny(x, idx) {
    if (!x) return null
    if (typeof x === 'object' && x.id && typeof x.getCount !== 'function' &&
        (x.comps !== undefined || x.count !== undefined)) {
      return normalizeRec(x, idx)
    }
    var rec = Mail.itemRec(x)
    return rec ? normalizeRec(rec, idx) : null
  }

  function allocateMailId(server, box) {
    var id = nextMailId(box)
    var meta = readMeta(server)
    if (box.seq > meta.seq) {
      meta.seq = box.seq
      writeMeta(server, meta)
    }
    return id
  }

  function notifyNewMail(server, toUuid, fromLabel, text) {
    var target = playerByUuid(server, toUuid)
    if (!target) return
    try { target.sendData(CH.NEWS, { from: Mail.esc(fromLabel) }) } catch (eN) {}
    var line = clickLine([
      { text: '[우편함] ', color: 'GOLD' },
      { text: text + ' ', color: 'WHITE' },
      { text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' }
    ])
    if (line) { try { target.tell(line) } catch (eT) {} }
  }

  // ── 스팸 제한 (일반 발송만 — 시스템/관리 발송은 각자 규칙) ─────
  function spamCheck(server, p) {
    var rec = spamGet(server, uuidOf(p))
    var now = nowMs()
    if (rec.last && (now - rec.last) < CFG.SEND_COOLDOWN_MS) {
      var wait = Math.ceil((CFG.SEND_COOLDOWN_MS - (now - rec.last)) / 1000)
      return '너무 빠르게 보내고 있습니다. ' + wait + '초 뒤에 다시 시도해 주세요.'
    }
    if (rec.day === dayKeyKst(now) && rec.count >= CFG.SEND_DAILY_MAX) {
      return '오늘 보낼 수 있는 우편 수(' + CFG.SEND_DAILY_MAX + '통)를 다 썼습니다. 내일 다시 보내 주세요.'
    }
    return ''
  }

  function spamRecord(server, p) {
    var rec = spamGet(server, uuidOf(p))
    var now = nowMs()
    var today = dayKeyKst(now)
    if (rec.day !== today) { rec.day = today; rec.count = 0 }
    rec.count++
    rec.last = now
    spamPut(server, uuidOf(p), rec)
  }

  // 발송 실패 되돌리기 — 넘김 목록에 먼저 기록하고 바로 지급을 시도한다.
  // 기록에 실패하면 저널을 남겨 복구가 이어받는다.
  function rollbackHold(server, p, hold, takenItems) {
    var refundMoney = hold.moneyTaken ? hold.money : 0
    if ((!takenItems || takenItems.length === 0) && refundMoney <= 0) {
      holdClear(server, hold.hid)
      return true
    }
    var idemKey = 'holdrefund:' + hold.hid
    var prev = idemGet(server, idemKey)
    if (!prev) idemPut(server, idemKey, 'pending', '', [], nowMs())
    if (!pushOutbox(server, hold.uuid, hold.name, takenItems, refundMoney, 'hold-' + hold.hid)) {
      hold.stage = 'rollback'
      hold.taken = takenItems ? takenItems.length : 0
      hold.items = takenItems || hold.items
      holdUpdate(server, hold)
      return false
    }
    idemPut(server, idemKey, 'done', '', [], prev ? prev.created : nowMs())
    hold.stage = 'refunded'
    holdUpdate(server, hold)
    holdClear(server, hold.hid)
    if (p) deliverOutbox(server, p)
    return true
  }

  var recentSendByUuid = {}

  // 보낸 사람의 가방 → 편지. 하나라도 실패하면 전부 되돌린다.
  // toRef: 명단에서 고른 수신자의 불투명 참조(있으면 이름보다 우선, 정확히 그 사람)
  // reqId: 클라이언트 요청 멱등 키(더블 클릭 중복 발송 방지)
  function sendMail(server, p, toName, title, body, slots, money, toRef, reqId) {
    if (!p || !server) return { ok: false, why: '보낼 수 없습니다.' }
    var t = Mail.trimStr(Mail.oneLine(title))
    if (!t) return { ok: false, why: '제목을 적어 주세요.' }
    if (t.length > CFG.MAX_TITLE) return { ok: false, why: '제목은 ' + CFG.MAX_TITLE + '자까지입니다.' }
    var b = String(body === undefined || body === null ? '' : body)
    if (b.length > CFG.MAX_BODY) return { ok: false, why: '내용은 ' + CFG.MAX_BODY + '자까지입니다.' }
    var amtRaw = Number(money)
    if (!isFinite(amtRaw) || amtRaw < 0 || amtRaw > CFG.MAX_MONEY || amtRaw !== Math.floor(amtRaw)) {
      return { ok: false, why: '송금액이 올바르지 않습니다. (최대 ' + Mail.fmtMoney(CFG.MAX_MONEY) + '원)' }
    }
    var amt = Math.floor(amtRaw)
    var rc = null
    if (toRef) {
      rc = resolveRef(server, toRef)
      if (!rc) return { ok: false, why: '받는 사람 명단이 오래됐습니다. 우편함을 다시 열고 골라 주세요.' }
    } else {
      rc = findRecipient(server, toName)
    }
    if (!rc) return { ok: false, why: '받는 사람 "' + Mail.trimStr(Mail.oneLine(toName)) + '" 을(를) 찾지 못했습니다.' }
    if (String(rc.uuid) === uuidOf(p)) return { ok: false, why: '자기 자신에게는 보낼 수 없습니다.' }

    // 멱등: 같은 요청이 이미 발송됐으면 다시 보내지 않는다
    var idemKey = reqId ? ('send:' + uuidOf(p) + ':' + String(reqId).substring(0, 64)) : ''
    var sendHash = Mail.hashStr(rc.uuid + '|' + t + '|' + b + '|' + amt + '|' + String(slots))
    if (idemKey) {
      var prevSend = idemGet(server, idemKey)
      if (prevSend && prevSend.stage === 'done' && (!prevSend.hash || prevSend.hash === sendHash)) {
        return { ok: true, duplicate: true, toName: rc.name, why: '이미 보낸 우편입니다.' }
      }
      // 같은 reqId 로 내용을 바꿔 보내는 경우는 새 발송으로 취급한다
    } else {
      var fp = Mail.hashStr(uuidOf(p) + '|' + rc.uuid + '|' + t + '|' + b + '|' + amt + '|' + String(slots))
      var recent = recentSendByUuid[uuidOf(p)]
      if (recent && recent.fp === fp && (nowMs() - recent.at) < 3000) {
        return { ok: true, duplicate: true, toName: rc.name, why: '이미 보낸 우편입니다.' }
      }
    }

    var spamWhy = spamCheck(server, p)
    if (spamWhy) return { ok: false, why: spamWhy }

    var box = loadBox(server)
    if (mailsFor(box, rc.uuid).length >= CFG.MAX_BOX) {
      return { ok: false, why: rc.name + ' 님의 우편함이 가득 찼습니다. (최대 ' + CFG.MAX_BOX + '통)' }
    }

    var picks = cleanSlots(slots)
    var recs = []
    var i
    for (i = 0; i < picks.length; i++) {
      var st = stackAt(invOf(p), picks[i].slot)
      if (!st) return { ok: false, why: '첨부 ' + (i + 1) + '번째 칸에 아이템이 없습니다. 다시 골라 주세요.' }
      var rec = Mail.itemRec(st)
      if (!rec || !validateRec(rec)) return { ok: false, why: '첨부할 수 없는 아이템입니다.' }
      if (picks[i].count > 0) rec.count = Math.min(rec.count, picks[i].count)
      recs.push(normalizeRec(rec, i))
    }
    if (recs.length === 0 && amt <= 0 && !b) {
      return { ok: false, why: '내용이나 첨부를 하나는 넣어 주세요.' }
    }

    // ── 우편 요금: 기본 발송비 + 송금 수수료 (받는 사람 몫이 아닌 보내는 사람 부담) ──
    //   받는 사람에게는 송금액 amt 그대로 들어간다. 저널(hold.money)에는 실제로 차감한
    //   총액(totalCost)을 적어, 실패·끊김 복구 때 수수료까지 전액 돌려준다.
    var postageFee = Mail.postageFeeOf()
    var transferFee = Mail.transferFeeOf(amt)
    var totalFee = Mail.mailFeeOf(amt)
    var totalCost = amt + totalFee

    var bal = balanceOf(p)
    if (bal < 0) {
      return { ok: false, why: '계좌를 찾지 못해 우편을 보낼 수 없습니다. (기본 우편비 ' + Mail.fmtMoney(postageFee) + '원)' }
    }
    if (bal < totalCost) {
      var needTxt = Mail.fmtMoney(totalCost) + '원'
      if (amt > 0) {
        needTxt += ' = 송금 ' + Mail.fmtMoney(amt) + ' + 우편비 ' + Mail.fmtMoney(postageFee) +
          (transferFee > 0 ? ' + 송금 수수료 ' + Mail.fmtMoney(transferFee) : '')
      } else {
        needTxt += ' (기본 우편비)'
      }
      return { ok: false, why: '잔액이 부족합니다. (필요 ' + needTxt + ' / 보유 ' + Mail.fmtMoney(bal) + '원)' }
    }

    // ── ① 저널을 먼저 기록한다 (여기서 꺼져도 확인된 만큼만 돌아온다) ──
    var mailId = allocateMailId(server, box)
    var hold = {
      hid: newHoldId(), uuid: uuidOf(p), name: playerName(p), stage: 'prepared',
      taken: 0, money: totalCost, moneyTaken: false, mailId: mailId, created: nowMs(), items: recs
    }
    if (!holdWrite(server, hold)) {
      return { ok: false, why: '우편함 기록에 실패했습니다. 아이템·금액은 그대로입니다.' }
    }

    // ── ② 가방에서 꺼낸다 (칸마다 저널에 확인 표시) ─────────────
    hold.stage = 'taking'
    holdUpdate(server, hold)
    var taken = []
    var failWhy = ''
    for (i = 0; i < picks.length; i++) {
      var rec2 = takeSlot(p, picks[i].slot, picks[i].count)
      if (!rec2) { failWhy = '가방에서 아이템을 꺼내지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; break }
      taken.push(normalizeRec(rec2, taken.length))
      hold.taken = taken.length
      hold.items = recs
      if (!holdUpdate(server, hold)) { failWhy = '우편함 기록에 실패했습니다.'; break }
    }
    if (failWhy) {
      rollbackHold(server, p, hold, taken)
      return { ok: false, why: failWhy }
    }
    hold.stage = 'itemsTaken'
    holdUpdate(server, hold)

    // ── ③ 돈 차감 (잔액 검증 포함) — 송금액 + 기본 우편비 + 송금 수수료 ──
    if (totalCost > 0) {
      if (!deductMoney(p, totalCost)) {
        rollbackHold(server, p, hold, taken)
        return { ok: false, why: '우편비·송금 처리에 실패했습니다. 아이템·금액은 그대로입니다.' }
      }
      hold.moneyTaken = true
      hold.stage = 'moneyTaken'
      if (!holdUpdate(server, hold)) {
        rollbackHold(server, p, hold, taken)
        return { ok: false, why: '우편함 기록에 실패했습니다. 아이템·금액은 돌려드립니다.' }
      }
    }

    // ── ④ 편지 넣기 ─────────────────────────────────────────────
    var m = newMailRec()
    m.id = mailId
    m.hid = hold.hid
    m.toUuid = String(rc.uuid)
    m.toName = String(rc.name)
    m.fromUuid = uuidOf(p)
    m.fromName = playerName(p)
    m.sentAt = nowMs()
    m.title = t
    m.body = b
    m.money = amt
    m.expiresAt = m.sentAt + CFG.EXPIRE_DAYS * 86400000
    for (i = 0; i < taken.length; i++) m.items.push(taken[i])
    box.mails.push(m)
    box.byId[m.id] = m
    if (!saveBox(server, box)) {
      rollbackHold(server, p, hold, taken)
      return { ok: false, why: '우편함 저장에 실패했습니다. 아이템·금액은 돌려드립니다.' }
    }

    // ── ⑤ 완료 ──────────────────────────────────────────────────
    hold.stage = 'mailed'
    holdUpdate(server, hold)
    holdClear(server, hold.hid)
    spamRecord(server, p)
    if (idemKey) idemPut(server, idemKey, 'done', sendHash, [Mail.packRec(['R', mailId])], nowMs())
    else recentSendByUuid[uuidOf(p)] = { fp: Mail.hashStr(uuidOf(p) + '|' + rc.uuid + '|' + t + '|' + b + '|' + amt + '|' + String(slots)), at: nowMs() }
    notifyNewMail(server, rc.uuid, playerName(p), playerName(p) + ' 님에게서 편지가 도착했습니다.')
    var auditItems = []
    for (var ai = 0; ai < taken.length; ai++) auditItems.push(taken[ai].id + 'x' + taken[ai].count)
    auditLog({ kind: 'mail_send', player: playerName(p), uuid: uuidOf(p), counterparty: rc.name,
      item: auditItems.join(','), count: taken.length, amount: -totalCost,
      balanceBefore: bal, balanceAfter: balanceOf(p), ref: mailId,
      note: '송금 ' + amt + '원 · 우편비 ' + postageFee + '원 · 송금수수료 ' + transferFee + '원 · 제목 ' + t })
    console.info('[우편함] 발송 ' + playerName(p) + ' → ' + rc.name + ' (' + mailId + ', ' + taken.length + '칸, ' +
      Mail.fmtMoney(amt) + '원 · 우편비 ' + postageFee + '원' +
      (transferFee > 0 ? ' · 송금 수수료 ' + transferFee + '원' : '') + ' · 총 차감 ' + Mail.fmtMoney(totalCost) + '원)')
    return {
      ok: true, id: mailId, toName: rc.name, online: rc.online, items: taken.length, money: amt,
      postageFee: postageFee, transferFee: transferFee, fee: totalFee, totalCost: totalCost
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-a. 시스템 발송 API (경매 정산·낙찰·유찰 반환·상회 입찰 환불 등)
  //   global.Mail.srv.sendSystemMail(server, {
  //     toUuid,            // 받는 사람 UUID (오프라인 가능, 필수)
  //     toName,            // 표시 이름 (없으면 명부에서 찾음)
  //     fromLabel,         // 보낸 사람 표시 (기본 '서버', 예: '경매장')
  //     title, body,
  //     items: [ItemStack | {id,count,comps,name,grade,enh}],  // 최대 4칸
  //     money,             // 동봉 금액 (계좌 차감 없음, 수령 시 입금)
  //     idemKey,           // 멱등 키 — 같은 키 재호출은 중복 발송 없이 이전 결과 반환
  //     expireDays         // 0/없음 = 만료 없음 (정산금은 기본 만료 없음)
  //   }) → { ok, id, duplicate, code, why, items, money }
  //   스팸 쿨다운/일일 한도 예외. 일반 우편함 상한(60)도 넘을 수 있고
  //   절대 상한(300)에서만 code:'box_full' 로 실패한다(호출자가 재시도).
  //   잘못된 아이템/금액은 조용히 버리지 않고 ok:false 로 돌려준다.
  // ══════════════════════════════════════════════════════════════
  function sendSystemMail(server, opts) {
    var o = opts || {}
    if (!server) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var toUuid = String(o.toUuid || '')
    if (!isUuidLike(toUuid)) return { ok: false, code: 'bad_recipient', why: '받는 사람 UUID가 올바르지 않습니다.' }
    var amtRaw = o.money === undefined || o.money === null ? 0 : Number(o.money)
    if (!isFinite(amtRaw) || amtRaw < 0 || amtRaw > CFG.MAX_MONEY || amtRaw !== Math.floor(amtRaw)) {
      return { ok: false, code: 'bad_money', why: '금액이 올바르지 않습니다.' }
    }
    var amt = Math.floor(amtRaw)
    var rawItems = o.items || o.stacks || []
    if (rawItems.length > CFG.MAX_ATTACH) {
      return { ok: false, code: 'too_many_items', why: '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다. 나눠서 보내 주세요.' }
    }
    var recs = []
    var i
    for (i = 0; i < rawItems.length; i++) {
      var rec = recFromAny(rawItems[i], i)
      if (!rec || !validateRec(rec)) {
        return { ok: false, code: 'bad_item', why: '첨부 ' + (i + 1) + '번째 아이템을 만들 수 없습니다.' }
      }
      recs.push(rec)
    }
    var title = Mail.trimStr(Mail.oneLine(o.title || '알림'))
    if (!title) title = '알림'
    var truncated = false
    if (title.length > CFG.MAX_TITLE) { title = title.substring(0, CFG.MAX_TITLE); truncated = true }
    var body = String(o.body === undefined || o.body === null ? '' : o.body)
    if (body.length > CFG.MAX_BODY) { body = body.substring(0, CFG.MAX_BODY); truncated = true }
    var label = Mail.trimStr(Mail.oneLine(o.fromLabel || '서버')) || '서버'
    if (label.length > CFG.NAME_MAX) label = label.substring(0, CFG.NAME_MAX)
    var toName = String(o.toName || '')
    if (!toName) {
      var found = findRecipientByUuid(server, toUuid)
      toName = found ? found.name : ''
    }
    var expireDays = Math.floor(Mail.numOf(o.expireDays, 0))

    var box = loadBox(server)
    var idemKey = o.idemKey ? ('sys:' + String(o.idemKey).substring(0, 128)) : ''
    var payloadHash = Mail.hashStr(toUuid + '|' + label + '|' + title + '|' + body + '|' + amt + '|' +
      recs.map(function (r) { return r.id + 'x' + r.count + r.comps }).join(','))
    var plannedId = ''
    if (idemKey) {
      var prev = idemGet(server, idemKey)
      if (prev) {
        if (prev.hash && prev.hash !== payloadHash) {
          return { ok: false, code: 'idem_conflict', why: '같은 멱등 키로 다른 우편을 보내려 했습니다.' }
        }
        var pf = prev.lines.length ? Mail.unpackRec(prev.lines[0]) : []
        plannedId = String(pf[1] || '')
        if (plannedId && box.byId[plannedId]) {
          if (prev.stage !== 'done') idemPut(server, idemKey, 'done', payloadHash, prev.lines, prev.created)
          return { ok: true, duplicate: true, id: plannedId, items: recs.length, money: amt, why: '이미 보낸 우편입니다.' }
        }
        if (prev.stage === 'done' && plannedId) {
          // 편지가 삭제/만료된 뒤의 재호출 — 다시 보내지 않는다
          return { ok: true, duplicate: true, id: plannedId, items: recs.length, money: amt, why: '이미 보낸 우편입니다.' }
        }
        // pending 인데 편지가 없다 — 계획된 id 로 마저 보낸다
      }
    }
    if (mailsFor(box, toUuid).length >= CFG.MAX_BOX_HARD) {
      return { ok: false, code: 'box_full', why: '받는 사람 우편함이 가득 찼습니다.' }
    }
    var mailId = plannedId || allocateMailId(server, box)
    var numId = Math.floor(Mail.numOf(String(mailId).substring(1), 0))
    if (numId > box.seq) box.seq = numId
    if (idemKey && !plannedId) {
      if (!idemPut(server, idemKey, 'pending', payloadHash, [Mail.packRec(['P', mailId, toUuid])], nowMs())) {
        return { ok: false, code: 'storage', why: '멱등 기록에 실패했습니다. 다시 시도해 주세요.' }
      }
    }
    var m = newMailRec()
    m.id = mailId
    m.toUuid = toUuid
    m.toName = toName
    m.fromUuid = String(o.fromUuid || 'system')
    m.fromName = label
    m.sentAt = nowMs()
    m.title = title
    m.body = body
    m.money = amt
    m.idem = idemKey
    m.flags = FLAG_SYSTEM | (o.returnMail ? FLAG_RETURN : 0)
    m.expiresAt = expireDays > 0 ? (m.sentAt + expireDays * 86400000) : 0
    for (i = 0; i < recs.length; i++) m.items.push(recs[i])
    box.mails.push(m)
    box.byId[m.id] = m
    if (!saveBox(server, box)) {
      return { ok: false, code: 'storage', why: '우편함 저장에 실패했습니다. 다시 시도해 주세요.' }
    }
    if (idemKey) idemPut(server, idemKey, 'done', payloadHash, [Mail.packRec(['P', mailId, toUuid])], nowMs())
    notifyNewMail(server, toUuid, label, '새 우편이 도착했습니다.')
    var auditSysItems = []
    for (var asi = 0; asi < recs.length; asi++) auditSysItems.push(recs[asi].id + 'x' + recs[asi].count)
    auditLog({ kind: 'mail_send_system', player: String(o.toName || ''), uuid: toUuid, counterparty: label,
      item: auditSysItems.join(','), count: recs.length, amount: amt,
      balanceBefore: -1, balanceAfter: -1, ref: mailId,
      note: '시스템 발송 · 동봉금은 수령 시 입금 · 제목 ' + String(o.title || '') })
    return { ok: true, id: mailId, items: recs.length, money: amt, truncated: truncated }
  }

  function sendSystem(server, toUuid, toName, title, body, stacks, money, idemKey) {
    return sendSystemMail(server, {
      toUuid: toUuid, toName: toName, title: title, body: body,
      items: stacks || [], money: money, fromLabel: '서버', idemKey: idemKey || ''
    })
  }

  // ══════════════════════════════════════════════════════════════
  // 9-a2. 인벤토리 초과분 자동 우편 — 시스템 발급·반환 공용
  //   global.Mail.srv.sendOverflow(server, {
  //     toUuid, toName, fromLabel, title, body,
  //     items: [ItemStack | {id,count,comps,name,grade,enh}],  // 개수 제한 없음
  //     money, idemKey, expireDays
  //   }) → { ok, ids, mails, sent, items, money, duplicate, code, why }
  //   · 스택을 아이템 최대 겹침 수로 나눈 뒤 한 통에 MAX_ATTACH(4)칸씩 묶어
  //     여러 통으로 보낸다(4칸 초과·스택 초과 수량도 안전하게 분할).
  //   · 한 번의 saveBox 로 전부 저장하거나 전부 실패한다(반쪽 발송 없음).
  //   · idemKey 가 있으면 통마다 '#p1', '#p2' … 접미사로 멱등 기록 → 재시도에 중복 없음.
  //   · 받는 사람 우편함이 절대 상한(MAX_BOX_HARD)에 닿으면 code:'box_full' 로 실패한다.
  // ══════════════════════════════════════════════════════════════
  function overflowRecsOf(rawItems) {
    var out = []
    var i
    if (!rawItems) return out
    for (i = 0; i < rawItems.length; i++) {
      var x = rawItems[i]
      if (!x) return null
      var rec = null
      if (typeof x === 'object' && x.id && typeof x.getCount !== 'function' &&
          (x.comps !== undefined || x.count !== undefined)) {
        rec = {
          id: String(x.id),
          count: Math.max(1, Math.floor(Mail.numOf(x.count, 1))),
          comps: String(x.comps === undefined || x.comps === null ? '' : x.comps),
          name: String(x.name || x.id),
          grade: String(x.grade === undefined || x.grade === null ? '' : x.grade),
          enh: Math.floor(Mail.numOf(x.enh, 0))
        }
      } else {
        rec = Mail.itemRec(x)
      }
      if (!rec || !rec.id) return null
      if (!Mail.makeStack(rec.id, 1, rec.comps)) return null
      rec.key = rec.id + '\u0001' + Mail.compsKey(rec.comps)
      out.push(rec)
    }
    return out
  }

  function splitOverflowSlots(recs) {
    var slots = []
    var i
    for (i = 0; i < recs.length; i++) {
      var rec = recs[i]
      var max = maxStackOf(rec)
      if (!(max >= 1)) max = 64
      var left = Math.max(1, Math.floor(Mail.numOf(rec.count, 1)))
      while (left > 0) {
        var take = Math.min(max, left)
        slots.push({
          id: rec.id, count: take, comps: rec.comps, name: rec.name,
          grade: rec.grade, enh: rec.enh, key: rec.key
        })
        left -= take
      }
    }
    return slots
  }

  function sendOverflow(server, opts) {
    var o = opts || {}
    if (!server) return { ok: false, code: 'no_server', why: '서버를 찾지 못했습니다.' }
    var toUuid = String(o.toUuid || '')
    if (!isUuidLike(toUuid)) return { ok: false, code: 'bad_recipient', why: '받는 사람 UUID가 올바르지 않습니다.' }
    var amtRaw = o.money === undefined || o.money === null ? 0 : Number(o.money)
    if (!isFinite(amtRaw) || amtRaw < 0 || amtRaw > CFG.MAX_MONEY || amtRaw !== Math.floor(amtRaw)) {
      return { ok: false, code: 'bad_money', why: '금액이 올바르지 않습니다.' }
    }
    var amt = Math.floor(amtRaw)
    var recs = overflowRecsOf(o.items || o.stacks || [])
    if (!recs) return { ok: false, code: 'bad_item', why: '보낼 아이템을 만들 수 없습니다.' }
    var slots = splitOverflowSlots(recs)
    if (slots.length === 0 && amt === 0) {
      return { ok: true, ids: [], mails: 0, sent: 0, items: 0, money: 0, duplicate: true }
    }
    var title = Mail.trimStr(Mail.oneLine(o.title || '알림'))
    if (!title) title = '알림'
    if (title.length > CFG.MAX_TITLE) title = title.substring(0, CFG.MAX_TITLE)
    var body = String(o.body === undefined || o.body === null ? '' : o.body)
    if (body.length > CFG.MAX_BODY) body = body.substring(0, CFG.MAX_BODY)
    var label = Mail.trimStr(Mail.oneLine(o.fromLabel || '서버')) || '서버'
    if (label.length > CFG.NAME_MAX) label = label.substring(0, CFG.NAME_MAX)
    var toName = String(o.toName || '')
    if (!toName) {
      var found = findRecipientByUuid(server, toUuid)
      toName = found ? found.name : ''
    }
    var expireDays = Math.floor(Mail.numOf(o.expireDays, 0))
    var baseIdem = o.idemKey ? String(o.idemKey).substring(0, 110) : ''

    var chunks = []
    var ci
    if (slots.length === 0) {
      chunks.push([])
    } else {
      for (ci = 0; ci < slots.length; ci += CFG.MAX_ATTACH) {
        chunks.push(slots.slice(ci, ci + CFG.MAX_ATTACH))
      }
    }

    var box = loadBox(server)
    var now = nowMs()
    var plan = []
    var i
    for (ci = 0; ci < chunks.length; ci++) {
      var cRecs = chunks[ci]
      var cMoney = ci === 0 ? amt : 0
      var idemRaw = baseIdem ? ('sys:' + baseIdem + '#p' + (ci + 1)) : ''
      var hash = Mail.hashStr(toUuid + '|' + label + '|' + title + '|' + body + '|' + cMoney + '|' +
        cRecs.map(function (r) { return r.id + 'x' + r.count + r.comps }).join(','))
      var item = { recs: cRecs, money: cMoney, idem: idemRaw, hash: hash, mailId: '', duplicate: false }
      if (idemRaw) {
        var prev = idemGet(server, idemRaw)
        if (prev) {
          if (prev.hash && prev.hash !== hash) {
            return { ok: false, code: 'idem_conflict', why: '같은 멱등 키로 다른 우편을 보내려 했습니다.' }
          }
          var pf = prev.lines.length ? Mail.unpackRec(prev.lines[0]) : []
          var plannedId = String(pf[1] || '')
          if (plannedId && box.byId[plannedId]) {
            if (prev.stage !== 'done') idemPut(server, idemRaw, 'done', hash, prev.lines, prev.created)
            item.mailId = plannedId
            item.duplicate = true
            plan.push(item)
            continue
          }
          if (prev.stage === 'done' && plannedId) {
            // 편지가 이미 삭제/만료된 뒤의 재호출 — 다시 보내지 않는다
            item.mailId = plannedId
            item.duplicate = true
            plan.push(item)
            continue
          }
          // pending 인데 편지가 없다 — 계획된 id 로 마저 보낸다
          item.mailId = plannedId
        }
      }
      plan.push(item)
    }

    var newCount = 0
    for (i = 0; i < plan.length; i++) if (!plan[i].duplicate) newCount++
    if (mailsFor(box, toUuid).length + newCount > CFG.MAX_BOX_HARD) {
      return { ok: false, code: 'box_full', why: '받는 사람 우편함이 가득 찼습니다.' }
    }
    if (newCount === 0) {
      var dupIds = []
      for (i = 0; i < plan.length; i++) dupIds.push(plan[i].mailId)
      return { ok: true, ids: dupIds, mails: plan.length, sent: 0, items: slots.length, money: amt, duplicate: true, why: '이미 보낸 우편입니다.' }
    }

    var meta = readMeta(server)
    var nextSeq = Math.max(Math.floor(Mail.numOf(box.seq, 0)), Math.floor(Mail.numOf(meta.seq, 0)))
    for (i = 0; i < plan.length; i++) {
      var pl = plan[i]
      if (pl.duplicate) continue
      if (pl.mailId) {
        var n0 = Math.floor(Mail.numOf(String(pl.mailId).substring(1), 0))
        if (n0 > nextSeq) nextSeq = n0
      } else {
        nextSeq++
        pl.mailId = 'm' + nextSeq
      }
    }
    if (nextSeq > box.seq) box.seq = nextSeq
    if (box.seq > meta.seq) {
      meta.seq = box.seq
      writeMeta(server, meta)
    }

    // 멱등 기록을 먼저 pending 으로 남긴다 — 저장 실패 뒤 재시도 때 같은 id 로 마저 보낸다
    for (i = 0; i < plan.length; i++) {
      var pl2 = plan[i]
      if (pl2.duplicate || !pl2.idem) continue
      var prev2 = idemGet(server, pl2.idem)
      if (prev2 && prev2.stage === 'pending' && prev2.lines.length) continue
      if (!idemPut(server, pl2.idem, 'pending', pl2.hash, [Mail.packRec(['P', pl2.mailId, toUuid])], now)) {
        return { ok: false, code: 'storage', why: '멱등 기록에 실패했습니다. 다시 시도해 주세요.' }
      }
    }

    for (i = 0; i < plan.length; i++) {
      var pl3 = plan[i]
      if (pl3.duplicate) continue
      var m = newMailRec()
      m.id = pl3.mailId
      m.toUuid = toUuid
      m.toName = toName
      m.fromUuid = String(o.fromUuid || 'system')
      m.fromName = label
      m.sentAt = now
      m.title = title
      m.body = body
      m.money = pl3.money
      m.idem = pl3.idem
      m.flags = FLAG_SYSTEM | (o.returnMail ? FLAG_RETURN : 0)
      m.expiresAt = expireDays > 0 ? (now + expireDays * 86400000) : 0
      for (var k = 0; k < pl3.recs.length; k++) m.items.push(normalizeRec(pl3.recs[k], k))
      box.mails.push(m)
      box.byId[m.id] = m
    }
    if (!saveBox(server, box)) {
      return { ok: false, code: 'storage', why: '우편함 저장에 실패했습니다. 다시 시도해 주세요.' }
    }
    for (i = 0; i < plan.length; i++) {
      var pl4 = plan[i]
      if (pl4.duplicate || !pl4.idem) continue
      idemPut(server, pl4.idem, 'done', pl4.hash, [Mail.packRec(['P', pl4.mailId, toUuid])], now)
    }
    var ids = []
    for (i = 0; i < plan.length; i++) ids.push(plan[i].mailId)
    notifyNewMail(server, toUuid, label, '새 우편이 도착했습니다.')
    auditLog({ kind: 'mail_send_system', player: String(o.toName || ''), uuid: toUuid, counterparty: label,
      item: slots.length + '칸', count: slots.length, amount: amt,
      balanceBefore: -1, balanceAfter: -1, ref: ids.join(','),
      note: '시스템 발송(분할 ' + plan.length + '통) · 동봉금은 수령 시 입금 · 제목 ' + String(o.title || '') })
    return { ok: true, ids: ids, mails: plan.length, sent: newCount, items: slots.length, money: amt, duplicate: false }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-b. (OP 전용) 관리 선물 발송
  //   · 첨부 아이템은 관리자 가방에서 "복제"해서 나눠 준다 — 가방 차감 없음.
  //     복제할 때 고유 식별자(uuid/unique/serial 류)는 지운다(가능 범위).
  //   · 동봉 금액은 계좌에서 빼지 않고 서버가 지급한다 — 상한 있음.
  //   · 확인 단계: 처음 누르면 요약을 돌려주고, 같은 내용으로 한 번 더
  //     눌러야(확인 토큰) 실제로 보낸다. 멱등 키로 중복 발송을 막는다.
  //   · 권한은 서버에서 다시 확인한다(클라이언트 값을 믿지 않는다).
  // ══════════════════════════════════════════════════════════════
  function cloneRec(rec, idx) {
    var c = normalizeRec(rec, idx)
    c.comps = Mail.scrubUniqueComps(c.comps)
    c.key = c.id + '\u0001' + Mail.compsKey(c.comps)
    return c
  }

  var adminConfirmByUuid = {}

  function adminSpamCheck(server, p) {
    var rec = spamGet(server, uuidOf(p))
    var now = nowMs()
    if (rec.adminLast && (now - rec.adminLast) < CFG.ADMIN_COOLDOWN_MS) {
      return '관리 발송 쿨다운 중입니다. ' + Math.ceil((CFG.ADMIN_COOLDOWN_MS - (now - rec.adminLast)) / 1000) + '초 뒤에 다시 시도해 주세요.'
    }
    if (rec.adminDay === dayKeyKst(now) && rec.adminCount >= CFG.ADMIN_DAILY_MAX) {
      return '오늘 관리 발송 한도(' + CFG.ADMIN_DAILY_MAX + '회)를 다 썼습니다.'
    }
    return ''
  }

  function adminSpamRecord(server, p) {
    var rec = spamGet(server, uuidOf(p))
    var now = nowMs()
    var today = dayKeyKst(now)
    if (rec.adminDay !== today) { rec.adminDay = today; rec.adminCount = 0 }
    rec.adminCount++
    rec.adminLast = now
    spamPut(server, uuidOf(p), rec)
  }

  function adminSend(server, p, fromLabel, title, body, slots, money, whoRaw, opts) {
    var o = opts || {}
    if (!server || !p) return { ok: false, why: '보낼 수 없습니다.' }
    if (!sourceIsOp(p) || !isOp(p)) return { ok: false, why: '관리자(OP) 전용입니다.' }
    var t = Mail.trimStr(Mail.oneLine(title))
    if (!t) return { ok: false, why: '제목을 적어 주세요.' }
    if (t.length > CFG.MAX_TITLE) return { ok: false, why: '제목은 ' + CFG.MAX_TITLE + '자까지입니다.' }
    var b = String(body === undefined || body === null ? '' : body)
    if (b.length > CFG.MAX_BODY) return { ok: false, why: '내용은 ' + CFG.MAX_BODY + '자까지입니다.' }
    var amtRaw = Number(money)
    if (!isFinite(amtRaw) || amtRaw < 0 || amtRaw !== Math.floor(amtRaw)) {
      return { ok: false, why: '동봉 금액이 올바르지 않습니다.' }
    }
    var amt = Math.floor(amtRaw)
    if (amt > CFG.ADMIN_MAX_MONEY_EACH) {
      return { ok: false, why: '관리 발송 동봉 금액은 1인당 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.' }
    }
    var label = Mail.trimStr(Mail.oneLine(fromLabel)) || '서버'
    if (label.length > CFG.NAME_MAX) label = label.substring(0, CFG.NAME_MAX)

    // 중단된 관리 발송 재시도 — 저장된 계획(내용·아이템·대상)으로 마저 보낸다.
    // (그 사이 관리자 가방이 바뀌어도 원래 계획대로 완성된다)
    var resumed = false
    var resumeIdemKey = o.idemKey ? ('admin:' + uuidOf(p) + ':' + String(o.idemKey).substring(0, 64)) : ''
    if (resumeIdemKey) {
      var prev0 = idemGet(server, resumeIdemKey)
      if (prev0 && prev0.stage === 'pending') {
        var hLine = null
        var iLines = []
        var pLines = []
        var sSkipped = 0
        for (var ri = 0; ri < prev0.lines.length; ri++) {
          var rf = Mail.unpackRec(prev0.lines[ri])
          if (String(rf[0]) === 'H') hLine = rf
          else if (String(rf[0]) === 'I') iLines.push(rf)
          else if (String(rf[0]) === 'P') pLines.push({ uuid: String(rf[1]), name: String(rf[2]), online: String(rf[3]) === '1', mailId: String(rf[4]) })
          else if (String(rf[0]) === 'S') sSkipped = Math.floor(Mail.numOf(rf[1], 0))
        }
        if (hLine && pLines.length > 0) {
          label = String(hLine[1]); t = String(hLine[2]); b = String(hLine[3])
          amt = Math.floor(Mail.numOf(hLine[4], 0))
          var resumeRecs = []
          for (var rj = 0; rj < iLines.length; rj++) {
            resumeRecs.push(normalizeRec({
              id: String(iLines[rj][1]), count: Math.floor(Mail.numOf(iLines[rj][2], 1)),
              comps: String(iLines[rj][3]), name: String(iLines[rj][4]),
              grade: String(iLines[rj][5]), enh: Math.floor(Mail.numOf(iLines[rj][6], 0))
            }, rj))
          }
          resumed = {
            recs: resumeRecs, plan: pLines, skipped: sSkipped,
            all: String(hLine[5]) === '1', hash: prev0.hash, created: prev0.created
          }
        }
      }
    }
    if (resumed) {
      var rbox = loadBox(server)
      var rSent = []
      var rstamp = nowMs()
      for (var rk = 0; rk < resumed.plan.length; rk++) {
        var rtg = resumed.plan[rk]
        if (rbox.byId[rtg.mailId]) { rSent.push(rtg); continue }
        var rm = newMailRec()
        rm.id = rtg.mailId; rm.toUuid = rtg.uuid; rm.toName = rtg.name
        rm.fromUuid = 'admin'; rm.fromName = label; rm.sentAt = rstamp
        rm.title = t; rm.body = b; rm.money = amt; rm.flags = FLAG_ADMIN
        rm.expiresAt = rstamp + CFG.EXPIRE_DAYS * 86400000
        for (var rmI = 0; rmI < resumed.recs.length; rmI++) rm.items.push(cloneRec(resumed.recs[rmI], rmI))
        rbox.mails.push(rm); rbox.byId[rm.id] = rm
        var rnum = Math.floor(Mail.numOf(String(rm.id).substring(1), 0))
        if (rnum > rbox.seq) rbox.seq = rnum
        rSent.push(rtg)
      }
      if (!saveBox(server, rbox)) {
        return { ok: false, why: '우편함 저장에 실패했습니다. 다시 누르면 계획대로 마저 보냅니다.' }
      }
      var rPrev = idemGet(server, resumeIdemKey)
      idemPut(server, resumeIdemKey, 'done', resumed.hash, rPrev ? rPrev.lines : [], resumed.created)
      adminSpamRecord(server, p)
      for (var rn = 0; rn < rSent.length; rn++) notifyNewMail(server, rSent[rn].uuid, label, label + ' 선물 우편이 도착했습니다.')
      return {
        ok: true, sent: rSent.length, skipped: resumed.skipped,
        why: (resumed.all ? '전체 발송 완료' : '선택 발송 완료') + ' — ' + rSent.length + '명에게 보냈습니다.'
      }
    }

    var picks = cleanSlots(slots)
    var recs = []
    var i
    var k
    for (i = 0; i < picks.length; i++) {
      var st = stackAt(invOf(p), picks[i].slot)
      if (!st) return { ok: false, why: '선물 ' + (i + 1) + '번째 칸에 아이템이 없습니다. 다시 골라 주세요.' }
      var rec = Mail.itemRec(st)
      if (!rec || !validateRec(rec)) return { ok: false, why: '선물로 넣을 수 없는 아이템입니다.' }
      if (picks[i].count > 0) rec.count = Math.min(rec.count, picks[i].count)
      recs.push(cloneRec(rec, i))
    }

    var targets = allTargets(server)
    if (targets.length === 0) return { ok: false, why: '보낼 대상이 없습니다.' }
    var pick = Mail.parsePicks(whoRaw)
    var chosen = null
    if (pick.all) {
      chosen = targets
    } else {
      if (pick.ids.length === 0) return { ok: false, why: '받는 사람을 한 명 이상 골라 주세요.' }
      if (pick.ids.length > CFG.ADMIN_MAX_TARGETS) return { ok: false, why: '한 번에 ' + CFG.ADMIN_MAX_TARGETS + '명까지 보낼 수 있습니다.' }
      chosen = []
      var seenRef = {}
      for (i = 0; i < pick.ids.length; i++) {
        var ref = String(pick.ids[i])
        if (seenRef[ref]) continue
        seenRef[ref] = 1
        var one = resolveRef(server, ref)
        if (one) chosen.push(one)
      }
      if (chosen.length === 0) {
        return { ok: false, why: '고른 받는 사람을 명단에서 찾지 못했습니다. 명단을 새로 받은 뒤 다시 골라 주세요.' }
      }
    }
    if (chosen.length > CFG.ADMIN_MAX_TARGETS) {
      return { ok: false, why: '한 번에 ' + CFG.ADMIN_MAX_TARGETS + '명까지 보낼 수 있습니다. (현재 대상 ' + chosen.length + '명)' }
    }
    if (amt * chosen.length > CFG.ADMIN_MAX_MONEY_TOTAL) {
      return { ok: false, why: '관리 발송 총 동봉 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_TOTAL) + '원까지입니다.' }
    }

    var payloadHash = Mail.hashStr(label + '|' + t + '|' + b + '|' + amt + '|' +
      recs.map(function (r) { return r.id + 'x' + r.count + r.comps }).join(',') + '|' +
      (pick.all ? '*' : chosen.map(function (c) { return c.uuid }).sort().join(',')))
    var idemKey = 'admin:' + uuidOf(p) + ':' +
      (o.idemKey ? String(o.idemKey).substring(0, 64) : ('auto:' + payloadHash + ':' + Math.floor(nowMs() / 10000)))
    var box = loadBox(server)
    var prev = idemGet(server, idemKey)
    var plan = null
    var plannedSkipped = 0
    if (prev) {
      if (prev.hash && prev.hash !== payloadHash) {
        return { ok: false, why: '같은 멱등 키로 다른 발송을 하려 했습니다. 화면을 다시 열어 주세요.' }
      }
      plan = []
      for (i = 0; i < prev.lines.length; i++) {
        var pf = Mail.unpackRec(prev.lines[i])
        if (String(pf[0]) === 'P') plan.push({ uuid: String(pf[1]), name: String(pf[2]), online: String(pf[3]) === '1', mailId: String(pf[4]) })
        if (String(pf[0]) === 'S') plannedSkipped = Math.floor(Mail.numOf(pf[1], 0))
      }
      var allExist = plan.length > 0
      for (i = 0; i < plan.length; i++) if (!box.byId[plan[i].mailId]) allExist = false
      if (prev.stage === 'done' || allExist) {
        if (prev.stage !== 'done') idemPut(server, idemKey, 'done', payloadHash, prev.lines, prev.created)
        return {
          ok: true, duplicate: true, sent: plan.length, skipped: plannedSkipped,
          why: '이미 발송한 관리 우편입니다. (' + plan.length + '명)'
        }
      }
      // pending 인데 일부만 들어갔다 — 계획대로 마저 보낸다(확인 단계 생략)
    }

    if (!plan) {
      // 확인 단계 — 같은 내용으로 한 번 더 눌러야 보낸다
      var spamWhy = adminSpamCheck(server, p)
      if (spamWhy) return { ok: false, why: spamWhy }
      var pendingConfirm = adminConfirmByUuid[uuidOf(p)]
      var confirmOk = pendingConfirm && o.confirm && String(o.confirm) === pendingConfirm.token &&
        pendingConfirm.hash === payloadHash && nowMs() < pendingConfirm.exp
      if (!confirmOk) {
        var token = 'c' + Mail.hashStr(payloadHash + '|' + nowMs() + '|' + Math.random()).substring(0, 12)
        adminConfirmByUuid[uuidOf(p)] = { token: token, hash: payloadHash, exp: nowMs() + 60000 }
        return {
          ok: false, needConfirm: true, confirmToken: token,
          why: '확인: ' + chosen.length + '명에게 "' + t + '"' +
            (recs.length ? (' · 아이템 ' + recs.length + '칸') : '') +
            (amt > 0 ? (' · 1인당 ' + Mail.fmtMoney(amt) + '원 (총 ' + Mail.fmtMoney(amt * chosen.length) + '원)') : '') +
            ' — 한 번 더 누르면 발송됩니다.'
        }
      }
      delete adminConfirmByUuid[uuidOf(p)]
      // 계획 확정: 우편함이 가득한 사람은 건너뛰고, 나머지는 mailId 를 미리 정한다
      plan = []
      plannedSkipped = 0
      for (i = 0; i < chosen.length; i++) {
        if (mailsFor(box, chosen[i].uuid).length >= CFG.MAX_BOX) { plannedSkipped++; continue }
        plan.push({
          uuid: String(chosen[i].uuid), name: String(chosen[i].name),
          online: Boolean(chosen[i].online), mailId: allocateMailId(server, box)
        })
      }
      if (plan.length === 0) {
        return { ok: false, why: (pick.all ? '모든 플레이어' : '고른 사람들의') + ' 우편함이 가득 차 보내지 못했습니다.' }
      }
      var planLines = [
        Mail.packRec(['S', plannedSkipped]),
        Mail.packRec(['H', label, t, b, amt, pick.all ? 1 : 0])
      ]
      for (i = 0; i < recs.length; i++) {
        planLines.push(Mail.packRec(['I', recs[i].id, recs[i].count, recs[i].comps, recs[i].name, recs[i].grade, recs[i].enh]))
      }
      for (i = 0; i < plan.length; i++) {
        planLines.push(Mail.packRec(['P', plan[i].uuid, plan[i].name, plan[i].online ? 1 : 0, plan[i].mailId]))
      }
      if (!idemPut(server, idemKey, 'pending', payloadHash, planLines, nowMs())) {
        return { ok: false, why: '우편함 기록에 실패했습니다. 잠시 뒤 다시 시도해 주세요.' }
      }
    }

    var stamp = nowMs()
    var sentList = []
    for (i = 0; i < plan.length; i++) {
      var tg = plan[i]
      if (box.byId[tg.mailId]) { sentList.push(tg); continue }
      var m = newMailRec()
      m.id = tg.mailId
      m.toUuid = String(tg.uuid)
      m.toName = String(tg.name)
      m.fromUuid = 'admin'
      m.fromName = label
      m.sentAt = stamp
      m.title = t
      m.body = b
      m.money = amt
      m.flags = FLAG_ADMIN
      m.expiresAt = stamp + CFG.EXPIRE_DAYS * 86400000
      for (k = 0; k < recs.length; k++) m.items.push(cloneRec(recs[k], k))
      box.mails.push(m)
      box.byId[m.id] = m
      var numId = Math.floor(Mail.numOf(String(m.id).substring(1), 0))
      if (numId > box.seq) box.seq = numId
      sentList.push(tg)
    }
    if (!saveBox(server, box)) {
      return { ok: false, why: '우편함 저장에 실패했습니다. 다시 누르면 계획대로 마저 보냅니다.' }
    }
    var doneLines = [
      Mail.packRec(['S', plannedSkipped]),
      Mail.packRec(['H', label, t, b, amt, pick.all ? 1 : 0])
    ]
    for (i = 0; i < recs.length; i++) {
      doneLines.push(Mail.packRec(['I', recs[i].id, recs[i].count, recs[i].comps, recs[i].name, recs[i].grade, recs[i].enh]))
    }
    for (i = 0; i < plan.length; i++) {
      doneLines.push(Mail.packRec(['P', plan[i].uuid, plan[i].name, plan[i].online ? 1 : 0, plan[i].mailId]))
    }
    idemPut(server, idemKey, 'done', payloadHash, doneLines, prev ? prev.created : nowMs())
    adminSpamRecord(server, p)
    for (i = 0; i < sentList.length; i++) {
      notifyNewMail(server, sentList[i].uuid, label, label + ' 선물 우편이 도착했습니다.')
    }
    var auditAdminItems = []
    for (var aai = 0; aai < recs.length; aai++) auditAdminItems.push(recs[aai].id + 'x' + recs[aai].count)
    auditLog({ kind: 'mail_send_admin', player: playerName(p), uuid: uuidOf(p), counterparty: sentList.length + '명',
      item: auditAdminItems.join(','), count: recs.length, amount: amt * sentList.length,
      balanceBefore: -1, balanceAfter: -1, ref: '',
      note: (o.auditLabel ? String(o.auditLabel) : '관리자 발송') + ' · 1인당 동봉 ' + amt + '원 · 제목 ' + t })
    var why = (pick.all ? '전체 발송 완료' : '선택 발송 완료') + ' — ' + sentList.length + '명에게 보냈습니다.'
    if (plannedSkipped > 0) why = why + ' (우편함 가득 ' + plannedSkipped + '명 건너뜀)'
    console.info('[우편함] 관리 ' + (pick.all ? '전체' : '선택') + '발송 "' + t + '" → ' + sentList.length + '명 (' + label + ', ' +
      recs.length + '칸, ' + Mail.fmtMoney(amt) + '원, ' + playerName(p) + ')')
    return { ok: true, why: why, sent: sentList.length, skipped: plannedSkipped, items: recs.length, money: amt }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-b. 공지·보상 우편 단체 발송 · 템플릿 (OP 전용)
  //   · 기본 프리셋 3종(서버 점검 보상 / 이벤트 보상 / 버그 제보 사례)
  //     + OP가 제목·본문·금액(원)을 템플릿으로 저장·삭제 (persistentData JSON)
  //   · 발송 대상: 전체 유저(오프라인 포함) / 현재 접속자 전원 / 직접 지정(닉네임 쉼표)
  //   · 실제 발송은 adminSend 파이프라인을 그대로 재사용한다(확인 토큰 2단계 ·
  //     멱등 키 중복 방지 · 쿨다운/일일 한도 · 우편함 저장 · 즉시 알림 · 감사 로그).
  //   · 모든 진입점에서 OP(권한 2)를 서버가 다시 검증한다.
  // ══════════════════════════════════════════════════════════════
  var BULK_KEY_TPL = 'mail_bulk_tpl'
  var BULK_TPL_MAX = 20
  var BULK_TPL_NAME_MAX = 20
  var BULK_ACT_SEND = 'bulksend'
  var BULK_ACT_TPL_SAVE = 'bulktplsave'
  var BULK_ACT_TPL_DEL = 'bulktpldel'
  var BULK_TAB = 'bulk'
  var BULK_PRESETS = [
    { id: 'p_maint', name: '서버 점검 보상', title: '서버 점검 보상',
      body: '서버 점검으로 불편을 드려 죄송합니다.\n보상으로 50,000원을 보내드립니다.\n감사합니다.', money: 50000 },
    { id: 'p_event', name: '이벤트 보상', title: '이벤트 보상',
      body: '이벤트에 참여해 주셔서 감사합니다!\n보상으로 100,000원을 보내드립니다.', money: 100000 },
    { id: 'p_bug', name: '버그 제보 사례', title: '버그 제보 사례',
      body: '소중한 버그 제보 감사합니다!\n제보 보상으로 30,000원을 보내드립니다.', money: 30000 }
  ]

  function bulkPresetByName(name) {
    var want = String(name || '').toLowerCase()
    for (var i = 0; i < BULK_PRESETS.length; i++) {
      if (String(BULK_PRESETS[i].name).toLowerCase() === want) return BULK_PRESETS[i]
    }
    return null
  }

  // persistentData 의 JSON 문자열에서 OP가 저장한 템플릿만 읽는다 (망가진 값은 빈 목록)
  function bulkCustomRead(server) {
    var raw = readKey(server, BULK_KEY_TPL)
    if (!raw) return []
    var arr = null
    try { arr = JSON.parse(raw) } catch (eJ) { arr = null }
    if (!arr || typeof arr.length !== 'number') return []
    var out = []
    for (var i = 0; i < arr.length && out.length < BULK_TPL_MAX; i++) {
      var t = arr[i]
      if (!t || !t.title) continue
      var nm = Mail.trimStr(Mail.oneLine(t.name || t.title)).substring(0, BULK_TPL_NAME_MAX)
      var tt = Mail.trimStr(Mail.oneLine(t.title)).substring(0, CFG.MAX_TITLE)
      if (!tt) continue
      var id = String(t.id || '').replace(/[^a-zA-Z0-9_]/g, '')
      if (!id) id = 'c' + Mail.hashStr(nm + '|' + tt).substring(0, 12)
      out.push({
        id: id, name: nm || tt, title: tt,
        body: String(t.body === undefined || t.body === null ? '' : t.body).substring(0, CFG.MAX_BODY),
        money: Math.max(0, Math.min(CFG.ADMIN_MAX_MONEY_EACH, Math.floor(Mail.numOf(t.money, 0))))
      })
    }
    return out
  }

  function bulkCustomWrite(server, list) {
    var slim = []
    for (var i = 0; i < list.length; i++) {
      slim.push({
        id: String(list[i].id), name: String(list[i].name), title: String(list[i].title),
        body: String(list[i].body || ''), money: Math.floor(Mail.numOf(list[i].money, 0))
      })
    }
    var text = ''
    try { text = JSON.stringify(slim) } catch (eS) { return false }
    return writeKey(server, BULK_KEY_TPL, text)
  }

  // 기본 프리셋 3종 + OP 저장 템플릿 (preset=true/false)
  function bulkTemplates(server) {
    var out = []
    var i
    for (i = 0; i < BULK_PRESETS.length; i++) {
      var p = BULK_PRESETS[i]
      out.push({ id: p.id, name: p.name, title: p.title, body: p.body, money: p.money, preset: true })
    }
    var custom = bulkCustomRead(server)
    for (i = 0; i < custom.length; i++) {
      out.push({ id: custom[i].id, name: custom[i].name, title: custom[i].title,
        body: custom[i].body, money: custom[i].money, preset: false })
    }
    return out
  }

  // 'id|이름|제목|본문|금액|기본(1/0)' 줄 목록
  function encodeBulkTpls(server) {
    var list = bulkTemplates(server)
    var out = []
    for (var i = 0; i < list.length; i++) {
      out.push(Mail.packRec([list[i].id, list[i].name, list[i].title, list[i].body,
        Math.floor(Mail.numOf(list[i].money, 0)), list[i].preset ? 1 : 0]))
    }
    return out.join('\n')
  }

  function bulkNewTplId(list, name) {
    var base = 'c' + Mail.hashStr(String(name) + '|' + nowMs() + '|' + Math.random()).substring(0, 12)
    var id = base
    var n = 1
    while (true) {
      var used = false
      for (var i = 0; i < list.length; i++) if (list[i].id === id) used = true
      if (!used) return id
      id = base + n
      n++
    }
  }

  function bulkTemplateSave(server, p, nameRaw, titleRaw, bodyRaw, moneyRaw) {
    if (!server || !p) return { ok: false, why: '저장할 수 없습니다.' }
    if (!sourceIsOp(p) || !isOp(p)) return { ok: false, why: '관리자(OP) 전용입니다.' }
    var t = Mail.trimStr(Mail.oneLine(titleRaw))
    if (!t) return { ok: false, why: '제목을 적어 주세요.' }
    if (t.length > CFG.MAX_TITLE) return { ok: false, why: '제목은 ' + CFG.MAX_TITLE + '자까지입니다.' }
    var b = String(bodyRaw === undefined || bodyRaw === null ? '' : bodyRaw)
    if (b.length > CFG.MAX_BODY) return { ok: false, why: '내용은 ' + CFG.MAX_BODY + '자까지입니다.' }
    var amtRaw = Number(moneyRaw)
    if (!isFinite(amtRaw) || amtRaw < 0 || amtRaw !== Math.floor(amtRaw)) {
      return { ok: false, why: '금액이 올바르지 않습니다.' }
    }
    var amt = Math.floor(amtRaw)
    if (amt > CFG.ADMIN_MAX_MONEY_EACH) {
      return { ok: false, why: '1인당 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.' }
    }
    var nm = Mail.trimStr(Mail.oneLine(nameRaw))
    if (!nm) nm = t
    if (nm.length > BULK_TPL_NAME_MAX) nm = nm.substring(0, BULK_TPL_NAME_MAX)
    if (bulkPresetByName(nm)) {
      return { ok: false, why: '기본 프리셋과 같은 이름은 저장할 수 없습니다. 제목을 바꿔 주세요.' }
    }
    var list = bulkCustomRead(server)
    var found = -1
    var low = nm.toLowerCase()
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].name).toLowerCase() === low) { found = i; break }
    }
    var id = ''
    var overwrote = false
    if (found >= 0) {
      id = list[found].id
      list[found].name = nm
      list[found].title = t
      list[found].body = b
      list[found].money = amt
      overwrote = true
    } else {
      if (list.length >= BULK_TPL_MAX) {
        return { ok: false, why: '저장할 수 있는 템플릿은 ' + BULK_TPL_MAX + '개까지입니다.' }
      }
      id = bulkNewTplId(list, nm)
      list.push({ id: id, name: nm, title: t, body: b, money: amt })
    }
    if (!bulkCustomWrite(server, list)) {
      return { ok: false, why: '템플릿 저장에 실패했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }
    return { ok: true, id: id, name: nm, overwrote: overwrote,
      why: '템플릿 "' + nm + '" ' + (overwrote ? '덮어쓰기 저장 완료' : '저장 완료') }
  }

  function bulkTemplateDelete(server, p, idRaw) {
    if (!server || !p) return { ok: false, why: '삭제할 수 없습니다.' }
    if (!sourceIsOp(p) || !isOp(p)) return { ok: false, why: '관리자(OP) 전용입니다.' }
    var id = String(idRaw || '')
    if (!id) return { ok: false, why: '삭제할 템플릿을 골라 주세요.' }
    if (id.indexOf('p_') === 0) return { ok: false, why: '기본 프리셋은 삭제할 수 없습니다.' }
    var list = bulkCustomRead(server)
    var keep = []
    var removed = null
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) removed = list[i]
      else keep.push(list[i])
    }
    if (!removed) return { ok: false, why: '템플릿을 찾지 못했습니다.' }
    if (!bulkCustomWrite(server, keep)) {
      return { ok: false, why: '템플릿 삭제를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }
    return { ok: true, id: id, name: removed.name, why: '템플릿 "' + removed.name + '" 삭제 완료' }
  }

  // '닉, 닉 , 닉' — 쉼표(전각 포함)·줄바꿈으로 나누고 앞의 @ 와 중복을 정리한다
  function bulkSplitNames(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    s = s.replace(/，/g, ',').replace(/\r/g, '\n')
    var parts = s.split(/[,\n]/)
    var out = []
    var seen = {}
    for (var i = 0; i < parts.length; i++) {
      var w = Mail.trimStr(Mail.oneLine(parts[i]))
      if (w.charAt(0) === '@') w = w.substring(1)
      if (!w) continue
      var key = w.toLowerCase()
      if (seen[key]) continue
      seen[key] = 1
      out.push(w)
    }
    return out
  }

  // 발송 대상 방식 → adminSend 가 쓰는 targets 문자열('*' 또는 ref1,ref2…)
  function bulkResolveTargets(server, mode, namesRaw) {
    var m = String(mode || 'all')
    var all = allTargets(server)
    var i
    if (m === 'all') {
      if (all.length === 0) return { ok: false, why: '보낼 대상이 없습니다.' }
      return { ok: true, whoRaw: Mail.PICK_ALL, count: all.length, mode: m }
    }
    if (m === 'online') {
      var refs = []
      for (i = 0; i < all.length; i++) {
        if (all[i].online) refs.push(refFor(all[i].uuid))
      }
      if (refs.length === 0) return { ok: false, why: '현재 접속자가 없습니다.' }
      return { ok: true, whoRaw: refs.join(','), count: refs.length, mode: m }
    }
    if (m === 'names') {
      var names = bulkSplitNames(namesRaw)
      if (names.length === 0) return { ok: false, why: '직접 지정할 닉네임을 쉼표로 구분해 적어 주세요.' }
      if (names.length > CFG.ADMIN_MAX_TARGETS) {
        return { ok: false, why: '한 번에 ' + CFG.ADMIN_MAX_TARGETS + '명까지 보낼 수 있습니다.' }
      }
      var refs2 = []
      var missing = []
      var seenU = {}
      for (i = 0; i < names.length; i++) {
        var r = findRecipient(server, names[i])
        if (!r || !r.uuid) { missing.push(names[i]); continue }
        if (seenU[r.uuid]) continue
        seenU[r.uuid] = 1
        refs2.push(refFor(r.uuid))
      }
      if (missing.length > 0) {
        var shown = missing.slice(0, 5).join(', ')
        if (missing.length > 5) shown = shown + ' 외 ' + (missing.length - 5) + '명'
        return { ok: false, why: '닉네임을 찾지 못했습니다: ' + shown }
      }
      if (refs2.length === 0) return { ok: false, why: '고른 받는 사람을 찾지 못했습니다.' }
      return { ok: true, whoRaw: refs2.join(','), count: refs2.length, mode: m }
    }
    return { ok: false, why: '발송 대상을 골라 주세요.' }
  }

  function bulkModeHead(mode) {
    if (String(mode) === 'online') return '접속자 발송 완료'
    if (String(mode) === 'names') return '지정 발송 완료'
    return '전체 발송 완료'
  }

  function bulkSend(server, p, fromLabel, title, body, money, mode, namesRaw, opts) {
    var o = opts || {}
    if (!server || !p) return { ok: false, why: '보낼 수 없습니다.' }
    if (!sourceIsOp(p) || !isOp(p)) return { ok: false, why: '관리자(OP) 전용입니다.' }
    var res = bulkResolveTargets(server, mode, namesRaw)
    if (!res || !res.ok) return res || { ok: false, why: '발송 대상을 골라 주세요.' }
    var out = adminSend(server, p, fromLabel, title, body, '', money, res.whoRaw, {
      idemKey: o.idemKey, confirm: o.confirm,
      auditLabel: '단체 발송(' + (res.mode === 'online' ? '접속자' : (res.mode === 'names' ? '직접 지정' : '전체')) + ')'
    })
    if (!out) return { ok: false, why: '발송하지 못했습니다.' }
    if (out.ok) {
      if (out.duplicate) {
        out.why = '이미 발송한 단체 우편입니다. (' + Math.floor(Mail.numOf(out.sent, 0)) + '명 · 중복 발송 차단)'
        out.mode = res.mode
        return out
      }
      var head = bulkModeHead(res.mode)
      out.why = String(out.why || '').replace('전체 발송 완료', head).replace('선택 발송 완료', head)
      out.mode = res.mode
      return out
    }
    out.mode = res.mode
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 수령 · 삭제
  // ══════════════════════════════════════════════════════════════
  function describeAttach(items, money) {
    var parts = []
    if (items && items.length > 0) {
      var first = items[0]
      if (items.length === 1) parts.push(String(first.name) + ' x' + first.count)
      else parts.push(String(first.name) + ' 외 ' + (items.length - 1) + '종')
    }
    var mny = Math.floor(Mail.numOf(money, 0))
    if (mny > 0) parts.push(Mail.fmtMoney(mny) + '원')
    if (parts.length === 0) return '없음'
    return parts.join(' + ')
  }

  function claimOne(server, p, mailId) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    reconcileClaims(server, u)
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return { ok: false, why: '우편을 찾지 못했습니다. (이미 삭제되었을 수 있습니다)' }
    if (String(m.toUuid) !== u) return { ok: false, why: '내 우편이 아닙니다.' }
    if (m.claimed) return { ok: false, why: '이미 수령한 우편입니다.' }
    var money = Math.max(0, Math.floor(Mail.numOf(m.money, 0)))
    var items = m.items.slice()
    var auditBalBefore = balanceOf(p)
    if (items.length === 0 && money === 0) {
      m.claimed = true
      m.read = true
      if (!saveBox(server, box)) return { ok: false, why: '수령 기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
      return { ok: true, empty: true, why: '첨부가 없는 편지입니다.' }
    }
    var i
    for (i = 0; i < items.length; i++) {
      if (!validateRec(items[i])) {
        console.error('[우편함] 수령할 수 없는 아이템이 든 우편: ' + m.id + ' ' + items[i].id)
        return { ok: false, why: '첨부 아이템을 만들 수 없습니다. 운영자에게 알려 주세요. (우편 ' + m.id + ')' }
      }
    }
    if (items.length > 0 && !canFit(p, items)) {
      return { ok: false, why: '가방 공간이 부족합니다. 칸을 비우고 다시 시도해 주세요.' }
    }

    // ① 편지를 먼저 잠근다(claimed + claimId 기록, 첨부는 아직 편지에 남김)
    var claimId = 'c' + Mail.hashStr(m.id + '|' + u + '|' + nowMs() + '|' + Math.random()).substring(0, 12)
    m.claimed = true
    m.read = true
    m.claimId = claimId
    if (!saveBox(server, box)) {
      return { ok: false, why: '수령 기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }
    // ② 넘겨줄 목록에 결정적 oid 로 기록한다 (중간에 꺼지면 reconcileClaims 가 마저 한다)
    if (!pushOutbox(server, u, m.toName, items, money, claimId)) {
      return { ok: false, why: '수령 기록을 저장하지 못했습니다. 우편함을 다시 열면 이어서 받습니다.' }
    }
    // ③ 편지에서 첨부를 비운다
    m.items = []
    m.money = 0
    saveBox(server, box)
    // ④ 실제 지급 (안 들어가면 발밑에 떨어뜨리지 않고 보류)
    var res = deliverOutbox(server, p)
    var auditClaimItems = []
    for (var aci = 0; aci < items.length; aci++) auditClaimItems.push(items[aci].id + 'x' + items[aci].count)
    auditLog({ kind: 'mail_claim', player: playerName(p), uuid: u, counterparty: String(m.fromName || ''),
      item: auditClaimItems.join(','), count: items.length, amount: res.money,
      balanceBefore: auditBalBefore, balanceAfter: balanceOf(p), ref: m.id,
      note: '수령 · 지급 ' + res.given + '칸 · 보류/실패 ' + res.failed + '건 · 제목 ' + String(m.title || '') })
    var summary = describeAttach(items, money)
    var why = '첨부를 받았습니다 — ' + summary
    if (res.failed > 0) why = '일부를 받지 못해 보류했습니다 — ' + summary + ' (가방을 비우고 우편함을 다시 열어 주세요)'
    return { ok: res.failed === 0, why: why, given: res.given, money: res.money, dropped: 0, failed: res.failed }
  }

  // 일괄 수령 — 한 번에 계획하고 한 번에 잠근다.
  //   ① 가방 시뮬레이션으로 '지금 넣을 수 있는 우편'만 고른다 (오래된 순).
  //      공간이 모자란 우편은 건드리지 않고 미수령 그대로 둔다 — 아이템 증발 없음.
  //   ② 고른 우편 전부를 claimed+claimId 로 한 번에 저장.
  //   ③ 넘겨줄 목록(mail_out)에 결정적 oid 로 먼저 기록 → 편지 비움 → 실제 지급.
  //      중간에 꺼져도 reconcileClaims 가 같은 oid 로 중복 없이 마저 지급한다.
  function claimAll(server, p) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    reconcileClaims(server, u)
    // 보류 중인 것부터 지급 시도
    var pre = deliverOutbox(server, p)
    var box = loadBox(server)
    var mine = mailsFor(box, u)
    mine.sort(function (a, b) { return Math.floor(Mail.numOf(a.sentAt, 0)) - Math.floor(Mail.numOf(b.sentAt, 0)) })
    var targets = []
    var i
    for (i = 0; i < mine.length; i++) {
      // 첨부가 있는 미수령 우편만 수령 대상 (본문만 있는 편지는 건드리지 않는다)
      if (!mine[i].claimed && hasAttach(mine[i])) targets.push(mine[i])
    }
    var preGot = Math.floor(Mail.numOf(pre.given, 0))
    var preMoney = Math.floor(Mail.numOf(pre.money, 0))
    if (targets.length === 0) {
      if (preGot > 0 || preMoney > 0) {
        var preBits = []
        if (preGot > 0) preBits.push('아이템 ' + preGot + '칸')
        if (preMoney > 0) preBits.push(Mail.fmtMoney(preMoney) + '원')
        var whyPre = '보류 중이던 첨부를 받았습니다 — ' + preBits.join(' · ')
        return { ok: pre.failed === 0, why: whyPre, done: 0, partial: 0, remaining: 0,
          skippedSpace: 0, skippedBad: 0, given: preGot, money: preMoney, failed: pre.failed }
      }
      return { ok: false, why: '받을 첨부가 없습니다.', done: 0, partial: 0, remaining: 0,
        skippedSpace: 0, skippedBad: 0, given: 0, money: 0, failed: 0 }
    }
    // ① 계획 — 가방 시뮬레이션에 담아 보고 들어가는 우편만 고른다
    var sim = buildInvSim(p)
    var plan = []
    var skippedSpace = 0
    var skippedBad = 0
    var j
    var k
    for (i = 0; i < targets.length; i++) {
      var m = targets[i]
      var items = (m.items || []).slice()
      var money = Math.max(0, Math.floor(Mail.numOf(m.money, 0)))
      var bad = false
      for (k = 0; k < items.length; k++) {
        if (!validateRec(items[k])) { bad = true; break }
      }
      if (bad) { skippedBad++; continue }
      if (items.length > 0 && !simTryReserve(sim, items)) { skippedSpace++; continue }
      plan.push({ m: m, items: items, money: money, claimId: '' })
    }
    var remaining = skippedSpace + skippedBad
    if (plan.length === 0) {
      var whyNone = skippedBad > 0
        ? ('첨부 아이템을 만들 수 없어 받지 못했습니다. 운영자에게 알려 주세요. (잔여 ' + targets.length + '건)')
        : ('가방 공간이 부족합니다. 칸을 비우고 다시 시도해 주세요. (잔여 ' + targets.length + '건)')
      return { ok: false, why: whyNone, done: 0, partial: 0, remaining: remaining,
        skippedSpace: skippedSpace, skippedBad: skippedBad, given: 0, money: 0, failed: targets.length }
    }
    // ② 고른 우편을 한 번에 잠근다 (claimed + read + 결정적 claimId)
    var stamp = nowMs()
    for (j = 0; j < plan.length; j++) {
      var cid = 'c' + Mail.hashStr(plan[j].m.id + '|' + u + '|' + stamp + '|' + j + '|' + Math.random()).substring(0, 12)
      plan[j].claimId = cid
      plan[j].m.claimed = true
      plan[j].m.read = true
      plan[j].m.claimId = cid
    }
    if (!saveBox(server, box)) {
      return { ok: false, why: '수령 기록을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
        done: 0, partial: 0, remaining: targets.length, skippedSpace: skippedSpace, skippedBad: skippedBad,
        given: 0, money: 0, failed: targets.length }
    }
    // ③ 넘겨줄 목록에 먼저 기록 (결정적 oid — 다시 기록해도 중복 없음)
    var pushed = []
    for (j = 0; j < plan.length; j++) {
      if (!pushOutbox(server, u, plan[j].m.toName, plan[j].items, plan[j].money, plan[j].claimId)) continue
      pushed.push(plan[j])
    }
    // ④ 기록을 마친 편지의 첨부를 비운다 (기록 못 한 편지는 첨부를 남겨 두어 reconcileClaims 가 마저 처리)
    for (j = 0; j < pushed.length; j++) {
      pushed[j].m.items = []
      pushed[j].m.money = 0
    }
    if (pushed.length > 0) saveBox(server, box)
    // ⑤ 실제 지급 — 가방에 안 들어가면 발밑에 떨어뜨리지 않고 넘겨줄 목록에 보류
    var res = deliverOutbox(server, p)
    var given = preGot + Math.floor(Mail.numOf(res.given, 0))
    var moneyGot = preMoney + Math.floor(Mail.numOf(res.money, 0))
    // ⑥ 우편별 결과 확인 — 잠긴 편지가 비워졌고 넘겨줄 목록에도 안 남았으면 지급 완료
    var leftMap = {}
    var leftList = outboxEntries(server)
    for (i = 0; i < leftList.length; i++) {
      if (String(leftList[i].uuid) === String(u)) leftMap[String(leftList[i].oid)] = 1
    }
    var boxAfter = loadBox(server)
    var done = 0
    var partial = 0
    var itemSlots = 0
    var moneySum = 0
    for (j = 0; j < plan.length; j++) {
      var q = plan[j]
      var mm2 = boxAfter.byId[q.m.id]
      var cleared = !mm2 || (((mm2.items || []).length === 0) && Math.floor(Mail.numOf(mm2.money, 0)) === 0)
      var rem = 0
      for (k = 0; k < q.items.length; k++) {
        if (leftMap[q.claimId + '-' + k]) rem++
      }
      if (q.money > 0 && leftMap[q.claimId + '-money']) rem++
      if (cleared && rem === 0) {
        done++
        itemSlots += q.items.length
        moneySum += q.money
      } else {
        partial++
      }
    }
    // ⑦ 요약 문구 — 예: 우편 4건 수령 완료 · 잔여 1건(인벤토리 부족)
    var why = ''
    if (done > 0) {
      why = '우편 ' + done + '건 수령 완료'
      if (remaining === 0 && partial === 0) {
        if (itemSlots > 0) why += ' · 아이템 ' + itemSlots + '칸'
        if (moneySum > 0) why += ' · ' + Mail.fmtMoney(moneySum) + '원'
      }
    }
    if (partial > 0) why += (why ? ' · ' : '') + '보류 ' + partial + '건(지급 대기)'
    if (remaining > 0) {
      var leftBits = []
      if (skippedSpace > 0) leftBits.push('인벤토리 부족 ' + skippedSpace)
      if (skippedBad > 0) leftBits.push('아이템 오류 ' + skippedBad)
      var leftText = (skippedSpace > 0 && skippedBad === 0) ? '인벤토리 부족' : leftBits.join(', ')
      why += (why ? ' · ' : '') + '잔여 ' + remaining + '건(' + leftText + ')'
    }
    if (done === 0) {
      if (partial > 0 && (given > 0 || moneyGot > 0)) why = '일부만 수령 — ' + (why || '잔여 첨부 없음')
      else why = '받지 못했습니다 — ' + (why || '잔여 첨부 없음')
    }
    var auditItems = []
    for (j = 0; j < plan.length; j++) {
      for (k = 0; k < plan[j].items.length; k++) auditItems.push(plan[j].items[k].id + 'x' + plan[j].items[k].count)
    }
    auditLog({ kind: 'mail_claim_all', player: playerName(p), uuid: u, counterparty: '일괄 수령',
      item: auditItems.join(','), count: plan.length, amount: moneySum,
      balanceBefore: -1, balanceAfter: balanceOf(p), ref: '',
      note: '일괄 수령 · ' + why })
    return {
      ok: remaining === 0 && partial === 0, why: why, done: done, partial: partial, remaining: remaining,
      skippedSpace: skippedSpace, skippedBad: skippedBad, given: given, money: moneyGot,
      failed: remaining + partial, toast: why
    }
  }

  function deleteMail(server, p, mailId, confirm) {
    if (!p) return { ok: false, why: '플레이어를 찾지 못했습니다.' }
    var u = uuidOf(p)
    var box = loadBox(server)
    var m = box.byId[String(mailId)]
    if (!m) return { ok: false, why: '우편을 찾지 못했습니다.' }
    if (String(m.toUuid) !== u) return { ok: false, why: '내 우편이 아닙니다.' }
    if (!m.claimed && hasAttach(m) && !confirm) {
      return { ok: false, armed: true, why: '미수령 첨부가 있습니다. 한 번 더 누르면 함께 삭제됩니다.' }
    }
    for (var i = 0; i < box.mails.length; i++) {
      if (box.mails[i] === m) { box.mails.splice(i, 1); break }
    }
    delete box.byId[m.id]
    if (!saveBox(server, box)) return { ok: false, why: '삭제 기록에 실패했습니다. 잠시 뒤 다시 시도해 주세요.' }
    return { ok: true, why: '우편을 삭제했습니다.' }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 보관 기간 정리 · 미수령 만료 · 인덱스 압축
  //   · 수령 완료: KEEP_DAYS 뒤 삭제
  //   · 미수령 만료(EXPIRE_DAYS): 일반 우편은 보낸 사람에게 반환,
  //     관리 우편은 삭제. 시스템 정산 우편은 기본 만료가 없다.
  // ══════════════════════════════════════════════════════════════
  var lastClean = 0

  function cleanup(server, force) {
    if (!server) return 0
    safe('mail-log-prune', function () { pruneMailLog(server, false) })
    var now = nowMs()
    if (!force && lastClean && (now - lastClean) < CFG.CLEAN_MS) return 0
    lastClean = now
    ensureMigrated(server)
    recoverHold(server)
    reconcileClaims(server, '')
    var box = loadBox(server)
    var keep = []
    var removed = 0
    var returned = 0
    var limit = CFG.KEEP_DAYS * 86400000
    var i
    for (i = 0; i < box.mails.length; i++) {
      var m = box.mails[i]
      var age = now - Math.floor(Mail.numOf(m.sentAt, 0))
      if (m.claimed && age > limit) { removed++; continue }
      if (!m.claimed && m.expiresAt && now > m.expiresAt) {
        if ((m.flags & FLAG_SYSTEM) && !(m.flags & FLAG_RETURN)) {
          // 만료일이 명시된 시스템 우편만 삭제 (기본 정산 우편은 expiresAt=0)
          removed++
          console.info('[우편함] 만료된 시스템 우편 삭제: ' + m.id + ' → ' + m.toName)
          continue
        }
        if (m.flags & FLAG_ADMIN) {
          removed++
          console.info('[우편함] 만료된 관리 우편 삭제: ' + m.id + ' → ' + m.toName)
          continue
        }
        if (hasAttach(m) && isUuidLike(m.fromUuid) && String(m.fromUuid) !== String(m.toUuid)) {
          var back = sendSystemMail(server, {
            toUuid: m.fromUuid, toName: m.fromName, fromLabel: '우편함',
            title: '반송: ' + m.title,
            body: m.toName + ' 님이 ' + CFG.EXPIRE_DAYS + '일 동안 받지 않아 첨부를 돌려드립니다.',
            items: m.items, money: m.money,
            idemKey: 'expire:' + m.id, returnMail: true, expireDays: 0
          })
          if (!back.ok) { keep.push(m); continue }
          returned++
          removed++
          continue
        }
        removed++
        continue
      }
      keep.push(m)
    }
    if (removed > 0) {
      // 반환 우편이 새로 들어갔을 수 있어 다시 읽고 삭제 대상만 뺀다
      var fresh = loadBox(server)
      var keepIds = {}
      for (i = 0; i < keep.length; i++) keepIds[keep[i].id] = 1
      var beforeIds = {}
      for (i = 0; i < box.mails.length; i++) beforeIds[box.mails[i].id] = 1
      fresh.mails = fresh.mails.filter(function (fm) {
        return !beforeIds[fm.id] || keepIds[fm.id]
      })
      fresh.byId = {}
      for (i = 0; i < fresh.mails.length; i++) fresh.byId[fresh.mails[i].id] = fresh.mails[i]
      saveBox(server, fresh)
      console.info('[우편함] 정리 — ' + removed + '통 삭제' + (returned ? (' (반송 ' + returned + '통)') : ''))
    }
    compactIndexes(server)
    sweepIdem(server, now)
    return removed
  }

  // 인덱스에 쌓인 삭제된 id 를 걷어낸다 (세대 교체 방식이라 안전)
  function compactIndexes(server) {
    var box = loadBox(server)
    var mailIdx = indexRead(server, 'mail')
    if (mailIdx.length > box.mails.length * 2 + 100) {
      indexReplace(server, 'mail', box.mails.map(function (m) { return m.id }))
    }
    var out = outboxEntries(server)
    if (indexRead(server, 'out').length > out.length * 2 + 100) {
      indexReplace(server, 'out', out.map(function (e) { return e.oid }))
    }
    var holds = holdEntries(server)
    if (indexRead(server, 'hold').length > holds.length * 2 + 100) {
      indexReplace(server, 'hold', holds.map(function (h) { return h.hid }))
    }
    var people = readPeople(server)
    if (indexRead(server, 'people').length > people.length * 2 + 100) {
      indexReplace(server, 'people', people.map(function (pp) { return pp.uuid }))
    }
    var logIds = indexRead(server, 'log')
    if (logIds.length > 0) {
      var aliveLog = []
      for (var li = 0; li < logIds.length; li++) {
        if (rawHas(server, logKey(logIds[li]))) aliveLog.push(logIds[li])
      }
      if (logIds.length > aliveLog.length * 2 + 100) indexReplace(server, 'log', aliveLog)
    }
  }

  // 오래된 멱등 기록 정리 (90일 지난 것만 — 그 뒤 재호출은 새 발송으로 본다)
  function sweepIdem(server, now) {
    var ids = indexRead(server, 'idem')
    if (ids.length === 0) return
    var keep = []
    var removed = 0
    for (var i = 0; i < ids.length; i++) {
      var f = Mail.unpackRec(Mail.splitLines(readKey(server, 'mail_i_' + ids[i]))[0] || '')
      if (String(f[0]) !== 'I') continue
      var created = Math.floor(Mail.numOf(f[3], 0))
      if (created && (now - created) > 90 * 86400000) {
        removeKey(server, 'mail_i_' + ids[i])
        removed++
        continue
      }
      keep.push(ids[i])
    }
    if (removed > 0 || ids.length > keep.length * 2 + 100) indexReplace(server, 'idem', keep)
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 접속 알림
  // ══════════════════════════════════════════════════════════════
  function notifyUnread(server, p) {
    if (!p) return
    var box = loadBox(server)
    var u = uuidOf(p)
    var unread = unreadOf(box, u)
    var pending = outboxCount(server, u)
    var expiring = 0
    var now = nowMs()
    var mine = mailsFor(box, u)
    for (var i = 0; i < mine.length; i++) {
      var m = mine[i]
      if (!m.claimed && m.expiresAt && m.expiresAt > now && (m.expiresAt - now) < 3 * 86400000) expiring++
    }
    if (unread <= 0 && pending <= 0 && expiring <= 0) return
    var text = ''
    if (unread > 0) text = '읽지 않은 우편 ' + unread + '통이 있습니다! '
    else if (pending > 0) text = '아직 받지 않은 첨부가 있습니다. '
    if (expiring > 0) text += '만료가 임박한 우편 ' + expiring + '통이 있습니다. '
    var line = clickLine([
      { text: '[우편함] ', color: 'GOLD' },
      { text: text, color: 'WHITE' },
      { text: '(/우편함)', color: 'YELLOW', cmd: '/우편함' }
    ])
    if (line) {
      try { p.tell(line) } catch (e) {}
    } else {
      tell(p, '[우편함] ' + text + '(/우편함)')
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 명령어
  // ══════════════════════════════════════════════════════════════
  function strArg(event, name) {
    var arg = null
    try {
      if (event.arguments && event.arguments.STRING && typeof event.arguments.STRING.create === 'function') {
        arg = event.arguments.STRING.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = event.arguments.createString(name) } catch (e2) { arg = null }
    }
    if (!arg) {
      try { arg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType').string() } catch (e3) { arg = null }
    }
    return arg
  }

  function greedyArg(event) {
    var arg = null
    try {
      if (event.arguments && event.arguments.GREEDY_STRING && typeof event.arguments.GREEDY_STRING.create === 'function') {
        arg = event.arguments.GREEDY_STRING.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType').greedyString() } catch (e2) { arg = null }
    }
    if (!arg) arg = strArg(event, '내용')
    return arg
  }

  function intArg(event, min) {
    var arg = null
    try {
      if (event.arguments && event.arguments.INTEGER && typeof event.arguments.INTEGER.create === 'function') {
        arg = event.arguments.INTEGER.create(event)
      }
    } catch (e1) { arg = null }
    if (!arg) {
      try { arg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType').integer(min) } catch (e2) { arg = null }
    }
    return arg
  }

  function cmdArg(ctx, name) {
    try { return String(ctx.getArgument(name)) } catch (e) { return '' }
  }

  function cmdArgInt(ctx, name, defVal) {
    try { return Math.floor(Number(ctx.getArgument(name))) } catch (e) { return defVal }
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    if (!Commands) {
      console.error('[우편함] 명령어 등록기를 찾지 못했습니다.')
      return
    }

    function cmdOpen(ctx) {
      var p = ctx.source.player
      if (!p) {
        tell(ctx.source, '[우편함] 인게임에서만 열 수 있습니다.')
        return 0
      }
      safe('open', function () { openFor(ctx.source.server, p, '') })
      return 1
    }

    function cmdAdmin(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var box = loadBox(ctx.source.server)
      var people = readPeople(ctx.source.server)
      var unclaimed = 0
      var i
      for (i = 0; i < box.mails.length; i++) if (!box.mails[i].claimed) unclaimed++
      tell(p, '[우편함 관리] 편지 ' + box.mails.length + '통 (미수령 ' + unclaimed + '통) · 아는 플레이어 ' + people.length + '명')
      tell(p, '[우편함 관리] 넘겨줄 목록 ' + outboxEntries(ctx.source.server).length + '건 · 발송 저널 ' + holdEntries(ctx.source.server).length + '건')
      var n = cleanup(ctx.source.server, true)
      tell(p, '[우편함 관리] 보관 기간 지난 우편 정리: ' + n + '통')
      var h = recoverHold(ctx.source.server)
      if (h > 0) tell(p, '[우편함 관리] 발송 도중 끊긴 우편 ' + h + '건을 보낸 사람에게 돌려줄 목록에 넣었습니다.')
      tell(p, '[우편함 관리] 사용법 — /우편함 전체발송 <제목> <내용> · /우편함 전체지급 <아이템ID> <수량> [제목]')
      tell(p, '[우편함 관리] 기록 조회 — /우편함 관리 기록 <플레이어> [페이지] (열람 전용, 조회 로그 남음)')
      // 관리 발송 UI 열기 (상태 패킷 kind='admin' → 클라이언트가 관리 탭으로 연다)
      openFor(ctx.source.server, p, '', 'admin')
      return 1
    }

    // (OP 전용) 다른 사람 우편 기록 열람 — 삭제·수령 불가, 조회 감사 로그를 남긴다.
    // 콘솔에서도 쓸 수 있다(콘솔은 권한 2로 취급되는 명령 소스만 통과).
    var lastLogQueryByUuid = {}

    function cmdMailLog(ctx) {
      var p = null
      try { p = ctx.source.player } catch (eP) { p = null }
      var viewer = p ? playerName(p) : '콘솔'
      var targetName = Mail.trimStr(cmdArg(ctx, '플레이어'))
      var page = cmdArgInt(ctx, '페이지', 1)
      // 서버에서 OP 재검증 — 클라이언트/명령 표시를 믿지 않는다
      var allowed = sourceIsOp(ctx.source) && (!p || isOp(p))
      if (!allowed) {
        console.info('[우편함] 관리자 기록 조회 거부: ' + viewer + ' → ' + (targetName || '?'))
        if (p) tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      if (p) {
        var now = nowMs()
        var last = Math.floor(Mail.numOf(lastLogQueryByUuid[uuidOf(p)], 0))
        if (last && (now - last) < 1000) {
          tell(p, '[우편함] 조회가 너무 빠릅니다. 잠시 뒤 다시 시도해 주세요.')
          return 0
        }
        lastLogQueryByUuid[uuidOf(p)] = now
      }
      var res = null
      try {
        res = adminMailLog(ctx.source.server, targetName, page)
      } catch (e) {
        console.error('[우편함] 관리자 기록 조회 실패 (' + viewer + ' → ' + targetName + ') → ' + e)
        if (p) tell(p, '[우편함] 기록 조회에 실패했습니다. 서버 로그를 확인해 주세요.')
        return 0
      }
      if (!res || !res.ok) {
        console.info('[우편함] 관리자 기록 조회: ' + viewer + ' → ' + (targetName || '?') +
          ' (찾지 못함)')
        if (p) tell(p, '[우편함] ' + (res && res.why ? res.why : '기록을 찾지 못했습니다.'))
        else console.info('[우편함] ' + (res && res.why ? res.why : '기록을 찾지 못했습니다.'))
        return 0
      }
      // 감사 로그 — 누가 누구 기록을 몇 페이지 봤는지 남긴다
      console.info('[우편함] 관리자 기록 조회: ' + viewer + ' → ' + res.targetName +
        ' (' + res.page + '/' + res.pages + '페이지, 총 ' + res.total + '통)')
      var i
      if (p) {
        for (i = 0; i < res.lines.length; i++) tell(p, res.lines[i])
        if (res.pages > 1) {
          var parts = [{ text: '[우편 기록] ', color: 'GOLD' }]
          if (res.page > 1) {
            parts.push({
              text: '[이전 페이지] ', color: 'YELLOW',
              cmd: '/우편함 관리 기록 ' + res.targetName + ' ' + (res.page - 1)
            })
          }
          if (res.page < res.pages) {
            parts.push({
              text: '[다음 페이지]', color: 'YELLOW',
              cmd: '/우편함 관리 기록 ' + res.targetName + ' ' + (res.page + 1)
            })
          }
          var line = clickLine(parts)
          if (line) {
            try { p.tell(line) } catch (eT) {}
          } else {
            tell(p, '[우편 기록] /우편함 관리 기록 ' + res.targetName + ' <페이지>')
          }
        }
      } else {
        for (i = 0; i < res.lines.length; i++) console.info(res.lines[i])
        if (res.pages > 1) {
          console.info('[우편 기록] 다음 페이지: 우편함 관리 기록 ' + res.targetName + ' ' +
            Math.min(res.pages, res.page + 1))
        }
      }
      return 1
    }

    function cmdBroadcast(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var title = Mail.trimStr(cmdArg(ctx, '제목'))
      var body = String(cmdArg(ctx, '내용'))
      if (!title) {
        tell(p, '[우편함] 제목을 적어 주세요.')
        return 0
      }
      var server = ctx.source.server
      var list = allTargets(server)
      if (list.length > CFG.ADMIN_MAX_TARGETS) {
        tell(p, '[우편함] 한 번에 ' + CFG.ADMIN_MAX_TARGETS + '명까지 보낼 수 있습니다. (현재 대상 ' + list.length + '명)')
        return 0
      }
      var stamp = nowMs()
      var sent = 0
      var skipped = 0
      var i
      for (i = 0; i < list.length; i++) {
        var res = sendSystemMail(server, {
          toUuid: list[i].uuid, toName: list[i].name, title: title, body: body,
          items: [], money: 0, fromLabel: '서버', expireDays: CFG.EXPIRE_DAYS,
          idemKey: 'broadcast:' + stamp + ':' + list[i].uuid
        })
        if (res && res.ok) sent++
        else skipped++
      }
      tell(p, '[우편함] 전체발송 — ' + sent + '명에게 보냈습니다.' + (skipped > 0 ? (' (' + skipped + '명은 우편함이 가득 차 건너뜀)') : ''))
      console.info('[우편함] 전체발송 "' + title + '" → ' + sent + '명 (' + playerName(p) + ')')
      return 1
    }

    function cmdGive(ctx) {
      var p = ctx.source.player
      if (!p) return 0
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        return 0
      }
      var itemId = Mail.trimStr(cmdArg(ctx, '아이템'))
      var count = Math.max(1, Math.min(64, cmdArgInt(ctx, '수량', 1)))
      var title = Mail.trimStr(cmdArg(ctx, '제목'))
      if (!title) title = '운영자 선물'
      if (!itemId) {
        tell(p, '[우편함] 아이템 ID를 적어 주세요. (예: minecraft:diamond)')
        return 0
      }
      var st = Mail.makeStack(itemId, count, '')
      if (!st) {
        tell(p, '[우편함] "' + itemId + '" 아이템을 찾지 못했습니다.')
        return 0
      }
      var stacks = [st]
      var server = ctx.source.server
      var list = allTargets(server)
      if (list.length > CFG.ADMIN_MAX_TARGETS) {
        tell(p, '[우편함] 한 번에 ' + CFG.ADMIN_MAX_TARGETS + '명까지 보낼 수 있습니다. (현재 대상 ' + list.length + '명)')
        return 0
      }
      var stamp = nowMs()
      var sent = 0
      var i
      for (i = 0; i < list.length; i++) {
        var res = sendSystemMail(server, {
          toUuid: list[i].uuid, toName: list[i].name, title: title,
          body: itemId + ' x' + count + ' 지급', items: stacks, money: 0,
          fromLabel: '서버', expireDays: CFG.EXPIRE_DAYS,
          idemKey: 'give:' + stamp + ':' + list[i].uuid
        })
        if (res && res.ok) sent++
      }
      tell(p, '[우편함] 전체지급 — ' + itemId + ' x' + count + ' 을(를) ' + sent + '명에게 보냈습니다.')
      return 1
    }

    // 기록 <플레이어> [페이지] 노드 — 쓸 때마다 새로 만든다(브리게디어 노드 재사용 금지)
    function logNode() {
      var node = Commands.literal('기록')
      var playerArg = strArg(event, '플레이어')
      if (playerArg) {
        try {
          var withPlayer = Commands.argument('플레이어', playerArg).executes(cmdMailLog)
          try {
            var pageArg = intArg(event, 1)
            if (pageArg) {
              withPlayer = withPlayer.then(Commands.argument('페이지', pageArg).executes(cmdMailLog))
            }
          } catch (ePg) {}
          node = node.then(withPlayer)
        } catch (eLog) {
          console.error('[우편함] 기록 인자를 붙이지 못했습니다: ' + eLog)
        }
      }
      return node
    }

    var root = Commands.literal('우편함').executes(cmdOpen)
    var admin = Commands.literal('관리').executes(cmdAdmin)
    admin = admin.then(logNode())
    root = root.then(admin)
    root = root.then(logNode())

    var broad = Commands.literal('전체발송')
    var titleArg = strArg(event, '제목')
    var bodyArg = greedyArg(event)
    if (titleArg && bodyArg) {
      try {
        broad = broad.then(Commands.argument('제목', titleArg)
          .then(Commands.argument('내용', bodyArg).executes(cmdBroadcast)))
      } catch (eB) {
        console.error('[우편함] 전체발송 인자를 붙이지 못했습니다: ' + eB)
      }
    }
    root = root.then(broad)

    var give = Commands.literal('전체지급')
    var itemArg = strArg(event, '아이템')
    var cntArg = intArg(event, 1)
    if (itemArg && cntArg) {
      try {
        var withCount = Commands.argument('수량', cntArg).executes(cmdGive)
        try {
          var titleArg2 = strArg(event, '제목')
          if (titleArg2) withCount = withCount.then(Commands.argument('제목', titleArg2).executes(cmdGive))
        } catch (eT2) {}
        give = give.then(Commands.argument('아이템', itemArg).then(withCount))
      } catch (eG) {
        console.error('[우편함] 전체지급 인자를 붙이지 못했습니다: ' + eG)
      }
    }
    root = root.then(give)

    event.register(root)

    // /우편 — 같은 동작 (짧은 이름) + 기록 조회
    var short = Commands.literal('우편').executes(cmdOpen)
    var shortAdmin = Commands.literal('관리').executes(cmdAdmin)
    shortAdmin = shortAdmin.then(logNode())
    short = short.then(shortAdmin)
    short = short.then(logNode())
    event.register(short)
  })

  // ══════════════════════════════════════════════════════════════
  // 14. 클라이언트 요청
  // ══════════════════════════════════════════════════════════════
  function parseSlots(rawSlots) {
    var slots = []
    var raw = String(rawSlots || '')
    if (!raw) return slots
    var parts = raw.split(',')
    var i
    for (i = 0; i < parts.length; i++) {
      var colon = parts[i].indexOf(':')
      var n = Math.floor(Mail.numOf(colon >= 0 ? parts[i].substring(0, colon) : parts[i], -1))
      var cnt = colon >= 0 ? Math.floor(Mail.numOf(parts[i].substring(colon + 1), 0)) : 0
      if (n >= 0) slots.push(cnt > 0 ? (n + ':' + cnt) : String(n))
    }
    return slots
  }

  // 패킷 속도 제한 — 플레이어별 시간창 카운터 (상태 패킷 남발 방지)
  var actRateByUuid = {}

  function actRateOk(p, act) {
    var u = uuidOf(p)
    var now = nowMs()
    var rec = actRateByUuid[u]
    if (!rec || (now - rec.windowAt) >= 10000) {
      rec = { windowAt: now, total: 0, refresh: 0, lastRefresh: 0, warnedAt: 0 }
      actRateByUuid[u] = rec
    }
    rec.total++
    if (act === ACT.REFRESH || act === ACT.OPEN) {
      rec.refresh++
      if (rec.lastRefresh && (now - rec.lastRefresh) < 1000) return false
      rec.lastRefresh = now
      if (rec.refresh > 10) return false
    }
    if (rec.total > 30) return false
    return true
  }

  function actRateWarn(p) {
    var rec = actRateByUuid[uuidOf(p)]
    var now = nowMs()
    if (rec && rec.warnedAt && (now - rec.warnedAt) < 5000) return
    if (rec) rec.warnedAt = now
    tell(p, '[우편함] 요청이 너무 빠릅니다. 잠시 뒤 다시 시도해 주세요.')
  }

  function cappedStr(data, key, maxLen) {
    var s = nbtStr(data, key)
    return s.length > maxLen ? s.substring(0, maxLen) : s
  }

  NetworkEvents.dataReceived(CH.ACT, event => safe('act', () => {
    var p = event.player
    var server = event.server
    if (!p || !server) return
    var data = event.data
    var act = cappedStr(data, 'act', 32)
    if (!act) return
    var known = [ACT.OPEN, ACT.REFRESH, ACT.READ, ACT.CLAIM, ACT.CLAIM_ALL, ACT.DELETE, ACT.SEND,
      ACT.ADMIN_OPEN, ACT.ADMIN_SEND, BULK_ACT_TPL_SAVE, BULK_ACT_TPL_DEL, BULK_ACT_SEND]
    if (known.indexOf(act) < 0) return
    if (!actRateOk(p, act)) { actRateWarn(p); return }
    var tab = cappedStr(data, 'tab', 16)
    if (tab === 'inbox' || tab === 'write' || tab === 'admin' || tab === BULK_TAB) lastTabByUuid[uuidOf(p)] = tab
    if (act === ACT.OPEN || act === ACT.REFRESH) {
      openFor(server, p, '', act === ACT.REFRESH ? 'refresh' : '')
      return
    }
    if (act === ACT.ADMIN_OPEN) {
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      openFor(server, p, '', 'admin')
      return
    }
    if (act === ACT.ADMIN_SEND) {
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      var resAdmin = adminSend(
        server, p,
        cappedStr(data, 'from', 64),
        cappedStr(data, 'title', 200),
        cappedStr(data, 'body', 2000),
        parseSlots(cappedStr(data, 'slots', 64)),
        nbtNum(data, 'money', 0),
        cappedStr(data, 'targets', 8192),
        { idemKey: cappedStr(data, 'idem', 64), confirm: cappedStr(data, 'confirm', 64) }
      )
      var adminExtra = {
        kind: 'admin',
        adminOk: !!(resAdmin && resAdmin.ok),
        adminConfirm: (resAdmin && resAdmin.needConfirm) ? resAdmin.confirmToken : ''
      }
      sendStateTo(server, p, resAdmin && resAdmin.why ? resAdmin.why : '', adminExtra)
      return
    }
    // ── 단체 발송 · 템플릿 (OP 전용 · 서버가 매번 다시 검증) ──
    if (act === BULK_ACT_TPL_SAVE) {
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      var resTplS = bulkTemplateSave(server, p,
        cappedStr(data, 'name', 64), cappedStr(data, 'title', 200),
        cappedStr(data, 'body', 2000), nbtNum(data, 'money', 0))
      sendStateTo(server, p, resTplS && resTplS.why ? resTplS.why : '', { kind: 'bulk' })
      return
    }
    if (act === BULK_ACT_TPL_DEL) {
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      var resTplD = bulkTemplateDelete(server, p, cappedStr(data, 'id', 32))
      sendStateTo(server, p, resTplD && resTplD.why ? resTplD.why : '', { kind: 'bulk' })
      return
    }
    if (act === BULK_ACT_SEND) {
      if (!sourceIsOp(p) || !isOp(p)) {
        tell(p, '[우편함] 관리자(OP) 전용입니다.')
        sendStateTo(server, p, '[우편함] 관리자(OP) 전용입니다.', null)
        return
      }
      var resBulk = bulkSend(server, p,
        cappedStr(data, 'from', 64), cappedStr(data, 'title', 200),
        cappedStr(data, 'body', 2000), nbtNum(data, 'money', 0),
        cappedStr(data, 'mode', 16), cappedStr(data, 'names', 4000),
        { idemKey: cappedStr(data, 'idem', 64), confirm: cappedStr(data, 'confirm', 64) })
      var bulkExtra = {
        kind: 'bulk',
        bulkOk: !!(resBulk && resBulk.ok),
        bulkConfirm: (resBulk && resBulk.needConfirm) ? resBulk.confirmToken : '',
        bulkSummary: (resBulk && resBulk.needConfirm) ? String(resBulk.why || '') : ''
      }
      sendStateTo(server, p, resBulk && resBulk.why ? resBulk.why : '', bulkExtra)
      return
    }
    if (act === ACT.READ) {
      markRead(server, p, cappedStr(data, 'mailId', 32))
      sendStateTo(server, p, '', null)
      return
    }
    if (act === ACT.CLAIM) {
      var res = claimOne(server, p, cappedStr(data, 'mailId', 32))
      sendStateTo(server, p, res && res.why ? res.why : '', null)
      return
    }
    if (act === ACT.CLAIM_ALL) {
      var resAll = claimAll(server, p)
      var claimExtra = {
        claimResult: 1,
        claimOk: !!(resAll && resAll.ok),
        claimDone: resAll ? Math.floor(Mail.numOf(resAll.done, 0)) : 0,
        claimPartial: resAll ? Math.floor(Mail.numOf(resAll.partial, 0)) : 0,
        claimRemaining: resAll ? Math.floor(Mail.numOf(resAll.remaining, 0)) : 0
      }
      sendStateTo(server, p, resAll && resAll.why ? resAll.why : '', claimExtra)
      return
    }
    if (act === ACT.DELETE) {
      var resDel = deleteMail(server, p, cappedStr(data, 'mailId', 32), nbtBool(data, 'confirm'))
      sendStateTo(server, p, resDel && resDel.why ? resDel.why : '', null)
      return
    }
    if (act === ACT.SEND) {
      var resSend = sendMail(
        server, p,
        cappedStr(data, 'to', 64),
        cappedStr(data, 'title', 200),
        cappedStr(data, 'body', 2000),
        parseSlots(cappedStr(data, 'slots', 64)),
        nbtNum(data, 'money', 0),
        cappedStr(data, 'toRef', 32),
        cappedStr(data, 'reqId', 64)
      )
      var extra = { sentOk: !!(resSend && resSend.ok) }
      var msg = resSend && resSend.why ? resSend.why : ''
      if (resSend && resSend.ok && !resSend.duplicate) {
        var feeBits = []
        if (resSend.money > 0) {
          feeBits.push('송금 ' + Mail.fmtMoney(resSend.money) + '원')
          if (resSend.transferFee > 0) feeBits.push('송금 수수료 ' + Mail.fmtMoney(resSend.transferFee) + '원')
        }
        feeBits.push('기본 우편비 ' + Mail.fmtMoney(resSend.postageFee) + '원')
        msg = resSend.toName + ' 님에게 우편을 보냈습니다. (' + feeBits.join(' · ') +
          ' · 총 차감 ' + Mail.fmtMoney(resSend.totalCost) + '원)'
      }
      sendStateTo(server, p, msg, extra)
      return
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // 15. 접속 · 시작 · 주기 점검
  // ══════════════════════════════════════════════════════════════
  PlayerEvents.loggedIn(event => safe('login', () => {
    var p = event.player
    var server = event.server
    if (!p || !server) return
    rememberPlayer(server, p)
    recoverHold(server)
    cleanup(server, false)
    // 발송 도중 끊겨 남은 것이 있으면 먼저 돌려준다
    var res = deliverOutbox(server, p)
    if (res.given > 0 || res.money > 0) {
      tell(p, '[우편함] 남아 있던 첨부를 받았습니다. (아이템 ' + res.given + '칸' +
        (res.money > 0 ? (' · ' + Mail.fmtMoney(res.money) + '원') : '') + ')')
    }
    if (res.failed > 0) tell(p, '[우편함] 일부 첨부를 받지 못했습니다. 가방을 비우고 /우편함 을 열어 주세요.')
    notifyUnread(server, p)
  }))

  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    if (!server) return
    var seeded = safe('mail-log-seed', function () { return seedMailLog(server) })
    if (seeded > 0) console.info('[우편함] 기존 우편 ' + seeded + '통을 관리자 기록 원장에 옮겼습니다.')
    var h = recoverHold(server)
    cleanup(server, true)
    if (h > 0) console.info('[우편함] 재시작 후 발송 도중이던 우편 ' + h + '건을 복구했습니다.')
  }))

  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % CFG.TICK_CHECK !== 0) return
    safe('tick', () => {
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      cleanup(server, false)
    })
  })

  // ══════════════════════════════════════════════════════════════
  // 16. 다른 스크립트에서 쓰는 공용 함수
  // ══════════════════════════════════════════════════════════════
  Mail.srv = {
    // 시스템 발송 (경매 정산 등) — 멱등 키·오프라인 수신·스팸 제한 예외
    //   sendSystemMail(server, { toUuid, toName, fromLabel, title, body,
    //     items: [ItemStack|{id,count,comps,name,grade,enh}], money, idemKey, expireDays })
    //   → { ok, id, duplicate, code, why, items, money }
    sendSystemMail: sendSystemMail,
    // 인벤토리 초과분 자동 우편 — 아이템이 4칸을 넘거나 스택을 넘어도 통을 나눠 전부 저장/전부 실패
    //   sendOverflow(server, { toUuid, toName, fromLabel, title, body, items, money, idemKey, expireDays })
    //   → { ok, ids, mails, sent, items, money, duplicate, code, why }
    sendOverflow: sendOverflow,
    sendSystemItems: sendOverflow,
    // 우편 보내기 (가방 대신 스택 목록) — fromLabel 로 보낸 사람 이름을 정할 수 있다
    sendTo: function (server, toUuid, toName, title, body, stacks, money, fromLabel, idemKey) {
      return sendSystemMail(server, {
        toUuid: toUuid, toName: toName, title: title, body: body,
        items: stacks || [], money: money, fromLabel: fromLabel || '서버', idemKey: idemKey || ''
      })
    },
    // 시스템(서버) 이름으로 보내기
    sendSystem: sendSystem,
    // 플레이어가 직접 보내기 (인벤토리 칸 지정)
    send: sendMail,
    // 읽지 않은 우편 수
    unread: function (server, uuid) {
      return unreadOf(loadBox(server), uuid)
    },
    // 우편함 열기 (다른 스크립트에서 화면을 띄울 때)
    open: openFor,
    // 정리·복구 (운영/점검용)
    cleanup: cleanup,
    recoverHold: recoverHold,
    // 수령
    claim: claimOne,
    claimAll: claimAll,
    delete: deleteMail,
    // (OP) 공지·보상 단체 발송 · 템플릿 — 화면 없이도 같은 파이프라인을 쓴다
    bulkSend: bulkSend,
    bulkTemplateSave: bulkTemplateSave,
    bulkTemplateDelete: bulkTemplateDelete,
    bulkTemplates: bulkTemplates,
    bulkSplitNames: bulkSplitNames,
    // 보관 현황
    stats: function (server) {
      var box = loadBox(server)
      var unclaimed = 0
      var i
      for (i = 0; i < box.mails.length; i++) if (!box.mails[i].claimed) unclaimed++
      return { total: box.mails.length, unclaimed: unclaimed, outbox: outboxEntries(server).length, holds: holdEntries(server).length, log: indexRead(server, 'log').length }
    },
    // 저장 키 (다른 스크립트가 참고만 하도록)
    KEYS: { META: KEY_META, MAIL_PREFIX: 'mail_m_', OUT_PREFIX: 'mail_o_', HOLD_PREFIX: 'mail_h_', LOG_PREFIX: 'mail_log_' }
  }

  console.info('[우편함] Mail_Server_v1.js 준비 완료 (' + Mail.VERSION + ')')
})()
