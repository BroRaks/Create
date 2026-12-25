// kubejs/client_scripts/WandCui_Client_v1.js
// WorldEdit CUI 선택 영역 표시를 나무도끼(완드)를 들었을 때만 켠다.
//
// CUI Multi 4.1.1에는 "완드 들 때만 표시" 설정이 없다. 대신 모드가 공개한
// WorldEditCuiMulti.config().cui.enable (public 필드) 을 직접 바꾸고
// refreshScene() 을 부르면 토글 키와 똑같이 즉시 반영된다 (바이트코드 확인:
// WecuimCommands.toggleCui 가 하는 일이 정확히 이것 + saveConfig).
//
// saveConfig() 는 부르지 않는다 — 설정 파일(worldeditcuimulti.json)은
// 건드리지 않으므로, 재접속하면 파일에 저장된 원래 값으로 돌아간다.
// 손 상태가 바뀔 때만 적용하므로, 토글 키로 수동으로 켜고 끄면
// 다음에 도끼를 들거나 놓을 때까지 그 상태가 유지된다.
//
// 거리 표시(distance display)는 off 고정 (2026-12-25 형락님: "distance display off로 고정시켜줘").
//   pack 기본값은 distance.enable=false 지만 preserve+first-run 이라 기존 유저 파일에는 닿지 않고,
//   F8 토글로 켜진 값이 파일에 저장되면 게임 켤 때마다 다시 켜진다.
//   그래서 매 틱 cfg.distance.enable 을 false 로 되돌린다(F8 로 켜도 즉시 꺼짐 = 고정).
//   설정 파일을 매 패치 덮어쓰는 방식과 달리 색상·청크 모드 등 다른 CUI 설정은 보존된다.
(() => {
  var ITEM = 'minecraft:wooden_axe'
  var mc = null
  var Cui = null
  var JBoolean = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e) { mc = null }
  try { Cui = Java.loadClass('com.github.hexosse.worldeditcuimulti.WorldEditCuiMulti') } catch (e2) { Cui = null }
  try { JBoolean = Java.loadClass('java.lang.Boolean') } catch (e3) { JBoolean = null }
  if (!mc || !Cui || !JBoolean) {
    console.error('[WandCui] 클래스 로드 실패 — CUI 도끼 표시 비활성')
    return
  }

  var applied = null // 마지막으로 적용한 표시 상태 (null = 아직 없음)

  function holdingAxe() {
    try {
      if (!mc.player) return false
      var main = mc.player.mainHandItem
      if (main && String(main.id) === ITEM) return true
      var off = mc.player.offHandItem
      return !!off && String(off.id) === ITEM
    } catch (e) { return false }
  }

  ClientEvents.tick(event => {
    try {
      if (!mc.player) { applied = null; return }
      var cfg = Cui.config()
      if (!cfg) return
      // 거리 표시 off 고정 — 켜져 있으면 즉시 끈다
      if (cfg.distance && cfg.distance.enable) {
        cfg.distance.enable = JBoolean.valueOf(false)
        try { Cui.refreshScene() } catch (eR) {}
      }
      var want = holdingAxe()
      if (want === applied) return
      if (!cfg.cui) return
      cfg.cui.enable = JBoolean.valueOf(want)
      Cui.refreshScene()
      applied = want
    } catch (e) {
      // 한 번 실패하면 applied 를 그대로 둬서 다음 틱에 재시도한다.
      // 로그 폭주를 막기 위해 오류는 남기지 않는다.
    }
  })
})()
