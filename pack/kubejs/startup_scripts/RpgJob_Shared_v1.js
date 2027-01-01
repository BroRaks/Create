// kubejs/startup_scripts/RpgJob_Shared_v1.js
// ⚔️ RRPG 직업 4종 — 공용 정의 + 전직 8종 · 직업 장비·초보자 나무검·직업 초기화권 아이템 등록 (v7 · 2027-01-01)
//
//   · 2027-01-01 방어구 7단계 체계 — Lv.25 · Lv.30 직업 세트 32종 추가 (4직업 × 2티어 × 4부위):
//       Lv.25 kubejs:lv25_{job}_{part} — 필요 레벨 Lv.25 · job.armor25 · 2세트/4세트 job.setBonus.lv25
//       Lv.30 kubejs:lv30_{job}_{part} — 필요 레벨 Lv.30 · job.armor30 · 2세트/4세트 job.setBonus.lv30
//       이름: 전사 수호성자 / 용기사 · 도적 유령 칼날 / 심연 그림자 · 궁수 천공 명사수 / 성운 사수 · 법사 아크메이지 / 천체 대현자
//       방어력 표(def/(def+50) 연속): 전사 59→74 · 궁수 48→60 · 도적 42→54 · 법사 38→48 (54.1/59.7 · 49.0/54.5 · 45.7/51.9 · 43.2/49.0%)
//   · 2026-12-30 방어구 5단계 체계 (형락님: "1렙 5렙 10렙 15렙 20렙 방어구 만들어줘 전직업" · "1렙은 공용으로" ·
//       "방어구이미지는 내가 나중에 이쁜거찾아볼테니 대충만들어"):
//       Lv.1  kubejs:lv1_common_{helmet,chestplate,leggings,boots}  「초보 모험가」 — 전 직업·무직 공용 · 필요 레벨 Lv.1 · [1,2,1,1] 합계 5
//       Lv.5  kubejs:{warrior,rogue,archer,mage}_{helmet,chestplate,leggings,boots}  직업 기본 세트 — 필요 레벨 Lv.5 · job.armor
//       Lv.10 kubejs:lv10_{job}_{part} — 필요 레벨 Lv.10 · job.armor10
//       Lv.15 kubejs:lv15_{job}_{part} — 필요 레벨 Lv.15 · job.armor15
//       Lv.20 kubejs:lv20_{job}_{part} — 필요 레벨 Lv.20 · job.armor20 (2026-12-25 추가분)
//       각 직업 세트는 부위별 방어력 단조 증가(역전 0) · 2세트/4세트 보너스(job.setBonus — 티어별 p2/p4 · 2027-01-01 % 통일 리뉴얼).
//       Lv.10 · Lv.15 아이콘은 임시 16×16 플레이스홀더(같은 이름의 textures/item/<id>.png 를 덮어쓰면 교체된다).
//       3D 착용 모델은 Lv.5 기본 세트와 Lv.20 세트만 있다(raks_mobs JobArmorGeoRender). Lv.1·Lv.10·Lv.15는 바닐라 가죽 갑옷 외형.
//   · 2026-12-25 Lv.20 직업 방어구 16종 추가: kubejs:lv20_{warrior,rogue,archer,mage}_{helmet,chestplate,leggings,boots}
//       필요 레벨 Lv.20 · 해당 직업 전용 · 기본(Lv.5) 세트보다 높은 방어력(armor20) · 2세트/4세트 보너스
//       3D 착용 모델은 raks_mobs GeoArmorRenderer (geo/armor/lv20_<job>_armor.geo.json + textures/armor/lv20_<job>_armor.png).
//   · 기본 직업 4종: 전사 · 도적 · 궁수 · 법사. (2026-12-24 형락님 확정 — 도사(shaman) 제거)
//   · 전직 8종 (기본 직업 하나당 2가지 — 왕도 판타지):
//       전사  수호기사(검방) / 광전사(대검)
//       도적  암살자(단도)   / 쌍검사(쌍도)
//       궁수  레인저(단궁)   / 저격수(장궁)
//       법사  원소술사(지팡이) / 성직자(마도서 · 힐/서포터)
//   · 전직 해금 조건 (형락님 확정 2026-12-24): "전직은 20렙에 1번째 보스 잡고나서 할수있게할꺼야"
//       RPG 레벨 Lv.20 이상 AND 1번째 보스(균사체 공포 기사왕) 처치 기록(raks_boss_cleared_spore_lord)
//       → 조건이 안 되면 전직 선택 불가. 안내 문구: 'Lv.20 달성 + 1번째 보스 처치 후 전직 해금'
//       보스 처치 기록은 RpgJob_Server_v1.js 가 여는 다리(global.RpgJob.srv.markBossCleared(p))로 저장한다.
//   · 기존 도사(shaman)를 선택해 둔 플레이어 데이터는 RpgJob_Server_v1.js 가 법사(mage)로 자동 마이그레이션한다.
//     옛 도사 **방어구·장신구 5종**(관·예복·바지·신발·성물)은 아이템을 유지하되 법사 전용으로 통합했다.
//     ※ 2026-12-24 구형 2D 무기 완전 삭제 — 옛 도사 부적검(shaman_talisman)과 법사 커스텀 무기 29종도 함께 삭제했고,
//       도사 부적 계열 자세(성직자 마도서)는 전직 '성직자'(priest · tome)가 이어받는다.
//   · 직업 효과·패시브·전용 장비 보정은 RRPG 차원(kubejs:rrpg)에서만 적용된다.
//     생활 월드에서는 직업 보정이 빠지고 장비는 일반 장비 수준으로만 작동한다.
//   · 직업은 처음 한 번만 고를 수 있다 — RRPG 안전지대(모험가 광장)에서 능력치 탭의 직업 버튼으로 선택한다.
//     2026-12-24 형락님: "5렙찍어야 직업선택할수있고" → 신규/미선택 유저는 Lv.1~4 동안 직업 선택 불가.
//     Lv.5 달성 순간 직업 선택 해금(1회 안내) — 이미 직업을 고른 기존 유저는 영향 없음.
//     Lv.1~4 는 RRPG 첫 입장 1회 지급되는 초보자 공용 나무검(kubejs:novice_wooden_sword · Lv.0)으로 사냥한다.
//     직업 Lv.1 기본 무기 4종(전사 검·도적 단검·궁수 활·법사 지팡이)은 필요 레벨 Lv.5(RpgWeapon_Shared.REQ_LEVEL).
//     이미 직업이 있으면 능력치 탭에서 바꿀 수 없고, 직업 초기화권(kubejs:job_reset_ticket)을
//     능력치 창의 [직업 초기화] 버튼으로 1장을 써서 초기화한 뒤 다시 고른다.
//     직업 변경 시 스탯 포인트는 무료 초기화된다.
//     Lv.1 기본 무기(gear[0])만 직업마다 처음 전직할 때 한 번만 지급한다 (2026-12-23 · 파밍 방지).
//     투구·갑옷·바지·신발·장신구는 등록·착용 제한용이며 직업 선택으로 지급하지 않는다.
//   · 전직(advancement) 선택은 Lv.20 + 1번째 보스 처치 뒤에 능력치 탭의 [전직] 창에서 한다.
//     고른 전직은 persistentData.raks_advancement 에 저장되고, 그 전직의 무기 자세(스타일)로 스킬 트리가 고정된다.
//     전직을 아직 고르지 않았으면 지금처럼 주손 무기 자세를 따른다(법사는 성직자 전까지 기본 원소술사).
//   · 새 모드는 추가하지 않는다. KubeJS + Curios(장신구)만 쓴다.
//     전투 모션·우클릭 가드/패링·회피기(왼쪽 Alt · 스텝/구르기)는 raks_mobs 독자 구현이다
//     (2026-12-24 Better Combat · Combat Roll 제거). Iron's Spells 는 다시 넣지 않는다.
//
//   채널은 기존 rpg:request / rpg:state 를 공유한다 (act:'job'|'job_reset'|'advance').
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgJob = (function () {
  var VERSION = 7
  var DIM = 'kubejs:rrpg'
  var CHANGE_COOLDOWN_MS = 60 * 60 * 1000
  // 직업 초기화권 — 능력치 창의 [직업 초기화] 버튼으로만 소모한다(우클릭 사용 없음).
  var RESET_ITEM = 'kubejs:job_reset_ticket'
  // 전직 초기화권 (2026-12-24 형락님: "전직변경도 변경권있어야 가능해") — 첫 전직은 무료, 이미 전직한 뒤 다른 전직으로 바꿀 때·전직 초기화 때 1장 소모
  var ADV_CHANGE_ITEM = 'kubejs:adv_change_ticket'
  var RESET_CH = 'rpg:jobreset'          // 서버 → 클라 { act:'open'|'result', token, ok, msg, job }

  // ── 직업 선택 해금 (2026-12-24) ─────────────────────────────────
  //   · Lv.5 미만(신규/미선택 유저)은 직업 선택 불가 — "Lv.5 달성 시 직업을 선택할 수 있습니다."
  //   · Lv.5 달성 순간 1회 안내(raks_job_lv5_notified) + 직업 선택 해금
  //   · 이미 직업을 고른 기존 유저는 그대로 (강제 초기화 없음)
  var JOB_UNLOCK_LEVEL = 5
  var JOB_UNLOCK_HINT = 'Lv.5 달성 시 직업을 선택할 수 있습니다.'
  var K_JOB_LV5_NOTIFIED = 'raks_job_lv5_notified'
  // ── RRPG 첫 입장 1회 초보자 나무검 지급 ────────────────────────────
  //   · PlayerPersisted(NeoForge getForgePersistentData) 플래그로 중복 지급 100% 방지
  //     (KubeJS persistentData 는 사망 clone 에서 복사되지 않으므로 PlayerPersisted 를 쓴다)
  var STARTER_SWORD = 'kubejs:novice_wooden_sword'
  var STARTER_SWORD_NAME = '초보자의 나무검'
  var K_STARTER_SWORD_GIVEN = 'raks_rrpg_starter_wood_sword_given'

  // ── 전직(advancement) 해금 조건 · 저장 키 ────────────────────────
  var ADV_UNLOCK_LEVEL = 20
  var K_ADV = 'raks_advancement'         // persistentData string — 고른 전직 id
  var BOSS_FLAG_SPORE_LORD = 'raks_boss_cleared_spore_lord'   // 1번째 보스(균사체 공포 기사왕) 처치 기록
  var BOSS_FLAGS = { spore_lord: BOSS_FLAG_SPORE_LORD }
  var ADV_UNLOCK_HINT = 'Lv.20 달성 + 1번째 보스 처치 후 전직 해금'
  var K_LEVEL = 'raks_rpg_level'

  // ── Lv.20 직업 방어구 (2026-12-25) ──────────────────────────────
  //   기본(Lv.5) 방어구 위의 상위 세트. gearOf 가 tier:'lv20' · reqLevel:20 · armor:armor20 을 돌려준다.
  //   방어력은 기본 세트 대비 약 1.6~2배 — 전사 8→13 · 궁수 6→10 · 도적 5→9 · 법사 4→8
  //   필요 레벨 Lv.20 미만이면 RRPG에서 그 부위 방어 효과 0(외형만 · RpgJob_Server.applyJob · RpgGearStats.pieceDefense).
  var LV20_TIER = 'lv20'
  var LV20_REQ_LEVEL = 20
  // Lv.20 세트 최대 체력(2세트 최대 체력 값) — 하위 호환용 요약표. 단일 원본은 job.setBonus 다.
  var LV20_SET_HP = { warrior: 10, rogue: 4, archer: 6, mage: 4 }
  // 도적 Lv.20 2세트 치명타 확률 — 하위 호환용 값. 단일 원본은 job.setBonus.lv20.p2.crit (0.07).
  var LV20_ROGUE_SET_CRIT = 0.07

  // ── 방어구 7단계 티어 (2026-12-30 Lv.10·15 · 2026-12-25 Lv.20 · 2027-01-01 Lv.25·30) ──
  //   lv5(기본) · lv10 · lv15 · lv20 — gearOf 가 tier·reqLevel·armor 를 돌려준다.
  //   lv5 만 job.gear 배열에 무기(0)·부적(5)이 같이 들어 있어 투구~신발은 인덱스 1~4다(나머지 티어는 4부위 배열 인덱스 0~3 = slot 1~4).
  var TIER_LV5 = 'lv5'
  var TIER_LV10 = 'lv10'
  var TIER_LV15 = 'lv15'
  var TIER_LV25 = 'lv25'
  var TIER_LV30 = 'lv30'
  var LV5_REQ_LEVEL = 5
  var LV10_REQ_LEVEL = 10
  var LV15_REQ_LEVEL = 15
  var LV25_REQ_LEVEL = 25
  var LV30_REQ_LEVEL = 30
  var TIER_DEFS = [
    { tier: TIER_LV5, level: LV5_REQ_LEVEL, armorKey: 'armor', gearKey: 'gear', namesKey: 'gearNames', base: true },
    { tier: TIER_LV10, level: LV10_REQ_LEVEL, armorKey: 'armor10', gearKey: 'gear10', namesKey: 'gear10Names' },
    { tier: TIER_LV15, level: LV15_REQ_LEVEL, armorKey: 'armor15', gearKey: 'gear15', namesKey: 'gear15Names' },
    { tier: LV20_TIER, level: LV20_REQ_LEVEL, armorKey: 'armor20', gearKey: 'gear20', namesKey: 'gear20Names' },
    { tier: TIER_LV25, level: LV25_REQ_LEVEL, armorKey: 'armor25', gearKey: 'gear25', namesKey: 'gear25Names' },
    { tier: TIER_LV30, level: LV30_REQ_LEVEL, armorKey: 'armor30', gearKey: 'gear30', namesKey: 'gear30Names' }
  ]

  // ── Lv.1 공용 방어구 (2026-12-30 → 2027-01-01 수치 개편) — 「초보 모험가」 세트 ───────────
  //   전 직업·무직 공용 · 필요 레벨 Lv.1 · 부위별 [1,2,1,1] 합계 5 (9.1%). 직업 제한 없음(RpgJob.gearOf 에는 잡히지 않는다).
  //   2027-01-01 방어 공식 def/(def+50) 개편과 함께 Lv.1~20 전 티어 수치를 새로 잡았다.
  //   RRPG 방어력 표는 RpgGearStats_Shared.commonArmorOf 가 이 표를 읽는다 — 여기가 단일 원본.
  var LV1_COMMON = {
    tier: 'lv1',
    reqLevel: 1,
    armor: [1, 2, 1, 1],
    gear: ['kubejs:lv1_common_helmet', 'kubejs:lv1_common_chestplate', 'kubejs:lv1_common_leggings', 'kubejs:lv1_common_boots'],
    gearNames: ['초보 모험가 투구', '초보 모험가 갑옷', '초보 모험가 바지', '초보 모험가 신발']
  }
  // 티어 → 필요 레벨 ('lv1' 1 · 'lv5' 5 · 'lv10' 10 · 'lv15' 15 · 'lv20' 20). 모르는 값은 0.
  function tierLevelOf(tier) {
    var t = String(tier || '')
    if (t === LV1_COMMON.tier) return LV1_COMMON.reqLevel
    for (var i = 0; i < TIER_DEFS.length; i++) if (TIER_DEFS[i].tier === t) return TIER_DEFS[i].level
    return 0
  }
  function isCommonGear(itemId) {
    var s = String(itemId || '')
    for (var i = 0; i < LV1_COMMON.gear.length; i++) if (LV1_COMMON.gear[i] === s) return true
    return false
  }
  // ── 방어구 세트 효과 (2027-01-01 2세트/4세트 리뉴얼 · % 통일 · 정식 명칭) ──────
  //   job.setBonus = { lv10: { p2: {...}, p4: {...} }, lv15: {...}, lv20: {...} }
  //     · p2 = 2세트 효과 · p4 = 4세트 효과(2세트 효과에 추가 중첩 — p4 에는 추가분만 적는다)
  //     · 값 단위: 비율은 소수(0.03 = 3%) · 최대 체력/방어력/최대 마나는 절대값 · 마나 회복은 /초
  //   · 2+2 섞어 입기(예: Lv.10 2부위 + Lv.15 2부위)는 티어별 2세트가 각각 켜진다 — RpgJob_Server.setBonusOf 가 합산.
  //   · Lv.5 기본 세트에는 세트 효과가 없다.
  var SET_KEYS = ['hp', 'crit', 'moveSpeed', 'manaRegen', 'manaMax', 'rangedDmg', 'damageReduction', 'armor', 'meleeDmg', 'attackSpeed', 'critDmg', 'backDmg', 'skillDmg', 'cdr']
  function zeroSetEffect() {
    var out = {}
    for (var i = 0; i < SET_KEYS.length; i++) out[SET_KEYS[i]] = 0
    return out
  }
  function addSetEffectInto(out, src) {
    if (!out || !src) return out
    for (var i = 0; i < SET_KEYS.length; i++) {
      var k = SET_KEYS[i]
      var v = Number(src[k])
      if (isFinite(v) && v !== 0) out[k] = (Number(out[k]) || 0) + v
    }
    return out
  }
  function sumSetEffects(a, b) {
    var out = zeroSetEffect()
    addSetEffectInto(out, a)
    addSetEffectInto(out, b)
    return out
  }
  // 티어의 세트 효과 — part 'p2'|'p4' 를 주면 그 세트만, 생략하면 2세트+4세트 합계(4부위 풀세트 · 하위 호환)
  function setBonusPartOf(jobId, tier, part) {
    var out = zeroSetEffect()
    var job = jobById(jobId)
    var t = String(tier || '')
    var p = String(part || '')
    if (!job || !job.setBonus) return out
    var sb = job.setBonus[t]
    if (!sb) return out
    if (p === 'p2' || p === 'p4') return addSetEffectInto(out, sb[p])
    addSetEffectInto(out, sb.p2)
    addSetEffectInto(out, sb.p4)
    return out
  }
  // 하위 호환 — 4부위 풀세트(2세트+4세트) 효과. 모든 효과 키를 0 기본값으로 가진 객체.
  function setBonusOf(jobId, tier) {
    var out = setBonusPartOf(jobId, tier, '')
    out.tier = String(tier || '')
    return out
  }
  // ── 궁수 원거리 감쇠 (2027-01-01 ① 원거리 감쇠형) ─────────────────────
  //   · 0~12블록 100% · 13~20블록 -2%/블록 · 21블록+ -4%/블록 (최소 50%)
  //   · 연속 거리(블록) 기준 — 12→1.00 · 15→0.94 · 20→0.84 · 21→0.80 · 25→0.64 · 29+→0.50
  //   · RRPG 차원 궁수 투사체 피해에 RpgJob_Server.onBeforeHurt 가 한 번만 곱한다.
  var ARCHER_DIST_TEXT = '0~12블록 100% · 13~20블록 -2%/블록 · 21블록+ -4%/블록 (최소 50%)'
  function archerDistMult(dist) {
    var d = Number(dist)
    if (!isFinite(d) || d <= 12) return 1
    if (d <= 20) return 1 - (d - 12) * 0.02
    return Math.max(0.50, 0.84 - (d - 20) * 0.04)
  }
  function setPctText(v) {
    return String(Math.round(Number(v) * 1000) / 10)
  }
  function setFlatText(v) {
    return String(Math.round(Number(v) * 100) / 100)
  }
  // 효과 한 벌 → 문구. 예) '최대 체력 +3' · '받는 피해 -4% · 방어력 +2' · '마나 회복 +1/초 · 최대 마나 +20'
  //   퍼센트 표기는 % 기호만 사용 · 정식 명칭(이동속도 · 공격속도 · 치명타 데미지 · 백어택 피해 · 스킬 쿨타임 감소)
  function setEffectTextOf(eff) {
    var e = eff || {}
    var parts = []
    var i, k, v
    for (i = 0; i < SET_KEYS.length; i++) {
      k = SET_KEYS[i]
      v = Number(e[k]) || 0
      if (!(v > 0)) continue
      if (k === 'hp') parts.push('최대 체력 +' + setFlatText(v))
      else if (k === 'crit') parts.push('치명타 확률 +' + setPctText(v) + '%')
      else if (k === 'moveSpeed') parts.push('이동속도 +' + setPctText(v) + '%')
      else if (k === 'manaRegen') parts.push('마나 회복 +' + setFlatText(v) + '/초')
      else if (k === 'manaMax') parts.push('최대 마나 +' + setFlatText(v))
      else if (k === 'rangedDmg') parts.push('원거리 피해 +' + setPctText(v) + '%')
      else if (k === 'damageReduction') parts.push('받는 피해 -' + setPctText(v) + '%')
      else if (k === 'armor') parts.push('방어력 +' + setFlatText(v))
      else if (k === 'meleeDmg') parts.push('근접 피해 +' + setPctText(v) + '%')
      else if (k === 'attackSpeed') parts.push('공격속도 +' + setPctText(v) + '%')
      else if (k === 'critDmg') parts.push('치명타 데미지 +' + setPctText(v) + '%')
      else if (k === 'backDmg') parts.push('백어택 피해 +' + setPctText(v) + '%')
      else if (k === 'skillDmg') parts.push('스킬 피해 +' + setPctText(v) + '%')
      else if (k === 'cdr') parts.push('스킬 쿨타임 감소 -' + setPctText(v) + '%')
    }
    var out = ''
    for (i = 0; i < parts.length; i++) out += (out ? ' · ' : '') + parts[i]
    return out
  }
  // 세트 보너스 문구 — part 를 주면 2세트/4세트 그 줄만, 생략하면 합계(하위 호환)
  function setBonusTextOf(jobId, tier, part) {
    return setEffectTextOf(setBonusPartOf(jobId, tier, part || ''))
  }
  // 상점·툴팁용 두 줄 — { p2: '...', p4: '...' } (없으면 '')
  function setBonusLinesOf(jobId, tier) {
    return { p2: setBonusTextOf(jobId, tier, 'p2'), p4: setBonusTextOf(jobId, tier, 'p4') }
  }

  // 장비 부위 순서: 무기 · 투구 · 갑옷 · 바지 · 신발 · 장신구(charm)
  // armor: RRPG + 해당 직업 + 요구 레벨일 때 서버가 붙이는 방어력 (부위별)
  // weaponBonus: 같은 조건에서 서버가 더하는 공격력 (궁수는 투사체 피해에 더한다)
  //   2026-12-22 밸런스: 전사 3→2.4 · 도적 2.5→1.8 · 도사 3→4 (궁수 2 · 법사 4 유지) — docs/rpg-balance.md
  //   2026-12-24 도사 제거 → 4직업. 옛 도사 방어구는 법사 보정(armor [1,1,1,1])을 받는다.
  var JOBS = [
    {
      id: 'warrior', label: '전사', role: '근접 · 탱커', color: 0xB03A2E,
      mainStats: '힘 · 체력',
      passive: '최대 체력 +4 · 방패 착용 시 받는 피해 -15%',
      weapon: 'kubejs:warrior_sword', weaponName: '전사 검', weaponBonus: 2.4,
      // 2027-01-01 def/(def+50) 개편 — Lv.5 14(21.9%) · Lv.10 23(31.5%) · Lv.15 33(39.8%) · Lv.20 45(47.4%)
      armor: [3, 5, 4, 2],
      armor10: [5, 8, 6, 4],
      armor15: [7, 11, 9, 6],
      armor20: [10, 15, 12, 8],
      // 2027-01-01 Lv.25/30 추가 — K=50 연속: Lv.25 59(54.1%) · Lv.30 74(59.7%)
      armor25: [13, 19, 16, 11],
      armor30: [16, 24, 20, 14],
      // 2세트/4세트 (2027-01-01 % 통일) — 전사(탱커): 최대 체력 · 받는 피해 · 근접 피해 · 방어력
      setBonus: {
        lv10: { p2: { hp: 3 }, p4: { damageReduction: 0.04, armor: 2 } },
        lv15: { p2: { hp: 6 }, p4: { damageReduction: 0.07, meleeDmg: 0.06 } },
        lv20: { p2: { hp: 10 }, p4: { damageReduction: 0.10, meleeDmg: 0.10 } },
        lv25: { p2: { hp: 14 }, p4: { damageReduction: 0.12, meleeDmg: 0.13 } },
        lv30: { p2: { hp: 18 }, p4: { damageReduction: 0.15, meleeDmg: 0.16 } }
      },
      advancements: ['guardian', 'berserker'],
      gear: ['kubejs:warrior_sword', 'kubejs:warrior_helmet', 'kubejs:warrior_chestplate',
        'kubejs:warrior_leggings', 'kubejs:warrior_boots', 'kubejs:warrior_charm'],
      gearNames: ['전사 검', '전사 투구', '전사 갑옷', '전사 바지', '전사 신발', '전사 부적'],
      gear10: ['kubejs:lv10_warrior_helmet', 'kubejs:lv10_warrior_chestplate',
        'kubejs:lv10_warrior_leggings', 'kubejs:lv10_warrior_boots'],
      gear10Names: ['강철 파수꾼 투구', '강철 파수꾼 갑옷', '강철 파수꾼 바지', '강철 파수꾼 신발'],
      gear15: ['kubejs:lv15_warrior_helmet', 'kubejs:lv15_warrior_chestplate',
        'kubejs:lv15_warrior_leggings', 'kubejs:lv15_warrior_boots'],
      gear15Names: ['철벽 근위 투구', '철벽 근위 갑옷', '철벽 근위 바지', '철벽 근위 신발'],
      gear20: ['kubejs:lv20_warrior_helmet', 'kubejs:lv20_warrior_chestplate',
        'kubejs:lv20_warrior_leggings', 'kubejs:lv20_warrior_boots'],
      gear20Names: ['성전 판금 투구', '성전 판금 갑옷', '성전 판금 바지', '성전 판금 신발'],
      gear25: ['kubejs:lv25_warrior_helmet', 'kubejs:lv25_warrior_chestplate',
        'kubejs:lv25_warrior_leggings', 'kubejs:lv25_warrior_boots'],
      gear25Names: ['수호성자 투구', '수호성자 갑옷', '수호성자 바지', '수호성자 신발'],
      gear30: ['kubejs:lv30_warrior_helmet', 'kubejs:lv30_warrior_chestplate',
        'kubejs:lv30_warrior_leggings', 'kubejs:lv30_warrior_boots'],
      gear30Names: ['용기사 투구', '용기사 갑옷', '용기사 바지', '용기사 신발']
    },
    {
      id: 'rogue', label: '도적', role: '근접 · 폭딜', color: 0x5D6D7E,
      mainStats: '민첩 · 행운',
      passive: '치명타 10% (피해 +50%) · 스텝/구르기 재충전 +20% (왼쪽 Alt)',
      weapon: 'kubejs:rogue_dagger', weaponName: '도적 단검', weaponBonus: 1.8,
      // 2027-01-01 def/(def+50) 개편 — Lv.5 9(15.3%) · Lv.10 16(24.2%) · Lv.15 23(31.5%) · Lv.20 32(39.0%)
      armor: [2, 3, 3, 1],
      armor10: [3, 6, 4, 3],
      armor15: [5, 8, 6, 4],
      armor20: [7, 11, 8, 6],
      // 2027-01-01 Lv.25/30 추가 — K=50 연속: Lv.25 42(45.7%) · Lv.30 54(51.9%)
      armor25: [9, 14, 11, 8],
      armor30: [12, 18, 14, 10],
      // 2세트/4세트 (2027-01-01 % 통일) — 도적(기동·치명): 치명타 확률 · 이동속도 / 치명타 데미지 · 백어택 피해
      setBonus: {
        lv10: { p2: { crit: 0.03, moveSpeed: 0.04 }, p4: { critDmg: 0.10 } },
        lv15: { p2: { crit: 0.05, moveSpeed: 0.06 }, p4: { critDmg: 0.18, backDmg: 0.08 } },
        lv20: { p2: { hp: 4, crit: 0.07, moveSpeed: 0.08 }, p4: { critDmg: 0.25, backDmg: 0.12 } },
        lv25: { p2: { hp: 6, crit: 0.09, moveSpeed: 0.10 }, p4: { critDmg: 0.32, backDmg: 0.16 } },
        lv30: { p2: { hp: 8, crit: 0.11, moveSpeed: 0.12 }, p4: { critDmg: 0.40, backDmg: 0.20 } }
      },
      advancements: ['assassin', 'dualist'],
      gear: ['kubejs:rogue_dagger', 'kubejs:rogue_helmet', 'kubejs:rogue_chestplate',
        'kubejs:rogue_leggings', 'kubejs:rogue_boots', 'kubejs:rogue_charm'],
      gearNames: ['도적 단검', '도적 두건', '도적 가죽갑옷', '도적 바지', '도적 신발', '도적 부적'],
      gear10: ['kubejs:lv10_rogue_helmet', 'kubejs:lv10_rogue_chestplate',
        'kubejs:lv10_rogue_leggings', 'kubejs:lv10_rogue_boots'],
      gear10Names: ['그림자 추적자 두건', '그림자 추적자 가죽갑옷', '그림자 추적자 바지', '그림자 추적자 신발'],
      gear15: ['kubejs:lv15_rogue_helmet', 'kubejs:lv15_rogue_chestplate',
        'kubejs:lv15_rogue_leggings', 'kubejs:lv15_rogue_boots'],
      gear15Names: ['검은달 두건', '검은달 가죽갑옷', '검은달 바지', '검은달 신발'],
      gear20: ['kubejs:lv20_rogue_helmet', 'kubejs:lv20_rogue_chestplate',
        'kubejs:lv20_rogue_leggings', 'kubejs:lv20_rogue_boots'],
      gear20Names: ['밤그림자 두건', '밤그림자 가죽갑옷', '밤그림자 바지', '밤그림자 신발'],
      gear25: ['kubejs:lv25_rogue_helmet', 'kubejs:lv25_rogue_chestplate',
        'kubejs:lv25_rogue_leggings', 'kubejs:lv25_rogue_boots'],
      gear25Names: ['유령 칼날 두건', '유령 칼날 가죽갑옷', '유령 칼날 바지', '유령 칼날 신발'],
      gear30: ['kubejs:lv30_rogue_helmet', 'kubejs:lv30_rogue_chestplate',
        'kubejs:lv30_rogue_leggings', 'kubejs:lv30_rogue_boots'],
      gear30Names: ['심연 그림자 두건', '심연 그림자 가죽갑옷', '심연 그림자 바지', '심연 그림자 신발']
    },
    {
      id: 'archer', label: '궁수', role: '원거리', color: 0x4E7A3A,
      mainStats: '민첩 · 행운',
      passive: '원거리 감쇠 — ' + ARCHER_DIST_TEXT,
      // 2026-12-24 고퀄 64×64 도트 기본 무기 — 궁수 기본 활을 전용 커스텀 활(kubejs:archer_bow)로 등록한다.
      //   (기존 minecraft:bow + custom_data raks_job=archer 표식 활도 서버 판정에서 계속 궁수 활로 호환한다)
      weapon: 'kubejs:archer_bow', weaponName: '궁수 활', weaponBonus: 2,
      // 2027-01-01 def/(def+50) 개편 — Lv.5 11(18.0%) · Lv.10 18(26.5%) · Lv.15 27(35.1%) · Lv.20 37(42.5%)
      armor: [2, 4, 3, 2],
      armor10: [4, 6, 5, 3],
      armor15: [6, 9, 7, 5],
      armor20: [8, 12, 10, 7],
      // 2027-01-01 Lv.25/30 추가 — K=50 연속: Lv.25 48(49.0%) · Lv.30 60(54.5%)
      armor25: [10, 16, 13, 9],
      armor30: [13, 20, 16, 11],
      // 2세트/4세트 (2027-01-01 % 통일) — 궁수(원거리·화력): 치명타 확률 · 원거리 피해 / 공격속도 · 치명타 데미지
      setBonus: {
        lv10: { p2: { crit: 0.03, rangedDmg: 0.05 }, p4: { attackSpeed: 0.06 } },
        lv15: { p2: { crit: 0.05, rangedDmg: 0.09 }, p4: { attackSpeed: 0.10, critDmg: 0.12 } },
        lv20: { p2: { hp: 6, crit: 0.07, rangedDmg: 0.14 }, p4: { attackSpeed: 0.14, critDmg: 0.20 } },
        lv25: { p2: { hp: 8, crit: 0.09, rangedDmg: 0.18 }, p4: { attackSpeed: 0.17, critDmg: 0.26 } },
        lv30: { p2: { hp: 10, crit: 0.11, rangedDmg: 0.22 }, p4: { attackSpeed: 0.20, critDmg: 0.32 } }
      },
      advancements: ['ranger', 'sniper'],
      gear: ['kubejs:archer_bow', 'kubejs:archer_helmet', 'kubejs:archer_chestplate',
        'kubejs:archer_leggings', 'kubejs:archer_boots', 'kubejs:archer_charm'],
      gearNames: ['궁수 활', '궁수 모자', '궁수 갑옷', '궁수 바지', '궁수 신발', '궁수 부적'],
      gear10: ['kubejs:lv10_archer_helmet', 'kubejs:lv10_archer_chestplate',
        'kubejs:lv10_archer_leggings', 'kubejs:lv10_archer_boots'],
      gear10Names: ['숲의 사냥꾼 모자', '숲의 사냥꾼 코트', '숲의 사냥꾼 바지', '숲의 사냥꾼 신발'],
      gear15: ['kubejs:lv15_archer_helmet', 'kubejs:lv15_archer_chestplate',
        'kubejs:lv15_archer_leggings', 'kubejs:lv15_archer_boots'],
      gear15Names: ['폭풍 명사수 모자', '폭풍 명사수 코트', '폭풍 명사수 바지', '폭풍 명사수 신발'],
      gear20: ['kubejs:lv20_archer_helmet', 'kubejs:lv20_archer_chestplate',
        'kubejs:lv20_archer_leggings', 'kubejs:lv20_archer_boots'],
      gear20Names: ['마녀사냥꾼 모자', '마녀사냥꾼 코트', '마녀사냥꾼 바지', '마녀사냥꾼 신발'],
      gear25: ['kubejs:lv25_archer_helmet', 'kubejs:lv25_archer_chestplate',
        'kubejs:lv25_archer_leggings', 'kubejs:lv25_archer_boots'],
      gear25Names: ['천공 명사수 모자', '천공 명사수 코트', '천공 명사수 바지', '천공 명사수 신발'],
      gear30: ['kubejs:lv30_archer_helmet', 'kubejs:lv30_archer_chestplate',
        'kubejs:lv30_archer_leggings', 'kubejs:lv30_archer_boots'],
      gear30Names: ['성운 사수 모자', '성운 사수 코트', '성운 사수 바지', '성운 사수 신발']
    },
    {
      id: 'mage', label: '법사', role: '원거리 · 광역', color: 0x6C3483,
      mainStats: '지능 · 행운',
      passive: '지팡이 착용 시 최대 마나 +20',
      weapon: 'kubejs:mage_staff', weaponName: '법사 지팡이', weaponBonus: 4,
      // 2027-01-01 def/(def+50) 개편 — Lv.5 7(12.3%) · Lv.10 13(20.6%) · Lv.15 20(28.6%) · Lv.20 28(35.9%)
      //   Lv.1 공용 [1,2,1,1]=5 보다 합계가 높고(7) 티어마다 단조 증가한다.
      armor: [1, 3, 2, 1],
      armor10: [3, 5, 3, 2],
      armor15: [4, 7, 5, 4],
      armor20: [6, 10, 7, 5],
      // 2027-01-01 Lv.25/30 추가 — K=50 연속: Lv.25 38(43.2%) · Lv.30 48(49.0%)
      armor25: [8, 13, 10, 7],
      armor30: [10, 16, 13, 9],
      // 2세트/4세트 (2027-01-01 % 통일) — 법사(마나·스킬): 마나 회복 · 최대 마나 / 스킬 피해 · 스킬 쿨타임 감소
      setBonus: {
        lv10: { p2: { manaRegen: 1, manaMax: 20 }, p4: { skillDmg: 0.06 } },
        lv15: { p2: { manaRegen: 1.5, manaMax: 35 }, p4: { skillDmg: 0.11, cdr: 0.04 } },
        lv20: { p2: { hp: 4, manaRegen: 2, manaMax: 50 }, p4: { skillDmg: 0.16, cdr: 0.08 } },
        lv25: { p2: { hp: 6, manaRegen: 2.5, manaMax: 65 }, p4: { skillDmg: 0.21, cdr: 0.10 } },
        lv30: { p2: { hp: 8, manaRegen: 3, manaMax: 80 }, p4: { skillDmg: 0.26, cdr: 0.12 } }
      },
      advancements: ['elementalist', 'priest'],
      gear: ['kubejs:mage_staff', 'kubejs:mage_helmet', 'kubejs:mage_chestplate',
        'kubejs:mage_leggings', 'kubejs:mage_boots', 'kubejs:mage_charm'],
      gearNames: ['법사 지팡이', '법사 모자', '법사 로브', '법사 바지', '법사 신발', '법사 부적'],
      gear10: ['kubejs:lv10_mage_helmet', 'kubejs:lv10_mage_chestplate',
        'kubejs:lv10_mage_leggings', 'kubejs:lv10_mage_boots'],
      gear10Names: ['별의 학도 모자', '별의 학도 로브', '별의 학도 바지', '별의 학도 신발'],
      gear15: ['kubejs:lv15_mage_helmet', 'kubejs:lv15_mage_chestplate',
        'kubejs:lv15_mage_leggings', 'kubejs:lv15_mage_boots'],
      gear15Names: ['신비의 현자 모자', '신비의 현자 로브', '신비의 현자 바지', '신비의 현자 신발'],
      gear20: ['kubejs:lv20_mage_helmet', 'kubejs:lv20_mage_chestplate',
        'kubejs:lv20_mage_leggings', 'kubejs:lv20_mage_boots'],
      gear20Names: ['성운 대법관 모자', '성운 대법관 로브', '성운 대법관 바지', '성운 대법관 신발'],
      gear25: ['kubejs:lv25_mage_helmet', 'kubejs:lv25_mage_chestplate',
        'kubejs:lv25_mage_leggings', 'kubejs:lv25_mage_boots'],
      gear25Names: ['아크메이지 모자', '아크메이지 로브', '아크메이지 바지', '아크메이지 신발'],
      gear30: ['kubejs:lv30_mage_helmet', 'kubejs:lv30_mage_chestplate',
        'kubejs:lv30_mage_leggings', 'kubejs:lv30_mage_boots'],
      gear30Names: ['천체 대현자 모자', '천체 대현자 로브', '천체 대현자 바지', '천체 대현자 신발']
    }
  ]

  // ── 전직 8종 — 기본 직업 하나당 2가지 (왕도 판타지 · 형락님 1번 확정) ──────
  //   style 은 각 직업의 무기 자세(Rpg*Style_Shared_v1.js)와 1:1 로 맞물린다.
  //   id 는 persistentData.raks_advancement 에 저장되는 값이다.
  var ADVANCEMENTS = [
    {
      id: 'guardian', job: 'warrior', style: 'shield', label: '수호기사',
      weapon: '검방', weaponDesc: '한손 검 + 방패', role: '근접 · 탱커/보호', color: 0xE7C96B,
      desc: '방패 돌진 · 수호 회전베기 · 철벽 포효 — 파티를 지키는 방패 전사'
    },
    {
      id: 'berserker', job: 'warrior', style: 'greatsword', label: '광전사',
      weapon: '대검', weaponDesc: '양손 대검', role: '근접 · 폭딜', color: 0xFF8C42,
      desc: '파쇄 도약 · 거인 횡베기 · 용암 일섬 — 화염과 함께 베는 대검 전사'
    },
    {
      id: 'assassin', job: 'rogue', style: 'single', label: '암살자',
      weapon: '단도', weaponDesc: '한손 단검', role: '근접 · 단일 암살', color: 0xE5484D,
      desc: '암살 일격 · 그림자 잠행 · 심연의 단죄 — 한 명을 노리는 단도 암살자'
    },
    {
      id: 'dualist', job: 'rogue', style: 'dual', label: '쌍검사',
      weapon: '쌍도', weaponDesc: '양손 단검', role: '근접 · 연타 폭딜', color: 0xE58AFF,
      desc: '쌍인 교차 · 그림자 선풍 · 심연의 쌍처형 — 두 자루로 몰아치는 쌍검사'
    },
    {
      id: 'ranger', job: 'archer', style: 'shortbow', label: '레인저',
      weapon: '단궁', weaponDesc: '짧은 활', role: '원거리 · 속사/기동', color: 0x78F5C4,
      desc: '속사 연발 · 부채꼴 난사 · 바람의 환무 — 빠른 연사와 기동의 궁수'
    },
    {
      id: 'sniper', job: 'archer', style: 'longbow', label: '저격수',
      weapon: '장궁', weaponDesc: '긴 활', role: '원거리 · 저격/관통', color: 0x24BAD0,
      desc: '관통 저격 · 폭풍 쌍시 · 성운 천공시 — 멀리서 꿰뚫는 저격수'
    },
    {
      id: 'elementalist', job: 'mage', style: 'staff', label: '원소술사',
      weapon: '지팡이', weaponDesc: '지팡이 · 광역/딜', role: '원거리 · 광역/딜', color: 0xFFB454,
      desc: '대화염구 · 낙뢰 폭풍 · 천벌의 뇌우 — 원소로 광역을 불태우는 마법사'
    },
    {
      id: 'priest', job: 'mage', style: 'tome', label: '성직자',
      weapon: '마도서', weaponDesc: '마도서 · 힐/서포터', role: '원거리 · 힐/서포터', color: 0xC29BFF,
      desc: '회복진 · 결계 · 정화의 부적 · 신수 등불 · 선인의 천궁 — 치유와 보호의 성직자'
    }
  ]

  // ── 옛 도사 방어구·장신구 5종 — 도사 직업은 사라졌지만 이미 가진 아이템이 사라지지 않도록 등록만 유지하고
  //    법사(mage) 전용 장비로 취급한다 (gearOf 가 법사 장비로 돌려준다).
  //    2026-12-24 구형 2D 무기 삭제: 옛 무기 shaman_talisman 은 제거됐고, 방어구 4부위 + 성물(장신구)만 남는다.
  //    (gearOf 가 slot = k + 1 로 돌려준다: 1 투구 · 2 갑옷 · 3 바지 · 4 신발 · 5 장신구) ──
  var LEGACY_SHAMAN = {
    targetJob: 'mage',
    gear: ['kubejs:shaman_helmet', 'kubejs:shaman_chestplate',
      'kubejs:shaman_leggings', 'kubejs:shaman_boots', 'kubejs:shaman_charm'],
    gearNames: ['성직자 관', '성직자 예복', '성직자 바지', '성직자 신발', '성직자 성물']
  }

  function jobById(id) {
    var s = String(id || '')
    // 옛 도사 저장값은 법사로 취급 (실제 저장 마이그레이션은 RpgJob_Server_v1.js)
    if (s === 'shaman') s = 'mage'
    for (var i = 0; i < JOBS.length; i++) {
      if (JOBS[i].id === s) return JOBS[i]
    }
    return null
  }
  // 아이템ID → { job, slot } (slot: 0 무기 · 1 투구 · 2 갑옷 · 3 바지 · 4 신발 · 5 장신구)
  //   · 방어구 부위(1~4)는 티어 정보를 함께 돌려준다: tier('lv5'|'lv10'|'lv15'|'lv20') · reqLevel(5/10/15/20) · armor(티어 방어력 배열)
  //     — 무기(0)·부적(5)·옛 도사 방어구는 tier/reqLevel 이 없다(옛 도사는 기존처럼 제한 없음).
  //   · Lv.1 공용 방어구(kubejs:lv1_common_*)는 직업 제한이 없어 여기서 null — RpgGearStats_Shared.commonArmorOf 가 LV1_COMMON 표로 찾는다.
  //   · 궁수 기본 활은 전용 ID(kubejs:archer_bow)라 다른 직업 무기처럼 ID 만으로 판정한다.
  //   · 옛 바닐라 활(minecraft:bow + custom_data raks_job=archer)은 ID 로는 구분이 안 되므로
  //     서버(RpgJob_Server_v1.js isArcherBow)가 custom_data 표식으로 판정한다(여기 표에는 넣지 않는다).
  function gearOf(itemId) {
    var s = String(itemId || '')
    for (var i = 0; i < JOBS.length; i++) {
      for (var j = 0; j < JOBS[i].gear.length; j++) {
        if (JOBS[i].gear[j] !== s) continue
        // 기본(Lv.5) 세트 — 투구·갑옷·바지·신발(인덱스 1~4 = slot 1~4)
        if (j >= 1 && j <= 4) return { job: JOBS[i], slot: j, tier: TIER_LV5, reqLevel: LV5_REQ_LEVEL, armor: JOBS[i].armor }
        return { job: JOBS[i], slot: j }
      }
    }
    // Lv.10 · Lv.15 · Lv.20 직업 방어구 — slot 1~4(투구·갑옷·바지·신발) · tier · reqLevel 10/15/20 · armor = armor10/armor15/armor20
    for (var t = 1; t < TIER_DEFS.length; t++) {
      var td = TIER_DEFS[t]
      for (var a = 0; a < JOBS.length; a++) {
        var arr = JOBS[a][td.gearKey] || []
        for (var b = 0; b < arr.length; b++) {
          if (arr[b] === s) return { job: JOBS[a], slot: b + 1, tier: td.tier, reqLevel: td.level, armor: JOBS[a][td.armorKey] }
        }
      }
    }
    var mage = null
    for (var m = 0; m < JOBS.length; m++) if (JOBS[m].id === LEGACY_SHAMAN.targetJob) mage = JOBS[m]
    if (mage) {
      for (var k = 0; k < LEGACY_SHAMAN.gear.length; k++) {
        if (LEGACY_SHAMAN.gear[k] === s) return { job: mage, slot: k + 1, legacyShaman: true }
      }
    }
    return null
  }
  // 직업 방어구 1부위의 목표 방어력 — info.armor(티어 배열) 우선, 없으면 job.armor(기본·옛 도사)
  function jobArmorValueOf(info, slotIdx) {
    if (!info) return 0
    var arr = info.armor || (info.job && info.job.armor) || []
    var idx = (slotIdx === undefined || slotIdx === null) ? (Number(info.slot) - 1) : Number(slotIdx)
    var v = Number(arr[idx])
    return (isFinite(v) && v > 0) ? v : 0
  }
  // 직업 장비의 필요 레벨 — Lv.5·10·15·20 세트는 그 레벨 · 무기·부적·옛 도사 0(제한 없음)
  function gearReqLevelOf(itemId) {
    var gi = gearOf(itemId)
    if (!gi) return 0
    var n = Number(gi.reqLevel)
    return (isFinite(n) && n > 0) ? Math.floor(n) : 0
  }
  // Lv.20 세트인가 (tier 'lv20')
  function isLv20Gear(itemId) {
    var gi = gearOf(itemId)
    return !!(gi && gi.tier === LV20_TIER)
  }
  // 아이템의 방어구 티어 — 'lv1'|'lv5'|'lv10'|'lv15'|'lv20', 방어구가 아니면 ''
  function armorTierOf(itemId) {
    if (isCommonGear(itemId)) return LV1_COMMON.tier
    var gi = gearOf(itemId)
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4)) return ''
    return String(gi.tier || '')
  }

  // ── 전직 조회 ────────────────────────────────────────────────────
  function advById(id) {
    var s = String(id || '')
    if (!s) return null
    for (var i = 0; i < ADVANCEMENTS.length; i++) {
      if (ADVANCEMENTS[i].id === s) return ADVANCEMENTS[i]
    }
    return null
  }
  function advancementsForJob(jobId) {
    var out = []
    var j = String(jobId || '')
    for (var i = 0; i < ADVANCEMENTS.length; i++) {
      if (ADVANCEMENTS[i].job === j) out.push(ADVANCEMENTS[i])
    }
    return out
  }
  function advOfJobStyle(jobId, style) {
    var j = String(jobId || '')
    var st = String(style || '')
    for (var i = 0; i < ADVANCEMENTS.length; i++) {
      if (ADVANCEMENTS[i].job === j && ADVANCEMENTS[i].style === st) return ADVANCEMENTS[i]
    }
    return null
  }
  function styleOfAdv(id) {
    var a = advById(id)
    return a ? a.style : ''
  }
  function advLabelOf(jobId, style) {
    var a = advOfJobStyle(jobId, style)
    return a ? a.label : ''
  }

  // ── 보스 처치 기록 (PlayerPersisted 불리언) ────────────────────────
  //   · 키: raks_boss_cleared_spore_lord (RpgBossSpore 가 나중에 세팅할 수 있는 공용 브리지)
  //   · RpgBossSpore_Server_v1.js 쪽에서 승리 처리 때 각 승리자에게
  //       global.RpgJob.srv.markBossCleared(winner)        // 기본 = spore_lord
  //     를 부르면 된다. (또는 persistentData.putBoolean(global.RpgJob.BOSS_FLAG_SPORE_LORD, true))
  function bossFlagKey(key) {
    var k = String(key === undefined || key === null || key === '' ? 'spore_lord' : key)
    if (BOSS_FLAGS[k]) return BOSS_FLAGS[k]
    if (k.indexOf('raks_boss_cleared_') === 0) return k
    return 'raks_boss_cleared_' + k
  }
  function readBool(data, key) {
    if (!data || !key) return false
    try { if (typeof data.getBoolean === 'function') return !!data.getBoolean(key) } catch (e0) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key)) > 0) return true } catch (e1) {}
    try { if (typeof data.getByte === 'function' && Number(data.getByte(key)) !== 0) return true } catch (e2) {}
    try {
      var s = ''
      if (typeof data.getString === 'function') s = String(data.getString(key) || '')
      if (s === '1' || s === 'true' || s === 'TRUE') return true
    } catch (e3) {}
    try { var v = data[key]; if (v === true || v === 1 || v === '1' || v === 'true') return true } catch (e4) {}
    return false
  }
  function hasBossCleared(p, key) {
    if (!p) return false
    var flag = bossFlagKey(key)
    try { if (p.persistentData && readBool(p.persistentData, flag)) return true } catch (e0) {}
    return false
  }
  function isBossClearedSporeLord(p) {
    return hasBossCleared(p, 'spore_lord')
  }

  // ── RPG 레벨 읽기 (서버 persistentData 우선 · 클라이언트는 rpg:state 값) ──
  function levelOfPlayer(p) {
    // 2026-12-25 Lv.0 시작 — 저장값이 없거나 0 이면 Lv.0 그대로 돌려준다
    var lv = 0
    try { if (p && p.persistentData) lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e0) {}
    if (!(lv >= 0)) {
      lv = 0
      try {
        var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
        if (RL && RL.cli && typeof RL.cli.state === 'function') {
          var st = RL.cli.state()
          if (st && st.level !== undefined && st.level !== null) lv = Math.floor(Number(st.level) || 0)
        }
      } catch (e1) {}
    }
    if (!(lv >= 0)) lv = 0
    return lv
  }
  function isAdvUnlocked(p, level) {
    var lv = (level === undefined || level === null) ? levelOfPlayer(p) : Math.floor(Number(level) || 0)
    if (!(lv >= 0)) lv = 0
    if (lv < ADV_UNLOCK_LEVEL) return false
    return isBossClearedSporeLord(p)
  }
  // 직업 선택 해금 여부 — 레벨 Lv.5 이상이면 해금 (직업이 이미 있으면 해금 여부와 무관하게 유지)
  function isJobUnlocked(p, level) {
    var lv = (level === undefined || level === null) ? levelOfPlayer(p) : Math.floor(Number(level) || 0)
    if (!(lv >= 0)) lv = 0
    return lv >= JOB_UNLOCK_LEVEL
  }
  function jobUnlockMessage(level) {
    var lv = Math.floor(Number(level) || 0)
    if (!(lv >= 0)) lv = 0
    return JOB_UNLOCK_HINT + ' (현재 Lv.' + lv + ')'
  }

  // ── 고른 전직 조회 — 서버(persistentData) · 클라(rpg:state.adv) 모두 지원 ──
  function advancementOf(p) {
    var id = ''
    try {
      var RL0 = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL0 && RL0.cli && typeof RL0.cli.state === 'function') {
        var st0 = RL0.cli.state()
        if (st0 && st0.adv) id = String(st0.adv || '')
      }
    } catch (e0) {}
    if (!id) {
      try { if (p && p.persistentData) id = String(p.persistentData.getString(K_ADV) || '') } catch (e1) {}
    }
    var a = advById(id)
    return a || null
  }
  // 플레이어가 고른 전직의 무기 자세. 그 직업의 전직이 아니거나 고른 적이 없으면 ''.
  function chosenStyleOf(p, jobId) {
    var a = advancementOf(p)
    if (!a) return ''
    var j = String(jobId || '')
    if (j && a.job !== j) return ''
    return a.style
  }

  // 전 직업 공용 마나 최대치: 기본 100 + 레벨당 2 (+ 법사 지팡이 +20 · 부적 회복 +50% 보정은 서버가 더한다)
  function manaMax(level) {
    return 100 + Math.max(0, Math.floor(Number(level) || 0)) * 2
  }
  // 2026-12-22: 전 직업(전사·도적·궁수·법사)이 마나를 보유·회복·소모한다. 직업이 있어야 마나를 쓴다.
  function usesMana(jobId) {
    return !!jobById(jobId)
  }

  // 서버 다리 그릇 — RpgJob_Server_v1.js 가 markBossCleared · setAdvancement 등을 채운다
  var srv = {}

  return {
    VERSION: VERSION,
    DIM: DIM,
    CHANGE_COOLDOWN_MS: CHANGE_COOLDOWN_MS,
    RESET_ITEM: RESET_ITEM,
    ADV_CHANGE_ITEM: ADV_CHANGE_ITEM,
    RESET_CH: RESET_CH,
    ADV_UNLOCK_LEVEL: ADV_UNLOCK_LEVEL,
    JOB_UNLOCK_LEVEL: JOB_UNLOCK_LEVEL,
    JOB_UNLOCK_HINT: JOB_UNLOCK_HINT,
    K_JOB_LV5_NOTIFIED: K_JOB_LV5_NOTIFIED,
    STARTER_SWORD: STARTER_SWORD,
    STARTER_SWORD_NAME: STARTER_SWORD_NAME,
    K_STARTER_SWORD_GIVEN: K_STARTER_SWORD_GIVEN,
    K_ADV: K_ADV,
    BOSS_FLAG_SPORE_LORD: BOSS_FLAG_SPORE_LORD,
    BOSS_FLAGS: BOSS_FLAGS,
    ADV_UNLOCK_HINT: ADV_UNLOCK_HINT,
    JOBS: JOBS,
    ADVANCEMENTS: ADVANCEMENTS,
    LEGACY_SHAMAN: LEGACY_SHAMAN,
    LV20_TIER: LV20_TIER,
    LV20_REQ_LEVEL: LV20_REQ_LEVEL,
    LV20_SET_HP: LV20_SET_HP,
    LV20_ROGUE_SET_CRIT: LV20_ROGUE_SET_CRIT,
    TIER_LV5: TIER_LV5,
    TIER_LV10: TIER_LV10,
    TIER_LV15: TIER_LV15,
    TIER_LV25: TIER_LV25,
    TIER_LV30: TIER_LV30,
    LV5_REQ_LEVEL: LV5_REQ_LEVEL,
    LV10_REQ_LEVEL: LV10_REQ_LEVEL,
    LV15_REQ_LEVEL: LV15_REQ_LEVEL,
    LV25_REQ_LEVEL: LV25_REQ_LEVEL,
    LV30_REQ_LEVEL: LV30_REQ_LEVEL,
    TIER_DEFS: TIER_DEFS,
    LV1_COMMON: LV1_COMMON,
    tierLevelOf: tierLevelOf,
    isCommonGear: isCommonGear,
    SET_KEYS: SET_KEYS,
    zeroSetEffect: zeroSetEffect,
    addSetEffectInto: addSetEffectInto,
    sumSetEffects: sumSetEffects,
    setBonusPartOf: setBonusPartOf,
    setBonusOf: setBonusOf,
    setBonusTextOf: setBonusTextOf,
    setBonusLinesOf: setBonusLinesOf,
    setEffectTextOf: setEffectTextOf,
    ARCHER_DIST_TEXT: ARCHER_DIST_TEXT,
    archerDistMult: archerDistMult,
    jobById: jobById,
    gearOf: gearOf,
    jobArmorValueOf: jobArmorValueOf,
    gearReqLevelOf: gearReqLevelOf,
    isLv20Gear: isLv20Gear,
    armorTierOf: armorTierOf,
    advById: advById,
    advancementsForJob: advancementsForJob,
    advOfJobStyle: advOfJobStyle,
    styleOfAdv: styleOfAdv,
    advLabelOf: advLabelOf,
    bossFlagKey: bossFlagKey,
    hasBossCleared: hasBossCleared,
    isBossClearedSporeLord: isBossClearedSporeLord,
    levelOfPlayer: levelOfPlayer,
    isAdvUnlocked: isAdvUnlocked,
    isJobUnlocked: isJobUnlocked,
    jobUnlockMessage: jobUnlockMessage,
    advancementOf: advancementOf,
    chosenStyleOf: chosenStyleOf,
    manaMax: manaMax,
    usesMana: usesMana,
    srv: srv
  }
})()

