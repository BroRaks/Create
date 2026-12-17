// FTB 청크 지도 키를 T 로 강제 (옵션 리셋이 안 닿은 유저도 T 로 열리게)
(() => {
  try {
    var mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance()
    var InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants')
    var tKey = InputConstants.getKey('key.keyboard.t')
    var mappings = mc.options.keyMappings
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      if (String(km.getName()) === 'key.ftbchunks.map') {
        km.setKey(tKey)
        console.info('[FtbMap] 지도 키 T 로 설정')
      }
    }
    Java.loadClass('net.minecraft.client.KeyMapping').resetMapping()
  } catch (e) { console.error('[FtbMap] 키 설정 실패: ' + e) }
})()
