// kubejs/client_scripts/Greatsword_Client_v1.js
// 대검 모아베기 입력 감지 — 좌클릭(공격 키) 꾹 눌러 차징, 떼면 내려찍기.
//
// 클라이언트는 입력만 감지해 패킷을 보낸다. 차징 시간·단계·데미지는 전부 서버가
// 자기 시계로 재서 계산하므로, 패킷을 위조해도 차징 시간을 늘릴 수 없다.
//   greatsword:charge_start   — 공격 키를 누른 순간 (대검 들고, 화면 안 열림)
//   greatsword:charge_release — 공격 키를 뗀 순간
//   greatsword:charge_cancel  — 차징 중 무기 교체/화면 열림
//   greatsword:guard_start/end — 우클릭(사용 키) 꾹 누르기 = 검신 가드
// 짧게 클릭하면(서버 기준 0.3초 미만) 공격이 나가지 않는다. 차징 중 일반 타격은 서버가 막지 않는다.
(() => {
  var ITEM = 'kubejs:iron_greatsword'
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e) { mc = null }
  if (!mc) return
  var InteractionHand = null
  try { InteractionHand = Java.loadClass('net.minecraft.world.InteractionHand') } catch (eH) { InteractionHand = null }

  var down = false        // 공격 키가 눌려 있는 상태 (대검 기준)
  var downAt = 0          // 누른 시각 (연출용)
  var shownLevel = 0      // 액션바에 표시한 차징 단계
  var guarding = false    // 우클릭 가드 중

  function holding() {
    try {
      if (!mc.player) return false
      var it = mc.player.mainHandItem
      return !!it && String(it.id) === ITEM
    } catch (e) { return false }
  }
  function attackDown() {
    try { return !!mc.options.keyAttack.isDown() } catch (e) { return false }
  }
  function useDown() {
    try { return !!mc.options.keyUse.isDown() } catch (e) { return false }
  }
  function screenOpen() {
    try { return !!mc.screen } catch (e) { return false }
  }
  function send(channel) {
    try { mc.player.sendData(channel, {}) } catch (e) {}
  }
  function overlay(text) {
    try { mc.player.displayClientMessage(Text.of(text), true) } catch (e) {}
  }
  function swingArm() {
    // 내려찍기 모션 — 바닐라 팔 휘두르기. Better Combat 슬램 애니메이션은
    // 공격 입력으로만 재생돼서 여기서 직접 못 틀고, 이게 최선이다.
    try {
      if (InteractionHand && mc.player.swing) mc.player.swing(InteractionHand.MAIN_HAND)
    } catch (e) {}
  }

  ClientEvents.tick(event => {
    try {
      if (!mc.player) { down = false; guarding = false; return }
      // 우클릭 가드 (차징보다 우선)
      var wantGuard = useDown() && !screenOpen() && holding()
      if (wantGuard && !guarding) {
        guarding = true
        if (down) { down = false; send('greatsword:charge_cancel') }
        send('greatsword:guard_start')
        overlay('§b검신 가드 중')
      } else if (!wantGuard && guarding) {
        guarding = false
        send('greatsword:guard_end')
        overlay('')
      }
      var isDown = attackDown() && !screenOpen() && !guarding

      if (!down && isDown && holding()) {
        down = true
        downAt = Date.now()
        shownLevel = 0
        send('greatsword:charge_start')
        return
      }
      if (!down) return

      if (!holding() || screenOpen()) {
        down = false
        send('greatsword:charge_cancel')
        overlay('')
        return
      }
      if (isDown) {
        // 차징 단계 연출 (0.5초 / 1.0초 / 1.5초 풀차징)
        var ms = Date.now() - downAt
        var lv = ms >= 1500 ? 3 : ms >= 1000 ? 2 : ms >= 500 ? 1 : 0
        if (lv !== shownLevel) {
          shownLevel = lv
          // 몬헌식 차징 단계 연출: 단계가 오를수록 붉게 빛나고 풀차징에서 붉은 섬광
          if (lv > 0) overlay(['', '§e', '§6', '§c§l'][lv] + '모아베기 차징 ' + ['○○○', '●○○', '●●○', '●●●'][lv] + (lv >= 3 ? ' 풀차징!' : ''))
        }
        return
      }
      // 뗀 순간 — 내려찍기 발동
      var held = Date.now() - downAt
      down = false
      send('greatsword:charge_release')
      if (held >= 300) swingArm()
      overlay('')
    } catch (e) {}
  })
})()
