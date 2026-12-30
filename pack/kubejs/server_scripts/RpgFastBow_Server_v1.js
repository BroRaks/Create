// kubejs/server_scripts/RpgFastBow_Server_v1.js
// 🏹 RRPG 활 차징 없는 즉시 연사 — 서버 (2026-12-22 · 2026-12-24 보스 차원 포함·Start 보조 차단)
//   필요: startup_scripts/RpgBowSpeed_Shared_v1.js (활별 공격속도 표 · 간격식 · RRPG 차원 판정 · global.RpgBowSpeed)
//         startup_scripts/RpgWeapon_Shared_v1.js (직업·레벨 제한 · global.RpgWeapon)
//
// ── 무엇을 하나 (RRPG 차원 kubejs:rrpg · kubejs:rrpg_boss 안에서만) ──
//   · 활(BowItem 전체 — 바닐라 활 · 커스텀 활 8종 · BowItem 을 상속한 모드 활)을 우클릭하면
//     차징을 기다리지 않고 그 자리에서 화살을 즉시 발사한다.
//       속력 2.9 (바닐라 풀차지 3.0 수준) · 부정확도 0.8 (바닐라 풀차지 1.0 보다 약간 정확) ·
//       풀차지 크리티컬 표시(setCritArrow true) · 사운드 SoundEvents.ARROW_SHOOT (바닐라 풀차지 음높이).
//   · 우클릭을 꾹 누르고 있으면(client 가 rrpg:fastbow_hold 를 보내는 동안) 활별 공격속도 간격마다 계속 발사한다.
//   · 발사 간격 = 활별 기본 간격(RpgBowSpeed.BOWS) ÷ 플레이어 공격속도 비율
//       비율 = ATTACK_SPEED 속성 총합 ÷ (4.0 + 손에 든 활 고유 공격속도 몫) → 0.6 ~ 1.8 클램프
//         (바닐라 활 ÷ 4.0 · 커스텀 활 ÷ spd — RpgBowSpeed.ratioFromAttackSpeed)
//       간격은 260 ~ 750ms 로 클램프(최소 하한 · 최대 상한).
//       같은 플레이어 UUID 의 마지막 발사 시각(Date.now ms) 기준이라 활을 바꿔도 공속이 겹쳐 빨라지지 않는다.
//   · 화살은 바닐라와 같은 규칙을 지킨다(화살 없이 쏘기 없음):
//       · 인벤토리/왼손의 화살(Player.getProjectile) 1발을 소비하고 발사.
//       · 없으면 액션바 "화살이 필요해요." (1.2초에 한 번) · 발사하지 않음 · 차징도 시작하지 않음.
//       · 크리에이티브 또는 활에 infinity 인챈트 → 화살을 소비하지 않고 · 화살 pickup = CREATIVE_ONLY.
//       · 일반 발사 화살 pickup = ALLOWED(바닐라 활과 같음).
//   · 활은 바닐라처럼 1발마다 내구도 1 감소(ItemStack.hurtAndBreak — unbreaking·크리에이티브 보호는 바닐라가 처리).
//   · 직업·레벨 제한(RpgWeapon.restrictionOfHand)이 걸린 활은 발사하지 않는다.
//     (차단과 액션바 안내는 기존 RpgWeapon_Server_v1.js 가 그대로 맡는다 — 여기서는 아무것도 하지 않는다)
//   · 바닐라 활 사용(차징)은 시작하지 않는다 — RightClickItem 을 취소해 이중 발사를 막는다.
//   · 보조 차단: RRPG 차원 플레이어가 활로 바닐라 '사용'(차징)을 시작하려 하면 LivingEntityUseItemEvent$Start 도 취소한다
//     (다른 경로·모드로 차징이 시작될 때도 이중 발사·차징이 없게).
//   · RightClickItem 은 'LOWEST' 우선순위 — 궁수 웅크림 관통 사격·공중 다중 사격(RpgSkill_Server)이 먼저 처리해
//     스킬이 발동되면(이벤트 취소) 이 스크립트는 화살을 따로 쏘지 않는다. 스킬이 못 나가면 평소처럼 즉시 발사.
//   · 생활 월드(오버월드·네더·엔더 등 RRPG 밖 차원)에서는 아무것도 하지 않는다 — 바닐라 차징 활 그대로.
//   · 클라이언트(예측) 차징 차단은 client_scripts/RpgFastBow_Client_v1.js 가 RightClickItem·LivingEntityUseItemEvent$Start 를
//     취소해 맡는다. 클라이언트 RightClickItem 취소 뒤에도 사용 패킷은 서버로 오므로(NeoForge MultiPlayerGameMode.useItem)
//     서버의 이 핸들러가 그대로 즉시 발사한다.
//
// ── 화살 피해 흐름 ───────────────────────────────────────────────
//   · 화살 생성 순서는 바닐라 BowItem.shoot 과 같다: Arrow(level, player, 화살1발, 활) →
//     shootFromRotation(player, xRot, yRot, 0, 속력, 부정확도) → addFreshEntity.
//   · Arrow 생성자의 무기 스택(활)이 power·punch·flame 등 바닐라 활 인챈트 계산에 그대로 쓰인다.
//   · 스폰 때 RpgWeapon_Server_v1.js 의 꼬리표(raks_weapon_stamp)가 붙고, 피해 시점
//     RpgGearStats_Server_v1.js 가 RRPG 원거리 기본치로 다시 계산한다 — 바닐라 활 화살과 같은 흐름.
//   · 화살 persistentData 에 raks_fastbow=1 을 박아 둔다(이 스크립트가 쏜 화살 식별).
//
// ── rrpg:fastbow_hold ────────────────────────────────────────────
//   · client_scripts/RpgFastBow_Client_v1.js 가 우클릭을 누르고 있는 동안만 보내는 신호(누름/뗌 변화 시 1회).
//   · 서버는 신호를 그대로 믿지 않고 매 틱 차원·생존·주손 활·직업/레벨 제한·화살·쿨타임을 다시 확인한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · cancel 은 try/catch 밖에서.
(function () {
  var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
  if (!BS) {
    console.error('[RRPG빠른활] kubejs/startup_scripts/RpgBowSpeed_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG빠른활]'
  var CH_HOLD = 'rrpg:fastbow_hold'
  var K_FAST = 'raks_fastbow'
  var ARROW_SPEED = 2.9
  var ARROW_INACCURACY = 0.8
  var MSG_NO_ARROW = '§c화살이 필요해요.'
  var MSG_NO_ARROW_MS = 1200

  var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null

  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var BowItemCls = loadClass('net.minecraft.world.item.BowItem')
  var ArrowCls = loadClass('net.minecraft.world.entity.projectile.Arrow')
  var PickupCls = loadClass('net.minecraft.world.entity.projectile.AbstractArrow$Pickup')
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var EquipmentSlotCls = loadClass('net.minecraft.world.entity.EquipmentSlot')
  var SoundEventsCls = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSourceCls = loadClass('net.minecraft.sounds.SoundSource')
  var ItemStackCls = loadClass('net.minecraft.world.item.ItemStack')
  var ItemsCls = loadClass('net.minecraft.world.item.Items')
  var EnchantmentHelperCls = loadClass('net.minecraft.world.item.enchantment.EnchantmentHelper')
  var EnchantmentsCls = loadClass('net.minecraft.world.item.enchantment.Enchantments')
  var DataComponentsCls = loadClass('net.minecraft.core.component.DataComponents')
  var ItemEnchantmentsCls = loadClass('net.minecraft.world.item.enchantment.ItemEnchantments')

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return undefined }
  }

  // ── 공통 판정 (RpgWeapon_Server_v1.js 와 같은 방식) ──────────────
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
    try { d = BS.normalizeDim(d) } catch (eN) {}
    return d
  }
  // RRPG 차원(kubejs:rrpg · 보스 전용 kubejs:rrpg_boss) 판정 — 기준은 startup 공용 표(BS.RRPG_DIMS)
  function inRrpg(ent) {
    return BS.isRrpgDim(entityDimId(ent))
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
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
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    return ''
  }
  function playerKey(p) {
    return uuidStr(p) || playerName(p)
  }
  function playerOf(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) {}
    if (!p) { try { p = event.entity } catch (e1) {} }
    if (!p) { try { p = event.player } catch (e2) {} }
    return p
  }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }
  function stackEmpty(st) {
    if (!st) return true
    try { if (typeof st.isEmpty === 'function') return !!st.isEmpty() } catch (e0) {}
    try { if (typeof st.getCount === 'function') return Number(st.getCount()) <= 0 } catch (e1) {}
    return false
  }
  function eventHand(event) {
    var h = ''
    try { h = String(event.getHand()) } catch (e0) {}
    if (!h) { try { h = String(event.hand) } catch (e1) {} }
    return h.toUpperCase().indexOf('OFF') >= 0 ? 'off' : 'main'
  }
  function handStack(p, hand) {
    var st = null
    try { st = hand === 'off' ? p.offHandItem : p.mainHandItem } catch (e0) { st = null }
    if (!st) {
      try { st = hand === 'off' ? p.getOffhandItem() : p.getMainHandItem() } catch (e1) { st = null }
    }
    return st
  }

  // ── 활 판정 ──────────────────────────────────────────────────────
  function isBowItem(item) {
    if (!item) return false
    if (BowItemCls) {
      try { if (item instanceof BowItemCls) return true } catch (e1) {}
    }
    return false
  }
  function isBowStack(st) {
    if (stackEmpty(st)) return false
    var item = null
    try { item = st.getItem() } catch (e0) { item = null }
    if (item && isBowItem(item)) return true
    // instanceof 가 안 되는 환경(목 등)에서는 알려진 활 ID 로 폴백
    var id = stackId(st)
    return !!id && BS.isKnownBowId(id)
  }

  // ── 직업·레벨 제한 (RpgWeapon_Shared) ────────────────────────────
  function restrictionOfHand(p, hand) {
    if (!W || typeof W.restrictionOfHand !== 'function') return null
    try { return W.restrictionOfHand(p, hand === 'off' ? 'off' : 'main') } catch (e) { warnOnce('restrict', e); return null }
  }

  // ── 공격속도 (ATTACK_SPEED) — 활별 기본 간격 × 플레이어 민첩 비율 ──
  function attackSpeedTotal(p) {
    var holder = null
    try { holder = AttributesCls ? AttributesCls.ATTACK_SPEED : null } catch (e0) {}
    if (!holder) return 0
    try {
      var v1 = Number(p.getAttributeValue(holder))
      if (isFinite(v1) && v1 > 0) return v1
    } catch (e1) {}
    try {
      var v2 = Number(p.getAttributeTotalValue(holder))
      if (isFinite(v2) && v2 > 0) return v2
    } catch (e2) {}
    return 0
  }
  function intervalForPlayer(p, bowId) {
    var base = BS.baseMsOf(bowId)
    var total = attackSpeedTotal(p)
    if (!(total > 0)) return BS.intervalFor(base, 1)
    return BS.intervalFor(base, BS.ratioFromAttackSpeed(total, BS.itemDeltaOf(bowId)))
  }

  // ── 화살 · 인챈트 ────────────────────────────────────────────────
  function isCreative(p) {
    try { if (typeof p.isCreative === 'function') return !!p.isCreative() } catch (e1) {}
    try { if (p.abilities && p.abilities.instabuild) return true } catch (e2) {}
    try { if (typeof p.hasInfiniteMaterials === 'function' && p.hasInfiniteMaterials()) return true } catch (e3) {}
    return false
  }
  function holderIdOf(h) {
    if (!h) return ''
    try { var s = h.getRegisteredName(); if (s) return String(s) } catch (e1) {}
    try {
      var k = h.unwrapKey()
      if (k && typeof k.isPresent === 'function' && k.isPresent()) return String(k.get().location())
    } catch (e2) {}
    return ''
  }
  // 활에 infinity 인챈트가 있는지.
  //   1) DataComponents.ENCHANTMENTS 읽기 — Forge_Server_v9.js 가 실게임에서 쓰는 1.21.1 API(단일 출처)
  //   2) EnchantmentHelper — Enchantments.INFINITY(1.21.1 은 ResourceKey) 를 레지스트리 Holder 로 바꿀 수 있을 때만
  function hasInfinity(p, stack) {
    if (!stack) return false
    try {
      if (DataComponentsCls && ItemEnchantmentsCls) {
        var got = stack.getOrDefault(DataComponentsCls.ENCHANTMENTS, ItemEnchantmentsCls.EMPTY)
        if (got) {
          var it = got.keySet().iterator()
          while (it.hasNext()) {
            var h = it.next()
            if (holderIdOf(h) === 'minecraft:infinity') return Number(got.getLevel(h)) > 0
          }
        }
      }
    } catch (e1) {}
    try {
      if (EnchantmentHelperCls && EnchantmentsCls) {
        var infRef = EnchantmentsCls.INFINITY
        var holder = null
        try {
          var srv = p ? p.server : null
          var ra = (srv && typeof srv.registryAccess === 'function') ? srv.registryAccess() : null
          var RegCls = loadClass('net.minecraft.core.registries.Registries')
          if (ra && RegCls) {
            var reg = ra.registryOrThrow(RegCls.ENCHANTMENT)
            var opt = reg.getHolder(infRef)
            if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) holder = opt.get()
          }
        } catch (eReg) { holder = null }
        if (!holder) holder = infRef
        var lvl = Number(EnchantmentHelperCls.getItemEnchantmentLevel(holder, stack))
        if (lvl > 0) return true
      }
    } catch (e2) {}
    return false
  }
  // 인벤토리/왼손 화살 — 바닐라 Player.getProjectile 과 같은 규칙(크리에이티브면 가상 화살 스택)
  function ammoOf(p, bowStack) {
    var st = null
    try { st = p.getProjectile(bowStack) } catch (e1) { st = null }
    if (st && !stackEmpty(st)) return st
    // 폴백: getProjectile 이 없는 환경 — 인벤토리에서 화살 모양 ID 를 찾는다
    try {
      var inv = p.inventory
      if (inv && typeof inv.getContainerSize === 'function') {
        var n = Number(inv.getContainerSize())
        for (var i = 0; i < n; i++) {
          var it = inv.getItem(i)
          if (!it || stackEmpty(it)) continue
          var id = stackId(it)
          if (id === 'minecraft:arrow' || id === 'minecraft:spectral_arrow' || id === 'minecraft:tipped_arrow') return it
        }
      }
    } catch (e2) {}
    return null
  }
  function copyOne(st) {
    var one = null
    try { one = st.copyWithCount(1) } catch (e1) { one = null }
    if (!one) {
      try { one = st.copy(); if (one && typeof one.setCount === 'function') one.setCount(1) } catch (e2) { one = null }
    }
    return one || st
  }
  function makeVirtualArrow() {
    try {
      if (ItemStackCls && ItemsCls) return new ItemStackCls(ItemsCls.ARROW)
    } catch (e1) {}
    return null
  }

  // ── 사운드 · 내구도 ──────────────────────────────────────────────
  function playShootSound(lv, p) {
    try {
      if (!SoundEventsCls) return
      var ev = SoundEventsCls.ARROW_SHOOT
      if (!ev) return
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e1) {}
      if (!ev) return
      var src = SoundSourceCls ? SoundSourceCls.PLAYERS : null
      // 바닐라 BowItem 풀차지 음높이: 1 / (0.8~1.2) + 0.5
      var pitch = 1.0 / (Math.random() * 0.4 + 1.2) + 0.5
      var x = Number(p.getX()), y = Number(p.getY()), z = Number(p.getZ())
      if (lv && typeof lv.playSound === 'function') {
        // 🔊 18번 사운드 믹서: '보스 / 전투' 배율 (실패 시 원래 브로드캐스트)
        try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.srv && typeof ra.srv.playAt === 'function' && ra.srv.playAt(lv, x, y, z, ev, src, 1.0, pitch, 'boss')) return } catch (eRa) {}
        lv.playSound(null, x, y, z, ev, src, 1.0, pitch)
        return
      }
      if (typeof p.playNotifySound === 'function') p.playNotifySound(ev, src, 1.0, pitch)
    } catch (e2) {}
  }
  function damageBow(bowStack, p, hand) {
    try {
      var slot = null
      if (EquipmentSlotCls) slot = (hand === 'off') ? EquipmentSlotCls.OFFHAND : EquipmentSlotCls.MAINHAND
      if (slot && typeof bowStack.hurtAndBreak === 'function') { bowStack.hurtAndBreak(1, p, slot); return }
    } catch (e1) {}
    try { if (typeof bowStack.hurtAndBreak === 'function') bowStack.hurtAndBreak(1, p) } catch (e2) {}
  }

  // ── 화살 없음 안내 ───────────────────────────────────────────────
  var MSG_AT = {}
  function notifyNoArrow(p, now) {
    var uid = playerKey(p)
    if (!uid) return
    var last = MSG_AT[uid] || 0
    if (now - last < MSG_NO_ARROW_MS) return
    MSG_AT[uid] = now
    try { p.displayClientMessage(Text.of(MSG_NO_ARROW), true) } catch (e) {}
  }

  // ── 실제 발사 ────────────────────────────────────────────────────
  //   반환: 'fired' | 'noarrow' | 'fail'
  function fireArrow(p, bowStack, hand, now) {
    var lv = null
    try { lv = p.level } catch (e0) { lv = null }
    if (!lv || !ArrowCls) { warnOnce('arrow_cls', 'Arrow 클래스를 찾지 못했습니다'); return 'fail' }
    var creative = isCreative(p)
    var inf = hasInfinity(p, bowStack)
    var ammo = ammoOf(p, bowStack)
    if (!ammo) {
      if (creative) ammo = makeVirtualArrow()
      if (!ammo) { notifyNoArrow(p, now); return 'noarrow' }
    }
    var arrowItem = copyOne(ammo)
    var arrow = null
    try { arrow = new ArrowCls(lv, p, arrowItem, bowStack) } catch (eA) { warnOnce('arrow_new', eA); arrow = null }
    if (!arrow) return 'fail'
    // 풀차지 표시(크리티컬 파티클)
    try { arrow.setCritArrow(true) } catch (eC) {}
    // 화살 줍기: 크리에이티브/무한 = CREATIVE_ONLY · 일반 = ALLOWED (바닐라 활과 같음)
    try {
      if (PickupCls) arrow.pickup = (creative || inf) ? PickupCls.CREATIVE_ONLY : PickupCls.ALLOWED
    } catch (eP) {}
    try { arrow.persistentData.putInt(K_FAST, 1) } catch (ePD) {}
    // 바닐라 BowItem.shootProjectile 과 같은 방향(시선) · 속력 · 부정확도
    try {
      var xr = NaN, yr = NaN
      try { if (typeof p.getPitch === 'function') xr = Number(p.getPitch()) } catch (eXA) {}
      if (!isFinite(xr)) { try { if (typeof p.getXRot === 'function') xr = Number(p.getXRot()) } catch (eXB) {} }
      try { if (typeof p.getYaw === 'function') yr = Number(p.getYaw()) } catch (eYA) {}
      if (!isFinite(yr)) { try { if (typeof p.getYRot === 'function') yr = Number(p.getYRot()) } catch (eYB) {} }
      if (!isFinite(xr)) xr = 0
      if (!isFinite(yr)) yr = 0
      arrow.shootFromRotation(p, xr, yr, 0.0, ARROW_SPEED, ARROW_INACCURACY)
    } catch (eS) { warnOnce('shoot', eS) }
    try { lv.addFreshEntity(arrow) } catch (eAdd) { warnOnce('add', eAdd); return 'fail' }
    // 화살 1발 소비 — 크리에이티브/무한은 소비하지 않는다
    if (!creative && !inf) {
      try { ammo.shrink(1) } catch (eSh) {}
    }
    playShootSound(lv, p)
    damageBow(bowStack, p, hand)
    return 'fired'
  }

  // ── 쿨타임 (플레이어 UUID 별 마지막 발사 시각 · 간격은 지금 든 활의 공속) ──
  var LAST_SHOT = {}
  function nowMs() { return Date.now() }
  function cooldownLeft(p, bowId, now) {
    var uid = playerKey(p)
    if (!uid) return 0
    var last = LAST_SHOT[uid]
    if (last === undefined || last === null) return 0
    var ms = intervalForPlayer(p, bowId)
    var left = ms - (now - last)
    return left > 0 ? left : 0
  }
  function addVanillaCooldown(p, bowStack, ms) {
    try {
      var item = bowStack.getItem()
      var cd = p.getCooldowns()
      var ticks = BS.ticksOf(ms)
      if (cd && typeof cd.addCooldown === 'function' && item) cd.addCooldown(item, ticks)
    } catch (e1) {}
  }
  //   반환: 'fired' | 'cooldown' | 'blocked' | 'noarrow' | 'fail'
  function tryShoot(p, bowStack, hand, now) {
    var bowId = stackId(bowStack)
    if (!bowId) return 'fail'
    // 직업·레벨 제한 — 걸린 활은 쏘지 않는다(차단·안내는 RpgWeapon_Server 담당)
    var r = restrictionOfHand(p, hand)
    if (r) return 'blocked'
    if (cooldownLeft(p, bowId, now) > 0) return 'cooldown'
    var res = fireArrow(p, bowStack, hand, now)
    if (res === 'fired') {
      var uid = playerKey(p)
      if (uid) LAST_SHOT[uid] = now
      addVanillaCooldown(p, bowStack, intervalForPlayer(p, bowId))
    }
    return res
  }

  // ── 우클릭 (PlayerInteractEvent$RightClickItem) ──────────────────
  //   RRPG 차원의 활이면 여기서 즉시 발사하고 바닐라 활 사용(차징)을 취소한다.
  //   'LOWEST' 우선순위로 등록해 같은 이벤트의 다른 시스템이 먼저 처리한다:
  //     · RpgWeapon_Server : 직업/레벨 제한 활 차단·안내
  //     · RpgSkill_Server  : 궁수 웅크림 관통 사격 · 공중 다중 사격 (스킬 발동 시 event 취소)
  //     · RpgGearStats     : 바닐라 장비 레벨 제한 차단
  //   앞선 시스템이 이벤트를 취소했으면(스킬 발동·차단) 여기서는 아무것도 하지 않는다.
  //   스킬이 쿨타임·마나 등으로 발동하지 못해 취소되지 않았으면 평소처럼 즉시 발사한다.
  function isEventCanceled(event) {
    if (!event) return false
    try { if (typeof event.isCanceled === 'function' && event.isCanceled()) return true } catch (e1) {}
    try { if (event.canceled === true) return true } catch (e2) {}
    return false
  }
  function onRightClickItem(event) {
    if (isEventCanceled(event)) return { cancel: false, result: 'canceled' }
    var p = playerOf(event)
    if (!p || !isPlayerLike(p)) return { cancel: false, result: 'none' }
    if (!inRrpg(p)) return { cancel: false, result: 'none' }
    var hand = eventHand(event)
    var st = handStack(p, hand)
    if (!isBowStack(st)) return { cancel: false, result: 'none' }
    var r = restrictionOfHand(p, hand)
    if (r) return { cancel: false, result: 'blocked' }
    var now = nowMs()
    var res = safe('rc_shoot', function () { return tryShoot(p, st, hand, now) })
    return { cancel: true, result: res || 'fail' }
  }

  // ── 누르고 있기 (rrpg:fastbow_hold) ──────────────────────────────
  var HOLD = {}
  function nbtOn(data) {
    if (!data) return 0
    try { if (typeof data.getInt === 'function') return Number(data.getInt('on')) || 0 } catch (e1) {}
    try { var v = Number(data.on); return isFinite(v) ? v : 0 } catch (e2) {}
    try { if (typeof data.get === 'function') return Number(data.get('on')) || 0 } catch (e3) {}
    return 0
  }
  function onHoldPacket(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p) return
    var uid = playerKey(p)
    if (!uid) return
    var data = null
    try { data = event.data } catch (e1) { data = null }
    if (nbtOn(data) > 0) HOLD[uid] = 1
    else delete HOLD[uid]
  }
  function isAlivePlayer(p) {
    try { if (typeof p.isAlive === 'function' && !p.isAlive()) return false } catch (e1) {}
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return false } catch (e2) {}
    return true
  }
  function onPlayerTick(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p) return
    var uid = playerKey(p)
    if (!uid || !HOLD[uid]) return
    if (!isAlivePlayer(p)) { delete HOLD[uid]; return }
    if (!inRrpg(p)) return
    var st = handStack(p, 'main')
    if (!isBowStack(st)) return
    var now = nowMs()
    safe('hold_shoot', function () { tryShoot(p, st, 'main', now) })
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  var EVENT_RC_ITEM = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem'
  var rcHandler = function (event) {
    var res = null
    safe('rc_item', function () { res = onRightClickItem(event) })
    if (res && res.cancel) event.setCanceled(true)
  }
  try {
    NativeEvents.onEvent('LOWEST', EVENT_RC_ITEM, rcHandler)
  } catch (eReg1a) {
    try {
      NativeEvents.onEvent(EVENT_RC_ITEM, rcHandler)
    } catch (eReg1) { console.error(TAG + ' RightClickItem 등록 실패: ' + eReg1) }
  }

  // ── 보조 차단 — 바닐라 활 사용(차징) 시작 (LivingEntityUseItemEvent$Start) ──
  //   RightClickItem 취소가 이미 서버 차징을 막지만, 다른 경로로 startUsingItem 이 불릴 때도
  //   RRPG 차원 플레이어의 활만 '사용' 시작을 취소한다(생활 월드·몹·다른 아이템은 그대로).
  function onUseItemStart(event) {
    var ent = null
    try { ent = event.getEntity() } catch (e0) {}
    if (!ent || !isPlayerLike(ent)) return false
    if (!inRrpg(ent)) return false
    var st = null
    try { st = event.getItem() } catch (e1) { st = null }
    if (!st) { try { st = handStack(ent, eventHand(event)) } catch (e2) { st = null } }
    if (!isBowStack(st)) return false
    return true
  }
  try {
    var EVENT_USE_START = 'net.neoforged.neoforge.event.entity.living.LivingEntityUseItemEvent$Start'
    NativeEvents.onEvent('LOWEST', EVENT_USE_START, function (event) {
      var cancel = false
      safe('use_start', function () { cancel = onUseItemStart(event) })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg5) { console.error(TAG + ' LivingEntityUseItemEvent$Start 등록 실패: ' + eReg5) }

  try {
    NetworkEvents.dataReceived(CH_HOLD, function (event) {
      safe('hold_packet', function () { onHoldPacket(event) })
    })
  } catch (eReg2) { console.error(TAG + ' ' + CH_HOLD + ' 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.tick(function (event) {
      safe('tick', function () { onPlayerTick(event) })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg3) }

  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        var uid = p ? playerKey(p) : ''
        if (uid) { delete HOLD[uid]; delete LAST_SHOT[uid] }
      })
    })
  } catch (eReg4) { console.error(TAG + ' PlayerEvents.loggedOut 등록 실패: ' + eReg4) }

  // QA·다른 스크립트용 다리 (새 global 키 없이 기존 BS 객체의 속성만)
  try {
    BS.srv = {
      CH_HOLD: CH_HOLD,
      K_FAST: K_FAST,
      ARROW_SPEED: ARROW_SPEED,
      ARROW_INACCURACY: ARROW_INACCURACY,
      MSG_NO_ARROW: MSG_NO_ARROW,
      intervalForPlayer: intervalForPlayer,
      cooldownLeft: cooldownLeft,
      tryShoot: tryShoot,
      fireArrow: fireArrow,
      onRightClickItem: onRightClickItem,
      onPlayerTick: onPlayerTick,
      onHoldPacket: onHoldPacket,
      onUseItemStart: onUseItemStart,
      inRrpg: inRrpg,
      entityDimId: entityDimId,
      LAST_SHOT: LAST_SHOT,
      HOLD: HOLD
    }
  } catch (eSrv) {}

  console.info(TAG + ' 로드 완료 — RRPG 활 차징 없는 즉시 연사 (활별 공속 ' + BS.BOWS.length + '종 표 · 최소 ' +
    BS.MIN_INTERVAL_MS + 'ms · 최대 ' + BS.MAX_INTERVAL_MS + 'ms · 화살 소비 유지)')
})()
