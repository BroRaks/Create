# 영토 보호 (FTB Chunks) — `/청크`

다크 베이지 & 올리브 카드형(2026-12-18 리뉴얼 — 인벤토리 · 우편함 · ESC · 프로필 · 상점 · 출석과 같은 팔레트) 기준
커스텀 영토 보호 화면. 독립 창이라 9탭 사이드바 없이 지도 카드 + 오른쪽 카드 3장(클릭 모드 · 파티 권한 · 영역 관리)으로
구성한다. FTB Chunks 기본 영토 화면 대신 이 창을 쓰고, FTB Chunks 지도 `LargeMapScreen` 과 미니맵은 그대로 둔다.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Chunk_Shared_v1.js` | 채널·LAYOUT·권한 표·`TEX`(구 slate 경로) (startup → **재시작 필요**) |
| `kubejs/server_scripts/Chunk_Server_v1.js` | `/청크` 명령, 지도 데이터 생성(지형색·영토), 점령·해제·포스로드·권한·전체해제 |
| `kubejs/client_scripts/Chunk_Client_v1.js` | 다크 베이지 & 올리브 팔레트 · `chunk_parchment` 텍스처 경로 · 화면 렌더·클릭·툴팁·확인 창, FTB `ChunkScreen` 대체 |
| `kubejs/assets/kubejs/textures/gui/chunk_parchment/` | 텍스처 43장 + `layout.json` (모두 GUI 단위 2배 크기 · 4배 슈퍼샘플) |

생성기: `work/chunk_parchment_art/build.py` (4배 슈퍼샘플링 → 2배 PNG). `LAYOUT` 좌표는 `Chunk_Shared_v1.js` 그대로이고
`chunk_parchment/layout.json` 이 같은 값을 적어 둔다(`chunk_parchment_qa/qa.py` 가 대조). 팔레트와 텍스처 경로는
클라이언트가 정의하므로 `Chunk_Shared_v1.js` 는 바꾸지 않는다 — 새 텍스처는 리소스 리로드(F3+T)면 적용된다.

## 조작

| 입력 | 하는 일 |
|---|---|
| `/청크` | 화면 열기 |
| 클릭 | 점령 / 해제 (내 영토면 해제) |
| Shift+클릭 | 청크 로드 / 로드 해제 |
| Ctrl+클릭 | 여러 칸 선택 → 선택 줄에서 한꺼번에 점령/해제 |
| 휠 | 확대(7×7) / 기본(15×15) / 축소(25×25) — 한 칸이 덮는 청크 수가 바뀐다 |
| 우클릭 끌기 | 지도 이동 |
| R · +/- · ESC | 새로고침 · 확대/축소 · 닫기 |

채팅 명령만으로도 된다: `/청크 점령|해제|로드|로드해제|정보|모두해제`.

## 실제 FTB API (javap 21 로 확인 — `ftb-chunks-neoforge-2101.1.25` · `ftb-teams 2101.1.12` · `ftb-library 2101.1.41`)

- `dev.ftb.mods.ftbchunks.api.FTBChunksAPI.api()` → `API.isManagerLoaded() / getManager()`
- `ClaimedChunkManager`: `getOrCreateData(ServerPlayer)`, `getAllClaimedChunks()`, `getBypassProtection(UUID)`
- `ChunkTeamData`: `getClaimedChunks() / getForceLoadedChunks() / getMaxClaimChunks() / getMaxForceLoadChunks()`,
  `claim(source,pos,checkOnly)`, `unclaim(source,pos,checkOnly)`, `forceLoad(...)`, `unForceLoad(...)`,
  `isTeamMember(UUID)`, `isAlly(UUID)`, `getTeam()`
- `ClaimedChunk`: `getPos()`, `isForceLoaded()`, `getTeamData()`
- `ClaimResult`: `isSuccess()`, `getMessage()` — 실패 사유(쿼터 초과·이미 점령 등)를 그대로 화면에 띄운다
- `dev.ftb.mods.ftblibrary.math.ChunkDimPos(ResourceKey, int, int)`
- 지형색: `Level.getHeight(Heightmap$Types.WORLD_SURFACE, x, z)` + `BlockState.getMapColor(Level, BlockPos).col`

쿼터는 FTB 가 최종 판정한다(우리는 결과 메시지를 그대로 전달). 화면의 `X / MAX` 는
`getClaimedChunks().size()` · `getMaxClaimChunks()` 값이다.

### 서버 청크 한도 자동 적용 — 점령 27 / 청크로드 9

`Chunk_Server_v1.js` 의 `ServerEvents.loaded` 가 서버가 뜰 때 FTB Chunks 설정을 직접 맞춘다.
기존 월드의 `world/serverconfig/ftbchunks-world.snbt` 가 예전 값이어도 **서버 재시작만으로** 적용된다.

- `dev.ftb.mods.ftbchunks.FTBChunksWorldConfig.MAX_CLAIMED_CHUNKS.set(Integer.valueOf(27))`
- `dev.ftb.mods.ftbchunks.FTBChunksWorldConfig.MAX_FORCE_LOADED_CHUNKS.set(Integer.valueOf(9))`
  (`IntValue.set(java.lang.Integer)` — `set(Object)` 브리지와 겹치지 않게 시그니처를 명시)
- `dev.ftb.mods.ftblibrary.config.manager.ConfigManager.getInstance().save('ftbchunks.config.server')`
  — 실제 로드된 파일(`world/serverconfig/ftbchunks-world.snbt` 또는 `config/ftbchunks-world.snbt`)에 저장
- `FTBChunksWorldConfig.onConfigChanged(true)` — 캐시를 비우고 모든 팀 `ChunkTeamDataImpl.updateLimits()` 실행
- 팩 기본값 `pack/config/ftbchunks-world.snbt` 도 `max_claimed_chunks: 27` · `max_force_loaded_chunks: 9` 로 맞춰 둔다
  (나머지 항목 — `party_limit_mode: "sum"` · `hard_team_claim_limit: 512` · `force_load_mode: "never"` 등 — 은 그대로).

## 파티 권한 (실제 프로퍼티)

| 화면 줄 | FTB 프로퍼티 | 값 |
|---|---|---|
| 블록 파괴 · 설치 허용 | `BLOCK_EDIT_MODE` | PRIVATE(파티원만) / ALLIES(동맹까지) / PUBLIC(전체) |
| 상자 · 보관함 접근 | `BLOCK_INTERACT_MODE` | 같음 |
| 엔티티 상호작용 | `ENTITY_INTERACT_MODE` | 같음 |
| 레드스톤 · 장치 작동 | `NONLIVING_ENTITY_ATTACK_MODE` | 같음 |
| 타인 출입 허용 | 위 네 가지를 한꺼번에 | 켜면 넷 다 PUBLIC, 끄면 넷 다 ALLIES |

체크박스는 `PRIVATE` 만 해제로 표시한다(ALLIES·PUBLIC = 체크). 쓰기 때
`BLOCK_EDIT_AND_INTERACT_MODE` 도 둘 중 더 엄격한 값으로 함께 맞춘다.

## 지도 데이터

서버가 화면을 열 때·요청할 때마다 15×15칸을 보낸다.

- `cols` : 칸마다 2×2 표본의 지형색 6자리 HEX (225×4 = 900개) — 높이 밝기와 좌표 잡음을 섞어 지도 결을 준다
- `claims` : 225자, `0` = 미점령, 그 밖의 문자는 `teams` 목록의 index(36진)
- `force` : 225자, `1` = 포스 로드
- `teams`/`rels` : 팀 이름과 관계(1 내 영토 · 2 동맹 · 3 타인)
- `claimed/maxClaim/forceCount/maxForce/bypass/party/perms`

축소 단계에서 한 칸에 여러 청크가 들어오면 **내 영토 > 동맹 > 타인** 순으로 하나만 그린다.

## FTB 기본 화면 연결

`ScreenEvent$Opening` 에서 `dev.ftb.mods.ftbchunks.client.gui.ChunkScreen` 만 골라 취소하고
다음 틱에 이 창을 연다. 클래스 로드에 실패하면 **가드를 등록하지 않고** FTB 기본 화면을 그대로 쓴다
(영토 화면이 아예 사라지는 일이 없게).

## QA

```
python3 chunk_parchment_qa/qa.py                              # 구문·텍스처 43키·blit 키·layout·기능 64항목 ALL PASS
python3 chunk_parchment_qa/preview.py                         # downloads/Chunk_우편함톤_미리보기.png (+호버·확인창·선택)
KJ_PACK=work/Create_chunk_parchment/pack/kubejs python3 audit_qa/run_all.py   # 9/9 ALL PASS
```

`chunk_qa` 하네스를 그대로 쓴다 — 목 위에서 **서버가 만든 진짜 패킷을 클라이언트가 받아** 그리는 것까지 확인한다
(점령·해제·포스로드·쿼터 초과·권한 저장·전체 해제·클릭/Shift/Ctrl·확인 창·툴팁).

## 인게임 확인

1. 게임 **재시작** (startup 파일이 바뀌었다)
2. `/청크` → 화면이 뜨고 청크를 클릭해 점령되는지
3. `C`(FTB 영토 화면 키) → 우리 창으로 열리는지, `M`(지도)·미니맵은 그대로인지
4. 권한 체크박스 → FTB 기본 화면(`ChunkScreen`이 아닌 팀 설정)에서도 같은 값인지
