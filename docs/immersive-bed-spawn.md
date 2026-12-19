# 🛏️ Immersive Furniture 침대 스폰 · 부활 수정 — ImmersiveBedSpawn v1

NeoForge 1.21.1 · Immersive Furniture 0.5.0 (`immersive_furniture-neoforge-0.5.0-1.21.1.jar`) 기준.
Immersive Furniture 모드의 침대에서 자면 **스폰 지점이 저장되고**, 죽으면
"충전된 리스폰 정박기가 없거나 가로막혀 있습니다"(`block.minecraft.spawn.not_valid`) 없이
**그 침대 옆(막혀 있으면 침대 위)으로 부활**하게 한다.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/ImmersiveBedSpawn_Server_v1.js` | 부활 좌표 교체 · 침대 스폰 표식 (서버 전용, 클라이언트 파일 없음) |

- 서버에만 있으면 된다. 접속자가 따로 받을 파일은 없다. 구버전 파일은 없다(신규).

## 원인 (jar 바이트코드로 확인)

1. **침대에서 자는 순간 — 모드가 스폰을 저장한다**
   - `BaseFurnitureBlock.startSleeping(...)` 이 서버에서
     `player.startSleepInBed(pos)` 뒤에
     `((ServerPlayer) player).setRespawnPosition(player.level().dimension(), pos, player.getYRot(), true, true)`
     를 호출한다. **forced=true · 안내 메시지=true**.
   - 1.21.1 `ServerPlayer.setRespawnPosition` 은 그 자리에서 블록을 검사하지 않으므로
     리스폰 좌표가 저장되고 바닐라 **"리스폰 지점이 설정되었습니다"**(`block.minecraft.set_spawn`)가 뜬다.
2. **죽어서 부활할 때 — 가구 블록이라 바닐라 검사에 걸린다**
   - `ServerPlayer.findRespawnPositionAndUseSpawnBlock` → `findRespawnAndUseSpawnBlock(... forced=true)` 은
     블록이 `RespawnAnchorBlock` 도 `BedBlock` 도 아니면
     `block.isPossibleToRespawnInThis(state) && blockAbove.isPossibleToRespawnInThis(stateAbove)` 를 요구한다.
   - `Block.isPossibleToRespawnInThis(state)` = `!state.isSolid() && !state.liquid()`.
   - Immersive Furniture 의 모든 가구 블록(`furniture` · `furniture_entity` · `furniture_light` · `furniture_proxy`)은
     `Blocks.baseFurnitureProps()` 에서 `BlockBehaviour.Properties.forceSolidOn()` 으로 등록돼
     `state.isSolid()` 가 항상 true → 검사 실패 → `DimensionTransition.missingRespawnBlock(...)`.
   - `PlayerList.respawn` 이 클라이언트에 `NO_RESPAWN_BLOCK_AVAILABLE` 를 보내고,
     클라이언트가 `block.minecraft.spawn.not_valid` 메시지를 띄우며 월드 스폰으로 보낸다.

## 해결 (NeoForge 21.1.268 실제 API)

- `PlayerList.respawn` 은 전환을 계산한 **뒤**, 새 `ServerPlayer` 를 만들고 패킷을 보내기 **전에**
  NeoForge `PlayerRespawnPositionEvent` 를 발동한다.
- **`PlayerRespawnPositionEvent`** (`NativeEvents.onEvent` → 게임 버스)
  - 원래 전환이 `missingRespawnBlock()` 이고, 플레이어의 저장된 리스폰 좌표가 아직 Immersive Furniture 가구 블록이며,
    주변에 설 자리가 있으면 그 자리로 향하는 정상 `DimensionTransition`(missingRespawnBlock=false)으로 바꿔 끼우고
    `setCopyOriginalSpawnPosition(true)` 로 리스폰 지점을 다음 부활에도 유지한다.
  - 설 자리 찾는 순서: 옆 4칸 → 대각선 4칸 → 두 칸 옆 4칸(큰 가구 침대의 프록시 블록을 피함) → 침대 바로 위(머리 위까지 빈 경우).
    조건: 발·머리 칸이 비어 있고(충돌 상자 없음 · 액체 아님) 발밑에 딛고 설 바닥이 있을 것.
  - **침대가 부서졌을 때**: 모드가 `forced=true` 로 저장했기 때문에 침대 자리가 공기가 되면
    바닐라 forced 분기가 공기를 통과시켜 그 자리로 부활시킨다. 이를 알아보려고
    `PlayerSetSpawnEvent` 때 플레이어 `persistentData`(`immersive_bed_spawn = "dim|x|y|z"`)에 표식을 남기고,
    부활 시 표식은 있는데 그 자리가 더 이상 가구 블록이 아니면
    `DimensionTransition.missingRespawnBlock(overworld, player, post)` 으로 되돌려
    바닐라 침대처럼 **not_valid + 월드 스폰**(리스폰 지점 복사 없음)으로 보낸다.
  - 주변이 모두 막혀 설 자리가 없으면 아무것도 바꾸지 않는다 → 바닐라 not_valid + 월드 스폰.
  - 바닐라 침대 · 리스폰 정박기 · `/spawnpoint` 처럼 표식이 없는 정상 스폰에는 손대지 않는다.
- **`PlayerSetSpawnEvent`** (`NativeEvents.onEvent`)
  - 가구 침대 자리면 표식을 쓰고 로그만 남긴다(이벤트를 취소하지 않는다 — 바닐라가 리스폰 좌표 저장과
    "리스폰 지점이 설정되었습니다" 메시지를 그대로 처리한다).
  - 다른 블록(바닐라 침대 · 정박기 · 공기 등)이거나 스폰을 지우는 호출이면 표식을 지운다.

## 콘솔 로그

```
[ImmersiveBedSpawn] 가구 침대 스폰 저장: immersive_furniture:furniture @ 2, 64, 2 forced=true
[ImmersiveBedSpawn] 가구 침대 리스폰 적용(side): immersive_furniture:furniture @ 2, 64, 2 → 3.5, 64.0, 2.5
[ImmersiveBedSpawn] 가구 침대가 사라져 월드 스폰으로 되돌림: 2, 64, 2
[ImmersiveBedSpawn] 가구 침대 주변에 설 자리가 없어 월드 스폰 유지: ... @ 2, 64, 2
```

## 검증

- `audit_qa/run_all.py` (Rhino 파스 · 재선언 · 스코프 · 린트 · 이벤트/ID/채널 · 로드 스모크) 9/9 ALL PASS.
- `imsbed_qa/run.py` — 1.21.1 바이트코드대로 만든 QuickJS 목으로 81개 검사:
  기본 부활 · 두 번째 부활 · 부서진 침대 · 막힌 침대 · 정상 스폰 무간섭 · 다른 차원 사망 ·
  큰 가구(프록시) 침대 · 위 폴백 · forced=false · 물 회피 · 일반 블록/워크스테이션 무간섭 ·
  표식 지우기 · 부서진 자리 돌 · 정적 팩토리 실패 폴백.
- 실제 KubeJS Rhino 2101.2.7 포크 상호운용 테스트(`work/imsbed_tmp/interop/InteropImsbed.java`) 15검사 통과 —
  `new DimensionTransition`(7인자) · `DimensionTransition.missingRespawnBlock(...)` 정적 팩토리(같은 이름 인스턴스 메서드와 공존) ·
  `Vec3` · `player.server` · `player.persistentData` · `BlockState.getCollisionShape(level, pos)` 호출 확인.
- 인게임 실기 확인은 서버 재시작 후 진행.
