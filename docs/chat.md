# 💬 채팅 — 이름 우클릭 메뉴 · 채팅 탭 (Chat v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 채팅창에 두 가지를 더합니다.
① 사람 이름을 **우클릭**하면 그 사람 메뉴(정보 보기 · 파티 초대)가 마우스 옆에 뜹니다.
② 입력줄 위에 **[전체] [파티] [시스템]** 탭이 생겨 보이는 메시지를 골라 볼 수 있습니다.
`kubejs_chat` 같은 자바 모드는 쓰지 않고 KubeJS 만으로 만들었습니다.

## 파일 세트 (v1)

| 파일 | 역할 |
|---|---|
| `kubejs/client_scripts/Chat_Client_v1.js` | 탭 3종 그리기·클릭·필터, 우클릭 팝업·정보 카드·2차 확인 |
| `kubejs/server_scripts/Chat_Server_v1.js` | `chat:who` · `chat:invite` · `chat:party_msg`, `/파티` 명령어, FTB Teams 연동 |
| `kubejs/server_scripts/Profile_Server_v18.js` | v17 + 이름에 아이디 삽입 · 줄 분류 표식 (문구·색·툴팁은 v17 그대로) |
| `kubejs/assets/kubejs/textures/gui/chat_v1/panel.png` | 팝업 판 (32×32, 9조각 모서리 8) |
| `kubejs/assets/kubejs/textures/gui/chat_v1/tab_on.png` · `tab_off.png` | 탭·버튼 판 (32×12, 3조각 양끝 6) |

이전 `Profile_Server_v17.js` 는 지워야 합니다. 같이 두면 채팅이 두 번 나갑니다.

## 채팅 탭

* 채팅창을 열면 입력줄 바로 위 빈 띠(화면 아래에서 39px 위)에 탭이 그려집니다.
  한글패치 모드의 `[한글]/[ENG]` 표시(화면 아래 27px 자리)를 비켜 그 위에 앉힙니다 — 탭 `height-39~28`, 배지 `height-27~16`, 바닐라 채팅 글은 `height-41`까지만 그려집니다.
* **전체** — 모든 메시지. **파티** — 파티 채팅만. **시스템** — 접속/발전과제/생활 알림 등.
* 분류는 메시지 Style 의 `insertion` 으로 합니다(화면에는 안 보입니다).
  * `chat:player` = 일반 플레이어 채팅, `chat:party` = 파티 채팅, 그 밖 = 시스템
  * FTB 팀 채팅 `<이름 @팀> …` 도 파티로 봅니다.
* 탭을 바꾸면 지금 탭에 맞는 메시지만 남기고 다시 채웁니다(바닐라 `ChatHud.clearMessages` · `addMessage`).
  탭에 맞지 않는 새 메시지는 화면에 넣지 않고 보관만 합니다 — 나중에 그 탭으로 오면 보입니다.
* **파티** 탭에서 글을 치면 `/파티` 없이 파티원에게만 갑니다(`ClientChatEvent` → `chat:party_msg`).
  명령어(`/…`)는 그대로 서버로 갑니다.

## 이름 우클릭 메뉴

* 채팅에서 칭호·닉네임을 **우클릭**하면 마우스 옆에 작은 메뉴가 뜹니다.
  * 머리: 스킨 얼굴(8px) · `[칭호] 닉네임` · `생활 N`
  * `정보 보기` — 프로필 카드: 착용 칭호 · 보유 칭호 수 · 생활 Lv/등급 · 생활 6종 · 플레이 시간 · 파티
  * `파티 초대` — 한 번 더 묻고(`파티에 초대할까요? [취소] [초대]`, 350ms 가드) FTB Teams 로 초대
* 팝업 밖 클릭 · ESC · 휠 = 팝업만 닫히고 채팅창은 그대로입니다.
* 이미 같은 파티면 `같은 파티`, 내가 파티에 없으면 `파티 없음`, 임원이 아니면 `권한 없음` 으로 비활성.
* 오프라인·자기 자신은 팝업 대신 채팅으로만 안내합니다.

## 패킷

| 방향 | 채널 | 내용 |
|---|---|---|
| C→S | `chat:who` | `{ name }` — 접속자 정보 조회 |
| S→C | `chat:who_res` | `{ ok, name, nick, title, titleColor, nickColor, life, tier, skills, play, party, partyN, myParty, same, canInvite, owned, ownedMax }` |
| C→S | `chat:invite` | `{ name }` — FTB Teams 파티 초대 |
| C→S | `chat:party_msg` | `{ msg }` — 파티에게만 보내는 채팅 |

## 명령어

* `/파티` — 내 파티 이름·인원
* `/파티 <할 말>` — 파티원에게만 (탭을 안 쓰는 사람용)

## FTB Teams

* 있으면 파티 기능을 쓰고, 없으면 파티 관련만 안내하고 채팅·탭은 그대로 동작합니다.
* 초대는 파티장·임원(`TeamRank.OFFICER` 이상)만. 이미 다른 파티에 있는 사람은 초대되지 않습니다.

## QA

    python3 test_chat/run.py       # client · notex · server · noftb · profile (187검사)
    python3 test_chat/static.py    # Rhino 규칙 · 텍스처 · 채널 이름
    python3 test_chat/preview.py   # downloads/Chat_미리보기_*.png
