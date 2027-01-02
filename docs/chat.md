# 💬 채팅 — CH-B 「미니멀 보더리스 플랫」(2026-12-30)

> 아래 "v1 · 차콜 슬레이트" 기록은 2026-12-18 이전 히스토리입니다. **현재 화면은 이 CH-B 절이 기준**입니다.

## CH-B 구성 (2026-12-30 · main only · 릴리즈 없음)

형락님이 고른 시안 **CH-B (미니멀 보더리스 플랫)** — 테두리·카드 없이 좌하단 소프트 스크림, 투명도 기본 35%
(슬라이더 0~100% 실시간), 얇은 하단 액센트 탭(시안 블루 `#8FE2FF`), 한 줄 플랫 메시지, 밑줄 입력줄,
입력줄 오른쪽 **웃는 얼굴(스마일) 아이콘 전용 버튼**(`콘` 글씨 없음).

### 파일
| 파일 | 역할 |
|---|---|
| `startup_scripts/Chat_Shared_v1.js` | **신규** — `global.ChatShared`: 칭호 2색 규칙(색2 없음=단색 기본 · 색2 있음=반짝임) · 콘 팩 `PACKS` · 콘 토큰 · 기본 설정값 · 아이콘 셀 번호 · 패킷 이름. 게임 **재시작** 필요 |
| `client_scripts/Chat_Client_v1.js` | **재작성** — 자체 줄 모델 렌더러(바닐라 ChatComponent 미사용) · CH-B 열림 · 슬라이더/핸들 · 우클릭 메뉴(기존 유지) · 콘 팝업 · 닫힘 오버레이 · `HudEdit.register('chat_overlay')` — 열린 채팅창도 같은 dx·dy 로 이동 |
| `server_scripts/Chat_Server_v1.js` | **확장** — `chat:title_defs→chat:title_grades`(`{칭호:"color1|color2"}`), `chat:con_sync→chat:con_owned_res`, `chat:con`(보유 검증 후 토큰 발행 · `tab` = 전체/파티/귓속말), `chat:con_buy`(RaksWallet 차감) · `chat:who_res` 에 `titleColor2` 추가(`grade` 제거) · 칭호 색은 관리자 정의 color1·color2만 |
| `server_scripts/Profile_Server_v18.js` | `profile_titles` **8번째 칸 `color2`**(보조 색 · 선택): 빈 값·없음·예전 등급 문자열(common/rare/legendary/legend/mythic/event)은 `''` 폴백 = 단색 기본 · `profile:add_title/edit_title` `color` + `color2` 저장·검증 · `buildManagePayload` 8번째 칸 = color2 |
| `assets/.../gui/chat_chb/{scrim,panel,icons}.png` | 소프트 스크림 256×256(2027-01-02 전체 영역 페더 스크림으로 교체) · 콘 팝업 9-slice 48×48 · 아이콘 아틀라스 48×48×19칸 (Phosphor MIT, `CREDITS.txt`) |
| `assets/.../gui/chat_con/<pack>/*.png` | 콘 48×48 또는 48×48×N 세로 스프라이트시트. **팩 1종 6종(모두 움직이는 세로 시트)**: `우사기콘` **유료 300,000원** (`usagi_con` · `price: 300000` · `free: false` — 01_arms 29f/15fps · 02_wiggle 50f/30fps · 03_earflap 42f/12fps · 04_walk 50f/30fps · 05_shades 25f/30fps · 06_eat 47f/16fps, 형락님 제공 GIF 6종 · `CREDITS.txt` · 2페이지 4+2). 예전 정적 3팩(달빛 냥냥콘·기본 반응콘·판타지 모험콘)은 2026-12-30 삭제 |
| `assets/.../gui/chat_v1/*` · `chat_slate/*` | 우클릭 메뉴·프로필 카드 전용(기존 그대로) |

모든 새 PNG 는 8-bit RGBA · 크기 1:1 · 완전 검정(RGB 0,0,0 · A=255) 0픽셀 (`chat_chb_work/verify_png.py`).

### 자체 렌더러
- 받은 `Component` 는 전부 `setCanceled(true)` 후 `arch`(최신 0번, 최대 100)에 구조화해 쌓는다. 바닐라 `ChatComponent` 는 비워 둔다(`clearMessages`).
  `{ kind, prefix, speaker:{name,nick,title}, target, parts:[{t:'txt'}|{t:'con'}], sys }` — 이름 노드(`Style.insertion` = ASCII 아이디)의 자식에서 `[칭호] 닉네임` 을 파싱, 실패하면 글자 폴백.
- 스크림 배경은 `RenderGuiEvent$Post`(Z=500 · 깊이 검사 끔 · `flip` 없음). 내용(헤더·탭·메시지·입력줄·팝업)은 `ScreenEvent$Render$Post`.
- 탭 5종(`전체·일반·파티·귓속말·시스템`) · 파티/귓속말 탭 전송 라우팅(`chat:party_msg`/`chat:whisper_msg`) · 메뉴 기본 탭(`MenuCore.cli.chatSetTab`) 유지.
- 우클릭 이름 히트박스는 렌더할 때 계산한 이름 칸 사각형(`openHits`) — 바닐라 `getClickedComponentStyleAt` 의존 제거.
- 휠 스크롤(최신=0), 스크롤바(스크롤 중에만 시안 블루), `↓ 최신` 안내.

### 칭호 색 — 색 1개(단색 기본) / 색 2개(반짝임) (2026-12-30 등급제 폐지)
- 5등급(일반·희귀·전설·신화·이벤트) 고정 팔레트·등급 아이콘은 없앴다. 칭호 색은 관리자 칭호 정의의 **color1·color2**만 쓴다.
- **color2 없음(`''`)** → `color1` **단색 기본** 칭호: 모든 글자가 같은 `color1` 하나 (그라데이션·쉬머 없음).
- **color2 있음**(white/yellow/green/aqua/light_purple/gold/dark_purple/gray/red) → `color1 ↔ color2` **가로 방향 그라데이션** + **1.8초 주기** 흰빛 하이라이트 밴드가 글자 위를 왼→오른쪽으로 스윕(`pos = -0.3 + phase*1.6`, σ=0.16, 흰빛 85%).
- 글자 폭·보간 위치(`t`)는 첫 레이아웃 때 한 번 계산해 `speaker._cells` 에 캐시(`two/base/c2key/font`), 프레임마다는 색 계산만.
- **유저가 고르던 칭호 색(`profile_title_color`)은 읽지 않는다** — `chat:title_grades` 로 `{칭호:"color1|color2"}` 동기화(접속·채팅창 열 때 5초 스로틀). 모르는 값(예전 등급 문자열 포함)은 color2 `''`(단색)로 폴백.
- 표시 순서는 그대로: `[얼굴] → [칭호] → [닉네임] → [본문/콘(48px)]` (등급 아이콘 자리는 없어졌다).
- `/프로필 관리` → 칭호관리 탭: `색1`(기본 색 순환) · `색2`(반짝임 색 순환 · `[없음]` = 단색) · 이름 옆 미리보기 판 · 목록 타일 배지 `기본(단색)` / `반짝임`(두 색 견본). 유저관리 타일은 스타일 띠(단색 한 줄 / 두 색 두 칸) · 툴팁 `스타일: 기본(단색)` / `스타일: 반짝임 (색1 ↔ 색2)` — 등급 배지·등급 색 띠·`등급:` 툴팁은 제거. 유저 화면의 칭호 색 직접 선택은 그대로 없다.

