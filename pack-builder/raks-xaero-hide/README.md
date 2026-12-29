# raks_xaero_hide — Xaero 관전·투명 플레이어 숨김 (NeoForge 1.21.1)

Xaero's Minimap / Xaero's World Map 이 관전(`Player#isSpectator()`) 또는 투명(`Entity#isInvisible()`)
상태의 플레이어를 전혀 거르지 않고 얼굴 아이콘·위치를 그리는 문제를 Mixin 으로 막는 경량 모드.
빌드 산출물은 `pack/mods/raks-xaero-hide-1.2.1.jar`.

> **v1.2.1 변경 (2026-12-29)** — ★ 전 믹신이 게임에서 **아무것도 하지 않던 버그 수정**.
> 컴파일용 스텁 `stubs/.../org/spongepowered/asm/mixin/Mixin.java` 가 `@Retention(RetentionPolicy.RUNTIME)` 이었는데
> 실제 Mixin 런타임의 `@Mixin` 은 `RetentionPolicy.CLASS` 다. 그래서 컴파일된 모든 믹신이
> RuntimeVisibleAnnotations 로만 기록되어, 게임 시작 때 `MixinInfo.readPriority → Annotations.getInvisible` 이
> `The mixin '...' is missing an @Mixin annotation` 을 내고 전부 무시됐다(서버 콘솔에 매 실행 ERROR 로 남음).
> 스텁을 CLASS 로 고쳐 11종 전부 RuntimeInvisibleAnnotations 에 @Mixin 이 들어가게 했다(visible-only 0).
> 그리고 서버 트래커 두 믹신에 `onTick` HEAD 취소를 추가했다 — 기존 `getPlayers()` 필터만으로는
> **관전자 본인의 onTick 이 다른 사람에게 자기 위치를 계속 보내는 구멍**이 남기 때문이다.
>
> **v1.2.0 변경 (2026-12-26)** — `Xaero's Minimap` 복원(유저 머리 아이콘)에 맞춰
> v1.0.0 의 미니맵 믹신 7종을 되살렸다. 월드맵 믹신 4종과 합쳐 총 11종이다.
> (v1.1.0 은 미니맵 제거에 맞춰 월드맵 믹신만 남긴 버전이었다.)

## 막는 경로 (실제 World Map jar 바이트코드 기준 — `xaero_remove_qa/run_qa.py` 가 100% 교차검증)

### 미니맵 플레이어/얼굴 아이콘 + 인게임 3D 머리 아이콘 + 서버 동기화
| 믹신 | 대상 | 동작 |
|---|---|---|
| `MinimapServerTrackerMixin` | `xaero.common.server.radar.tracker.SyncedPlayerTracker#onTick` (HEAD 취소 + 안의 `PlayerList#getPlayers()` 호출) | 미니맵 서버 트래커가 관전/투명 플레이어를 동기화하지 않고, 관전/투명 본인의 `onTick` 은 통째로 취소해 자기 위치를 남에게 보내지 않음 |
| `MinimapClientTrackedManagerMixin` | `xaero.hud.minimap.player.tracker.synced.ClientSyncedTrackedPlayerManager#getPlayers()` | 클라이언트 동기화 목록에서 관전/투명 플레이어 제외 |
| `MinimapPlayerTrackerReaderMixin` | `xaero.hud.minimap.player.tracker.PlayerTrackerMinimapElementReader#isHidden(...)Z` | 미니맵·인게임 3D(IN_WORLD) 얼굴 아이콘 숨김 |
| `MinimapRadarReaderMixin` | `xaero.hud.minimap.radar.render.element.RadarElementReader#isHidden(...)Z` | 엔티티 레이더에서 관전/투명 플레이어 숨김 |
| `MinimapPlayerTrackerWorldMixin` | `PlayerTrackerMinimapElementRenderer#shouldRender(IN_WORLD)` | 본인이 관전/투명이면 인게임 3D 얼굴 전체 미표시 |
| `MinimapOwnArrowMixin` / `MinimapMainEntityDotMixin` | 미니맵 본인 화살표 / 본인 레이더 점 | 본인이 관전/투명이면 본인 표식 미표시 |

