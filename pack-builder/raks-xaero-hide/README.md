# raks_xaero_hide — Xaero 관전·투명 플레이어 숨김 (NeoForge 1.21.1)

Xaero's Minimap / Xaero's World Map 이 관전(`Player#isSpectator()`) 또는 투명(`Entity#isInvisible()`)
상태의 플레이어를 전혀 거르지 않고 얼굴 아이콘·위치를 그리는 문제를 Mixin 으로 막는 경량 모드.
빌드 산출물은 `pack/mods/raks-xaero-hide-1.0.0.jar`.

## 막는 경로 (실제 Xaero jar 바이트코드 기준 — `xaero_hide_qa/run_qa.py` 가 100% 교차검증)

### 1) 인게임 3D 얼굴 (Tracked Players In World)
| 믹신 | 대상 | 동작 |
|---|---|---|
| `MinimapPlayerTrackerWorldMixin` | `xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementRenderer#shouldRender(MinimapElementRenderLocation)Z` | 본인(`mc.player`)이 관전/투명이면 `IN_WORLD` 패스 렌더를 끔(주변 둘러보면 3D 로 떠 보이는 얼굴 제거) |
| `MinimapPlayerTrackerReaderMixin` | `xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementReader#isHidden(...)Z` | 대상 플레이어가 관전/투명이면 숨김 (미니맵 · 3D · 월드맵 공통) |

### 2) 미니맵·월드맵 플레이어/얼굴 아이콘 + 서버 동기화
| 믹신 | 대상 | 동작 |
|---|---|---|
| `MinimapServerTrackerMixin` | `xaero.common.server.radar.tracker.SyncedPlayerTracker#onTick` 안의 `PlayerList#getPlayers()` 호출 | 서버 트래커(`everyone_tracks_everyone` 포함)가 관전/투명 플레이어를 동기화하지 않음 — 목록에서 빠진 이전 대상은 기존 로직대로 제거 패킷 발송 |
| `WorldMapServerTrackerMixin` | `xaero.map.server.radar.tracker.SyncedPlayerTracker#onTick` 안의 `PlayerList#getPlayers()` 호출 | 월드맵 자체 서버 트래커도 동일 |
| `MinimapClientTrackedManagerMixin` | `xaero.hud.minimap.player.tracker.synced.ClientSyncedTrackedPlayerManager#getPlayers()Iterable` | 클라이언트가 들고 있는 동기화 목록에서 관전/투명 플레이어 제외 |
| `WorldMapClientTrackedManagerMixin` | `xaero.map.radar.tracker.synced.ClientSyncedTrackedPlayerManager#getPlayers()Iterable` | 위와 동일(월드맵) |
| `WorldMapPlayerTrackerReaderMixin` | `xaero.map.radar.tracker.PlayerTrackerMapElementReader#isHidden(...)Z` | 월드맵 아이콘/플레이어 메뉴에서 관전/투명 플레이어 숨김 |
| `MinimapRadarReaderMixin` | `xaero.hud.minimap.radar.render.element.RadarElementReader#isHidden(Entity, RadarRenderContext)Z` | 미니맵 엔티티 레이더에서 관전/투명 플레이어 엔티티 숨김 |

### 3) 본인 화살표/얼굴
| 믹신 | 대상 | 동작 |
|---|---|---|
| `MinimapOwnArrowMixin` | `xaero.common.minimap.render.MinimapRenderer#drawArrow(...)` (private) | 본인이 관전/투명이면 미니맵 본인 화살표 미표시 |
| `MinimapMainEntityDotMixin` | `xaero.common.minimap.render.MinimapFBORenderer#renderMainEntityDot(...)` | 화살표 대신 레이더 점/아이콘 모드일 때도 본인 표식 미표시 |
| `WorldMapOwnArrowMixin` | `xaero.map.gui.GuiMap#drawArrowOnMap(...)`, `#drawFarArrowOnMap(...)` | 본인이 관전/투명이면 월드맵 본인 화살표(화면 밖 가장자리 화살표 포함) 미표시 |

## 안전성
- `META-INF/neoforge.mods.toml`: `xaerominimap` · `xaeroworldmap` 은 `type="optional"`, `ordering="AFTER"`.
- `RaksXaeroHideMixinPlugin`(`IMixinConfigPlugin`): Xaero jar 가 없으면 해당 믹신 패키지(`…mixin.minimap.*` / `…mixin.worldmap.*`)를
  통째로 건너뛴다. 그래서 Xaero 가 없는 서버/클라이언트에서도 로드된다.
- `mixins`(공용) 목록에는 서버 트래커 2개, `client` 목록에는 클라이언트 렌더/매니저 9개.
- NeoForge 1.21.1 은 Mojang official 이름으로 동작하므로 Mixin 타깃·호출 모두 official 이름 + `remap = false` (refmap 없음).
- 1.21.1 공식 매핑 기준 `Player#isSpectator()`, `Entity#isInvisible()`, `ClientLevel#getPlayerByUUID(UUID)`.

## 소스 구성
```
pack-builder/raks-xaero-hide/
  build.py                 javac + jar 로 pack/mods/raks-xaero-hide-1.0.0.jar 빌드
  src/raks/xaerohide/      모드 소스(진입점 @Mod · 판정 유틸 · MixinPlugin · minimap/worldmap 믹신)
  resources/               neoforge.mods.toml · raks_xaero_hide.mixins.json
  stubs/                   컴파일 전용 스텁 (Mixin 애노테이션 · Minecraft/NeoForge 공식 이름 일부) — jar 미포함
```

## 빌드 · 검증
```
python3 pack-builder/raks-xaero-hide/build.py      # pack/mods/raks-xaero-hide-1.0.0.jar
python3 xaero_hide_qa/run_qa.py                    # 바이트코드 교차검증 + Plugin 실행 검증
KJ_PACK=work/Create_xaero_hide/pack/kubejs python3 audit_qa/run_all.py
python3 pack-builder/build_pack.py pack --version test --dry-run
```