### 투명도 · 크기 · 설정
- 상단 슬림 슬라이더(0~100% · 기본 35%): 스크림 blit 알파 = `opacityOpen/100` (글자·얼굴은 불투명 유지).
- **2027-01-02 수정 — 채팅 텍스트 폭·스크림·입력줄 한 덩어리 + 넘침 차단**: `outerPanelRect(s)`(헤더·탭·메시지·입력줄을 모두 감싸는 바깥 사각형, 아래 = 화면 아래 2px)를 새로 두고 스크림을 정확히 이 사각형(+2px 페더)에만 그린다(예전에는 오른쪽 +8px·화면 아래 끝까지 늘어나 패널 경계가 흐릿했다). 실제 줄바꿈 폭은 `chatWidth(s)` = `msgArea(s).w`(= `p.w - 24`, 텍스트는 `p.x+8` ~ `p.x+p.w-16`) 하나만 쓴다. 메시지 스크롤 클리핑(`enableScissor`)도 패널 안쪽(`p.x+2` ~ `p.x+p.w-4`) 정확히 맞춰 긴 칭호·닉네임·본문이 패널 밖으로 절대 나가지 못한다.
- **2027-01-02 수정 — 명령어 자동완성(`/`) 팝업 분리**: 바닐라 `CommandSuggestions` 팝업은 입력줄(`EditBox`) 바로 위에 검은 상자(한 줄 12px · 최대 10줄)로 떠서 채팅 로그 자리를 덮었고, 그 위에 다시 그려지던 우리 메시지 줄이 자동완성 글자를 가렸다. → 입력이 `/` 로 시작하면 `suggestionBand(s)` 가 입력줄 바로 위에 자동완성 전용 띠를 비워 두고(첫 토큰과 맞는 클라이언트 명령어 수 × 12px + 4px · `ClientPacketListener.getCommands()` 트리에서 셈 · 셀 수 없으면 최대 10줄 · 최대 10줄), 채팅 로그는 그 위(`msgViewH`)에서만 그리고 스크롤·스크롤바·휠도 같은 높이를 쓴다. 자동완성 팝업은 이 띠 안에 깔끔히 서고 채팅 로그와 겹침 0.
- **2027-01-02 수정 — 크기 핸들 위아래 부호**: 핸들이 패널의 오른쪽 위 모서리에 있으므로 아래로 끌면 위 모서리가 내려오며 높이가 줄어야 하는데 `h + dy` 로 계산해 아래로 끌면 오히려 커지고 줄어들지 않았다. → `h - dy` 로 고쳤다(위로 끌면 커짐 · 아래로 끌면 최소 `MIN_H` 80 까지 줄어듦 · 좌우는 `w + dx`, 한계는 `panelBounds(s)` 로 패널과 같은 값).
- **2027-01-02 수정 — 채팅창 열림 동안 바닐라 ChatComponent 비우기**: 이벤트를 거치지 않고 바로 `addMessage` 되는 줄(클라 모드 알림 등)이나 스크립트 재적용 전의 옛 줄이 우리 패널 위에 겹쳐 보이지 않도록 `ScreenEvent$Render$Pre` 에서 채팅 화면일 때 매 프레임 `clearVanilla()`.
- **2027-01-02 수정 — 청소 배너 겹침**: `ItemCleanup_Client_v1.js` — 채팅 화면이 열려 있으면 청소 배너를 아래 가운데(`sh-82`, 채팅 로그와 겹침) 대신 **화면 맨 위 가운데(y=4)** 에 그린다(채팅 패널 위 끝은 최소 y=38 이라 항상 비어 있다). 채팅창이 닫히면 기존 자리 그대로.
- **2027-01-02 수정 — 투명도가 안 보이던 문제**: 예전 `scrim.png` 는 좌하단 모서리만 최대 205 알파이고 나머지 영역이 0~60 이라 35% 기본값에서 패널 평균 알파가 8%(최대 72)에 불과해 슬라이더를 움직여도 배경 변화가 거의 없었다. → `scrim.png` 를 채팅 영역 전체를 덮는 소프트 사각 스크림(가장자리 페더 · 안쪽 200~230 알파, 아래·왼쪽이 약간 더 진함)으로 교체. 패널 평균 유효 알파 = 0% 0 · 35% 28% · 51% 40% · 70% 55% · 100% 79%(안쪽 최대 91%). 텍스처가 없을 때의 `fillRect` 폴백도 최대 235×strength 로 맞췄다.
- **2027-01-02 수정 — 슬라이더 %숫자·핸들 잘림 방지**: `sliderGeom` 이 오른쪽부터 `[투명도] [트랙 64] [XX%] [크기 핸들 10]` 순으로 패널 안쪽(오른쪽 여백 24px)에 고정하고, 좁은 패널에서는 트랙만 줄어든다. `panelRect` 도 아주 작은 GUI(480×270 · 배율 2 = 240×135 등)에서 패널 최소 크기를 화면에 맞춰 화면 밖으로 넘치지 않는다. 480×270~3840×2160 · GUI 배율 1~4 · 765케이스 잘림 0.
- **2027-01-02 수정 — 채팅 얼굴 미표시**: 이름 컴포넌트에 심는 `Style.insertion`(플레이어 아이디)이 서버에서 조용히 빠지고 있었다. KubeJS Rhino 에서 `MutableComponent.withStyle(Style)` 는 오버로드 모호(`ChatFormatting`·`ChatFormatting[]`·`Style`)로 예외를 던지는데 `withMark`/`withInsertion` 의 `catch` 가 이를 삼켜 표식이 하나도 붙지 않았고, 클라이언트는 글자 폴백(`speaker.name = ''`)으로 이름을 그려 `skinOf('')` → 빈 네모가 됐다(우클릭 이름 메뉴도 같은 원인). → `Profile_Server_v18.js`(`withInsertion`) · `Chat_Server_v1.js`·`ProfileNick_Server_v1.js`(`withMark`)가 시그니처를 명시한 `comp['withStyle(net.minecraft.network.chat.Style)'](st)` 를 먼저 쓰고 `setStyle(합친 스타일)` 폴백을 둔다. 클라이언트 `nameFromNode` 는 `Component.getString()`(자기 글자+자식) 전체에서 `[칭호] 닉네임` 을 읽어 루트에 칭호가 있어도 잃지 않는다. `skinOf` 는 `textureUrl()` 이 있는 실제 스킨만 60초 캐시 · 기본 스킨은 3초마다 재조회하고, 접속자 목록에 없거나 스킨을 못 받으면 `DefaultPlayerSkin.getDefaultTexture()`(기본 스티브/알렉스)로 폴백한다.
- 우상단 `frame-corners` 핸들 드래그 = 패널 폭·높이(최소 260×80 · 화면-여백 상한 · **아래로 끌면 줄어듦**), 더블클릭 = 기본 420×230.
- **2027-01-02 수정 — 열린 채팅창 HUD 편집 위치 이동 연동**: HudEdit의 `chat_overlay`(라벨 **`채팅창 (닫힘·열림)`**) 위젯 dx·dy를 **열린 ChatScreen 패널에도 그대로 적용**한다(계산은 `panelRect` 한 곳 · 닫힘 오버레이는 기존처럼 pose translate+scale, 열린 패널은 dx·dy만 — scale은 닫힘 전용, 열린 패널은 자체 크기 핸들로 조절).  
  기본 자리(오프셋 0)에서는 이전과 픽셀 단위 동일. 이동 시 바깥 사각형(입력줄 포함 `h+16`)이 화면 `[2, sw-2] × [2, sh-2]` 안에 남도록 클램프하고, `x·y·w·h` 파생 좌표(`outerPanelRect` 스크림 · `msgArea` 스크롤 clipping `enableScissor` · 탭 줄 · 슬라이더 · 핸들 · 입력줄 `inputGeom` = 패널 아래+4 · `EditBox` `fitInputBox` · 우클릭 메뉴 `place` · 콘 팝업 `conGeom`)가 모두 실제 좌표로 따라 움직인다.  
  · 바닐라 `ChatScreen.render`는 입력줄 배경 띠를 `this.height-14`, `CommandSuggestions`(명령어 자동완성 창)를 `this.height-12` 기준(화면 맨 아래)으로 그리고 자동완성 창 위치는 글자를 칠 때 계산하므로, **채팅 화면이 열려 있는 동안만** `ChatScreen.height`를 `패널 아래 기준선+18`(= 옮긴 입력줄 top+14)로, `width`를 4(전체폭 띠 제거)로 바꿔 둔다 → 옮긴 자리에서도 입력줄 띠·자동완성 창·명령어 안내가 옮긴 입력줄 바로 뒤/위에 그대로 붙는다. 우리 계산은 `chatRealW/H`(실제 화면 크기)를 쓰고, 채팅 닫힘(`ScreenEvent$Closing`)·틱 안전망에서 원래 크기로 복원한다.  
  · HUD 편집 중에는 열린 채팅창이 나올 자리(`outerPanelRect`)를 점선 사각형 + 라벨 `채팅창 열면 이 자리 (T)`로 미리 보여 준다(위젯 드래그 시 닫힘 데모와 같이 움직임).