### 월드맵 플레이어/얼굴 아이콘 + 서버 동기화
| 믹신 | 대상 | 동작 |
|---|---|---|
| `WorldMapServerTrackerMixin` | `xaero.map.server.radar.tracker.SyncedPlayerTracker#onTick` (HEAD 취소 + 안의 `PlayerList#getPlayers()` 호출) | 월드맵 서버 트래커(`everyone_tracks_everyone` 포함)가 관전/투명 플레이어를 동기화하지 않고, 관전/투명 본인의 `onTick` 은 통째로 취소 — 목록에서 빠진 이전 대상은 기존 로직대로 제거 패킷 발송 |
| `WorldMapClientTrackedManagerMixin` | `xaero.map.radar.tracker.synced.ClientSyncedTrackedPlayerManager#getPlayers()Iterable` | 클라이언트가 들고 있는 동기화 목록에서 관전/투명 플레이어 제외 |
| `WorldMapPlayerTrackerReaderMixin` | `xaero.map.radar.tracker.PlayerTrackerMapElementReader#isHidden(...)Z` | 월드맵 아이콘/플레이어 메뉴에서 관전/투명 플레이어 숨김 |

### 월드맵 본인 화살표
| 믹신 | 대상 | 동작 |
|---|---|---|
| `WorldMapOwnArrowMixin` | `xaero.map.gui.GuiMap#drawArrowOnMap(...)`, `#drawFarArrowOnMap(...)` | 본인이 관전/투명이면 월드맵 본인 화살표(화면 밖 가장자리 화살표 포함) 미표시 |

## 안전성
- `META-INF/neoforge.mods.toml`: `xaerominimap`·`xaeroworldmap` 둘 다 `type="optional"`, `ordering="AFTER"`.
- `RaksXaeroHideMixinPlugin`(`IMixinConfigPlugin`): 해당 Xaero jar 가 없으면 그쪽 믹신을
  통째로 건너뛴다. 그래서 한쪽이 없는 서버/클라이언트에서도 로드된다.
- `mixins`(공용) 목록에는 서버 트래커 2개, `client` 목록에는 클라이언트 렌더/매니저 9개.
- NeoForge 1.21.1 은 Mojang official 이름으로 동작하므로 Mixin 타깃·호출 모두 official 이름 + `remap = false` (refmap 없음).
- 1.21.1 공식 매핑 기준 `Player#isSpectator()`, `Entity#isInvisible()`, `ClientLevel#getPlayerByUUID(UUID)`.

## 소스 구성
```
pack-builder/raks-xaero-hide/
  build.py                 javac + jar 로 pack/mods/raks-xaero-hide-1.2.1.jar 빌드 (Minimap·World Map jar 필요)
  src/raks/xaerohide/      모드 소스(진입점 @Mod · 판정 유틸 · MixinPlugin · minimap/worldmap 믹신)
  resources/               neoforge.mods.toml · raks_xaero_hide.mixins.json
  stubs/                   컴파일 전용 스텁 (Mixin 애노테이션 · Minecraft/NeoForge 공식 이름 일부) — jar 미포함
                           ★ stubs 의 @Mixin 은 반드시 RetentionPolicy.CLASS (실제 Mixin 런타임과 동일)
```

## 빌드 · 검증
```
python3 pack-builder/raks-xaero-hide/build.py      # pack/mods/raks-xaero-hide-1.2.1.jar
KJ_PACK=work/Create_xaero_remove/pack/kubejs python3 audit_qa/run_all.py
REPO_DIR=work/Create_xaero_remove python3 xaero_remove_qa/run_qa.py
python3 pack-builder/build_pack.py pack --version test --dry-run
```
