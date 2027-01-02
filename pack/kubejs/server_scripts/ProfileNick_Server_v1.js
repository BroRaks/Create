// kubejs/server_scripts/ProfileNick_Server_v1.js
// 사망·발전과제(업적) 메시지를 프로필 닉네임으로 표시합니다.
// 바닐라 방송(showDeathMessages/announceAdvancements)을 끄고 같은 내용을 닉네임으로 다시 방송합니다.
// 닉네임은 기존 프로필 시스템의 persistentData 'profile_nick' 을 그대로 읽습니다.
//
// 2026-12-18: 서버 JVM 에는 한국어 언어팩이 없어서 Component.getString() 으로 문자열화하면
//   사망 문구·발전과제 제목이 영어로 굳는다. 그래서 Component 트리(TranslatableContents 의 key·args,
//   PlainTextContents 의 text, siblings)를 그대로 두고 이름 부분만 재귀 치환해서 보낸다.
//   (Component.getString()/Text.gray 폴백은 컴포넌트 처리·전송이 실패했을 때만 쓴다.)
//
// 2026-12-20: 발전과제 줄에는 보이지 않는 분류 표식(Style.insertion)을 단다.
//   기본(minecraft:) 발전과제 = 'chat:adv_basic' → 클라이언트 전체 탭에도 뜬다.
//   그 밖(모드·커스텀) 발전과제 = 'chat:adv_mod' → 시스템 탭에만 뜨고 전체에는 안 뜬다.
(function () {
  var McChatFormatting = null
  var McComponent = null
  var McMutableComponent = null
  var McTranslatableContents = null
  var McPlainTextContents = null
  var McStyle = null
  try { McChatFormatting = Java.loadClass('net.minecraft.ChatFormatting') } catch (eCF) { McChatFormatting = null }
  try { McComponent = Java.loadClass('net.minecraft.network.chat.Component') } catch (eC) { McComponent = null }
  try { McMutableComponent = Java.loadClass('net.minecraft.network.chat.MutableComponent') } catch (eM) { McMutableComponent = null }
  try { McTranslatableContents = Java.loadClass('net.minecraft.network.chat.contents.TranslatableContents') } catch (eT) { McTranslatableContents = null }
  try { McPlainTextContents = Java.loadClass('net.minecraft.network.chat.contents.PlainTextContents') } catch (eP) { McPlainTextContents = null }
  try { McStyle = Java.loadClass('net.minecraft.network.chat.Style') } catch (eSty) { McStyle = null }

  function nickOf(player) {
    try {
      var nick = String(player.persistentData.getString('profile_nick') || '').replace(/§./g, '').trim()
      if (nick) return nick
    } catch (e) {}
    return String(player.username)
  }
  function displayOf(player) {
    var nick = nickOf(player)
    try {
      var title = String(player.persistentData.getString('profile_title') || '').replace(/§./g, '').trim()
      if (title && title !== '없음') return '[' + title + '] ' + nick
    } catch (e) {}
    return nick
  }
  function replaceNamePlain(text, targetName, nickStr) {
    var s = String(text)
    var t = String(targetName)
    if (!t || t === String(nickStr)) return s
    if (s.indexOf(t) < 0) return s
    return s.split(t).join(String(nickStr))
  }
  function replaceName(text, player) {
    return replaceNamePlain(text, String(player.username), displayOf(player))
  }
  function literalOf(text) {
    if (!McComponent) return null
    try { return McComponent['literal(java.lang.String)'](String(text)) } catch (e0) {}
    try { return McComponent.literal(String(text)) } catch (e1) {}
    return null
  }
  function appendComp(dst, comp) {
    if (!dst || !comp) return dst
    try { dst['append(net.minecraft.network.chat.Component)'](comp); return dst } catch (e0) {}
    try { dst.append(comp); return dst } catch (e1) {}
    return dst
  }
  function translatableOf(key, fallback, args, style) {
    if (!McComponent) return null
    var out = null
    var fb = ''
    try { fb = (fallback === null || fallback === undefined) ? '' : String(fallback) } catch (eF) { fb = '' }
    if (fb) {
      try { out = McComponent['translatableWithFallback(java.lang.String,java.lang.String,java.lang.Object[])'](key, fb, args) } catch (e1) {}
      if (!out) { try { out = McComponent.translatableWithFallback(key, fb, args) } catch (e2) { out = null } }
    }
    if (!out) {
      try { out = McComponent['translatable(java.lang.String,java.lang.Object[])'](key, args) } catch (e3) {}
      if (!out) { try { out = McComponent.translatable(key, args) } catch (e4) { out = null } }
    }
    if (!out) return null
    if (style) { try { out.setStyle(style) } catch (eSt) {} }
    return out
  }
  function rebuildFromContents(comp) {
    var base = null
    try {
      if (McMutableComponent) base = McMutableComponent.create(comp.getContents())
    } catch (e0) { base = null }
    if (!base) {
      try { base = comp.plainCopy() } catch (e1) { base = null }
    }
    if (!base) {
      try { base = literalOf(comp.getString()) } catch (e2) { base = null }
    }
    if (base) {
      try { base.setStyle(comp.getStyle()) } catch (e3) {}
    }
    return base
  }

  // Component 트리를 복사しながら targetName 이 들어간 글자만 nickStr 로 바꾼다.
  //   · TranslatableContents: key·fallback·args(Component/String) 를 그대로 두고 다시 조립 → 클라이언트 언어로 번역됨
  //   · PlainTextContents: text() 안의 이름만 치환
  //   · siblings: 재귀로 같은 치환을 적용하고 원래 스타일·순서를 유지
  function replaceCompName(comp, targetName, nickStr, depth) {
    if (!comp || !targetName) return comp
    var target = String(targetName)
    var repl = String(nickStr)
    if (!target || target === repl) return comp
    var d = depth ? Number(depth) : 0
    if (d > 12) return comp

    var newRoot = null
    var rootChanged = false
    try {
      var contents = comp.getContents()
      if (contents) {
        if (McTranslatableContents && (contents instanceof McTranslatableContents)) {
          var key = String(contents.getKey())
          var fallback = null
          try { fallback = contents.getFallback() } catch (eF) { fallback = null }
          var oldArgs = contents.getArgs()
          var newArgs = []
          var argsChanged = false
          if (oldArgs) {
            var n = Number(oldArgs.length)
            for (var i = 0; i < n; i++) {
              var a = oldArgs[i]
              var na = a
              if (a !== null && a !== undefined) {
                var isComp = false
                try { isComp = McComponent ? (a instanceof McComponent) : false } catch (eIC) { isComp = false }
                if (isComp) {
                  var rc = replaceCompName(a, target, repl, d + 1)
                  if (rc !== a) { na = rc; argsChanged = true }
                } else if (typeof a === 'string' || (a && a.getClass && String(a.getClass().getName()) === 'java.lang.String')) {
                  var as = String(a)
                  var rs = replaceNamePlain(as, target, repl)
                  if (rs !== as) {
                    var litA = literalOf(rs)
                    na = litA ? litA : rs
                    argsChanged = true
                  }
                }
              }
              newArgs.push(na)
            }
          }
          if (argsChanged) {
            var tr = translatableOf(key, fallback, newArgs, comp.getStyle())
            if (tr) { newRoot = tr; rootChanged = true }
          }
        } else if (McPlainTextContents && (contents instanceof McPlainTextContents)) {
          var txt = String(contents.text())
          var ntxt = replaceNamePlain(txt, target, repl)
          if (ntxt !== txt) {
            var lit = literalOf(ntxt)
            if (lit) {
              try { lit.setStyle(comp.getStyle()) } catch (eSt) {}
              newRoot = lit
              rootChanged = true
            }
          }
        }
      }
    } catch (eContents) {}

    var sibChanged = false
    var newSibs = []
    try {
      var sibs = comp.getSiblings()
      if (sibs) {
        var sn = Number(sibs.size())
        for (var j = 0; j < sn; j++) {
          var sib = sibs.get(j)
          var rsib = replaceCompName(sib, target, repl, d + 1)
          if (rsib !== sib) sibChanged = true
          newSibs.push(rsib)
        }
      }
    } catch (eSibs) { sibChanged = false; newSibs = [] }

    if (!rootChanged && !sibChanged) return comp
    var out = newRoot
    if (!out) {
      out = rebuildFromContents(comp)
      if (out) rootChanged = true
    }
    if (!out) return comp
    if (!newRoot) { try { out.setStyle(comp.getStyle()) } catch (eSt2) {} }
    if (sibChanged) {
      for (var k = 0; k < newSibs.length; k++) appendComp(out, newSibs[k])
    } else if (newRoot) {
      // 루트만 새로 만들었고 원래 siblings 는 그대로 — 원래 순서대로 붙인다
      try {
        var origSibs = comp.getSiblings()
        if (origSibs) {
          var osn = Number(origSibs.size())
          for (var q = 0; q < osn; q++) appendComp(out, origSibs.get(q))
        }
      } catch (eOS) {}
    }
    return out
  }

  function grayOfComponent(comp) {
    if (!comp) return comp
    try { return Text.gray(comp) } catch (e0) {}
    try {
      if (McChatFormatting) return comp['withStyle(net.minecraft.ChatFormatting)'](McChatFormatting.GRAY)
    } catch (e1) {}
    try {
      if (McChatFormatting) return comp.withStyle(McChatFormatting.GRAY)
    } catch (e2) {}
    return comp
  }
  // 보이지 않는 분류 표식 — Style.insertion 은 화면에 그려지지 않는다 (Chat_Server_v1 과 같은 방식)
  // KubeJS Rhino 는 MutableComponent.withStyle(Style) 를 오버로드 모호로 던진다 → 시그니처를 명시한다
  var STYLE_SET_SIG = 'withStyle(net.minecraft.network.chat.Style)'
  function withMark(comp, mark) {
    if (!McStyle || !comp || !mark) return comp
    var st = null
    try {
      var cur = null
      try { cur = comp.getStyle() } catch (e1) { cur = null }
      if (cur && typeof cur.withInsertion === 'function') st = cur.withInsertion(String(mark))
      if (!st) st = McStyle.EMPTY.withInsertion(String(mark))
    } catch (e2) { st = null }
    if (!st) return comp
    try {
      var f = comp[STYLE_SET_SIG]
      if (typeof f === 'function') return comp[STYLE_SET_SIG](st)
    } catch (e3) {}
    try {
      var merged = st.applyTo(comp.getStyle())
      if (typeof comp.setStyle === 'function') return comp.setStyle(merged)
    } catch (e4) {}
    try { return comp.withStyle(st) } catch (e5) {}
    return comp
  }
  function broadcastComp(server, comp, mark) {
    if (!server || !comp) return false
    var out = grayOfComponent(comp)
    if (mark) out = withMark(out, mark)
    try { server.tell(out); return true } catch (e0) {}
    var sent = false
    try {
      var players = server.players
      if (players) {
        var n = Number(players.size())
        for (var i = 0; i < n; i++) {
          try { players.get(i).tell(out); sent = true } catch (e1) {}
        }
      }
    } catch (e2) {}
    return sent
  }
  function broadcast(server, text) {
    try { server.tell(Text.gray(text)) } catch (e) {
      try { server.tell(text) } catch (e2) {}
    }
  }

  // 바닐라 방송 끄기 (중복 방지). 서버 로드 때마다 보장한다.
  function applyGamerules(server) {
    try { server.runCommandSilent('gamerule showDeathMessages false') } catch (e) {}
    try { server.runCommandSilent('gamerule announceAdvancements false') } catch (e) {}
  }
  ServerEvents.loaded(event => { applyGamerules(event.server) })

  // ── 사망 메시지 ──
  EntityEvents.death(event => {
    var entity = event.entity
    if (!entity || !entity.isPlayer || !entity.isPlayer()) return
    var server = event.server || entity.server
    if (!server) return
    var comp = null
    // 바닐라 사망 문구 Component 를 그대로 가져와 이름 부분만 닉네임으로 교체
    try {
      var src = event.source
      if (src) {
        if (src.getLocalizedDeathMessage) comp = src.getLocalizedDeathMessage(entity)
        else if (src.source && src.source.getLocalizedDeathMessage) comp = src.source.getLocalizedDeathMessage(entity)
      }
    } catch (e0) { comp = null }
    var atk = null
    try { atk = event.source && event.source.actual } catch (eA) { atk = null }
    var atkIsPlayer = false
    try { atkIsPlayer = !!(atk && atk.isPlayer && atk.isPlayer()) } catch (eA2) { atkIsPlayer = false }

    if (comp) {
      try {
        var outComp = replaceCompName(comp, String(entity.username), displayOf(entity), 0)
        // 가해자가 플레이어면 그 아이디도 닉네임으로
        if (atkIsPlayer && String(atk.username) !== String(entity.username)) {
          outComp = replaceCompName(outComp, String(atk.username), displayOf(atk), 0)
        }
        if (outComp && broadcastComp(server, outComp)) return
      } catch (eComp) {
        console.error('[ProfileNick] 사망 메시지 컴포넌트 처리 실패: ' + eComp)
      }
      // 폴백 — 컴포넌트 처리·전송이 실패했을 때만 기존 문자열 경로
      try {
        var msgFb = String(comp.getString ? comp.getString() : comp)
        if (msgFb) {
          msgFb = replaceName(msgFb, entity)
          if (atkIsPlayer && String(atk.username) !== String(entity.username)) msgFb = replaceName(msgFb, atk)
          broadcast(server, msgFb)
          return
        }
      } catch (eFb) {}
    }

    var msg = displayOf(entity) + '님이 죽었습니다'
    if (atkIsPlayer) {
      try { if (String(atk.username) !== String(entity.username)) msg = displayOf(entity) + '님이 ' + displayOf(atk) + '님에게 죽었습니다' } catch (eM) {}
    }
    broadcast(server, msg)
  })

  // ── 발전과제(업적) 메시지 ──
  PlayerEvents.advancement(event => {
    var player = event.player
    if (!player) return
    var adv = event.advancement
    var id = ''
    try { id = String(adv.id) } catch (e) {}
    if (id.indexOf('recipes/') >= 0) return // 레시피 해금은 바닐라도 방송 안 함
    var titleComp = null
    var announce = null
    try {
      var disp = adv.display || (adv.getDisplay ? adv.getDisplay() : null)
      if (disp) {
        var t = disp.title || (disp.getTitle ? disp.getTitle() : null)
        if (t) {
          if (typeof t === 'string') titleComp = literalOf(t)
          else titleComp = t
        }
        if (disp.shouldAnnounceToChat !== undefined) announce = !!disp.shouldAnnounceToChat
        else if (disp.announceToChat !== undefined) announce = !!disp.announceToChat
      }
    } catch (e) {}
    if (announce === false) return
    if (!titleComp) return // 표시 정보 없는 발전과제는 바닐라도 방송 안 함
    var server = null
    try { server = player.server } catch (eSrv) { server = null }
    if (!server) return
    // 기본 발전과제만 전체 탭에도 — minecraft: 네임스페이스(또는 네임스페이스 없는 바닐라 경로)만 기본으로 본다
    var advId = String(id || '').toLowerCase()
    var isBasic = advId.indexOf('minecraft:') === 0 ||
      (advId.indexOf(':') < 0 && /^(story|nether|end|adventure|husbandry)\//.test(advId))
    var advMark = isBasic ? 'chat:adv_basic' : 'chat:adv_mod'
    try {
      var head = literalOf(displayOf(player) + '님이 발전과제 [') // 제목 Component 를 그대로 끼워 클라이언트 언어로 번역
      var out = literalOf('')
      if (out && head) {
        // 빈 루트 표식은 전송 중 떨어질 수 있어 첫 글자 조각에도 같은 표식을 단다
        out = withMark(out, advMark)
        appendComp(out, withMark(head, advMark))
        appendComp(out, titleComp)
        appendComp(out, literalOf(']을(를) 달성했습니다'))
        if (broadcastComp(server, out, advMark)) return
      }
    } catch (eComp) {
      console.error('[ProfileNick] 발전과제 컴포넌트 처리 실패: ' + eComp)
    }
    // 폴백 — 컴포넌트 처리·전송이 실패했을 때만 (서버 언어로 굳을 수 있음)
    var titleFb = ''
    try { titleFb = String(titleComp.getString ? titleComp.getString() : titleComp) } catch (eT) { titleFb = String(titleComp) }
    broadcast(server, displayOf(player) + '님이 발전과제 [' + titleFb + ']을(를) 달성했습니다')
  })

  console.log('[ProfileNick] 사망·발전과제 닉네임 표시 준비 완료')
})()