- **2027-01-02 수정 — 최소 높이 140 → 80**: 헤더(16)+탭(14)+메시지 영역 40px(플레이어 1줄 26 + 시스템 1줄 14)+입력줄 16px가 겹침 없이 들어가는 가장 낮은 높이까지 아래로 줄일 수 있다(핸들 드래그 `h-dy`, 최소 260×80). `/` 입력 중에는 기존처럼 띠 자리만큼 위로 잠시 확장(최소 높이 80 → 194, 아래 기준선 고정 · 저장값 80 그대로)하고 입력을 지우면 80으로 돌아오며, 화면 위쪽에 붙어 자리가 없으면 확장은 그 자리에서 멈춘다(화면 밖으로 나가지 않음).
- 저장: 게임 폴더 루트 **`raks_chat_prefs.json`** (`commons-io FileUtils` · `{ver,opacityOpen,panelW,panelH,tab,pack}`), 슬라이더/핸들 드래그 끝·채팅창 닫을 때 저장, 첫 렌더에 복원.

### 콘(이모티콘)
- 토큰: `\uE100<pack>:<idx>\uE101` (사설 영역 — 서버 `stripCodes` 가 지우지 않음). `ChatShared.parseConTokens()` 로 본문을 글자/콘 조각으로 분리, 48px 인라인.
  - **모르는 팩·번호 토큰(삭제된 옛 콘 코드 포함)은 깨진 사설영역 글자 대신 `[콘]` 글자로 안전 폴백** (`parseConTokens` · `stripConTokens`). 빈칸·검정 사각형 없음.
  - 텍스처가 없으면 `conRl()` → null · `conBlit()` 가 조용히 false (그리기 생략).
