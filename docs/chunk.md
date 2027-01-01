# 영토 보호 (FTB Chunks) — `/청크`

**CG «모노 다크 글래스»**(2027-01-01 · 15번 UI 통일 리뉴얼) 기준 커스텀 영토 보호 화면 — 반투명 옵시디언 유리 ·
1px 하이라이트 보더 · 스카이(점령/해제 · 내 영토) · 골드(포스 로드) · 에메랄드(동맹 영토 · 보호 활성) · 로즈(타인 영토) · 레드(전체 해제).
독립 창이라 9탭 사이드바 없이 지도 카드 + 오른쪽 카드 3장(클릭 모드 · 파티 권한 · 영역 관리)으로 구성한다.

- **`T` 키 → FTB Chunks 기본 청크 점유 화면(`ChunkScreen`)** 을 바로 연다 (2026-12-20 전환 — 형락님 확정).
  `ChunkScreen` 은 private 생성자 + FTB Library `Panel` 구조라 우리 창 안에 임베드할 수 없어, T 는 FTB 기본 화면을 그대로 띄운다.
- **`/청크` → 이 커스텀 영토 보호 화면** (보조 수단). FTB Chunks 지도 `LargeMapScreen` 은 그대로 둔다
  (FTB 미니맵은 2026-12-22 Xaero's Minimap 제거에 맞춰 `config/ftbchunks-client.snbt` 에서 끔).

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Chunk_Shared_v1.js` | 채널·LAYOUT·권한 표·`TEX`(구 slate 경로) (startup → **재시작 필요**) |
| `kubejs/server_scripts/Chunk_Server_v1.js` | `/청크` 명령, 지도 데이터 생성(지형색·영토), 점령·해제·포스로드·권한·전체해제, FTB 한도 18/6 적용(서버 시작·접속 시) |
| `kubejs/client_scripts/Chunk_Client_v1.js` | **CG «모노 다크 글래스»** 팔레트 · `chunk_glass` 텍스처 경로 · `rawBlit` 블렌드 가드 · 화면 렌더·클릭·툴팁·확인 창, `T` 키 → FTB `ChunkScreen.openChunkScreen()` (ScreenEvent$Opening 가드 없음) |
| `kubejs/assets/kubejs/textures/gui/chunk_glass/` | **신규 텍스처 24장 + `CREDITS.txt`** — 9-slice 19장(win9 · shadow9 · panel · modalBg · tipBg · chip · btnOff/btnHover · btnSky/btnSkyHov · btnGold/btnGoldHov · btnDanger/btnDangerHov · barTrack/barSky/barGold · ring · fillTint) + `glow` · `dot` · `hatch` + Phosphor 아이콘 13칸 아틀라스(`icons.png` 832×64) + 방향 화살표 8칸 아틀라스(`arrows.png` 256×32) · 8-bit RGBA · rgb<4 0픽셀 |
| `kubejs/assets/kubejs/textures/gui/chunk_parchment/` | 옛 양피지 텍스처 43장 — **이번 작업에서 무변경**, 삭제는 `19번`(미사용 텍스처 정리)에서 일괄 |

생성기: `work/chunk_glass_art/build_textures.py` (논리 px ×2 · 3배 슈퍼샘플 → PNG · 아이콘은 Phosphor MIT SVG).
`LAYOUT` 좌표는 `Chunk_Shared_v1.js` 그대로이고 화면은 그 좌표만 쓴다. 팔레트와 텍스처 경로는 클라이언트가 정의하므로
`Chunk_Shared_v1.js` 는 바꾸지 않는다 — 새 텍스처는 리소스 리로드(F3+T)면 적용된다.

## 조작

| 입력 | 하는 일 |
|---|---|
| `T` | FTB Chunks 기본 청크 점유 화면(`ChunkScreen`) 바로 열기 — FTB `key.ftbchunks.claim_manager` = T + 클라이언트가 GLFW T 를 직접 감지해 `ChunkScreen.openChunkScreen()` 호출 (Caps Lock·Num Lock 으로 FTB 키가 씹혀도 열림) |
| `/청크` | 커스텀 영토 보호 화면 열기 (보조 수단) |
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

`Chunk_Server_v1.js` 의 `applyFtbChunkLimits` 가 **서버 시작(`ServerEvents.loaded`)과 플레이어 접속(`PlayerEvents.loggedIn`)** 때
FTB Chunks 설정을 직접 맞춘다. 기존 월드의 `world/serverconfig/ftbchunks-world.snbt` 가 예전 값이어도 **서버 재시작 또는 접속만으로** 적용된다.
접속 시에는 `onConfigChanged(true)` 로 기존 팀 전체를 갱신한 뒤, 접속한 플레이어의 `ChunkTeamData` 에 `updateLimits()` 도 직접 부른다.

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
값을 바꿀 때마다 `team.setProperty(prop, mode)` 뒤에 `team.syncOnePropertyToTeam(prop, mode)` 를 함께 호출해
접속 중인 파티원·본인 클라이언트 화면에도 바로 반영한다(`setProperty` 는 서버 값만 바꾸고 클라 동기화 패킷을 보내지 않는다).

## 지도 데이터

서버가 화면을 열 때·요청할 때마다 15×15칸을 보낸다.

- `cols` : 칸마다 2×2 표본의 지형색 6자리 HEX (225×4 = 900개) — 높이 밝기와 좌표 잡음을 섞어 지도 결을 준다
- `claims` : 225자, `0` = 미점령, 그 밖의 문자는 `teams` 목록의 index(36진)
- `force` : 225자, `1` = 포스 로드
- `teams`/`rels` : 팀 이름과 관계(1 내 영토 · 2 동맹 · 3 타인)
- `claimed/maxClaim/forceCount/maxForce/bypass/party/perms`

축소 단계에서 한 칸에 여러 청크가 들어오면 **내 영토 > 동맹 > 타인** 순으로 하나만 그린다.

## FTB 기본 화면 연결 (2026-12-20 전환)

- **기존 `ScreenEvent$Opening` 가드 제거** — FTB `ChunkScreen`(`ScreenWrapper`) 열기를 가로채 취소하던 코드를 지워 FTB 기본 점유 화면이 정상적으로 뜬다.
- **T 키 경로 2중** — ① FTB `key.ftbchunks.claim_manager = T`(`pack/options.txt` + `FtbMapKeyFix_Client_v1.js` 가 기존 유저도 T 로 교정, 옛 `key.ftbchunks.map` 은 해제) → FTB 가 `ChunkScreen.openChunkScreen()` 호출.
  ② `Chunk_Client_v1.js` 가 `InputEvent$Key`(GLFW T) + tick 폴링으로 T 를 직접 감지해 `ChunkScreen.openChunkScreen()`(public static, 인자 없음) 호출 —
  FTB `doesKeybindMatch` 가 `modifiers == 0` 만 허용해 Caps Lock·Num Lock 켜진 상태에서 씹히는 문제를 우회한다. 화면(채팅·인벤토리 등)이 열려 있거나 F3 조합일 때는 무시한다.
- `ChunkScreen.openChunkScreen()` 은 `MapDimension.getCurrent()` 가 있으면 `ScreenWrapper` 를 `mc.setScreen` 으로 바로 열고(가운데 팝업 창), 없으면 경고만 남긴다.
- FTB `ChunkScreen` 클래스를 못 찾을 때만 T 가 우리 `/청크` 커스텀 창으로 대체한다.
- `/청크` 명령(서버 `chunk:open` 패킷)으로 여는 우리 커스텀 창은 보조 수단으로 그대로 남는다.

## QA

```
KJ_PACK=work/Create_chunk_glass/pack/kubejs python3 chunk_glass_qa/qa.py        # 675 checks ALL PASS
KJ_PACK=work/Create_chunk_glass/pack/kubejs python3 chunk_glass_qa/preview.py   # downloads/chunk_glass_preview.png (4컷)
KJ_PACK=work/Create_chunk_glass/pack/kubejs python3 audit_qa/run_all.py         # 9/9 ALL PASS
```

- `chunk_glass_qa/qa.py` — 텍스처 24장 + CREDITS 규격(크기 == TEXDEF · RGBA · 검정 0 · rgb<4 0 · corner = 한 변/4) ·
  아이콘 13칸 == build ICONS == `ICON_IDX` · 화살표 8칸 / 정적(esprima · Rhino 규칙 · `g.blit` 은 `rawBlit` 안 1곳뿐 ·
  블렌드 가드 토큰 · 옛 양피지 잔존 0 · 동작 보존 토큰 · **변경 파일 = `Chunk_Client_v1.js` · `chunk_glass/` · `docs/` 뿐**) /
  기능 회귀 81항목(`chunk_qa/test_chunk.js` 사본 — 서버가 만든 진짜 패킷을 클라가 받아 그리는 것까지: 점령·해제·포스로드·
  쿼터 초과·권한 저장·전체 해제·클릭/Shift/Ctrl·확인 창·툴팁·T 키) / 클라 QuickJS 303 assert(유리 판·틴트·셰이더 색 복원·
  툴팁·모드·다중 선택·권한·확인/도움말/설정 창·토스트·FTB 없음) / **8해상도(427×240 … 1920×1080) × 8상태 = 64렌더 겹침 0 ·
  화면 밖 0 · `chunk_glass/` 외 텍스처 0 · 셰이더 색 복원** / 실제 op 렌더 rgb<4 0픽셀.

## 인게임 확인

1. 게임 **재시작** (startup 파일은 그대로 — 클라이언트/서버 스크립트만 바뀜)
2. `T` → FTB Chunks 기본 청크 점유 화면(가운데 팝업 창)이 뜨는지 · `점유됨 / 강제 로딩됨 27 / 9` 로 나오는지
3. `/청크` → 우리 커스텀 영토 보호 화면이 뜨고 청크를 클릭해 점령되는지, `M`(지도)은 그대로인지
4. 권한 체크박스 → FTB 기본 화면(팀 설정)에서도 같은 값인지, 접속 중인 파티원 화면에 바로 반영되는지

## 🔄 영토 보호 화면 — CG «모노 다크 글래스» (2027-01-01 · 15번 UI 통일)

`Chunk_Client_v1.js` 의 커스텀 영토 보호 화면(`/청크`)을 옛 다크 베이지 & 올리브 카드형에서 **RS-A · PF-C · AT-B v2 · EG 와 같은
모노 다크 글래스**로 리뉴얼했습니다. **기능·패킷·동작은 100% 그대로**이고 `Chunk_Server_v1.js` · `Chunk_Shared_v1.js` ·
`PATCH_NOTES.txt` 는 한 줄도 바꾸지 않았습니다 (main only · 릴리즈 태그 무변경).

| 경로 | 내용 |
|---|---|
| `pack/kubejs/client_scripts/Chunk_Client_v1.js` | CG «모노 다크 글래스» 껍데기 · 텍스처 `chunk_glass/` · `rawBlit` 블렌드 가드 (기능·프로토콜 그대로) |
| `pack/kubejs/assets/kubejs/textures/gui/chunk_glass/` | 신규 PNG **24장 + `CREDITS.txt`** (9-slice 19장 + glow · dot · hatch · icons 13칸 · arrows 8칸) |
| `chunk_glass_art/build_textures.py` | 텍스처 생성기(작업 폴더 · 레포 밖) |
| `chunk_glass_qa/qa.py` · `preview.py` | 전수 QA · 실제 op 렌더 프리뷰(작업 폴더) |

### 바뀐 것 (화면만)

- **설계 캔버스·좌표·클릭 영역은 그대로** — 456×262 · `LAYOUT` 의 모든 수치(지도 15×15 · 오른쪽 카드 3장 · 12px 도구 단추 ·
  모달 240×96)를 손대지 않았다. 화면이 작으면 통째로 `k` 배율 + 가운데 정렬.
- **팔레트** — 반투명 옵시디언 유리(~#0E0F12 · 창 89% / 판 84%) + 1px 흰 하이라이트 보더 + 안쪽 헤어라인 · 글자 WHITE/MUTED/FAINT ·
  **스카이 #7CC8FF = 점령·해제 / 내 영토** · **골드 #F0C878 = 포스 로드** · **에메랄드 #34D399 = 동맹 영토 · 보호 활성** ·
  **로즈 = 타인 영토** · **레드 = 전체 해제 / 오류**. 옛 올리브·양피지 톤은 전부 제거.
- **헤더** — 유리 타일 + 스카이 글로우 지도 글리프 배지 · `영토 보호` + 0.85배 캡션 `(FTB Chunks)`(오른쪽 막대 라벨과 안 부딪히게 축소) ·
  글래스 알약 칩 3개(서버 · 파티 · 보호 — 점 = 상태 색) · **칸 눈금을 걷어낸 깔끔한 유리 막대 2개**(점령 = 스카이 · 포스 로드 = 골드) ·
  유리 타일 단추 3개(설정 · 도움말 · 닫기 — 닫기는 호버 시 레드 유리).
- **지도 카드** — 유리 판(`panel`) 위 15×15 지도 · 지형 위에 **다크 글래스 글레이즈** 한 겹(옛 양피지 웜그레이즈 자리) ·
  흰 11% 헤어라인 격자 · 1px 링 테두리 · 외곽선 대신 유리 링 테두리.
  칸 표시는 **글로우 + 어두운 눌림 + 유리 틴트 + 45° 빗금 + 1px 링 + Phosphor 글리프** —
  내 영토 = 스카이 + 지도 핀 · 동맹 = 에메랄드 + 깃발 · 타인 = 로즈 + 사람 · 포스 로드 = 골드 + 닻.
  플레이어 = 어두운 유리 타일 + 스카이 링 + 흰 방향 화살표(8방향 아틀라스 · `round((yaw+180)/45)`).
  선택 = 스카이 틴트 + 스카이 링 · 호버 = 흰 링.
- **도구 4개** — 어두운 유리 타일 + Phosphor 글리프(+, −, 새로고침, 내 위치) · 호버 = 밝은 유리 + 스카이 글로우.
- **클릭 모드** — 활성 = 스카이/골드 알약(어두운 잉크 글자 · 윗면 하이라이트 · 라디오 점) · 비활성 = 어두운 유리(스카이 핀 / 골드 닻 글리프) ·
  호버 = 밝은 보더, 활성 호버는 글로우. 다중 선택 줄 = `선택 N칸` + `[점령]`(스카이) `[해제]`(골드) `[취소]`(중립 유리), 없으면 안내 칩.
- **파티 권한** — 9px 스카이 유리 체크박스 + 잉크 체크 글리프(on) / 흐린 유리(off) · 줄 호버 = 흰 8% 띠 · 줄 구분선 흰 6% ·
  값 태그 색(전체 공개 스카이 · 동맹까지 MUTED · 파티원만 FAINT · 타인 허용 골드).
- **영역 관리** — `[모든 청크 점령 해제]` · `[청크 로드 해제]` 는 **레드 유리(위험)** — 호버 시 진해짐. 단추 폭보다 긴 글자는 살짝 줄여 가운데.
- **툴팁** — 짙은 유리(`tipBg` 97%) · 1px 보더 · z=400 층 · 청크 좌표/관계(색)/포스 로드/조작 안내.
- **확인 창·도움말·설정** — 짙은 유리(`modalBg` 96.5%) + 화면 전체 스크림(z=600) · 확인 창 `[취소]` 중립 / `[해제]` 레드 ·
  도움말 5줄 · 설정 체크박스 2개(격자선 · 영토 빗금).
- **토스트** — 하단 가운데 알약 칩 + 점(성공 스카이 / 실패 레드) · 4.2초.

### 비주얼 안전

- 모든 `blit` 은 `rawBlit` 하나만 거칩니다 — `RenderSystem.enableBlend()` + `defaultBlendFunc()` + `setShaderColor(1,1,1,1)`
  → (틴트) → `g.blit(...)` → `finally` 에서 이전 셰이더 색 복원. FTB 동적 지형 텍스처 blit 도 같은 문을 지난다.
- 텍스처 24장 전부 **8-bit RGBA · 완전 검정 0픽셀 · rgb<4 0픽셀** · 9-slice 한 변 = 4×corner px(논리 2배 밀도).
- 텍스처가 없거나 `blit` 이 실패하면 그 조각만 `fill` 그리기로 폴백합니다.
- 옛 `chunk_parchment/` 폴더는 남아 있습니다 — 삭제는 `19번`(미사용 텍스처 정리)에서 일괄 처리합니다.

### 검증 (2027-01-01)

- `KJ_PACK=work/Create_chunk_glass/pack/kubejs python3 chunk_glass_qa/qa.py` → **675 checks ALL PASS**
  - 텍스처 24장 + CREDITS 규격 · 아이콘 13칸 == build ICONS == `ICON_IDX` · 화살표 8칸
  - 정적: esprima · Rhino 규칙 · `g.blit` 은 `rawBlit` 안 1곳뿐 · 블렌드 가드 토큰 · 옛 양피지 잔존 0 · LAYOUT 사용 ·
    **변경 파일 = `Chunk_Client_v1.js` · `chunk_glass/` · `docs/` 뿐** (`Chunk_Server_v1.js`·`Chunk_Shared_v1.js`·`PATCH_NOTES.txt` 무변경 ·
    `Ranking_*`·`Exchange_*`·`Mail_*`·`Trade_*`·`Party_*`·`VoiceGroup_*`·`InvSee_*`·`Attendance_*` 무변경)
  - 기능 회귀 81/81 (서버 패킷 → 클라 렌더·클릭) · 클라 QuickJS 303 assert · **64렌더(8해상도 × 8상태) 겹침 0 · 화면 밖 0 · 콘솔 오류 0**
- 렌더: 실제 op 재구성 2상태 rgb<4 **0픽셀**
- `KJ_PACK=… python3 chunk_glass_qa/preview.py` → `/workspace/downloads/chunk_glass_preview.png` (1920폭 4컷: 기본 · 다중 선택+호버 툴팁 · 확인 창 · 설정 창)
- `KJ_PACK=… python3 audit_qa/run_all.py` → **9/9 ALL PASS**
- **적용**: `Chunk_Client_v1.js` 는 클라이언트(F3+T) + 텍스처 `chunk_glass/` 를 클라이언트에 함께 배포. 서버·startup 변경 없음 → 서버 재시작 불필요.
