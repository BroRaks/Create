// kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js
// 🚫 자연 스폰 차단 (v1 · 2026-12-24 Cataclysm 복원) — 기본 월드 3종 cataclysm + RRPG 차원은 모든 몹
// 2026-12-24 복원: 형락님 "L'Ender's Cataclysm 3.33+lionfishapi 이모드 다시 넣어야할꺼같아" /
//   "넣고 무기랑장비 못얻게하고" — L'Ender's Cataclysm(cataclysm, 3.33) 이 split-mods 조각으로, lionfishapi-3.1.jar 가 pack/mods 로 돌아와
//   기본 월드 자연 스폰 차단을 다시 켰다(BLOCK_NS = { cataclysm: true }, InControl cataclysm 규칙 2개 추가).
//   같은 날 cataclysm 조합법 제거는 CataclysmRecipeBlock_Server_v1.js, 사망 드롭·루팅 차단은 CataclysmDropBlock_Server_v1.js 와
//   pack/kubejs/data/cataclysm/loot_table/ 이, 구조물 차단은 pack/kubejs/data/cataclysm/worldgen/ 이 맡는다.
// 2026-12-20 2차 추가: RPG 모드 19종 → 21종 (Cataclysm: Spellbooks = cataclysm_spellbooks,
//   Iron's Spells 'n Spellbooks = irons_spellbooks. cataclysm_spellbooks 의 선행 모드)
// 2026-12-20 추가: Creatures and Beasts: Continued(cnb) — 초원 포자쟁이 전용으로 넣되
//   기본 월드 자연 스폰은 다른 RPG 모드와 같이 차단(19종 → 20종).
// 2026-12-20 제거: 형락님 "Cataclysm: Spellbooks (+ M Iron's Spells 이건빼" — Cataclysm: Spellbooks ·
//   Iron's Spells 'n Spellbooks 와 선행 3종(Ace's Spell Utils · Iron's Lib · AzureLib)을 빼서
//   RPG 모드 21종 → 19종·네임스페이스 19개로 복귀(BLOCK_NS 에서 cataclysm_spellbooks · irons_spellbooks 제거).
//
// 형락님 조건(2026-12-20): "기본 world에는 스폰하지 않게 하고 RRPG 월드에도 자연스폰 안하고
// 따로 몹으로 만들꺼야"
// 2026-12-20 갱신: RRPG 차원(kubejs:rrpg)은 바닐라 기본 몹·동물·기존 모드 몹까지 전부
// 자연 스폰을 막는다(그래야 "따로 몹으로 만들기" 전까지 아무것도 스폰되지 않는다).
//
// ── 막는 것 / 안 막는 것 ──────────────────────────────────────
//   막음 : ① 기본 월드(minecraft:overworld · minecraft:the_nether · minecraft:the_end)
//             → BLOCK_NS 에 적은 모드의 몹만 NATURAL(자연 스폰) · CHUNK_GENERATION(청크 생성) ·
//               STRUCTURE(구조물) · PATROL(순찰) 사유로 스폰되는 것.
//               바닐라 좀비·동물 등은 그대로 정상 스폰된다.
//          ② RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss) → 모드 여부와 무관하게 모든 엔티티의
//               NATURAL · CHUNK_GENERATION · STRUCTURE · PATROL · REINFORCEMENT(증원) 사유 스폰.
//          대상 차원은 기본 월드 3종 · kubejs:rrpg · kubejs:rrpg_boss 뿐이다.
//          (Deeper and Darker 의 otherside 등 다른 차원은 건드리지 않음)
//   허용 : /summon(COMMAND) · 스폰 알(SPAWN_EGG) · 스포너(SPAWNER) · KubeJS/명령으로 직접 소환 ·
//          사육(BREEDING) · 양동이(BUCKET) · 보스가 부르는 소환수(MOB_SUMMONED) ·
//          EVENT · CONVERSION · JOCKEY · TRIGGERED · DISPENSER · TRIAL_SPAWNER 등.
//          → "따로 몹으로 만들기" 스폰 알·소환을 막지 않는다.
//
// ── 왜 EntityEvents.spawned 가 아니라 checkSpawn 인가 ─────────
//   EntityEvents.spawned 는 EntityJoinLevelEvent 라서 /summon · 스폰 알 · 직접 소환까지
//   구분 없이 취소된다. checkSpawn 은 FinalizeSpawnEvent 라서 event.type(MobSpawnType)이
//   남아 있고, 자연 스폰 사유만 골라 취소할 수 있다.
//
// ── 이중 방어 ─────────────────────────────────────────────────
//   1차: pack/config/incontrol/spawn.json — InControl POSITION + FINALIZE 두 단계에서 deny
//        (RRPG 전체 규칙 4개[rrpg · rrpg_boss] + cataclysm 기본 월드 규칙 2개 + wom 기본 월드 규칙 2개 = 8개,
//         자연 스폰 배치 단계에서 먼저 거르고, 마무리 단계에서 한 번 더 거른다)
//   2차: 이 스크립트 — KubeJS EntityEvents.checkSpawn(FinalizeSpawnEvent)에서도 같은 조건으로 취소
//   (InControl 규칙 파일이 빠지거나 읽히지 않아도 이 스크립트가 막고, 이 스크립트가 실패해도
//    InControl 이 막는다. 둘 다 같은 네임스페이스·같은 사유·같은 차원만 대상으로 한다.)
//
// ── 확인한 사실 (jar 바이트코드·데이터 직접 확인) ─────────────
//   · 2026-12-24 현재 기본 월드에서 막는 네임스페이스는 cataclysm 1개다.
//     L'Ender's Cataclysm 3.33 jar 직접 확인: assets/cataclysm/lang/en_us.json 의 entity.cataclysm.* 키,
//     data/cataclysm/neoforge/biome_modifier/cataclysm_mob_spawns.json (type cataclysm:cataclysm_mob_spawns).
//     (2026-12-20 당시 19개 RPG 모드 목록은 2026-12-23 모드 22종 제거로 모두 빠졌고,
//      cataclysm 만 2026-12-24 이 파일에 되살렸다.)
//   · MobSpawnType(1.21.1): NATURAL, CHUNK_GENERATION, SPAWNER, STRUCTURE, BREEDING,
//     MOB_SUMMONED, JOCKEY, EVENT, CONVERSION, REINFORCEMENT, TRIGGERED, BUCKET,
//     SPAWN_EGG, COMMAND, DISPENSER, PATROL, TRIAL_SPAWNER (17종 — REINFORCEMENT 존재,
//     CUSTOM 은 없음. InControl 은 MobSpawnType.valueOf(대문자) 로 읽는다).
//   · KubeJS 2101.7.2 EntityEvents.checkSpawn = FinalizeSpawnEvent.
//     CheckLivingEntitySpawnKubeEvent: getEntity()/getLevel()/getType()/x,y,z,spawner.
//     event.cancel() 은 EventExit 예외를 던지므로 try/catch 안에서 부르지 않는다
//     (Forge_Server_v9.js v9-e 주석과 같은 이유 — 취소가 통째로 먹힌다).
//   · 이 KubeJS 빌드에서 level.dimension 은 'minecraft:overworld' 문자열 프로퍼티다
//     (Life_Server_v6.js · GraveWaypoint_Server_v1.js levelDimId 와 같은 방식으로 읽는다).
//
// ── 로그 ──────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RpgModSpawnBlock] 으로 시작하는 줄
(() => {
  var TAG = '[RpgModSpawnBlock]'

  var RRPG_DIM = 'kubejs:rrpg'

  // 2026-12-24: L'Ender's Cataclysm(cataclysm, 3.33) 이 split-mods 조각으로 돌아와
  // 기본 월드 자연 스폰 차단을 되살렸다.
  // (InControl spawn.json 도 같은 상태 — cataclysm 기본 월드 규칙 2개 + wom 기본 월드 규칙 2개 + RRPG(rrpg · rrpg_boss) 규칙 4개 = 8개)
  // 2026-12-25: 새 전투 애드온 — Weapons of Miracles(wom) 자연 스폰(evil_skeleton · hollow · lycanth ·
  //   lupus_rex · saulomonk · biome_modifier 5개)을 기본 월드 3종에서 차단한다. (InControl spawn.json 규칙 2개 동반)
  //   — Epic Fight · Sword Soaring · Invincible Lib · Cinematic Cataclysm · FDLib 은 자체 몹/스폰 없음.
  // 2026-12-26 오전: Naturalist 2.0.7(naturalist) 을 cataclysm·wom 과 같은 규칙으로 기본 월드 3종 자연 스폰 차단에 추가했다
  //   (BLOCK_NS + InControl 기본 월드 규칙 2개 + biome_modifier 5개 no-op + NaturalistLifeBlock 잔여 개체 정리).
  // 2026-12-26 오후 형락님 변경: "고래하고 곰하고 생활월드에 나오게 그냥하고 대신 드롭템 안주게해"
  //   → naturalist 자연 스폰 차단을 전부 해제한다 — BLOCK_NS 에서 naturalist 제거 · InControl naturalist 규칙 2개 제거 ·
  //     biome_modifier no-op 5개 삭제 · NaturalistLifeBlock_Server_v1.js 삭제.
  //   · cataclysm · wom 기본 월드 차단은 그대로 유지한다.
  //   · naturalist:* 드롭·조합법·JEI 차단은 그대로 유지 — NaturalistDropBlock_Server_v1.js(생활 월드 몹 사망 드롭에서
  //     naturalist:* 제거 · 여우 music_disc_wild_ones 포함) · NaturalistRecipeBlock_Server_v1.js · NaturalistJeiHide_Client_v1.js ·
  //     data/naturalist/loot_table/blocks/ant_hill.json(pools []).
  //   · 모험 차원(kubejs:rrpg) 2구역 숲의 naturalist:bear · naturalist:boar 는 RRPG_MobSpawner 가
  //     /summon(COMMAND) 으로 소환하므로 이 차단과 무관하게 그대로 동작한다.
  // 2026-12-26 저녁: Hybrid Aquatic 1.7.5(hybrid_aquatic) 추가 — 형락님 "Hybrid Aquatic 이거 넣고 자연스폰 막고
  //   아이템드롭도막고 모델링만 가져와서 쓰자" → 모델만 쓰고 월드에는 내보내지 않는다.
  //   cataclysm · wom 과 같은 규칙으로 기본 월드 3종 자연 스폰을 차단한다(BLOCK_NS + InControl 기본 월드 규칙 2개).
  //   · 추가 차단: pack/kubejs/data/hybrid_aquatic/ (바이옴 모디파이어 415개 no-op · 세계수정 no_op · 해구 밀도함수 상수화 ·
  //     고래사체 구조물 비움 · 상선 구조물 스폰 no-op · 낚시 전리품 모디파이어 비활성) · pack/config/hybrid_aquatic.json(전부 false) ·
  //     HybridAquaticRecipeBlock_Server_v1.js(조합법) · HybridAquaticBlock_Server_v1.js(드롭·낚시 결과·주민 거래) ·
  //     HybridAquaticJeiHide_Client_v1.js(JEI 숨김).
  // 2026-12-27: Bosses of Mass Destruction 1.3.3(bosses_of_mass_destruction) 추가 — 형락님 "그거넣고 자연스폰 막고 구조물 생성 막고"
  //   (Void Blossom 을 20렙 초반 보스로 사용 예정 · RRPG /summon COMMAND 허용 유지 · 별도 보스 연결 작업은 RRPG_* 무변경).
  //   cataclysm · wom · hybrid_aquatic 과 같은 규칙으로 기본 월드 3종 자연 스폰을 차단한다(BLOCK_NS + InControl 기본 월드 규칙 2개).
  //   · BOMD jar 에 biome_modifier·자연 스폰 배치는 없다 — 보스 4종(lich · obsidilith · gauntlet · void_blossom)은 구조물 조각의
  //     스포너 블록(SimpleMobSpawner)이 Mob.finalizeSpawn(..., MobSpawnType.MOB_SUMMONED, ...) 로 띄운다.
  //     구조물 생성은 pack/kubejs/data/bosses_of_mass_destruction/worldgen/ 덮어쓰기(structure_set 4개 structures [] · structure 4개 biomes [] ·
  //     has_structure 바이옴 태그 5개 values [])로 이미 0건이지만, 남은 구조물 조각·소환 블록이 있더라도 생활 월드에서는 보스가 뜨지 않도록
  //     BOMD 에 한해 MOB_SUMMONED 도 막는다(EXTRA_MOB_SUMMONED_NS · 다른 모드·바닐라의 MOB_SUMMONED 는 그대로 허용).
  //   · 추가 차단: BomdRecipeBlock_Server_v1.js(조합법 7개) · BomdDropBlock_Server_v1.js(전 차원 드롭·ItemEntity) ·
  //     BomdJeiHide_Client_v1.js(JEI 숨김) · data/bosses_of_mass_destruction/loot_table 9개 pools [] · InControl 규칙 2개.
  // 2026-12-28: Iron's Spells 'n Spellbooks 1.21.1-3.16.5(irons_spellbooks) + Mowzie's Mobs 1.8.2(mowziesmobs) 다시 추가 —
  //   형락님 "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아".
  //   cataclysm · wom · hybrid_aquatic · BOMD 와 같은 규칙으로 기본 월드 3종 자연 스폰을 차단한다(BLOCK_NS + InControl 기본 월드 규칙 2개씩).
  //   · Iron's Spells 자연 스폰: necromancer(neoforge:add_spawns · NATURAL) · ice_spider(코드 PATROL · snow/ice 바이옴 · config iceSpiderPatrols=false 로도 꺼 둠).
  //     미스릴 광석은 neoforge:add_features → data/irons_spellbooks/neoforge/biome_modifier/add_mithril_ore.json 빈 바이옴 태그 no-op +
  //     placed_feature placement [] 덮어쓰기. 구조물 9종은 structure_set 9 · structure 9(biomes []) · has_structure 태그 7 덮어쓰기.
  //   · Mowzie's 자연 스폰: biome_modifier mowziesmobs:mowzie_mob_spawns(커스텀 타입) → data/mowziesmobs/neoforge/biome_modifier/ no-op 덮어쓰기.
  //     구조물 4종은 structure_set 4 · structure 4(biomes []) · has_structure 태그 1 덮어쓰기.
  //   · 두 모드 모두 생활 월드 3종의 모든 엔티티 진입은 IronsSpellbooksLifeBlock_Server_v1.js · MowzieLifeBlock_Server_v1.js 의
  //     EntityEvents.spawned 가 한 번 더 막는다(명시 태그 rrpg_boss* · rrpg_mob · rrpg_dummy · rrpg_zone_spawn 이 붙은 소환만 예외).
  //   · 추가 차단: IronsSpellbooksRecipeBlock · MowzieRecipeBlock(조합법) · IronsSpellbooksDropBlock · MowzieDropBlock(전 차원 드롭·ItemEntity) ·
  //     IronsSpellbooksTradeBlock(떠돌이 상인 거래) · IronsSpellbooksJeiHide · MowzieJeiHide(JEI) · loot_table 120+26 pools [] ·
  //     global loot modifier 19개 조건 거짓 덮어쓰기 · pack/config/irons_spellbooks-server.toml.
  //
  // 2026-12-28 (2차 · 같은 날 추가 지시): 보스 모드 5종을 한 세트로 추가 — 형락님 "Legendary Monsters / Block Factory's Bosses / Luminous Beasts
  //   / 이거도 넣고 차단잘해" + "Qliphoth Awakening / Aquamirae 넣고 잘막아줘".
  //   cataclysm · wom · hybrid_aquatic · BOMD · irons_spellbooks · mowziesmobs 와 같은 규칙으로 기본 월드 3종 자연 스폰을 차단한다
  //   (BLOCK_NS + InControl 기본 월드 규칙 2개씩 · 각 LifeBlock/DropBlock/RecipeBlock/JeiHide 스크립트 · pack/kubejs/data 덮어쓰기 · config 2종):
  //   · legendary_monsters(Legendary Monsters 2.2.4) — biome_modifier 4(add_spawns 2: bomber·chorusling · add_features 2: enderitium_ore·enderstone_deposit) ·
  //     structure_set 17 · structure 14 · has_structure 태그 13 · placed_feature 2 · loot_table 76 · recipe 157.
  //   · block_factorys_bosses(Bosses'Rise 2.1.2 = Block Factory's Bosses) — biome_modifier 0(자연 스폰 없음 · 구조물 전용 보스) ·
  //     structure_set 5 · structure 5 · biome 태그 5 · loot_table 64 · recipe 39.
  //   · luminous_beasts(Luminous Beasts 1.2.8) — biome_modifier 26(add_spawns 20 · add_features 6) · placed_feature 6 · loot_table 66 · recipe 20 ·
  //     config Luminous_Beasts_Configuration.toml(스폰 20종 false · rarity 0.0).
  //   · fdbosses(Qliphoth Awakening 3.2 · FDLib 1.0.9 은 기존 jar) — biome_modifier 0 · structure_set 3 · structure 3 · loot_table 22 · recipe 15.
  //   · aquamirae(Aquamirae 7.2.13 · Fragmentum 5.6.0 신규) — biome_modifier 1(커스텀 aquamirae:ice_maze) · structure_set 5 · structure 6 ·
  //     biome 태그 4 · placed_feature 5 · configured_carver 1 · loot_table 25 · recipe 38 · config obscuria/aquamirae-common.toml(ice_maze_biomes=[] · 스폰 off).
  var BLOCK_NS = {
    'cataclysm': true,
    'wom': true,
    'hybrid_aquatic': true,
    'bosses_of_mass_destruction': true,
    'irons_spellbooks': true,
    'mowziesmobs': true,
    'legendary_monsters': true,
    'block_factorys_bosses': true,
    'luminous_beasts': true,
    'fdbosses': true,
    'aquamirae': true
  }

  // 2026-12-27 BOMD: 구조물 스포너(SimpleMobSpawner)가 쓰는 MOB_SUMMONED 를 이 네임스페이스에 한해 생활 월드에서도 막는다.
  // 2026-12-28: irons_spellbooks(주문 소환수 summoned_* · 코드 소환) · mowziesmobs(구조물 보스 · 우두머리 소환수)도 같은 표에 넣었다.
  // 2026-12-28 2차: 보스 모드 5종(legendary_monsters · block_factorys_bosses · luminous_beasts · fdbosses · aquamirae)도 같은 표에 넣었다 —
  //   구조물 스포너·BossSpawnerEntity·소환수·코드 addFreshEntity 가 MOB_SUMMONED 로 띄우는 경로까지 생활 월드 3종에서 막는다.
  //   /summon(COMMAND) · 스폰 알(SPAWN_EGG) 은 위 BLOCK_SPAWN_TYPES 에 없고 RRPG 차원 정책도 무변경 — 그대로 허용
  //   (생활 월드에서는 각 LifeBlock 의 EntityEvents.spawned 가 한 번 더 막고, 명시 태그 소환만 통과시킨다).
  var EXTRA_MOB_SUMMONED_NS = {
    'bosses_of_mass_destruction': true,
    'irons_spellbooks': true,
    'mowziesmobs': true,
    'legendary_monsters': true,
    'block_factorys_bosses': true,
    'luminous_beasts': true,
    'fdbosses': true,
    'aquamirae': true
  }

  // 기본 월드 3종에서 cataclysm 에 적용되는 자연 스폰 사유
  // — COMMAND(/summon) · SPAWN_EGG(스폰 알) · SPAWNER(스포너) · MOB_SUMMONED(소환수) ·
  //   BREEDING · BUCKET · EVENT 등은 여기에 없다.
  var BLOCK_SPAWN_TYPES = {
    'NATURAL': true,
    'CHUNK_GENERATION': true,
    'STRUCTURE': true,
    'PATROL': true
  }

  // RRPG 차원에서는 모든 엔티티에 적용 — 증원(REINFORCEMENT)까지 포함
  var RRPG_SPAWN_TYPES = {
    'NATURAL': true,
    'CHUNK_GENERATION': true,
    'STRUCTURE': true,
    'PATROL': true,
    'REINFORCEMENT': true
  }

  // 기본 월드(오버월드·네더·엔드) + RRPG 차원 + 보스 전용 차원(kubejs:rrpg_boss)
  var BLOCK_DIMS = {
    'minecraft:overworld': true,
    'minecraft:the_nether': true,
    'minecraft:the_end': true,
    'kubejs:rrpg': true,
    'kubejs:rrpg_boss': true
  }

  // 문자열에서 'ns:path' 의 ns 만 뽑는다 ('entity.minecraft.zombie' 같은 표기도 대비)
  function namespaceOf(raw) {
    var s = String(raw == null ? '' : raw)
    var m = s.match(/([a-z0-9_.-]+):([a-z0-9_\/.-]+)/i)
    if (m) return m[1].toLowerCase()
    return ''
  }

  function entityNamespace(ent) {
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw) { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw) return ''
    return namespaceOf(raw)
  }

  // Life_Server_v6.js levelDimId 와 같은 방식
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }

  function spawnTypeOf(event) {
    var t = null
    try { t = event.type } catch (e1) {}
    if (t == null) { try { t = event.getType() } catch (e2) {} }
    if (t == null) return ''
    return String(t).toUpperCase()
  }

  try {
    EntityEvents.checkSpawn(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = event.entity
        if (ent == null) return
        var dim = levelDimId(event.level)
        if (BLOCK_DIMS[dim] !== true) return
        var st = spawnTypeOf(event)

        if (dim === RRPG_DIM || dim === 'kubejs:rrpg_boss') {
          // 2026-12-24 형락님: "내가만든 커스텀몹아니면 모험차원에서 다지워"
          //   · raks_mobs:* (자체 몹) 은 통과 · COMMAND(/summon)·SPAWN_EGG 은 통과(뒤에서 RRPG_MobSpawner spawned 가 화이트리스트로 재검사)
          //   · 그 외 바닐라·모드 몹은 자연 스폰이든 어떤 사유든 모험·보스 차원에서 전부 차단
          var nsRrpg = entityNamespace(ent)
          if (nsRrpg === 'raks_mobs') return
          if (st === 'COMMAND' || st === 'SPAWN_EGG') return
          block = true
        } else {
          // 기본 월드 3종 — cataclysm:* · wom:* · hybrid_aquatic:* · bosses_of_mass_destruction:* · irons_spellbooks:* · mowziesmobs:* ·
          //   legendary_monsters:* · block_factorys_bosses:* · luminous_beasts:* · fdbosses:* · aquamirae:* 엔티티만 차단
          // (naturalist:* 는 2026-12-26 해제 · 바닐라·기타 모드 정상 스폰)
          var ns = entityNamespace(ent)
          if (ns === '' || BLOCK_NS[ns] !== true) return
          if (BLOCK_SPAWN_TYPES[st] !== true) {
            // 2026-12-27 BOMD(구조물 스포너의 MOB_SUMMONED) · 2026-12-28 irons_spellbooks·mowziesmobs 만 덧으로 차단 — 다른 모드의 MOB_SUMMONED 는 그대로 허용
            if (!(st === 'MOB_SUMMONED' && EXTRA_MOB_SUMMONED_NS[ns] === true)) return
          }
          block = true
        }
      } catch (err) {
        console.error(TAG + ' 스폰 검사 실패: ' + err)
        block = false
      }
      // cancel 은 try/catch 밖에서 마지막으로 — EventExit 예외를 삼키지 않게
      if (block) event.cancel()
    })
  } catch (eReg) {
    console.error(TAG + ' EntityEvents.checkSpawn 등록 실패: ' + eReg)
  }
})()
