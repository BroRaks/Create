// kubejs/startup_scripts/Life_Shared_v1.js
// 생활 숙련 · 파티 — 서버(Life_Server_v1.js)와 클라이언트(Life_Client_v1.js)가 함께 쓰는 표와 공용 함수.
// 이 파일을 넣거나 고치면 게임을 한 번 "재시작"해야 적용됩니다.
//
// 담긴 것
//   · 생활 6종(채광·농사·축산·낚시·요리·제련)의 이름·아이콘·단계별 필요 숙련치·칭호·안내 문구
//   · 1~10단계 명칭(왕초보 ~ 절대장인), 팔 때 받는 값(90% → 100%)
//   · 숙련치 문자열 <-> 객체 변환 (서버가 저장하고 클라이언트가 읽는다)
(() => {
  var MAX_LEVEL = 10

  // 1~10단계 명칭 (0번은 쓰지 않는다)
  var LEVEL_NAMES = ['', '왕초보', '초보', '견습', '숙련', '능숙', '전문', '달인', '명인', '대가', '절대장인']

  // NEED[현재 단계] = 다음 단계까지 필요한 숙련치. 10단계는 더 오르지 않으므로 0.
  // (사진의 농사 1단계 182 를 기준으로 잡고, 단계마다 약 1.45배씩 늘어나게 했다)
  var NEED = [0, 182, 264, 380, 545, 780, 1115, 1590, 2270, 3240, 0]

  // needPct: 스킬별 난이도(100 = 기준). per: "지금 할 일" 한 번에 오르는 숙련치.
  var SKILLS = [
    {
      id: 'mining', name: '채광', icon: 'minecraft:iron_pickaxe',
      color: 0xFF3F6FA8, needPct: 115, per: 3,
      todo: '돌에 박힌 광물을 캐세요.',
      accept: '인정: 석탄·구리·철·금·레드스톤·청금석·다이아몬드·에메랄드 광석, 네더 석영, 고대 잔해. 돌·흙·나무를 캐는 것은 인정되지 않습니다.',
      titles: [[2, '초보 광부'], [4, '숙련 광부'], [6, '노련한 광부'], [8, '명장 광부'], [10, '절대장인 광부']]
    },
    {
      id: 'farming', name: '농사', icon: 'minecraft:carrot',
      color: 0xFF4E8A3C, needPct: 100, per: 1,
      todo: '다 익은 작물을 거두세요.',
      accept: '인정: 밀·당근·감자·비트·네더 사마귀·코코아가 다 자란 상태에서 거둘 때, 수박·호박. 덜 자란 작물은 인정되지 않습니다.',
      titles: [[2, '초보 농부'], [4, '숙련 농부'], [6, '노련한 농부'], [8, '명장 농부'], [10, '절대장인 농부']]
    },
    {
      id: 'husbandry', name: '축산', icon: 'minecraft:leather',
      color: 0xFF8A5A2B, needPct: 105, per: 2,
      todo: '가축을 잡거나 털을 깎으세요.',
      accept: '인정: 소·돼지·양·닭·토끼·염소 등을 잡을 때, 양털 깎기, 우유 짜기, 번식 성공. 새끼는 인정되지 않습니다.',
      titles: [[2, '초보 목동'], [4, '숙련 목동'], [6, '노련한 목동'], [8, '명장 목동'], [10, '절대장인 목동']]
    },
    {
      id: 'fishing', name: '낚시', icon: 'minecraft:fishing_rod',
      color: 0xFF2E7F92, needPct: 90, per: 3,
      todo: '낚싯대로 물고기를 건져 올리세요.',
      accept: '인정: 낚싯대로 물고기를 건져 올릴 때. 쓰레기와 보물도 인정됩니다.',
      titles: [[2, '초보 낚시꾼'], [4, '숙련 낚시꾼'], [6, '노련한 낚시꾼'], [8, '명장 낚시꾼'], [10, '절대장인 낚시꾼']]
    },
    {
      id: 'cooking', name: '요리', icon: 'minecraft:cooked_beef',
      color: 0xFFB0662A, needPct: 110, per: 1,
      todo: '음식을 만들어 보세요.',
      accept: '인정: 제작대에서 음식 아이템을 만들 때. 화로·용광로 제련은 제련 숙련으로 갑니다.',
      titles: [[2, '초보 요리사'], [4, '숙련 요리사'], [6, '노련한 요리사'], [8, '명장 요리사'], [10, '절대장인 요리사']]
    },
    {
      id: 'smelting', name: '제련', icon: 'minecraft:iron_ingot',
      color: 0xFF5A6472, needPct: 120, per: 1,
      todo: '화로·용광로에서 아이템을 제련하세요.',
      accept: '인정: 화로·용광로·훈연기에서 다 구워진 결과물을 꺼낼 때.',
      titles: [[2, '초보 대장장이'], [4, '숙련 대장장이'], [6, '노련한 대장장이'], [8, '명장 대장장이'], [10, '절대장인 대장장이']]
    }
  ]

  function skillById(id) {
    var key = String(id === undefined || id === null ? '' : id)
    for (var i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].id === key) return SKILLS[i]
    }
    return null
  }

  function clampLevel(raw) {
    var v = Math.floor(Number(raw) || 1)
    if (v < 1) v = 1
    if (v > MAX_LEVEL) v = MAX_LEVEL
    return v
  }

  function levelName(raw) {
    return LEVEL_NAMES[clampLevel(raw)] || ''
  }

  function needRaw(raw) {
    var v = clampLevel(raw)
    return NEED[v] || 0
  }

  // 스킬별 난이도를 반영한 "다음 단계까지 필요한 숙련치"
  function needFor(id, raw) {
    var sk = skillById(id)
    var pct = sk ? sk.needPct : 100
    var base = needRaw(raw)
    if (base <= 0) return 0
    return Math.max(1, Math.round(base * pct / 100))
  }

  // 팔 때 받는 값 (%) — 1단계 90%, 단계마다 +1, 10단계 100%
  function bonusPct(raw) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 100
    return 90 + (v - 1)
  }

  // 다음 단계에서 받게 될 값 (%)
  function nextBonusPct(raw) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 100
    return 90 + v
  }

  function percentOf(id, raw, xp) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 100
    var need = needFor(id, v)
    if (need <= 0) return 100
    var p = Math.floor((Number(xp) || 0) * 100 / need)
    if (p < 0) p = 0
    if (p > 100) p = 100
    return p
  }

  // 다음 단계까지 남은 숙련치
  function leftXp(id, raw, xp) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 0
    var left = needFor(id, v) - (Number(xp) || 0)
    return left > 0 ? left : 0
  }

  // 그 단계에서 받는 칭호 (없으면 '')
  function titleAt(id, raw) {
    var sk = skillById(id)
    if (!sk) return ''
    var lv = clampLevel(raw)
    for (var i = 0; i < sk.titles.length; i++) {
      if (sk.titles[i][0] === lv) return sk.titles[i][1]
    }
    return ''
  }

  function titlesOf(id) {
    var sk = skillById(id)
    return sk ? sk.titles : []
  }

  function emptySkills() {
    var out = {}
    for (var i = 0; i < SKILLS.length; i++) out[SKILLS[i].id] = { level: 1, xp: 0 }
    return out
  }

  // "mining:3:45\nfarming:1:0" <-> { mining: { level: 3, xp: 45 }, ... }
  // NBT StringTag 로 읽으면 앞뒤에 " 가 붙을 수 있어 한 번 벗겨 낸다.
  function parseSkills(text) {
    var out = emptySkills()
    var s = String(text === undefined || text === null ? '' : text)
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var parts = line.split(':')
      var id = String(parts[0] || '').trim()
      if (!skillById(id) || !out[id]) continue
      var lv = clampLevel(parseInt(parts[1], 10))
      var xp = Math.max(0, parseInt(parts[2], 10) || 0)
      out[id] = { level: lv, xp: xp }
    }
    return out
  }

  function skillsToText(skills) {
    var lines = []
    for (var i = 0; i < SKILLS.length; i++) {
      var id = SKILLS[i].id
      var cur = (skills && skills[id]) ? skills[id] : { level: 1, xp: 0 }
      lines.push(id + ':' + clampLevel(cur.level) + ':' + Math.max(0, Math.floor(Number(cur.xp) || 0)))
    }
    return lines.join('\n')
  }

  // 단계 합 (사진 우측 상단 "단계 합 6 / 60")
  function stageSum(skills) {
    var sum = 0
    for (var i = 0; i < SKILLS.length; i++) {
      var cur = (skills && skills[SKILLS[i].id]) ? skills[SKILLS[i].id] : null
      sum += cur ? clampLevel(cur.level) : 1
    }
    return sum
  }

  // 1234567 -> 1,234,567
  function fmt(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v < 0 ? -v : v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (v < 0 ? '-' : '') + out
  }

  global.LifeShared = {
    MAX_LEVEL: MAX_LEVEL,
    LEVEL_NAMES: LEVEL_NAMES,
    NEED: NEED,
    SKILLS: SKILLS,
    PACKET_OPEN: 'life:open',
    PACKET_REQUEST: 'life:request_open',
    PACKET_BAR: 'life:bar',
    PACKET_BAR_INFO: 'life:bar_info',
    PACKET_POS: 'life:pos',
    skillById: skillById,
    clampLevel: clampLevel,
    levelName: levelName,
    needRaw: needRaw,
    needFor: needFor,
    bonusPct: bonusPct,
    nextBonusPct: nextBonusPct,
    percentOf: percentOf,
    leftXp: leftXp,
    titleAt: titleAt,
    titlesOf: titlesOf,
    emptySkills: emptySkills,
    parseSkills: parseSkills,
    skillsToText: skillsToText,
    stageSum: stageSum,
    fmt: fmt
  }
})()
