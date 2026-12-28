// kubejs/server_scripts/RpgEpicMode_Server_v1.js
// ⚔️ Epic Fight 플레이어 모드 서버 강제 · RRPG ` 토글 연동 (v1 · 2026-12-25)
//
// ── 형락님 지시 ──────────────────────────────────────────────────
//   · "생활월드에서는 Epic Fight 전투모드 아예못쓰게하고" · "생활월드는 아무것도 사용못하고 / 모험에서만"
//   · "RRPG · 보스 차원: 기존 ` 토글(vanillaHotbarMode = 일반 모드 / 전투 모드)과 동기화해
//      일반 모드(핫바 열림) = Mining 모드, 전투 모드(핫바 닫힘) = Battle(Epic Fight) 모드로 연동할 것!"
//
// ── 동작 ─────────────────────────────────────────────────────────
//   · 생활 월드(오버월드·네더·엔더 등 RRPG 밖 모든 차원)
//       → 플레이어를 항상 Epic Fight VANILLA(= Mining) 모드로 강제한다.
//         EPICFIGHT 모드로 바뀌면(명령어·패킷 등 어떤 경로든) 최대 0.5초 안에 toVanillaMode(true) 로 되돌린다.
//   · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)
//       → persistentData raks_epic_mining == 1 (일반 모드 = 핫바 열림) → VANILLA(Mining)
//         raks_epic_mining == 0 (전투 모드 = 핫바 닫힘, 기본값)        → EPICFIGHT(Battle)
//   · 클라이언트 RpgEpicMode_Client_v1.js 가 ` 토글(또는 차원 진입) 때마다 rpg:epic_mode { mining: 0|1 } 를 보낸다.
//     서버는 RRPG 차원일 때만 그 값을 반영하고, 생활 월드에서는 무시하고 항상 VANILLA 로 강제한다.
//   · 모드 전환은 Epic Fight API 를 직접 호출한다 — ServerPlayerPatch.toEpicFightMode(true) / toVanillaMode(true)
//     (true = 추적 중인 플레이어 + 본인에게 SPModifyPlayerData.SetPlayerMode 동기화 패킷 전송).
//   · Epic Fight 의 자체 전환 키는 CombatAddonKeys_Client + RpgEpicMode_Client 가 상시 해제한다.
//     gamerule canSwitchPlayerMode=true (false 면 전환 키 경고 메시지가 뜬다 · CombatAddonRuleBlock).
//     설령 다른 경로로 Epic 모드만 바뀌어도 0.5초 틱 동기화가 자체 ` 토글 상태로 되돌린다 — 단일 상태 원칙.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RpgEpicMode] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[RpgEpicMode]'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var CH = 'rpg:epic_mode'
  var K_MINING = 'raks_epic_mining'
  var TICK_EVERY = 10   // 0.5초마다 모드 재검사

  var EFC = null
  try { EFC = Java.loadClass('yesman.epicfight.world.capabilities.EpicFightCapabilities') } catch (eCls) { EFC = null }
  if (!EFC) {
    console.error(TAG + ' EpicFightCapabilities 없음 — Epic Fight 모드 강제를 사용할 수 없습니다.')
  }
  // 2026-12-29 — 모드 동기화 패킷 재전송용 (Epic Fight 클라 패치는 기본값이 EPICFIGHT 라,
  //   차원 이동·재접속 으로 새 Inspach 가 만들어지면 서버가 '이미 VANILLA' 라며 패킷을 안 보내 클라만 전투 자세로 남는 문제를 막는다)
  var SPM = null
  try { SPM = Java.loadClass('yesman.epicfight.network.server.SPModifyPlayerData') } catch (eSpm) { SPM = null }
  var EFNET = null
  try { EFNET = Java.loadClass('yesman.epicfight.network.EpicFightNetworkManager') } catch (eNet) { EFNET = null }
  var PMCls = null
  try { PMCls = Java.loadClass('yesman.epicfight.world.capabilities.entitypatch.player.PlayerPatch$PlayerMode') } catch (ePmc) { PMCls = null }

  function dimNorm(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    return s
  }
  function levelDimId(level) {
    if (!level) return ''
    var out = ''
    try {
      var d = level.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
      } else if (d) {
        try { out = dimNorm(d.location()) } catch (eL2) { out = '' }
        if (!out) out = dimNorm(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(level.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = dimNorm(level.dimension()) } catch (e3) {} }
    return out
  }
  function playerDimId(p) {
    if (!p) return ''
    var out = ''
    try {
      var lv = null
      try { lv = (typeof p.level === 'function') ? p.level() : p.level } catch (eP) { lv = null }
      out = levelDimId(lv)
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(p.level().dimension().location()) } catch (e2) {} }
    return out
  }
  function isRrpgDim(d) {
    return d === DIM || d === DIM_BOSS
  }

  function patchOf(p) {
    if (!EFC || !p) return null
    var patch = null
    try { patch = EFC.getServerPlayerPatch(p) } catch (e1) { patch = null }
    if (!patch) {
      try {
        var opt = EFC.getPlayerPatchAsOptional(p)
        if (opt && typeof opt.orElse === 'function') patch = opt.orElse(null)
      } catch (e2) { patch = null }
    }
    if (!patch) {
      try { patch = EFC.getPlayerPatch(p) } catch (e3) { patch = null }
    }
    return patch
  }
  function isEpicMode(patch) {
    try { if (typeof patch.isEpicFightMode === 'function') return !!patch.isEpicFightMode() } catch (e1) {}
    try { return String(patch.getPlayerMode()) === 'EPICFIGHT' } catch (e2) {}
    return false
  }
  var patchNullLogged = false
  function forceMode(p, wantEpic, why) {
    var patch = patchOf(p)
    if (!patch) {
      if (!patchNullLogged) {
        patchNullLogged = true
        console.error(TAG + ' ServerPlayerPatch 를 얻지 못해 모드 강제를 못 합니다 (Epic Fight 연동 점검 필요)')
      }
      return
    }
    var cur = isEpicMode(patch)
    if (wantEpic === cur) return
    try {
      if (wantEpic) patch.toEpicFightMode(true)
      else patch.toVanillaMode(true)
      console.info(TAG + ' 모드 강제 → ' + (wantEpic ? 'EPICFIGHT' : 'VANILLA') + ' (' + why + ')')
    } catch (e) {
      console.error(TAG + ' 모드 전환 실패: ' + e)
    }
  }
  function miningFlag(p) {
    try { return Number(p.persistentData.getInt(K_MINING)) === 1 } catch (e1) {}
    try { return Number(p.persistentData.getBoolean(K_MINING)) } catch (e2) {}
    return false
  }
  function setMiningFlag(p, on) {
    try { p.persistentData.putInt(K_MINING, on ? 1 : 0) } catch (e1) {}
  }
  function isSpectator(p) {
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return true } catch (e1) {}
    return false
  }
  // Epic Fight 클라 패치 모드를 패킷으로 직접 다시 보낸다 — 서버 패치가 이미 그 모드라도(토글 API 가 조기 return) 항상 전송.
  function resendModePacket(p, wantEpic) {
    if (!p || !SPM || !EFNET || !PMCls) return false
    try {
      var mode = null
      try { mode = PMCls[wantEpic ? 'EPICFIGHT' : 'VANILLA'] } catch (eM0) { mode = null }
      if (!mode) { try { mode = PMCls.valueOf(wantEpic ? 'EPICFIGHT' : 'VANILLA') } catch (eM1) { mode = null } }
      if (!mode) return false
      var pkt = SPM.setPlayerMode(Number(p.getId()), mode)
      if (!pkt) return false
      EFNET.sendToPlayer(pkt, p)
      return true
    } catch (eR) { return false }
  }

  // 현재 차원·토글 상태에 맞는 Epic Fight 모드를 강제한다
  function syncPlayer(p, why, forcePacket) {
    if (!p || isSpectator(p)) return
    var dim = playerDimId(p)
    var wantEpic = false
    if (isRrpgDim(dim)) {
      // 전투 모드(핫바 닫힘 · mining=0) = Epic Fight Battle / 일반 모드(핫바 열림 · mining=1) = Mining(VANILLA)
      wantEpic = !miningFlag(p)
      forceMode(p, wantEpic, why || dim)
    } else {
      // 생활 월드 — 항상 Mining(VANILLA) 고정. 토글 플래그도 꺼 둔다.
      if (miningFlag(p)) setMiningFlag(p, false)
      wantEpic = false
      forceMode(p, false, why || '생활월드')
    }
    // 2026-12-29 — 서버 패치가 이미 원하는 모드여도 클라 패치가 새로 만들어져 기본값(EPICFIGHT)으로 남는 경우가 있어
    //   동기화 패킷을 함께 보낸다 (생활 월드 = 매 0.5초 · 차원 이동/접속/리스폰 = 즉시 · forcePacket 이면 즉시 한 번 더)
    resendModePacket(p, wantEpic)
  }

  // 클라 → 서버: ` 토글 결과 { mining: 0|1 }
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p || isSpectator(p)) return
        var data = null
        try { data = event.data } catch (e1) { data = null }
        var mining = 0
        if (data) {
          try { if (typeof data.getInt === 'function') mining = Number(data.getInt('mining')) || 0 } catch (e2) {}
        }
        var dim = playerDimId(p)
        if (isRrpgDim(dim)) {
          setMiningFlag(p, mining === 1)
        } else {
          setMiningFlag(p, false)
        }
        syncPlayer(p, '토글')
      } catch (eMain) {
        console.error(TAG + ' ' + CH + ' 처리 실패: ' + eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' ' + CH + ' 등록 실패: ' + eReg)
  }

  try {
    PlayerEvents.loggedIn(function (event) {
      try { syncPlayer(event.player, '접속') } catch (e0) {}
    })
  } catch (eRegL) {
    console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eRegL)
  }

  // 2026-12-29 — 차원 이동·리스폰 즉시 강제 (생활 월드로 들어오면 새 클라 패치가 기본 EPICFIGHT 로 남지 않게 패킷까지 보냄)
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      var EV_CHANGE_DIM = 'net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent'
      try {
        NativeEvents.onEvent(EV_CHANGE_DIM, function (event) {
          try {
            var ent = null
            try { ent = event.getEntity() } catch (e0) { ent = event.entity }
            if (ent) { syncPlayer(ent, '차원이동'); syncPlayer(ent, '차원이동재확인') }
          } catch (e1) {}
        })
      } catch (eRegDim) { console.error(TAG + ' 차원이동 이벤트 등록 실패: ' + eRegDim) }
      var evRespawnNames = ['net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerRespawnEvent', 'net.neoforged.neoforge.event.entity.player.PlayerEvent$Clone']
      for (var evi = 0; evi < evRespawnNames.length; evi++) {
        try {
          NativeEvents.onEvent(evRespawnNames[evi], function (event) {
            try {
              var ent2 = null
              try { ent2 = event.getEntity() } catch (e2) { ent2 = event.entity }
              if (ent2 && ent2.isAlive && ent2.isAlive()) syncPlayer(ent2, '리스폰')
            } catch (e3) {}
          })
        } catch (eRegR) {}
      }
    }
  } catch (eRegNative) {}

  try {
    PlayerEvents.tick(function (event) {
      try {
        var p = event.player
        if (!p) return
        var age = 0
        try { age = Number(p.age) || 0 } catch (eA) {}
        if (age % TICK_EVERY !== 0) return
        syncPlayer(p, '틱')
      } catch (eT) {}
    })
  } catch (eRegT) {
    console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eRegT)
  }

  // ── 모험 차원 비전투 모드 공격 차단 (2026-12-25 형락님: "모험차원에서는 전투모드아니면 안때려지게해") ──
  //   · RRPG·보스 차원에서 일반 모드(핫바 열림 · mining=1)인 플레이어가 준 피해는 전부 0으로 만든다.
  //     근접·활·스킬 등 공격자=플레이어인 피해 전부 (LivingDamageEvent$Pre HIGHEST — 치명타 굴림 LOW보다 먼저).
  //   · 전투 모드(mining=0)에서는 그대로, 생활 월드는 이 검사를 타지 않아 바닐라 그대로다.
  //   · 클라이언트 스윙 모션은 보일 수 있지만 피해는 서버에서 0이라 우회 불가.
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e1) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function attackerOf(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.getDirectEntity() } catch (e1) {}
    if (a && isPlayerLike(a)) return a
    return null
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('HIGHEST', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
        try {
          var target = null
          try { target = event.getEntity() } catch (e0) {}
          if (!target) return
          if (!isRrpgDim(playerDimId(target))) return
          var source = null
          try { source = event.getSource() } catch (e1) {}
          var attacker = attackerOf(source)
          if (!attacker || attacker === target) return
          if (!miningFlag(attacker)) return   // 전투 모드면 그대로
          try { event.setNewDamage(0) } catch (e2) {
            try { event.setDamage(0) } catch (e3) {}
          }
        } catch (eMain) {}
      })
    }
  } catch (eRegD) {
    console.error(TAG + ' LivingDamageEvent$Pre 등록 실패: ' + eRegD)
  }

  // ── 생활 월드 구르기(회피기) 발동 차단 (2026-12-28 형락님 "생활월드에서 구르기도 작동하고 아래쪽에 구르기 횟수나오는 UI가 있는데 지우고") ──
  //   · Epic Fight 의 회피기(스킬 슬롯 DODGE — 롤/스텝)는 플레이어 모드와 무관하게 '스킬 발동' 경로로 실행될 수 있다.
  //     Epic Fight 이벤트 훅 EpicFightEventHooks.Player.CAST_SKILL(SkillCastEvent · CancelableEvent)을 구독해
  //     생활 월드(RRPG·보스 차원 밖)에서 DODGE 슬롯 스킬 발동을 취소한다.
  //   · RRPG·보스 차원(kubejs:rrpg · kubejs:rrpg_boss)은 그대로 통과 — 기존 구르기 작동 유지.
  try {
    var EFHooks = Java.loadClass('yesman.epicfight.api.event.EpicFightEventHooks$Player')
    var EFSub = Java.loadClass('yesman.epicfight.api.event.subscription.DefaultEventSubscription')
    var EFSlots = Java.loadClass('yesman.epicfight.skill.SkillSlots')
    var dodgeSlotName = String(EFSlots.DODGE)
    var dodgeSub = new JavaAdapter(EFSub, {
      fire: function (ev) {
        try {
          if (!ev) return
          var patch = ev.getEntityPatch()
          var orig = patch ? patch.getOriginal() : null
          var dim = playerDimId(orig)
          if (isRrpgDim(dim)) return
          var sc = ev.getSkillContainer()
          if (!sc) return
          var isDodge = false
          try { var slot = sc.getSlot(); if (slot !== null && String(slot) === dodgeSlotName) isDodge = true } catch (eS) {}
          if (!isDodge) {
            try {
              var sk = sc.getSkill()
              if (sk !== null) {
                var cat = sk.getCategory()
                if (cat !== null && String(cat).toLowerCase().indexOf('dodge') >= 0) isDodge = true
              }
            } catch (eC) {}
          }
          if (!isDodge) return
          try { ev.setSkillExecutable(false) } catch (e1) {}
          try { ev.cancel() } catch (e2) {}
        } catch (eMain) {}
      }
    })
    EFHooks.CAST_SKILL.registerEvent(dodgeSub, 'raks_living_dodge_block', 0)
    console.info(TAG + ' 생활 월드 회피기(구르기) 차단 훅 등록 완료 (CAST_SKILL · DODGE)')
  } catch (eDodgeHook) {
    console.error(TAG + ' 회피기 차단 훅 등록 실패: ' + eDodgeHook)
  }

  console.info(TAG + ' 로드 완료 — 생활 월드 Epic Fight Mining 고정 · RRPG ` 토글 연동 (일반= Mining / 전투= Battle) · 비전투 모드 공격 차단')
})()
