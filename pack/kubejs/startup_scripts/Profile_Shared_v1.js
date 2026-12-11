// kubejs/startup_scripts/Profile_Shared_v1.js
// 서버/클라이언트 스크립트가 함께 쓰는 공용 정의입니다.
// 색상표, 해금 방식, 조건 타입을 여기서만 수정하세요. (수정 후에는 게임을 "재시작"해야 적용됩니다)
// ※ 서버와 접속하는 모든 클라이언트의 kubejs/startup_scripts 에 같은 파일이 있어야 합니다.
global.ProfileShared = (function () {
  var CHAT_COLORS = [
    { id: 'white', label: '흰색', hex: 0xFFFFFF },
    { id: 'yellow', label: '노랑', hex: 0xFFFF55 },
    { id: 'green', label: '연두', hex: 0x55FF55 },
    { id: 'aqua', label: '하늘', hex: 0x55FFFF },
    { id: 'light_purple', label: '분홍', hex: 0xFF55FF },
    { id: 'gold', label: '주황', hex: 0xFFAA00 },
    { id: 'dark_purple', label: '보라', hex: 0xAA00AA },
    { id: 'gray', label: '회색', hex: 0xAAAAAA }
  ]

  // 유저 색상표에는 없지만 "칭호 자체 색"으로는 쓸 수 있는 색 (기존 '사냥꾼' 호환용)
  var LEGACY_TITLE_COLORS = ['red']

  var MODES = [
    { id: 'free', label: '기본해금' },
    { id: 'locked', label: '잠금(지급)' },
    { id: 'cond', label: '조건해금' }
  ]

  // reg: 대상 ID 검증에 쓰는 레지스트리 종류 (block | entity | item | block_or_item | stat | dim | adv)
  var COND_TYPES = [
    { id: 'mine_count', label: '블록 채굴 수', needsTarget: false, defaultTarget: '', defaultCount: '50', presets: [] },
    {
      id: 'mine_block', label: '특정 블록 채굴', needsTarget: true, reg: 'block', defaultTarget: 'diamond_ore', defaultCount: '10',
      presets: [
        { id: 'diamond_ore', label: '다이아원석' },
        { id: 'iron_ore', label: '철원석' },
        { id: 'gold_ore', label: '금원석' },
        { id: 'ancient_debris', label: '고대잔해' },
        { id: 'obsidian', label: '흑요석' },
        { id: 'oak_log', label: '참나무원목' }
      ]
    },
    { id: 'kill_count', label: '몬스터 처치 수', needsTarget: false, defaultTarget: '', defaultCount: '10', presets: [] },
    {
      id: 'kill_entity', label: '특정 몹 처치', needsTarget: true, reg: 'entity', defaultTarget: 'zombie', defaultCount: '30',
      presets: [
        { id: 'zombie', label: '좀비' },
        { id: 'skeleton', label: '스켈레톤' },
        { id: 'creeper', label: '크리퍼' },
        { id: 'enderman', label: '엔더맨' },
        { id: 'ender_dragon', label: '엔더드래곤' },
        { id: 'wither', label: '위더' },
        { id: 'warden', label: '워든' }
      ]
    },
    {
      id: 'has_item', label: '아이템 보유', needsTarget: true, reg: 'item', defaultTarget: 'nether_star', defaultCount: '1',
      presets: [
        { id: 'nether_star', label: '네더의별' },
        { id: 'diamond', label: '다이아' },
        { id: 'emerald', label: '에메랄드' },
        { id: 'netherite_ingot', label: '네더라이트' },
        { id: 'totem_of_undying', label: '불사의토템' }
      ]
    },
    {
      id: 'place_block', label: '특정 블록 설치', needsTarget: true, reg: 'block_or_item', defaultTarget: 'torch', defaultCount: '50',
      presets: [
        { id: 'torch', label: '횃불' },
        { id: 'oak_planks', label: '참나무판자' },
        { id: 'stone_bricks', label: '석재벽돌' },
        { id: 'obsidian', label: '흑요석' },
        { id: 'beacon', label: '신호기' }
      ]
    },
    {
      id: 'use_item', label: '특정 아이템 사용', needsTarget: true, reg: 'item', defaultTarget: 'ender_pearl', defaultCount: '10',
      presets: [
        { id: 'ender_pearl', label: '엔더진주' },
        { id: 'firework_rocket', label: '폭죽로켓' },
        { id: 'golden_apple', label: '황금사과' },
        { id: 'fishing_rod', label: '낚싯대' },
        { id: 'flint_and_steel', label: '부싯돌' }
      ]
    },
    { id: 'reach_level', label: '레벨 달성', needsTarget: false, defaultTarget: '', defaultCount: '30', presets: [] },
    {
      id: 'visit_dim', label: '차원 방문', needsTarget: true, reg: 'dim', defaultTarget: 'the_nether', defaultCount: '1',
      presets: [
        { id: 'the_nether', label: '네더' },
        { id: 'the_end', label: '엔드' }
      ]
    },
    {
      id: 'advancement', label: '발전과제 달성', needsTarget: true, reg: 'adv', defaultTarget: 'story/mine_diamond', defaultCount: '1',
      presets: [
        { id: 'story/mine_diamond', label: '다이아' },
        { id: 'story/enter_the_nether', label: '네더입장' },
        { id: 'end/kill_dragon', label: '드래곤' }
      ]
    },
    { id: 'death_count', label: '죽은 횟수', needsTarget: false, defaultTarget: '', defaultCount: '10', presets: [] },
    { id: 'play_minutes', label: '플레이 시간(분)', needsTarget: false, defaultTarget: '', defaultCount: '60', presets: [] },
    { id: 'stat_walk_m', label: '걷기 거리(m)', needsTarget: false, defaultTarget: '', defaultCount: '1000', presets: [] },
    { id: 'stat_jump', label: '점프 횟수', needsTarget: false, defaultTarget: '', defaultCount: '500', presets: [] },
    { id: 'stat_fish', label: '낚시 성공', needsTarget: false, defaultTarget: '', defaultCount: '20', presets: [] },
    { id: 'stat_breed', label: '동물 교배', needsTarget: false, defaultTarget: '', defaultCount: '20', presets: [] },
    { id: 'stat_trade', label: '주민 거래', needsTarget: false, defaultTarget: '', defaultCount: '30', presets: [] },
    {
      id: 'stat_custom', label: '기타 통계 ID', needsTarget: true, reg: 'stat', defaultTarget: 'open_chest', defaultCount: '100',
      presets: [
        { id: 'open_chest', label: '상자열기' },
        { id: 'sleep_in_bed', label: '침대취침' },
        { id: 'enchant_item', label: '인챈트' },
        { id: 'raid_win', label: '습격승리' },
        { id: 'bell_ring', label: '종울리기' }
      ]
    }
  ]

  return {
    VERSION: 1,
    CHAT_COLORS: CHAT_COLORS,
    LEGACY_TITLE_COLORS: LEGACY_TITLE_COLORS,
    MODES: MODES,
    COND_TYPES: COND_TYPES
  }
})()
