// kubejs/server_scripts/BfbDodgeBlock_Server_v1.js
// 🚫 Block Factory's Bosses Dodge Roll 완전 차단 (서버 · 2026-12-29 형락님 "dodge roll 은 아예 제거시켜 키" → "모험에서도")
//
//   · 클라이언트: client_scripts/CombatAddonKeys_Client_v1.js 가 key.block_factorys_bosses.dodge_roll 을
//     매 틱 key.keyboard.unknown 으로 고정한다 (키 설정 화면에서 다시 지정해도 다음 틱에 해제 · BFB KeyMapping.setDown 이 패킷을 못 보내게).
//   · 서버(이 파일): BFB 는 RollAttachment(Player data attachment)로 구르기를 관리한다
//       · network/DodgeRollMessage.pressAction → RollAttachment.startRoll(...) → isRolling() = roll > 0
//       · RollAttachment.isInvulnerable() 가 true 면 LivingIncomingDamageEvent 를 취소한다
//     플레이어가 구르는 상태(isRolling())가 되면 매 틱 감지해 RollAttachment 를 빈 NBT 로 되돌려(roll=0 · cooldown 0)
//     즉시 취소한다 — 생활·모험·보스 차원 전부, 패킷·명령·다른 경로로 굴러도 서버에서 막힌다.
//   · RollAttachment.deserializeNBT(HolderLookup.Provider, CompoundTag) 는 public —
//     직렬화 키(direction · duration · roll · roll_count · cooldown_i)가 없는 빈 CompoundTag 를 넣으면 roll=0, cooldown=[] 로 초기화된다.
//   · Epic Fight 자체 회피(key.epicfight.dodge = 왼쪽 Alt)와 스킬은 건드리지 않는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [BfbDodgeBlock] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[BfbDodgeBlock]'

  var RollAttachment = null
  var CompoundTag = null
  try { RollAttachment = Java.loadClass('net.unusual.block_factorys_bosses.attachment.entity.RollAttachment') } catch (e1) { RollAttachment = null }
  try { CompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e2) { CompoundTag = null }
  if (!RollAttachment || !CompoundTag) {
    console.error(TAG + ' Block Factory\'s Bosses RollAttachment 클래스를 찾지 못해 서버 차단을 사용할 수 없습니다.')
    return
  }

  var errLogged = false
  var blocked = 0

  function stopRoll(p) {
    var ra = null
    try { ra = RollAttachment.fromPlayer(p) } catch (e0) { return false }
    if (!ra) return false
    var rolling = false
    try { rolling = !!ra.isRolling() } catch (e1) { rolling = false }
    if (!rolling) return false
    try {
      var lv = null
      try { lv = p.level() } catch (e2) { lv = p.level }
      var reg = lv.registryAccess()
      var empty = new CompoundTag()
      ra.deserializeNBT(reg, empty)
      blocked++
      if (blocked <= 3) console.info(TAG + ' dodge roll 차단 — ' + p.getName().getString() + ' 의 RollAttachment 를 초기화했습니다.')
      return true
    } catch (e3) {
      if (!errLogged) { errLogged = true; console.error(TAG + ' RollAttachment 초기화 실패: ' + e3) }
      return false
    }
  }

  try {
    PlayerEvents.tick(function (event) {
      try {
        var p = event.player
        if (!p) return
        stopRoll(p)
      } catch (eT) {}
    })
  } catch (eReg) {
    console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — Block Factory\'s Bosses dodge roll 서버 차단 (전 차원)')
})()
