// kubejs/server_scripts/MoneyCommand_Server_v1.js
// 💰 /돈 명령어 (v1 · 2026-12-23) — 자체 '원' 지갑(global['RaksWallet']) 전용
//
//   /돈                       → 내 보유 금액
//   /돈 확인                  → 내 보유 금액
//   /돈 확인 <플레이어>       → (OP 2+) 그 플레이어 잔액
//   /돈 보내기 <플레이어> <금액> → 송금 (본인 차단 · 잔액 부족 체크 · 오프라인 UUID 도 지원)
//   /돈 설정 <플레이어> <금액>   → (OP 2+) 잔액을 금액으로 설정 (0 이상)
//   /돈 추가 <플레이어> <금액>   → (OP 2+) 잔액 추가
//   /돈 차감 <플레이어> <금액>   → (OP 2+) 잔액 차감 (부족하면 차감하지 않음 · 0 미만 불가)
//
//   · <플레이어> 인자 전부(확인·보내기·설정·추가·차감)에 온라인 플레이어
//     게임 아이디+프로필 닉네임 Tab 자동완성이 붙는다. (suggests)
//     WORD 인자(보내기·설정·추가·차감)에는 공백이 있는 프로필 닉네임을 넣지 않는다.
//
//   · 실제 저장/이체는 Wallet_Server_v1.js(global['RaksWallet'].srv) 가 한다.
//     지갑이 잔액을 바꾸면 온라인 대상에게 LifeShared.pushMoneyBar 로 즉시 동기화하고,
//     명령어에서도 실행 직후 한 번 더 동기화한다.
//   · 금액 입력은 "12345" 또는 "12,345" 둘 다 받는다. 소수·음수·0(송금/추가/차감)은 거절.
//
//   필요: startup_scripts/Wallet_Shared_v1.js + server_scripts/Wallet_Server_v1.js
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(() => {
  var TAG = '[돈]'
  var OP_LEVEL = 2

  function wallet() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }

  function walletReady() {
    var W = wallet()
    return !!(W && W.srv && typeof W.srv.getBalance === 'function')
  }

  function money(n) {
    var W = wallet()
    try {
      if (W && typeof W.format === 'function') return W.format(n) + '원'
    } catch (e) {}
    return String(Math.floor(Number(n) || 0)) + '원'
  }

  // ── 플레이어·서버 도우미 ────────────────────────────────────────
  function playerName(p) {
    if (!p) return ''
    try { return String(p.getName().getString()) } catch (e) {}
    try { return String(p.username) } catch (e2) {}
    try { return String(p.name) } catch (e3) {}
    return '?'
  }

  function playerUuid(p) {
    if (!p) return ''
    try { if (p.uuid) return String(p.uuid) } catch (e) {}
    try { return String(p.getUUID()) } catch (e2) {}
    return ''
  }

  function onlinePlayers(server) {
    var out = []
    if (!server) return out
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) return out
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      } else if (typeof src.iterator === 'function') {
        var it = src.iterator()
        var guard = 0
        while (it.hasNext() && guard < 1000) { guard++; out.push(it.next()) }
      }
    } catch (e2) {}
    return out
  }

  function profileNickOnline(p) {
    if (!p) return ''
    try {
      var s = String(p.persistentData.getString('profile_nick') || '')
      return s.replace(/[§&][0-9a-fk-or]/gi, '')
    } catch (e) {}
    return ''
  }

  // ── 탭 자동완성 후보 ─────────────────────────────────────────
  //  resolveTarget 이 온라인에서 비교하는 값과 똑같이 게임 아이디(playerName)와
  //  프로필 닉네임(profile_nick)을 모두 후보로 돌려준다.
  //   · WORD 인자(보내기·설정·추가·차감)는 공백을 담을 수 없어 공백 닉네임은 뺀다.
  //   · GREEDY_STRING 인자(확인)는 공백 닉네임도 그대로 고를 수 있다.
  function onlineSuggestNames(server, remainingRaw, allowSpaces) {
    var out = []
    var seen = {}
    var remaining = String(remainingRaw === null || remainingRaw === undefined ? '' : remainingRaw).toLowerCase()
    var ps = onlinePlayers(server)
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i]
      if (!p) continue
      var names = []
      var nm = playerName(p)
      if (nm && nm !== '?') names.push(nm)
      var nick = profileNickOnline(p)
      if (nick) names.push(nick)
      if (names.length === 0) {
        try {
          var gp = String(p.gameProfile.name || '')
          if (gp) names.push(gp)
        } catch (eGp) {}
      }
      for (var n = 0; n < names.length; n++) {
        var s = String(names[n] === null || names[n] === undefined ? '' : names[n]).replace(/^\s+|\s+$/g, '')
        if (!s) continue
        if (!allowSpaces && /\s/.test(s)) continue
        var low = s.toLowerCase()
        if (seen[low]) continue
        seen[low] = true
        if (!remaining || low.indexOf(remaining) === 0) out.push(s)
      }
    }
    return out
  }

  // Brigadier SuggestionProvider: (ctx, builder) → builder.buildFuture()
  function makeSuggestProvider(allowSpaces) {
    return function (ctx, builder) {
      try {
        var server = null
        try { server = ctx.source.server } catch (e0) {}
        var remRaw = ''
        try { remRaw = builder.getRemaining() } catch (e1) { remRaw = '' }
        var remaining = String(remRaw === null || remRaw === undefined ? '' : remRaw)
        var names = onlineSuggestNames(server, remaining, allowSpaces)
        for (var i = 0; i < names.length; i++) {
          try { builder.suggest(names[i]) } catch (e2) {}
        }
      } catch (e3) {}
      return builder.buildFuture()
    }
  }

  // 자동완성 연결이 실패해도 명령어 자체는 등록되게 한다.
  function withPlayerSuggest(node, provider) {
    try {
      var n = node.suggests(provider)
      return n || node
    } catch (e) {
      try { console.error(TAG + ' 플레이어 인자 탭 자동완성 연결 실패: ' + e) } catch (e2) {}
      return node
    }
  }

  // 프로필 시스템의 접속 기록: server.persistentData 'profile_known' ListTag
  //   한 줄 = uuid|username|title|nick|...
  function knownFromProfile(server) {
    var out = []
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
        if (a.length < 2) continue
        var uname = String(a[1] || '')
        var nick = a.length > 3 ? String(a[3] || '').replace(/[§&][0-9a-fk-or]/gi, '') : ''
        out.push({ uuid: String(a[0] || ''), username: uname, nick: nick || uname })
      }
    } catch (e2) {}
    return out
  }

  function isUuidLike(s) {
    return /^[0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12}$/.test(String(s || ''))
  }

  // 접속 중 → 프로필 접속 기록 → (오프라인) 프로필 캐시 순서로 찾는다.
  // 돌려주는 값: { uuid, name, online } 또는 null
  function resolveTarget(server, wantRaw) {
    var want = String(wantRaw === null || wantRaw === undefined ? '' : wantRaw)
    want = want.replace(/^\s+|\s+$/g, '')
    if (want.charAt(0) === '@') want = want.substring(1)
    if (!want) return null
    var low = want.toLowerCase()
    var ps = onlinePlayers(server)
    var i
    // 1) 접속 중 — 아이디 또는 프로필 닉네임 일치
    for (i = 0; i < ps.length; i++) {
      var p = ps[i]
      if (!p) continue
      var nm = playerName(p)
      var uid = playerUuid(p)
      var nick = profileNickOnline(p)
      if (nm.toLowerCase() === low || uid.toLowerCase() === low ||
          (nick && nick.toLowerCase() === low)) {
        return { uuid: uid, name: nm, online: true }
      }
    }
    // 2) 프로필 접속 기록 (오프라인 포함)
    var known = knownFromProfile(server)
    for (i = 0; i < known.length; i++) {
      var k = known[i]
      if (!k.uuid) continue
      if (k.username.toLowerCase() === low || k.nick.toLowerCase() === low ||
          k.uuid.toLowerCase() === low) {
        return { uuid: k.uuid, name: k.username || k.nick, online: false }
      }
    }
    // 3) 모장 프로필 캐시(usercache) — 이름으로 오프라인 UUID 조회
    if (!isUuidLike(want)) {
      try {
        var pc = server.getProfileCache()
        if (pc) {
          var opt = null
          try { opt = pc['get(java.lang.String)'](want) } catch (eG) { opt = null }
          var prof = opt ? opt.orElse(null) : null
          if (prof) {
            return { uuid: String(prof.getId()), name: String(prof.getName()), online: false }
          }
        }
      } catch (ePc) {}
    }
    // 4) UUID 직접 입력
    if (isUuidLike(want)) {
      var direct = want.toLowerCase()
      return { uuid: direct, name: direct.substring(0, 8), online: false }
    }
    return null
  }

  // ── 금액 문자열 파싱 ───────────────────────────────────────────
  // 반환: 정수(≥0) 또는 -1(형식 오류) 또는 -2(너무 큼)
  function parseAmount(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw)
    s = s.replace(/^\s+|\s+$/g, '')
    s = s.replace(/,/g, '').replace(/_/g, '')
    if (!s) return -1
    if (!/^[0-9]+$/.test(s)) return -1
    if (s.length > 16) return -2
    var n = Number(s)
    if (isNaN(n) || !isFinite(n)) return -1
    if (n > 9007199254740991) return -2
    return Math.floor(n)
  }

  function tellPlayer(p, s) {
    if (!p) return
    var text = String(s === null || s === undefined ? '' : s)
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') {
        p.tell(Text.of(text))
        return
      }
    } catch (e) {}
    try { p.tell(text) } catch (e2) {}
  }

  // 명령 실행자(플레이어 또는 콘솔)에게 응답
  function reply(ctx, s) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (p) { tellPlayer(p, s); return }
    try { console.info(TAG + ' ' + String(s)) } catch (e2) {}
  }

  function syncMoney(p) {
    if (!p) return
    try {
      if (walletReady()) {
        var L = global.LifeShared
        if (L && typeof L.pushMoneyBar === 'function') L.pushMoneyBar(p)
      }
    } catch (e) {}
  }

  function sourceIsOp(source) {
    try { return !!source.hasPermission(OP_LEVEL) } catch (e) {}
    return false
  }

  function argString(ctx, name) {
    // 인자 타입을 어떻게 만들었든(Arguments 래퍼 · Brigadier StringArgumentType) 결과 타입은 String 이다
    try {
      var v = ctx.getArgument(name, Java.loadClass('java.lang.String'))
      if (v !== null && v !== undefined) return String(v)
    } catch (e) {}
    try {
      var v2 = ctx.getArgument(name)
      if (v2 !== null && v2 !== undefined) return String(v2)
    } catch (e2) {}
    return ''
  }

  // ── 명령 처리 ─────────────────────────────────────────────────
  function cmdSelf(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (!p) { reply(ctx, TAG + ' 콘솔에서는 /돈 확인 <플레이어> 로 조회하세요.'); return 0 }
    if (!walletReady()) { tellPlayer(p, TAG + ' 지갑을 사용할 수 없습니다. 서버 로그를 확인해 주세요.'); return 0 }
    var W = wallet()
    var bal = W.getBalance(ctx.source.server, playerUuid(p))
    tellPlayer(p, TAG + ' 보유 금액: ' + money(bal))
    return 1
  }

  function cmdCheckOther(ctx) {
    if (!sourceIsOp(ctx.source)) { reply(ctx, TAG + ' 관리자(OP) 전용입니다.'); return 0 }
    if (!walletReady()) { reply(ctx, TAG + ' 지갑을 사용할 수 없습니다.'); return 0 }
    var server = ctx.source.server
    var want = argString(ctx, 'player')
    var target = resolveTarget(server, want)
    if (!target) {
      reply(ctx, TAG + ' "' + want + '" 플레이어를 찾지 못했습니다.')
      return 0
    }
    var W = wallet()
    var bal = W.getBalance(server, target.uuid)
    reply(ctx, TAG + ' ' + target.name + ' 님의 보유 금액: ' + money(bal) +
      (target.online ? '' : ' (오프라인)'))
    return 1
  }

  function cmdSend(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (!p) { reply(ctx, TAG + ' 송금은 게임에 접속한 플레이어만 할 수 있습니다.'); return 0 }
    if (!walletReady()) { tellPlayer(p, TAG + ' 지갑을 사용할 수 없습니다. 서버 로그를 확인해 주세요.'); return 0 }
    var server = ctx.source.server
    var W = wallet()
    var fromUuid = playerUuid(p)
    var fromName = playerName(p)
    var wantName = argString(ctx, 'player')
    var amtRaw = argString(ctx, 'amount')

    var target = resolveTarget(server, wantName)
    if (!target) {
      tellPlayer(p, TAG + ' "' + wantName + '" 플레이어를 찾지 못했습니다. 아이디를 정확히 적어 주세요.')
      return 0
    }
    if (String(target.uuid).toLowerCase() === String(fromUuid).toLowerCase()) {
      tellPlayer(p, TAG + ' 자기 자신에게는 보낼 수 없습니다.')
      return 0
    }
    var amt = parseAmount(amtRaw)
    if (amt === -2) { tellPlayer(p, TAG + ' 금액이 너무 큽니다.'); return 0 }
    if (amt <= 0) { tellPlayer(p, TAG + ' 보낼 금액은 1원 이상의 정수로 적어 주세요. (예: /돈 보내기 ' + wantName + ' 1000)'); return 0 }

    var res = W.transfer(server, fromUuid, target.uuid, amt)
    if (!res || !res.ok) {
      var why = res ? String(res.reason || '') : ''
      if (why === 'insufficient') {
        var myBal = W.getBalance(server, fromUuid)
        tellPlayer(p, TAG + ' 잔액이 부족합니다. (필요 ' + money(amt) + ' / 보유 ' + money(myBal) + ')')
      } else if (why === 'self') {
        tellPlayer(p, TAG + ' 자기 자신에게는 보낼 수 없습니다.')
      } else if (why === 'target_overflow') {
        tellPlayer(p, TAG + ' 상대방의 지갑 한도가 가득 차 보낼 수 없습니다.')
      } else {
        tellPlayer(p, TAG + ' 송금에 실패했습니다. (' + (why || '알 수 없는 오류') + ')')
      }
      return 0
    }
    tellPlayer(p, TAG + ' ' + target.name + ' 님에게 ' + money(amt) + '을 보냈습니다. (보유 ' + money(res.fromBalance) + ')')
    // 받는 사람이 접속 중이면 안내 + 화면 금액 갱신
    var list = onlinePlayers(server)
    for (var i = 0; i < list.length; i++) {
      var q = list[i]
      if (!q) continue
      if (String(playerUuid(q)).toLowerCase() === String(target.uuid).toLowerCase()) {
        tellPlayer(q, TAG + ' ' + fromName + ' 님에게서 ' + money(amt) + '을 받았습니다. (보유 ' + money(res.toBalance) + ')')
        syncMoney(q)
        break
      }
    }
    syncMoney(p)
    try {
      console.info(TAG + ' 송금 ' + fromName + ' → ' + target.name + ' ' + amt + '원 (보낸 뒤 ' + res.fromBalance +
        ' / 받은 뒤 ' + res.toBalance + (target.online ? '' : ' / 오프라인') + ')')
    } catch (eLog) {}
    return 1
  }

  // mode: 'set' | 'add' | 'sub'
  function cmdAdmin(ctx, mode) {
    if (!sourceIsOp(ctx.source)) { reply(ctx, TAG + ' 관리자(OP) 전용입니다.'); return 0 }
    if (!walletReady()) { reply(ctx, TAG + ' 지갑을 사용할 수 없습니다. 서버 로그를 확인해 주세요.'); return 0 }
    var server = ctx.source.server
    var W = wallet()
    var wantName = argString(ctx, 'player')
    var amtRaw = argString(ctx, 'amount')
    var target = resolveTarget(server, wantName)
    if (!target) {
      reply(ctx, TAG + ' "' + wantName + '" 플레이어를 찾지 못했습니다.')
      return 0
    }
    var amt = parseAmount(amtRaw)
    if (amt === -2) { reply(ctx, TAG + ' 금액이 너무 큽니다.'); return 0 }
    if (amt < 0) { reply(ctx, TAG + ' 금액은 0 이상의 정수로 적어 주세요. (예: 12,345)'); return 0 }
    if ((mode === 'add' || mode === 'sub') && amt <= 0) {
      reply(ctx, TAG + ' 금액은 1원 이상의 정수로 적어 주세요.')
      return 0
    }

    var res = null
    if (mode === 'set') res = W.setBalance(server, target.uuid, amt)
    else if (mode === 'add') res = W.deposit(server, target.uuid, amt)
    else res = W.deduct(server, target.uuid, amt)

    if (!res || !res.ok) {
      var why = res ? String(res.reason || '') : ''
      if (why === 'insufficient') {
        var cur = W.getBalance(server, target.uuid)
        reply(ctx, TAG + ' ' + target.name + ' 님의 잔액이 부족합니다. (차감할 금액 ' + money(amt) + ' / 보유 ' + money(cur) + ')')
      } else if (why === 'overflow') {
        reply(ctx, TAG + ' ' + target.name + ' 님의 잔액이 한도에 도달해 더 추가할 수 없습니다.')
      } else {
        reply(ctx, TAG + ' 처리에 실패했습니다. (' + (why || '알 수 없는 오류') + ')')
      }
      return 0
    }

    var verb = mode === 'set' ? '설정' : (mode === 'add' ? '추가' : '차감')
    reply(ctx, TAG + ' ' + target.name + ' 님의 잔액을 ' + money(res.before) + ' → ' + money(res.balance) +
      ' 로 ' + verb + '했습니다.' + (target.online ? '' : ' (오프라인)'))
    // 접속 중인 대상에게 즉시 동기화
    var list = onlinePlayers(server)
    for (var i = 0; i < list.length; i++) {
      var q = list[i]
      if (!q) continue
      if (String(playerUuid(q)).toLowerCase() === String(target.uuid).toLowerCase()) { syncMoney(q); break }
    }
    try {
      console.info(TAG + ' 관리자 ' + verb + ' ' + target.name + ' ' + amt + '원 → ' + res.balance + '원')
    } catch (eLog) {}
    return 1
  }

  // ── 명령 등록 ─────────────────────────────────────────────────
  //  Brigadier 문자열 인자는 KubeJS 2101.7.2 가 보장하는 두 길로 만든다.
  //   ① event.arguments.WORD / GREEDY_STRING (CommandRegistryKubeEvent 내장 ArgumentTypeWrappers)
  //   ② com.mojang.brigadier.arguments.StringArgumentType (Brigadier 본체 클래스)
  //  · net.minecraft.commands.arguments.StringArgumentType 은 존재하지 않는 클래스다
  //    (1.5.39 '/돈' 등록 실패의 원인) — 다시 쓰지 말 것.
  function makeStringArg(event, kind) {
    try {
      if (event.arguments) {
        var w = null
        if (kind === 'GREEDY_STRING') w = event.arguments.GREEDY_STRING
        else if (kind === 'WORD') w = event.arguments.WORD
        if (w) {
          var t1 = w.create(event)
          if (t1) return t1
        }
      }
    } catch (e1) {}
    try {
      var C1 = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')
      if (C1) return kind === 'GREEDY_STRING' ? C1.greedyString() : C1.word()
    } catch (e2) {}
    return null
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    if (!C) return

    function opOnly(source) {
      try { return !!source.hasPermission(OP_LEVEL) } catch (e) { return false }
    }

    var suggestGreedy = makeSuggestProvider(true)
    var suggestWord = makeSuggestProvider(false)

    var root = C.literal('돈')
      .executes(function (ctx) { return cmdSelf(ctx) })

    // /돈 확인 [플레이어]
    var check = C.literal('확인')
      .executes(function (ctx) { return cmdSelf(ctx) })
    try {
      var argCheck = makeStringArg(event, 'GREEDY_STRING')
      if (argCheck) {
        check = check.then(withPlayerSuggest(C.argument('player', argCheck), suggestGreedy)
          .requires(function (source) { return opOnly(source) })
          .executes(function (ctx) { return cmdCheckOther(ctx) }))
      } else {
        console.error(TAG + ' /돈 확인 인자 타입을 만들지 못해 <플레이어> 조회를 붙이지 못했습니다.')
      }
    } catch (eChk) {
      console.error(TAG + ' /돈 확인 인자 등록 실패: ' + eChk)
    }
    root = root.then(check)

    // /돈 보내기 <플레이어> <금액>
    try {
      var argSendPlayer = makeStringArg(event, 'WORD')
      var argSendAmount = makeStringArg(event, 'WORD')
      if (argSendPlayer && argSendAmount) {
        root = root.then(C.literal('보내기')
          .then(withPlayerSuggest(C.argument('player', argSendPlayer), suggestWord)
            .then(C.argument('amount', argSendAmount)
              .executes(function (ctx) { return cmdSend(ctx) }))))
      } else {
        console.error(TAG + ' /돈 보내기 인자 타입을 만들지 못했습니다.')
      }
    } catch (eSend) {
      console.error(TAG + ' /돈 보내기 인자 등록 실패: ' + eSend)
    }

    // /돈 설정·추가·차감 <플레이어> <금액>  (OP 2+)
    var modes = [['설정', 'set'], ['추가', 'add'], ['차감', 'sub']]
    for (var i = 0; i < modes.length; i++) {
      (function (label, mode) {
        try {
          var argP = makeStringArg(event, 'WORD')
          var argA = makeStringArg(event, 'WORD')
          if (!argP || !argA) {
            console.error(TAG + ' /돈 ' + label + ' 인자 타입을 만들지 못했습니다.')
            return
          }
          root = root.then(C.literal(label)
            .requires(function (source) { return opOnly(source) })
            .then(withPlayerSuggest(C.argument('player', argP), suggestWord)
              .then(C.argument('amount', argA)
                .executes(function (ctx) { return cmdAdmin(ctx, mode) }))))
        } catch (eMode) {
          console.error(TAG + ' /돈 ' + label + ' 인자 등록 실패: ' + eMode)
        }
      })(modes[i][0], modes[i][1])
    }

    try {
      event.register(root)
      console.info(TAG + ' /돈 명령어 준비 완료 — /돈 · /돈 확인 · /돈 보내기 <플레이어> <금액> · (OP) /돈 확인 <플레이어> · /돈 설정/추가/차감 <플레이어> <금액> · 플레이어 인자 Tab 자동완성')
    } catch (eReg) {
      console.error(TAG + ' /돈 명령 등록 실패: ' + eReg)
    }
  })
})()
