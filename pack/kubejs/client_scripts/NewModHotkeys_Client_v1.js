// kubejs/client_scripts/NewModHotkeys_Client_v1.js
// v1 (2026-12-20) — 1.5.19 에서 새로 추가된 RPG 모드들의 단축키 전부 미지정
//
//   형락님 지시: "새로 추가된모드들 단축키 키 등록 다하지마"
//   예) Bosses'Rise Dodge Roll 기본 키 Z 가 WI Zoom(Z) 과 겹쳤다.
//
//   대상 (새 모드 28개 jar 전수 스캔 — 키를 등록하는 모드는 6개, 총 16개):
//     · L_Ender's Cataclysm 4개      key.cataclysm.*
//     · Bosses'Rise 1개              key.block_factorys_bosses.dodge_roll
//     · Deeper and Darker 2개        key.deeperdarker.*
//     · Golem Overhaul 1개           key.golemoverhaul.netherite_golem_summon
//     · Legendary Monsters 5개       key.legendary_monsters.*
//     · RpgMounts 3개                key.epicka.*
//   나머지 22개(BOMD·Illager Invasion·Luminous 4종·Aquamirae·Born in Chaos·
//   Cult of Azazel·Easy NPC 2종·Mowzie's Mobs·Naturalist·Remnants·
//   Royal Variations·Takes a Pillage·선행/라이브러리 7종)는 등록하는 키가 없다.
//
//   · 신규 유저: pack/options.txt 에 16개 전부 key.keyboard.unknown 으로 들어간다.
//   · 기존 유저: options.txt 가 보존되므로(패처가 안 건드림) 이 스크립트가
//     한 번만 해제하고 config/.raks-newmod-keys-v1.txt 기록을 남긴다.
//     그 뒤 유저가 설정 화면에서 직접 지정한 키는 다시 덮어쓰지 않는다.
//   · 키매핑 등록 전이면 로드 시 · loggedIn · tick 에서 보일 때까지 기다린다.
//     (HotkeyLayout_Client_v1 · FtbMapKeyFix_Client_v1 과 같은 방식)
(() => {
  var TAG = '[NewModKeys] '
  var MARKER_NAME = '.raks-newmod-keys-v1.txt'
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  var SENTINEL_NAME = 'key.block_factorys_bosses.dodge_roll'
  var CLEAR_NAMES = [
    'key.cataclysm.ability',
    'key.cataclysm.boots_ability',
    'key.cataclysm.chestplate_ability',
    'key.cataclysm.helmet_ability',
    'key.block_factorys_bosses.dodge_roll',
    'key.deeperdarker.boost',
    'key.deeperdarker.transmit',
    'key.golemoverhaul.netherite_golem_summon',
    'key.legendary_monsters.fiery_boots_ability',
    'key.legendary_monsters.helmet_ability',
    'key.legendary_monsters.mossy_chestplate_ability',
    'key.legendary_monsters.roar_ability',
    'key.legendary_monsters.skeloraptor_attack_ability',
    'key.epicka.dismount',
    'key.epicka.open_menu',
    'key.epicka.quick_mount'
  ]

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e1) { InputConstants = null }
  var KeyMapping = null
  try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (e2) { KeyMapping = null }
  if (!InputConstants) {
    console.error(TAG + 'InputConstants 클래스를 찾지 못했습니다.')
    return
  }

  var done = false
  var tickN = 0
  var errLogged = false

  function log(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  function unknownKeyObj() {
    var u = null
    try { u = InputConstants.UNKNOWN } catch (e1) { u = null }
    if (!u) { try { u = InputConstants.getKey(UNKNOWN_KEY_NAME) } catch (e2) { u = null } }
    return u
  }

  function baseKeyName(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(0, c)
    return s
  }

  function markerFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var root = base.toPath()
      if (!root) return null
      var cfg = root.resolve('config')
      if (!cfg) return null
      return cfg.resolve(MARKER_NAME).toFile()
    } catch (e) {
      return null
    }
  }

  function markerExists() {
    var f = markerFile()
    if (!f) return false
    try { return !!f.exists() } catch (e) { return false }
  }

  function writeMarker() {
    var f = markerFile()
    if (!f) return false
    try {
      var dir = f.getParentFile()
      if (dir && !dir.exists()) dir.mkdirs()
      if (!f.exists()) f.createNewFile()
      return !!f.exists()
    } catch (e) {
      return false
    }
  }

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true
  function applyOnce() {
    if (done) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e1) { mappings = null }
    if (!mappings || mappings.length === 0) return false

    if (markerExists()) {
      done = true
      return true
    }

    var unknown = unknownKeyObj()
    if (!unknown) return false

    var foundSentinel = false
    var changed = false
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      if (!km) continue
      var name = ''
      try { name = String(km.getName()) } catch (e4) { continue }
      if (name === SENTINEL_NAME) foundSentinel = true
      if (CLEAR_NAMES.indexOf(name) >= 0) {
        var before = baseKeyName(km)
        if (before !== UNKNOWN_KEY_NAME) {
          try {
            km.setKey(unknown)
            changed = true
            log('키 해제: ' + name + ' (기존 ' + before + ')')
          } catch (e5) {}
        }
      }
    }

    // 새 모드 키매핑이 아직 등록 전이면 기록을 남기지 않고 다음 tick 에 다시 본다
    if (!foundSentinel) return false

    if (changed) {
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
      try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
      log('새 모드 단축키 해제 완료 · options.txt 저장')
    } else {
      log('새 모드 단축키 이미 미지정 (변경 없음)')
    }
    writeMarker()
    done = true
    return true
  }

  try {
    if (!applyOnce()) log('새 모드 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 단축키 해제 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 단축키 해제 실패: ' + eL) }
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick 단축키 해제 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