- 팩 1종(6종 · 모두 움직이는 세로 시트, 2026-12-30 4종 → 2027-01-01 2종 추가 — 예전 정적 3팩 45종 삭제):

  | 차례 | id | 이름 | 태그 | 가격 | 파일 (프레임 · fps · 루프) |
  |---|---|---|---|---|---|
  | 1 / 1 | `usagi_con` | 우사기콘 | 움직이는 토끼 | **300,000원** (`price: 300000` · `free: false` — `chat:con_buy` 로 RaksWallet 300,000원 차감 성공 시 보유) | `01_arms.png` 29f·15fps·1.93초(팔짱) · `02_wiggle.png` 50f·30fps·1.67초(전신 실룩) · `03_earflap.png` 42f·12fps·3.50초(귀 펄럭) · `04_walk.png` 50f·30fps·1.67초(노란 옷 걷기) · `05_shades.png` 25f·30fps·0.83초(선글라스+금목걸이) · `06_eat.png` 47f·16fps·2.94초(젓가락·그릇 먹방) |

  2026-12-30 형락님 지시 **"좋다 30만원에 판매 ㄱㄱ"** — 우사기콘 1팩 4종을 무료(0원 · `free:true`)에서 유료 판매(300,000원 · `free:false`)로 전환. `free:false` 라 `con_owned` 에 `usagi_con` 이 없는 유저는 `chat:con_owned_res` 에 안 들어가고(빈 목록), `chat:con` 발행은 서버가 막는다.

  2027-01-01 형락님 지시 **"우사기 이모티콘에 추가"** — 보낸 GIF 3개 중 `1000031268`(480×270 · 50프레임)은 `04_walk` 원본과 전 프레임 픽셀 동일(중복)이라 추가하지 않고, 새 2종(`05_shades` · `06_eat`)을 더해 6종이 됐다. 4×1 그리드라 2페이지(4+2)로 넘겨 본다. 가격·`free:false`·`price: 300000` 은 그대로.

  리소스는 형락님이 직접 보내 주신 움직이는 우사기 GIF를 전 프레임 배경 제거(나뭇가지·풀·바닥 선·다른 캐릭터·그림자·음표 등 / 05 노란 패턴 배경·하단 글자 조각 / 06 뒤 거인·팔·냄비·탁자·선 — 우사기+그릇·젓가락만 유지)해 48×48×N 세로 시트로 만든 것. `chat_con/CREDITS.txt`.
- 팩 추가: `Chat_Shared_v1.js` `PACKS` 1줄 + `chat_con/<id>/` 에 48×48(정적) 또는 48×48×N(세로 시트 · `frames`/`fps` · `v = frame*48`).
- **움직이는 콘 재생**: `conBlit(g, pack, idx, x, y, size, frame)` 이 `v = frame*48` · `uw/vh = 48` · 텍스처 높이 `48*frames` 로 세로 셀을 잘라 그린다(`rawBlit` 블렌드 가드 경유). `conFrameOf(ic, t) = floor(t/1000 * fps) % frames` — 열림 본문·닫힘 오버레이·콘 팝업 타일 모두 `nowMs()` 기준으로 같은 박자에 루프 재생. 정적(`frames:1`)은 항상 frame 0.
- 웃는 얼굴 버튼 → `panel.png` 9-slice 팝업: 헤더 `‹ 팩 이름 [태그] … 1 / 2 ›` — 페이지가 2장 이상이면 좌우 화살표를 그리고(비활성 쪽은 흐리게), 1장뿐이면 숨기고 `1 / 1` 만 표시. 4×1 그리드 44px 타일(선택 링 · 보유 ✓ · 미보유 잠금), `팩 구매 300,000원`·`보유 0 / 6` + `[전송]`/`[구매 300,000원]`. 미리보기 타일은 미보유여도 그대로 움직이고, 타일·[전송]을 누르면 전송 대신 `구매 후 전송할 수 있어요 · 300,000원` 안내. 구매 성공(`chat:con_owned_res` 에 `usagi_con` 포함) 뒤에는 `보유 6 / 6` · `[✓ 보유]` · 클릭 즉시 전송. 6종은 1페이지 4칸(`01`~`04`) + 2페이지 2칸(`05`~`06`).
- `[구매 300,000원]` → `chat:con_buy {pack}` → 서버 `global['RaksWallet'].deduct(server, uuid, price)` 성공 시에만 `player.persistentData.con_owned` 추가 후 `chat:con_owned_res`(지금 `PACKS` 에 있는 팩만 내려보냄 — 옛 팩 id 는 걸러짐). `free:true` 팩은 항상 보유 목록에 포함, `free:false`(우사기콘 300,000원)는 구매 기록이 있어야만 포함. 잔액 부족은 차감 없이 `[채팅] 돈이 부족합니다. 필요 300,000원 · 보유 N원` 안내 + `chat:con_owned_res` 재전송(클라 `구매하지 못했습니다` 표시), 이미 보유 시 `이미 보유한 콘 팩입니다` 안내·차감 없음, 0.9초 스로틀. 없는 팩 구매 요청은 무시.

### 콘 타일 호버 미리보기 (2027-01-01)
- 콘 선택 팝업에서 어떤 콘 타일(보유 · 미구매 잠금 포함 · 선택된 타일 포함) 위에 마우스를 올리면 **팝업 바깥에 큰 움직이는 미리보기 카드**가 부드럽게 떠오른다.
  - 카드: `120×138` 다크 글래스(`chat_chb/panel.png` 9조각, 텍스처 없으면 단색 폴백) · 위쪽 `96×96` 실프레임 미리보기(48px 원본을 2배로, `conFrameOf` 로 팝업 타일·본문과 같은 박자 루프) · 아래 `#번호 · 파일이름`(예: `#1 · 01_arms` — `.png` 만 뗌) + 팩 이름(`우사기콘`).
  - **미구매 팩**이면 미리보기 오른쪽 위에 금색 잠금 아이콘 + `미구매` 작은 배지(`13px` 높이). 보유 중이면 이 배지는 없다(미리보기 재생은 동일).
  - 등장: `140ms` 페이드 인(알파 `0.15 → 1`) + `0.94 → 1.0` 살짝 커지기(ease-out cubic, 카드 중심 기준). 타일에서 벗어나거나 팝업을 닫으면(ESC · 바깥 클릭 · 전송 · 채팅창 닫기) **다음 렌더에 즉시 사라진다**. 페이지를 넘기거나 다시 열 때도 호버 상태 리셋.
  - 자리(`conHoverGeom`): 팝업 바깥 빈 쪽 우선순위 **오른쪽 → 왼쪽 → 아래 → 위**(팝업과 간격 8px), 가장 넓은 빈 쪽에 맞춰 카드 전체를 비율 축소(`k = min(1, 빈폭/120, 빈높이/138)`)하고 화면 가장자리 2px 안쪽으로 클램프 — 팝업과 좌우/상하 겹침 0. 1280×720 · 1920×1080 GUI 스케일 1~4(논리 1920×1080 ~ 320×180) 모두 화면 안에 들어간다(640×360 이상은 `k=1` 오른쪽 배치 · 427×240 은 `k≈0.81` 왼쪽 · 320×180 은 `k≈0.36` 오른쪽).
  - 그리기: 카드 전체를 `pose().pushPose()` → `translate(ox, oy)` → `scale(k·ease, …)` 로 그리고 `finally` 에서 `popPose()`. 모든 blit 은 `rawBlit` 경유(카드용으로 `nineBlit` · `chbIcon` · `conBlit` 에 선택 `alphaMul` 인자 추가 — 기존 호출부는 기본 1 그대로).
  - QA 손잡이: `CLI.conHover()` (`{idx, at}`) · `CLI.conHoverGeom(sw, sh, G, idx)` → `{x, y, w, h, k, side, prev, idx}`.
