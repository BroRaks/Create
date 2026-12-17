// kubejs/server_scripts/ProfileNick_Server_v1.js
// 사망·발전과제(업적) 메시지를 프로필 닉네임으로 표시합니다.
// 바닐라 방송(showDeathMessages/announceAdvancements)을 끄고 같은 내용을 닉네임으로 다시 방송합니다.
// 닉네임은 기존 프로필 시스템의 persistentData 'profile_nick' 을 그대로 읽습니다.
(function () {
  function nickOf(player) {
    try {
      var nick = String(player.persistentData.getString('profile_nick') || '').replace(/§./g, '').trim()
      if (nick) return nick
    } catch (e) {}
    return String(player.username)
  }
  function displayOf(player) {
    var nick = nickOf(player)
    try {
      var title = String(player.persistentData.getString('profile_title') || '').replace(/§./g, '').trim()
      if (title && title !== '없음') return '[' + title + '] ' + nick
    } catch (e) {}
    return nick
  }
  function replaceName(text, player) {
    var username = String(player.username)
    var disp = displayOf(player)
    if (username === disp) return text
    return String(text).split(username).join(disp)
  }
  function broadcast(server, text) {
    try { server.tell(Text.gray(text)) } catch (e) {
      try { server.tell(text) } catch (e2) {}
    }
  }

  // 바닐라 방송 끄기 (중복 방지). 서버 로드 때마다 보장한다.
  function applyGamerules(server) {
    try { server.runCommandSilent('gamerule showDeathMessages false') } catch (e) {}
    try { server.runCommandSilent('gamerule announceAdvancements false') } catch (e) {}
  }
  ServerEvents.loaded(event => { applyGamerules(event.server) })

  // ── 사망 메시지 ──
  EntityEvents.death(event => {
    var entity = event.entity
    if (!entity || !entity.isPlayer || !entity.isPlayer()) return
    var server = event.server || entity.server
    if (!server) return
    var msg = null
    // 바닐라 사망 문구를 그대로 가져와 아이디만 닉네임으로 교체
    try {
      var src = event.source
      var comp = null
      if (src) {
        if (src.getLocalizedDeathMessage) comp = src.getLocalizedDeathMessage(entity)
        else if (src.source && src.source.getLocalizedDeathMessage) comp = src.source.getLocalizedDeathMessage(entity)
      }
      if (comp) msg = String(comp.getString ? comp.getString() : comp)
    } catch (e) {}
    if (!msg) {
      msg = displayOf(entity) + '님이 죽었습니다'
      try {
        var atk = event.source && event.source.actual
        if (atk && atk.isPlayer && atk.isPlayer()) msg = displayOf(entity) + '님이 ' + displayOf(atk) + '님에게 죽었습니다'
      } catch (e) {}
      broadcast(server, msg)
      return
    }
    msg = replaceName(msg, entity)
    // 가해자가 플레이어면 그 아이디도 닉네임으로
    try {
      var atk2 = event.source && event.source.actual
      if (atk2 && atk2.isPlayer && atk2.isPlayer() && String(atk2.username) !== String(entity.username)) {
        msg = replaceName(msg, atk2)
      }
    } catch (e) {}
    broadcast(server, msg)
  })

  // ── 발전과제(업적) 메시지 ──
  PlayerEvents.advancement(event => {
    var player = event.player
    if (!player) return
    var adv = event.advancement
    var id = ''
    try { id = String(adv.id) } catch (e) {}
    if (id.indexOf('recipes/') >= 0) return // 레시피 해금은 바닐라도 방송 안 함
    var title = null
    var announce = null
    try {
      var disp = adv.display || (adv.getDisplay ? adv.getDisplay() : null)
      if (disp) {
        var t = disp.title || (disp.getTitle ? disp.getTitle() : null)
        if (t) title = String(t.getString ? t.getString() : t)
        if (disp.shouldAnnounceToChat !== undefined) announce = !!disp.shouldAnnounceToChat
        else if (disp.announceToChat !== undefined) announce = !!disp.announceToChat
      }
    } catch (e) {}
    if (announce === false) return
    if (!title) return // 표시 정보 없는 발전과제는 바닐라도 방송 안 함
    broadcast(player.server, displayOf(player) + '님이 발전과제 [' + title + ']을(를) 달성했습니다')
  })

  console.log('[ProfileNick] 사망·발전과제 닉네임 표시 준비 완료')
})()
