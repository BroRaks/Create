// kubejs/server_scripts/WaystoneConfig_Server_v1.js
// 텔포비석(Waystones) 경험치 소모 OFF — 서버 시작 안전장치
//
//   · pack/config/waystones-common.toml 의 [teleports] enableCosts = false 가 팩 기본값이지만
//     서버에 이미 예전 waystones-common.toml 이 남아 있으면 덮어써지지 않는다.
//   · 그래서 서버가 뜰 때(ServerEvents.loaded) Balm 설정 API 로 enableCosts 를 false 로 맞추고 저장한다.
//
// 실제 API (javap 로 waystones 21.1.48 · balm 21.0.68 확인)
//   net.blay09.mods.balm.api.Balm.getConfig()                 → BalmConfig
//   WaystonesConfigData (@Config("waystones") → waystones:common → waystones-common.toml)
//   BalmConfig.getSchema(Class)                                → BalmConfigSchema
//   BalmConfigSchema.findProperty('teleports', 'enableCosts')  → ConfiguredProperty
//   BalmConfig.getLocalConfig(schema)                          → MutableLoadedConfig
//   MutableLoadedConfig.setRaw(prop, Boolean.FALSE)            → NeoForge ConfigValue.set
//   BalmConfig.saveLocalConfig(schema, local)                  → ModConfigSpec.save() (TOML 저장 + active 반영)
(() => {
  var logTag = '[텔포비석] '
  var BalmCls = null
  var WaystonesDataCls = null
  var BoolCls = null
  try { BalmCls = Java.loadClass('net.blay09.mods.balm.api.Balm') } catch (e0) { BalmCls = null }
  try { WaystonesDataCls = Java.loadClass('net.blay09.mods.waystones.config.WaystonesConfigData') } catch (e1) { WaystonesDataCls = null }
  try { BoolCls = Java.loadClass('java.lang.Boolean') } catch (e2) { BoolCls = null }

  function applyWaystoneCostsOff() {
    if (!BalmCls || !WaystonesDataCls) {
      console.error(logTag + 'Waystones/Balm 클래스 없음 — 경험치 소모 OFF 적용 건너뜀')
      return
    }
    try {
      var balm = null
      try { balm = BalmCls.getConfig() } catch (eB0) { balm = null }
      if (!balm) {
        console.error(logTag + 'Balm 설정 API 없음')
        return
      }
      var schema = null
      try { schema = balm.getSchema(WaystonesDataCls) } catch (eG) {
        schema = balm['getSchema(java.lang.Class)'](WaystonesDataCls)
      }
      if (!schema) {
        console.error(logTag + 'waystones 설정 스키마 없음')
        return
      }
      var prop = schema.findProperty('teleports', 'enableCosts')
      if (!prop) {
        console.error(logTag + 'enableCosts 설정 항목 없음')
        return
      }
      var local = balm.getLocalConfig(schema)
      if (!local) {
        console.error(logTag + 'waystones 설정값 없음')
        return
      }
      var curRaw = null
      try { curRaw = local.getRaw(prop) } catch (eR) { curRaw = null }
      var curStr = ''
      try { curStr = String(curRaw) } catch (eS) { curStr = '' }
      if (curStr === 'false') {
        console.info(logTag + '경험치 소모 이미 OFF (enableCosts=false)')
        return
      }
      var off = false
      if (BoolCls) {
        try { off = BoolCls.FALSE } catch (eF) { off = false }
      }
      try {
        local.setRaw(prop, off)
      } catch (eSet) {
        // 오버로드가 겹치면 시그니처를 명시해 다시 시도
        local['setRaw(net.blay09.mods.balm.api.config.schema.ConfiguredProperty, java.lang.Object)'](prop, off)
      }
      try {
        balm.saveLocalConfig(schema, local)
      } catch (eSave) {
        console.error(logTag + 'waystones 설정 저장 실패: ' + eSave)
      }
      var afterStr = '?'
      try { afterStr = String(local.getRaw(prop)) } catch (eA) { afterStr = '?' }
      console.info(logTag + '경험치 소모 OFF 적용: enableCosts ' + curStr + '→' + afterStr)
    } catch (eAll) {
      console.error(logTag + '경험치 소모 OFF 적용 오류: ' + eAll)
    }
  }

  try {
    ServerEvents.loaded(function (event) {
      applyWaystoneCostsOff()
    })
  } catch (eReg) {
    console.error(logTag + 'ServerEvents.loaded 등록 실패: ' + eReg)
  }
})()
