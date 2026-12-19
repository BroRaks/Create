// kubejs/server_scripts/ItemRename_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  /이름변경 — 손에 든 아이템 이름 변경 (서버)
//
//  v1 (2026-12-19) — 새 기능
//    · "/이름변경"            → 손에 든 아이템을 확인하고 클라이언트에 이름 변경창을 연다
//    · "/이름변경 <새이름>"   → 창 없이 바로 적용 (공백 포함 가능 · greedyString)
//    · 창에서 [변경하기] / [초기화] 를 보내면(ir:act) 서버가 다시 검증한 뒤 적용한다.
//        1) 열어 둔 세션(5분) · 토큰 일치
//        2) 그사이 손에 든 아이템이 바뀌지 않았는지 (슬롯 · id · 개수 · CUSTOM_NAME 제외 컴포넌트)
//        3) 이름 정리 (ItemRenameShared.cleanName — §/& 색상 코드 · 제어문자 제거 · 32자)
//      통과하면 DataComponents.CUSTOM_NAME 을 Component.literal 로 설정(또는 remove) 하고
//      인벤토리를 동기화한 뒤 채팅 안내 + ir:result 를 보낸다.
//
//  1.21.1 컴포넌트 API (neoforge 21.1.268 / Mojang 1.21.1 클래스 바이트코드로 확인)
//    · DataComponents.CUSTOM_NAME : DataComponentType<Component>
//    · ItemStack.set(DataComponentType<T>, T) → T (이전 값)      (ItemStack b(kp, T))
//    · ItemStack.remove(DataComponentType<T>) → T (이전 값)      (ItemStack c(kp))
//    · ItemStack.has(DataComponentType<?>) → boolean             (IItemStackExtension b(kp))
//    · ItemStack.get(DataComponentType<T>) → T                   (IItemStackExtension a(kp))
//    · ItemStack.getHoverName() → Component (CUSTOM_NAME 이 있으면 그것, 없으면 기본 이름)
//    · Component.literal(String) → MutableComponent
//    · 바닐라 모루도 같은 자리에 Component.literal(이름) 을 넣는다 — 툴팁 카드(Tooltip_Client_v1)는
//      getHoverName() 을 읽고 강화 '+N' 은 custom_data(fsys_enh) 에서 읽으므로 그대로 호환된다.
//
// 필요: kubejs/startup_scripts/ItemRename_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.ItemRenameShared
  if (!S) {
    console.error('[ItemRename] kubejs/startup_scripts/ItemRename_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[ItemRename] '
  var ACT = S.ACT
  var PREFIX = S.PREFIX

  var McComponent = null
  try { McComponent = Java.loadClass('net.minecraft.network.chat.Component') } catch (e0) { McComponent = null }
  var DC = null
  try { DC = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e1) { DC = null }

  // ── 세션 (플레이어 uuid → { token, slot, sig, at }) ────────────
  var sessions = {}
  var tokenSeq = 0

  function nowMs() { return Date.now() }

  function uuidOf(p) {
    try { return String(p.uuid) } catch (e) {}
    try { return String(p.getUUID()) } catch (e2) {}
    return ''
  }

  function tell(p, text) {
    try { p.tell(Text.of(String(text))); return } catch (e) {}
    try { p.sendSystemMessage(McComponent.literal(String(text))) } catch (e2) {}
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  // ── 손에 든 아이템 읽기 ─────────────────────────────────────────
  function mainHandOf(p) {
    var st = null
    try { st = p.mainHandItem } catch (e) {}
    if (!st) { try { st = p.getMainHandItem() } catch (e2) {} }
    return st
  }

  function isEmptyStack(st) {
    if (!st) return true
    try { if (st.isEmpty()) return true } catch (e) {}
    var id = ''
    try { id = String(st.id) } catch (e2) {}
    if (!id || id === 'minecraft:air' || id === 'air') return true
    try { if (Number(st.count) <= 0) return true } catch (e3) {}
    return false
  }

  function itemIdOf(st) {
    try { var s = String(st.id); if (s) return s } catch (e) {}
    return ''
  }

  function countOf(st) {
    try { var n = Math.floor(Number(st.count)); if (!isNaN(n)) return n } catch (e) {}
    return 1
  }

  function compsText(st) {
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e0) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s) { try { s = String(st.getComponents()) } catch (e2) { s = '' } }
    return s
  }

  function slotOf(p) {
    try { return Math.floor(Number(p.inventory.selected)) } catch (e) {}
    try { return Math.floor(Number(p.getInventory().selected)) } catch (e2) {}
    return -1
  }

  function hasCustomOf(st) {
    if (!DC || !DC.CUSTOM_NAME) return false
    try { return !!st.has(DC.CUSTOM_NAME) } catch (e) {}
    try { return st.get(DC.CUSTOM_NAME) !== null && st.get(DC.CUSTOM_NAME) !== undefined } catch (e2) {}
    return false
  }

  function currentNameOf(st) {
    try { return String(st.getHoverName().getString()) } catch (e) {}
    return itemIdOf(st)
  }

  // 원래 이름 — CUSTOM_NAME 만 뺀 복사본에서 읽는다 (ITEM_NAME · 모드 번역 이름은 유지)
  function baseNameOf(st) {
    var copy = null
    try { copy = st.copy() } catch (e) { copy = null }
    if (copy && DC && DC.CUSTOM_NAME) { try { copy.remove(DC.CUSTOM_NAME) } catch (e2) {} }
    var src = copy || st
    try { return String(src.getHoverName().getString()) } catch (e3) {}
    return itemIdOf(st)
  }

  // "손에 든 아이템이 그대로인가" 서명 — CUSTOM_NAME 만 뺀 나머지 컴포넌트 전부
  function signatureOf(st) {
    var copy = null
    try { copy = st.copy() } catch (e) { copy = null }
    var src = copy || st
    if (copy && DC && DC.CUSTOM_NAME) { try { copy.remove(DC.CUSTOM_NAME) } catch (e2) {} }
    return itemIdOf(st) + '|' + countOf(st) + '|' + compsText(src)
  }

  function syncInv(p) {
    try { p.inventory.setChanged() } catch (e) {}
    try { p.containerMenu.broadcastChanges() } catch (e1) {}
    try { p.inventoryMenu.broadcastChanges() } catch (e2) {}
  }

  // ── 패킷 보내기 ────────────────────────────────────────────────
  function sendOpen(p, payload) {
    try { p.sendData(S.PACKET_OPEN, payload); return true } catch (e) {
      console.error(logTag + '열기 패킷 실패: ' + e)
      return false
    }
  }

  function sendResult(p, ok, msg, act) {
    try {
      p.sendData(S.PACKET_RESULT, { ok: ok ? '1' : '0', msg: S.esc(msg || ''), act: String(act || '') })
    } catch (e) { console.error(logTag + '결과 패킷 실패: ' + e) }
  }

  function newToken() {
    tokenSeq++
    return String(nowMs().toString(36)) + '-' + tokenSeq + '-' + Math.floor(Math.random() * 2176782336).toString(36)
  }

  // ── 이름 적용 ──────────────────────────────────────────────────
  // 반환: { ok, changed, msg }
  function applyNameTo(st, cleaned) {
    if (!cleaned) return { ok: false, changed: false, msg: '이름을 입력해 주세요.' }
    if (!DC || !DC.CUSTOM_NAME || !McComponent) {
      return { ok: false, changed: false, msg: '이 서버에서 아이템 이름 컴포넌트를 쓸 수 없습니다.' }
    }
    var base = baseNameOf(st)
    var hasC = hasCustomOf(st)
    var cur = currentNameOf(st)

    // 원래 이름과 같게 입력 → 커스텀 이름을 벗긴다 (바닐라 모루와 같은 결과)
    if (cleaned === base) {
      if (hasC) {
        try { st.remove(DC.CUSTOM_NAME) } catch (e1) { return { ok: false, changed: false, msg: '이름을 되돌리지 못했습니다.' } }
        return { ok: true, changed: true, msg: '이름을 원래 이름 「' + base + '」으로 되돌렸습니다.' }
      }
      return { ok: true, changed: false, msg: '이미 원래 이름입니다.' }
    }

    if (hasC && cleaned === cur) return { ok: true, changed: false, msg: '이름이 그대로입니다.' }

    try {
      var comp = McComponent.literal(cleaned)
      st.set(DC.CUSTOM_NAME, comp)
    } catch (e2) {
      console.error(logTag + 'CUSTOM_NAME 설정 실패: ' + e2)
      return { ok: false, changed: false, msg: '이름을 바꾸지 못했습니다.' }
    }
    var after = currentNameOf(st)
    if (after !== cleaned) {
      console.error(logTag + 'CUSTOM_NAME 확인 실패: 기대=' + cleaned + ' 실제=' + after)
      return { ok: false, changed: false, msg: '이름을 바꾸지 못했습니다.' }
    }
    return { ok: true, changed: true, msg: '아이템 이름을 「' + cleaned + '」으로 바꿨습니다.' }
  }

  // ── 창 열기 ────────────────────────────────────────────────────
  function openFor(p) {
    var st = mainHandOf(p)
    if (isEmptyStack(st)) { tell(p, PREFIX + '손에 아이템을 들고 사용해 주세요.'); return false }
    if (!DC || !DC.CUSTOM_NAME || !McComponent) {
      tell(p, PREFIX + '이 서버에서 아이템 이름 컴포넌트를 쓸 수 없습니다.')
      return false
    }
    var u = uuidOf(p)
    if (!u) return false
    var token = newToken()
    var hasC = hasCustomOf(st)
    sessions[u] = { token: token, slot: slotOf(p), sig: signatureOf(st), at: nowMs() }
    var sent = sendOpen(p, {
      token: S.esc(token),
      itemId: S.esc(itemIdOf(st)),
      count: countOf(st),
      baseName: S.esc(baseNameOf(st)),
      currentName: S.esc(currentNameOf(st)),
      hasCustom: hasC ? '1' : '0',
      maxLen: S.MAX_LEN
    })
    if (!sent) { delete sessions[u]; tell(p, PREFIX + '이름 변경창을 열지 못했습니다.'); return false }
    return true
  }

  // ── /이름변경 <새이름> — 창 없이 바로 적용 ─────────────────────
  function applyDirect(p, raw) {
    var st = mainHandOf(p)
    if (isEmptyStack(st)) { tell(p, PREFIX + '손에 아이템을 들고 사용해 주세요.'); return false }
    var cleaned = S.cleanName(raw)
    if (!cleaned) {
      tell(p, PREFIX + '이름을 입력해 주세요. (색상 코드 § 와 & 는 들어가지 않습니다) /이름변경 만 입력하면 이름 변경창이 열립니다.')
      return false
    }
    var res = applyNameTo(st, cleaned)
    if (!res.ok) { tell(p, PREFIX + res.msg); return false }
    if (res.changed) syncInv(p)
    tell(p, PREFIX + res.msg)
    return true
  }

  // ── 창에서 온 동작 (ir:act) ────────────────────────────────────
  function handleApply(p, msg) {
    var u = uuidOf(p)
    var sess = sessions[u]
    if (!sess) return sendResult(p, false, '이름 변경 시간이 지났습니다. 다시 /이름변경 을 입력해 주세요.', ACT.APPLY)
    if (nowMs() - sess.at > S.SESSION_MS) {
      delete sessions[u]
      return sendResult(p, false, '이름 변경 시간이 지났습니다. 다시 /이름변경 을 입력해 주세요.', ACT.APPLY)
    }
    var token = nbtStr(msg, 'token')
    if (token !== sess.token) {
      return sendResult(p, false, '이름 변경 요청이 올바르지 않습니다. 다시 /이름변경 을 입력해 주세요.', ACT.APPLY)
    }
    var st = mainHandOf(p)
    if (isEmptyStack(st)) {
      delete sessions[u]
      return sendResult(p, false, '손에 든 아이템이 없습니다. 다시 /이름변경 을 입력해 주세요.', ACT.APPLY)
    }
    if (slotOf(p) !== sess.slot || signatureOf(st) !== sess.sig) {
      delete sessions[u]
      return sendResult(p, false, '손에 든 아이템이 바뀌었습니다. 다시 /이름변경 을 입력해 주세요.', ACT.APPLY)
    }
    var cleaned = S.cleanName(nbtStr(msg, 'name'))
    if (!cleaned) return sendResult(p, false, '이름을 입력해 주세요.', ACT.APPLY)
    var res = applyNameTo(st, cleaned)
    if (!res.ok) return sendResult(p, false, res.msg, ACT.APPLY)
    delete sessions[u]
    if (res.changed) syncInv(p)
    tell(p, PREFIX + res.msg)
    sendResult(p, true, res.msg, ACT.APPLY)
  }

  function handleReset(p, msg) {
    var u = uuidOf(p)
    var sess = sessions[u]
    if (!sess) return sendResult(p, false, '이름 변경 시간이 지났습니다. 다시 /이름변경 을 입력해 주세요.', ACT.RESET)
    if (nowMs() - sess.at > S.SESSION_MS) {
      delete sessions[u]
      return sendResult(p, false, '이름 변경 시간이 지났습니다. 다시 /이름변경 을 입력해 주세요.', ACT.RESET)
    }
    var token = nbtStr(msg, 'token')
    if (token !== sess.token) {
      return sendResult(p, false, '이름 변경 요청이 올바르지 않습니다. 다시 /이름변경 을 입력해 주세요.', ACT.RESET)
    }
    var st = mainHandOf(p)
    if (isEmptyStack(st)) {
      delete sessions[u]
      return sendResult(p, false, '손에 든 아이템이 없습니다. 다시 /이름변경 을 입력해 주세요.', ACT.RESET)
    }
    if (slotOf(p) !== sess.slot || signatureOf(st) !== sess.sig) {
      delete sessions[u]
      return sendResult(p, false, '손에 든 아이템이 바뀌었습니다. 다시 /이름변경 을 입력해 주세요.', ACT.RESET)
    }
    delete sessions[u]
    if (!hasCustomOf(st)) {
      tell(p, PREFIX + '이미 원래 이름입니다.')
      return sendResult(p, true, '이미 원래 이름입니다.', ACT.RESET)
    }
    var base = baseNameOf(st)
    if (!DC || !DC.CUSTOM_NAME) return sendResult(p, false, '이 서버에서 아이템 이름 컴포넌트를 쓸 수 없습니다.', ACT.RESET)
    try {
      st.remove(DC.CUSTOM_NAME)
    } catch (e1) {
      console.error(logTag + 'CUSTOM_NAME 제거 실패: ' + e1)
      return sendResult(p, false, '이름을 되돌리지 못했습니다.', ACT.RESET)
    }
    syncInv(p)
    var doneMsg = '이름을 원래 이름 「' + base + '」으로 되돌렸습니다.'
    tell(p, PREFIX + doneMsg)
    sendResult(p, true, doneMsg, ACT.RESET)
  }

  function handleAct(p, msg) {
    var act = nbtStr(msg, 'act')
    var u = uuidOf(p)
    if (!u) return
    if (act === ACT.CLOSE) { delete sessions[u]; return }
    if (act === ACT.APPLY) { handleApply(p, msg); return }
    if (act === ACT.RESET) { handleReset(p, msg); return }
  }

  NetworkEvents.dataReceived(S.PACKET_ACT, event => {
    var p = null
    try { p = event.player } catch (e) { p = null }
    if (!p) return
    try {
      handleAct(p, event.data)
    } catch (e) {
      console.error(logTag + '동작 처리 실패: ' + e)
      sendResult(p, false, '이름을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.', '')
    }
  })

  PlayerEvents.loggedOut(event => {
    try { delete sessions[uuidOf(event.player)] } catch (e) {}
  })

  // ── 명령어 /이름변경 [새이름] ─────────────────────────────────
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    var StringArgumentType = null
    try { StringArgumentType = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType') } catch (eS) { StringArgumentType = null }

    var root = Commands.literal('이름변경')
      .executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { openFor(p) } catch (e) { console.error(logTag + '열기 실패: ' + e) }
        return 1
      })

    if (StringArgumentType) {
      try {
        var argName = StringArgumentType.greedyString()
        root = root.then(Commands.argument('이름', argName).executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          try { applyDirect(p, StringArgumentType.getString(ctx, '이름')) } catch (e) { console.error(logTag + '바로 적용 실패: ' + e) }
          return 1
        }))
      } catch (eArg) {
        console.error(logTag + '명령 인자 등록 실패: ' + eArg)
      }
    }

    event.register(root)
  })

  console.info(logTag + '서버 준비 완료 ( /이름변경 [새이름] · ir:open / ir:act / ir:result )')
})()
