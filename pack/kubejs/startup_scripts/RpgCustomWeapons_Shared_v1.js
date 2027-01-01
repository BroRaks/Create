// kubejs/startup_scripts/RpgCustomWeapons_Shared_v1.js
// 🗑️ RRPG 커스텀 RPG 무기 표 — **구형 2D 커스텀 무기 49종 완전 삭제됨** (v2 · 2026-12-24)
//
// ── 2027-01-01 Lv.10/15/20/25/30 신규 무기 19종 추가 (형락님 1+2번 · Epic Fight 기반) ──
//   · 전사 5 (Lv.10/15/20/25/30) · 도적 4 (Lv.15/20/25/30 · Lv.10 초승달 쌍단검 유지) ·
//     궁수 5 (Lv.10/15/20/25/30) · 법사 5 (Lv.10/15/20/25/30) = 19종 + 기존 초승달 쌍단검 = 이 표 20종.
//   · 각 무기는 reqLevel(필요 레벨)·atk(RRPG 공격력)·spd(공격 속도 총합)·kind(무기군) 를 가지고,
//     RpgWeapon(직업·레벨 제한) · RpgGearStats(공격력·공속) · RpgShop(모험 상점 가격·탭) · RpgBowSpeed(활 연사) ·
//     RpgMageCast(지팡이 원소) 가 이 표를 읽는다.
//   · Epic Fight 무기 카테고리(capabilities)는 data/kubejs/capabilities/weapons/<base>.json 이 담당한다.
//       전사 greatsword/longsword/spear(wom 아님 · EF 기본) · 도적 dagger · 궁수 bow · 법사 wom:staff(WOM 지팡이 카테고리)
//   · 궁수 활(kind bow)은 진짜 BowItem(createCustom)으로 등록되고 RpgBowSpeed.BOWS 표에 연사 간격이 있다.
//   · 법사 지팡이(kind staff)는 원소(el)를 RpgMageCast.STAFFS 표에 함께 적는다.
//
// ── 2026-12-24 상태 (형락님 선택: "등록/스크립트에서 완전히 삭제하기") ──
//   · 기존 2D 커스텀 무기 49종(도적 12 · 궁수 8 · 법사 29)의 등록·스펙·상점·도감·스타일맵·
//     모델/텍스처 JSON·lang 키를 전부 삭제했다.
//   · 지금 남는 커스텀 RPG 무기는 3D 무기 6종뿐이며, 각자 자기 스크립트에서 등록·정의한다:
//       kubejs:novice_wooden_sword (Lv.0 공용 · RpgJob_Shared_v1.js)
//       kubejs:warrior_sword · rogue_dagger · archer_bow · mage_staff (Lv.5 직업 기본 · RpgJob_Shared_v1.js)
//       kubejs:crescent_twin_daggers 「초승달 쌍단검」 (Lv.10 도적 전용 쌍도 · 2026-12-25 · 이 파일 WEAPONS 1종)
//   · 2026-12-25: Weapon.zip 의 crescent-twin-daggers.bbmodel 1:1 변환 3D 쌍도를 이 표(WEAPONS 1종)에 넣었다.
//     표에 넣으면 RpgWeapon(도적 전용·Lv.10) · RpgGearStats(공격력 4.4 · 공속 2.3) · RpgShop 무기상인(150,000원)
//     · RpgRogueStyle(도적 단검) 이 자동으로 읽는다.
//   · 커스텀 RPG 무기 등록: WEAPONS 배열 항목을 넣으면 applyBuilder 가 RpgCustomWeapons 등록을 처리한다.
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
    charm: "부적", bell: "방울", fan: "부채", beads: "염주", gohei: "신장대", rod: "주술봉",
    sword: "한손검", greatsword: "대검", longsword: "장검", spear: "창"
  }
  // id · 직업 · 종류 · 등급 · 한국어/영어 이름 · 공격력(atk, 총합) · 공격속도(spd, 총합) · 내구도
  // 2026-12-25 — Lv.10 도적 전용 쌍도 「초승달 쌍단검」(crescent-twin-daggers.bbmodel 1:1 변환 3D 무기)
  //   · 희귀(rare) = 필요 레벨 Lv.10 (RpgWeapon.RARITY_LEVEL.rare) · 도적 전용 · kind 'dagger'
  //   · 밸런스: Lv.5 도적 단검(rogue_dagger: atk 2.0 · spd 2.5 · dur 300, Epic 나무단검 기반)의 상위 —
  //     atk 4.4 · spd 2.3(단검 밴드 2.0~2.5 안) · dur 720. Lv.10 전사 철퇴 5.0(1.0회/초)와 맞먹는 한 쌍의 빠른 연타 무기.
  //     양손(주손+보조손)에 들면 CombatStyle DUAL(쌍도) 로 판정돼 전투 대기·달리기·6콤보 모션이 켜진다.
  //   · reqLevel — 필요 레벨(RRPG 차원 · 그 직업만). 레벨 10/15/20/25/30 계단.
  //   · atk 곡선(직업별 Lv.5 → Lv.30): 전사 3.4 → 5.2 → 6.8 → 8.2 → 10.2 → 12.4
  //       도적 2.0 → 4.4 → 6.0 → 7.6 → 9.4 → 11.4 · 궁수 2.0 → 4.4 → 5.8 → 7.4 → 9.2 → 11.2
  //       법사 1.0 → 2.4 → 3.6 → 4.8 → 6.2 → 8.0
  //     — 방어 개편(def/(def+50)) 뒤 몹·보스가 단단해진 만큼 티어마다 공격력을 올리고,
  //       같은 직업 안에서는 공격 속도 구간을 유지해 공격력·DPS 가 함께 오르도록 했다.
  var WEAPONS = [
    // ── 도적 (기존 Lv.10 초승달 쌍단검) ──
    { id: "kubejs:crescent_twin_daggers", base: "crescent_twin_daggers", job: "rogue", kind: "dagger", rarity: "rare", reqLevel: 10, name: "초승달 쌍단검", en: "Crescent Twin Daggers", element: "달", atk: 4.4, spd: 2.3, dur: 720, tip: "도적 전용 · ★★★★★ · 달\n초승달처럼 휘어 마주 보는 한 쌍의 단검. 양손에 들어 쌍도로 쓸 때 진가를 발휘한다." },
    // ── 전사 Lv.10/15/20/25/30 — 대검 계열(양손) 5종 ──
    { id: "kubejs:lv10_warrior_greatsword", base: "lv10_warrior_greatsword", job: "warrior", kind: "greatsword", rarity: "rare", reqLevel: 10, name: "강철 파수꾼의 대검", en: "Steel Warden Greatsword", element: "강철", atk: 5.2, spd: 0.95, dur: 520, tip: "전사 전용 · ★★★★★ · 강철\n강철을 거듭 담금질한 파수꾼의 대검. 묵직한 한 방으로 전열을 지킨다." },
    { id: "kubejs:lv15_warrior_greatsword", base: "lv15_warrior_greatsword", job: "warrior", kind: "greatsword", rarity: "epic", reqLevel: 15, name: "철벽 근위의 대검", en: "Ironwall Guard Greatsword", element: "철벽", atk: 6.8, spd: 0.86, dur: 650, tip: "전사 전용 · ★★★★★ · 철벽\n두꺼운 철판을 깎아 만든 근위대의 대검. 어떤 공격도 정면으로 받아 낸다." },
    { id: "kubejs:lv20_warrior_halberd", base: "lv20_warrior_halberd", job: "warrior", kind: "greatsword", rarity: "epic", reqLevel: 20, name: "성전의 미늘창", en: "Crusade Halberd", element: "성전", atk: 8.2, spd: 0.92, dur: 700, tip: "전사 전용 · ★★★★★ · 성전\n긴 자루 끝에 대검과 갈고리를 단 성전의 미늘창. 넓은 사거리로 적을 찢는다." },
    { id: "kubejs:lv25_warrior_greatsword", base: "lv25_warrior_greatsword", job: "warrior", kind: "greatsword", rarity: "epic", reqLevel: 25, name: "수호성자의 대검", en: "Guardian Saint Greatsword", element: "수호", atk: 10.2, spd: 0.88, dur: 760, tip: "전사 전용 · ★★★★★ · 수호\n성인의 가호가 깃든 대검. 들고 있는 것만으로 동료를 지키는 방패가 된다." },
    { id: "kubejs:lv30_warrior_greatsword", base: "lv30_warrior_greatsword", job: "warrior", kind: "greatsword", rarity: "epic", reqLevel: 30, name: "용기사의 대검", en: "Dragon Knight Greatsword", element: "용염", atk: 12.4, spd: 0.92, dur: 820, tip: "전사 전용 · ★★★★★ · 용염\n용의 비늘을 벼려 만든 전설의 대검. 베어 낸 자리에서 푸른 불꽃이 번진다." },
    // ── 도적 Lv.15/20/25/30 — 단검 4종 (Lv.10 초승달 쌍단검 유지) ──
    { id: "kubejs:lv15_rogue_dagger", base: "lv15_rogue_dagger", job: "rogue", kind: "dagger", rarity: "epic", reqLevel: 15, name: "검은달의 비수", en: "Blackmoon Dagger", element: "월식", atk: 6.0, spd: 2.25, dur: 760, tip: "도적 전용 · ★★★★★ · 월식\n달이 가려진 밤에만 벼려지는 검은 비수. 소리 없이 급소를 스친다." },
    { id: "kubejs:lv20_rogue_dagger", base: "lv20_rogue_dagger", job: "rogue", kind: "dagger", rarity: "epic", reqLevel: 20, name: "밤그림자의 비수", en: "Nightshade Dagger", element: "그림자", atk: 7.6, spd: 2.3, dur: 820, tip: "도적 전용 · ★★★★★ · 그림자\n그림자에 몸을 숨긴 채 꽂아 넣는 비수. 두 자루를 들면 그림자가 둘로 갈라진다." },
    { id: "kubejs:lv25_rogue_dagger", base: "lv25_rogue_dagger", job: "rogue", kind: "dagger", rarity: "epic", reqLevel: 25, name: "유령 칼날의 비수", en: "Phantom Blade Dagger", element: "유령", atk: 9.4, spd: 2.35, dur: 900, tip: "도적 전용 · ★★★★★ · 유령\n칼날에 유령의 한기가 서려 있다. 찔린 자리는 한동안 감각을 잃는다." },
    { id: "kubejs:lv30_rogue_dagger", base: "lv30_rogue_dagger", job: "rogue", kind: "dagger", rarity: "epic", reqLevel: 30, name: "심연 그림자의 비수", en: "Abyssal Shade Dagger", element: "심연", atk: 11.4, spd: 2.4, dur: 980, tip: "도적 전용 · ★★★★★ · 심연\n심연의 어둠을 벼린 최후의 비수. 빛조차 베어 가른다고 전해진다." },
    // ── 궁수 Lv.10/15/20/25/30 — 활 5종 (단궁 2 · 장궁 3) ──
    { id: "kubejs:lv10_archer_bow", base: "lv10_archer_bow", job: "archer", kind: "bow", rarity: "rare", reqLevel: 10, name: "숲의 사냥꾼 단궁", en: "Forest Hunter Shortbow", element: "숲", atk: 4.4, spd: 4.0, dur: 500, tip: "궁수 전용 · ★★★★★ · 숲\n유연한 물푸레나무로 만든 단궁. 숲속에서 빠르게 화살을 잇는다." },
    { id: "kubejs:lv15_archer_bow", base: "lv15_archer_bow", job: "archer", kind: "bow", rarity: "epic", reqLevel: 15, name: "폭풍 명사수 장궁", en: "Storm Marksman Longbow", element: "폭풍", atk: 5.8, spd: 4.0, dur: 620, tip: "궁수 전용 · ★★★★★ · 폭풍\n폭풍의 기운을 머금은 장궁. 시위를 놓을 때마다 바람이 갈라진다." },
    { id: "kubejs:lv20_archer_bow", base: "lv20_archer_bow", job: "archer", kind: "bow", rarity: "epic", reqLevel: 20, name: "마녀사냥꾼 단궁", en: "Witch Hunter Shortbow", element: "은탄", atk: 7.4, spd: 4.0, dur: 740, tip: "궁수 전용 · ★★★★★ · 은탄\n은빛 화살을 빠르게 쏘아 보내는 사냥꾼의 단궁. 마법을 꿰뚫는다." },
    { id: "kubejs:lv25_archer_bow", base: "lv25_archer_bow", job: "archer", kind: "bow", rarity: "epic", reqLevel: 25, name: "천공 명사수 장궁", en: "Sky Marksman Longbow", element: "천공", atk: 9.2, spd: 4.0, dur: 860, tip: "궁수 전용 · ★★★★★ · 천공\n하늘 높이 뻗은 장궁. 구름 너머의 표적까지 꿰뚫는다." },
    { id: "kubejs:lv30_archer_bow", base: "lv30_archer_bow", job: "archer", kind: "bow", rarity: "epic", reqLevel: 30, name: "성운 사수 장궁", en: "Nebula Archer Longbow", element: "성운", atk: 11.2, spd: 4.0, dur: 980, tip: "궁수 전용 · ★★★★★ · 성운\n별빛을 시위에 걸어 쏜다는 전설의 장궁. 화살이 별이 되어 떨어진다." },
    // ── 법사 Lv.10/15/20/25/30 — 지팡이 5종 (원소: 바람 → 얼음 → 번개 → 불 → 천공) ──
    { id: "kubejs:lv10_mage_staff", base: "lv10_mage_staff", job: "mage", kind: "staff", rarity: "rare", reqLevel: 10, name: "별의 학도 지팡이", en: "Star Scholar Staff", element: "바람", atk: 2.4, spd: 1.4, dur: 500, tip: "법사 전용 · ★★★★★ · 바람\n별을 읽는 학도의 지팡이. 바람의 마력을 모아 마법탄을 쏜다." },
    { id: "kubejs:lv15_mage_staff", base: "lv15_mage_staff", job: "mage", kind: "staff", rarity: "epic", reqLevel: 15, name: "신비의 현자 지팡이", en: "Arcane Sage Staff", element: "얼음", atk: 3.6, spd: 1.4, dur: 620, tip: "법사 전용 · ★★★★★ · 얼음\n오래된 현자의 지팡이. 끝에 맺힌 얼음 결정이 냉기를 뿜는다." },
    { id: "kubejs:lv20_mage_staff", base: "lv20_mage_staff", job: "mage", kind: "staff", rarity: "epic", reqLevel: 20, name: "성운 대법관 지팡이", en: "Nebula Archmage Staff", element: "번개", atk: 4.8, spd: 1.45, dur: 740, tip: "법사 전용 · ★★★★★ · 번개\n성운의 힘을 다스리는 대법관의 지팡이. 번개가 손끝에서 춤춘다." },
    { id: "kubejs:lv25_mage_staff", base: "lv25_mage_staff", job: "mage", kind: "staff", rarity: "epic", reqLevel: 25, name: "아크메이지 지팡이", en: "Archmage Staff", element: "불", atk: 6.2, spd: 1.45, dur: 860, tip: "법사 전용 · ★★★★★ · 불\n불의 정점에 오른 대마법사의 지팡이. 작은 불씨가 폭염으로 피어난다." },
    { id: "kubejs:lv30_mage_staff", base: "lv30_mage_staff", job: "mage", kind: "staff", rarity: "epic", reqLevel: 30, name: "천체 대현자 지팡이", en: "Celestial High Sage Staff", element: "천공", atk: 8.0, spd: 1.5, dur: 980, tip: "법사 전용 · ★★★★★ · 천공\n천체의 운행을 손에 쥔 대현자의 지팡이. 별이 직접 내려와 적을 짓는다." }
  ]
  var OWN_COUNT = WEAPONS.length   // 이 스크립트가 직접 등록하는 수 — 2027-01-01 현재 20종(신규 19 + 초승달 쌍단검)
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