// ── Lv.1 전용 장비 아이템 등록 ────────────────────────────────────
// 방어구는 가죽 티어(착용 모습이 보이고, 기본 방어력은 서버가 RRPG 안에서
// 직업 조건에 맞게 보정한다). 무기는 기본 피해가 낮고 직업 보너스를 서버가 더한다.
;(function () {
  var J = global.RpgJob
  if (!J) return
  var ARMOR_TYPES = ['helmet', 'chestplate', 'leggings', 'boots']
  try {
    StartupEvents.registry('item', function (event) {
      for (var i = 0; i < J.JOBS.length; i++) {
        var job = J.JOBS[i]
        for (var slot = 0; slot < job.gear.length; slot++) {
          var fullId = job.gear[slot]
          if (fullId.indexOf('kubejs:') !== 0) continue   // 바닐라/모드 ID(옛 표식 활 등)는 따로 등록하지 않는다
          var id = fullId.substring('kubejs:'.length)
          var name = job.gearNames[slot]
          var b = null
          if (slot === 0 && job.id === 'archer') {
            // 2026-12-24 궁수 기본 활(kubejs:archer_bow) — 진짜 BowItem(createCustom)으로 등록한다.
            //   커스텀 RPG 활 8종(RpgCustomWeapons_Shared_v1.js)과 같은 방식 — 시위 당김 모델 판정은
            //   ItemEvents.modelProperties 로 따로 붙인다(이 블록 아래).
            //   내구도 384 = 바닐라 활과 같다. 공격력·공속은 RRPG 차원에서 RpgGearStats · RpgBowSpeed 표가 정한다.
            var ABowCl = null
            var APropsCl = null
            try { ABowCl = Java.loadClass('net.minecraft.world.item.BowItem') } catch (eAB0) {}
            try { APropsCl = Java.loadClass('net.minecraft.world.item.Item$Properties') } catch (eAP0) {}
            if (ABowCl && APropsCl && typeof event.createCustom === 'function') {
              try {
                event.createCustom(id, (function (BC, PC) {
                  return function () { return new BC(new PC().durability(384)) }
                })(ABowCl, APropsCl))
                b = null
              } catch (eABc) {
                console.error('[RPG직업] 궁수 활 createCustom 실패: ' + eABc)
                try { b = event.create(id) } catch (eAB1) {}
              }
            } else {
              try { b = event.create(id) } catch (eAB2) { console.error('[RPG직업] 궁수 활 대체 등록 실패: ' + eAB2) }
            }
            if (!b) continue   // createCustom 은 ItemBuilder 가 아니다 — 이름은 lang(item.kubejs.archer_bow), 등급은 ItemEvents.modification
          } else if (slot === 0 && job.id === 'warrior') {
            // 2026-12-24 단일 공격력 — RpgGearStats.JOB_WEAPON_ATK 3.4 에 맞춘다(총합 = 3 + baseline)
            b = event.create(id, 'sword')
            try { b.attackDamageBaseline(0.4) } catch (eAtk) {}
            // 2026-12-24 공속 밸런스: 전사 검(대검) 0.9회/초(1150ms) — 기본 검 4 + (-3.1) = 0.9
            try { b.speedBaseline(-3.1) } catch (eSpdW) {}
            try { b.maxDamage(400) } catch (eDur) {}
          } else if (slot === 0 && job.id === 'rogue') {
            // 2026-12-26 Epic Fight 나무단검 기반 — 공격력 2.0 (총합 3 + (-1.0)) · 공격속도 2.5 (4 + (-1.5)) · 도적 전용 Lv.5
            b = event.create(id, 'sword')
            try { b.attackDamageBaseline(-1.0) } catch (eAtk2) {}
            try { b.speedBaseline(-1.5) } catch (eSpd) {}
            try { b.maxDamage(300) } catch (eDur2) {}
          } else if (slot >= 1 && slot <= 4) {
            b = event.create(id, ARMOR_TYPES[slot - 1])
            // 이 KubeJS 버전의 방어구 빌더는 tier() 가 아니라 material(Holder) 다
            try {
              var ArmorMaterials = Java.loadClass('net.minecraft.world.item.ArmorMaterials')
              if (ArmorMaterials && ArmorMaterials.LEATHER) b.material(ArmorMaterials.LEATHER)
            } catch (eMat) { console.error('[RPG직업] 방어구 재질 설정 실패 ' + id + ': ' + eMat) }
            try { b.maxDamage(300) } catch (eDur3) {}
          } else {
            b = event.create(id)
            if (slot === 0) { try { b.maxDamage(300) } catch (eDur4) {} }
          }
          try { b.displayName(name) } catch (e1) {}
          try { b.maxStackSize(1) } catch (e2) {}
          try { b.rarity('uncommon') } catch (e3) {}
        }
      }
      // ── Lv.10 · Lv.15 · Lv.20 · Lv.25 · Lv.30 직업 방어구 (2026-12-30 Lv.10·15 · 2026-12-25 Lv.20 · 2027-01-01 Lv.25·30) ──
      //   kubejs:lv10_<job>_<part> · kubejs:lv15_<job>_<part> · kubejs:lv20_<job>_<part>
      //   기본(Lv.5) 방어구와 같은 가죽 재질 ArmorItem — RRPG 방어력은 RpgJob.JOBS[].armor10/armor15/armor20 을
      //   RpgJob_Server.applyJob · RpgGearStats.pieceDefense 가 계산한다(필요 레벨 Lv.10/15/20 · 해당 직업 전용).
      //   Lv.20 3D 착용 모델은 raks_mobs JobArmorGeoRender (geo/armor/lv20_<job>_armor · textures/armor/lv20_<job>_armor).
      //   Lv.10·Lv.15 는 3D 모델 없이 바닐라 가죽 갑옷 외형이고, 아이콘은 임시 16×16 플레이스홀더다.
      var TIER_ITEM = {
        lv10: { durability: 420, rarity: 'rare' },
        lv15: { durability: 520, rarity: 'epic' },
        lv20: { durability: 600, rarity: 'epic' },
        lv25: { durability: 700, rarity: 'epic' },
        lv30: { durability: 800, rarity: 'epic' }
      }
      try {
        for (var ti = 1; ti < J.TIER_DEFS.length; ti++) {
          var td = J.TIER_DEFS[ti]
          var cfg = TIER_ITEM[td.tier] || TIER_ITEM.lv20
          var tLevel = Number(td.level) || 20
          for (var jt = 0; jt < J.JOBS.length; jt++) {
            var jobT = J.JOBS[jt]
            var gArr = jobT[td.gearKey] || []
            var nArr = jobT[td.namesKey] || []
            for (var sT = 0; sT < gArr.length; sT++) {
              var fT = String(gArr[sT] || '')
              if (fT.indexOf('kubejs:') !== 0) continue
              var idT = fT.substring('kubejs:'.length)
              var bT = event.create(idT, ARMOR_TYPES[sT])
              try {
                var AMT = Java.loadClass('net.minecraft.world.item.ArmorMaterials')
                if (AMT && AMT.LEATHER) bT.material(AMT.LEATHER)
              } catch (eMT) { console.error('[RPG직업] ' + td.tier + ' 방어구 재질 설정 실패 ' + idT + ': ' + eMT) }
              try { bT.maxDamage(cfg.durability) } catch (eDT) {}
              try { bT.displayName(String(nArr[sT] || idT)) } catch (eNT) {}
              try { bT.maxStackSize(1) } catch (eST) {}
              try { bT.rarity(cfg.rarity) } catch (eRT) {}
              var setLines = J.setBonusLinesOf(jobT.id, td.tier)
              var tipT = 'RRPG ' + String(jobT.label || '') + ' 전용 · 필요 레벨 Lv.' + String(tLevel) + '\n' +
                'RRPG 차원에서 ' + String(jobT.label || '') + '가 입을 때만 방어력이 적용됩니다.\n' +
                '2세트: ' + (setLines.p2 || '없음') + '\n' +
                '4세트: ' + (setLines.p4 || '없음')
              try { bT.tooltip(Text.of(tipT)) } catch (eT20a) {
                try { bT.tooltip(tipT) } catch (eT20b) {}
              }
            }
          }
        }
      } catch (eReg20) {
        console.error('[RPG직업] Lv.10·15·20 방어구 등록 실패: ' + eReg20)
      }
      // ── Lv.1 공용 방어구 4종 (2026-12-30) — kubejs:lv1_common_{helmet,chestplate,leggings,boots} 「초보 모험가」 ──
      //   전 직업·무직 공용 · 필요 레벨 Lv.1 · 부위별 [1,2,1,1] 합계 5. 직업 제한이 없어 RpgJob.gearOf 에는 안 잡힌다.
      //   RRPG 방어력 표는 RpgGearStats_Shared.commonArmorOf 가 LV1_COMMON 표를 읽는다.
      try {
        var C1 = J.LV1_COMMON
        for (var c1 = 0; c1 < C1.gear.length; c1++) {
          var f1 = String(C1.gear[c1] || '')
          if (f1.indexOf('kubejs:') !== 0) continue
          var id1 = f1.substring('kubejs:'.length)
          var b1 = event.create(id1, ARMOR_TYPES[c1])
          try {
            var AM1 = Java.loadClass('net.minecraft.world.item.ArmorMaterials')
            if (AM1 && AM1.LEATHER) b1.material(AM1.LEATHER)
          } catch (eM1) { console.error('[RPG직업] Lv.1 공용 방어구 재질 설정 실패 ' + id1 + ': ' + eM1) }
          try { b1.maxDamage(200) } catch (eD1) {}
          try { b1.displayName(String(C1.gearNames[c1] || id1)) } catch (eN1) {}
          try { b1.maxStackSize(1) } catch (eS1) {}
          try { b1.rarity('common') } catch (eR1) {}
          var tip1 = 'RRPG 전 직업 공용 · 필요 레벨 Lv.1\n' +
            'RRPG 차원에서 방어력이 적용됩니다 (직업 제한 없음 · 부위별 [1,2,1,1] 합계 5).\n' +
            'Lv.1~4 직업 선택 전 입문 세트 — 직업을 고르면 직업 전용 방어구가 더 강합니다.'
          try { b1.tooltip(Text.of(tip1)) } catch (eT1a) {
            try { b1.tooltip(tip1) } catch (eT1b) {}
          }
        }
      } catch (eLv1Reg) {
        console.error('[RPG직업] Lv.1 공용 방어구 등록 실패: ' + eLv1Reg)
      }
      // ── 옛 도사 방어구·장신구 5종 등록 유지 — 이미 가진 아이템이 사라지지 않게 (법사 전용으로 통합) ──
      //    gear = [관, 예복, 바지, 신발, 성물] — 앞 4개는 방어구(ARMOR_TYPES[0..3]), 마지막 성물은 일반 장신구 아이템.
      //    (2026-12-24 구형 2D 무기 삭제로 옛 부적검 shaman_talisman 은 이 목록에서 제거)
      try {
        var LS = J.LEGACY_SHAMAN
        for (var ls = 0; ls < LS.gear.length; ls++) {
          try {
            var lfId = LS.gear[ls]
            var lid = lfId.substring('kubejs:'.length)
            var lb = null
            if (ls >= 0 && ls <= 3) {
              lb = event.create(lid, ARMOR_TYPES[ls])
              try {
                var AM2 = Java.loadClass('net.minecraft.world.item.ArmorMaterials')
                if (AM2 && AM2.LEATHER) lb.material(AM2.LEATHER)
              } catch (eLMat) {}
              try { lb.maxDamage(300) } catch (eLDur1) {}
            } else {
              lb = event.create(lid)
              try { lb.maxDamage(300) } catch (eLDur2) {}
            }
            try { lb.displayName(LS.gearNames[ls]) } catch (eLN1) {}
            try { lb.maxStackSize(1) } catch (eLN2) {}
            try { lb.rarity('uncommon') } catch (eLN3) {}
          } catch (eLItem) {
            console.error('[RPG직업] 옛 도사 장비 등록 실패 ' + LS.gear[ls] + ': ' + eLItem)
          }
        }
      } catch (eLegacy) {
        console.error('[RPG직업] 옛 도사 장비 등록 실패: ' + eLegacy)
      }
      // ── 직업 초기화권 — 능력치 창의 [직업 초기화] 버튼으로만 소모하는 소모품 ──
      //   우클릭 사용 없음. 직업을 초기화하고 스탯·전직·스킬을 함께 정리한다(레벨 유지).
      try {
        var ticket = event.create('job_reset_ticket')
        try { ticket.displayName(Text.of('직업 초기화권')) } catch (eTn1) {
          try { ticket.displayName('직업 초기화권') } catch (eTn2) {}
        }
        try { ticket.maxStackSize(16) } catch (eTs) {}
        try { ticket.rarity('epic') } catch (eTr) {}
        var ticketTip = '능력치 창의 [직업 초기화] 버튼으로 사용합니다.\n' +
          '직업을 초기화하고 스탯·전직·스킬을 함께 정리합니다. (레벨 유지)\n' +
          '직업 초기화권 1개가 소모됩니다.'
        try { ticket.tooltip(Text.of(ticketTip)) } catch (eTt1) {
          try { ticket.tooltip(ticketTip) } catch (eTt2) {}
        }
      } catch (eTicket) {
        console.error('[RPG직업] 직업 초기화권 아이템 등록 실패: ' + eTicket)
      }
      // ── 전직 초기화권(kubejs:adv_change_ticket) — 전직 초기화·전직 변경에 1장 소모 ──
      //   능력치 창의 [전직 초기화] 버튼으로 전직만 초기화하거나, 전직 창에서 다른 전직으로 바꿀 때 1장 소모한다.
      //   첫 전직(전직 전 → 선택)은 무료다. OP 명령어 /RPG전직 은 강제 변경이라 소모하지 않는다.
      try {
        var advTicket = event.create('adv_change_ticket')
        try { advTicket.displayName(Text.of('전직 초기화권')) } catch (eAtn1) {
          try { advTicket.displayName('전직 초기화권') } catch (eAtn2) {}
        }
        try { advTicket.maxStackSize(16) } catch (eAts) {}
        try { advTicket.rarity('epic') } catch (eAtr) {}
        var advTicketTip = '능력치 창의 [전직 초기화] 버튼으로 전직을 초기화할 때 사용합니다.\n' +
          '이미 고른 전직을 다른 전직으로 바꿀 때도 1장이 소모됩니다.\n' +
          '전직 초기화 1회에 1장 · 첫 전직은 무료입니다.'
        try { advTicket.tooltip(Text.of(advTicketTip)) } catch (eAtt1) {
          try { advTicket.tooltip(advTicketTip) } catch (eAtt2) {}
        }
      } catch (eAdvTicket) {
        console.error('[RPG직업] 전직 초기화권 아이템 등록 실패: ' + eAdvTicket)
      }
      // ── 초보자 공용 나무검(kubejs:novice_wooden_sword 「초보자의 나무검」) — 2026-12-24 ──
      //   · RRPG 첫 입장 1회 자동 지급 · 전 직업·무직(초보자) 공용 · 필요 레벨 Lv.0
      //   · RRPG 공격력 2.2 · 공격 속도 1.6회/초 (RpgGearStats_Shared COMMON_WEAPON_ATK/SPEED 와 같은 값)
      //     총 공격력 = 3 + (-0.8) = 2.2 · 공격 속도 = 4 + (-2.4) = 1.6
      try {
        var novice = event.create('novice_wooden_sword', 'sword')
        try { novice.displayName(Text.of('초보자의 나무검')) } catch (eNv1) {
          try { novice.displayName('초보자의 나무검') } catch (eNv2) {}
        }
        try { novice.attackDamageBaseline(-0.8) } catch (eNv3) {}
        try { novice.speedBaseline(-2.4) } catch (eNv4) {}
        try { novice.maxDamage(250) } catch (eNv5) {}
        try { novice.maxStackSize(1) } catch (eNv6) {}
        try { novice.rarity('common') } catch (eNv7) {}
        var noviceTip = '초보 모험가에게 주어지는 나무검.\n' +
          '전 직업 공용 · 필요 레벨 Lv.0\n' +
          'Lv.5 달성 시 직업을 선택할 수 있습니다.'
        try { novice.tooltip(Text.of(noviceTip)) } catch (eNv8) {
          try { novice.tooltip(noviceTip) } catch (eNv9) {}
        }
      } catch (eNovice) {
        console.error('[RPG직업] 초보자 나무검 아이템 등록 실패: ' + eNovice)
      }
    })
  } catch (eReg) {
    console.error('[RPG직업] 전용 장비 아이템 등록 실패: ' + eReg)
  }

  // ── 궁수 기본 활(kubejs:archer_bow) — 등급·당김 모델 판정 ───────────────
  //   createCustom(BowItem) 은 ItemBuilder 가 아니라서 등급·모델 판정을 여기서 따로 붙인다.
  try {
    if (typeof ItemEvents !== 'undefined' && ItemEvents && typeof ItemEvents.modification === 'function') {
      ItemEvents.modification(function (event) {
        try {
          event.modify('kubejs:archer_bow', function (mod) {
            try { mod.setMaxDamage(384) } catch (eAM0) {}
            try { mod.setRarity('uncommon') } catch (eAM1) {
              try {
                var RarityCl = Java.loadClass('net.minecraft.world.item.Rarity')
                if (RarityCl && RarityCl.valueOf) mod.setRarity(RarityCl.valueOf('UNCOMMON'))
              } catch (eAM2) {}
            }
          })
        } catch (eAMod) { console.error('[RPG직업] 궁수 활 수정 실패: ' + eAMod) }
      })
    }
  } catch (eAModReg) { console.error('[RPG직업] 궁수 활 ItemEvents.modification 등록 실패: ' + eAModReg) }
  //   당김 모델 판정 — 커스텀 RPG 활 8종(RpgCustomWeapons_Shared_v1.js)과 같은 minecraft:pull · minecraft:pulling.
  //   RRPG 차원에서는 RpgFastBow 가 차징 없이 즉시 쏘지만, 생활 월드에서는 바닐라 차징 활로 쓰이므로 당김 모델이 필요하다.
  function isUsingArcherBow(entity, stack) {
    if (entity === null || entity === undefined) return false
    try { if (typeof entity.isUsingItem !== 'function' || !entity.isUsingItem()) return false } catch (e0) { return false }
    var used = null
    try { used = entity.getUseItem() } catch (e1) { return false }
    if (!used || (typeof used.isEmpty === 'function' && used.isEmpty())) return false
    try { if (typeof used.equalsIgnoringCount === 'function') return !!used.equalsIgnoringCount(stack) } catch (e2) { return false }
    return true
  }
  try {
    if (typeof ItemEvents !== 'undefined' && ItemEvents && typeof ItemEvents.modelProperties === 'function') {
      ItemEvents.modelProperties(function (event) {
        try {
          event.register('kubejs:archer_bow', 'minecraft:pull', function (stack, level, entity, seed) {
            try {
              if (!isUsingArcherBow(entity, stack)) return 0
              return (stack.getUseDuration(entity) - entity.getUseItemRemainingTicks()) / 20.0
            } catch (eP) { return 0 }
          })
          event.register('kubejs:archer_bow', 'minecraft:pulling', function (stack, level, entity, seed) {
            try { return isUsingArcherBow(entity, stack) ? 1 : 0 } catch (eQ) { return 0 }
          })
        } catch (eAPred) { console.error('[RPG직업] 궁수 활 판정 등록 실패: ' + eAPred) }
      })
    }
  } catch (eAMP) { console.error('[RPG직업] 궁수 활 modelProperties 등록 실패: ' + eAMP) }
})()
