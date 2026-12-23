// kubejs/startup_scripts/Codex_Shared_v1.js
// 📖 인벤토리 도감 탭 — 공용 정의 (v1 · 2026-12-21)
//
//   인벤토리 7탭 사이드 독의 '도감' 탭 화면(client_scripts/Codex_Client_v1.js)이 쓰는 표다.
//   · 도감 분류 3종 : 무기 도감 · 직업 · 스킬 도감 · 구역 · 몬스터 도감
//   · 무기 직업 필터 7종 (전체 · 공용 · 전사 · 도적 · 궁수 · 법사 · 도사)
//   · 아이템 등급(희귀도) 4단계 — 바닐라 rarity 색과 등급명
//   · 구역별 몬스터 안내 — RRPG 실제 스폰 스크립트 값 (지어낸 수치 없음)
//   · NoGearCraft(제작 차단) 무기 목록 — 획득 안내에만 사용
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0.
global.CodexCore = (function () {
  var VERSION = 1

  // ── 도감 분류 3종 (본문 위쪽 탭) ─────────────────────────────────
  var CATS = [
    { id: 'weapon', label: '무기 도감', short: '무기', icon: 'knight' },
    { id: 'job', label: '직업 · 스킬', short: '직업', icon: 'crest' },
    { id: 'zone', label: '구역 · 몬스터', short: '구역', icon: 'map' }
  ]

  // ── 무기 직업 필터 7종 (왼쪽 분류 목록) ──────────────────────────
  //   job 필터의 라벨·색은 RpgJob_Shared_v1.js 의 JOBS 와 같은 값이다(화면은 런타임에 JOBS 를 읽는다).
  var FILTERS = [
    { id: 'all', label: '전체' },
    { id: 'shared', label: '공용' },
    { id: 'warrior', label: '전사' },
    { id: 'rogue', label: '도적' },
    { id: 'archer', label: '궁수' },
    { id: 'mage', label: '법사' },
    { id: 'shaman', label: '도사' }
  ]
  var JOB_IDS = ['warrior', 'rogue', 'archer', 'mage', 'shaman']

  // ── 아이템 등급(희귀도) — 바닐라 ItemStack.getRarity() 4단계 ──────
  //   라벨은 RpgCustomWeapons_Shared_v1.js 의 RARITY_LABEL 과 같은 값(일반 · 고급 · 희귀 · 전설).
  //   color = 밝은 종이 위에 쓰는 글자색 · dot = 작은 표식 · hi = 강조
  var RARITY = {
    common: { id: 'common', label: '일반', color: (0xFF5E5A52 | 0), dot: (0xFF9A9488 | 0), hi: (0xFFD8DEE9 | 0) },
    uncommon: { id: 'uncommon', label: '고급', color: (0xFF2C7A52 | 0), dot: (0xFF49A874 | 0), hi: (0xFFB6F0CE | 0) },
    rare: { id: 'rare', label: '희귀', color: (0xFF2A5FA8 | 0), dot: (0xFF4A8FDB | 0), hi: (0xFFC3E2FF | 0) },
    epic: { id: 'epic', label: '전설', color: (0xFF9A4A14 | 0), dot: (0xFFE0702A | 0), hi: (0xFFFFD3AE | 0) }
  }

  // ── 공용 기본 검 6종의 한국어 이름 (이름을 못 읽을 때의 폴백) ────
  var SHARED_SWORD_NAMES = {
    'minecraft:wooden_sword': '나무 검',
    'minecraft:stone_sword': '돌 검',
    'minecraft:iron_sword': '철 검',
    'minecraft:golden_sword': '금 검',
    'minecraft:diamond_sword': '다이아몬드 검',
    'minecraft:netherite_sword': '네더라이트 검'
  }

  // ── 제작 차단(NoGearCraft) 무기 71종 ─────────────────────────────
  //   NoGearCraft_Client_v1.js · NoGearCraft_Server_v1.js 의 BLOCKED(211종) 가운데
  //   RpgWeapon 무기 분류표에 들어 있는 것만 추린 목록. 도감의 '획득 안내' 한 줄에 쓴다.
  //   NoGearCraft 목록이 바뀌면 codex_qa 가 여기와 대조해 알려 준다.
  var NO_CRAFT = {
    'aquamirae:remnant_saber': 1, 'aquamirae:shatterblade': 1, 'aquamirae:terrible_blade': 1,
    'aquamirae:terrible_chakram': 1, 'aquamirae:terrible_cleaver': 1, 'aquamirae:terrible_fang': 1,
    'block_factorys_bosses:kraken_trident': 1, 'born_in_chaos_v1:bonescaller_staff': 1, 'born_in_chaos_v1:carrot_sword': 1,
    'born_in_chaos_v1:dark_ritual_dagger': 1, 'born_in_chaos_v1:darkwarblade': 1, 'born_in_chaos_v1:frostbitten_blade': 1,
    'born_in_chaos_v1:great_reaper_axe': 1, 'born_in_chaos_v1:intoxicating_dagger': 1, 'born_in_chaos_v1:nightmare_scythe': 1,
    'born_in_chaos_v1:nut_hammer': 1, 'born_in_chaos_v1:sharpened_dark_metal_sword': 1, 'born_in_chaos_v1:shell_mace': 1,
    'born_in_chaos_v1:skullbreaker_hammer': 1, 'born_in_chaos_v1:soul_cutlass': 1, 'born_in_chaos_v1:spider_bite_sword': 1,
    'born_in_chaos_v1:spiritual_sword': 1, 'born_in_chaos_v1:staff_of_magic_arrows': 1, 'born_in_chaos_v1:sweet_axe': 1,
    'born_in_chaos_v1:sweet_sword': 1, 'bosses_of_mass_destruction:earthdive_spear': 1, 'cataclysm:ancient_spear': 1,
    'cataclysm:astrape': 1, 'cataclysm:black_steel_axe': 1, 'cataclysm:black_steel_sword': 1,
    'cataclysm:brontes': 1, 'cataclysm:ceraunus': 1, 'cataclysm:cursed_bow': 1,
    'cataclysm:gauntlet_of_bulwark': 1, 'cataclysm:gauntlet_of_maelstrom': 1, 'cataclysm:laser_gatling': 1,
    'cataclysm:meat_shredder': 1, 'cataclysm:soul_render': 1, 'cataclysm:the_annihilator': 1,
    'cataclysm:the_immolator': 1, 'cataclysm:the_incinerator': 1, 'cataclysm:void_assault_shoulder_weapon': 1,
    'cataclysm:wither_assault_shoulder_weapon': 1, 'cataclysm:wrath_of_the_desert': 1, 'cnb:cinder_sword': 1,
    'deeperdarker:resonarium_axe': 1, 'deeperdarker:resonarium_sword': 1, 'deeperdarker:sonorous_staff': 1,
    'deeperdarker:warden_axe': 1, 'deeperdarker:warden_sword': 1, 'legendary_monsters:axe_of_lightning': 1,
    'legendary_monsters:chorus_blade': 1, 'legendary_monsters:chorus_cannon': 1, 'legendary_monsters:dinosaur_bone_club': 1,
    'legendary_monsters:enderitium_axe': 1, 'legendary_monsters:enderitium_sword': 1, 'legendary_monsters:golden_halbert': 1,
    'legendary_monsters:knights_sword': 1, 'legendary_monsters:monstrous_anchor': 1, 'legendary_monsters:mossy_hammer': 1,
    'legendary_monsters:sand_cannon': 1, 'legendary_monsters:shattered_greatsword': 1, 'legendary_monsters:void_sword': 1,
    'legendary_monsters:wand_of_clouds': 1, 'legendary_monsters:withered_scythe': 1, 'luminous_halloween:pumpkin_sword': 1,
    'mowziesmobs:blowgun': 1, 'mowziesmobs:naga_fang_dagger': 1, 'mowziesmobs:spear': 1,
    'royalvariations:royal_bow': 1, 'royalvariations:spectral_gauntlet': 1
  }

  // ── 직업별 Lv.1 장비(무기) 이름 폴백 ─────────────────────────────
  //   화면은 런타임에 global.RpgJob.JOBS 를 먼저 읽는다. 그게 없을 때만 쓴다.
  var JOB_FALLBACK = {
    warrior: { label: '전사', role: '근접 · 탱커', color: (0xFFB03A2E | 0), weaponName: '전사 검' },
    rogue: { label: '도적', role: '근접 · 폭딜', color: (0xFF5D6D7E | 0), weaponName: '도적 단검' },
    archer: { label: '궁수', role: '원거리', color: (0xFF4E7A3A | 0), weaponName: '궁수 활' },
    mage: { label: '법사', role: '원거리 · 광역', color: (0xFF6C3483 | 0), weaponName: '법사 지팡이' },
    shaman: { label: '도사', role: '지원 · 회복', color: (0xFFB7950B | 0), weaponName: '도사 부적검' }
  }

  // ── 구역별 몬스터 — 실제 팩 데이터 ───────────────────────────────
  //   출처: server_scripts/RRPG_MeadowMushroomSpawn_Server_v1.js (소환 수치·간격·상한)
  //         server_scripts/RpgLevel_Server_v1.js (구역 레벨 · 붉은 포자쟁이 Lv.2~4 보정)
  //         startup_scripts/RRPG_World_Shared_v1.js (구역 1 초원만)
  //   ※ RRPG 차원은 자연 스폰이 차단되어 있고(InControl · RpgModSpawnBlock), 지금은
  //      초원 1구역의 포자쟁이 2종만 스크립트로 배치되어 있다. 없는 몬스터를 지어내지 않는다.
  //   ※ 이 표를 고치면 codex_qa 가 스크립트 상수와 대조한다.
  var ZONE_MONSTERS = {
    1: [
      {
        id: 'cnb:sporeling', variant: 'brown', name: '갈색 포자쟁이', kind: 'friendly', kindLabel: '우호',
        lvText: 'Lv.1~4', hp: 24, atk: 3, armor: 0, speed: 0.2, follow: 24,
        spawn: '5초마다 1마리 · 초원 전체 24마리 · 플레이어 주변 6마리',
        spacing: '서로 16칸 이상 · 플레이어 26~44칸 링',
        note: '먼저 공격하지 않아요 · 뼛가루로 길들이기 가능'
      },
      {
        id: 'cnb:sporeling', variant: 'red', name: '붉은 포자쟁이', kind: 'hostile', kindLabel: '선공',
        lvText: 'Lv.2~4', hp: 18, atk: 2, armor: 0, speed: 0.2, follow: 32,
        spawn: '30초마다 1마리 · 초원 전체 3마리 · 플레이어 주변 1마리',
        spacing: '붉은끼리 32칸 · 갈색과 12칸 이상 · 플레이어 20~30칸 링',
        note: '먼저 공격하는 선공 몹 · 안전지대에 들어오면 1초 점검에서 제거'
      }
    ]
  }
  var MONSTER_SOURCE = '출처: RRPG_MeadowMushroomSpawn_Server_v1 · RpgLevel_Server_v1'

  // ── 구역 공통 안내 (실제 규칙) ───────────────────────────────────
  //   RRPG_Server_v1.js · RpgModSpawnBlock_Server_v1.js · RpgLevel_Server_v1.js
  var SAFE_TIPS = [
    '적대 몹 스폰·침입 차단 (안전구역 섬 마을 전체) · PvP 차단',
    '안전구역 마을: 대장간·상점·여관·약초 상점 · 외곽 우물 · 훈련 허수아비',
    '능력치 탭에서 직업을 처음 한 번 선택할 수 있어요'
  ]
  var LEVEL_NOTE = 'RRPG 몹은 구역 레벨(Lv.1~20)로 강해지고, 잡으면 RPG 경험치 획득'
  var SPAWN_RULE = 'RRPG 차원은 자연 스폰이 차단되어 있고, 구역별 전용 스폰 스크립트로만 몬스터가 등장해요.'

  // ── 클라이언트 다리 그릇 (Codex_Client_v1.js 가 채운다) ──────────
  //   cli.open()  도감 화면 열기 · cli.close() 닫기 · cli.isOpen() · cli.debug.*
  var cli = {}

  return {
    VERSION: VERSION,
    CATS: CATS,
    FILTERS: FILTERS,
    JOB_IDS: JOB_IDS,
    RARITY: RARITY,
    SHARED_SWORD_NAMES: SHARED_SWORD_NAMES,
    NO_CRAFT: NO_CRAFT,
    JOB_FALLBACK: JOB_FALLBACK,
    ZONE_MONSTERS: ZONE_MONSTERS,
    MONSTER_SOURCE: MONSTER_SOURCE,
    SAFE_TIPS: SAFE_TIPS,
    LEVEL_NOTE: LEVEL_NOTE,
    SPAWN_RULE: SPAWN_RULE,
    cli: cli
  }
})()