- `[전송]` → `chat:con { pack, idx, tab, target? }` — **지금 보고 있는 탭이 전송 채널**(팝업 아래 안내줄에 `파티에게 전송` · `귓속말 → 닉` 표시):
  - `tab: 'all'` (전체·일반·시스템 탭) → 서버가 보유 검증(0.35초 스로틀) 후 `[칭호] 닉 : <토큰>` 줄을 전체 발행.
  - `tab: 'party'` (파티 탭) → 파티원에게만 `[파티] [칭호] 닉 : <토큰>` 줄(`chat:party` 표식). 파티 미가입·FTB 없음은 기존 `[파티]` 안내.
  - `tab: 'whisper'` (귓속말 탭) → `target`(마지막 귓속말 상대 아이디, 없으면 서버가 기억한 마지막 상대)에게만 `[귓속말]` 줄 — **상대와 본인에게만**, `chat:whisper` 표식. 대상 오프라인·상대 없음 안내. 클라도 귓속말 상대가 없으면 `[전송]` 비활성.
  - 공통 검증: 없는 팩/번호는 무시, 미보유 팩은 `[채팅] 아직 보유하지 않은 콘입니다… (우사기콘 300,000원)` 안내만(발행 0), 모르는 `tab` 값은 전체(`all`)로 취급(권한 상승 없음), `party`+`target` 위조해도 파티 밖으로 안 감. 클라 팝업 표시는 표시용 — 권한은 서버 persistentData 만 신뢰.

### 닫힘(오버레이)
- `RenderGuiEvent$Post` 에서 채팅 화면이 닫혀 있고 `hideGui` 가 아닐 때 그린다. **배경 0** · 얼굴 18px | `[칭호] 닉` 1줄 / 본문 2줄째(콘 48px, 이름 칸 24px 들여쓰기) · 시스템은 종 + 연회색 `#BEC6D4`.
- 최근 최대 6줄 · 6초 유지 후 0.6초 페이드아웃(셰이더 색 알파로 줄 전체를 페이드 — blit 틴트 알파도 같이 곱함).
- `HudEdit.register('chat_overlay', {label:'채팅창 (닫힘·열림)', bounds})` — 기본 좌하단(x=8 · 아래 40 여백 · 폭 300), HUD 편집(F12)에서 이동·배율, `hidden` 존중(닫힘 오버레이만 숨김 — 열린 채팅창은 그대로). **같은 dx·dy 로 열린 채팅창도 이동**(위 2027-01-02 절). 편집 중에는 최신 줄이 없으면 데모 미리보기 + 열린 채팅창 자리 점선.

### 검정 뭉개짐 방지
- 모든 blit 은 `rawBlit()` 하나를 거친다: `blendBegin`(`enableBlend` · `defaultBlendFunc` · `setShaderColor(1,1,1,1)` · 이전 색 기억) → (틴트가 있으면 `setShaderColor`) → `g.blit` (11인자) → `finally blendEnd`(이전 셰이더 색 복원 + `enableBlend` · `defaultBlendFunc`).
- `renderBackground` 중복 호출·불투명 단색 화면 덮기 없음.

### 패킷
| 방향 | 채널 | 데이터 |
|---|---|---|
| C→S | `chat:title_defs` | `{}` |
| S→C | `chat:title_grades` | `{ map: "{\"칭호\":\"color1\|color2\"}" }` (color2 `''` = 단색 기본) |
| C→S | `chat:con_sync` | `{}` |
| S→C | `chat:con_owned_res` | `{ owned: "usagi_con" }` (보유한 팩만 · `free:true` 는 항상 포함 · 지금 `PACKS` 에 있는 팩만 · 미구매 유저는 빈 문자열) |
| C→S | `chat:con` | `{ pack, idx, tab?, target? }` — `tab`: `'all'`·`'party'`·`'whisper'` · `target` 은 whisper 때 마지막 귓속말 상대 아이디 |
| C→S | `chat:con_buy` | `{ pack }` |
| S→C | `chat:who_res` | 기존 + `titleColor2` (`titleColor` = color1 · `grade` 제거) |

기존 `chat:who` · `chat:invite` · `chat:party_msg` · `chat:whisper_msg` · `chat:whisper_peer` 그대로.

### QA
- `python3 audit_qa/run_all.py` (9/9 ALL PASS · `KJ_PACK` 대상)
- `python3 usagi_add_work/qa/run.py` — QuickJS 시뮬레이션: 우사기콘 6종 유료 판매(300,000원) — 미구매 유저 `con_owned_res` 빈 목록 · `chat:con` 차단 안내 · 팝업 `300,000원`·`[구매 300,000원]`·잠금 배지 · 2페이지 넘김(`1 / 2` → `2 / 2`, 05·06 타일) · 잔액 부족 거절 · 정확히 300,000원 차감 · 중복 구매 차단 · 구매 후 `보유 6 / 6`·전체/일반/파티/귓속말 전송 · UV 루프 재생(열림/닫힘) · 옛 콘 ID 안전 폴백(`[콘]`) · 블렌드 가드 위반 0 · PNG 검사(chat_con 6장 + chat_chb 3장: 8-bit RGBA · 48×48×N · 완전 검정 0픽셀)
- `USAGI_REPO=chat_con_hover_work/repo python3 chat_con_hover_work/qa/run.py` — 위 `main`·`server`·`png` + **신규 `hover`(252검사)**: 호버 진입 페이드(0.15→1 · 0.94→1.0) · 6종 대표 프레임 + 02_wiggle 50프레임 전 프레임 UV 루프 · 카드 제목 `#번호 · 이름`·팩 이름 · 미구매 잠금 배지(보유 시 없음) · 타일 벗어남/ESC/바깥 클릭/페이지 넘김 즉시 숨김 · 선택 타일 위 표시 · 7개 화면 크기(1920×1080 ~ 320×180 · GUI 스케일 1~4) 경계 클램프 · 팝업 겹침 0 · 블렌드 가드 위반 0
- `python3 chat_con_hover_work/build_preview.py` → `/workspace/downloads/chat_con_hover_preview.png` (실제 draw op 재합성 — 미구매/보유 호버 카드 + 좁은 화면 클램프)
- `python3 usagi_con_pack_work/build_previews.py` → `/workspace/downloads/usagi_clean_sheet_preview.png` · `/workspace/downloads/usagi_clean_preview.gif` (01~04 원본 ↔ 배경제거 대조 · 움직이는 미리보기)
- `python3 usagi_add_work/build_previews.py` → `/workspace/downloads/usagi_added_sheet_preview.png` · `/workspace/downloads/usagi_added_preview.gif` (추가 05·06 투명 배경 시트 확인 · 실시간 재생 미리보기)
- `KJ_PACK=... python3 title_two_color_work/qa/client_run.py` — /프로필 관리 색1/색2 UI 53/53 PASS (단색 추가·2색 추가·색2 제거→단색·예전 grade 문자열 폴백·유저 색 선택 미부활)
- `python3 title_two_color_work/qa/make_preview.py` → `/workspace/downloads/title_two_color_shimmer_preview.png` (프로필 색1/색2 UI + 채팅 단색 기본 vs 2색 반짝 타임라인)
- `python3 test_chat_chb/build_preview.py` → `/workspace/downloads/chat_chb_applied_preview.png` (실제 draw op 재합성) — 예전 정적 3팩 기준 수치(팩 3종 45종)는 2026-12-30 우사기콘 1팩 4종 전환으로 폐기

