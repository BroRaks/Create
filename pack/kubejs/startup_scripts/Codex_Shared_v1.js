// kubejs/startup_scripts/Codex_Shared_v1.js
// 📖 인벤토리 도감 탭 — 공용 정의 v2 (2026-12-24 · 생활 도감 / RRPG 도감 차원 분리 + 3열 수집 도감)
//
//   인벤토리 8탭 사이드 독의 '도감' 탭 화면(client_scripts/Codex_Client_v1.js)과
//   수집 기록 서버(client → server: Codex_Server_v1.js)이 함께 쓰는 표다.
//
//   ── 차원별 분리 ────────────────────────────────────────────────
//     · 생활 월드(오버월드 · 네더 · 엔더 등 kubejs:rrpg · kubejs:rrpg_boss 가 아닌 모든 차원)
//         → '생활 도감' 8종: 광물 · 작물 · 축산 · 어물 · 요리 · 약초 · 음식 · 잡화
//     · RRPG 월드(kubejs:rrpg · kubejs:rrpg_boss)
//         → 'RRPG 도감' 6종: 장비 · 몬스터 · 몬스터 재료 · 던전 · 사냥터 · 보스
//     · 화면은 지금 서 있는 차원의 도감만 보여 준다. 다른 쪽 탭은 뜨지 않는다.
//
//   ── 데이터 출처 (지어낸 값 없음) ──────────────────────────────
//     · 생활 품목 : server_scripts/Shop_Server_v12.js CATALOG_TABLE(상점 카탈로그 v29 · 2026-12-29 전 카테고리 재밸런스)의
//                   실제 매입가(sellPrice) · 같은 분류를 생활 도감 8종으로 나눈 표.
//                   어물의 커스텀 물고기 53종은 startup Fishing_Shared_v1.js (global.FishingCore.FISH).
//     · 장비      : global.RpgWeapon(SHARED_SWORDS · JOB_WEAPONS) · global.RpgCustomWeapons ·
//                   global.RpgAccessory · global.RpgJob.JOBS[].gear 를 화면을 열 때 읽는다.
//     · 몬스터    : server_scripts/RRPG_MobSpawner_Server_v1.js ZONES(2~4구역) +
//                   RRPG_MeadowMushroomSpawn_Server_v1.js(1구역 포자쟁이 2종) 이름·레벨 그대로.
//     · 사냥터·던전 : global.RRPGWorld.POIS (type 'hunt' · 'boss') + global.RpgBossSpore (보스 던전).
//     · 보스      : global.RpgBossSpore.BOSS (raks_mobs:spore_lord · Lv.20 · 체력 16,000).
//     · 몬스터 재료: RpgBossSpore REWARD · Forge/Attendance 강화 재료 6종.
//
//   ── 수집 기록 ──────────────────────────────────────────────────
//     · 서버 Codex_Server_v1.js 가 플레이어 persistentData 'raks_codex_v1' 에
//       { "<entryKey>": <처음 얻은 시각 ms> } JSON 문자열로 저장한다.
//     · 어물은 기존 낚시 기록(persistentData 'fishing_records_v1')을 그대로 읽어 합친다(덮어쓰지 않음).
//     · 기존 도감 화면(무기·직업·구역 백과)의 정보는 장비·몬스터·사냥터·보스 항목의 상세 줄에 남긴다.
//     · 무기 스킬 연결 표시는 없다(형락님 확정: 무기 스킬 자동 발동 같은 연결 기능 없음).
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0.
global.CodexCore = (function () {
  var VERSION = 2
  var DIM_RRPG = 'kubejs:rrpg'
  var DIM_RRPG_BOSS = 'kubejs:rrpg_boss'

  // ── 두 도감 (차원 묶음) ────────────────────────────────────────
  //   ms = 내 도감 '다음 칭호' 단계 [달성률 %, 칭호 이름]
  var SIDES = {
    life: {
      id: 'life', label: '생활 도감', short: '생활', tag: '생활 월드',
      ms: [[25, '생활 도감 입문자'], [50, '생활의 달인'], [100, '생활 도감 완성']]
    },
    rrpg: {
      id: 'rrpg', label: 'RRPG 도감', short: 'RRPG', tag: 'RRPG 월드',
      ms: [[25, 'RRPG 도감 입문자'], [50, 'RRPG 수집가'], [100, 'RRPG 도감 완성']]
    }
  }

  // ── 도감 달성률 마일스톤 보상 (2027-01-02 · 2번 기능) ─────────────
  //   생활 도감 / RRPG 도감 각각의 '전체 달성률' 기준 — 25% · 50% · 75% · 100%.
  //   달성 시 Codex_Server_v1.js 가 원(돈) + 칭호를 자동 지급한다 (중복 지급 0회 · persistentData 'raks_codex_ms_v1').
  //   title 이 있는 단계만 실제 /프로필 칭호를 지급한다 (50% [도감 탐구자] · 100% [완전 도감 마스터]).
  var MILESTONES = [
    { pct: 25, money: 50000, title: '' },
    { pct: 50, money: 150000, title: '도감 탐구자' },
    { pct: 75, money: 350000, title: '' },
    { pct: 100, money: 1000000, title: '완전 도감 마스터' }
  ]
  var MS_KEY = 'raks_codex_ms_v1'

  // ── 도감 분류 14종 (생활 8 · RRPG 6) ────────────────────────────
  //   color = 왼쪽 목록의 작은 표식 · ms = 보상 25% / 50% / 100% 칭호
  var CATS = [
    { id: 'mineral', side: 'life', label: '광물', src: '채광', color: (0xFFB08A3C | 0),
      ms: [[25, '견습 광부'], [50, '광석 감정가'], [100, '광맥의 주인']] },
    { id: 'crop', side: 'life', label: '작물', src: '농사 · 채집', color: (0xFF6E9A3C | 0),
      ms: [[25, '풋내기 농부'], [50, '작물 재배자'], [100, '황금 들판의 주인']] },
    { id: 'livestock', side: 'life', label: '축산', src: '축산', color: (0xFFB0705A | 0),
      ms: [[25, '목동'], [50, '가축 관리사'], [100, '목장의 주인']] },
    { id: 'fish', side: 'life', label: '어물', src: '낚시', color: (0xFF3E7FA0 | 0),
      ms: [[25, '입문 낚시꾼'], [50, '강태공'], [100, '어왕']] },
    { id: 'cook', side: 'life', label: '요리', src: '요리', color: (0xFFA8703C | 0),
      ms: [[25, '주방 보조'], [50, '요리사'], [100, '대요리사']] },
    { id: 'herb', side: 'life', label: '약초', src: '채집', color: (0xFF5E8A5A | 0),
      ms: [[25, '약초꾼'], [50, '한방 재주꾼'], [100, '산의 은자']] },
    { id: 'food', side: 'life', label: '음식', src: '교역 · 요리', color: (0xFFB08A5A | 0),
      ms: [[25, '간식 애호가'], [50, '미식가'], [100, '음식 평론가']] },
    { id: 'goods', side: 'life', label: '잡화', src: '사냥 · 채집', color: (0xFF8A7F6D | 0),
      ms: [[25, '수집가'], [50, '잡화 감정가'], [100, '만물 상인']] },
    { id: 'gear', side: 'rrpg', label: '장비', src: '드롭 · 보상', color: (0xFF9A5A3C | 0),
      ms: [[25, '견습 무기 소장가'], [50, '장비 수집가'], [100, '전설의 주인']] },
    { id: 'monster', side: 'rrpg', label: '몬스터', src: 'RRPG 사냥', color: (0xFF9A4A44 | 0),
      ms: [[25, '사냥 입문자'], [50, '몬스터 헌터'], [100, '토벌왕']] },
    { id: 'material', side: 'rrpg', label: '몬스터 재료', src: '보스 · 상점', color: (0xFF7A6AA0 | 0),
      ms: [[25, '재료 수집가'], [50, '연금술 견습'], [100, '재료의 대가']] },
    { id: 'dungeon', side: 'rrpg', label: '던전', src: '보스 던전', color: (0xFF6A4A7A | 0),
      ms: [[25, '던전 탐험가'], [50, '던전 정복자'], [100, '심장부의 주인']] },
    { id: 'hunt', side: 'rrpg', label: '사냥터', src: '구역 탐험', color: (0xFF4E8A52 | 0),
      ms: [[25, '초원 나그네'], [50, '사냥터 탐험가'], [100, '대륙의 발자취']] },
    { id: 'boss', side: 'rrpg', label: '보스', src: '보스 처치', color: (0xFFA0453C | 0),
      ms: [[25, '보스 도전자'], [50, '보스 사냥꾼'], [100, '균사체 정복자']] },
    // 2026-12-30 — 몬스터 도감 탭 (처치 수 · 드롭 · 권장 레벨 · 약점 · 발견/총 처치).
    //   수집 기록은 처치 수(persistentData 'raks_monsterdex_v1') 기준 — 1마리 처치 시 해금(발견).
    //   기존 '몬스터' 분류(스폰 표)는 그대로 두고 새 분류로 추가한다.
    { id: 'bestiary', side: 'rrpg', label: '몬스터 도감', src: '처치 기록', color: (0xFF7A3B3B | 0),
      ms: [[25, '견습 생태학자'], [50, '몬스터 생태학자'], [100, '몬스터 도감 완성']] }
  ]
  var CAT_BY_ID = {}
  for (var ci = 0; ci < CATS.length; ci++) CAT_BY_ID[CATS[ci].id] = CATS[ci]

  // ── 생활 도감 품목 (상점 카탈로그 v29 CATALOG_TABLE 에서 분류) ──
  //   [아이템 id, 매입가(원)] — 매입가 0 은 상점이 사지 않는 품목(화면은 '—')
  //   v29(2026-12-29): 상점 카탈로그 v29(광물·음식·전리품·목재·파생 블록 ×10)에 맞춰 이 표시용 매입가도 동기화.
  var LIFE_MINERAL = [
    ['minecraft:coal',800], ['minecraft:charcoal',600], ['minecraft:raw_iron',1200], ['minecraft:raw_gold',1500],
    ['minecraft:raw_copper',800], ['minecraft:lapis_lazuli',800], ['minecraft:redstone',500], ['minecraft:quartz',800],
    ['minecraft:amethyst_shard',1200], ['minecraft:flint',0], ['minecraft:clay_ball',300], ['minecraft:emerald',20000],
    ['minecraft:diamond',12000], ['minecraft:iron_ingot',2000], ['minecraft:gold_ingot',2500], ['minecraft:copper_ingot',1000],
    ['minecraft:gold_nugget',300], ['minecraft:netherite_scrap',20000], ['minecraft:netherite_ingot',80000], ['minecraft:iron_block',18000],
    ['minecraft:gold_block',22500], ['minecraft:copper_block',9000], ['minecraft:lapis_block',7200], ['minecraft:coal_block',8000],
    ['minecraft:redstone_block',4500], ['minecraft:emerald_block',180000], ['minecraft:diamond_block',108000], ['minecraft:netherite_block',720000],
  ]
  var LIFE_CROP = [
    ['minecraft:wheat',200], ['minecraft:wheat_seeds',100], ['minecraft:potato',200], ['minecraft:carrot',200],
    ['minecraft:beetroot',200], ['minecraft:sugar_cane',200], ['minecraft:pumpkin',800], ['minecraft:melon_slice',200],
    ['minecraft:apple',500], ['minecraft:sweet_berries',200], ['minecraft:cocoa_beans',400], ['minecraft:kelp',100],
    ['minecraft:glow_berries',600], ['create_winery:red_grapes',800], ['create_winery:white_grapes',800], ['farmersdelight:cabbage',500],
    ['farmersdelight:tomato',500], ['farmersdelight:onion',400], ['farmersdelight:rice',400], ['farmersdelight:cabbage_leaf',200],
    ['farmersdelight:pumpkin_slice',200], ['farmersdelight:cabbage_seeds',100], ['farmersdelight:tomato_seeds',100], ['minecraft:dried_kelp',300],
  ]
  var LIFE_LIVESTOCK = [
    ['minecraft:egg',300], ['minecraft:milk_bucket',1000], ['minecraft:honey_bottle',800], ['minecraft:leather',800],
    ['minecraft:rabbit_hide',600], ['minecraft:feather',200], ['minecraft:turtle_scute',4000],
  ]
  var LIFE_FISH_STATIC = [
    ['minecraft:cod',0], ['minecraft:salmon',0], ['minecraft:tropical_fish',800], ['minecraft:pufferfish',1000],
  ]
  var LIFE_COOK = [
    ['minecraft:bread',3000], ['minecraft:cookie',800], ['minecraft:pumpkin_pie',10000], ['minecraft:cake',26000],
    ['minecraft:mushroom_stew',7000], ['minecraft:beetroot_soup',10000], ['minecraft:rabbit_stew',14000], ['minecraft:baked_potato',1500],
    ['minecraft:golden_apple',120000], ['minecraft:golden_carrot',9000], ['createfood:meat_pie',11000], ['createfood:berry_pie',10000],
    ['createfood:smores_pie',10000], ['createfood:chicken_burger',8500], ['createfood:hamburger',8500], ['createfood:mutton_stew_bowl',7000],
    ['createfood:pork_stew_bowl',7000], ['createfood:shakshuka_bowl',7000], ['createfood:vegetable_burger',7000], ['createfood:fish_chowder_bowl',6500],
    ['createfood:macaroni_bowl',6000], ['createfood:panna_cotta_bowl',6000], ['createfood:pasta_plate',6000], ['createfood:scotch_egg',6000],
    ['createfood:kelp_soup_bowl',5500], ['createfood:nacho_bowl',5500], ['createfood:rice_pudding_bowl',5500], ['createfood:sausages',5500],
    ['createfood:fishcake',4500], ['createfood:sausage_patty',4500], ['createfood:cooked_beef_cuts',4000], ['createfood:fish_sticks',4000],
    ['createfood:beef_meatball',3500], ['createfood:donut_sugar',3500], ['createfood:tortilla_chip_bowl',3500], ['createfood:hash_browns',3200],
    ['createfood:scone',3000], ['createfood:tater_tots',3000], ['createfood:potato_chips',2800], ['createfood:meat_pie_slice',2600],
    ['createfood:french_toast_slice',2500], ['createfood:fried_egg_plate',2500], ['createfood:pretzel_stick',2500], ['createfood:berry_pie_slice',2400],
    ['createfood:smores_pie_slice',2400], ['createfood:biscuit',2200], ['createfood:pasta',2200], ['createfood:pita_chips',2200],
    ['createfood:pumpernickel_bread',2200], ['createfood:boiled_egg',1800], ['createfood:pita_bread',1800], ['createfood:shortbread_cookie',1800],
    ['createfood:graham_cracker',1400], ['createfood:toast_slice',1200], ['createfood:bread_slice',800], ['farmersdelight:honey_glazed_ham',17000],
    ['farmersdelight:smoked_ham',15000], ['farmersdelight:roast_chicken',14000], ['farmersdelight:shepherds_pie',14000], ['farmersdelight:ham',11000],
    ['farmersdelight:apple_pie',10000], ['farmersdelight:chocolate_pie',10000], ['farmersdelight:steak_and_potatoes',9000], ['farmersdelight:stuffed_pumpkin',9000],
    ['farmersdelight:pasta_with_meatballs',8500], ['farmersdelight:pasta_with_mutton_chop',8500], ['farmersdelight:ratatouille',8000], ['farmersdelight:beef_stew',7500],
    ['farmersdelight:dumplings',7500], ['farmersdelight:squid_ink_pasta',7500], ['farmersdelight:cabbage_rolls',7000], ['farmersdelight:fried_rice',7000],
    ['farmersdelight:hamburger',7000], ['farmersdelight:vegetable_noodles',7000], ['farmersdelight:baked_cod_stew',6500], ['farmersdelight:fish_stew',6500],
    ['farmersdelight:noodle_soup',6500], ['farmersdelight:chicken_soup',6000], ['farmersdelight:gleaming_salad',6000], ['farmersdelight:stuffed_potato',6000],
    ['farmersdelight:fruit_salad',5500], ['farmersdelight:mushroom_rice',5500], ['farmersdelight:mutton_wrap',5500], ['farmersdelight:pumpkin_soup',5500],
    ['farmersdelight:vegetable_soup',5500], ['farmersdelight:bacon_and_eggs',5000], ['farmersdelight:barbecue_stick',5000], ['farmersdelight:glow_berry_custard',5000],
    ['farmersdelight:nether_salad',5000], ['farmersdelight:onion_soup',5000], ['farmersdelight:bone_broth',4500], ['farmersdelight:cod_roll',4500],
    ['farmersdelight:salmon_roll',4500], ['farmersdelight:chicken_sandwich',4400], ['farmersdelight:kelp_roll',4200], ['farmersdelight:bacon_sandwich',4000],
    ['farmersdelight:mixed_salad',4000], ['farmersdelight:roasted_mutton_chops',4000], ['farmersdelight:egg_sandwich',3400], ['farmersdelight:apple_pie_slice',2400],
    ['farmersdelight:chocolate_pie_slice',2400], ['farmersdelight:pumpkin_pie_slice',2400], ['farmersdelight:cake_slice',2200], ['farmersdelight:beef_patty',1600],
    ['farmersdelight:cooked_bacon',1600], ['farmersdelight:cooked_mutton_chops',1600], ['farmersdelight:cooked_salmon_slice',1600], ['farmersdelight:cooked_chicken_cuts',1400],
    ['farmersdelight:cooked_cod_slice',1400], ['farmersdelight:honey_cookie',1400], ['farmersdelight:melon_popsicle',1400], ['farmersdelight:raw_pasta',1400],
    ['farmersdelight:sweet_berry_cookie',1400], ['farmersdelight:cooked_rice',1000], ['farmersdelight:fried_egg',1000], ['farmersdelight:kelp_roll_slice',1000],
    ['farmersdelight:pie_crust',800],
  ]
  var LIFE_HERB = [
    ['minecraft:dandelion',0], ['minecraft:poppy',0], ['minecraft:blue_orchid',0], ['minecraft:allium',0],
    ['minecraft:azure_bluet',0], ['minecraft:red_tulip',0], ['minecraft:orange_tulip',0], ['minecraft:white_tulip',0],
    ['minecraft:pink_tulip',0], ['minecraft:oxeye_daisy',0], ['minecraft:cornflower',0], ['minecraft:lily_of_the_valley',0],
    ['minecraft:torchflower',0], ['minecraft:sunflower',0], ['minecraft:lilac',0], ['minecraft:rose_bush',0],
    ['minecraft:peony',0], ['minecraft:pitcher_plant',0], ['minecraft:brown_mushroom',400], ['minecraft:red_mushroom',400],
    ['minecraft:nether_wart',600], ['minecraft:crimson_fungus',0], ['minecraft:warped_fungus',0],
  ]
  var LIFE_FOOD = [
    ['create_winery:champaign',16000], ['create_winery:bordeaux',13000], ['create_winery:zinfandel',11000], ['create_winery:cabernet_sauvignon',10500],
    ['create_winery:merlot',10000], ['create_winery:pinot_noir',9500], ['create_winery:rose',9500], ['create_winery:chardonnay',9000],
    ['create_winery:riesling',8500], ['create_winery:cider',5000], ['create_winery:grape_juice',2000], ['create_winery:apple_must',1600],
    ['create_winery:apple_juice',1400], ['create_winery:red_grape_pomace',300], ['create_winery:white_grape_pomace',300], ['createfood:cheesecake',12000],
    ['createfood:cheeseburger',9000], ['createfood:hot_dog',6500], ['createfood:pemmican',5000], ['createfood:cannoli',4500],
    ['createfood:cream_cheese',4500], ['createfood:milkshake_bottle',4500], ['createfood:mozzarella_sticks',4500], ['createfood:protein_bar',4500],
    ['createfood:breakfast_bar',4000], ['createfood:rabbit_jerky',4000], ['createfood:yogurt_bowl',4000], ['createfood:custard_bottle',3500],
    ['createfood:ricotta',3500], ['createfood:trail_mix',3500], ['createfood:butterscotch',3000], ['createfood:caramel',3000],
    ['createfood:cheese_pizza_slice',3000], ['createfood:fruit_leather',3000], ['createfood:gravy_bottle',3000], ['createfood:sour_cream_bottle',3000],
    ['createfood:toffee',3000], ['createfood:yogurt_bottle',3000], ['createfood:cheesecake_slice',2800], ['createfood:taco_sauce_bottle',2500],
    ['createfood:heavy_cream_bottle',2400], ['createfood:butter',2200], ['createfood:macaroni',2200], ['createfood:marshmallow',2200],
    ['createfood:apple_juice_bottle',2000], ['createfood:bun',1200], ['createfood:cheese_slice',1200], ['farmersdelight:sweet_berry_cheesecake',11500],
    ['farmersdelight:apple_cider',3000], ['farmersdelight:sweet_berry_cheesecake_slice',2800], ['farmersdelight:hot_cocoa',2600], ['farmersdelight:melon_juice',1800],
    ['farmersdelight:tomato_sauce',1800], ['farmersdelight:milk_bottle',1200], ['farmersdelight:wheat_dough',600],
  ]
  var LIFE_GOODS = [
    ['minecraft:string',300], ['minecraft:ink_sac',400], ['minecraft:bone',400], ['minecraft:gunpowder',800],
    ['minecraft:slime_ball',800], ['minecraft:blaze_rod',4000], ['minecraft:ender_pearl',4000], ['minecraft:magma_cream',6000],
    ['minecraft:ghast_tear',12000], ['minecraft:prismarine_shard',1200], ['minecraft:prismarine_crystals',1400], ['minecraft:nautilus_shell',6000],
    ['minecraft:phantom_membrane',5000],
  ]

  // ── RRPG 몬스터 — 실제 스폰 스크립트 값 ────────────────────────
  //   출처: RRPG_MobSpawner_Server_v1.js ZONES (2~4구역) ·
  //         RRPG_MeadowMushroomSpawn_Server_v1.js (1구역 갈색/붉은 포자쟁이)
  //   구역 레벨: RRPG_World_Shared_v1.js ZONES (1구역 Lv.1~4 · 2구역 Lv.5~9 · 3구역 Lv.10~14 · 4구역 Lv.15~20)
  var MONSTERS = [
    { id: 'raks_mobs:brown_sporeling', name: '갈색 포자쟁이', zone: 1, lv: 'Lv.1~4', kind: '우호',
      desc: '전용 모드 몹 raks_mobs(GeckoLib 3D · 전용 사운드) · 먼저 공격하지 않아요 · 햇빛에 타지 않음' },
    { id: 'raks_mobs:red_sporeling', name: '붉은 포자쟁이', zone: 1, lv: 'Lv.2~4', kind: '선공',
      desc: '전용 모드 몹 raks_mobs(GeckoLib 3D · 전용 사운드) · 먼저 공격하는 선공 · 안전지대 침입 시 제거' },
    { id: 'minecraft:zombie', name: '숲 좀비', zone: 2, lv: 'Lv.5~9', kind: '적대', desc: '2구역 숲 전용 스폰 · 붉은/초록 포자 구역 밖 숲에서 등장' },
    { id: 'minecraft:skeleton', name: '숲 해골', zone: 2, lv: 'Lv.5~9', kind: '적대', desc: '2구역 숲 전용 스폰' },
    { id: 'minecraft:spider', name: '숲 거미', zone: 2, lv: 'Lv.5~9', kind: '적대', desc: '2구역 숲 전용 스폰' },
    { id: 'minecraft:cave_spider', name: '숲 독거미', zone: 2, lv: 'Lv.5~9', kind: '적대', desc: '2구역 숲 전용 스폰' },
    { id: 'minecraft:wolf', name: '숲 늑대', zone: 2, lv: 'Lv.5~9', kind: '중립', desc: '2구역 숲 전용 스폰' },
    { id: 'minecraft:fox', name: '숲 여우', zone: 2, lv: 'Lv.5~9', kind: '중립', desc: '2구역 숲 전용 스폰' },
    { id: 'naturalist:bear', name: '숲 곰', zone: 2, lv: 'Lv.5~9', kind: '중립', desc: 'Naturalist 곰 · 중립/반격' },
    { id: 'naturalist:boar', name: '숲 멧돼지', zone: 2, lv: 'Lv.5~9', kind: '선공', desc: 'Naturalist 멧돼지 · 선공' },
    { id: 'minecraft:zombie', name: '늪지 좀비', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:bogged', name: '늪지 해골', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:drowned', name: '늪지 익사자', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:witch', name: '늪지 마녀', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:spider', name: '늪지 거미', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:cave_spider', name: '늪지 독거미', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰' },
    { id: 'minecraft:slime', name: '늪지 슬라임', zone: 4, lv: 'Lv.15~20', kind: '적대', desc: '4구역 늪지 전용 스폰 · 크기 2 (소환 NBT Size:2)' }
  ]
  var ZONE_NAME = { 1: '초원', 2: '숲', 3: '어두운 숲', 4: '늪지' }

  // ── 몬스터 도감 (2026-12-30) — 실제 존재하는 RRPG 스폰 몹 + 보스만 수록 ──────
  //   출처 (지어낸 값 없음 · 없는 몹 금지):
  //     · 갈색/붉은 포자쟁이 : server_scripts/RRPG_MeadowMushroomSpawn_Server_v1.js (1구역 초원 스폰 · 붉은은 minOffset 1 → Lv.2~4)
  //     · 숲 곰/숲 멧돼지   : server_scripts/RRPG_MobSpawner_Server_v1.js ZONES[2] (2구역 숲 전용 스폰)
  //     · 필드 몹 체력·공격·방어: RpgLevel_Shared_v1.js mobHpTarget / mobAtkTarget / mobArmorAdd 를
  //       구역 Lv 최소~최대에 넣어 계산한 범위값 (2027-01-01 선형 성장 · Lv.1 갈색 28.2 / Lv.4 갈색 40.6 등).
  //     · 보스 12종 : RpgBossSpore_Shared(BOSS · diffs) · RpgBossVoid_Shared(diffs) · RpgBossKnight_Server(DIFFS)
  //                   RpgBossCataclysm_Server(BOSSES[].diffs · tip · rew) · RpgDragonBoss_Server(DIFFS · MOB_ID)
  //     · 3·4구역(어두운 숲·늪지)과 2·3섬(5~12구역)은 현재 필드 스폰 0 (스포너 미연결) → 가짜 몹을 넣지 않는다.
  //     · 모험 월드(kubejs:rrpg · kubejs:rrpg_boss)는 바닐라 아이템 드롭이 막혀 있어(RRPG_NoVanillaLoot),
  //       필드 몹의 드롭은 '없음 · RRPG 경험치만'. 보스 드롭은 각 보스 스크립트의 보상 표(보통 기준) 그대로.
  //   hp/atk/def 문자열은 화면 표시용. 보스는 '쉬움 / 보통 / 어려움' 순(statNote), 필드는 'Lv.최소~최대 범위'.
  var BESTIARY = [
    { id: 'raks_mobs:brown_sporeling', name: '갈색 포자쟁이', kind: 'field', zone: '1구역 초원', lv: 'Lv.1~4',
      statNote: 'Lv.1~4 범위', hp: '28.2 ~ 40.6', atk: '3.0 ~ 3.3', def: '0 ~ 0.75',
      drops: '드롭 없음 · RRPG 경험치만 지급',
      weak: '중립 — 먼저 공격하지 않음 · 맞으면 반격 · 추적 20블록 · 햇빛 면역' },
    { id: 'raks_mobs:red_sporeling', name: '붉은 포자쟁이', kind: 'field', zone: '1구역 초원', lv: 'Lv.2~4',
      statNote: 'Lv.2~4 범위', hp: '37.8 ~ 47.5', atk: '3.5 ~ 3.8', def: '0.25 ~ 0.75',
      drops: '드롭 없음 · RRPG 경험치만 지급',
      weak: '선공 · 추적 20블록 · 초원 전체 최대 3마리 (30초마다 1마리)' },
    { id: 'naturalist:bear', name: '숲 곰', kind: 'field', zone: '2구역 숲', lv: 'Lv.5~9',
      statNote: 'Lv.5~9 범위', hp: '71.4 ~ 97.8', atk: '4.9 ~ 5.5', def: '1 ~ 2',
      drops: '드롭 없음 · RRPG 경험치만 지급',
      weak: '선공화 — 20블록 안에서 먼저 달려듦 · 크기 2배(히트박스 2.8×3.4) · 맞으면 반격' },
    { id: 'naturalist:boar', name: '숲 멧돼지', kind: 'field', zone: '2구역 숲', lv: 'Lv.5~9',
      statNote: 'Lv.5~9 범위', hp: '60.9 ~ 83.5', atk: '4.5 ~ 5.1', def: '1 ~ 2',
      drops: '드롭 없음 · RRPG 경험치만 지급',
      weak: '선공 · 크기 1.5배 · 반피 이하에서 50% 항전 / 50% 도주 후 유턴 돌진' },
    { id: 'raks_mobs:spore_lord', name: '균사체 포자 군주', aka: '균사체기사', kind: 'boss', zone: '균사체 심장부', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '8,800 / 16,000 / 28,000', atk: '30 · 패턴 피해 ×0.6 / ×1.0 / ×1.35', def: '8 / 12 / 18',
      drops: '포자 코어 1~2 · 강화석 8~12 (확정) · 마력 결정 50% · 성공률 보석 30% · 파괴 방지석 10% · 포자군주의 인장 12% · 균사핵 목걸이 20%',
      dropNote: '보통 기준',
      weak: '광역 포자 폭발 → 청록 안전 구역 3곳으로 피하기 · HP 50%에서 2페이즈 광폭화 · 4구역 늪지 제단(500,38)에서 입장',
      searchExtra: '보스 던전 4구역 늪지 기사 rrpg보스 입장 균사체기사' },
    { id: 'bosses_of_mass_destruction:void_blossom', name: '공허의 꽃', aka: '식물', kind: 'boss', zone: '공허의 꽃 동굴', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '5,000 / 7,500 / 11,500', atk: '7.5 / 14 / 16 · 패턴 피해 ×0.80 / ×1.00 / ×1.50', def: '8 / 12 / 18',
      drops: '강화석 8~12 (확정) · 마력 결정 45% · 성공률 보석 25% · 파괴 방지석 8%',
      dropNote: '보통 기준',
      weak: '바닥 예고 타일(가시 · 포자탄 · 꽃잎 칼날) 밖으로 회피 · 꽃봉오리 회복 차단 · 4구역 늪지 제단(443,-285)에서 입장',
      searchExtra: '보스 던전 4구역 늪지 rrpg보스 입장 식물 보이드' },
    { id: 'mowziesmobs:ferrous_wroughtnaut', name: '강철 기사', kind: 'boss', zone: '강철 성채', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '7,000 / 12,000 / 19,000', atk: '12 / 18 / 26 (내려찍기 18 / 27 / 39)', def: '8 / 12 / 18',
      drops: '강화석 8~12 (확정) · 마력 결정 50% · 성공률 보석 30% · 파괴 방지석 10%',
      dropNote: '보통 기준',
      weak: '내려찍기 도끼가 박힌 동안(27~84틱) 등 뒤 140°에서만 피해 · 정면 220° 무적 · /rrpg보스 입장 기사',
      searchExtra: '보스 던전 성채 rrpg보스 입장 기사' },
    { id: 'cataclysm:maledictus', name: '말레딕투스', kind: 'boss', zone: '서리 감옥', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '8,500 / 14,500 / 22,000', atk: '14 / 21 / 30', def: '8 / 11 / 14',
      drops: '강화석 9~14 (확정) · 마력 결정 47% · 성공률 보석 25% · 파괴 방지석 8%',
      dropNote: '보통 기준',
      weak: '내려찍기·함성 폭발은 보스 발밑 원형입니다. 공중 강타(유령 미늘창)는 착지 지점이 넓게 퍼집니다.',
      searchExtra: '보스 던전 서리 감옥 카타클리즘 rrpg보스 입장 말레딕투스' },
    { id: 'cataclysm:ignis', name: '이그니스', kind: 'boss', zone: '불타는 투기장', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '9,500 / 16,000 / 24,000', atk: '15 / 22 / 32', def: '9 / 12 / 15',
      drops: '강화석 10~16 (확정) · 마력 결정 52% · 성공률 보석 28% · 파괴 방지석 9%',
      dropNote: '보통 기준',
      weak: '대지울림(지진 파동)은 보스 주변 넓은 원형입니다. 궁극기 불기둥은 보스 정면 직선을 따라 터집니다.',
      searchExtra: '보스 던전 불타는 투기장 카타클리즘 rrpg보스 입장 이그니스' },
    { id: 'cataclysm:scylla', name: '스킬라', kind: 'boss', zone: '아크로폴리스', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '9,000 / 15,500 / 23,000', atk: '15 / 22 / 31', def: '8 / 11 / 14',
      drops: '강화석 10~16 (확정) · 마력 결정 52% · 성공률 보석 28% · 파괴 방지석 9%',
      dropNote: '보통 기준',
      weak: '방패 강타는 정면 3~6블록 앞 낙뢰입니다. 벼락 폭풍(넓은 원형)과 뇌전 고리(파동)는 반드시 밖으로 빠지세요.',
      searchExtra: '보스 던전 아크로폴리스 카타클리즘 rrpg보스 입장 스킬라' },
    { id: 'cataclysm:ender_guardian', name: '엔더가디언', kind: 'boss', zone: '무너진 성채', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '10,000 / 17,000 / 25,500', atk: '16 / 23 / 33', def: '9 / 12 / 15',
      drops: '강화석 11~18 (확정) · 마력 결정 57% · 성공률 보석 31% · 파괴 방지석 11%',
      dropNote: '보통 기준',
      weak: '발구르기(보이드 룬 고리)는 보스 반경 17블록까지 퍼집니다. 거대 파괴(페이즈)의 붉은 폭발은 더 넓습니다.',
      searchExtra: '보스 던전 무너진 성채 카타클리즘 rrpg보스 입장 엔더가디언' },
    { id: 'cataclysm:the_harbinger', name: '하빈저', kind: 'boss', zone: '고대 공장', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '11,000 / 18,500 / 27,500', atk: '17 / 24 / 34', def: '9 / 12 / 15',
      drops: '강화석 12~20 (확정) · 마력 결정 62% · 성공률 보석 34% · 파괴 방지석 12%',
      dropNote: '보통 기준',
      weak: '죽음의 레이저와 돌진은 보스 정면 직선입니다. 미사일은 플레이어 발밑에 떨어지니 즉시 이동하세요.',
      searchExtra: '보스 던전 고대 공장 카타클리즘 rrpg보스 입장 하빈저' },
    { id: 'cataclysm:netherite_monstrosity', name: '네더라이트몬스트로시티', aka: '몬스트로시티', kind: 'boss', zone: '영혼의 대장간', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '12,000 / 20,000 / 30,000', atk: '18 / 26 / 37', def: '11 / 14 / 17',
      drops: '강화석 13~22 (확정) · 마력 결정 67% · 성공률 보석 37% · 파괴 방지석 14%',
      dropNote: '보통 기준',
      weak: '화염 분출(고리형)은 보스 반경 15블록까지입니다. 용암 폭탄은 발밑 예고 원에서 벗어나세요.',
      searchExtra: '보스 던전 영혼의 대장간 카타클리즘 rrpg보스 입장 네더라이트몬스트로시티 몬스트로시티' },
    { id: 'cataclysm:ancient_remnant', name: '고대유물', kind: 'boss', zone: '저주받은 피라미드', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '13,000 / 22,000 / 32,500', atk: '19 / 27 / 38', def: '11 / 14 / 18',
      drops: '강화석 14~24 (확정) · 마력 결정 72% · 성공률 보석 40% · 파괴 방지석 15%',
      dropNote: '보통 기준',
      weak: '꼬리 내려찍기(반경 10)와 모래 폭풍(보스 주변 넓은 원)이 가장 위험합니다. 돌진은 직선 예고를 보고 피하세요.',
      searchExtra: '보스 던전 저주받은 피라미드 카타클리즘 rrpg보스 입장 고대유물' },
    { id: 'cataclysm:the_leviathan', name: '레비아탄', kind: 'boss', zone: '침몰한 도시', lv: 'Lv.20',
      statNote: '쉬움 / 보통 / 어려움', hp: '14,000 / 23,500 / 35,000', atk: '20 / 28 / 40', def: '12 / 15 / 18',
      drops: '강화석 15~26 (확정) · 마력 결정 77% · 성공률 보석 43% · 파괴 방지석 16%',
      dropNote: '보통 기준',
      weak: '물 밖에서는 레비아탄이 불멸입니다 — 물 수조 안에서 싸우세요. 심연 빔·돌진은 정면 직선, 꼬리 휩쓸기는 보스 주변 고리입니다.',
      searchExtra: '보스 던전 침몰한 도시 카타클리즘 rrpg보스 입장 레비아탄' },
    { id: 'raks_mobs:tri_obsidian_dragon', name: '삼두 흑요석 드래곤', aka: '드래곤', kind: 'boss', zone: '흑요석 투기장', lv: 'OP 테스트',
      statNote: '쉬움 / 보통 / 어려움', hp: '18,000 / 30,000 / 52,000', atk: '27 / 45 / 60.75', def: '8 / 12 / 18',
      drops: '없음 — OP 테스트 보스 (처치 보상 미지급)',
      weak: '전방 14블록 콘 물기(0.8초 전조) · 3두 포격 3발(6~48블록) · 넉백 면역 · /rrpg보스 입장 드래곤',
      searchExtra: '보스 던전 흑요석 투기장 rrpg보스 입장 드래곤' }
  ]

  // ── 몬스터 재료 — RpgBossSpore REWARD · Forge/Attendance 강화 재료 ──
  //   [아이템 id, 얻는 곳, 설명]
  var MATERIALS = [
    ['kubejs:spore_core', '균사체 포자 군주', '보스 처치 확정 보상(1~2개 · 첫 처치 2개) · 강화석 5개 / 마력 결정 1개 재료'],
    ['kubejs:enhance_stone', '보스 · 강화', '보스 확정 보상 8~12개(어려움 12~18개) · 장비 강화 재료'],
    ['kubejs:magic_crystal', '보스 · 강화', '보스 확률 보상(보통 50% · 어려움 100%) · 장비 강화 재료'],
    ['kubejs:luck_gem', '보스 · 강화', '보스 확률 보상(보통 30% · 어려움 55%) · 성공률 보석'],
    ['kubejs:protect_stone', '보스 · 강화', '보스 확률 보상(보통 10% · 어려움 25%) · 파괴 방지석'],
    ['kubejs:down_protect', '강화 · 상점', '하락 방지권 · 강화 한 번 동안 하락 확률 0% (+3강부터)']
  ]

  // ── 직업별 Lv.1 장비 폴백 · 등급 ────────────────────────────────
  var JOB_IDS = ['warrior', 'rogue', 'archer', 'mage']
  var JOB_FALLBACK = {
    warrior: { label: '전사', weaponName: '전사 검', color: (0xFFB03A2E | 0) },
    rogue: { label: '도적', weaponName: '도적 단검', color: (0xFF5D6D7E | 0) },
    archer: { label: '궁수', weaponName: '궁수 활', color: (0xFF4E7A3A | 0) },
    mage: { label: '법사', weaponName: '법사 지팡이', color: (0xFF6C3483 | 0) }
  }
  var RARITY = {
    common: { id: 'common', label: '일반', dot: (0xFF9A9488 | 0), color: (0xFF5E5A52 | 0) },
    uncommon: { id: 'uncommon', label: '고급', dot: (0xFF49A874 | 0), color: (0xFF2C7A52 | 0) },
    rare: { id: 'rare', label: '희귀', dot: (0xFF4A8FDB | 0), color: (0xFF2A5FA8 | 0) },
    epic: { id: 'epic', label: '전설', dot: (0xFFE0702A | 0), color: (0xFF9A4A14 | 0) }
  }
  var FISH_GRADE = {
    common: { label: '일반', color: (0xFF5E5A52 | 0) },
    uncommon: { label: '고급', color: (0xFF2C7A52 | 0) },
    rare: { label: '희귀', color: (0xFF2A5FA8 | 0) },
    legendary: { label: '전설', color: (0xFF9A4A14 | 0) },
    mythic: { label: '신화', color: (0xFF7A3E9A | 0) }
  }
  //   2026-12-26 — 3축 서식 (수역 강/바다 · 시간 낮/밤 · 날씨 비/맑음) — Fishing_Shared_v1.js HABITAT_SPEC/HABITAT_LABEL 과 같은 코드·라벨
  //     코드 = [시간_][날씨_]<수역>  라벨 = [낮/밤 ·] [비/맑음 ·] 강/바다
  var FISH_HABITAT = {
    river: '강', sea: '바다', any: '강 · 바다',
    day_river: '낮 · 강', night_river: '밤 · 강', rain_river: '비 · 강', clear_river: '맑음 · 강',
    day_sea: '낮 · 바다', night_sea: '밤 · 바다', rain_sea: '비 · 바다', clear_sea: '맑음 · 바다',
    day_rain_river: '낮 · 비 · 강', day_clear_river: '낮 · 맑음 · 강', night_rain_river: '밤 · 비 · 강', night_clear_river: '밤 · 맑음 · 강',
    day_rain_sea: '낮 · 비 · 바다', day_clear_sea: '낮 · 맑음 · 바다', night_rain_sea: '밤 · 비 · 바다', night_clear_sea: '밤 · 맑음 · 바다'
  }

  // ══════════════════════════════════════════════════════════════
  //  빌더 — 화면·서버가 같은 함수로 목록을 만든다
  // ══════════════════════════════════════════════════════════════
  function gObj(name) {
    try { if (typeof global !== 'undefined' && global && global[name]) return global[name] } catch (e) {}
    return null
  }
  function dimSideOf(dim) {
    var d = String(dim || '')
    if (d === DIM_RRPG || d === DIM_RRPG_BOSS) return 'rrpg'
    return 'life'
  }
  function catsOf(side) {
    var out = []
    for (var i = 0; i < CATS.length; i++) if (CATS[i].side === side) out.push(CATS[i])
    return out
  }
  function catById(id) {
    var c = CAT_BY_ID[String(id || '')]
    return c ? c : null
  }

  var CACHE = {}

  function mkItem(catId, id, price, src, extra) {
    var e = { key: 'i:' + id, cat: catId, kind: 'item', id: id, price: Number(price) || 0, src: src || '' }
    if (extra) { for (var k in extra) { if (extra.hasOwnProperty(k)) e[k] = extra[k] } }
    return e
  }
  function addList(out, catId, arr, src) {
    for (var i = 0; i < arr.length; i++) out.push(mkItem(catId, arr[i][0], arr[i][1], src))
  }
  function fishEntries(out) {
    var F = gObj('FishingCore')
    var list = []
    if (F && F.FISH && F.FISH.length) list = F.FISH
    for (var i = 0; i < list.length; i++) {
      var f = list[i]
      if (!f) continue
      var gr = FISH_GRADE[String(f.grade || 'common')] || FISH_GRADE.common
      var habCode = String(f.habitat || 'any')
      var hab = (F && F.HABITAT_LABEL && F.HABITAT_LABEL[habCode]) || FISH_HABITAT[habCode] || '강 · 바다'
      out.push(mkItem('fish', String(f.id || ('kubejs:' + f.base)), Number(f.basePrice) || 0, '낚시 · ' + hab, {
        name: String(f.name || ''), fishBase: String(f.base || ''),
        sub: gr.label + ' · ' + hab, desc: String(f.desc || '')
      }))
    }
  }
  function lifeEntries(catId) {
    var out = []
    var cat = catById(catId)
    var src = cat ? cat.src : ''
    if (catId === 'mineral') addList(out, catId, LIFE_MINERAL, src)
    else if (catId === 'crop') addList(out, catId, LIFE_CROP, src)
    else if (catId === 'livestock') addList(out, catId, LIFE_LIVESTOCK, src)
    else if (catId === 'cook') addList(out, catId, LIFE_COOK, src)
    else if (catId === 'herb') addList(out, catId, LIFE_HERB, src)
    else if (catId === 'food') addList(out, catId, LIFE_FOOD, src)
    else if (catId === 'goods') addList(out, catId, LIFE_GOODS, src)
    else if (catId === 'fish') {
      addList(out, catId, LIFE_FISH_STATIC, '낚시 · 강/바다')
      fishEntries(out)
    }
    return out
  }

  // ── RRPG 장비 — 런타임 표를 매번 새로 읽는다 ────────────────────
  function collectCustom() {
    var out = {}
    var CW = gObj('RpgCustomWeapons')
    if (CW && CW.WEAPONS) {
      for (var i = 0; i < CW.WEAPONS.length; i++) {
        var w = CW.WEAPONS[i]
        if (w && w.id) out[String(w.id)] = w
      }
    }
    return out
  }
  function jobLabelOf(jid) {
    var J = gObj('RpgJob')
    if (J && J.JOBS) {
      for (var i = 0; i < J.JOBS.length; i++) if (J.JOBS[i].id === jid) return String(J.JOBS[i].label || jid)
    }
    var f = JOB_FALLBACK[jid]
    return f ? f.label : '공용'
  }
  function gearEntries() {
    var out = []
    var seen = {}
    var W = gObj('RpgWeapon')
    var CW = collectCustom()
    function pushWeapon(id, job, customDef) {
      var sid = String(id || '')
      if (!sid || seen[sid]) return
      seen[sid] = 1
      var rk = 'common'
      var sub = jobLabelOf(job)
      var src = '드롭 · 보상 전용 (제작 레시피 없음)'
      var nm = ''
      var ex = { job: job, rarityKey: rk }
      if (sid.indexOf('minecraft:') === 0) {
        if (sid === 'minecraft:bow') src = '직업 선택 시 1회 지급 (궁수 활)'
        else if (job === 'shared') src = '기본 제작 (바닐라 기본 검)'
        else src = '바닐라 장비 — 제작 또는 드롭'
      } else if (job !== 'shared') {
        var J = gObj('RpgJob')
        var isStarter = false
        if (J && J.JOBS) {
          for (var i = 0; i < J.JOBS.length; i++) if (J.JOBS[i].id === job && String(J.JOBS[i].weapon || '') === sid) isStarter = true
        }
        if (isStarter) src = '직업 선택 시 1회 지급 (Lv.1 장비)'
      }
      if (customDef) {
        nm = String(customDef.name || '')
        var gr = String(customDef.rarity || customDef.grade || 'common').toLowerCase()
        if (gr === 'epic' || gr === 'legend' || gr === 'legendary') rk = 'epic'
        else if (gr === 'rare') rk = 'rare'
        else if (gr === 'uncommon') rk = 'uncommon'
        ex.rarityKey = rk
        ex.atk = Number(customDef.atk || 0)
        ex.spd = Number(customDef.spd || 0)
        var kd = String(customDef.kind || '')
        sub = jobLabelOf(job) + ' · ' + (RARITY[rk] ? RARITY[rk].label : '일반') + (kd ? (' · ' + kd) : '')
        ex.desc = String(customDef.tip || '')
      } else {
        sub = job === 'shared' ? '공용' : (jobLabelOf(job) + ' 전용')
      }
      out.push(mkItem('gear', sid, 0, src, { name: nm, sub: sub, job: job, rarityKey: ex.rarityKey, atk: ex.atk, spd: ex.spd, desc: ex.desc }))
    }
    var i, k
    if (W) {
      if (W.SHARED_SWORDS) for (i = 0; i < W.SHARED_SWORDS.length; i++) pushWeapon(W.SHARED_SWORDS[i], 'shared', CW[String(W.SHARED_SWORDS[i])] || null)
      for (i = 0; i < JOB_IDS.length; i++) {
        var jid = JOB_IDS[i]
        var arr = null
        try { arr = W.JOB_WEAPONS ? W.JOB_WEAPONS[jid] : null } catch (eA) { arr = null }
        if (!arr) continue
        for (k = 0; k < arr.length; k++) pushWeapon(arr[k], jid, CW[String(arr[k])] || null)
      }
    }
    for (var cid in CW) {
      if (!CW.hasOwnProperty(cid) || seen[cid]) continue
      var def = CW[cid]
      pushWeapon(cid, String(def.job || 'shared'), def)
    }
    // 장신구 — global.RpgAccessory
    var A = gObj('RpgAccessory')
    if (A && A.ITEMS) {
      for (i = 0; i < A.ITEMS.length; i++) {
        var ac = A.ITEMS[i]
        if (!ac || !ac.id || seen[String(ac.id)]) continue
        var aid = String(ac.id)
        seen[aid] = 1
        var tr = String(ac.tier || 'common').toLowerCase()
        var ark = 'common'
        if (tr === 'epic' || tr === 'legendary') ark = 'epic'
        else if (tr === 'rare') ark = 'rare'
        else if (tr === 'uncommon') ark = 'uncommon'
        var slotLb = ''
        try { slotLb = A.slotLabel ? String(A.slotLabel(ac.slot) || '') : String(ac.slot || '') } catch (eSl) { slotLb = String(ac.slot || '') }
        out.push(mkItem('gear', aid, 0, '장신구 — 드롭 · 보상', {
          name: String(ac.name || ''), job: 'acc',
          sub: '장신구 · ' + (RARITY[ark] ? RARITY[ark].label : '일반') + (slotLb ? (' · ' + slotLb) : ''),
          rarityKey: ark, desc: String(ac.flavor || '')
        }))
      }
    }
    // 직업 Lv.1 장비 세트(방어구) — global.RpgJob.JOBS[].gear 에서 무기(이미 있음)를 뺀 나머지
    var J2 = gObj('RpgJob')
    if (J2 && J2.JOBS) {
      for (i = 0; i < J2.JOBS.length; i++) {
        var jb = J2.JOBS[i]
        if (!jb || !jb.gear) continue
        for (k = 0; k < jb.gear.length; k++) {
          var gid = String(jb.gear[k] || '')
          if (!gid || seen[gid]) continue
          seen[gid] = 1
          out.push(mkItem('gear', gid, 0, '직업 선택 시 1회 지급 (Lv.1 장비)', {
            job: String(jb.id || ''), sub: String(jb.label || '') + ' 전용 · Lv.1 장비'
          }))
        }
      }
    }
    // 옛 성직자 계열 방어구·장신구 세트(관·예복·바지·신발·성물) — 4직업 개편에서 법사(mage) 전용 장비로 통합
    //   2026-12-24 구형 2D 무기 삭제: 옛 부적검(shaman_talisman)은 제거돼 이 세트에는 방어구 4부위 + 성물만 남는다.
    var LS = (J2 && J2.LEGACY_SHAMAN) ? J2.LEGACY_SHAMAN : null
    if (LS && LS.gear) {
      var lj = String(LS.targetJob || 'mage')
      var llabel = jobLabelOf(lj)
      for (k = 0; k < LS.gear.length; k++) {
        var lgid = String(LS.gear[k] || '')
        if (!lgid || seen[lgid]) continue
        seen[lgid] = 1
        out.push(mkItem('gear', lgid, 0, '직업 선택 시 1회 지급 (Lv.1 장비 · 성직자 세트)', {
          job: lj, sub: llabel + ' 전용 · Lv.1 장비'
        }))
      }
    }
    return out
  }
  function monsterEntries() {
    var out = []
    for (var i = 0; i < MONSTERS.length; i++) {
      var m = MONSTERS[i]
      var zn = ZONE_NAME[m.zone] || ''
      out.push({
        key: 'm:z' + m.zone + ':' + m.id, cat: 'monster', kind: 'monster', id: m.id, name: m.name,
        price: 0, src: 'RRPG ' + m.zone + '구역 · ' + zn, zone: m.zone, lv: m.lv,
        sub: m.zone + '구역 ' + zn + ' · ' + m.lv + ' · ' + m.kind, desc: m.desc
      })
    }
    return out
  }
  // ── 몬스터 도감 항목 — 1마리 처치(처치 수 ≥ 1) 시 발견/해금 ──────────
  function bestiaryEntries() {
    var out = []
    for (var i = 0; i < BESTIARY.length; i++) {
      var m = BESTIARY[i]
      var isBoss = (m.kind === 'boss')
      out.push({
        key: 'md:' + m.id, cat: 'bestiary', kind: 'bestiary', id: m.id, name: m.name,
        price: 0, src: m.zone, sub: m.zone + ' · ' + m.lv + ' · ' + (isBoss ? '보스' : '필드 몹'),
        desc: m.weak, zone: m.zone, lv: m.lv, boss: isBoss, aka: m.aka || '',
        glyph: isBoss ? 'crown' : 'knight',
        hp: m.hp, atk: m.atk, def: m.def, statNote: m.statNote || '', drops: m.drops, dropNote: m.dropNote || '', weak: m.weak,
        searchExtra: (isBoss ? '보스 ' : '필드 몹 ') + (m.aka || '') + ' ' + (m.searchExtra || '') + ' ' + m.drops + ' ' + m.weak
      })
    }
    return out
  }
  function materialEntries() {
    var out = []
    for (var i = 0; i < MATERIALS.length; i++) {
      out.push(mkItem('material', MATERIALS[i][0], 0, MATERIALS[i][1], { sub: '몬스터 재료', desc: MATERIALS[i][2] }))
    }
    return out
  }
  function dungeonEntries() {
    var out = []
    var BS = gObj('RpgBossSpore')
    if (BS && BS.DUNGEON) {
      var D = BS.DUNGEON
      var feeTxt = ''
      try {
        if (D.diffs && D.diffs.normal && D.diffs.hard) {
          feeTxt = '입장료 보통 ' + D.diffs.normal.fee + '원 · 어려움 ' + D.diffs.hard.fee + '원 · 하루 ' + D.dailyLimit + '회'
        }
      } catch (eF) {}
      out.push({
        key: 'd:boss_spore', cat: 'dungeon', kind: 'place', id: 'kubejs:rrpg_boss',
        name: String(D.bossSub || '균사체 심장부'), price: 0, src: '보스 던전 · kubejs:rrpg_boss',
        sub: '보스 던전 · ' + String(D.bossName || ''), desc: String(D.bossName || '') + ' — ' + feeTxt
      })
    }
    var RW = gObj('RRPGWorld')
    if (RW && RW.POIS) {
      for (var i = 0; i < RW.POIS.length; i++) {
        var p = RW.POIS[i]
        if (!p || p.type !== 'boss') continue
        out.push({
          key: 'd:poi:' + String(p.id || ''), cat: 'dungeon', kind: 'place', id: String(p.id || ''),
          name: String(p.name || '보스 입구'), price: 0, src: 'RRPG 보스 입구', sub: String(p.lvText || '') + ' · (' + Math.round(Number(p.x) || 0) + ', ' + Math.round(Number(p.z) || 0) + ')',
          desc: String(p.desc || '')
        })
      }
    }
    return out
  }
  function huntEntries() {
    var out = []
    var RW = gObj('RRPGWorld')
    if (RW && RW.POIS) {
      for (var i = 0; i < RW.POIS.length; i++) {
        var p = RW.POIS[i]
        if (!p || p.type !== 'hunt') continue
        out.push({
          key: 'h:' + String(p.id || ''), cat: 'hunt', kind: 'place', id: String(p.id || ''),
          name: String(p.name || '사냥터'), price: 0, src: 'RRPG 사냥터', zone: Number(p.zone) || 0,
          island: String(p.island || ''), lv: String(p.lvText || ''),
          sub: (p.zoneName ? String(p.zoneName) + ' · ' : '') + String(p.lvText || '') + ' · (' + Math.round(Number(p.x) || 0) + ', ' + Math.round(Number(p.z) || 0) + ')',
          desc: String(p.desc || '')
        })
      }
    }
    return out
  }
  function bossEntries() {
    var out = []
    var BS = gObj('RpgBossSpore')
    if (BS && BS.BOSS) {
      var B = BS.BOSS
      out.push({
        key: 'b:' + String(B.id || 'raks_mobs:spore_lord'), cat: 'boss', kind: 'boss', id: String(B.id || 'raks_mobs:spore_lord'),
        name: String(B.name || '균사체 포자 군주'), price: 0, src: '보스 던전 · ' + String(B.tags || 'rrpg_boss'),
        sub: '보스 · Lv.' + String(B.level || 20) + ' · 체력 ' + String(B.hp || 0), desc: '4구역 늪지 보스 · 제한 시간 ' + Math.round(Number(B.timeLimitTicks || 0) / 1200) + '분 · 처치 시 첫 처치 보상'
      })
    }
    return out
  }

  function buildEntries(catId) {
    var id = String(catId || '')
    var cat = catById(id)
    if (!cat) return []
    var out
    if (cat.side === 'life') out = lifeEntries(id)
    else if (id === 'gear') out = gearEntries()
    else if (id === 'monster') out = monsterEntries()
    else if (id === 'bestiary') out = bestiaryEntries()
    else if (id === 'material') out = materialEntries()
    else if (id === 'dungeon') out = dungeonEntries()
    else if (id === 'hunt') out = huntEntries()
    else if (id === 'boss') out = bossEntries()
    else out = []
    for (var i = 0; i < out.length; i++) {
      out[i].no = i + 1
      out[i].noText = 'No.' + pad3(i + 1)
    }
    return out
  }
  function entriesOf(catId) {
    var id = String(catId || '')
    if (!CACHE[id]) CACHE[id] = buildEntries(id)
    return CACHE[id]
  }
  function refresh() { CACHE = {} }

  function pad3(n) {
    var s = String(Math.floor(Number(n) || 0))
    while (s.length < 3) s = '0' + s
    return s
  }

  // 서버용 색인
  function itemKeyMap() {
    var map = {}
    for (var i = 0; i < CATS.length; i++) {
      var list = entriesOf(CATS[i].id)
      for (var k = 0; k < list.length; k++) {
        if (list[k].kind === 'item' && !list[k].fishBase) map[String(list[k].id)] = list[k].key
      }
    }
    return map
  }
  function fishBaseMap() {
    var map = {}
    var list = entriesOf('fish')
    for (var i = 0; i < list.length; i++) if (list[i].fishBase) map[String(list[i].fishBase)] = list[i].key
    return map
  }
  function monsterKeySet() {
    var set = {}
    var list = entriesOf('monster')
    for (var i = 0; i < list.length; i++) set[list[i].key] = 1
    return set
  }
  // 몬스터 도감 — 엔티티 id → 도감 키('md:<id>') O(1) 색인 (서버 처치 카운트가 매 처치마다 쓴다)
  function bestiaryKeyMap() {
    var map = {}
    for (var i = 0; i < BESTIARY.length; i++) map[String(BESTIARY[i].id)] = 'md:' + String(BESTIARY[i].id)
    return map
  }
  function huntKeyForZone(zone, island) {
    var list = entriesOf('hunt')
    var want = Number(zone) || 0
    var isl = String(island || '')
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].zone) !== want) continue
      if (isl && String(list[i].island || '') && String(list[i].island) !== isl) continue
      return list[i].key
    }
    return ''
  }

  return {
    VERSION: VERSION,
    DIM_RRPG: DIM_RRPG,
    DIM_RRPG_BOSS: DIM_RRPG_BOSS,
    SIDES: SIDES,
    MILESTONES: MILESTONES,
    MS_KEY: MS_KEY,
    CATS: CATS,
    MONSTERS: MONSTERS,
    BESTIARY: BESTIARY,
    RARITY: RARITY,
    FISH_GRADE: FISH_GRADE,
    JOB_IDS: JOB_IDS,
    JOB_FALLBACK: JOB_FALLBACK,
    REC_KEY: 'raks_codex_v1',
    dimSideOf: dimSideOf,
    catsOf: catsOf,
    catById: catById,
    entriesOf: entriesOf,
    refresh: refresh,
    itemKeyMap: itemKeyMap,
    fishBaseMap: fishBaseMap,
    monsterKeySet: monsterKeySet,
    bestiaryKeyMap: bestiaryKeyMap,
    huntKeyForZone: huntKeyForZone,
    cli: {}
  }
})()
