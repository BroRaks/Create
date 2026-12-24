// kubejs/startup_scripts/RpgCustomWeapons_Shared_v1.js
// 🗑️ RRPG 커스텀 RPG 무기 표 — **구형 2D 커스텀 무기 49종 완전 삭제됨** (v2 · 2026-12-24)
//
// ── 현재 상태 (2026-12-24 형락님 선택: "등록/스크립트에서 완전히 삭제하기") ──
//   · 기존 2D 커스텀 무기 49종(도적 12 · 궁수 8 · 법사 29)의 등록·스펙·상점·도감·스타일맵·
//     모델/텍스처 JSON·lang 키를 전부 삭제했다.
//   · 지금 남는 커스텀 RPG 무기는 3D 무기 5종뿐이며, 각자 자기 스크립트에서 등록·정의한다:
//       kubejs:novice_wooden_sword (Lv.0 공용 · RpgJob_Shared_v1.js)
//       kubejs:warrior_sword · rogue_dagger · archer_bow · mage_staff (Lv.5 직업 기본 · RpgJob_Shared_v1.js)
//   · 이 파일은 더 이상 아이템을 하나도 등록하지 않는다(WEAPONS = []).
//     다른 스크립트들이 런타임에 global.RpgCustomWeapons.weaponOf(...) API 를 조회하므로
//     빈 표로 API(weaponOf · isCustomWeapon · isBow · kindLabel 등)만 유지한다.
//   · 나중에 새 커스텀 RPG 무기를 추가할 때는 아래 WEAPONS 배열에 항목을 넣으면 된다.
//     (궁수 무기는 BowItem createCustom 으로 등록 · minecraft:pull / minecraft:pulling 판정.)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgCustomWeapons = (function () {
  var VERSION = 1
  var JOB_LABEL = { rogue: "도적", archer: "궁수", mage: "법사" }
  var RARITY_LABEL = { common: "일반", uncommon: "고급", rare: "희귀", epic: "전설" }
  var RARITY_STARS = { common: "★★★", uncommon: "★★★★", rare: "★★★★★", epic: "★★★★★" }
  var KIND_LABEL = {
    dagger: "단검", bow: "활", staff: "지팡이", tome: "마도서", talisman: "부적검",
    charm: "부적", bell: "방울", fan: "부채", beads: "염주", gohei: "신장대", rod: "주술봉"
  }
  // id · 직업 · 종류 · 등급 · 한국어/영어 이름 · 공격력(atk, 총합) · 공격속도(spd, 총합) · 내구도
  // 구형 2D 커스텀 RPG 무기 49종 삭제(2026-12-24) — 현재 등록할 커스텀 RPG 무기 없음(3D 무기 5종은 RpgJob_Shared_v1.js)
  var WEAPONS = [
  ]
  var OWN_COUNT = WEAPONS.length   // 이 스크립트가 직접 등록하는 수 — 2026-12-24 구형 2D 무기 49종 삭제로 현재 0종
  var BY_ID = {}
  var BY_BASE = {}
  var i
  for (i = 0; i < WEAPONS.length; i++) {
    BY_ID[WEAPONS[i].id] = WEAPONS[i]
    BY_BASE[WEAPONS[i].base] = WEAPONS[i]
  }
  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ""
    return String(itemId).trim()
  }
  function weaponOf(itemId) { return BY_ID[normId(itemId)] || null }
  function isCustomWeapon(itemId) { return !!weaponOf(itemId) }
  function jobOfItem(itemId) { var w = weaponOf(itemId); return w ? w.job : "" }
  function isJobWeaponOf(itemId, jobId) {
    var w = weaponOf(itemId)
    return !!(w && w.job === String(jobId || ""))
  }
  function isBow(itemId) { var w = weaponOf(itemId); return !!(w && w.kind === "bow") }
  function listForJob(jobId) {
    var out = []
    var j = String(jobId || "")
    for (var k = 0; k < WEAPONS.length; k++) if (WEAPONS[k].job === j) out.push(WEAPONS[k])
    return out
  }
  function idsForJob(jobId) {
    var out = []
    var l = listForJob(jobId)
    for (var k = 0; k < l.length; k++) out.push(l[k].id)
    return out
  }
  function allIds() {
    var out = []
    for (var k = 0; k < WEAPONS.length; k++) out.push(WEAPONS[k].id)
    return out
  }
  function counts() {
    var out = {}
    for (var k = 0; k < WEAPONS.length; k++) {
      var j = WEAPONS[k].job
      out[j] = (out[j] || 0) + 1
    }
    return out
  }
  function rarityLabel(r) { return RARITY_LABEL[String(r || "")] || "" }
  function starsOf(r) { return RARITY_STARS[String(r || "")] || "" }
  function kindLabel(k) { return KIND_LABEL[String(k || "")] || "" }
  return {
    VERSION: VERSION,
    OWN_COUNT: OWN_COUNT,
    JOB_LABEL: JOB_LABEL,
    RARITY_LABEL: RARITY_LABEL,
    RARITY_STARS: RARITY_STARS,
    KIND_LABEL: KIND_LABEL,
    WEAPONS: WEAPONS,
    BY_ID: BY_ID,
    BY_BASE: BY_BASE,
    weaponOf: weaponOf,
    isCustomWeapon: isCustomWeapon,
    jobOfItem: jobOfItem,
    isJobWeaponOf: isJobWeaponOf,
    isBow: isBow,
    listForJob: listForJob,
    idsForJob: idsForJob,
    allIds: allIds,
    counts: counts,
    rarityLabel: rarityLabel,
    starsOf: starsOf,
    kindLabel: kindLabel
  }
})()