---

# (기록) 채팅 — 이름 우클릭 메뉴 · 채팅 탭 (Chat v1 · 차콜 슬레이트 이전)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 채팅창에 두 가지를 더합니다.
① 사람 이름을 **우클릭**하면 그 사람 메뉴(정보 보기 · 파티 초대 · 귓속말 · 우편 보내기 · 거래 신청)가 마우스 옆에 뜹니다.
② 입력줄 위에 **[전체] [파티] [시스템]** 탭이 생겨 보이는 메시지를 골라 볼 수 있습니다.
`kubejs_chat` 같은 자바 모드는 쓰지 않고 KubeJS 만으로 만들었습니다.

## 파일 세트 (v1)

| 파일 | 역할 |
|---|---|
| `kubejs/client_scripts/Chat_Client_v1.js` | 탭 3종 그리기·클릭·필터, 우클릭 팝업·정보 카드·2차 확인, 귓속말(입력창 프리필)·우편 보내기(우편함 쓰기 연동)·거래 신청(명령 실행) |
| `kubejs/server_scripts/Chat_Server_v1.js` | `chat:who` · `chat:invite` · `chat:party_msg`, `/파티` 명령어, FTB Teams 연동 |
| `kubejs/server_scripts/Profile_Server_v18.js` | v17 + 이름에 아이디 삽입 · 줄 분류 표식 (문구·색·툴팁은 v17 그대로) |
| `kubejs/assets/kubejs/textures/gui/chat_v1/panel.png` | 팝업 판 (32×32, 9조각 모서리 8) |
| `kubejs/assets/kubejs/textures/gui/chat_v1/tab_on.png` · `tab_off.png` | 탭·버튼 판 (32×12, 3조각 양끝 6) |

이전 `Profile_Server_v17.js` 는 지워야 합니다. 같이 두면 채팅이 두 번 나갑니다.

## 채팅 탭

* 채팅창을 열면 입력줄 바로 위 빈 띠(화면 아래에서 39px 위)에 탭이 그려집니다.
  한글패치 모드의 `[한글]/[ENG]` 표시(화면 아래 27px 자리)를 비켜 그 위에 앉힙니다 — 탭 `height-39~28`, 배지 `height-27~16`, 바닐라 채팅 글은 `height-41`까지만 그려집니다.
* **전체** — 모든 메시지. **파티** — 파티 채팅만. **시스템** — 접속/발전과제/생활 알림 등.
* 탭 글씨는 **한 번만** 그립니다. 선택된 탭은 금색 판 위에 어두운 글자를 `shadow=false`로 한 번 —
  마인크래프트의 굵게(bold)는 같은 글자를 1px 옆에 한 번 더 찍는 방식이라, 밝은 판 위에서
  "글씨가 두 번 적힌" 것처럼 보였습니다(2026-12-15 23:07 보고). 굵게·그림자를 쓰지 않습니다.
* 분류는 메시지 Style 의 `insertion` 으로 합니다(화면에는 안 보입니다).
  * `chat:player` = 일반 플레이어 채팅, `chat:party` = 파티 채팅, `chat:whisper` = 귓속말, 그 밖 = 시스템
  * FTB 팀 채팅 `<이름 @팀> …` 도 파티로 봅니다.
  * 표식은 빈 루트(`Text.of('')`)뿐 아니라 보이는 조각(구분자 ` : ` · 본문, 파티·귓속말은 접두사)에도 함께 심습니다.
    빈 루트 표식은 전송 중 떨어질 수 있어(2026-12-17 파티 채팅에서 겪음), 2026-12-19 부터 일반 채팅(Profile_Server_v18)도 조각에 직접 심습니다.
  * 표식이 없어도 분류하는 폴백(2026-12-19 추가 — 시스템 탭에 일반 대화가 그대로 보이던 문제):
    * `ClientChatReceivedEvent$Player`(PlayerChatMessage) 이벤트 → 일반 채팅
    * 이름 칸에만 남은 아이디 표식(ASCII 아이디, `chat:` 로 시작하지 않는 insertion) → 일반 채팅
    * `[파티]`·`[귓속말]` 접두사 → 파티·귓속말 (귓속말은 번역 키·문구도)
    * `<이름> 내용` → 일반 채팅 (`<이름 @팀> 내용` 은 파티)
    * `[칭호] 닉네임 : 내용` / `닉네임 : 내용` (이름 부분이 한글·영문·숫자·`_`·공백 1~16자) → 일반 채팅
      (`[우편]`·`[청소]`·`[출석]` 등 시스템 태그와 앞공백으로 시작하는 안내 문장은 제외)
  * 분류 결과는 `client.log` 에 `[Chat] 수신 <종류> …` 로 첫 몇 줄만 남깁니다(진단용).
* 탭을 바꾸면 `rebuild()` 가 `ChatComponent.clearMessages(false)` 뒤 `addMessage(Component, MessageSignature, GuiMessageTag)`
  (1.21.1 시그니처, 실패하면 1인자 `addMessage(Component)`)로 다시 채웁니다 — `[Chat] 탭 → … 표시 N줄 / 보관 M줄` 진단을 남깁니다.
