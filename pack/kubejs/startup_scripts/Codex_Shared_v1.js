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
//     · 생활 품목 : server_scripts/Shop_Server_v12.js CATALOG_TABLE(상점 카탈로그 v28 · 2026-12-27 매입가 2배)의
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
      ms: [[25, '보스 도전자'], [50, '보스 사냥꾼'], [100, '균사체 정복자']] }
  ]
  var CAT_BY_ID = {}
  for (var ci = 0; ci < CATS.length; ci++) CAT_BY_ID[CATS[ci].id] = CATS[ci]

  // ── 생활 도감 품목 (상점 카탈로그 v28 CATALOG_TABLE 에서 분류) ──
  //   [아이템 id, 매입가(원)] — 매입가 0 은 상점이 사지 않는 품목(화면은 '—')
  //   v28(2026-12-27): 상점 카탈로그 v28 매입가 2배 상향에 맞춰 이 표시용 매입가도 ×2 동기화.
  var LIFE_MINERAL = [
    ['minecraft:coal',80], ['minecraft:charcoal',60], ['minecraft:raw_iron',120], ['minecraft:raw_gold',150],
    ['minecraft:raw_copper',80], ['minecraft:lapis_lazuli',80], ['minecraft:redstone',50], ['minecraft:quartz',80],
    ['minecraft:amethyst_shard',120], ['minecraft:flint',0], ['minecraft:clay_ball',30], ['minecraft:emerald',2000],
    ['minecraft:diamond',1200], ['minecraft:iron_ingot',200], ['minecraft:gold_ingot',250], ['minecraft:copper_ingot',100],
    ['minecraft:gold_nugget',30], ['minecraft:netherite_scrap',2000], ['minecraft:netherite_ingot',8000], ['minecraft:iron_block',1800],
    ['minecraft:gold_block',2250], ['minecraft:copper_block',900], ['minecraft:lapis_block',720], ['minecraft:coal_block',800],
    ['minecraft:redstone_block',450], ['minecraft:emerald_block',18000], ['minecraft:diamond_block',10800], ['minecraft:netherite_block',72000],
  ]
  var LIFE_CROP = [
    ['minecraft:wheat',20], ['minecraft:wheat_seeds',10], ['minecraft:potato',20], ['minecraft:carrot',20],
    ['minecraft:beetroot',20], ['minecraft:sugar_cane',20], ['minecraft:pumpkin',80], ['minecraft:melon_slice',20],
    ['minecraft:apple',50], ['minecraft:sweet_berries',20], ['minecraft:cocoa_beans',40], ['minecraft:kelp',10],
    ['minecraft:glow_berries',60], ['create_winery:red_grapes',80], ['create_winery:white_grapes',80], ['farmersdelight:cabbage',50],
    ['farmersdelight:tomato',50], ['farmersdelight:onion',40], ['farmersdelight:rice',40], ['farmersdelight:cabbage_leaf',20],
    ['farmersdelight:pumpkin_slice',20], ['farmersdelight:cabbage_seeds',10], ['farmersdelight:tomato_seeds',10], ['minecraft:dried_kelp',30],
  ]
  var LIFE_LIVESTOCK = [
    ['minecraft:egg',30], ['minecraft:milk_bucket',100], ['minecraft:honey_bottle',80], ['minecraft:leather',80],
    ['minecraft:rabbit_hide',60], ['minecraft:feather',20], ['minecraft:turtle_scute',400],
  ]
  var LIFE_FISH_STATIC = [
    ['minecraft:cod',0], ['minecraft:salmon',0], ['minecraft:tropical_fish',80], ['minecraft:pufferfish',100],
  ]
  var LIFE_COOK = [
    ['minecraft:bread',300], ['minecraft:cookie',80], ['minecraft:pumpkin_pie',1000], ['minecraft:cake',2600],
    ['minecraft:mushroom_stew',700], ['minecraft:beetroot_soup',1000], ['minecraft:rabbit_stew',1400], ['minecraft:baked_potato',150],
    ['minecraft:golden_apple',12000], ['minecraft:golden_carrot',900], ['createfood:meat_pie',1100], ['createfood:berry_pie',1000],
    ['createfood:smores_pie',1000], ['createfood:chicken_burger',850], ['createfood:hamburger',850], ['createfood:mutton_stew_bowl',700],
    ['createfood:pork_stew_bowl',700], ['createfood:shakshuka_bowl',700], ['createfood:vegetable_burger',700], ['createfood:fish_chowder_bowl',650],
    ['createfood:macaroni_bowl',600], ['createfood:panna_cotta_bowl',600], ['createfood:pasta_plate',600], ['createfood:scotch_egg',600],
    ['createfood:kelp_soup_bowl',550], ['createfood:nacho_bowl',550], ['createfood:rice_pudding_bowl',550], ['createfood:sausages',550],
    ['createfood:fishcake',450], ['createfood:sausage_patty',450], ['createfood:cooked_beef_cuts',400], ['createfood:fish_sticks',400],
    ['createfood:beef_meatball',350], ['createfood:donut_sugar',350], ['createfood:tortilla_chip_bowl',350], ['createfood:hash_browns',320],
    ['createfood:scone',300], ['createfood:tater_tots',300], ['createfood:potato_chips',280], ['createfood:meat_pie_slice',260],
    ['createfood:french_toast_slice',250], ['createfood:fried_egg_plate',250], ['createfood:pretzel_stick',250], ['createfood:berry_pie_slice',240],
    ['createfood:smores_pie_slice',240], ['createfood:biscuit',220], ['createfood:pasta',220], ['createfood:pita_chips',220],
    ['createfood:pumpernickel_bread',220], ['createfood:boiled_egg',180], ['createfood:pita_bread',180], ['createfood:shortbread_cookie',180],
    ['createfood:graham_cracker',140], ['createfood:toast_slice',120], ['createfood:bread_slice',80], ['farmersdelight:honey_glazed_ham',1700],
    ['farmersdelight:smoked_ham',1500], ['farmersdelight:roast_chicken',1400], ['farmersdelight:shepherds_pie',1400], ['farmersdelight:ham',1100],
    ['farmersdelight:apple_pie',1000], ['farmersdelight:chocolate_pie',1000], ['farmersdelight:steak_and_potatoes',900], ['farmersdelight:stuffed_pumpkin',900],
    ['farmersdelight:pasta_with_meatballs',850], ['farmersdelight:pasta_with_mutton_chop',850], ['farmersdelight:ratatouille',800], ['farmersdelight:beef_stew',750],
    ['farmersdelight:dumplings',750], ['farmersdelight:squid_ink_pasta',750], ['farmersdelight:cabbage_rolls',700], ['farmersdelight:fried_rice',700],
    ['farmersdelight:hamburger',700], ['farmersdelight:vegetable_noodles',700], ['farmersdelight:baked_cod_stew',650], ['farmersdelight:fish_stew',650],
    ['farmersdelight:noodle_soup',650], ['farmersdelight:chicken_soup',600], ['farmersdelight:gleaming_salad',600], ['farmersdelight:stuffed_potato',600],
    ['farmersdelight:fruit_salad',550], ['farmersdelight:mushroom_rice',550], ['farmersdelight:mutton_wrap',550], ['farmersdelight:pumpkin_soup',550],
    ['farmersdelight:vegetable_soup',550], ['farmersdelight:bacon_and_eggs',500], ['farmersdelight:barbecue_stick',500], ['farmersdelight:glow_berry_custard',500],
    ['farmersdelight:nether_salad',500], ['farmersdelight:onion_soup',500], ['farmersdelight:bone_broth',450], ['farmersdelight:cod_roll',450],
    ['farmersdelight:salmon_roll',450], ['farmersdelight:chicken_sandwich',440], ['farmersdelight:kelp_roll',420], ['farmersdelight:bacon_sandwich',400],
    ['farmersdelight:mixed_salad',400], ['farmersdelight:roasted_mutton_chops',400], ['farmersdelight:egg_sandwich',340], ['farmersdelight:apple_pie_slice',240],
    ['farmersdelight:chocolate_pie_slice',240], ['farmersdelight:pumpkin_pie_slice',240], ['farmersdelight:cake_slice',220], ['farmersdelight:beef_patty',160],
    ['farmersdelight:cooked_bacon',160], ['farmersdelight:cooked_mutton_chops',160], ['farmersdelight:cooked_salmon_slice',160], ['farmersdelight:cooked_chicken_cuts',140],
    ['farmersdelight:cooked_cod_slice',140], ['farmersdelight:honey_cookie',140], ['farmersdelight:melon_popsicle',140], ['farmersdelight:raw_pasta',140],
    ['farmersdelight:sweet_berry_cookie',140], ['farmersdelight:cooked_rice',100], ['farmersdelight:fried_egg',100], ['farmersdelight:kelp_roll_slice',100],
    ['farmersdelight:pie_crust',80],
  ]
  var LIFE_HERB = [
    ['minecraft:dandelion',0], ['minecraft:poppy',0], ['minecraft:blue_orchid',0], ['minecraft:allium',0],
    ['minecraft:azure_bluet',0], ['minecraft:red_tulip',0], ['minecraft:orange_tulip',0], ['minecraft:white_tulip',0],
    ['minecraft:pink_tulip',0], ['minecraft:oxeye_daisy',0], ['minecraft:cornflower',0], ['minecraft:lily_of_the_valley',0],
    ['minecraft:torchflower',0], ['minecraft:sunflower',0], ['minecraft:lilac',0], ['minecraft:rose_bush',0],
    ['minecraft:peony',0], ['minecraft:pitcher_plant',0], ['minecraft:brown_mushroom',40], ['minecraft:red_mushroom',40],
    ['minecraft:nether_wart',60], ['minecraft:crimson_fungus',0], ['minecraft:warped_fungus',0],
  ]
  var LIFE_FOOD = [
    ['create_winery:champaign',1600], ['create_winery:bordeaux',1300], ['create_winery:zinfandel',1100], ['create_winery:cabernet_sauvignon',1050],
    ['create_winery:merlot',1000], ['create_winery:pinot_noir',950], ['create_winery:rose',950], ['create_winery:chardonnay',900],
    ['create_winery:riesling',850], ['create_winery:cider',500], ['create_winery:grape_juice',200], ['create_winery:apple_must',160],
    ['create_winery:apple_juice',140], ['create_winery:red_grape_pomace',30], ['create_winery:white_grape_pomace',30], ['createfood:cheesecake',1200],
    ['createfood:cheeseburger',900], ['createfood:hot_dog',650], ['createfood:pemmican',500], ['createfood:cannoli',450],
    ['createfood:cream_cheese',450], ['createfood:milkshake_bottle',450], ['createfood:mozzarella_sticks',450], ['createfood:protein_bar',450],
    ['createfood:breakfast_bar',400], ['createfood:rabbit_jerky',400], ['createfood:yogurt_bowl',400], ['createfood:custard_bottle',350],
    ['createfood:ricotta',350], ['createfood:trail_mix',350], ['createfood:butterscotch',300], ['createfood:caramel',300],
    ['createfood:cheese_pizza_slice',300], ['createfood:fruit_leather',300], ['createfood:gravy_bottle',300], ['createfood:sour_cream_bottle',300],
    ['createfood:toffee',300], ['createfood:yogurt_bottle',300], ['createfood:cheesecake_slice',280], ['createfood:taco_sauce_bottle',250],
    ['createfood:heavy_cream_bottle',240], ['createfood:butter',220], ['createfood:macaroni',220], ['createfood:marshmallow',220],
    ['createfood:apple_juice_bottle',200], ['createfood:bun',120], ['createfood:cheese_slice',120], ['farmersdelight:sweet_berry_cheesecake',1150],
    ['farmersdelight:apple_cider',300], ['farmersdelight:sweet_berry_cheesecake_slice',280], ['farmersdelight:hot_cocoa',260], ['farmersdelight:melon_juice',180],
    ['farmersdelight:tomato_sauce',180], ['farmersdelight:milk_bottle',120], ['farmersdelight:wheat_dough',60],
  ]
  var LIFE_GOODS = [
    ['minecraft:string',30], ['minecraft:ink_sac',40], ['minecraft:bone',40], ['minecraft:gunpowder',80],
    ['minecraft:slime_ball',80], ['minecraft:blaze_rod',400], ['minecraft:ender_pearl',400], ['minecraft:magma_cream',600],
    ['minecraft:ghast_tear',1200], ['minecraft:prismarine_shard',120], ['minecraft:prismarine_crystals',140], ['minecraft:nautilus_shell',600],
    ['minecraft:phantom_membrane',500],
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
    CATS: CATS,
    MONSTERS: MONSTERS,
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
    huntKeyForZone: huntKeyForZone,
    cli: {}
  }
})()