// ── 아이템 등록 ──────────────────────────────────────────────────
//   2026-12-24 구형 2D 무기 49종 삭제 → WEAPONS 가 비어 있으면 등록을 건너뛴다(0종).
//   (남겨 둔 3D 무기 5종은 RpgJob_Shared_v1.js 가 직접 등록한다.)
//   빌더 메서드는 목·구버전에서 없을 수 있어 try/catch 로 감싼다(실게임에서는 전부 존재).
;(function () {
  var C = (typeof global !== "undefined" && global) ? global.RpgCustomWeapons : null
  if (!C) return
  var TAG = "[RPG커스텀무기] "
  function applyBuilder(b, w) {
    // 총 공격력 = 플레이어 기본 1 + 철 티어 보너스 2 + baseline  →  baseline = atk - 3
    try { b.attackDamageBaseline(Math.round((w.atk - 3) * 100) / 100) } catch (eA) {}
    try { b.speedBaseline(Math.round((w.spd - 4) * 100) / 100) } catch (eS) {}
    try { b.maxDamage(w.dur) } catch (eD) {}
    try { b.displayName(Text.of(w.name)) } catch (eN1) { try { b.displayName(w.name) } catch (eN2) {} }
    try { b.maxStackSize(1) } catch (eM) {}
    try { b.rarity(w.rarity) } catch (eR) {}
    try { b.tooltip(Text.of(w.tip)) } catch (eT1) { try { b.tooltip(w.tip) } catch (eT2) {} }
  }
  function makeBowFactory(w, BowCl, PropsCl) {
    return function () { return new BowCl(new PropsCl().durability(w.dur)) }
  }
  var REG = []
  if (typeof StartupEvents === "undefined" || !StartupEvents || typeof StartupEvents.registry !== "function") return
  try { StartupEvents.registry("item", function (event) {
    var list = C.WEAPONS
    if (!list || list.length === 0) return   // 2026-12-24 구형 2D 무기 49종 삭제 — 등록할 커스텀 RPG 무기 없음
    // 이 스크립트 소유분(OWN_COUNT)만 등록한다 — 다른 스크립트가 같은 표에 합류시킨 항목은
    // 그 스크립트가 직접 등록하므로 여기서 다시 등록하지 않는다(중복 키 방지).
    var own = (C.OWN_COUNT !== undefined && C.OWN_COUNT !== null) ? Math.min(list.length, Math.floor(Number(C.OWN_COUNT)) || 0) : list.length
    var BowCl = null; var PropsCl = null
    try { BowCl = Java.loadClass("net.minecraft.world.item.BowItem") } catch (eB) {}
    try { PropsCl = Java.loadClass("net.minecraft.world.item.Item$Properties") } catch (eP) {}
    var ok = 0; var bows = 0; var fails = []
    for (var i = 0; i < own; i++) {
      var w = list[i]
      try {
        if (w.kind === "bow" && BowCl && PropsCl && typeof event.createCustom === "function") {
          event.createCustom(w.base, makeBowFactory(w, BowCl, PropsCl))
          bows++
          ok++
          REG.push(w.base)
          continue
        }
        var b = event.create(w.base, "sword")
        applyBuilder(b, w)
        ok++
        REG.push(w.base)
      } catch (e1) { fails.push(w.base + ": " + e1) }
    }
    console.info(TAG + "커스텀 무기 " + ok + "/" + own + "종 등록 (진짜 활 " + bows + "종)" +
      (fails.length ? " / 실패 " + fails.length + "건: " + fails.join(" | ") : ""))
  }) } catch (eRegItem) { console.error(TAG + "아이템 등록 이벤트 실패: " + eRegItem) }

  // ── 활 8종: 근접 스탯 · 등급 · 툴팁 (createCustom 은 ItemBuilder 가 아니다) ──
  function makeBowModifier(ww) {
    return function (mod) {
      try { mod.setAttackDamage(Math.round((ww.atk - 1) * 100) / 100) } catch (eA) {}
      try { mod.setAttackSpeed(Math.round((ww.spd - 4) * 100) / 100) } catch (eS) {}
      try { mod.setMaxDamage(ww.dur) } catch (eD) {}
      try { mod.setRarity(ww.rarity) } catch (eR1) {
        try {
          var RarityCl = Java.loadClass("net.minecraft.world.item.Rarity")
          var key = String(ww.rarity).toUpperCase()
          if (RarityCl && RarityCl.valueOf) mod.setRarity(RarityCl.valueOf(key))
        } catch (eR2) {}
      }
      try { mod.tooltip(Text.of(ww.tip)) } catch (eT1) { try { mod.tooltip(ww.tip) } catch (eT2) {} }
    }
  }
  try {
    if (typeof ItemEvents !== "undefined" && ItemEvents && typeof ItemEvents.modification === "function") {
      ItemEvents.modification(function (event) {
        var list = C.WEAPONS
        for (var i = 0; i < list.length; i++) {
          var w = list[i]
          if (w.kind !== "bow") continue
          try { event.modify(w.id, makeBowModifier(w)) } catch (eMod) { console.error(TAG + "활 수정 실패 " + w.id + ": " + eMod) }
        }
      })
    }
  } catch (eRegMod) { console.error(TAG + "ItemEvents.modification 등록 실패: " + eRegMod) }

  // ── 활 8종: 당김 모델 판정 (minecraft:pull · minecraft:pulling) ──
  function isUsingThisBow(entity, stack) {
    if (entity === null || entity === undefined) return false
    try { if (typeof entity.isUsingItem !== "function" || !entity.isUsingItem()) return false } catch (e0) { return false }
    var used = null
    try { used = entity.getUseItem() } catch (e1) { return false }
    if (!used || (typeof used.isEmpty === "function" && used.isEmpty())) return false
    try { if (typeof used.equalsIgnoringCount === "function") return !!used.equalsIgnoringCount(stack) } catch (e2) { return false }
    return true
  }
  function registerBowPredicates(event, w) {
    if (w.kind !== "bow") return
    var id = w.id
    event.register(id, "minecraft:pull", function (stack, level, entity, seed) {
      try {
        if (!isUsingThisBow(entity, stack)) return 0
        return (stack.getUseDuration(entity) - entity.getUseItemRemainingTicks()) / 20.0
      } catch (eP) { return 0 }
    })
    event.register(id, "minecraft:pulling", function (stack, level, entity, seed) {
      try { return isUsingThisBow(entity, stack) ? 1 : 0 } catch (eQ) { return 0 }
    })
  }
  try {
    if (typeof ItemEvents !== "undefined" && ItemEvents && typeof ItemEvents.modelProperties === "function") {
      ItemEvents.modelProperties(function (event) {
        var list = C.WEAPONS
        for (var i = 0; i < list.length; i++) {
          try { registerBowPredicates(event, list[i]) } catch (ePred) { console.error(TAG + "활 판정 등록 실패: " + ePred) }
        }
      })
    }
  } catch (eRegMP) { console.error(TAG + "ItemEvents.modelProperties 등록 실패: " + eRegMP) }
})()
