// kubejs/startup_scripts/RpgJob_Shared_v1.js
// ⚔️ RRPG 직업 5종 — 공용 정의 + Lv.1 전용 장비·직업 초기화권 아이템 등록 (1단계 · 2026-12-21)
//
//   · 전사 · 도적 · 궁수 · 법사 · 도사. KubejsRPG 의 직업 구성을 참고만 했고
//     파일·수치는 복사하지 않았다 (그쪽 서버 스크립트는 배포본에 없음).
//   · 직업 효과·패시브·전용 장비 보정은 RRPG 차원(kubejs:rrpg)에서만 적용된다.
//     생활 월드에서는 직업 보정이 빠지고 장비는 일반 장비 수준으로만 작동한다.
//   · 직업은 처음 한 번만 고를 수 있다 — RRPG 안전지대(모험가 광장)에서 능력치 탭의
//     직업 버튼으로 선택한다. Lv.1부터 가능.
//   · 이미 직업이 있으면 능력치 탭에서 바꿀 수 없고, 직업 초기화권(kubejs:job_reset_ticket)을
//     우클릭해 열리는 직업 선택 창에서만 바꿀 수 있다 (확정 시 초기화권 1개 소모).
//     직업 변경 시 스탯 포인트는 무료 초기화된다.
//     Lv.1 기본 무기(gear[0])만 직업마다 처음 전직할 때 한 번만 지급한다 (2026-12-23 · 파밍 방지).
//     투구·갑옷·바지·신발·장신구는 등록·착용 제한용이며 직업 선택으로 지급하지 않는다.
//   · 액티브 스킬·마나 소모 스킬은 2단계. 1단계는 직업 선택·패시브·Lv.1 장비·착용 제한.
//     마나 풀·회복·표시·소모는 5개 직업 모두가 쓴다(2026-12-22 전 직업 스킬 마나 소모 통일).
//   · 새 모드는 추가하지 않는다. KubeJS + Better Combat(무기 모션) + Curios(장신구) +
//     Combat Roll(도적 구르기 재충전 속성)만 쓴다. Iron's Spells 는 다시 넣지 않는다.
//
//   채널은 기존 rpg:request / rpg:state 를 공유한다 (act:'job', stat:직업ID).
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgJob = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CHANGE_COOLDOWN_MS = 60 * 60 * 1000
  // 직업 초기화권 — 우클릭으로 직업 재선택 창을 열고, 확정할 때만 1개 소모한다.
  var RESET_ITEM = 'kubejs:job_reset_ticket'
  var RESET_CH = 'rpg:jobreset'          // 서버 → 클라 { act:'open'|'result', token, ok, msg, job }

  // 장비 부위 순서: 무기 · 투구 · 갑옷 · 바지 · 신발 · 장신구(charm)
  // armor: RRPG + 해당 직업 + 요구 레벨일 때 서버가 붙이는 방어력 (부위별)
  // weaponBonus: 같은 조건에서 서버가 더하는 공격력 (궁수는 투사체 피해에 더한다)
  //   2026-12-22 밸런스: 전사 3→2.4 · 도적 2.5→1.8 · 도사 3→4 (궁수 2 · 법사 4 유지) — docs/rpg-balance.md
  var JOBS = [
    {
      id: 'warrior', label: '전사', role: '근접 · 탱커', color: 0xB03A2E,
      mainStats: '힘 · 체력',
      passive: '최대 체력 +4 · 방패 착용 시 받는 피해 -15%',
      weapon: 'kubejs:warrior_sword', weaponName: '전사 검', weaponBonus: 2.4,
      armor: [2, 3, 2, 1],
      gear: ['kubejs:warrior_sword', 'kubejs:warrior_helmet', 'kubejs:warrior_chestplate',
        'kubejs:warrior_leggings', 'kubejs:warrior_boots', 'kubejs:warrior_charm'],
      gearNames: ['전사 검', '전사 투구', '전사 갑옷', '전사 바지', '전사 신발', '전사 부적']
    },
    {
      id: 'rogue', label: '도적', role: '근접 · 폭딜', color: 0x5D6D7E,
      mainStats: '민첩 · 행운',
      passive: '치명타 10% (피해 +50%) · 구르기 재충전 +20%',
      weapon: 'kubejs:rogue_dagger', weaponName: '도적 단검', weaponBonus: 1.8,
      armor: [1, 2, 1, 1],
      gear: ['kubejs:rogue_dagger', 'kubejs:rogue_helmet', 'kubejs:rogue_chestplate',
        'kubejs:rogue_leggings', 'kubejs:rogue_boots', 'kubejs:rogue_charm'],
      gearNames: ['도적 단검', '도적 두건', '도적 가죽갑옷', '도적 바지', '도적 신발', '도적 부적']
    },
    {
      id: 'archer', label: '궁수', role: '원거리', color: 0x4E7A3A,
      mainStats: '민첩 · 힘',
      passive: '거리 비례 투사체 피해 증가 (최대 +30%)',
      weapon: 'minecraft:bow', weaponName: '궁수 활', weaponBonus: 2,
      armor: [1, 3, 1, 1],
      gear: ['minecraft:bow', 'kubejs:archer_helmet', 'kubejs:archer_chestplate',
        'kubejs:archer_leggings', 'kubejs:archer_boots', 'kubejs:archer_charm'],
      gearNames: ['궁수 활', '궁수 모자', '궁수 갑옷', '궁수 바지', '궁수 신발', '궁수 부적']
    },
    {
      id: 'mage', label: '법사', role: '원거리 · 광역', color: 0x6C3483,
      mainStats: '행운 · 민첩',
      passive: '지팡이 착용 시 최대 마나 +20',
      weapon: 'kubejs:mage_staff', weaponName: '법사 지팡이', weaponBonus: 4,
      armor: [1, 1, 1, 1],
      gear: ['kubejs:mage_staff', 'kubejs:mage_helmet', 'kubejs:mage_chestplate',
        'kubejs:mage_leggings', 'kubejs:mage_boots', 'kubejs:mage_charm'],
      gearNames: ['법사 지팡이', '법사 모자', '법사 로브', '법사 바지', '법사 신발', '법사 부적']
    },
    {
      id: 'shaman', label: '도사', role: '지원 · 회복', color: 0xB7950B,
      mainStats: '체력 · 행운',
      passive: '파티원 근처 회복 오라',
      weapon: 'kubejs:shaman_talisman', weaponName: '도사 부적검', weaponBonus: 4,
      armor: [1, 2, 1, 1],
      gear: ['kubejs:shaman_talisman', 'kubejs:shaman_helmet', 'kubejs:shaman_chestplate',
        'kubejs:shaman_leggings', 'kubejs:shaman_boots', 'kubejs:shaman_charm'],
      gearNames: ['도사 부적검', '도사 갓', '도사 도포', '도사 바지', '도사 신발', '도사 부적']
    }
  ]

  function jobById(id) {
    var s = String(id || '')
    for (var i = 0; i < JOBS.length; i++) {
      if (JOBS[i].id === s) return JOBS[i]
    }
    return null
  }
  // 아이템ID → { job, slot } (slot: 0 무기 · 1 투구 · 2 갑옷 · 3 바지 · 4 신발 · 5 장신구)
  // 궁수 활은 바닐라 활이라 ID 만으로는 구분이 안 된다 — 서버가 custom_data 표식으로 판정한다.
  function gearOf(itemId) {
    var s = String(itemId || '')
    for (var i = 0; i < JOBS.length; i++) {
      for (var j = 0; j < JOBS[i].gear.length; j++) {
        if (JOBS[i].gear[j] === s && s !== 'minecraft:bow') return { job: JOBS[i], slot: j }
      }
    }
    return null
  }
  // 전 직업 공용 마나 최대치: 기본 100 + 레벨당 2 (+ 법사 지팡이 +20 · 부적 회복 +50% 보정은 서버가 더한다)
  function manaMax(level) {
    return 100 + Math.max(1, Math.floor(Number(level) || 1)) * 2
  }
  // 2026-12-22: 전 직업(전사·도적·궁수·법사·도사)이 마나를 보유·회복·소모한다. 직업이 있어야 마나를 쓴다.
  function usesMana(jobId) {
    return !!jobById(jobId)
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    CHANGE_COOLDOWN_MS: CHANGE_COOLDOWN_MS,
    RESET_ITEM: RESET_ITEM,
    RESET_CH: RESET_CH,
    JOBS: JOBS,
    jobById: jobById,
    gearOf: gearOf,
    manaMax: manaMax,
    usesMana: usesMana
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
          if (fullId === 'minecraft:bow') continue   // 궁수 활은 바닐라 활 + 표식
          var id = fullId.substring('kubejs:'.length)
          var name = job.gearNames[slot]
          var b = null
          if (slot === 0 && job.id === 'warrior') {
            // 2026-12-24 단일 공격력 — RpgGearStats.JOB_WEAPON_ATK 3.4 에 맞춘다(총합 = 3 + baseline)
            b = event.create(id, 'sword')
            try { b.attackDamageBaseline(0.4) } catch (eAtk) {}
            try { b.maxDamage(400) } catch (eDur) {}
          } else if (slot === 0 && job.id === 'rogue') {
            // 2026-12-24 단일 공격력 — RpgGearStats.JOB_WEAPON_ATK 2.6 · 공격 속도 2.2
            b = event.create(id, 'sword')
            try { b.attackDamageBaseline(-0.4) } catch (eAtk2) {}
            try { b.speedBaseline(-1.8) } catch (eSpd) {}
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
          // 툴팁 하단의 '전용 직업 · Lv.1 · 보정은 RRPG 차원에서만' 로어는 없앴다 —
          // 전용 직업·필요 레벨은 등급 카드 상단 표가 보여 준다.
        }
      }
      // ── 직업 초기화권 — 우클릭으로 직업 재선택 창을 여는 소모품 ──
      //   창을 닫거나 취소하면 소모되지 않고, 새 직업을 확정할 때만 서버가 1개 차감한다.
      try {
        var ticket = event.create('job_reset_ticket')
        try { ticket.displayName(Text.of('직업 초기화권')) } catch (eTn1) {
          try { ticket.displayName('직업 초기화권') } catch (eTn2) {}
        }
        try { ticket.maxStackSize(16) } catch (eTs) {}
        try { ticket.rarity('epic') } catch (eTr) {}
        var ticketTip = '우클릭으로 직업 선택 창을 엽니다.\n' +
          '새 직업을 확정하면 직업 초기화권 1개가 소모됩니다.\n' +
          '창을 닫거나 취소하면 소모되지 않습니다.'
        try { ticket.tooltip(Text.of(ticketTip)) } catch (eTt1) {
          try { ticket.tooltip(ticketTip) } catch (eTt2) {}
        }
      } catch (eTicket) {
        console.error('[RPG직업] 직업 초기화권 아이템 등록 실패: ' + eTicket)
      }
    })
  } catch (eReg) {
    console.error('[RPG직업] 전용 장비 아이템 등록 실패: ' + eReg)
  }
})()
