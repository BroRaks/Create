// kubejs/server_scripts/InvSee_Server_v1.js
// ══════════════════════════════════════════════════════════════════════
//  인벤토리 조회·수정 — 서버 (OP 전용)
//  /인벤토리 <플레이어> · /invsee <플레이어>   (인게임 OP만, 콘솔 제외)
//
//  · 온라인: 실제 인벤토리/갑옷/보조손/엔더상자/Curios 를 실시간 수정
//  · 오프라인: playerdata NBT(인벤토리·엔더상자·Curios attachment)를
//    읽어 수정하고 이동할 때마다 파일에 저장
//  · 이동은 서버가 원자적으로 처리(선택→놓기 패킷 1개) — 커서 escrow 없음
//  · 같은 대상은 한 명만 편집(잠금), 오프라인 편집 중 접속하면 온라인으로 전환
//  · 모든 이동·열람은 감사 로그(console)에 남는다
//  필요: startup_scripts/InvSee_Shared_v1.js · client_scripts/InvSee_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
(() => {
  var IS = global.InvSee
  if (!IS) {
    console.error('[인벤토리] startup_scripts/InvSee_Shared_v1.js 가 없습니다. 게임을 재시작하세요.')
    return
  }
  var CH = IS.CH
  var OP_LEVEL = 2

  // ── 기본 도구 ──────────────────────────────────────────────────
  function nowMs() { try { return Number(Date.now()) || 0 } catch (e) { return 0 } }
  function tell(p, s) {
    if (!p) return
    try { p.tell(Text.of(String(s))) } catch (e) { try { p.tell(String(s)) } catch (e2) {} }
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
  function onlinePlayers(server) {
    var list = []
    if (!server) return list
    var src = null
    try { src = server.players } catch (e) { src = null }
    if (!src) { try { src = server.playerList.players } catch (e2) { src = null } }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      }
    } catch (e3) { return [] }
    return list
  }
  function playerByUuid(server, uuid) {
    var want = String(uuid || '')
    var ps = onlinePlayers(server)
    for (var i = 0; i < ps.length; i++) if (uuidOf(ps[i]) === want) return ps[i]
    return null
  }
  function isOp(p) {
    if (!p) return false
    try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(OP_LEVEL)) return true } catch (e) {}
    try { if (typeof p.hasPermission === 'function' && p.hasPermission(OP_LEVEL)) return true } catch (e2) {}
    try {
      var lv = p.permissionLevel
      if (lv !== undefined && lv !== null) return Number(lv) >= OP_LEVEL
    } catch (e3) {}
    try {
      if (typeof p.getPermissionLevel === 'function') {
        return Number(p.getPermissionLevel()) >= OP_LEVEL
      }
    } catch (e4) {}
    return false
  }
  function sourceIsOp(source) {
    if (!source) return false
    try { if (typeof source.hasPermission === 'function') return Boolean(source.hasPermission(OP_LEVEL)) } catch (e) {}
    return false
  }
  function isUuidLike(s) {
    return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(String(s || ''))
  }
  function njLoad(path) { try { return Java.loadClass(path) } catch (e) { return null } }

  var J = { tried: false }
  function java() {
    if (J.tried) return J
    J.tried = true
    J.NbtIo = njLoad('net.minecraft.nbt.NbtIo')
    J.LevelResource = njLoad('net.minecraft.world.level.storage.LevelResource')
    J.NbtAccounter = njLoad('net.minecraft.nbt.NbtAccounter')
    J.CompoundTag = njLoad('net.minecraft.nbt.CompoundTag')
    J.ListTag = njLoad('net.minecraft.nbt.ListTag')
    J.ItemStack = njLoad('net.minecraft.world.item.ItemStack')
    J.UUID = njLoad('java.util.UUID')
    J.Living = njLoad('net.minecraft.world.entity.LivingEntity')
    J.CuriosApi = njLoad('top.theillusivec4.curios.api.CuriosApi')
    return J
  }

  // ── 스택 도구 ──────────────────────────────────────────────────
  function isEmpty(st) {
    if (!st) return true
    try { return Boolean(st.isEmpty()) } catch (e) { return true }
  }
  function stackId(st) {
    if (isEmpty(st)) return ''
    try { return String(st.id) } catch (e) {}
    try { return String(st.getItem().builtInRegistryHolder().key().location()) } catch (e2) {}
    return ''
  }
  function stackCount(st) {
    if (isEmpty(st)) return 0
    try { return Math.floor(Number(st.getCount())) || 0 } catch (e) { return 0 }
  }
  function stackComps(st) {
    if (isEmpty(st)) return ''
    try {
      var v = st.componentString
      if (typeof v === 'function') v = v.call(st)
      return v ? String(v) : ''
    } catch (e) { return '' }
  }
  function stackName(st) {
    if (isEmpty(st)) return ''
    try { return String(st.getHoverName().getString()) } catch (e) { return stackId(st) }
  }
  function copyStack(st, count) {
    if (isEmpty(st)) return null
    var c = null
    try { c = st.copy() } catch (e) { return null }
    if (!c) return null
    if (count !== undefined) {
      try { c.setCount(Math.max(1, Math.floor(count))) } catch (e2) {}
    }
    return c
  }
  function emptyStack() {
    var j = java()
    if (j.ItemStack) { try { return j.ItemStack.EMPTY } catch (e) {} }
    return null
  }
  function sameItem(a, b) {
    if (isEmpty(a) || isEmpty(b)) return false
    var j = java()
    if (j.ItemStack) {
      try { return Boolean(j.ItemStack.isSameItemSameComponents(a, b)) } catch (e) {}
    }
    return stackId(a) === stackId(b) && stackComps(a) === stackComps(b)
  }
  function maxStackOf(st) {
    try {
      var n = Math.floor(Number(st.getMaxStackSize()))
      if (n > 0) return Math.min(n, 999)
    } catch (e) {}
    return 64
  }
  function gradeEnhOf(comps) {
    var s = String(comps || '')
    var g = ''
    var enh = 0
    var mg = s.match(/fsys_grade\s*:\s*"([^"]+)"/)
    if (mg) g = mg[1]
    var me = s.match(/fsys_enh\s*:\s*(-?\d+)/)
    if (me) enh = parseInt(me[1], 10) || 0
    return { grade: g, enh: enh }
  }
  function visualComps(comps) {
    try {
      if (global.Mail && typeof global.Mail.visualComps === 'function') {
        return String(global.Mail.visualComps(comps) || '')
      }
    } catch (e) {}
    var s = String(comps || '')
    return s.length > 4000 ? '' : s
  }
  // 상태 패킷용 레코드 [section, slot, id, count, comps, name, grade, enh]
  function recOf(section, slot, st) {
    if (isEmpty(st)) return null
    var comps = stackComps(st)
    var ge = gradeEnhOf(comps)
    return IS.packRec([section, slot, stackId(st), stackCount(st),
      visualComps(comps), stackName(st), ge.grade, ge.enh])
  }

  // ── Curios (온라인) ────────────────────────────────────────────
  function curioHandler(p) {
    var j = java()
    if (!j.CuriosApi || !p) return null
    var opt = null
    try { opt = j.CuriosApi.getCuriosInventory(p) } catch (e) { return null }
    if (!opt) return null
    var h = null
    try { h = opt.orElse(null) } catch (e2) { h = null }
    if (!h) { try { h = opt.resolve().orElse(null) } catch (e3) { h = null } }
    return h || null
  }
  function curioStacksOf(handler, type) {
    if (!handler) return null
    var opt = null
    try { opt = handler.getStacksHandler(String(type)) } catch (e) { return null }
    if (!opt) return null
    var h = null
    try { h = opt.orElse(null) } catch (e2) { h = null }
    if (!h) return null
    try { return h.getStacks() } catch (e3) { return null }
  }
  // 전체 Curios 칸 종류 [{type, size}] — 온라인은 핸들러, 아니면 API 목록
  function curioTypesOnline(p) {
    var out = []
    var handler = curioHandler(p)
    if (handler) {
      try {
        var map = handler.getCurios()
        var it = map.keySet().iterator()
        while (it.hasNext()) {
          var type = String(it.next())
          var stacks = curioStacksOf(handler, type)
          var size = 1
          if (stacks) { try { size = Math.max(1, Math.floor(Number(stacks.getSlots())) || 1) } catch (e) {} }
          out.push({ type: type, size: size })
        }
      } catch (e2) {}
    }
    return out
  }
  function curioTypesAll() {
    var out = []
    var j = java()
    if (j.CuriosApi) {
      try {
        var slots = j.CuriosApi.getSlots()
        var it = slots.keySet().iterator()
        while (it.hasNext()) {
          var type = String(it.next())
          var size = 1
          try {
            var st = slots.get(type)
            if (st && typeof st.getSize === 'function') size = Math.max(1, Math.floor(Number(st.getSize())) || 1)
          } catch (e) {}
          out.push({ type: type, size: size })
        }
      } catch (e2) {}
    }
    return out
  }
  // 오프라인/범용 장착 가능 여부 — 아이템이 낄 수 있는 칸 목록으로 판단
  function curioFitsOffline(stack, type, level) {
    var j = java()
    if (!j.CuriosApi || isEmpty(stack)) return false
    try {
      var m = j.CuriosApi.getItemStackSlots(stack, level)
      var it = m.keySet().iterator()
      while (it.hasNext()) if (String(it.next()) === String(type)) return true
    } catch (e) {}
    return false
  }

  // ── 오프라인 playerdata ────────────────────────────────────────
  function playerDataPath(server, uuid) {
    var j = java()
    if (!j.LevelResource) return null
    try {
      var dir = server.getWorldPath(j.LevelResource.PLAYER_DATA_DIR)
      return dir['resolve(java.lang.String)'](String(uuid) + '.dat')
    } catch (e) { return null }
  }
  function readPlayerData(server, uuid) {
    var j = java()
    if (!j.NbtIo || !j.NbtAccounter) return null
    var path = playerDataPath(server, uuid)
    if (!path) return null
    try {
      return j.NbtIo.readCompressed(path, j.NbtAccounter.unlimitedHeap())
    } catch (e) { return null }
  }
  function parseStackTag(server, compound) {
    var j = java()
    if (!j.ItemStack || !compound) return null
    try {
      var opt = j.ItemStack.parse(server.registryAccess(), compound)
      var st = opt ? opt.orElse(null) : null
      return isEmpty(st) ? null : st
    } catch (e) { return null }
  }
  function stackToTag(server, st, slot) {
    if (isEmpty(st)) return null
    try {
      var tag = st.save(server.registryAccess())
      if (!tag) return null
      // save() 결과는 CompoundTag — Slot 을 붙인다 (오프핸드 -106 등 음수 포함)
      try { tag.putByte('Slot', Math.floor(slot)) } catch (e) { return null }
      return tag
    } catch (e2) { return null }
  }

  // 오프라인 세션 데이터: root 원본 + 슬롯 맵. 모르는 슬롯/항목은 raw 로 보존.
  function loadOffline(server, uuid) {
    var root = readPlayerData(server, uuid)
    if (!root) return null
    var data = {
      root: root,
      main: {}, armor: {}, off: null, ender: {}, curios: {},
      rawInv: [], rawEnder: []
    }
    var i, c, slot, st
    try {
      var inv = root.getList('Inventory', 10)
      for (i = 0; i < inv.size(); i++) {
        c = inv.getCompound(i)
        slot = Math.floor(Number(c.getByte('Slot')))
        st = parseStackTag(server, c)
        if (!st) { data.rawInv.push(c); continue }
        if (slot >= 0 && slot <= 35 && !data.main[slot]) data.main[slot] = st
        else if (slot >= 100 && slot <= 103 && !data.armor[slot]) data.armor[slot] = st
        else if (slot === -106 && !data.off) data.off = st
        else data.rawInv.push(c)
      }
    } catch (e) {}
    try {
      var ender = root.getList('EnderItems', 10)
      for (i = 0; i < ender.size(); i++) {
        c = ender.getCompound(i)
        slot = Math.floor(Number(c.getByte('Slot')))
        st = parseStackTag(server, c)
        if (!st || slot < 0 || slot > 26 || data.ender[slot]) { data.rawEnder.push(c); continue }
        data.ender[slot] = st
      }
    } catch (e2) {}
    try {
      var attach = root.getCompound('neoforge:attachments')
      var curioInv = attach ? attach.getCompound('curios:inventory') : null
      var curios = curioInv ? curioInv.getList('Curios', 10) : null
      if (curios) {
        for (i = 0; i < curios.size(); i++) {
          var entry = curios.getCompound(i)
          var type = String(entry.getString('Identifier') || '')
          if (!type) continue
          var sh = entry.getCompound('StacksHandler')
          var stacksTag = sh ? sh.getCompound('Stacks') : null
          var size = 1
          var arr = []
          if (stacksTag) {
            try { size = Math.max(1, Math.floor(Number(stacksTag.getInt('Size'))) || 1) } catch (e3) {}
            var items = stacksTag.getList('Items', 10)
            for (var k = 0; k < items.size(); k++) {
              var ic = items.getCompound(k)
              var islot = Math.floor(Number(ic.getByte('Slot')))
              var ist = parseStackTag(server, ic)
              if (ist && islot >= 0) {
                arr[islot] = ist
                if (islot + 1 > size) size = islot + 1
              }
            }
          }
          data.curios[type] = { size: size, stacks: arr }
        }
      }
    } catch (e4) {}
    return data
  }

  // 오프라인 저장 — root 의 다른 필드/모르는 항목은 그대로, 세 목록만 다시 쓴다
  function saveOffline(server, uuid, data) {
    var j = java()
    if (!j.NbtIo || !j.ListTag) return false
    var root = data.root
    var i, tag
    try {
      var inv = new j.ListTag()
      for (i = 0; i < 36; i++) {
        tag = stackToTag(server, data.main[i], i)
        if (tag) inv.add(tag)
      }
      for (i = 100; i <= 103; i++) {
        tag = stackToTag(server, data.armor[i], i)
        if (tag) inv.add(tag)
      }
      tag = stackToTag(server, data.off, -106)
      if (tag) inv.add(tag)
      for (i = 0; i < data.rawInv.length; i++) inv.add(data.rawInv[i])
      root.put('Inventory', inv)

      var ender = new j.ListTag()
      for (i = 0; i < 27; i++) {
        tag = stackToTag(server, data.ender[i], i)
        if (tag) ender.add(tag)
      }
      for (i = 0; i < data.rawEnder.length; i++) ender.add(data.rawEnder[i])
      root.put('EnderItems', ender)

      // Curios: 기존 entry 의 다른 키(Cosmetics/Render 등)는 보존하고 Stacks 만 교체
      var attach = root.getCompound('neoforge:attachments')
      if (!attach) attach = new j.CompoundTag()
      var curioInv = attach.getCompound('curios:inventory')
      if (!curioInv) curioInv = new j.CompoundTag()
      var oldList = curioInv.getList('Curios', 10)
      var byType = {}
      if (oldList) {
        for (i = 0; i < oldList.size(); i++) {
          var e0 = oldList.getCompound(i)
          byType[String(e0.getString('Identifier') || '')] = e0
        }
      }
      var newList = new j.ListTag()
      var seen = {}
      var writeCurioEntry = function (type) {
        if (seen[type]) return
        var rec = data.curios[type]
        var entry = byType[type]
        if (!entry) {
          if (!rec) return
          var has = false
          for (var q = 0; q < rec.stacks.length; q++) if (!isEmpty(rec.stacks[q])) has = true
          if (!has) return
          entry = new j.CompoundTag()
          entry.putString('Identifier', type)
        }
        seen[type] = 1
        if (rec) {
          var sh = entry.getCompound('StacksHandler')
          if (!sh) sh = new j.CompoundTag()
          var stacksTag = sh.getCompound('Stacks')
          if (!stacksTag) stacksTag = new j.CompoundTag()
          stacksTag.putInt('Size', Math.max(1, rec.size))
          var items = new j.ListTag()
          for (var k = 0; k < rec.stacks.length; k++) {
            var t = stackToTag(server, rec.stacks[k], k)
            if (t) items.add(t)
          }
          stacksTag.put('Items', items)
          sh.put('Stacks', stacksTag)
          entry.put('StacksHandler', sh)
        }
        newList.add(entry)
      }
      if (oldList) {
        for (i = 0; i < oldList.size(); i++) {
          writeCurioEntry(String(oldList.getCompound(i).getString('Identifier') || ''))
        }
      }
      for (var type2 in data.curios) if (!seen[type2]) writeCurioEntry(type2)
      curioInv.put('Curios', newList)
      attach.put('curios:inventory', curioInv)
      root.put('neoforge:attachments', attach)

      var path = playerDataPath(server, uuid)
      if (!path) return false
      // 임시 파일에 다 쓰고 교체 — 쓰는 중 죽어도 원본 playerdata 가 깨지지 않는다.
      // (java.nio.file.Files 는 KubeJS 클래스 필터에 막혀 있어 renameTo 를 쓴다)
      var tmp = path['resolveSibling(java.lang.String)'](String(uuid) + '.dat.invsee-tmp')
      var bak = path['resolveSibling(java.lang.String)'](String(uuid) + '.dat.invsee-bak')
      j.NbtIo.writeCompressed(root, tmp)
      var destFile = path.toFile()
      var tmpFile = tmp.toFile()
      var bakFile = bak.toFile()
      var moved = false
      try { moved = Boolean(tmpFile.renameTo(destFile)) } catch (eMove) { moved = false }
      if (!moved && destFile.exists()) {
        // Windows 에서는 대상이 있으면 rename 이 실패한다 — 원본을 백업으로 밀고 교체
        try { if (bakFile.exists()) bakFile.delete() } catch (eBak) {}
        var backed = false
        try { backed = Boolean(destFile.renameTo(bakFile)) } catch (eBak2) { backed = false }
        if (backed) {
          try { moved = Boolean(tmpFile.renameTo(destFile)) } catch (eMove2) { moved = false }
          if (moved) { try { bakFile.delete() } catch (eDel) {} }
          else { try { bakFile.renameTo(destFile) } catch (eRestore) {} }
        }
      }
      if (!moved) {
        // 교체가 안 되면 직접 쓰기 (기존 동작) 후 임시 파일 정리
        j.NbtIo.writeCompressed(root, path)
        try { tmpFile.delete() } catch (eDel2) {}
      }
      return true
    } catch (e) {
      console.error('[인벤토리] 오프라인 저장 실패 (' + uuid + '): ' + e)
      return false
    }
  }

  // ── 세션/잠금 ──────────────────────────────────────────────────
  var sessions = {}   // viewerUuid -> session
  var locks = {}      // targetUuid -> viewerUuid

  function releaseSession(viewerUuid) {
    var s = sessions[viewerUuid]
    if (s && locks[s.targetUuid] === viewerUuid) delete locks[s.targetUuid]
    delete sessions[viewerUuid]
  }

  // ── 알려진 플레이어 (탭 완성·프로필 닉네임 조회용) ─────────────
  // 프로필 시스템 저장값 재사용: server.persistentData
  //   profile_known:      uuid|username|title|nick|... (접속 기록)
  //   profile_nick_owner: 소문자닉네임|uuid
  function readServerList(server, key) {
    var out = []
    try {
      var nbt = server.persistentData
      if (!nbt || !nbt.contains(key)) return out
      var raw = nbt.getList(key, 8)
      for (var i = 0; i < raw.size(); i++) out.push(String(raw.getString(i)))
    } catch (e) {}
    return out
  }
  function profileNickOf(p) {
    try {
      var s = String(p.persistentData.getString('profile_nick') || '')
      if (s) return s
    } catch (e) {}
    return playerName(p)
  }
  // [{uuid, username, nick, online}] — 온라인이 먼저, 중복 uuid 제거
  function knownPlayers(server) {
    var out = []
    var seen = {}
    function add(uuid, username, nick, online) {
      if (!uuid || seen[uuid]) return
      seen[uuid] = true
      out.push({ uuid: uuid, username: username || '', nick: nick || username || '', online: !!online })
    }
    var ps = onlinePlayers(server)
    for (var i = 0; i < ps.length; i++) add(uuidOf(ps[i]), playerName(ps[i]), profileNickOf(ps[i]), true)
    var known = readServerList(server, 'profile_known')
    for (var k = 0; k < known.length; k++) {
      var a = known[k].split('|')
      if (a.length >= 2 && isUuidLike(a[0])) add(a[0], a[1], a[3] || a[1], false)
    }
    return out
  }
  function nickOwnerUuid(server, wantLower) {
    var list = readServerList(server, 'profile_nick_owner')
    for (var i = 0; i < list.length; i++) {
      var j = list[i].lastIndexOf('|')
      if (j > 0 && list[i].substring(0, j) === wantLower) return list[i].substring(j + 1)
    }
    return null
  }

  // 대상 해결: 온라인(아이디/프로필 닉네임) → 접속 기록(아이디/닉네임)
  //            → 닉네임 소유자 기록 → 프로필 캐시(usercache) → UUID 직접
  function resolveTarget(server, wantRaw) {
    var want = IS.trimStr(wantRaw)
    if (!want) return null
    var wantLower = want.toLowerCase()
    var ps = onlinePlayers(server)
    var i
    for (i = 0; i < ps.length; i++) {
      if (playerName(ps[i]).toLowerCase() === wantLower || uuidOf(ps[i]) === want ||
          profileNickOf(ps[i]).toLowerCase() === wantLower) {
        return { uuid: uuidOf(ps[i]), name: playerName(ps[i]), online: true }
      }
    }
    var known = knownPlayers(server)
    for (i = 0; i < known.length; i++) {
      if (known[i].username.toLowerCase() === wantLower ||
          known[i].nick.toLowerCase() === wantLower || known[i].uuid === want) {
        return { uuid: known[i].uuid, name: known[i].username || known[i].nick, online: false }
      }
    }
    var ownerUuid = nickOwnerUuid(server, wantLower)
    if (ownerUuid && isUuidLike(ownerUuid)) {
      var ownerName = want
      for (i = 0; i < known.length; i++) if (known[i].uuid === ownerUuid) ownerName = known[i].username
      var op2 = playerByUuid(server, ownerUuid)
      if (op2) return { uuid: ownerUuid, name: playerName(op2), online: true }
      return { uuid: ownerUuid, name: ownerName, online: false }
    }
    var j = java()
    try {
      var pc = server.getProfileCache()
      if (pc) {
        var opt = null
        if (isUuidLike(want) && j.UUID) {
          try { opt = pc['get(java.util.UUID)'](j.UUID.fromString(want)) } catch (e) { opt = null }
        }
        if (!isUuidLike(want) && (!opt || (typeof opt.isPresent === 'function' && !opt.isPresent()))) {
          // get(String) 오버로드 명시 — 그냥 get('이름')은 UUID 오버로드로 가서 터진다(실측)
          // UUID 문자열을 이름으로 조회하면 엉뚱한 오프라인 프로필이 생기므로 제외한다.
          try { opt = pc['get(java.lang.String)'](want) } catch (e2) { opt = null }
        }
        var profile = opt ? opt.orElse(null) : null
        if (profile) {
          return {
            uuid: String(profile.getId()),
            name: String(profile.getName()),
            online: false
          }
        }
      }
    } catch (e3) {}
    if (isUuidLike(want)) return { uuid: want, name: want.substring(0, 8), online: false }
    return null
  }

  // 온라인↔오프라인 전환 감지. 오프라인 편집 중 접속하면 온라인으로 바꾼다
  // (파일에 이미 저장한 변경은 접속 시 로드됐고, 안 저장한 사본은 버린다).
  function ensureMode(server, session) {
    var p = playerByUuid(server, session.targetUuid)
    if (p) {
      if (!session.online) {
        session.online = true
        session.offline = null
        session.note = '대상이 접속해서 온라인 인벤토리로 전환했습니다.'
        console.info('[인벤토리] ' + session.viewerName + ' → ' + session.targetName +
          ' 오프라인 편집 중 접속, 온라인으로 전환')
      }
      session.targetName = playerName(p)
      return p
    }
    if (session.online) {
      var data = loadOffline(server, session.targetUuid)
      if (data) {
        session.online = false
        session.offline = data
        session.note = '대상이 나갔습니다. 오프라인 데이터로 계속 편집합니다.'
      } else {
        session.note = '대상 데이터를 찾지 못했습니다.'
      }
    }
    return null
  }

  // ── 슬롯 참조 ──────────────────────────────────────────────────
  // ref: main:N(0-35) armor:N(0머리..3발) off:0 ender:N(0-26) me:N(0-35) curio:타입:N
  function parseRef(raw) {
    var parts = String(raw || '').split(':')
    if (parts.length < 2) return null
    var section = parts[0]
    if (section === 'curio') {
      if (parts.length < 3) return null
      var idx = Math.floor(Number(parts[2]))
      if (!parts[1] || !(idx >= 0 && idx <= 63)) return null
      return { section: 'curio', type: String(parts[1]).toLowerCase(), slot: idx, raw: String(raw) }
    }
    var slot = Math.floor(Number(parts[1]))
    var ranges = { main: 35, me: 35, armor: 3, off: 0, ender: 26 }
    if (ranges[section] === undefined || !(slot >= 0 && slot <= ranges[section])) return null
    return { section: section, slot: slot, raw: String(raw) }
  }
  function refLabel(ref) {
    if (!ref) return '?'
    if (ref.section === 'main') return '인벤토리 ' + (ref.slot + 1) + '번 칸'
    if (ref.section === 'me') return '내 인벤토리 ' + (ref.slot + 1) + '번 칸'
    if (ref.section === 'armor') return ['머리', '가슴', '다리', '발'][ref.slot] + ' 갑옷 칸'
    if (ref.section === 'off') return '보조손'
    if (ref.section === 'ender') return '엔더상자 ' + (ref.slot + 1) + '번 칸'
    if (ref.section === 'curio') return IS.curioLabel(ref.type) + ' 칸'
    return ref.raw
  }

  function invOf(p) {
    try { return p.inventory } catch (e) {}
    try { return p.getInventory() } catch (e2) {}
    return null
  }
  function listGet(list, i) {
    if (!list) return null
    try { return list.get(i) } catch (e) { return null }
  }
  function listSet(list, i, st) {
    if (!list) return false
    try { list.set(i, st || emptyStack()); return true } catch (e) { return false }
  }

  function getRef(server, session, viewer, ref) {
    var target = session.online ? playerByUuid(server, session.targetUuid) : null
    var data = session.offline
    var inv, ec, handler, stacks
    switch (ref.section) {
      case 'me':
        inv = invOf(viewer)
        return inv ? listGet(inv.items, ref.slot) : null
      case 'main':
        if (target) { inv = invOf(target); return inv ? listGet(inv.items, ref.slot) : null }
        return data ? (data.main[ref.slot] || null) : null
      case 'armor':
        if (target) { inv = invOf(target); return inv ? listGet(inv.armor, 3 - ref.slot) : null }
        return data ? (data.armor[103 - ref.slot] || null) : null
      case 'off':
        if (target) { inv = invOf(target); return inv ? listGet(inv.offhand, 0) : null }
        return data ? (data.off || null) : null
      case 'ender':
        if (target) {
          try { ec = target.getEnderChestInventory() } catch (e) { ec = null }
          if (!ec) { try { ec = target.enderChestInventory } catch (e2) { ec = null } }
          if (!ec) return null
          try { return ec.getItem(ref.slot) } catch (e3) { return null }
        }
        return data ? (data.ender[ref.slot] || null) : null
      case 'curio':
        if (target) {
          handler = curioHandler(target)
          stacks = curioStacksOf(handler, ref.type)
          if (!stacks) return null
          try { return stacks.getStackInSlot(ref.slot) } catch (e4) { return null }
        }
        if (data && data.curios[ref.type]) return data.curios[ref.type].stacks[ref.slot] || null
        return null
    }
    return null
  }

  function setRef(server, session, viewer, ref, st) {
    var target = session.online ? playerByUuid(server, session.targetUuid) : null
    var data = session.offline
    var value = isEmpty(st) ? null : st
    var inv, ec, handler
    var ok = false
    switch (ref.section) {
      case 'me':
        inv = invOf(viewer)
        ok = inv ? listSet(inv.items, ref.slot, value) : false
        break
      case 'main':
        if (target) { inv = invOf(target); ok = inv ? listSet(inv.items, ref.slot, value) : false }
        else if (data) { if (value) data.main[ref.slot] = value; else delete data.main[ref.slot]; ok = true }
        break
      case 'armor':
        if (target) { inv = invOf(target); ok = inv ? listSet(inv.armor, 3 - ref.slot, value) : false }
        else if (data) {
          if (value) data.armor[103 - ref.slot] = value; else delete data.armor[103 - ref.slot]
          ok = true
        }
        break
      case 'off':
        if (target) { inv = invOf(target); ok = inv ? listSet(inv.offhand, 0, value) : false }
        else if (data) { data.off = value; ok = true }
        break
      case 'ender':
        if (target) {
          try { ec = target.getEnderChestInventory() } catch (e) { ec = null }
          if (!ec) { try { ec = target.enderChestInventory } catch (e2) { ec = null } }
          if (ec) { try { ec.setItem(ref.slot, value || emptyStack()); ok = true } catch (e3) { ok = false } }
        } else if (data) {
          if (value) data.ender[ref.slot] = value; else delete data.ender[ref.slot]
          ok = true
        }
        break
      case 'curio':
        if (target) {
          handler = curioHandler(target)
          if (handler) {
            try {
              handler.setEquippedCurio(ref.type, ref.slot, value || emptyStack())
              ok = true
            } catch (e4) { ok = false }
          }
        } else if (data) {
          if (!data.curios[ref.type]) data.curios[ref.type] = { size: ref.slot + 1, stacks: [] }
          if (ref.slot + 1 > data.curios[ref.type].size) data.curios[ref.type].size = ref.slot + 1
          data.curios[ref.type].stacks[ref.slot] = value
          ok = true
        }
        break
    }
    if (!ok) return false
    // 실제로 들어갔는지 확인 (Curios 저주 등으로 거부될 수 있다)
    var now = getRef(server, session, viewer, ref)
    if (!value) return isEmpty(now)
    return !isEmpty(now) && stackId(now) === stackId(value) && stackCount(now) === stackCount(value)
  }

  function equipmentSlotOf(stack) {
    // 1.21.1: LivingEntity.getEquipmentSlotForItem 은 공개 메서드가 아니다(실측).
    // ArmorItem.getEquipmentSlot / equippable 컴포넌트 순으로 확인한다.
    try {
      var item = stack.getItem()
      if (item && typeof item.getEquipmentSlot === 'function') {
        var v = item.getEquipmentSlot()
        if (v) return String(v)
      }
    } catch (e) {}
    try {
      var dc = njLoad('net.minecraft.core.component.DataComponents')
      if (dc && dc.EQUIPPABLE) {
        var eq = stack.get(dc.EQUIPPABLE)
        if (eq) {
          var slot = (typeof eq.slot === 'function') ? eq.slot() : eq.slot
          if (slot) return String(slot)
        }
      }
    } catch (e2) {}
    try {
      var v2 = stack.getEquipmentSlot()
      if (v2) return String(v2)
    } catch (e3) {}
    return ''
  }
  function destLimit(ref) {
    if (ref.section === 'armor' || ref.section === 'curio') return 1
    return 999
  }
  function validateDest(server, session, viewer, ref, stack) {
    if (isEmpty(stack)) return { ok: true }
    if (ref.section === 'armor') {
      var slotName = equipmentSlotOf(stack)
      var want = ['HEAD', 'CHEST', 'LEGS', 'FEET'][ref.slot]
      if (slotName !== want) {
        return { ok: false, why: stackName(stack) + '은(는) ' + refLabel(ref) + '에 낄 수 없습니다.' }
      }
      return { ok: true }
    }
    if (ref.section === 'curio') {
      var target = session.online ? playerByUuid(server, session.targetUuid) : null
      if (target) {
        var stacks = curioStacksOf(curioHandler(target), ref.type)
        if (!stacks) return { ok: false, why: IS.curioLabel(ref.type) + ' 칸이 없습니다.' }
        var fits = false
        try { fits = Boolean(stacks.isItemValid(ref.slot, stack)) } catch (e2) { fits = false }
        if (!fits) return { ok: false, why: stackName(stack) + '은(는) ' + IS.curioLabel(ref.type) + ' 칸에 낄 수 없습니다.' }
        return { ok: true }
      }
      // 화면에 없는 칸 번호(조작 패킷)로 칸 수를 늘리지 못하게 막는다
      var sizeLimit = 0
      if (session.offline && session.offline.curios[ref.type]) {
        sizeLimit = session.offline.curios[ref.type].size
      } else {
        var allTypes = curioTypesAll()
        for (var ti = 0; ti < allTypes.length; ti++) {
          if (allTypes[ti].type === ref.type) sizeLimit = allTypes[ti].size
        }
      }
      if (!(sizeLimit > 0) || ref.slot >= sizeLimit) {
        return { ok: false, why: IS.curioLabel(ref.type) + ' 칸이 없습니다.' }
      }
      var level = null
      try { level = viewer.level() } catch (e3) { try { level = viewer.level } catch (e4) { level = null } }
      if (!curioFitsOffline(stack, ref.type, level)) {
        return { ok: false, why: stackName(stack) + '은(는) ' + IS.curioLabel(ref.type) + ' 칸에 낄 수 없습니다.' }
      }
      return { ok: true }
    }
    return { ok: true }
  }

  function touchInventories(server, session, viewer) {
    var ps = [viewer]
    var target = session.online ? playerByUuid(server, session.targetUuid) : null
    if (target && target !== viewer) ps.push(target)
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i]
      try { var inv = invOf(p); if (inv) inv.setChanged() } catch (e) {}
      try { if (p.inventoryMenu) p.inventoryMenu.broadcastChanges() } catch (e2) {}
      try { if (p.containerMenu) p.containerMenu.broadcastChanges() } catch (e3) {}
    }
  }

  // ── 이동 (원자적) ──────────────────────────────────────────────
  function doMove(server, session, viewer, fromRef, toRef, amountRaw, expectId, expectCount) {
    if (fromRef.raw === toRef.raw) return { ok: false, why: '같은 칸입니다.' }
    // 자기 인벤토리를 열면 main:N 과 me:N 이 같은 실제 칸 — 합치기로 복제되지 않게 막는다
    if (session.targetUuid === session.viewerUuid &&
        ((fromRef.section === 'main' && toRef.section === 'me') ||
         (fromRef.section === 'me' && toRef.section === 'main')) &&
        fromRef.slot === toRef.slot) {
      return { ok: false, why: '같은 칸입니다.' }
    }
    var a = getRef(server, session, viewer, fromRef)
    var b = getRef(server, session, viewer, toRef)
    if (isEmpty(a)) return { ok: false, why: refLabel(fromRef) + '이(가) 비어 있습니다.', refresh: true }
    if (expectId && (stackId(a) !== String(expectId) || stackCount(a) !== Math.floor(Number(expectCount)))) {
      return { ok: false, why: '내용이 바뀌어서 새로고침했습니다.', refresh: true }
    }
    var aCount = stackCount(a)
    var amount = Math.floor(Number(amountRaw) || 0)
    if (amount === -1) amount = Math.ceil(aCount / 2)
    else if (amount <= 0 || amount > aCount) amount = aCount

    var newA = null
    var newB = null
    var moved = 0
    var movedName = stackName(a)
    var movedId = stackId(a)
    if (isEmpty(b)) {
      var v1 = validateDest(server, session, viewer, toRef, a)
      if (!v1.ok) return { ok: false, why: v1.why }
      moved = Math.min(amount, destLimit(toRef), maxStackOf(a))
      newB = copyStack(a, moved)
      newA = (moved >= aCount) ? null : copyStack(a, aCount - moved)
    } else if (sameItem(a, b)) {
      var space = Math.min(destLimit(toRef), maxStackOf(b)) - stackCount(b)
      if (space <= 0) return { ok: false, why: refLabel(toRef) + '이(가) 가득 찼습니다.' }
      moved = Math.min(amount, space)
      newB = copyStack(b, stackCount(b) + moved)
      newA = (moved >= aCount) ? null : copyStack(a, aCount - moved)
    } else {
      if (amount < aCount) return { ok: false, why: '다른 아이템과는 전체 교체만 됩니다.' }
      var v2 = validateDest(server, session, viewer, toRef, a)
      if (!v2.ok) return { ok: false, why: v2.why }
      var v3 = validateDest(server, session, viewer, fromRef, b)
      if (!v3.ok) return { ok: false, why: v3.why }
      if (aCount > destLimit(toRef) || stackCount(b) > destLimit(fromRef)) {
        return { ok: false, why: '그 칸에는 1개만 넣을 수 있습니다.' }
      }
      moved = aCount
      newA = copyStack(b)
      newB = copyStack(a)
    }
    if (!newB) return { ok: false, why: '아이템을 옮기지 못했습니다.' }

    var snapA = copyStack(a)
    var snapB = copyStack(b)
    function rollback() {
      try { setRef(server, session, viewer, fromRef, snapA) } catch (e) {}
      try { setRef(server, session, viewer, toRef, snapB) } catch (e2) {}
      if (!session.online && session.offline) saveOffline(server, session.targetUuid, session.offline)
      touchInventories(server, session, viewer)
    }
    // 출발 칸 먼저 비우고 확인 → 도착 칸에 넣고 확인. 실패하면 되돌린다(복제/소실 방지).
    if (!setRef(server, session, viewer, fromRef, newA)) {
      rollback()
      return { ok: false, why: refLabel(fromRef) + '에서 꺼내지 못했습니다. (저주 등으로 거부됨)', refresh: true }
    }
    if (!setRef(server, session, viewer, toRef, newB)) {
      rollback()
      return { ok: false, why: refLabel(toRef) + '에 넣지 못했습니다.', refresh: true }
    }
    if (!session.online && session.offline) {
      if (!saveOffline(server, session.targetUuid, session.offline)) {
        rollback()
        return { ok: false, why: '오프라인 데이터 저장에 실패해서 되돌렸습니다.', refresh: true }
      }
    }
    touchInventories(server, session, viewer)
    console.info('[인벤토리] 이동 ' + session.viewerName + ' → ' + session.targetName +
      ' (' + (session.online ? '온라인' : '오프라인') + ') ' + movedName + ' (' + movedId + ') x' + moved +
      ' : ' + refLabel(fromRef) + ' → ' + refLabel(toRef))
    return { ok: true, moved: moved, name: movedName }
  }

  function findQuickDest(server, session, viewer, fromRef, prefer) {
    var a = getRef(server, session, viewer, fromRef)
    if (isEmpty(a)) return null
    var sections = []
    if (fromRef.section === 'me') {
      sections = (prefer === 'ender') ? ['ender', 'main'] : ['main', 'ender']
    } else {
      sections = ['me']
    }
    var sizes = { main: 36, me: 36, ender: 27 }
    var pass, si, i
    // 1차: 같은 아이템 합치기, 2차: 빈 칸
    for (pass = 0; pass < 2; pass++) {
      for (si = 0; si < sections.length; si++) {
        var sec = sections[si]
        // 핫바(0-8)보다 메인(9-35) 먼저
        var order = []
        for (i = 9; i < sizes[sec]; i++) order.push(i)
        for (i = 0; i < Math.min(9, sizes[sec]); i++) order.push(i)
        for (i = 0; i < order.length; i++) {
          var ref = { section: sec, slot: order[i], raw: sec + ':' + order[i] }
          if (session.targetUuid === session.viewerUuid &&
              ((fromRef.section === 'main' && sec === 'me') ||
               (fromRef.section === 'me' && sec === 'main')) &&
              fromRef.slot === order[i]) continue
          var b = getRef(server, session, viewer, ref)
          if (pass === 0) {
            if (!isEmpty(b) && sameItem(a, b) &&
                stackCount(b) < Math.min(destLimit(ref), maxStackOf(b))) return ref
          } else if (isEmpty(b)) return ref
        }
      }
    }
    return null
  }

  // ── 상태 전송 ──────────────────────────────────────────────────
  function curioTypesFor(server, session) {
    var byType = {}
    var list = []
    var i, t
    if (session.online) {
      // 온라인은 실제 핸들러에 있는 칸만 — 없는 칸을 보여 주면 넣을 수 없는 칸이 된다
      var target = playerByUuid(server, session.targetUuid)
      var on = target ? curioTypesOnline(target) : []
      for (i = 0; i < on.length; i++) { byType[on[i].type] = on[i]; list.push(on[i].type) }
    } else {
      var all = curioTypesAll()
      for (i = 0; i < all.length; i++) { byType[all[i].type] = all[i]; list.push(all[i].type) }
      if (session.offline) {
        for (t in session.offline.curios) {
          var rec = session.offline.curios[t]
          if (!byType[t]) list.push(t)
          // 저장된 칸 수가 실제 칸 수 — API 기본값으로 늘려 보여 주지 않는다
          byType[t] = { type: t, size: Math.max(1, rec.size) }
        }
      }
    }
    var sorted = IS.curioSort(list)
    var out = []
    for (i = 0; i < sorted.length; i++) out.push(byType[sorted[i]])
    return out
  }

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

  function sendState(server, session, viewer, msg, msgErr, isOpen) {
    ensureMode(server, session)
    session.rev = (session.rev || 0) + 1
    var lines = []
    var i, rec
    function add(section, slot, st) {
      rec = recOf(section, slot, st)
      if (rec) lines.push(rec)
    }
    for (i = 0; i < 36; i++) add('main', i, getRef(server, session, viewer, { section: 'main', slot: i, raw: 'main:' + i }))
    for (i = 0; i < 4; i++) add('armor', i, getRef(server, session, viewer, { section: 'armor', slot: i, raw: 'armor:' + i }))
    add('off', 0, getRef(server, session, viewer, { section: 'off', slot: 0, raw: 'off:0' }))
    for (i = 0; i < 27; i++) add('ender', i, getRef(server, session, viewer, { section: 'ender', slot: i, raw: 'ender:' + i }))
    for (i = 0; i < 36; i++) add('me', i, getRef(server, session, viewer, { section: 'me', slot: i, raw: 'me:' + i }))
    var types = curioTypesFor(server, session)
    var typeLines = []
    for (i = 0; i < types.length; i++) {
      typeLines.push(IS.packRec([types[i].type, IS.curioLabel(types[i].type), types[i].size]))
      for (var k = 0; k < types[i].size; k++) {
        add('curio:' + types[i].type, k,
          getRef(server, session, viewer, { section: 'curio', type: types[i].type, slot: k, raw: 'curio:' + types[i].type + ':' + k }))
      }
    }
    var note = session.note || ''
    session.note = ''
    var data = {
      targetName: IS.esc(session.targetName),
      online: session.online ? 1 : 0,
      rev: session.rev,
      items: lines.join('\n'),
      curioTypes: typeLines.join('\n'),
      msg: IS.esc(msg || note || ''),
      msgErr: msgErr ? 1 : 0,
      open: isOpen ? 1 : 0
    }
    // 대상+조회자 인벤토리 전체라 무거운 아이템이 많으면 64KB를 넘을 수 있어 조각 전송
    putChunked(data, 'items', data.items)
    putChunked(data, 'curioTypes', data.curioTypes)
    try { viewer.sendData(CH.STATE, data) } catch (e) {
      console.error('[인벤토리] 상태 전송 실패: ' + e)
    }
  }

  function openFor(server, viewer, wantRaw) {
    if (!isOp(viewer)) { tell(viewer, '[인벤토리] 관리자(OP) 전용입니다.'); return }
    var target = resolveTarget(server, wantRaw)
    if (!target) {
      tell(viewer, '[인벤토리] "' + IS.trimStr(wantRaw) + '" 님을 찾지 못했습니다. (접속한 적 있는 플레이어만 조회됩니다)')
      return
    }
    var viewerUuid = uuidOf(viewer)
    var holder = locks[target.uuid]
    if (holder && holder !== viewerUuid && sessions[holder]) {
      tell(viewer, '[인벤토리] ' + target.name + ' 님 인벤토리는 다른 관리자가 편집 중입니다.')
      return
    }
    releaseSession(viewerUuid)
    var session = {
      viewerUuid: viewerUuid,
      viewerName: playerName(viewer),
      targetUuid: target.uuid,
      targetName: target.name,
      online: target.online,
      offline: null,
      rev: 0,
      openedAt: nowMs(),
      lastActAt: nowMs(),
      note: ''
    }
    if (!target.online) {
      session.offline = loadOffline(server, target.uuid)
      if (!session.offline) {
        tell(viewer, '[인벤토리] ' + target.name + ' 님의 저장 데이터(playerdata)를 찾지 못했습니다.')
        return
      }
    }
    sessions[viewerUuid] = session
    locks[target.uuid] = viewerUuid
    console.info('[인벤토리] 열람 ' + session.viewerName + ' → ' + target.name +
      ' (' + (target.online ? '온라인' : '오프라인') + ')')
    sendState(server, session, viewer, '', false, true)
  }

  // ── 명령어 ─────────────────────────────────────────────────────
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    if (!Commands) return
    function strArg(name) {
      // 프로필 닉네임에 공백이 있을 수 있어 greedy 로 받는다 (단일 인자라 문제 없음)
      try { return Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType').greedyString() } catch (e) {}
      try {
        if (event.arguments && event.arguments.STRING) return event.arguments.STRING.create(event)
      } catch (e2) {}
      try { return Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType').word() } catch (e3) { return null }
    }
    // 탭 완성: 온라인 + 오프라인(접속 기록) 아이디와 프로필 닉네임 전부
    function suggestPlayers(ctx, builder) {
      try {
        var server = ctx.source.server
        var remaining = ''
        try { remaining = String(builder.getRemaining() || '').toLowerCase() } catch (e) {}
        var seenName = {}
        var list = knownPlayers(server)
        for (var i = 0; i < list.length; i++) {
          var names = [list[i].username, list[i].nick]
          for (var n = 0; n < names.length; n++) {
            var nm = names[n]
            if (!nm || seenName[nm.toLowerCase()]) continue
            seenName[nm.toLowerCase()] = true
            if (!remaining || nm.toLowerCase().indexOf(remaining) === 0) builder.suggest(nm)
          }
        }
      } catch (e2) {}
      return builder.buildFuture()
    }
    function cmdOpen(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      if (!p) {
        console.info('[인벤토리] 콘솔에서는 열 수 없습니다. 인게임 OP로 실행하세요.')
        return 0
      }
      if (!sourceIsOp(ctx.source) || !isOp(p)) {
        tell(p, '[인벤토리] 관리자(OP) 전용입니다.')
        return 0
      }
      var want = ''
      // getArgument(name) 만으로는 빈 문자열이 온다 — String 클래스를 명시해야 한다
      try { want = String(ctx.getArgument('player', Java.loadClass('java.lang.String')) || '') } catch (e2) { want = '' }
      if (!want) {
        try { want = String(ctx.getArgument('player') || '') } catch (e3) { want = '' }
      }
      if (!want) {
        // 폴백: 입력 문자열에서 명령어 뒤를 직접 자른다
        try {
          var input = String(ctx.input || '')
          var sp = input.indexOf(' ')
          if (sp >= 0) want = input.substring(sp + 1)
        } catch (e4) {}
      }
      want = IS.trimStr(want)
      try { openFor(ctx.source.server, p, want) } catch (err) {
        console.error('[인벤토리] 열기 실패: ' + err)
        tell(p, '[인벤토리] 여는 데 실패했습니다. 서버 로그를 확인해 주세요.')
      }
      return 1
    }
    function rootOf(name) {
      var root = Commands.literal(name)
      try { root = root.requires(function (source) { return source.hasPermission(OP_LEVEL) }) } catch (e) {}
      var arg = strArg('player')
      if (arg) {
        var node = Commands.argument('player', arg)
        try { node = node.suggests(suggestPlayers) } catch (e2) {}
        try { root = root.then(node.executes(cmdOpen)) } catch (e3) {}
      }
      return root
    }
    event.register(rootOf('인벤토리'))
    event.register(rootOf('invsee'))
  })

  // ── 클라이언트 요청 ────────────────────────────────────────────
  function dataStr(d, key) {
    try { return String(d.getString(key) || '') } catch (e) { return '' }
  }
  function dataNum(d, key, defVal) {
    try {
      var n = Number(d.getDouble(key))
      return isFinite(n) ? n : defVal
    } catch (e) { return defVal }
  }

  NetworkEvents.dataReceived(CH.ACT, event => {
    var viewer = event.player
    var server = event.server
    if (!viewer || !server) return
    try {
      if (!isOp(viewer)) return
      var viewerUuid = uuidOf(viewer)
      var session = sessions[viewerUuid]
      var act = dataStr(event.data, 'act')
      if (act === 'close') { releaseSession(viewerUuid); return }
      if (!session) {
        // 세션이 만료됐으면 클라이언트 화면을 닫아 pending 에 갇히지 않게 한다
        try { viewer.sendData(CH.STATE, { closed: 1 }) } catch (e0) {}
        tell(viewer, '[인벤토리] 편집 세션이 만료됐습니다. 다시 열어 주세요.')
        return
      }
      // 잠금이 내 것인지 확인 (다른 관리자가 가져갔으면 중단)
      if (locks[session.targetUuid] !== viewerUuid) {
        releaseSession(viewerUuid)
        try { viewer.sendData(CH.STATE, { closed: 1 }) } catch (e0b) {}
        tell(viewer, '[인벤토리] 편집 잠금이 풀렸습니다. 다시 열어 주세요.')
        return
      }
      var now = nowMs()
      if (act === 'move' || act === 'quick') {
        if (now - (session.lastMoveAt || 0) < 80) {
          // 응답 없이 버리면 클라이언트 pending 이 영원히 풀리지 않는다
          sendState(server, session, viewer, '너무 빠릅니다. 다시 시도해 주세요.', true)
          return
        }
        session.lastMoveAt = now
      }
      session.lastActAt = now
      ensureMode(server, session)
      if (act === 'refresh') { sendState(server, session, viewer, ''); return }
      if (act !== 'move' && act !== 'quick') return

      var fromRef = parseRef(dataStr(event.data, 'from'))
      if (!fromRef) { sendState(server, session, viewer, '칸 정보가 올바르지 않습니다.', true); return }
      var toRef = null
      if (act === 'quick') {
        toRef = findQuickDest(server, session, viewer, fromRef, dataStr(event.data, 'prefer'))
        if (!toRef) { sendState(server, session, viewer, '옮길 빈 칸이 없습니다.', true); return }
      } else {
        toRef = parseRef(dataStr(event.data, 'to'))
        if (!toRef) { sendState(server, session, viewer, '칸 정보가 올바르지 않습니다.', true); return }
      }
      var res = doMove(server, session, viewer, fromRef, toRef,
        dataNum(event.data, 'amount', 0), dataStr(event.data, 'expectId'),
        dataNum(event.data, 'expectCount', 0))
      if (res.ok) {
        sendState(server, session, viewer,
          '아이템 x' + res.moved + ' 옮겼습니다' + (session.online ? '' : ' (오프라인 저장됨)'), false)
      } else {
        sendState(server, session, viewer, res.why || '옮기지 못했습니다.', true)
      }
    } catch (err) {
      console.error('[인벤토리] 요청 처리 실패: ' + err)
      try {
        var s2 = sessions[uuidOf(viewer)]
        if (s2) sendState(server, s2, viewer, '처리 중 오류가 났습니다. 새로고침했습니다.', true)
      } catch (e2) {}
    }
  })

  PlayerEvents.loggedOut(event => {
    try { releaseSession(uuidOf(event.player)) } catch (e) {}
  })

  // 오래 열어 둔 세션 정리 (15분 무활동)
  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % 1200 !== 0) return
    var now = nowMs()
    for (var u in sessions) {
      if (now - (sessions[u].lastActAt || 0) > 15 * 60 * 1000) releaseSession(u)
    }
  })

  IS.srv.openFor = openFor
  // QA 하네스용 (플레이어가 호출할 경로는 없음)
  IS.srv._test = {
    loadOffline: loadOffline, saveOffline: saveOffline, doMove: doMove,
    parseRef: parseRef, getRef: getRef, resolveTarget: resolveTarget,
    curioTypesFor: curioTypesFor, equipmentSlotOf: equipmentSlotOf
  }
  IS.srv.version = IS.VERSION
})()
