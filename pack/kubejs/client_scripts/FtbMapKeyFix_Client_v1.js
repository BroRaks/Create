// T 키 = 청크로드 UI(영토 보호 화면)로 강제
//   기존에는 T 가 key.ftbchunks.map(LargeMapScreen, FTB 청크 지도)에 묶여 있어
//   T 를 눌러도 커스텀 청크 UI 가 아니라 FTB 창이 열렸다.
//   커스텀 UI 는 ChunkScreen(claim_manager) 을 가로채는 구조이므로,
//   T 를 claim_manager 로 옮기고 map 은 해제한다.
//   옵션 리셋(v5)이 map=T 로 되돌린 유저도 게임 시작 시 여기서 바로잡힌다.
//   지도 자체는 Xaero 지도(M)가 그대로 담당한다.
// H 키 설정도 제거한다 (제트팩 호버 · TalkingHeads 토글 · Create Kart 오버레이).
(() => {
  try {
    var mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance()
    var InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants')
    var tKey = InputConstants.getKey('key.keyboard.t')
    var unknownKey = null
    try { unknownKey = InputConstants.UNKNOWN } catch (eU) { unknownKey = null }
    if (!unknownKey) {
      try { unknownKey = InputConstants.getKey('key.keyboard.unknown') } catch (eU2) { unknownKey = null }
    }
    var mappings = mc.options.keyMappings
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      var name = String(km.getName())
      if (unknownKey && (name === 'key.ftbchunks.map'
        || name === 'key.jetpack.toggle_hover.description'
        || name === 'talkingheads.keybinding.modToggle'
        || name === 'key.create_kart.toggle_overlay')) {
        km.setKey(unknownKey)
      } else if (name === 'key.ftbchunks.claim_manager') {
        km.setKey(tKey)
        console.info('[FtbMap] 청크로드 UI 키 T 로 설정 (claim_manager)')
      }
    }
    Java.loadClass('net.minecraft.client.KeyMapping').resetMapping()
  } catch (e) { console.error('[FtbMap] 키 설정 실패: ' + e) }
})()
