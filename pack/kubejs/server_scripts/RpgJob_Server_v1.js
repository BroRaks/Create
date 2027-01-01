// kubejs/server_scripts/RpgJob_Server_v1.js
// ⚔️ RRPG 직업 5종 — 서버 (1단계 · 2026-12-21)
//   필요: kubejs/startup_scripts/RpgJob_Shared_v1.js (직업·장비 정의 + 아이템 등록)
//         kubejs/startup_scripts/RpgLevel_Shared_v1.js (채널 rpg:request 공유)
//         kubejs/startup_scripts/RRPG_World_Shared_v1.js (안전지대 판정 inSafeZone)
//         kubejs/client_scripts/Menu_Client_v1.js (능력치 탭 직업 선택 UI)
//
// ── 1단계 범위 ───────────────────────────────────────────────────
//   · 전사·도적·궁수·법사 4직업 선택/변경 + 전직 8종(수호기사/광전사·암살자/쌍검사·레인저/저격수·원소술사/성직자), Lv.1 전용 장비
//     (무기만 지급 · 투구·갑옷·바지·신발·장신구는 미지급)와 착용 제한.
//     2026-12-23 형락님: "직업선택하면 기본장비 무기만줘" — 기본 장비 중 무기 1종만 지급한다.
//   · 액티브 스킬은 2단계. 마나는 5개 직업 모두가 쓰고, RRPG 안에서만 표시·회복한다.
//   · 직업 효과·패시브·장비 보정은 RRPG 차원에서만 적용된다. 생활 월드에서는
//     모디파이어를 전부 떼고, 장비는 일반 장비 수준(가죽 방어구·낮은 무기 피해)으로만 쓴다.
//   · 직업은 처음 한 번만 고른다 — RRPG 안전지대에서 능력치 탭의 직업 선택(act:'job').
//     이미 직업이 있으면 일반 선택 요청은 거부한다.
//   · 2026-12-24 형락님: "5렙찍어야 직업선택할수있고" — 신규/미선택 유저는 Lv.1~4 동안 직업 선택 불가
//     (액션바·채팅 안내 "Lv.5 달성 시 직업을 선택할 수 있습니다."). Lv.5 달성 순간 1회 안내 + 해금.
//     이미 직업을 고른 기존 유저는 영향 0 (강제 초기화 없음).
//   · 2026-12-24: RRPG 최초 입장 1회 초보자 공용 나무검(kubejs:novice_wooden_sword · 「초보자의 나무검」) 자동 지급.
//     PlayerPersisted 플래그 raks_rrpg_starter_wood_sword_given 으로 중복 지급 100% 방지.
//     이미 직업을 고른 기존 유저 · 이미 나무검을 가진 유저는 지급하지 않는다(플래그만 남김).
//   · 직업 초기화는 능력치 창의 [직업 초기화] 버튼(act:'job_reset')으로만 — 직업 초기화권
//     (kubejs:job_reset_ticket) 1개를 소모하고 직업·스탯·전직·스킬(쿨타임·SP)을 깔끔 정리한다.
//     레벨은 유지되고, 직업이 없으면 능력치 탭에서 처음처럼 다시 고른다. 우클릭 사용 없음.
//   · 전직 초기화는 능력치 창의 [전직 초기화] 버튼(act:'adv_reset')으로만 — 전직 초기화권
//     (kubejs:adv_change_ticket) 1개를 소모하고 전직만 비운다. 기본 직업·레벨·스탯은 유지.
//   · 변경 시 스탯 무료 초기화, 스킬 쿨타임 초기화, Lv.1 기본 무기는 직업마다 처음 전직할 때 한 번만 지급.
//
// ── 패시브 (RRPG에서만) ──────────────────────────────────────────
//   전사: 최대 체력 +4 · 방패(메인/오프핸드) 착용 시 받는 피해 -15%
//   도적: 치명타 10% 피해 +50% (부적 착용 시 +3%) · 스텝/구르기 재충전 +20% (왼쪽 Alt 회피 · RpgCombatMotion_Server 가 소모)
//   궁수: 원거리 감쇠 — 0~12블록 100% · 13~20블록 -2%/블록 · 21블록+ -4%/블록 (최소 50%) · 궁수 활 보너스 +2
//   마나(전 직업 공통): 최대 100+레벨×2 · RRPG에서만 표시·회복(초당 2 · 부적 +50%)
//   법사: 지팡이 착용 시 최대 마나 +20
//   (2026-12-24 도사 제거 — 회복은 법사 성직자 전직의 회복진 스킬로 통합)
//
// ── 저장 (플레이어 persistentData) ───────────────────────────────
//   raks_job / raks_job_change_at(ms, long) / raks_job_mana / raks_job_gear_<직업>
//   · 2026-12-21: 커스텀 RPG 무기 49종(RpgCustomWeapons)도 직업 무기(gearInfoOf)로 판정 —
//     법사 지팡이 마나 +20, 직업 무기 공격력 보정, 궁수 커스텀 활 투사체 보정이 똑같이 적용된다.
//   레벨·스탯은 RpgLevel_Server_v1.js 가 관리하는 키를 읽고, 직업 변경 때만
//   스탯 키(raks_rpg_str/vit/agi/luk)를 0으로 되돌린다.
//
// ── 명령어 (OP) ──────────────────────────────────────────────────
//   /RPG직업 <플레이어> <warrior|rogue|archer|mage|shaman|none>
//     — 직업 강제 설정 (안전지대·쿨타임 무시, 기본 무기는 지급하지 않음)
(() => {
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!J || !R) {
    console.error('[RPG직업] RpgJob_Shared_v1.js / RpgLevel_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG직업]'
  var DIM = J.DIM
  var K_JOB = 'raks_job'
  var K_CHANGE_AT = 'raks_job_change_at'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var K_ADV = J.K_ADV || 'raks_advancement'
  var ADV_UNLOCK_LEVEL = J.ADV_UNLOCK_LEVEL || 20
  var ADV_UNLOCK_HINT = J.ADV_UNLOCK_HINT || 'Lv.20 달성 + 1번째 보스 처치 후 전직 해금'
  var K_SKILL_CD_PREFIX = 'raks_skill_cd_'
  var STAT_KEYS = ['raks_rpg_str', 'raks_rpg_vit', 'raks_rpg_agi', 'raks_rpg_luk']
  var RESET_ITEM = J.RESET_ITEM || 'kubejs:job_reset_ticket'
  var ADV_TICKET = J.ADV_CHANGE_ITEM || 'kubejs:adv_change_ticket'
  // ── Lv.5 직업 선택 해금 · 초보자 나무검 (2026-12-24) ─────────────
  var JOB_UNLOCK_LEVEL = J.JOB_UNLOCK_LEVEL || 5
  var JOB_UNLOCK_HINT = J.JOB_UNLOCK_HINT || 'Lv.5 달성 시 직업을 선택할 수 있습니다.'
  var K_LV5_NOTIFIED = J.K_JOB_LV5_NOTIFIED || 'raks_job_lv5_notified'
  var STARTER_SWORD = J.STARTER_SWORD || 'kubejs:novice_wooden_sword'
  var STARTER_SWORD_NAME = J.STARTER_SWORD_NAME || '초보자의 나무검'
  var K_STARTER_SWORD_GIVEN = J.K_STARTER_SWORD_GIVEN || 'raks_rrpg_starter_wood_sword_given'
  var K_PERSIST_ROOT = 'PlayerPersisted'   // NeoForge PlayerEvent.Clone 이 복사하는 자리 (RRPG_DeathKeep 과 같은 저장소)
  // 가죽 방어구 기본 방어력 (투구·갑옷·바지·신발) — RRPG 안에서 목표값으로 보정한다
  var LEATHER_BASE = [1, 3, 2, 1]
  // 도적 패시브 — 스텝/구르기 재충전 +20% (공유 쿨타임 ÷ 1.2). J.srv.dodgeRechargeBonus 로 RpgCombatMotion_Server 에게 전달.
  var ROGUE_DODGE_RECHARGE = 0.20

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var DataComponentsCls = loadClass('net.minecraft.core.component.DataComponents')
  var CuriosApiCls = loadClass('top.theillusivec4.curios.api.CuriosApi')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var OP_MULT_BASE = OperationCls ? OperationCls.ADD_MULTIPLIED_BASE : null

  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
  }
  function world() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (e) {}
    return null
  }
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) {
      try { collectInto(server.getPlayers(), out) } catch (e2) {}
    }
    if (out.length === 0) {
      try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {}
    }
    return out
  }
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
  function tell(p, text) {
    try { p.tell(String(text)) } catch (e) {}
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
  function inSafeZone(p) {
    if (entityDimId(p) !== DIM) return false
    var W = world()
    try { return !!(W && typeof W.inSafeZone === 'function' && W.inSafeZone(Number(p.x), Number(p.z))) } catch (e) {}
    return false
  }

  // ── PlayerPersisted 플래그 (사망 clone 에도 유지) ─────────────────
  //   · KubeJS player.persistentData('KubeJSPersistentData') 는 사망 clone 에서 복사되지 않는다
  //     → NeoForge getForgePersistentData() 의 PlayerPersisted 에 우선 저장하고(KubeJS persistentData 에도 같이 남김)
  //   · 읽기는 forge → persistentData 순서로 둘 다 본다(기존 저장·목 호환).
  function forgeStoreOf(p) {
    try {
      if (typeof p.getForgePersistentData === 'function') {
        var t = p.getForgePersistentData()
        if (t) return t
      }
    } catch (e0) {}
    return null
  }
  function readPersistedFlag(p, key) {
    if (!p) return false
    var forge = forgeStoreOf(p)
    if (forge) {
      try {
        if (forge.contains(K_PERSIST_ROOT)) {
          var r = forge.getCompound(K_PERSIST_ROOT)
          if (r && r.getBoolean(key)) return true
        }
      } catch (e1) {}
    }
    try {
      if (p.persistentData) {
        if (p.persistentData.getBoolean(key)) return true
        try {
          if (p.persistentData.contains(K_PERSIST_ROOT)) {
            var r2 = p.persistentData.getCompound(K_PERSIST_ROOT)
            if (r2 && r2.getBoolean(key)) return true
          }
        } catch (e2) {}
      }
    } catch (e3) {}
    return false
  }
  function writePersistedFlag(p, key, val) {
    if (!p) return
    var forge = forgeStoreOf(p)
    if (forge) {
      try {
        var root = null
        if (forge.contains(K_PERSIST_ROOT)) root = forge.getCompound(K_PERSIST_ROOT)
        if (!root) {
          var CT = loadClass('net.minecraft.nbt.CompoundTag')
          if (CT) { try { root = new CT() } catch (eN) { root = null } }
          if (root) forge.put(K_PERSIST_ROOT, root)
        }
        if (root) root.putBoolean(key, !!val)
      } catch (e0) { warnOnce('persist_flag', e0) }
    }
    try { if (p.persistentData) p.persistentData.putBoolean(key, !!val) } catch (e1) {}
  }
  function playChime(p, pitch) {
    try {
      var SE = loadClass('net.minecraft.sounds.SoundEvents')
      if (SE && SE.PLAYER_LEVELUP) p.playNotifySound(SE.PLAYER_LEVELUP, 1.0, pitch || 1.0)
    } catch (e0) {}
  }

  // ── RRPG 최초 입장 1회 초보자 나무검 지급 ──────────────────────────
  //   · kubejs:rrpg (보스 차원 rrpg_boss 포함) 에 들어온 순간 1회
  //   · 이미 직업을 고른 기존 유저 · 이미 나무검을 가진 유저는 지급 없이 플래그만 남긴다
  function starterSwordOnce(p, inRrpgOverride) {
    if (!p || !isPlayerLike(p)) return false
    if (!inRrpgOverride && entityDimId(p) !== DIM) return false
    if (readPersistedFlag(p, K_STARTER_SWORD_GIVEN)) return false
    var hasJob = false
    try { hasJob = !!jobIdOf(p) } catch (eJ) { hasJob = false }
    var hasItem = false
    try { hasItem = countInInv(p, STARTER_SWORD) > 0 } catch (eC) { hasItem = false }
    if (hasJob || hasItem) {
      writePersistedFlag(p, K_STARTER_SWORD_GIVEN, true)
      return false
    }
    var given = false
    try {
      var st = Item.of(STARTER_SWORD)
      if (st) {
        var before = countInInv(p, STARTER_SWORD)
        try { p.inventory.add(st) } catch (eA) {}
        given = countInInv(p, STARTER_SWORD) > before
        if (!given) {
          try { p.drop(Item.of(STARTER_SWORD), false); given = true } catch (eD) {}
        }
      }
    } catch (e0) { warnOnce('starter_sword', e0); given = false }
    if (!given) return false
    writePersistedFlag(p, K_STARTER_SWORD_GIVEN, true)
    try { syncInv(p) } catch (eS) {}
    playChime(p, 1.1)
    tell(p, '§6[RRPG] 첫 모험을 시작해요! §e「' + STARTER_SWORD_NAME + '」§6을 받았어요. §7Lv.5 달성 시 직업을 선택할 수 있어요 (능력치 탭 · 안전지대)')
    try { p.displayClientMessage(Text.of('§e[RRPG] 「' + STARTER_SWORD_NAME + '」 지급 — Lv.5 달성 시 직업 선택 해금'), true) } catch (eM) {}
    return true
  }

  // ── Lv.5 직업 선택 해금 1회 안내 ───────────────────────────────────
  function notifyJobUnlock(p, silent, lvOverride) {
    if (!p) return false
    if (readPersistedFlag(p, K_LV5_NOTIFIED)) return false
    var lv = (lvOverride === undefined || lvOverride === null) ? levelOf(p) : Math.floor(Number(lvOverride) || 0)
    if (lv < JOB_UNLOCK_LEVEL) return false
    if (jobIdOf(p)) { writePersistedFlag(p, K_LV5_NOTIFIED, true); return false }
    writePersistedFlag(p, K_LV5_NOTIFIED, true)
    if (silent) return true
    playChime(p, 1.0)
    tell(p, '§6[RPG직업] Lv.' + JOB_UNLOCK_LEVEL + ' 달성! 이제 직업을 선택할 수 있어요. §7능력치 탭에서 전사 · 도적 · 궁수 · 법사 중 하나를 고르세요. (RRPG 안전지대 · 모험가 광장)')
    try { p.displayClientMessage(Text.of('§6[직업 해금] Lv.' + JOB_UNLOCK_LEVEL + ' 달성 — 능력치 탭에서 직업을 선택하세요!'), true) } catch (eM) {}
    return true
  }
  // 레벨업 다리 — RpgLevel_Server.grantExp 가 레벨이 오른 순간 부른다 (oldLv < 5 <= newLv)
  function onLevelUp(p, oldLv, newLv) {
    if (!p) return false
    var nv = Math.floor(Number(newLv) || 0)
    if (!(nv >= JOB_UNLOCK_LEVEL)) return false
    var ov = Math.floor(Number(oldLv) || 0)
    if (ov >= JOB_UNLOCK_LEVEL) return false
    return notifyJobUnlock(p, false, nv)
  }

  // ── 속성 모디파이어 (RpgLevel_Server 와 같은 경로) ────────────────
  function attrHolder(attrName) {
    if (!AttributesCls) return null
    try { return AttributesCls[attrName] || null } catch (e) { return null }
  }
  function setModifier(ent, attrName, idPath, amount, op) {
    var holder = attrHolder(attrName)
    var id = rl(idPath)
    if (!holder || !id || !op) return false
    try { ent.removeAttribute(holder, id) } catch (e0) {
      try {
        var inst0 = ent.getAttribute(holder)
        if (inst0) inst0.removeModifier(id)
      } catch (e0b) {}
    }
    if (!amount) return true
    try {
      ent.modifyAttribute(holder, id, Number(amount), op)
      return true
    } catch (e1) {}
    try {
      var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = ent.getAttribute(holder)
      if (AM && inst) {
        inst.addTransientModifier(new AM(id, Number(amount), op))
        return true
      }
    } catch (e2) { warnOnce('modifier_' + idPath, e2) }
    return false
  }
  function removeModifier(ent, attrName, idPath) {
    return setModifier(ent, attrName, idPath, 0, OP_ADD)
  }

  // ── 플레이어 직업 상태 ───────────────────────────────────────────
  // 2026-12-24 도사(shaman) 제거 — 기존 도사를 골라 둔 플레이어 데이터는 법사(mage)로 자동 마이그레이션한다.
  //   · raks_job 'shaman' → 'mage' (원래 값은 raks_job_migrated_from 에 남긴다)
  //   · 스킬 쿨타임 초기화 · 법사 Lv.1 기본 무기 1회 지급(법사 장비 지급 기록이 없을 때만) · 고른 전직 초기화
  function migrateJobIfNeeded(p) {
    if (!p) return false
    var raw = ''
    try { raw = String(p.persistentData.getString(K_JOB) || '') } catch (e0) { return false }
    if (raw !== 'shaman') return false
    var migrated = false
    try {
      p.persistentData.putString(K_JOB, 'mage')
      p.persistentData.putString('raks_job_migrated_from', 'shaman')
      p.persistentData.putLong('raks_job_migrated_at', Date.now())
      p.persistentData.putString(K_ADV, '')
      migrated = true
    } catch (e1) { warnOnce('migrate_shaman', e1) }
    clearSkillCooldowns(p)
    var mage = J.jobById('mage')
    var gkey = 'raks_job_gear_mage'
    var had = 0
    try { had = Number(p.persistentData.getInt(gkey)) } catch (e2) {}
    if (mage && !(had > 0)) {
      try {
        grantStarterWeapon(p, mage)
        p.persistentData.putInt(gkey, 1)
      } catch (e3) { warnOnce('migrate_grant', e3) }
    }
    try {
      tell(p, '§e[RPG직업] 도사 직업이 법사로 통합되어 법사로 전환됐어요. (옛 도사 무기·장비는 법사 전용으로 계속 쓸 수 있어요 · 성직자 전직은 마도서 자세)')
    } catch (e4) {}
    applyJob(p, true)
    resyncLevelState(p)
    return migrated
  }
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    if (s === 'shaman') {
      migrateJobIfNeeded(p)
      return 'mage'
    }
    return J.jobById(s) ? s : ''
  }
  function levelOf(p) {
    // 2026-12-25 Lv.0 시작 — 저장값이 없으면 Lv.0
    var lv = 0
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e) {}
    if (!(lv >= 0)) lv = 0
    if (lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
    return lv
  }
  function changeAtOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getLong(K_CHANGE_AT)) } catch (e1) {
      try { v = Number(p.persistentData.getDouble(K_CHANGE_AT)) } catch (e2) {}
    }
    return isFinite(v) ? v : 0
  }
  function manaOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function setMana(p, v) {
    try { p.persistentData.putDouble(K_MANA, Math.max(0, Number(v) || 0)) } catch (e) {}
  }
  function hasManaKey(p) {
    try {
      if (p && p.persistentData && typeof p.persistentData.contains === 'function') return !!p.persistentData.contains(K_MANA)
    } catch (e0) {}
    return true
  }

  // ── 장비 판정 ────────────────────────────────────────────────────
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
  }
  function customTagOf(st) {
    if (!st || !DataComponentsCls) return null
    try {
      var cd = st.get(DataComponentsCls.CUSTOM_DATA)
      if (!cd) return null
      if (typeof cd.copyTag === 'function') return cd.copyTag()
      if (cd.tag) return cd.tag
    } catch (e) {}
    return null
  }
  // 커스텀 RPG 무기 표 (RpgCustomWeapons_Shared_v1.js) — 신규 49종 + 기존 Lv.1 무기 4종
  function customWeaponInfoOf(st) {
    var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
    if (!C || typeof C.weaponOf !== 'function') return null
    var id = stackId(st)
    if (!id) return null
    try {
      var w = C.weaponOf(id)
      if (!w || !w.job) return null
      var cj = J.jobById(w.job)
      if (!cj) return null
      return { job: cj, slot: 0 }
    } catch (eC) { return null }
  }
  // 궁수 기본 활(kubejs:archer_bow) + 옛 궁수 활 표식(바닐라 활 + custom_data raks_job=archer) + 커스텀 RPG 활 8종
  function isArcherBow(st) {
    var id = stackId(st)
    if (id === 'kubejs:archer_bow') return true
    if (id === 'minecraft:bow') {
      var tag = customTagOf(st)
      if (!tag) return false
      try { return String(tag.getString('raks_job') || '') === 'archer' } catch (e) {}
      return false
    }
    var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
    if (C && typeof C.isBow === 'function') {
      try { if (C.isBow(id)) return true } catch (eC) {}
    }
    return false
  }
  // 스택 → { job, slot } 또는 null. 궁수 활 · 커스텀 RPG 무기 포함.
  function gearInfoOf(st) {
    if (isArcherBow(st)) return { job: J.jobById('archer'), slot: 0 }
    var info = J.gearOf(stackId(st))
    if (info) return info
    return customWeaponInfoOf(st)
  }
  function equippedStacks(p) {
    var out = { weapon: null, armor: [null, null, null, null], charm: null, offhand: null }
    try { out.weapon = p.mainHandItem } catch (e0) {}
    try { out.offhand = p.offHandItem } catch (e1) {}
    try { out.armor[0] = p.headArmorItem } catch (e2) {}
    try { out.armor[1] = p.chestArmorItem } catch (e3) {}
    try { out.armor[2] = p.legsArmorItem } catch (e4) {}
    try { out.armor[3] = p.feetArmorItem } catch (e5) {}
    // 장신구 — Curios charm 칸에서 직업 부적을 찾는다
    try {
      if (CuriosApiCls) {
        var opt = CuriosApiCls.getCuriosInventory(p)
        var handler = null
        if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) handler = opt.get()
        if (handler && typeof handler.getEquippedCurios === 'function') {
          var equipped = handler.getEquippedCurios()
          var slots = Math.floor(Number(equipped.getSlots()))
          for (var i = 0; i < slots; i++) {
            var st = equipped.getStackInSlot(i)
            var info = gearInfoOf(st)
            if (info && info.slot === 5) { out.charm = st; break }
          }
        }
      }
    } catch (e6) { warnOnce('curios', e6) }
    return out
  }
  function hasShield(p) {
    var eq = equippedStacks(p)
    return stackId(eq.weapon) === 'minecraft:shield' || stackId(eq.offhand) === 'minecraft:shield' ||
      stackId(eq.offhand).indexOf('shield') >= 0
  }

  // ── 직업 보정 적용 (1초 점검 + 전직/접속/리스폰 때) ──────────────
  var APPLIED = {}
  // 직업 방어구 1부위의 RRPG 목표 방어력 — info.armor(티어 배열: lv5 job.armor · lv10 armor10 · lv15 armor15 · lv20 armor20 · lv25 armor25 · lv30 armor30)
  function jobArmorValue(aInfo, slotIdx) {
    if (!aInfo) return 0
    var arr = aInfo.armor || (aInfo.job && aInfo.job.armor) || []
    var v = Number(arr[slotIdx])
    return (isFinite(v) && v > 0) ? v : 0
  }
  // Lv.20 직업 방어구 착용 부위 수 — RRPG · 해당 직업 · 레벨 조건 충족 부위만 센다 (4 = 풀세트)
  function lv20SetCountOf(p, jobId) {
    if (!p || !jobId) return 0
    if (entityDimId(p) !== DIM) return 0
    var lvl = levelOf(p)
    var eq = null
    try { eq = equippedStacks(p) } catch (e0) { return 0 }
    var n = 0
    for (var i = 0; i < 4; i++) {
      var info = gearInfoOf(eq.armor[i])
      if (!info || info.slot !== i + 1) continue
      if (info.tier !== (J.LV20_TIER || 'lv20')) continue
      if (!info.job || info.job.id !== jobId) continue
      var req = Number(info.reqLevel) || (J.LV20_REQ_LEVEL || 20)
      if (lvl < req) continue
      n++
    }
    return n
  }
  // ── 방어구 세트 효과 (2027-01-01 2세트/4세트 · 2+2 혼용) ──────────────────
  //   RRPG 차원 · 해당 직업 · 그 부위 필요 레벨 충족 부위만 센다(생활 월드 0 · 타 직업 0 · 레벨 미달 0).
  //   티어별로 2부위 → p2 적용 · 4부위 → p2 + p4 추가 중첩(각 1회 · 4부위여도 2세트가 두 번 붙지 않는다).
  //   예) Lv.10 2부위 + Lv.15 2부위 → Lv.10 p2 + Lv.15 p2 가 각각 활성돼 합산된다.
  //   반환: 모든 효과 키(0 기본) + tier(마지막 활성 티어 · 하위 호환) + tiers(활성 티어 목록) + parts
  function setBonusOf(p) {
    var out = J.zeroSetEffect()
    out.tier = ''
    out.tiers = []
    out.parts = []
    if (!p) return out
    var jobId = jobIdOf(p)
    if (!jobId) return out
    if (entityDimId(p) !== DIM) return out
    var lvl = levelOf(p)
    var eq = null
    try { eq = equippedStacks(p) } catch (e0) { return out }
    var counts = {}
    for (var i = 0; i < 4; i++) {
      var info = gearInfoOf(eq.armor[i])
      if (!info || info.slot !== i + 1) continue
      if (!info.job || info.job.id !== jobId) continue
      var req = Number(info.reqLevel) || 0
      if (req > 0 && lvl < req) continue
      var t = String(info.tier || '')
      if (!t || t === 'lv1' || t === 'lv5') continue
      counts[t] = (counts[t] || 0) + 1
    }
    // 2027-01-01 Lv.25/30 방어구 추가 — 티어 목록도 lv10~lv30 전부(2+2 혼용·4세트 중첩 동일 규칙)
    var tiers = ['lv10', 'lv15', 'lv20', 'lv25', 'lv30']
    for (var k = 0; k < tiers.length; k++) {
      var tier = tiers[k]
      var n = counts[tier] || 0
      if (n >= 2) {
        J.addSetEffectInto(out, J.setBonusPartOf(jobId, tier, 'p2'))
        out.parts.push(tier + ':p2')
        out.tiers.push(tier)
        out.tier = tier
      }
      if (n >= 4) {
        J.addSetEffectInto(out, J.setBonusPartOf(jobId, tier, 'p4'))
        out.parts.push(tier + ':p4')
      }
    }
    return out
  }
  // 스킬 피해 표식 — RpgSkill_Server · RpgMageCast_Server 의 hurtTarget 이 e.hurt 를 부르는 동안만 1 이상.
  //   beforeHurt 에서 근접/원거리/스킬 피해 보너스를 가르는 데 쓴다(서버 단일 스레드 · 호출 즉시 해제).
  var SKILL_DMG_DEPTH = 0
  function beginSkillDamage() { SKILL_DMG_DEPTH++ }
  function endSkillDamage() { if (SKILL_DMG_DEPTH > 0) SKILL_DMG_DEPTH-- }
  function isSkillDamage() { return SKILL_DMG_DEPTH > 0 }
  // 백어택 판정 — 공격자가 대상의 등 뒤(±70°) 안에 있는가 (RpgAccessory 뒤치기와 같은 식).
  var BACK_SET_COS = Math.cos(70 * Math.PI / 180)
  function numOfEntProp(e, prop, fnName) {
    if (!e) return NaN
    try { if (typeof e[fnName] === 'function') { var v = Number(e[fnName]()); if (isFinite(v)) return v } } catch (e0) {}
    try { var w = Number(e[prop]); if (isFinite(w)) return w } catch (e1) {}
    return NaN
  }
  function yawOfForBack(e) {
    var v = NaN
    try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e0) {}
    if (!isFinite(v)) { try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e1) {} }
    if (!isFinite(v)) { try { var pv = e.yRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e2) {} }
    return isFinite(v) ? v : NaN
  }
  function isBehindTarget(attacker, target) {
    try {
      var ax = numOfEntProp(attacker, 'x', 'getX'), az = numOfEntProp(attacker, 'z', 'getZ')
      var tx = numOfEntProp(target, 'x', 'getX'), tz = numOfEntProp(target, 'z', 'getZ')
      if (!isFinite(ax) || !isFinite(az) || !isFinite(tx) || !isFinite(tz)) return false
      var dx = ax - tx, dz = az - tz
      var len = Math.sqrt(dx * dx + dz * dz)
      if (!(len > 0.001)) return false
      var yaw = yawOfForBack(target)
      if (!isFinite(yaw)) return false
      var rad = yaw * Math.PI / 180
      var bx = Math.sin(rad), bz = -Math.cos(rad)
      return (dx * bx + dz * bz) / len >= BACK_SET_COS
    } catch (e) { return false }
  }
  function applyJob(p, force) {
    if (!p || !isPlayerLike(p)) return
    migrateJobIfNeeded(p)
    var jobId = jobIdOf(p)
    var job = J.jobById(jobId)
    var inRrpg = entityDimId(p) === DIM
    var eq = equippedStacks(p)
    var lvlNow = levelOf(p)

    // 장비 조건 판정 — RRPG + 해당 직업 + 그 티어의 필요 레벨(Lv.5/10/15/20/25/30)일 때만 보정
    //   레벨 미달이면 그 부위 방어 효과 0(기본 방어력까지 상쇄 — 외형만)
    var weaponOk = false
    var armorBonus = 0
    var charmOk = false
    if (inRrpg && job) {
      var wInfo = gearInfoOf(eq.weapon)
      weaponOk = !!(wInfo && wInfo.slot === 0 && wInfo.job.id === jobId)
      for (var i = 0; i < 4; i++) {
        var aInfo = gearInfoOf(eq.armor[i])
        if (aInfo && aInfo.slot === i + 1) {
          // 직업이 맞으면 목표 방어력, 다르면 기본 방어력까지 상쇄 (외형만)
          var pieceVal = 0
          if (aInfo.job.id === jobId) {
            var aReq = Number(aInfo.reqLevel) || 0
            if (aReq > 0 && lvlNow < aReq) {
              pieceVal = 0   // 레벨 미달 — 그 부위 방어 효과 없음
            } else {
              pieceVal = jobArmorValue(aInfo, i)
            }
          }
          armorBonus += pieceVal - LEATHER_BASE[i]
        }
      }
      var cInfo = gearInfoOf(eq.charm)
      charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)
    } else if (inRrpg && !job) {
      // 직업이 없는데 직업 방어구를 입은 경우도 RRPG 안에서는 외형만
      for (var j = 0; j < 4; j++) {
        var nInfo = gearInfoOf(eq.armor[j])
        if (nInfo && nInfo.slot === j + 1) armorBonus += 0 - LEATHER_BASE[j]
      }
    }

    var hpBonus = 0
    var atkBonus = 0
    var spdBonus = 0
    var setEff = null
    // 세트 효과(2세트/4세트 · 2+2 혼용 합산) — 최대 체력은 여기서 MAX_HEALTH, 방어력·이동속도·공격속도는 모디파이어,
    //   치명타는 J.srv.critBaseOf, 나머지(받는 피해·근접/원거리/스킬/백어택·치명타 데미지·최대 마나·마나 회복·쿨타임 감소)는
    //   각 전투 경로가 J.srv.setBonusOf(p) 로 읽는다.
    if (inRrpg && job) {
      if (jobId === 'warrior') hpBonus += 4 + (charmOk ? 2 : 0)
      setEff = setBonusOf(p)
      hpBonus += Number(setEff.hp) || 0
      // 도적 '스텝/구르기 재충전 +20%' 는 모디파이어가 아니라 J.srv.dodgeRechargeBonus → RpgCombatMotion_Server 회피 쿨타임에 반영한다
      // 무기 레벨 보정 — KubejsRPG gear_curve weapon(40+6L)을 정규화해 직업 무기 보너스에 더한다
      if (weaponOk && jobId !== 'archer') atkBonus = job.weaponBonus + R.weaponCurveBonus(levelOf(p), job.weaponBonus)
    }
    var setArmor = setEff ? Number(setEff.armor) || 0 : 0
    var setSpeed = setEff ? Number(setEff.moveSpeed) || 0 : 0
    var setAspd = setEff ? Number(setEff.attackSpeed) || 0 : 0
    var setSig = setEff ? (setEff.parts ? setEff.parts.join('+') : '') : ''

    var sig = (inRrpg ? 'rrpg' : 'life') + '|' + jobId + '|' + hpBonus + '|' + atkBonus +
      '|' + armorBonus + '|' + (charmOk ? 1 : 0) + '|' + spdBonus + '|' + setArmor + '|' + setSpeed + '|' + setAspd + '|' + setSig
    var key = uuidStr(p)
    if (!force && key && APPLIED[key] === sig) return

    var hpRatio = -1
    try {
      var maxHp = Number(p.getMaxHealth())
      var hp = Number(p.getHealth())
      if (maxHp > 0 && hp > 0) hpRatio = hp / maxHp
    } catch (e0) {}

    setModifier(p, 'MAX_HEALTH', 'raks:job_hp', hpBonus, OP_ADD)
    setModifier(p, 'ATTACK_DAMAGE', 'raks:job_weapon', atkBonus, OP_ADD)
    setModifier(p, 'ARMOR', 'raks:job_armor', armorBonus, OP_ADD)
    setModifier(p, 'ATTACK_SPEED', 'raks:job_spd', spdBonus, OP_ADD)
    // 세트 모디파이어 — 세트가 꺼지면(생활 이동·장비 해제·직업 변경·레벨 미달) 값 0 으로 즉시 제거된다
    setModifier(p, 'ARMOR', 'raks:set_armor', setArmor, OP_ADD)
    if (OP_MULT_BASE) {
      setModifier(p, 'MOVEMENT_SPEED', 'raks:set_speed', setSpeed, OP_MULT_BASE)
      setModifier(p, 'ATTACK_SPEED', 'raks:set_aspd', setAspd, OP_MULT_BASE)
    }

    if (hpRatio > 0) {
      try {
        var newMax = Number(p.getMaxHealth())
        if (newMax > 0) {
          var target = Math.max(1, Math.min(newMax, newMax * hpRatio))
          if (Math.abs(Number(p.getHealth()) - target) > 0.01) p.setHealth(target)
        }
      } catch (e1) {}
    }
    if (key) APPLIED[key] = sig
  }
  function clearJobModifiers(p) {
    removeModifier(p, 'MAX_HEALTH', 'raks:job_hp')
    removeModifier(p, 'ATTACK_DAMAGE', 'raks:job_weapon')
    removeModifier(p, 'ARMOR', 'raks:job_armor')
    removeModifier(p, 'ATTACK_SPEED', 'raks:job_spd')
    removeModifier(p, 'ARMOR', 'raks:set_armor')
    removeModifier(p, 'MOVEMENT_SPEED', 'raks:set_speed')
    removeModifier(p, 'ATTACK_SPEED', 'raks:set_aspd')
  }

  // ── 장비 스택 생성 · 기본 무기 지급 ─────────────────────────────
  function makeGearStack(job, slot) {
    var id = job.gear[slot]
    if (id === 'minecraft:bow') {
      // 옛 궁수 활(하위 호환) — 바닐라 활 + 이름/표식. 새 궁수 기본 활은 kubejs:archer_bow 라 아래 일반 경로로 만든다.
      var bow = null
      try {
        bow = Item.of('minecraft:bow[minecraft:custom_name=\'"궁수 활"\',' +
          'minecraft:custom_data={raks_job:"archer",raks_job_gear:1}]')
      } catch (e1) { bow = null }
      if (bow) return bow
      try { return Item.of('minecraft:bow') } catch (e2) { return null }
    }
    try { return Item.of(id) } catch (e3) { return null }
  }
  function countInInv(p, itemId) {
    var n = 0
    try {
      for (var i = 0; i < 36; i++) {
        var st = p.inventory.getItem(i)
        if (stackId(st) === itemId) n += Math.max(1, Math.floor(Number(st.count) || 1))
      }
    } catch (e) {}
    return n
  }

  // ── 직업 초기화권 보유/차감 ─────────────────────────────────────
  //   인벤토리 0~35 + 왼손(40) = 41칸 (1.21.1 슬롯: 36 발·37 다리·38 가슴·39 머리·40 왼손)
  function invOfPlayer(p) {
    if (!p) return null
    try { var inv = p.inventory; if (inv) return inv } catch (e0) {}
    try { var inv2 = p.getInventory(); if (inv2) return inv2 } catch (e1) {}
    return null
  }
  function stackCountOf(st) {
    if (!st) return 0
    var n = NaN
    try { n = Number(st.count) } catch (e0) {}
    if (!isFinite(n)) { try { n = Number(st.getCount()) } catch (e1) { n = NaN } }
    if (!isFinite(n)) return 0
    return Math.max(0, Math.floor(n))
  }
  function countTicketIn(p) {
    var inv = invOfPlayer(p)
    if (!inv) return 0
    var n = 0
    for (var i = 0; i <= 40; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e0) { break }
      if (!st) continue
      if (stackId(st) !== RESET_ITEM) continue
      n += stackCountOf(st)
    }
    return n
  }
  function syncInv(p) {
    if (!p) return
    try { if (p.inventory && typeof p.inventory.setChanged === 'function') p.inventory.setChanged() } catch (e0) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e1) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e2) {}
  }
  // 초기화권 1개 차감. 성공해야만 true (차감 전후 개수를 다시 세어 확인한다)
  function takeOneTicket(p) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    var before = countTicketIn(p)
    if (before < 1) return false
    var order = []
    var sel = -1
    try { sel = Math.floor(Number(p.inventory.selected)) } catch (eSel) { sel = -1 }
    if (sel >= 0 && sel <= 35) order.push(sel)
    for (var i = 0; i <= 40; i++) {
      if (i !== sel) order.push(i)
    }
    for (var k = 0; k < order.length; k++) {
      var idx = order[k]
      var st = null
      try { st = inv.getItem(idx) } catch (e0) { continue }
      if (!st) continue
      if (stackId(st) !== RESET_ITEM) continue
      var have = stackCountOf(st)
      if (have <= 0) continue
      try {
        if (have <= 1) {
          try { st.setCount(0) } catch (eC0) {}
          var air = null
          try { air = Item.of('minecraft:air') } catch (eC1) { air = null }
          if (air) { try { inv.setItem(idx, air) } catch (eC2) {} }
        } else {
          try { st.setCount(have - 1) } catch (eC3) {}
          try { inv.setItem(idx, st) } catch (eC4) {}
        }
      } catch (eTake) { continue }
      syncInv(p)
      if (countTicketIn(p) === before - 1) return true
      // 차감 검증 실패 — 조심스럽게 되돌린다
      try {
        if (have <= 1) { st.setCount(1); inv.setItem(idx, st) }
        else { st.setCount(have); inv.setItem(idx, st) }
      } catch (eBack) {}
      syncInv(p)
      return false
    }
    return false
  }
  function refundTicket(p) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    try {
      var back = Item.of(RESET_ITEM)
      if (!back) return false
      try { inv.add(back) } catch (eAdd) {
        try { p.drop(back, false) } catch (eDrop) { return false }
      }
      syncInv(p)
      return countTicketIn(p) >= 1
    } catch (e) { return false }
  }
  // ── 전직 초기화권 보유/차감 (2026-12-24) — 직업 초기화권과 같은 방식, 다른 아이템 ──
  function countAdvTicketIn(p) {
    var inv = invOfPlayer(p)
    if (!inv) return 0
    var n = 0
    for (var i = 0; i <= 40; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e0) { break }
      if (!st) continue
      if (stackId(st) !== ADV_TICKET) continue
      n += stackCountOf(st)
    }
    return n
  }
  function takeOneAdvTicket(p) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    var before = countAdvTicketIn(p)
    if (before < 1) return false
    var order = []
    var sel = -1
    try { sel = Math.floor(Number(p.inventory.selected)) } catch (eSel) { sel = -1 }
    if (sel >= 0 && sel <= 35) order.push(sel)
    for (var i = 0; i <= 40; i++) {
      if (i !== sel) order.push(i)
    }
    for (var k = 0; k < order.length; k++) {
      var idx = order[k]
      var st = null
      try { st = inv.getItem(idx) } catch (e0) { continue }
      if (!st) continue
      if (stackId(st) !== ADV_TICKET) continue
      var have = stackCountOf(st)
      if (have <= 0) continue
      try {
        if (have <= 1) {
          try { st.setCount(0) } catch (eC0) {}
          var air = null
          try { air = Item.of('minecraft:air') } catch (eC1) { air = null }
          if (air) { try { inv.setItem(idx, air) } catch (eC2) {} }
        } else {
          try { st.setCount(have - 1) } catch (eC3) {}
          try { inv.setItem(idx, st) } catch (eC4) {}
        }
      } catch (eTake) { continue }
      syncInv(p)
      if (countAdvTicketIn(p) === before - 1) return true
      try {
        if (have <= 1) { st.setCount(1); inv.setItem(idx, st) }
        else { st.setCount(have); inv.setItem(idx, st) }
      } catch (eBack) {}
      syncInv(p)
      return false
    }
    return false
  }
  function refundAdvTicket(p) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    try {
      var back = Item.of(ADV_TICKET)
      if (!back) return false
      try { inv.add(back) } catch (eAdd) {
        try { p.drop(back, false) } catch (eDrop) { return false }
      }
      syncInv(p)
      return countAdvTicketIn(p) >= 1
    } catch (e) { return false }
  }
  // 직업별 스탯 효과(서버 공용 RpgLevel.statEffectsOfPlayer) — 마나 회복·최대 마나
  function statEffectsOf(p) {
    try {
      if (R && typeof R.statEffectsOfPlayer === 'function') return R.statEffectsOfPlayer(p)
    } catch (e0) {}
    return null
  }

  // 2026-12-23: 직업 선택 시 기본 장비 중 무기(gear[0]) 1종만 지급한다.
  //   방어구(투구·갑옷·바지·신발)·장신구(charm)는 지급하지 않는다.
  function grantStarterWeapon(p, job) {
    var weapon = job.gear[0]
    var st = makeGearStack(job, 0)
    if (!st) return 0
    var before = countInInv(p, weapon)
    try { p.inventory.add(st) } catch (e1) {}
    var added = countInInv(p, weapon) > before
    if (!added) {
      // 가방이 가득 차면 발밑에 떨어뜨린다 (안전지대에서 전직하므로 분실 위험이 낮다)
      var dropStack = makeGearStack(job, 0)
      try { p.drop(dropStack, false); added = true } catch (e2) {}
    }
    return added ? 1 : 0
  }

  // ── 전직 ─────────────────────────────────────────────────────────
  //   opts.force    : OP 강제 설정 (안전지대·쿨타임·티켓 무시, 장비 미지급 옵은 noGrant)
  //   opts.ticket   : 직업 초기화권 확정 변경 — 안전지대·1시간 쿨타임 없이 변경, 티켓 차감은 호출자가 먼저 한다
  function clearSkillCooldowns(p) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || !S.SKILLS) return
    var allSk = (typeof S.allSkills === 'function') ? S.allSkills() : S.SKILLS
    for (var i = 0; i < allSk.length; i++) {
      try { p.persistentData.putLong(K_SKILL_CD_PREFIX + allSk[i].id, 0) } catch (eCd) {}
    }
  }
  // 2026-12-24 SP 12트리 — 전직이 바뀌거나 사라지면 그 전직 트리(8전직 64종)의 SP 투자를 비운다.
  //   기본 직업 베이스 트리 투자는 그대로 둔다. 'raks_skill_lv_<id>' 를 0으로 되돌리면
  //   SP 합(investedSpOf)에서 빠지므로 그 SP는 자동으로 다시 쓸 수 있게 돌아온다.
  function clearAdvSkillInvestments(p) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!p || !p.persistentData) return 0
    var refunded = 0
    var i
    var ids = (S && typeof S.advTreeSkillIds === 'function') ? S.advTreeSkillIds() : []
    for (i = 0; i < ids.length; i++) {
      var key = 'raks_skill_lv_' + ids[i]
      try {
        var lv = Math.max(0, Math.floor(Number(p.persistentData.getInt(key)) || 0))
        if (lv > 0) refunded += lv
        p.persistentData.putInt(key, 0)
      } catch (e0) {}
      try { p.persistentData.putLong(K_SKILL_CD_PREFIX + ids[i], 0) } catch (e1) {}
    }
    try {
      var all = (S && typeof S.allSkills === 'function') ? S.allSkills() : []
      var sum = 0
      for (i = 0; i < all.length; i++) {
        try { sum += Math.max(0, Math.floor(Number(p.persistentData.getInt('raks_skill_lv_' + all[i].id)) || 0)) } catch (e2) {}
      }
      p.persistentData.putInt('raks_skill_sp', sum)
    } catch (e3) {}
    return refunded
  }
  // 직업이 바뀌면 모든 스킬 투자(SP)를 비운다 — 레벨은 그대로라 SP 를 새 직업 트리에 다시 찍는다.
  function clearAllSkillInvestments(p) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || !p || !p.persistentData) return 0
    if (S.srv && typeof S.srv.resetSkills === 'function') {
      try { var r = S.srv.resetSkills(p); return Number(r && r.sp) || 0 } catch (e0) {}
    }
    var all = (typeof S.allSkills === 'function') ? S.allSkills() : (S.SKILLS || [])
    for (var i = 0; i < all.length; i++) {
      try { p.persistentData.putInt('raks_skill_lv_' + all[i].id, 0) } catch (e1) {}
    }
    try { p.persistentData.putInt('raks_skill_sp', 0) } catch (e2) {}
    return 0
  }
  function resyncLevelState(p) {
    // RpgLevel_Server 가 제공하는 다리 — 스탯 초기화·직업 변경을 즉시 모디파이어와 rpg:state 에 반영
    var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
    if (RL && RL.srv && typeof RL.srv.reapply === 'function') {
      try { RL.srv.reapply(p); return true } catch (eRe) { warnOnce('resync', eRe) }
    }
    return false
  }
  function setJob(p, jobId, opts) {
    if (jobId === 'shaman') {
      tell(p, '§c[RPG직업] 도사는 없어졌어요. 직업은 전사 · 도적 · 궁수 · 법사 4종이에요.')
      return false
    }
    var job = J.jobById(jobId)
    var force = !!(opts && opts.force)
    var ticket = !!(opts && opts.ticket)
    var grant = !(opts && opts.noGrant)
    if (!job && jobId !== '') return false
    var cur = jobIdOf(p)
    if (cur === jobId) {
      tell(p, '§e[RPG직업] 이미 ' + (job ? job.label : '무직') + '이에요.')
      return false
    }
    if (!force && !ticket) {
      // Lv.5 직업 선택 해금 (2026-12-24) — 신규/미선택 유저는 Lv.1~4 동안 직업 선택 불가
      if (job && levelOf(p) < JOB_UNLOCK_LEVEL) {
        tell(p, '§c[RPG직업] ' + J.JOB_UNLOCK_HINT + ' (현재 Lv.' + levelOf(p) + ')')
        return false
      }
      if (!inSafeZone(p)) {
        tell(p, '§c[RPG직업] 전직은 RRPG 안전지대(모험가 광장)에서만 할 수 있어요.')
        return false
      }
      if (cur) {
        var left = changeAtOf(p) + J.CHANGE_COOLDOWN_MS - Date.now()
        if (left > 0) {
          tell(p, '§c[RPG직업] 직업 변경 쿨타임이 ' + Math.ceil(left / 60000) + '분 남았어요.')
          return false
        }
      }
    }
    try {
      p.persistentData.putString(K_JOB, jobId)
      p.persistentData.putLong(K_CHANGE_AT, Date.now())
      p.persistentData.putString(K_ADV, '')   // 직업이 바뀌면 전직도 초기화한다
    } catch (e1) { warnOnce('save_job', e1) }
    // 직업 변경 시 스탯 무료 초기화 + 스킬 쿨타임·스킬 투자(SP) 초기화 (RpgLevel 이 즉시 다시 동기화한다)
    if (cur && jobId) {
      for (var i = 0; i < STAT_KEYS.length; i++) {
        try { p.persistentData.putInt(STAT_KEYS[i], 0) } catch (e2) {}
      }
      clearSkillCooldowns(p)
      clearAllSkillInvestments(p)
    }
    if (job && J.usesMana(jobId)) {
      var effJob = statEffectsOf(p)
      setMana(p, J.manaMax(levelOf(p)) + (effJob ? Math.round(Number(effJob.manaMax) || 0) : 0))
    }
    applyJob(p, true)
    if (job) {
      tell(p, '§6[RPG직업] ' + job.label + '(으)로 전직했어요! §7' + job.passive)
      if (grant) {
        var flagKey = 'raks_job_gear_' + jobId
        var already = 0
        try { already = Number(p.persistentData.getInt(flagKey)) } catch (e3) {}
        if (!(already > 0)) {
          var given = grantStarterWeapon(p, job)
          try { p.persistentData.putInt(flagKey, 1) } catch (e4) {}
          tell(p, '§a[RPG직업] ' + job.label + ' 기본 무기 ' + job.gearNames[0] + ' ' + given + '개를 지급했어요. (Lv.5 장비 · 직업마다 처음 한 번만 · 기본 장비 중 무기만)')
        }
      }
      resyncLevelState(p)
    } else {
      clearJobModifiers(p)
      resyncLevelState(p)
      tell(p, '§e[RPG직업] 직업을 해제했어요.')
    }
    return true
  }

  // ── 초기화 결과 패킷 (RpgLevel_Server_v1.js 의 rpg:resetresult 다리) ──
  function sendResetResult(p, kind, ok, msg, clearBindings) {
    if (R && R.srv && typeof R.srv.sendResetResult === 'function') {
      try { R.srv.sendResetResult(p, kind, ok, msg, clearBindings); return } catch (e0) {}
    }
    try {
      p.sendData(R.CH.RESET_RESULT, { kind: String(kind || ''), ok: ok ? 1 : 0, msg: String(msg || ''), clearBindings: clearBindings ? 1 : 0 })
    } catch (e1) { warnOnce('reset_result', e1) }
  }
  // ── 직업 초기화 (능력치 창 [직업 초기화] 버튼 · act:'job_reset') ──────────
  //   직업 초기화권 1장 소모 → 직업 '' · 스탯 0 · 전직 '' · 스킬 쿨타임/SP 초기화 · 단축키 비우기(클라).
  //   레벨은 유지된다. 직업이 없으면 소모하지 않는다.
  function performJobReset(p) {
    var cur = jobIdOf(p)
    if (!cur) {
      tell(p, '§e[RPG직업] 초기화할 직업이 없어요. (직업 초기화권은 소모되지 않았어요)')
      sendResetResult(p, 'job', false, '초기화할 직업이 없어요. (직업 초기화권은 소모되지 않았어요)', false)
      return false
    }
    if (countTicketIn(p) < 1) {
      tell(p, '§c[RPG직업] 직업 초기화권이 없어요.')
      sendResetResult(p, 'job', false, '직업 초기화권이 없어요.', false)
      return false
    }
    if (!takeOneTicket(p)) {
      tell(p, '§c[RPG직업] 직업 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.')
      sendResetResult(p, 'job', false, '직업 초기화권을 소모하지 못했어요.', false)
      return false
    }
    // 스탯 0 · 스킬 쿨타임/SP 정리 · 전직 '' — 직업 해제는 setJob('', {ticket:true}) 이 맡는다
    for (var i = 0; i < STAT_KEYS.length; i++) {
      try { p.persistentData.putInt(STAT_KEYS[i], 0) } catch (eSt) {}
    }
    clearSkillCooldowns(p)
    try {
      var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (S && S.srv && typeof S.srv.resetSkills === 'function') {
        S.srv.resetSkills(p)
      } else if (S && typeof S.allSkills === 'function') {
        // RpgSkill_Server 가 로드되기 전이거나 빠진 환경에서도 스킬 투자 키를 같은 규약으로 비운다
        var skAll = S.allSkills() || []
        for (var si = 0; si < skAll.length; si++) {
          try { p.persistentData.putInt('raks_skill_lv_' + skAll[si].id, 0) } catch (eSk0) {}
          try { p.persistentData.putLong('raks_skill_cd_' + skAll[si].id, 0) } catch (eSk1) {}
        }
        try { p.persistentData.putInt('raks_skill_sp', 0) } catch (eSk2) {}
      }
    } catch (eSp) {}
    var ok = false
    try { ok = setJob(p, '', { ticket: true }) } catch (eSet) { warnOnce('job_clear', eSet); ok = false }
    if (!ok) {
      refundTicket(p)
      tell(p, '§c[RPG직업] 직업을 초기화하지 못해 직업 초기화권을 돌려드렸어요.')
      sendResetResult(p, 'job', false, '직업을 초기화하지 못해 초기화권을 돌려드렸어요.', false)
      return false
    }
    try { R.srv.reapply(p) } catch (eRe) {}
    syncInv(p)
    tell(p, '§a[RPG직업] 직업 초기화권을 사용해 직업·스탯·전직·스킬을 모두 초기화했어요. 능력치 탭에서 직업을 다시 고르세요. (남은 직업 초기화권 ' + countTicketIn(p) + '개)')
    sendResetResult(p, 'job', true, '직업을 초기화했어요.', true)
    return true
  }
  // ── 전직 초기화 (능력치 창 [전직 초기화] 버튼 · act:'adv_reset') ──────────
  //   전직 초기화권 1장 소모 → 전직(raks_advancement)만 비운다. 기본 직업·레벨·스탯은 그대로.
  function performAdvReset(p) {
    var curAdv = chosenAdvIdOf(p)
    if (!curAdv) {
      tell(p, '§e[RPG직업] 초기화할 전직이 없어요. (전직 초기화권은 소모되지 않았어요)')
      sendResetResult(p, 'adv', false, '초기화할 전직이 없어요. (전직 초기화권은 소모되지 않았어요)', false)
      return false
    }
    if (countAdvTicketIn(p) < 1) {
      tell(p, '§c[RPG직업] 전직 초기화권이 없어요.')
      sendResetResult(p, 'adv', false, '전직 초기화권이 없어요.', false)
      return false
    }
    if (!takeOneAdvTicket(p)) {
      tell(p, '§c[RPG직업] 전직 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.')
      sendResetResult(p, 'adv', false, '전직 초기화권을 소모하지 못했어요.', false)
      return false
    }
    try { p.persistentData.putString(K_ADV, '') } catch (e1) {
      refundAdvTicket(p)
      tell(p, '§c[RPG직업] 전직을 초기화하지 못해 전직 초기화권을 돌려드렸어요.')
      sendResetResult(p, 'adv', false, '전직을 초기화하지 못해 초기화권을 돌려드렸어요.', false)
      return false
    }
    clearSkillCooldowns(p)
    clearAdvSkillInvestments(p)
    applyJob(p, true)
    resyncLevelState(p)
    tell(p, '§a[RPG직업] 전직 초기화권을 사용해 전직을 초기화했어요. 기본 직업과 레벨은 그대로예요. (남은 전직 초기화권 ' + countAdvTicketIn(p) + '개)')
    sendResetResult(p, 'adv', true, '전직을 초기화했어요.', false)
    return true
  }

  // ── 전직 8종 (advancement) — 해금 조건: Lv.20 이상 AND 1번째 보스(균사체 공포 기사왕) 처치 기록 ────
  //   · 저장: persistentData.raks_advancement (전직 id)
  //   · 보스 처치 기록: persistentData.raks_boss_cleared_spore_lord (PlayerPersisted 불리언)
  //     RpgBossSpore_Server_v1.js 가 승리 처리 때 global.RpgJob.srv.markBossCleared(winner) 를 부르면 된다.
  function chosenAdvIdOf(p) {
    var id = ''
    try { id = String(p.persistentData.getString(K_ADV) || '') } catch (e0) {}
    var a = J.advById(id)
    if (!a) return ''
    if (a.job !== jobIdOf(p)) return ''
    return a.id
  }
  function advBlockReason(p, adv) {
    var jobId = jobIdOf(p)
    if (!jobId) return '직업을 먼저 선택해 주세요.'
    if (!adv) return '그런 전직은 없어요.'
    if (adv.job !== jobId) return '지금 직업(' + (J.jobById(jobId) ? J.jobById(jobId).label : jobId) + ')의 전직이 아니에요.'
    var lv = levelOf(p)
    if (lv < ADV_UNLOCK_LEVEL) return ADV_UNLOCK_HINT + ' (현재 Lv.' + lv + ' · Lv.' + ADV_UNLOCK_LEVEL + ' 필요)'
    if (!J.hasBossCleared(p, 'spore_lord')) return ADV_UNLOCK_HINT + ' (1번째 보스 처치 기록 없음)'
    return ''
  }
  function setAdvancement(p, advId, opts) {
    var force = !!(opts && opts.force)
    var jobId = jobIdOf(p)
    if (advId === 'none' || advId === '') {
      if (!jobId) return false
      if (!force) { tell(p, '§c[RPG직업] 전직 해제는 관리자만 할 수 있어요.'); return false }
      try { p.persistentData.putString(K_ADV, '') } catch (e0) {}
      clearSkillCooldowns(p)
      clearAdvSkillInvestments(p)
      applyJob(p, true)
      resyncLevelState(p)
      tell(p, '§e[RPG직업] 전직을 해제했어요. 이제 주손 무기 자세를 따라요.')
      return true
    }
    var adv = J.advById(advId)
    if (!force) {
      var why = advBlockReason(p, adv)
      if (why) {
        tell(p, '§c[RPG직업] ' + why)
        return false
      }
    } else {
      if (!adv) return false
      if (adv.job !== jobId) { tell(p, '§c[RPG직업] 지금 직업의 전직이 아니에요.'); return false }
    }
    var cur = chosenAdvIdOf(p)
    if (cur === adv.id) {
      tell(p, '§e[RPG직업] 이미 ' + adv.label + ' 전직이에요.')
      return false
    }
    // 2026-12-24 형락님: 첫 전직은 무료 · 이미 전직한 뒤 다른 전직으로 변경할 때만 전직 초기화권 1장 소모 (OP 강제 변경은 예외)
    var changed = cur !== '' && cur !== adv.id
    if (changed && !force) {
      if (countAdvTicketIn(p) < 1) {
        var curLabel = (J.advById(cur) ? J.advById(cur).label : cur)
        tell(p, '§c[RPG직업] 전직 초기화권이 필요합니다. (현재 ' + curLabel + ' 전직 — 다른 전직으로 바꾸려면 전직 초기화권 1장이 필요해요)')
        return false
      }
      if (!takeOneAdvTicket(p)) {
        tell(p, '§c[RPG직업] 전직 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.')
        return false
      }
    }
    try { p.persistentData.putString(K_ADV, adv.id) } catch (e1) {
      warnOnce('save_adv', e1)
      if (changed && !force) refundAdvTicket(p)
      return false
    }
    clearSkillCooldowns(p)
    clearAdvSkillInvestments(p)
    applyJob(p, true)
    resyncLevelState(p)
    if (changed && !force) {
      tell(p, '§6[RPG직업] 전직 변경 완료 — ' + adv.label + ' §7(' + adv.weapon + ' · ' + adv.role + ') · 전직 초기화권 1장 사용 (남은 ' + countAdvTicketIn(p) + '장)')
    } else {
      tell(p, '§6[RPG직업] 전직 완료 — ' + adv.label + ' §7(' + adv.weapon + ' · ' + adv.role + ') · 첫 전직 무료')
    }
    tell(p, '§7' + adv.desc)
    return true
  }
  // ── 공용 브리지 — RpgBossSpore 등 다른 서버 스크립트가 부른다 ──────────────
  try {
    if (J.srv) {
      // RpgBossSpore_Server_v1.js 승리 처리에서 각 승리자에게 호출:
      //   global.RpgJob.srv.markBossCleared(winner)                // 기본 = 1번째 보스(spore_lord)
      //   global.RpgJob.srv.markBossCleared(winner, 'spore_lord')  // 키 명시
      J.srv.markBossCleared = function (p, key) {
        if (!p) return false
        var flag = J.bossFlagKey(key)
        try { p.persistentData.putBoolean(flag, true); return true } catch (e0) {}
        return false
      }
      J.srv.setBossCleared = J.srv.markBossCleared
      J.srv.hasBossCleared = function (p, key) { return J.hasBossCleared(p, key) }
      J.srv.isAdvUnlocked = function (p) { return J.isAdvUnlocked(p, levelOf(p)) }
      J.srv.advancementOf = chosenAdvIdOf
      J.srv.setAdvancement = setAdvancement
      // 직업 기본 치명타 확률 — 도적 10% + 직업 부적 3% (기존) + 방어구 세트 치명타 확률(2세트/4세트 합산).
      //   2026-12-30: 궁수도 세트 치명타를 받는다 — 기본 치명타는 0.
      //   치명타 판정은 RpgAccessory_Server(LivingDamageEvent$Pre LOW) 한 곳에서 스탯·장신구 치명타와 합산해 굴린다.
      J.srv.critBaseOf = function (p) {
        if (!p) return 0
        var cj = jobIdOf(p)
        var baseCrit = 0
        if (cj === 'rogue') {
          var ok = false
          try {
            var eqC = equippedStacks(p)
            var cInfo = gearInfoOf(eqC.charm)
            ok = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === 'rogue')
          } catch (eCBC) {}
          baseCrit = 0.10 + (ok ? 0.03 : 0)
        }
        var sbC = setBonusOf(p)
        return baseCrit + (Number(sbC.crit) || 0)
      }
      J.srv.lv20SetCountOf = lv20SetCountOf
      J.srv.setBonusOf = setBonusOf
      J.srv.beginSkillDamage = beginSkillDamage
      J.srv.endSkillDamage = endSkillDamage
      J.srv.isSkillDamage = isSkillDamage
      J.srv.migrateJob = migrateJobIfNeeded
      J.srv.jobIdOf = jobIdOf
      // Lv.5 직업 선택 해금 · 초보자 나무검 다리 (RpgLevel_Server.grantExp · 차원 이동 훅에서 호출)
      J.srv.onLevelUp = onLevelUp
      J.srv.notifyJobUnlock = notifyJobUnlock
      J.srv.starterSwordOnce = starterSwordOnce
      J.srv.jobUnlocked = function (p) { return J.isJobUnlocked(p, levelOf(p)) }
      // 도적 패시브 — 스텝/구르기 재충전 +20%. RpgCombatMotion_Server_v1 이 회피 쿨타임 계산에 쓴다(RRPG 차원 전용).
      J.srv.dodgeRechargeBonus = function (p) {
        if (!p || jobIdOf(p) !== 'rogue') return 0
        if (entityDimId(p) !== DIM) return 0
        return ROGUE_DODGE_RECHARGE
      }
      J.srv.chosenStyleOf = function (p) {
        var a = J.advById(chosenAdvIdOf(p))
        return a ? a.style : ''
      }
    }
  } catch (eSrv) { console.error(TAG + ' srv 브리지 채우기 실패: ' + eSrv) }

  // ── 파티원 목록 (RpgLevel_Server 와 같은 방식) ──────
  function partyMemberUuids(p) {
    var out = []
    if (!FTBTeamsAPI) return out
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return out
      var mgr = api.getManager()
      if (!mgr) return out
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return out
      var team = opt.get()
      if (!team || !team.isPartyTeam()) return out
      if (McTeamRank) {
        var ranks = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
        for (var i = 0; i < ranks.length; i++) {
          var map = team.getPlayersByRank(ranks[i])
          if (!map) continue
          var it = map.keySet().iterator()
          while (it.hasNext()) {
            var u = String(it.next())
            if (out.indexOf(u) < 0) out.push(u)
          }
        }
      }
      if (out.length === 0) {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) out.push(String(it2.next()))
      }
    } catch (e) { warnOnce('party', e) }
    return out
  }

  // ── 1초 점검: 보정 재적용 · 마나 회복 ─────────────────
  var tickCount = 0
  function onTick(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      applyJob(p, false)
      if (entityDimId(p) !== DIM) continue
      // RRPG 첫 입장이면 초보자 나무검 1회 지급 · Lv.5 이상인데 안내를 못 받았으면 1회 안내
      try { starterSwordOnce(p) } catch (eSt) { warnOnce('tick_starter', eSt) }
      try { notifyJobUnlock(p, false) } catch (eUn) { warnOnce('tick_unlock', eUn) }
      var jobId = jobIdOf(p)
      if (!jobId) continue
      var eq = equippedStacks(p)
      var cInfo = gearInfoOf(eq.charm)
      var charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)
      // 마나 회복 (전 직업) — 법사 지팡이 +20 최대치, 부적 회복 +50%
      if (J.usesMana(jobId)) {
        var wInfo = gearInfoOf(eq.weapon)
        var weaponOk = !!(wInfo && wInfo.slot === 0 && wInfo.job.id === jobId)
        var effM = statEffectsOf(p)
        var sbM = setBonusOf(p)
        var maxMana = J.manaMax(levelOf(p)) + (jobId === 'mage' && weaponOk ? 20 : 0) +
          (effM ? Math.round(Number(effM.manaMax) || 0) : 0) + (Number(sbM.manaMax) || 0)
        // 법사 2세트의 마나 회복(마나 회복 +1/1.5/2/초)을 더한다.
        var regen = 2 * (charmOk ? 1.5 : 1) + (effM ? Number(effM.manaRegen) || 0 : 0) + (Number(sbM.manaRegen) || 0)
        // 2026-12-22 전 직업 마나 통일: 예전에 마나 키가 없던 물리 직업은 첫 점검 때 최대치로 채운다
        if (!hasManaKey(p)) setMana(p, maxMana)
        var cur = manaOf(p)
        if (cur < maxMana) setMana(p, Math.min(maxMana, cur + regen))
        else if (cur > maxMana) setMana(p, maxMana)
      }
    }
  }

  // ── 피해 보정 (패시브 · 궁수 활 제한) ────────────────────────────
  function damageOf(event) {
    var v = NaN
    try { v = Number(event.getDamage()) } catch (e) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.damage) } catch (e2) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamage(event, value) {
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }
  function onBeforeHurt(event) {
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var dmg = damageOf(event)
    if (!(dmg > 0)) return
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    var attacker = null
    var direct = null
    if (source) {
      try { attacker = source.getEntity() } catch (e4) {}
      try { direct = source.getDirectEntity() } catch (e5) {}
    }

    // 맞는 쪽: 전사 + 방패 착용 시 -15% · 방어구 세트 '받는 피해 -%' (전사 4세트 등 · RRPG)
    if (isPlayerLike(target)) {
      if (jobIdOf(target) === 'warrior' && hasShield(target)) {
        dmg = dmg * 0.85
        setDamage(event, dmg)
      }
      var tSet = setBonusOf(target)
      var tRed = Number(tSet.damageReduction) || 0
      if (tRed > 0) {
        if (tRed > 0.9) tRed = 0.9
        dmg = dmg * (1 - tRed)
        setDamage(event, dmg)
      }
    }
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    var jobId = jobIdOf(attacker)
    var eq = equippedStacks(attacker)
    var isProjectile = !!direct && direct !== attacker

    // 궁수 활 제한 — 발사 시점 꼬리표(RpgWeapon_Server) 기준. 꼬리표 없으면 기존 주손 판정 폴백.
    //   궁수 기본 활(kubejs:archer_bow)은 바닐라 활 표식(minecraft:bow)과 같은 궁수 활 보너스(+2·레벨 곡선)를 받는다.
    //   커스텀 RPG 활 8종은 기존 규칙(stampItem == minecraft:bow 만 활 보너스)을 그대로 유지한다.
    var stampItem = ''
    var stampJob = ''
    if (isProjectile) {
      try {
        var spd = direct.persistentData
        if (spd && spd.getInt('raks_weapon_stamp') === 1) {
          stampItem = String(spd.getString('raks_weapon_item') || '')
          stampJob = String(spd.getString('raks_weapon_job') || '')
        }
      } catch (eStamp) {}
    }
    var firedArcherBow = stampItem ? (stampItem === 'minecraft:bow' || stampItem === 'kubejs:archer_bow') : isArcherBow(eq.weapon)
    var firedJob = stampItem ? stampJob : jobId
    if (isProjectile && firedArcherBow && firedJob !== 'archer') {
      setDamage(event, Math.min(dmg, 1))
      return
    }
    if (!jobId) return
    var cInfo = gearInfoOf(eq.charm)
    var charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)

    if (jobId === 'rogue') {
      // 치명타(도적 기본 10% + 부적 3% + 스탯·장신구 + 세트)는 RpgAccessory_Server 의 LivingDamageEvent$Pre 한 곳에서 합산해 굴린다 (2026-12-24 2차)
    } else if (jobId === 'archer' && isProjectile) {
      var dx = Number(target.x) - Number(attacker.x)
      var dy = Number(target.y) - Number(attacker.y)
      var dz = Number(target.z) - Number(attacker.z)
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
      // ① 원거리 감쇠(2027-01-01) — 0~12블록 100% · 13~20블록 -2%/블록 · 21블록+ -4%/블록 (최소 50%)
      //   거리 배율은 여기서 한 번만 · 부적(궁수 부적 +5%)은 거리 감쇠 뒤에 곱한다 · 세트 '원거리 피해 +%'는 아래 sm 에서 한 번 더 곱한다(이중 적용 없음).
      var distMul = J.archerDistMult(dist)
      var mult = distMul * (charmOk ? 1.05 : 1)
      var bonus = firedArcherBow ? (J.jobById('archer').weaponBonus + R.weaponCurveBonus(levelOf(attacker), J.jobById('archer').weaponBonus)) : 0
      dmg = dmg * mult + bonus
      setDamage(event, dmg)
    }
    // 방어구 세트 공격 보너스 — 스킬 피해 / 원거리 피해 / 근접 피해 / 백어택 피해 (RRPG · 해당 직업 세트 활성 시)
    //   스킬은 RpgSkill/RpgMageCast hurtTarget 이 표시한 스킬 피해 표식으로 구분한다(평타 근접 보너스와 이중 적용 없음).
    var aSet = setBonusOf(attacker)
    var sm = 1
    var isSkillNow = isSkillDamage()
    if (isSkillNow) sm *= 1 + (Number(aSet.skillDmg) || 0)
    else if (isProjectile) sm *= 1 + (Number(aSet.rangedDmg) || 0)
    else sm *= 1 + (Number(aSet.meleeDmg) || 0)
    var backBonus = Number(aSet.backDmg) || 0
    if (backBonus > 0 && isBehindTarget(attacker, target)) sm *= 1 + backBonus
    if (Math.abs(sm - 1) > 0.0000001) {
      dmg = dmg * sm
      setDamage(event, dmg)
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(R.CH.REQUEST, function (event) {
      safe('request', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p || !isPlayerLike(p)) return
        var data = null
        try { data = event.data } catch (e1) { return }
        var act = nbtStr(data, 'act')
        if (act === 'job') {
          // 직업은 처음 한 번만 — 이미 직업이 있으면 일반 선택 요청을 거부한다
          var cur = jobIdOf(p)
          if (cur) {
            var curJob = J.jobById(cur)
            tell(p, '§c[RPG직업] 이미 ' + (curJob ? curJob.label : cur) + '이에요. 직업 변경은 능력치 창의 [직업 초기화] 버튼으로 직업을 초기화한 뒤 다시 선택하세요.')
            return
          }
          setJob(p, nbtStr(data, 'stat'), null)
          return
        }
        if (act === 'job_reset') {
          performJobReset(p)
          return
        }
        if (act === 'adv_reset') {
          performAdvReset(p)
          return
        }
        if (act === 'advance') {
          setAdvancement(p, nbtStr(data, 'stat'), null)
          return
        }
      })
    })
  } catch (eReg1) { console.error(TAG + ' NetworkEvents.dataReceived 등록 실패: ' + eReg1) }

  try {
    EntityEvents.beforeHurt(function (event) {
      safe('hurt', function () { onBeforeHurt(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg2) }

  // 차원 이동 즉시 — RRPG 에 들어오는 순간 초보자 나무검 지급(1초 틱 기다리지 않음)
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', function (event) {
      safe('dim_change', function () {
        var p = null
        try { p = event.getEntity() } catch (e0) {}
        if (!p) { try { p = event.player } catch (e1) {} }
        if (!p) return
        applyJob(p, true)
        var inDim = entityDimId(p) === DIM
        if (!inDim) {
          try {
            var to = event.getTo()
            var toId = ''
            try { toId = (to && typeof to.location === 'function') ? String(to.location()) : String(to) } catch (eT) { toId = String(to) }
            if (toId.indexOf('rrpg') >= 0) inDim = true
          } catch (e2) {}
        }
        if (!inDim) return
        starterSwordOnce(p, true)
        notifyJobUnlock(p, false)
      })
    })
  } catch (eRegDim) { console.error(TAG + ' PlayerChangedDimensionEvent 등록 실패: ' + eRegDim) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () { if (event.player) applyJob(event.player, true) })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg3) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () { if (event.player) applyJob(event.player, true) })
    })
  } catch (eReg4) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg4) }

  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 20 !== 0) return
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (server) onTick(server)
      })
    })
  } catch (eReg5) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg5) }

  // OP 명령어 — 테스트/운영용
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var EA = loadClass('net.minecraft.commands.arguments.EntityArgument')
      var SArg = loadClass('com.mojang.brigadier.arguments.StringArgumentType')
      if (!EA || !SArg) return
      var root = C.literal('RPG직업')
      root.requires(function (source) { return source.hasPermission(2) })
      root.then(C.argument('target', EA.player())
        .then(C.argument('job', SArg.word())
          .executes(function (ctx) {
            var p = null
            try { p = EA.getPlayer(ctx, 'target') } catch (e0) {}
            if (!p) { try { p = ctx.source.player } catch (e1) {} }
            if (!p) return 0
            var jobId = ''
            try { jobId = String(SArg.getString(ctx, 'job') || '') } catch (e2) {}
            if (jobId === 'none') jobId = ''
            if (jobId && !J.jobById(jobId)) {
              tell(p, '§c[RPG직업] warrior · rogue · archer · mage · none 중 하나예요. (도사는 없어졌어요)')
              return 0
            }
            return setJob(p, jobId, { force: true, noGrant: true }) ? 1 : 0
          })))
      event.register(root)
      // OP 전직 강제 — /RPG전직 <플레이어> <guardian|berserker|assassin|dualist|ranger|sniper|elementalist|priest|none>
      //   시험용: 해금 조건(Lv.20 + 보스 처치)을 무시하고 지금 직업의 전직으로 설정한다.
      var root2 = C.literal('RPG전직')
      root2.requires(function (source) { return source.hasPermission(2) })
      root2.then(C.argument('target', EA.player())
        .then(C.argument('adv', SArg.word())
          .executes(function (ctx2) {
            var p2 = null
            try { p2 = EA.getPlayer(ctx2, 'target') } catch (e3) {}
            if (!p2) { try { p2 = ctx2.source.player } catch (e4) {} }
            if (!p2) return 0
            var advId = ''
            try { advId = String(SArg.getString(ctx2, 'adv') || '') } catch (e5) {}
            if (advId === 'none') return setAdvancement(p2, 'none', { force: true }) ? 1 : 0
            var advDef = J.advById(advId)
            if (!advDef) {
              tell(p2, '§c[RPG직업] guardian · berserker · assassin · dualist · ranger · sniper · elementalist · priest · none 중 하나예요.')
              return 0
            }
            if (advDef.job !== jobIdOf(p2)) {
              tell(p2, '§c[RPG직업] ' + advDef.label + ' 은(는) ' + (J.jobById(advDef.job) ? J.jobById(advDef.job).label : advDef.job) + ' 전직이에요. 먼저 직업을 맞추세요.')
              return 0
            }
            return setAdvancement(p2, advId, { force: true }) ? 1 : 0
          })))
      event.register(root2)
    })
  } catch (eReg6) { console.error(TAG + ' 명령어 등록 실패: ' + eReg6) }

  console.info(TAG + ' 로드 완료 — 직업 4종(전사·도적·궁수·법사) · 직업 선택 Lv.5 해금 · 초보자 나무검 첫 입장 1회 지급 · 전직 8종(수호기사/광전사 · 암살자/쌍검사 · 레인저/저격수 · 원소술사/성직자) · Lv.20+1번째 보스 처치 후 해금')
})()