* 탭을 바꾸면 지금 탭에 맞는 메시지만 남기고 다시 채웁니다(바닐라 `ChatHud.clearMessages` · `addMessage`).
  탭에 맞지 않는 새 메시지는 화면에 넣지 않고 보관만 합니다 — 나중에 그 탭으로 오면 보입니다.
* **파티** 탭에서 글을 치면 `/파티` 없이 파티원에게만 갑니다(`ClientChatEvent` → `chat:party_msg`).
  명령어(`/…`)는 그대로 서버로 갑니다.

## 채팅창 레이어 · 여백 (2026-12-19)

* 채팅창(ChatScreen)이 열려 있을 때 슬레이트 카드 배경은 `RenderGuiEvent$Post`(모든 바닐라 HUD — 핫바·체력·갑옷·경험치·배고픔 — 가 끝난 뒤)에서
  `g.flush()` → `pose.translate(0, 0, 500)` → `RenderSystem.disableDepthTest()` 로 그립니다(끝나면 `flush` · `popPose` · `enableDepthTest`).
  `ChatScreen.render` 는 그 뒤에 실행되므로 채팅 글자·입력 글자는 카드 위에 그려지고, 카드가 핫바·체력바를 덮습니다.
  채팅창이 닫혀 있을 때는 바닐라 채팅 레이어가 HOTBAR·체력바 레이어보다 위(레이어 12번째)라 그대로 둡니다.
* 패널 왼쪽 여백 `PANEL_X = 8` — 라운드 모서리가 화면 밖으로 잘리지 않게 카드 왼쪽을 8px 띄우고 오른쪽도 8px 여유를 둡니다(폭이 좁은 화면도 `sw - 16` 안에 맞춤).
* 바닐라 채팅 줄은 `x = 4 * chatScale` 에서 시작하므로, `ScreenEvent$Render$Pre` 에서 채팅 화면만 오른쪽으로
  `PANEL_X + PANEL_PAD - 4*chatScale`(기본 12px) 만큼 밀고 `ScreenEvent$Render$Post` 에서 되돌립니다. 그래서 글자는 패널 왼쪽 안쪽 패딩(16px)에서 시작합니다.
* 입력줄: `fitInputBox()` 가 채팅 `EditBox` 를 `setBordered(false)` 로 두고
  `x = 입력 테두리 + INPUT_PAD(8) - 화면 민 양`, `y = 입력칸 높이-14 + 2`(세로 가운데), `width = 입력칸 폭 - 16` 으로 맞춥니다.
  안내 문구(`메시지를 입력하세요... (Enter)`)도 같은 `ix + 8`, `iy + 2` 에서 시작합니다.
  한글패치 배지(`영문`)는 `EditBox.getX()` 를 따라오므로 같은 안쪽 패딩에 정렬됩니다.
  입력줄 왼쪽 클릭은 `MouseButtonPressed$Pre` 에서 화면을 민 양만큼 뺀 좌표로 `EditBox.mouseClicked` 에 넘겨 커서 위치가 어긋나지 않게 합니다.
* 우클릭 이름 찾기·강조 칸도 같은 이동(`chatShiftX`, 실제로 적용된 `dx`)을 보정합니다(2026-12-19 수정).
  바닐라 `ChatComponent.getClickedComponentStyleAt(x, y)` 는 화면을 밀기 전 좌표계 기준이라,
  `styleAt()` 이 마우스 화면 좌표에서 `chatShiftX` 를 빼고 조회합니다. 그래서 닉네임 어느 부분을 눌러도 대상이 잡히고,
  강조 칸도 화면에 보이는 닉네임 위에 정렬됩니다(보정 전에는 12px 오른쪽 글자를 찾아 우클릭이 빗나가고, 강조 칸이 왼쪽에 그려졌습니다).
* 우클릭 팝업·프로필 카드는 채팅 카드(`CHAT_Z = 500`)보다 위 `POP_Z = 650` 에서 깊이 검사를 끄고 그립니다.
  `beginPopLayer`/`endPopLayer` 가 `g.flush()` → `RenderSystem.disableDepthTest()` → `pose.translate(0, 0, 650)` → 그리기 → `g.flush()` → `popPose` → `enableDepthTest` 순서로 처리합니다(2026-12-19 수정).
  (`RenderType.gui` 는 깊이 검사(LEQUAL)와 깊이 쓰기를 함께 한다 — 카드가 남긴 `z = 500` 깊이보다 낮은 `Z = 400` 에 그린 팝업은 그 깊이가 남아 있으면 깊이 검사에 걸려 가려집니다.
  그래서 카드보다 위 Z · 깊이 검사 끔 · flush 로 그려 어떤 상태에서도 팝업이 가려지지 않게 했습니다.)

## 이름 우클릭 메뉴

* 채팅에서 칭호·닉네임을 **우클릭**하면 마우스 옆에 작은 메뉴가 뜹니다.
  * 머리: 스킨 얼굴(8px) · `[칭호] 닉네임` · `생활 N`
  * `정보 보기` — 프로필 카드: 착용 칭호 · 보유 칭호 수 · 생활 Lv/등급 · 생활 6종 · 플레이 시간 · 파티
  * `파티 초대` — 한 번 더 묻고(`파티에 초대할까요? [취소] [초대]`, 350ms 가드) FTB Teams 로 초대
  * ─ 구분선 ─
  * `귓속말` — 채팅 입력창을 열고 `/w <아이디> ` 를 채워 둡니다. 이어서 쓰고 Enter
    (`Minecraft.setScreen(new ChatScreen("/w 닉네임 "))` — 1.21.1 `ChatScreen(String initial)`).
  * `우편 보내기` — `Mail_Client_v1` 의 쓰기 화면을 열면서 받는 사람을 그 아이디로 채웁니다
    (`Mail.cli.newState()` → `tab='write'`, `toText=아이디` → `Mail.cli.openScreen`). 열자마자 `mail:act refresh` 를 한 번 보내
    잔액·가방·아는 사람 명단을 채웁니다. 우편함 스크립트가 없으면 `/우편함` 으로 받은함만 엽니다.
  * `거래 신청` — `/거래 <아이디>` 를 `ClientPacketListener.sendCommand` 로 바로 보냅니다
    (입력 기록에 `/거래 닉` 이 남지 않음). 거리(12블록)·전투 중·이미 거래 중 판정은 `Trade_Server_v1` 이 하고,
    그 답은 채팅으로 알려 줍니다. `sendCommand` 가 없는 클라이언트면 입력창에 `/거래 닉` 을 채워 둡니다.
