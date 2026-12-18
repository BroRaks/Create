# 서버 설정 자동 적용 (청크 한도 · 텔포비석 경험치)

서버가 뜰 때(`ServerEvents.loaded` — KubeJS 는 NeoForge `ServerStartingEvent` 에서 실행) 기존 월드 설정 파일이 예전 값이어도 바로 맞춘다.
FTB Library 의 서버 설정 로드는 Architectury `LifecycleEvent.SERVER_BEFORE_START` 에서 끝나므로 그 뒤에 실행된다.

## 1. FTB Chunks — 점령 27 / 청크로드 9

- 코드: `pack/kubejs/server_scripts/Chunk_Server_v1.js` (`applyFtbChunkLimits`)
- 팩 기본값: `pack/config/ftbchunks-world.snbt` → `claiming.max_claimed_chunks: 27`, `force_loading.max_force_loaded_chunks: 9`
- 실제 호출 (ftb-chunks 2101.1.25 · ftb-library 2101.1.41 `javap` 확인)
  - `dev.ftb.mods.ftbchunks.FTBChunksWorldConfig.MAX_CLAIMED_CHUNKS` — `dev.ftb.mods.ftblibrary.snbt.config.IntValue`
  - `MAX_FORCE_LOADED_CHUNKS` — 같은 `IntValue`
  - `IntValue.set(java.lang.Integer)` (합성 브리지 `set(Object)` 와 겹치지 않게 `Integer.valueOf(27)` + 시그니처 명시)
  - `dev.ftb.mods.ftblibrary.config.manager.ConfigManager.getInstance().save('ftbchunks.config.server')`
    — `registerServerConfig(CONFIG, "ftbchunks.config.server", true, onConfigChanged)` 로 추적된 실제 로드 경로에 저장
  - `FTBChunksWorldConfig.onConfigChanged(true)` — `DimensionFilter.clearMatcherCaches()` 후 모든 팀
    `ClaimedChunkManagerImpl.getOrCreateData(team).updateLimits()` 실행.
    (`ChunkTeamDataImpl.maxClaimChunks/maxForceLoadChunks` 는 필드 캐시라서 이 호출 없이는 기존 팀에 늦게 반영된다.)
- 해제·점령 한도는 FTB 가 최종 판정한다. 값이 같으면 파일을 다시 저장하지 않는다.

## 2. 텔포비석(Waystones) — 경험치 소모 OFF

- 팩 기본값: `pack/config/waystones-common.toml` → `[teleports]` `enableCosts = false`
  (Balm: `@Config("waystones")` = `waystones:common` = NeoForge COMMON → `waystones-common.toml`, 키는 필드명 `enableCosts`)
- 안전장치 코드: `pack/kubejs/server_scripts/WaystoneConfig_Server_v1.js` (`applyWaystoneCostsOff`)
  — 서버에 예전 `waystones-common.toml` 이 덮어써지지 않고 남아 있어도 `ServerEvents.loaded` 에서 false 로 맞추고 저장한다.
  - `net.blay09.mods.balm.api.Balm.getConfig()` → `BalmConfig`
  - `BalmConfig.getSchema(WaystonesConfigData.class)` → `BalmConfigSchema`
  - `BalmConfigSchema.findProperty('teleports', 'enableCosts')` → `ConfiguredProperty`
  - `BalmConfig.getLocalConfig(schema)` → `MutableLoadedConfig`
  - `MutableLoadedConfig.setRaw(prop, Boolean.FALSE)` → NeoForge `ConfigValue.set`
  - `BalmConfig.saveLocalConfig(schema, local)` → `ModConfigSpec.save()` + active 반영 (이후 `WaystonesConfig.getActive()` 가 새 값을 읽음)
- `enableCosts` 는 `@Synced` 라 접속 클라이언트에도 서버 값이 내려간다. 이미 false 면 저장하지 않는다.
