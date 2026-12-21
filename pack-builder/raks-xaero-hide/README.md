# raks_xaero_hide — Xaero 관전·투명 플레이어 숨김 (NeoForge 1.21.1)

Xaero's World Map 이 관전(`Player#isSpectator()`) 또는 투명(`Entity#isInvisible()`)
상태의 플레이어를 전혀 거르지 않고 얼굴 아이콘·위치를 그리는 문제를 Mixin 으로 막는 경량 모드.
빌드 산출물은 `pack/mods/raks-xaero-hide-1.1.0.jar`.

> **v1.1.0 변경 (2026-12-22)** — 모드팩에서 `Xaero's Minimap` 을 제거하면서 미니맵 믹신 7종과
> 미니맵 jar 의존·분기를 전부 걷어 내고 **Xaero's World Map 대상 믹신 4종만** 남겼다.
> (v1.0.0 의 미니맵 믹신은 MixinPlugin 이 건너뛰긴 했지만, 소스·빌드가 사라진 미니맵 jar 를
>  계속 요구해 잔여 참조가 됐기 때문이다.)

## 막는 경로 (실제 World Map jar 바이트코드 기준 — `xaero_remove_qa/run_qa.py` 가 100% 교차검증)

### 월드맵 플레이어/얼굴 아이콘 + 서버 동기화
| 믹신 | 대상 | 동작 |
|---|---|---|
| `WorldMapServerTrackerMixin` | `xaero.map.server.radar.tracker.SyncedPlayerTracker#onTick` 안의 `PlayerList#getPlayers()` 호출 | 월드맵 서버 트래커(`everyone_tracks_everyone` 포함)가 관전/투명 플레이어를 동기화하지 않음 — 목록에서 빠진 이전 대상은 기존 로직대로 제거 패킷 발송 |
| `WorldMapClientTrackedManagerMixin` | `xaero.map.radar.tracker.synced.ClientSyncedTrackedPlayerManager#getPlayers()Iterable` | 클라이언트가 들고 있는 동기화 목록에서 관전/투명 플레이어 제외 |
| `WorldMapPlayerTrackerReaderMixin` | `xaero.map.radar.tracker.PlayerTrackerMapElementReader#isHidden(...)Z` | 월드맵 아이콘/플레이어 메뉴에서 관전/투명 플레이어 숨김 |

### 월드맵 본인 화살표
| 믹신 | 대상 | 동작 |
|---|---|---|
| `WorldMapOwnArrowMixin` | `xaero.map.gui.GuiMap#drawArrowOnMap(...)`, `#drawFarArrowOnMap(...)` | 본인이 관전/투명이면 월드맵 본인 화살표(화면 밖 가장자리 화살표 포함) 미표시 |

## 안전성
- `META-INF/neoforge.mods.toml`: `xaeroworldmap` 은 `type="optional"`, `ordering="AFTER"`.
- `RaksXaeroHideMixinPlugin`(`IMixinConfigPlugin`): Xaero World Map jar 가 없으면 `…mixin.worldmap.*` 믹신을
  통째로 건너뛴다. 그래서 월드맵이 없는 서버/클라이언트에서도 로드된다.
- `mixins`(공용) 목록에는 서버 트래커 1개, `client` 목록에는 클라이언트 렌더/매니저 3개.
- NeoForge 1.21.1 은 Mojang official 이름으로 동작하므로 Mixin 타깃·호출 모두 official 이름 + `remap = false` (refmap 없음).
- 1.21.1 공식 매핑 기준 `Player#isSpectator()`, `Entity#isInvisible()`, `ClientLevel#getPlayerByUUID(UUID)`.

## 소스 구성
```
pack-builder/raks-xaero-hide/
  build.py                 javac + jar 로 pack/mods/raks-xaero-hide-1.1.0.jar 빌드 (World Map jar 만 필요)
  src/raks/xaerohide/      모드 소스(진입점 @Mod · 판정 유틸 · MixinPlugin · worldmap 믹신)
  resources/               neoforge.mods.toml · raks_xaero_hide.mixins.json
  stubs/                   컴파일 전용 스텁 (Mixin 애노테이션 · Minecraft/NeoForge 공식 이름 일부) — jar 미포함
```

## 빌드 · 검증
```
python3 pack-builder/raks-xaero-hide/build.py      # pack/mods/raks-xaero-hide-1.1.0.jar
KJ_PACK=work/Create_xaero_remove/pack/kubejs python3 audit_qa/run_all.py
REPO_DIR=work/Create_xaero_remove python3 xaero_remove_qa/run_qa.py
python3 pack-builder/build_pack.py pack --version test --dry-run
```