* 팝업 밖 클릭 · ESC · 휠 = 팝업만 닫히고 채팅창은 그대로입니다.
* 이미 같은 파티면 `같은 파티`, 내가 파티에 없으면 `파티 없음`, 임원이 아니면 `권한 없음` 으로 비활성.
* 접속하지 않은 사람(`정보 없음`)에게는 `귓속말`·`거래 신청` 줄에 `오프라인` 을 적고 비활성합니다.
  `우편 보내기` 는 오프라인에게도 보낼 수 있어 그대로 살아 있습니다.
* **자기 이름도 우클릭으로 열립니다**(2026-12-19). 본인(`BroRaks` 등 내 아이디)을 우클릭하면 메뉴가 뜨고
  `정보 보기` 로 내 프로필·칭호·생활·플레이 시간·파티를 봅니다. 본인에게 할 수 없는 `파티 초대`·`귓속말`·`우편 보내기`·`거래 신청` 은
  오른쪽에 `본인` 을 적고 비활성합니다(눌러도 아무 명령·패킷이 나가지 않습니다). 정보 카드의 `파티 초대` 단추도 `본인` 으로 꺼집니다.
  서버 `chat:who` 도 자기 이름에 `self: 1` · `same: 0` · `canInvite: 0` 으로 정상 응답합니다.
* 메뉴는 **우클릭한 즉시** 뜹니다(서버 답을 기다리지 않습니다). 칭호·생활·파티 같은 값은
  서버 답(`chat:who_res`)이 오면 그 자리에서 채워지고,
  그 전까지 머리 오른쪽에 `불러오는 중`, 3초 안에 답이 없으면 `정보 없음` 으로 남습니다.
  (예전에는 답이 와야 메뉴가 열려서, 답이 없으면 우클릭해도 화면에 아무것도 안 떴습니다.)
* 메뉴 판은 줄 간격 14px · 구분선 5px(가운데 1px 선)이고, 머리·5줄·아래 여백을 합쳐 107px 입니다.
  마우스 옆에 자리가 없으면 위/아래 · 왼/오른쪽으로 뒤집고, 그래도 넘치면 화면 안쪽으로 밀어 넣습니다
  (작은 화면 320×200 에서도 판이 잘리지 않는 것을 QA 로 확인).
* 접속하지 않은 사람은 메뉴는 뜨지만(카드 `정보 없음`) 서버가 `[채팅] … 님은 지금 접속해 있지 않습니다` 로 따로 알려 줍니다.
* 그리기/전송에서 예외가 두 번 나면 **5초만 쉰다**(그동안 우클릭은 바닐라로 넘김). 이번 판 내내
  메뉴를 꺼 버리지 않습니다 — 조용히 "우클릭해도 안 뜨는" 상태가 남지 않게.
* `현장 진단`: 마지막 8줄까지 `[Chat] 우클릭 → 이름`, `[Chat] who_res …`, `[Chat] who_res 없음 …`,
  `[Chat] 우클릭 메뉴 <지점>: <오류> @ <스택>` 을 `logs/kubejs/client.log` 에 남깁니다.
* **자바 호출은 클릭·렌더 핸들러 안에서만** (2026-12-18 21:54:34 우클릭 크래시 대응):
  * `chat:who_res` 수신 처리와 틱 안전망은 값·표시(`ready`·`failed`·`expired`·`litPending`)만 세우고
    `place()` · `litRect()` · 폰트 호출을 하지 않습니다. 반영은 다음 `ScreenEvent$Render$Post`(채팅창 렌더) 안에서 합니다.
  * 강조 칸(`litRect`, 최대 좌우 40칸)은 클릭 순간이 아니라 서버 답 뒤 **첫 렌더에서 한 번만** 잽니다.
    팝업을 그리는 동안에는 채팅을 다시 조회하지 않습니다.
  * 머리 얼굴은 바닐라 `PlayerFaceRenderer`(안에서 `RenderSystem.enableBlend/disableBlend` 를 직접 부름)를
    쓰지 않고, 탭·판과 같은 11인자 `blit(스킨 텍스처, x, y, s, s, 8, 8, 8, 8, 64, 64)` 으로 그립니다.
    스킨 텍스처는 이름마다 캐시하고(성공 60초 · 실패 3초 뒤 재시도), 없으면 대체 네모를 그립니다.
## 패킷

| 방향 | 채널 | 내용 |
|---|---|---|
| C→S | `chat:who` | `{ name }` — 접속자 정보 조회 |
| S→C | `chat:who_res` | `{ ok, self, name, nick, title, titleColor, nickColor, life, tier, skills, play, party, partyN, myParty, same, canInvite, owned, ownedMax }` |
| C→S | `chat:invite` | `{ name }` — FTB Teams 파티 초대 |
| C→S | `chat:party_msg` | `{ msg }` — 파티에게만 보내는 채팅 |

## 명령어

* `/파티` — 내 파티 이름·인원
* `/파티 <할 말>` — 파티원에게만 (탭을 안 쓰는 사람용)

## FTB Teams

* 있으면 파티 기능을 쓰고, 없으면 파티 관련만 안내하고 채팅·탭은 그대로 동작합니다.
* 초대는 파티장·임원(`TeamRank.OFFICER` 이상)만. 이미 다른 파티에 있는 사람은 초대되지 않습니다.

## QA

    python3 test_chat/run.py       # client · notex · server · noftb · profile (307검사)
    python3 test_chat/static.py    # Rhino 규칙 · 텍스처 · 채널 이름 · 탭 글씨 한 번 · 메뉴 즉시 열기
    python3 test_chat/preview.py   # downloads/Chat_미리보기_*.png
    python3 test_chat/preview_tab.py  # downloads/Chat_v1_선택탭_글씨_수정.png · Chat_v1_우클릭_즉시메뉴.png
    python3 test_chat/preview_menu.py # downloads/Chat_v1_우클릭메뉴_확장_미리보기.png

> 2026-12-15: `mocks.js` 의 `clearAll()` 이 `__FAILS` 까지 지워서 **앞쪽 검사의 실패가 뒤에서 묻혔다**
> (서버 `chat:who` 응답 검사 12건이 실제로는 늘 실패 중이었는데 통과로 보였다). 이제 지우지 않고,
> `sendToServer` 의 '나'(MC.player)도 각 묶음에서 명시합니다.
