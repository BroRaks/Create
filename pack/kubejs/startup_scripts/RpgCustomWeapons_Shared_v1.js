// kubejs/startup_scripts/RpgCustomWeapons_Shared_v1.js
// 🗡️ RRPG 직업별 커스텀 RPG 무기 49종 — 도적 12 · 궁수 8 · 법사 29 (2026-12-21 · 2026-12-24 도사 19종 → 법사 통합: 16종 성직자 마도서/부적 계열 · 4종(부채) 원소술사 지팡이 계열)
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · 전사 외 직업(도적·궁수·법사)의 커스텀 무기를 각 직업 20종 이상으로 채운다. 도사 19종은 법사로 통합됐다.
//     (기존 보유: 도적 8 · 궁수 12 · 법사 10 · 도사 1 → 신규 12·8·10·19종 추가 → 2026-12-24 도사 19종 법사 편입)
//   · 원신 등 판타지 RPG 무기 감성(원소·별빛·심연·사방신·제례·천공)을 참고해 등급(common →
//     uncommon → rare → epic)에 따라 3성/4성/5성 느낌의 색감·장식·실루엣을 차등했다.
//   · 제작 레시피는 없다(드랍·보상·지급 전용). JEI 숨김은 client_scripts/RpgCustomWeapons_Client_v1.js.
//   · 궁수 무기는 진짜 BowItem(createCustom)으로 등록한다 — 시위를 당겨 화살을 쏘고,
//     ItemEvents.modelProperties 로 minecraft:pull / minecraft:pulling 당김 모델을 붙인다
//     (KubejsRPG bows.js · rpg_archer_hero_bow.js 와 같은 방식, KubeJS 2101.7.2).
//   · 나머지 무기는 검 빌더(sword)로 등록한다 — 공격력·공격속도·내구도·등급·이름·툴팁.
//     공격력 기준: 플레이어 기본 1 + 철 티어 보너스 2 = 3, so attackDamageBaseline = atk - 3.
//   · RpgWeapon_Shared_v1.js 가 이 표(global.RpgCustomWeapons)의 모든 ID 를 각 직업 목록에 넣고,
//     RpgJob_Server_v1.js · RpgSkill_Server_v1.js 가 이 표로 직업 무기·패시브·스킬을 판별한다.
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
  var WEAPONS = [
    { id: "kubejs:breeze_dagger", base: "breeze_dagger", job: "rogue", kind: "dagger", rarity: "common", name: "서풍의 단검", en: "Breeze Dagger", element: "바람", atk: 4.5, spd: 2.0, dur: 320, tip: "도적 전용 · ★★★ · 바람\n서풍을 가르듯 가볍게 흐르는 단검. 바람이 칼끝을 밀어 준다." },
    { id: "kubejs:dawn_dagger", base: "dawn_dagger", job: "rogue", kind: "dagger", rarity: "common", name: "새벽의 단검", en: "Dawn Dagger", element: "불", atk: 4.8, spd: 2.0, dur: 360, tip: "도적 전용 · ★★★ · 불\n동이 트는 순간의 붉은 빛을 벼린 단검. 해가 떠오르는 듯한 손잡이." },
    { id: "kubejs:frost_dagger", base: "frost_dagger", job: "rogue", kind: "dagger", rarity: "common", name: "서리 이슬 단검", en: "Frostdew Dagger", element: "얼음", atk: 5.0, spd: 2.0, dur: 400, tip: "도적 전용 · ★★★ · 얼음\n이슬이 얼어붙어 칼날이 된, 차갑고 맑은 단검." },
    { id: "kubejs:gale_twin_dagger", base: "gale_twin_dagger", job: "rogue", kind: "dagger", rarity: "uncommon", name: "질풍의 쌍단검", en: "Gale Twin Daggers", element: "바람", atk: 6.2, spd: 2.3, dur: 600, tip: "도적 전용 · ★★★★ · 바람\n두 자루가 서로를 밀어내듯 회전하는 질풍의 쌍검." },
    { id: "kubejs:ember_dagger", base: "ember_dagger", job: "rogue", kind: "dagger", rarity: "uncommon", name: "불씨의 비수", en: "Ember Kris", element: "불", atk: 6.4, spd: 2.25, dur: 580, tip: "도적 전용 · ★★★★ · 불\n꺼지지 않는 불씨가 물결치는 칼날을 따라 타오른다." },
    { id: "kubejs:tide_dagger", base: "tide_dagger", job: "rogue", kind: "dagger", rarity: "uncommon", name: "파도 가르개", en: "Tidecarver", element: "물", atk: 6.6, spd: 2.25, dur: 640, tip: "도적 전용 · ★★★★ · 물\n밀려오는 파도의 곡선을 그대로 담은 커다란 물결 단검." },
    { id: "kubejs:bloom_dagger", base: "bloom_dagger", job: "rogue", kind: "dagger", rarity: "uncommon", name: "풀잎 가시검", en: "Bloomthorn", element: "풀", atk: 6.0, spd: 2.3, dur: 560, tip: "도적 전용 · ★★★★ · 풀\n잎사귀 모양 칼날 끝에 가시가 돋아 있다." },
    { id: "kubejs:thunder_dagger", base: "thunder_dagger", job: "rogue", kind: "dagger", rarity: "rare", name: "뇌명의 칼날", en: "Thunderclap Fangs", element: "번개", atk: 7.8, spd: 2.3, dur: 900, tip: "도적 전용 · ★★★★★ · 번개\n찢어진 번개 두 갈래가 나란히 뻗은 뇌명의 비수." },
    { id: "kubejs:moonlit_dagger", base: "moonlit_dagger", job: "rogue", kind: "dagger", rarity: "rare", name: "월하의 은단검", en: "Moonlit Silver", element: "달", atk: 8.0, spd: 2.4, dur: 960, tip: "도적 전용 · ★★★★★ · 달\n초승달이 칼등 곁을 감싸 안은 은빛 단검." },
    { id: "kubejs:abyss_dagger", base: "abyss_dagger", job: "rogue", kind: "dagger", rarity: "rare", name: "심연의 이빨", en: "Abyssal Fang", element: "심연", atk: 8.4, spd: 2.25, dur: 1000, tip: "도적 전용 · ★★★★★ · 심연\n심연에서 솟아난 듯 톱니진 검은 이빨. 보랏빛 눈이 깜빡인다." },
    { id: "kubejs:kagura_dagger", base: "kagura_dagger", job: "rogue", kind: "dagger", rarity: "epic", name: "제사의 춤검", en: "Kagura Dance", element: "벚꽃", atk: 9.4, spd: 2.4, dur: 1500, tip: "도적 전용 · ★★★★★ · 벚꽃\n제단 위에서 춤추듯 흩날리는 벚꽃과 방울 소리." },
    { id: "kubejs:celestial_dagger", base: "celestial_dagger", job: "rogue", kind: "dagger", rarity: "epic", name: "천공의 서광", en: "Celestial Gleam", element: "천공", atk: 10.0, spd: 2.4, dur: 1700, tip: "도적 전용 · ★★★★★ · 천공\n하늘이 갈라지며 쏟아지는 새벽빛의 깃날." },
    { id: "kubejs:breeze_bow", base: "breeze_bow", job: "archer", kind: "bow", rarity: "common", name: "서풍의 활", en: "Breeze Bow", element: "바람", atk: 4.2, spd: 0.25, dur: 320, tip: "궁수 전용 · ★★★ · 바람\n바람의 숨결이 시위에 걸린 가벼운 활." },
    { id: "kubejs:forest_bow", base: "forest_bow", job: "archer", kind: "bow", rarity: "common", name: "수풀 사냥꾼의 활", en: "Grove Hunter Bow", element: "풀", atk: 4.6, spd: 0.25, dur: 384, tip: "궁수 전용 · ★★★ · 풀\n숲의 사냥꾼이 즐겨 쓰는 목재와 나뭇잎 장식의 활." },
    { id: "kubejs:tide_bow", base: "tide_bow", job: "archer", kind: "bow", rarity: "uncommon", name: "파도울림 활", en: "Tidecaller Bow", element: "물", atk: 5.4, spd: 0.25, dur: 600, tip: "궁수 전용 · ★★★★ · 물\n파도의 울림이 화살에 실려 퍼진다." },
    { id: "kubejs:ember_bow", base: "ember_bow", job: "archer", kind: "bow", rarity: "uncommon", name: "불꽃깃 활", en: "Emberplume Bow", element: "불", atk: 5.8, spd: 0.25, dur: 640, tip: "궁수 전용 · ★★★★ · 불\n깃털처럼 타오르는 활끝에서 불씨가 떨어진다." },
    { id: "kubejs:thunder_bow", base: "thunder_bow", job: "archer", kind: "bow", rarity: "uncommon", name: "뇌전의 활", en: "Thunderstring Bow", element: "번개", atk: 6.0, spd: 0.25, dur: 680, tip: "궁수 전용 · ★★★★ · 번개\n번개가 칼날처럼 톱니진 활채." },
    { id: "kubejs:frost_bow", base: "frost_bow", job: "archer", kind: "bow", rarity: "rare", name: "서리 결정궁", en: "Frostcrystal Bow", element: "얼음", atk: 6.8, spd: 0.25, dur: 900, tip: "궁수 전용 · ★★★★★ · 얼음\n얼음 결정이 나란히 박힌 투명한 서리궁." },
    { id: "kubejs:windcaller_bow", base: "windcaller_bow", job: "archer", kind: "bow", rarity: "rare", name: "천공의 바람궁", en: "Skyward Windbow", element: "바람", atk: 7.4, spd: 0.28, dur: 1200, tip: "궁수 전용 · ★★★★★ · 바람\n날개 달린 활채가 천공의 바람을 부른다." },
    { id: "kubejs:amos_bow", base: "amos_bow", job: "archer", kind: "bow", rarity: "epic", name: "아모스의 황혼궁", en: "Amos' Duskbow", element: "천공", atk: 8.0, spd: 0.3, dur: 1800, tip: "궁수 전용 · ★★★★★ · 천공\n황혼의 별빛을 머금은 전설의 장궁. 멀리 있을수록 화살이 빛난다." },
    { id: "kubejs:breeze_staff", base: "breeze_staff", job: "mage", kind: "staff", rarity: "common", name: "서풍의 지팡이", en: "Breeze Staff", element: "바람", atk: 2.2, spd: 1.35, dur: 320, tip: "법사 전용 · ★★★ · 바람\n산들바람이 맴도는 구슬이 달린 지팡이." },
    { id: "kubejs:ember_staff", base: "ember_staff", job: "mage", kind: "staff", rarity: "common", name: "불씨의 완드", en: "Ember Wand", element: "불", atk: 2.5, spd: 1.35, dur: 300, tip: "법사 전용 · ★★★ · 불\n손안에서 작은 불꽃을 피워내는 완드." },
    { id: "kubejs:frost_staff", base: "frost_staff", job: "mage", kind: "staff", rarity: "uncommon", name: "서리 결정 지팡이", en: "Frost Crystal Staff", element: "얼음", atk: 3.2, spd: 1.4, dur: 560, tip: "법사 전용 · ★★★★ · 얼음\n눈송이 모양 수정이 달린 서리 지팡이." },
    { id: "kubejs:tide_staff", base: "tide_staff", job: "mage", kind: "staff", rarity: "uncommon", name: "파도울림 지팡이", en: "Tidecaller Staff", element: "물", atk: 3.4, spd: 1.4, dur: 600, tip: "법사 전용 · ★★★★ · 물\n푸른 진주가 파도처럼 빛나는 지팡이." },
    { id: "kubejs:bloom_staff", base: "bloom_staff", job: "mage", kind: "staff", rarity: "uncommon", name: "풀잎의 지팡이", en: "Bloomleaf Staff", element: "풀", atk: 3.3, spd: 1.4, dur: 580, tip: "법사 전용 · ★★★★ · 풀\n잎사귀와 덩굴이 감긴 생명의 지팡이." },
    { id: "kubejs:thunder_staff", base: "thunder_staff", job: "mage", kind: "staff", rarity: "rare", name: "뇌전의 지팡이", en: "Thunder Staff", element: "번개", atk: 4.2, spd: 1.45, dur: 900, tip: "법사 전용 · ★★★★★ · 번개\n보랏빛 번개가 수정에 갇혀 번쩍인다." },
    { id: "kubejs:geo_staff", base: "geo_staff", job: "mage", kind: "staff", rarity: "rare", name: "반암의 지팡이", en: "Geo Staff", element: "바위", atk: 4.5, spd: 1.45, dur: 1000, tip: "법사 전용 · ★★★★★ · 바위\n반암의 황금 결정이 대지를 울린다." },
    { id: "kubejs:abyss_staff", base: "abyss_staff", job: "mage", kind: "staff", rarity: "rare", name: "심연의 지팡이", en: "Abyss Staff", element: "심연", atk: 4.6, spd: 1.45, dur: 950, tip: "법사 전용 · ★★★★★ · 심연\n심연의 눈이 깃든 검보랏빛 지팡이." },
    { id: "kubejs:skyward_atlas", base: "skyward_atlas", job: "mage", kind: "tome", rarity: "epic", name: "천공의 두루마리", en: "Skyward Atlas", element: "천공", atk: 5.2, spd: 1.5, dur: 1500, tip: "법사 전용 · ★★★★★ · 천공\n천공의 별자리를 펼쳐 보이는 황금 마도서." },
    { id: "kubejs:kagura_staff", base: "kagura_staff", job: "mage", kind: "staff", rarity: "epic", name: "카구라의 진의", en: "Kagura's Verity", element: "벚꽃", atk: 5.5, spd: 1.5, dur: 1600, tip: "법사 전용 · ★★★★★ · 벚꽃\n제사 방울이 벚꽃과 함께 울리는 전설의 지팡이." },
    { id: "kubejs:cheongpung_talisman", base: "cheongpung_talisman", job: "mage", kind: "talisman", rarity: "common", name: "청풍 부적검", en: "Cheongpung Talisman Blade", element: "바람", atk: 3.5, spd: 1.55, dur: 320, tip: "법사 전용 · ★★★ · 바람\n푸른 바람의 문양이 새겨진 부적검." },
    { id: "kubejs:jinyeon_talisman", base: "jinyeon_talisman", job: "mage", kind: "charm", rarity: "common", name: "진언의 부적", en: "Jinyeon Charm", element: "진언", atk: 3.2, spd: 1.35, dur: 300, tip: "법사 전용 · ★★★ · 진언\n주문을 외우면 붉은 인장이 빛나는 종이 부적." },
    { id: "kubejs:moon_bell", base: "moon_bell", job: "mage", kind: "bell", rarity: "common", name: "초승달 방울", en: "Crescent Bell", element: "달", atk: 3.4, spd: 1.35, dur: 320, tip: "법사 전용 · ★★★ · 달\n초승달 모양의 작은 방울이 맑은 소리를 낸다." },
    { id: "kubejs:reed_fan", base: "reed_fan", job: "mage", kind: "fan", rarity: "common", name: "억새바람 부채", en: "Reedwind Fan", element: "바람", atk: 3.6, spd: 1.35, dur: 340, tip: "법사 전용 · ★★★ · 바람\n억새가 흔들리는 들바람을 담은 부채." },
    { id: "kubejs:eumyang_talisman", base: "eumyang_talisman", job: "mage", kind: "talisman", rarity: "uncommon", name: "음양의 부적검", en: "Eumyang Blade", element: "음양", atk: 5.0, spd: 1.6, dur: 600, tip: "법사 전용 · ★★★★ · 음양\n흑과 백이 비틀린 음양의 기운이 흐르는 부적검." },
    { id: "kubejs:hwayeom_talisman", base: "hwayeom_talisman", job: "mage", kind: "charm", rarity: "uncommon", name: "화염의 부적", en: "Hwayeom Charm", element: "불", atk: 5.2, spd: 1.4, dur: 620, tip: "법사 전용 · ★★★★ · 불\n붉은 불꽃 인장이 타오르는 화염 부적." },
    { id: "kubejs:pungnyeong_fan", base: "pungnyeong_fan", job: "mage", kind: "fan", rarity: "uncommon", name: "풍령의 부채", en: "Wind Spirit Fan", element: "바람", atk: 5.0, spd: 1.4, dur: 640, tip: "법사 전용 · ★★★★ · 바람\n청록빛 바람의 정령이 깃든 부채." },
    { id: "kubejs:suho_beads", base: "suho_beads", job: "mage", kind: "beads", rarity: "uncommon", name: "수호의 염주", en: "Guardian Beads", element: "수호", atk: 4.8, spd: 1.4, dur: 600, tip: "법사 전용 · ★★★★ · 수호\n옥 구슬이 감싸 주는 수호의 염주." },
    { id: "kubejs:cheongryong_rod", base: "cheongryong_rod", job: "mage", kind: "rod", rarity: "uncommon", name: "청룡 주술봉", en: "Azure Dragon Rod", element: "청룡", atk: 5.4, spd: 1.4, dur: 650, tip: "법사 전용 · ★★★★ · 청룡\n푸른 용이 승천하는 모양의 주술봉." },
    { id: "kubejs:baekho_talisman", base: "baekho_talisman", job: "mage", kind: "talisman", rarity: "rare", name: "백호의 부적검", en: "White Tiger Blade", element: "백호", atk: 6.5, spd: 1.6, dur: 900, tip: "법사 전용 · ★★★★★ · 백호\n호랑이 송곳니를 닮은 날카로운 백금 부적검." },
    { id: "kubejs:juhak_rod", base: "juhak_rod", job: "mage", kind: "rod", rarity: "rare", name: "주작의 주술봉", en: "Vermilion Bird Rod", element: "주작", atk: 6.8, spd: 1.45, dur: 920, tip: "법사 전용 · ★★★★★ · 주작\n붉은 불꽃 깃털이 뻗은 주작의 주술봉." },
    { id: "kubejs:hyeonmu_talisman", base: "hyeonmu_talisman", job: "mage", kind: "charm", rarity: "rare", name: "현무의 결계부", en: "Black Tortoise Ward", element: "현무", atk: 6.4, spd: 1.45, dur: 950, tip: "법사 전용 · ★★★★★ · 현무\n현무의 등껍질 문양이 결계를 두른 부적." },
    { id: "kubejs:taegeuk_sword", base: "taegeuk_sword", job: "mage", kind: "talisman", rarity: "rare", name: "태극의 부적검", en: "Taegeuk Blade", element: "태극", atk: 6.8, spd: 1.6, dur: 940, tip: "법사 전용 · ★★★★★ · 태극\n붉은 기와 푸른 기가 소용돌이치는 태극 부적검." },
    { id: "kubejs:byeokryeok_fan", base: "byeokryeok_fan", job: "mage", kind: "fan", rarity: "rare", name: "벽락의 부채", en: "Jadefall Fan", element: "바위", atk: 6.6, spd: 1.45, dur: 900, tip: "법사 전용 · ★★★★★ · 바위\n옥빛 바위 결정이 부챗살에 박힌 부채." },
    { id: "kubejs:cheonji_talisman", base: "cheonji_talisman", job: "mage", kind: "talisman", rarity: "epic", name: "천지 부적검", en: "Cheonji Blade", element: "천지", atk: 7.6, spd: 1.67, dur: 1500, tip: "법사 전용 · ★★★★★ · 천지\n하늘과 땅의 기운이 한 자루에 담긴 전설의 부적검." },
    { id: "kubejs:cheonpung_gohei", base: "cheonpung_gohei", job: "mage", kind: "gohei", rarity: "epic", name: "천풍의 신장대", en: "Skywind Gohei", element: "천공", atk: 7.4, spd: 1.5, dur: 1500, tip: "법사 전용 · ★★★★★ · 천공\n하늘바람을 부르는 신성한 신장대. 흰 종이가 춤춘다." },
    { id: "kubejs:yeouiju_staff", base: "yeouiju_staff", job: "mage", kind: "rod", rarity: "epic", name: "여의주 주술봉", en: "Yeouiju Staff", element: "용", atk: 7.8, spd: 1.5, dur: 1550, tip: "법사 전용 · ★★★★★ · 용\n여의주를 품은 황금빛 용의 주술봉." },
    { id: "kubejs:banya_beads", base: "banya_beads", job: "mage", kind: "beads", rarity: "epic", name: "반야의 염주", en: "Banya Beads", element: "심연", atk: 7.5, spd: 1.5, dur: 1500, tip: "법사 전용 · ★★★★★ · 심연\n검보랏빛 염주에서 깊은 깨달음의 기운이 흐른다." },
    { id: "kubejs:seonnyeo_fan", base: "seonnyeo_fan", job: "mage", kind: "fan", rarity: "epic", name: "선녀의 깃부채", en: "Celestial Feather Fan", element: "천공", atk: 8.0, spd: 1.5, dur: 1700, tip: "법사 전용 · ★★★★★ · 천공\n선녀의 깃털로 엮은 부채가 별빛을 흩날린다." },
  ]
  var OWN_COUNT = WEAPONS.length   // 이 스크립트가 직접 등록하는 49종 — 다른 스크립트(RpgBossSpore_Shared: mycelia_halberd)가 뒤에 덧붙여도 여기서 중복 등록하지 않는다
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
//   검 빌더(sword) 41종 + 활(BowItem createCustom) 8종.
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
    // 이 스크립트 소유분(OWN_COUNT)만 등록한다 — RpgBossSpore_Shared_v1.js(B 가 C 보다 먼저 로드)가
    // 같은 표에 합류시킨 mycelia_halberd 는 보스 스크립트가 직접 event.create 로 등록하므로
    // 여기서 다시 만들면 Duplicate key 'kubejs:mycelia_halberd' 로 실패한다.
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
