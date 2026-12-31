# 👥 파티 — /파티 (Party v2 · 인벤토리 9탭 일체형 다크 베이지 & 올리브 · 파티 보이스/그룹 보이스 연동)

NeoForge 1.21.1 / KubeJS 2101.7.2 / FTB Teams 2101.1.12 기준.
FTB Teams 의 기본 화면 대신 **커스텀 파티 창**을 쓰고, 뒤에서는 **FTB Teams API 를 그대로**
호출해 FTB Chunks 땅 보호·동맹이 그대로 동작합니다.
(2026-12-18 형락님 선택 `party_시안_2_인벤연동사이드형` — 인벤토리 `Life_Client_v18` 과 같은 9탭 독 · 다크 베이지 & 올리브 카드형)

**2026-12-19 (v2.1 · 화면 v4)** — 서버 파티 목록 조회 · 가입 신청/수락/거절 · 공개 파티 추가.
- 미가입 화면: 왼쪽 위 `새 파티 만들기`(압축) · 왼쪽 아래 `받은 초대`(2줄 스크롤) · **오른쪽 `서버 파티 목록`**(5줄 스크롤).
  줄마다 파티 이름 · 공개 여부 · 파티장 · `온라인 N/M` · `[가입 신청]` / `신청됨` / `[초대 수락]` / `인원 마감`.
- 가입 화면: 오른쪽 **4번째 탭 `파티 목록`**(내 파티 포함 4줄 스크롤, 가입은 먼저 탈퇴) ·
  초대 탭의 **`신청 N` 칩**에 들어온 가입 신청 목록(관리자 `[수락]`/`[거절]`, 일반 멤버는 안내만) ·
  설정 탭 **`공개 파티`** 토글(켜면 누구나 신청 즉시 가입 · FTB `FREE_TO_JOIN`).
- 채팅 알림: 가입 신청이 오면 온라인 파티원 전원에게 `[파티] ○○님이 「…」 파티에 가입을 신청했습니다.`,
  파티장·부파티장에게는 `[수락]`(`/파티 요청수락 ○○`) · `[거절]`(`/파티 요청거절 ○○`) · `[파티 열기]` 단추.

```
/파티                 화면 열기
/파티 초대 <닉네임>    초대 (파티장·부파티장)
/파티 수락 <팀>       받은 초대 수락 (채팅 [수락] 단추와 같은 명령)
/파티 거절 <팀>       초대 거절
/파티 위임 <닉네임>    파티장 넘기기
/파티 추방 <닉네임>    내보내기
/파티 요청수락 <닉네임> 가입 신청 수락 (파티장·부파티장)
/파티 요청거절 <닉네임> 가입 신청 거절
/파티 탈퇴 / /파티 해산
/파티 정보            채팅 요약
```

## 파일 세트 (v2 · 2026-12-17)

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Party_Shared_v2.js` | 패킷 이름 · 탭 · 색 팔레트 · 글자 정리 · 상태 문자열(멤버·초대·온라인·동맹·파티목록·가입신청) · 검증 · **파티 보이스 상수(PV)** |
| `kubejs/server_scripts/Party_Server_v2.js` | FTB Teams 연동, 1초마다 화면 상태 push, 초대 알림(클릭 단추), **파티 목록·가입 신청 큐(`party_join_requests_v1`)**, `/파티` 명령, **Plasmo Voice 파티 보이스 중계** |
| `kubejs/client_scripts/Party_Client_v2.js` | 파티 화면 (9탭 사이드 독 · 헤더 · 파티원 카드 · 4탭(파티 목록 포함) · 확인 창 · 입력칸) + **서버 파티 목록 · 가입 신청 처리 · 공개 파티 토글 · 파티 보이스 토글 · 그룹 보이스 칸 · P 키 파티 보이스 입력 모드 토글** |
| `kubejs/client_scripts/Life_Client_v18.js` | 왼쪽 독의 `파티` 탭 → `global.PartyShared.cli.requestOpen()` (없으면 예전 FTB 창으로 폴백). 파티 화면의 왼쪽 9탭 독도 같은 `life_parchment` 위젯·아이콘을 쓴다 |
| `pack/mods/plasmovoice-neoforge-1.21.1-2.2.1.jar` | Plasmo Voice **2.2.1** (2.1.17 에서 올림 — groups 애드온이 2.2.0 이상을 요구) |
| `pack/mods/pv-addon-groups-2.0.0-beta.2+1.21.1-neoforge.jar` | 그룹 보이스 애드온 (음성 설정의 `Groups` 탭) |
| `kubejs/assets/kubejs/textures/gui/party_parchment/*.png` | 9장 — `frame.png`(512×512 · 25조각 9-slice) · `icons.png`(384×96 · 48×48 셀 14종) · `toggle_on/off`(+hover) · `close`(+hover) · `face_frame.png` |
| `kubejs/assets/kubejs/textures/gui/life_parchment/{widgets,icons}.png` | 사이드 9탭 판(tab_on/off/hover)과 48×48 컬러 아이콘 — 인벤토리와 **같은 파일**을 그대로 참조 |

`Party_Shared_v2.js` 는 startup 파일이라 바꾸면 **게임 재시작**이 필요합니다.
서버에는 `_Server` 와 **두 jar**, 접속자 전원에게는 `_Shared`·`_Client`·텍스처와 같은 jar 가 있어야 합니다.
(기존 `plasmovoice-…-2.1.17.jar` 는 지웠습니다 — 두 버전이 같이 있으면 로더가 죽습니다. 런처는 매니페스트 기준으로 지우므로 자동 정리됩니다.)

## 전역 연결 — `global.PartyShared.cli`

KubeJS 1.21 은 **client/server 스크립트가 `global` 에 키를 새로 만들지 못합니다**
(`'global' cannot be assigned to in client or server scripts` — 이 오류가 나면 그 파일은 통째로 버려집니다).
그래서 파티 클라이언트 화면을 다른 스크립트에서 열 수 있게 하는 연결은
startup 이 담아 둔 `global.PartyShared` 객체의 **`cli` 그릇**에 넣습니다.

| 쓰는 쪽 | 내용 |
|---|---|
| `Party_Client_v2.js` | `global.PartyShared.cli` 에 `requestOpen()` · `isOpen()` · `state` · `debug` 를 채운다 |
| `Life_Client_v18.js` | `global.PartyShared.cli.requestOpen()` 으로 커스텀 파티 화면을 연다 |

새 전역이 필요하면 `Party_Client_v2.js`·`Party_Server_v2.js` 에서 `global.X = …` 를 쓰지 말고
`Party_Shared_v2.js`(startup)에 그릇을 만들고 그 속성만 채운다 — startup 을 고치면 게임 재시작이 필요하다.

## 화면 (v3 · 2026-12-18 — 인벤토리 9탭 일체형, 다크 베이지 & 올리브)

* 설계 좌표는 GUI 논리 픽셀 1:1 (인벤토리와 같은 크기). 블록 **560×316 = [왼쪽 9탭 독 48] + [파티 창 512]**, 640×360 이상이면 1:1,
  화면이 작으면 인벤토리처럼 `k = min((sw-12)/560, (sh-8)/316)` 로 통째로 줄입니다 (pose translate + scale).
  텍스처는 설계 px × 2 (4배 슈퍼샘플 → LANCZOS), `TEX_SCALE` 로 설계 px→texel 배율을 둔다.
  텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백합니다.
* **왼쪽 9탭 사이드 독** — `Life_Client_v18` 과 똑같은 1열 48×28 탭 9개(48×268, 간격 2):
  `캐릭터 · 상점 · 거래소 · 우편함 · 생활 · 지도 · 파티 · 출석 · 랭킹`. 판은 `life_parchment/widgets.png`,
  아이콘은 `life_parchment/icons.png` 48×48 셀을 그대로 쓴다. 활성 `파티` 탭은 세이지 올리브 `#506B3E` + 오프화이트 `#F4F1EA`,
  왼쪽으로 4px 튀어나옵니다. 다른 탭을 누르면 파티 창을 닫고(`act=close`) Life 와 같은 경로로 전환합니다 —
  캐릭터=인벤토리 화면 · 생활=`life:request_open` · 상점=`shop:refresh` · 지도=Xaero/FTB 지도 · 출석/랭킹/거래소/우편함=`/출석·/랭킹·/경매·/우편함`.
* **바깥 틀** — `#C5B9A1` 매트 다크 베이지 · 외곽 `#4A4232` · 안쪽 판 테두리 · 모서리 세이지 다이아. 창 바깥 그림자.
* **헤더** — `PARTY`(1.8배) · `· 파티 관리` · 파티 이름 뱃지(세이지 알약 + 팀 색 다이아 점, 미가입은 `파티 없음`) ·
  인원 `3 / 4`(미가입은 `미가입`) · 닫기 단추(`close.png` 18×18).
* **좌측 파티원 카드** (272×72 · 웜 샌드 `#D6CCB7`, 선택 시 세이지 테두리 `cardSel` + 왼쪽 세이지 띠, 모서리 박음못 장식):
  스킨 얼굴(`PlayerFaceRenderer`, 서버가 보낸 textures 값/서명으로 오프라인도 표시) 40×40 + `Lv.N` 짙은 칩 ·
  닉네임 · `파티장`(세이지)/`부파티장`(세이지)/`멤버`(뮤트 토프)/`음소거`(호박) 배지 ·
  올리브 체력 바 + `%` · `N / N HP` · `X, Z · 거리` · 왕관(파티장)/핀(접속 중)/온라인 점 ·
  관리자는 카드 오른쪽 아래 **[위임] [추방]** 아이콘 단추(확인 창). 3장씩 보이고 4명이면 휠 스크롤(`파티원 N명`).
* **우측 4탭** — `멤버` / `초대하기` / `파티 설정` / `파티 목록` (48px 균등 · 활성 = 세이지 `#506B3E` + 오프화이트, 비활성 = `#B1A58D` + 잉크)
  * `멤버` — 상세 카드(`panel`): 초상화 24 · 이름 · 등급 · `생활 Lv.N` · 상태(온라인/말하는 중 · 보이스 켬/끔, 마이크 끔) ·
    위치/거리 · 체력 · 설명 · 동맹 · (관리자면) `[파티장 위임] [내보내기]` · `음성 설정` 바로가기
  * `초대하기` — `초대 / 동맹 / 신청 N` 칩 · 검색 입력칸(들어간 홈) · `[새로고침]` · 접속자 목록(`[초대]`, 이미 초대하면 `초대함`,
    다른 파티에 있으면 `파티 있음`) · 동맹 목록(`[해제]`, `[동맹 맺기]`) · 동맹 맺기용 파티원 고르기 ·
    **`신청 N`** — 들어온 가입 신청(초상화 · 이름 · 생활 Lv · `[수락]`/`[거절]`, 관리자만 누를 수 있고 일반 멤버는 안내 문구)
  * `파티 설정` — 이름 · 설명 입력칸 · 파티 색 8종 · `[적용]` (FTB Teams DISPLAY_NAME·DESCRIPTION·COLOR, 비관리자는 잠김 안내) ·
    **`공개 파티`** 토글(누구나 바로 가입 ↔ 신청 후 수락 · `FREE_TO_JOIN`)
  * `파티 목록` — 서버의 모든 파티(내 파티 먼저 표시는 상태로, 인원 많은 순) 4줄 스크롤 · 내 파티 `내 파티`, 다른 파티 `파티 있음`
* **오른쪽 아래 공통** — **파티 보이스 토글**(26×13 PNG · `켜짐 · 3/3` / `꺼짐` / `준비 안 됨`) · **청크 공유** 토글(`동맹에게 열림`/`파티만`/`FTB Chunks 없음`) ·
  **그룹 보이스 줄**(누르면 우리 그룹 보이스 UI(`VoiceGroup_Client_v1`)가 바로 열림 · `VoiceGroup` 스크립트가 없을 때만 음성 설정의 Groups 탭으로 폴백 · 참여 중이면 `수다방 · 2/3`) ·
  `[파티 탈퇴]`(파티장이면 `[파티 해산]` · 뮤트 테라코타 `#B8968A`) · `[초대하기]`(세이지 `#506B3E`).
* **미가입 화면** — 같은 9탭 독 + 다크 베이지 & 올리브: 왼쪽 위 `새 파티 만들기` 카드(이름 3~32자 · 색 8종 · `[파티 만들기]`) ·
  왼쪽 아래 `받은 초대` 패널(2줄 스크롤 · 수락/거절 · `N건`) · **오른쪽 `서버 파티 목록` 패널**(5줄 스크롤 · `N곳`,
  파티 이름 · `공개 · 파티장 ○○` · `온라인 N/M` · `[가입 신청]` / `신청됨` / `[초대 수락]` / `인원 마감`) ·
  아래 그룹 보이스 줄 · `[새로고침]` · `[청크 지도]`(→ `/청크`).
* **확인 창 · 알림** — 위임/추방/탈퇴/해산은 화면을 어둡게 덮고 창(`win` 9조각)으로 확인을 받습니다. 알림은 아래쪽 짙은 알약 띠(4초).
* **초대 알림** — 초대받으면 채팅에 `[파티] ○○님의 파티 「…」에 초대받았습니다. [수락] [거절] [파티 열기]`.
  `[수락]` 은 `/파티 수락 <팀 앞 8자>` 를 실행합니다. 같은 초대는 한 번만 알립니다.

## FTB Teams 연동 (javap 로 확인한 메서드만)

| 화면 동작 | 실제 호출 |
|---|---|
| 내 팀 찾기 | `FTBTeamsAPI.api().getManager()` → `getTeamForPlayer(player)` → `isPartyTeam()` |
| 파티 만들기 | `TeamManager.createPartyTeam(ServerPlayer, name, description, Color4I)` |
| 초대 | `PartyTeam.invite(ServerPlayer, Collection<GameProfile>)` |
| 수락 | `PartyTeam.join(ServerPlayer)` |
| 거절 | `AbstractTeam.declineInvitation(CommandSourceStack)` |
| 추방 | `PartyTeam.kick(CommandSourceStack, Collection<GameProfile>)` |
| 위임 | `PartyTeam.transferOwnership(CommandSourceStack, GameProfile)` |
| 탈퇴 / 해산 | `PartyTeam.leave(UUID)` / `forceDisband(CommandSourceStack)` |
| 설정 | `Team.setProperty(TeamProperties.DISPLAY_NAME·DESCRIPTION·COLOR)` + `syncOnePropertyToAll(MinecraftServer, prop, val)` |
| 동맹 | `PartyTeam.addAlly/removeAlly(CommandSourceStack, Collection<GameProfile>)` |
| 등급 | `Team.getRankForPlayer(UUID)` → `TeamRank.getSerializedName()` (`owner`/`officer`/`member`/`invited`/`ally`) |
| 인원 상한 | `ServerConfig.MAX_TEAM_SIZE.get()` (0 = 무제한) |
| 파티 목록 | `TeamManager.getTeams()` → `isPartyTeam()` · `getMembers()`/`getPlayersByRank` · `getOwner()` · `getColor()` · `TeamProperties.FREE_TO_JOIN` |
| 가입 신청 수락 | `PartyTeam.invite(관리자, [신청자])` → `PartyTeam.join(신청자)` (이미 invited 면 `join` 만) |
| 공개 파티 바로 가입 | `TeamProperties.FREE_TO_JOIN = true` 이면 `PartyTeam.join(신청자)` (FTB `join` 은 초대 여부를 따지지 않는다) |

### 청크 공유 토글의 뜻

FTB Chunks 는 **팀 기준**으로 땅을 보호합니다. 파티를 만들면 파티원끼리는 claim 한 땅을
이미 함께 쓰므로, 토글은 그 위에 **동맹 파티까지 열어 줄지**를 정합니다 —
`FTBChunksProperties.BLOCK_EDIT_AND_INTERACT_MODE` 를 `PrivacyMode.ALLIES`(ON) ↔ `PRIVATE`(OFF) 로
바꿉니다 (FTB Chunks 팀 설정의 Block Edit/Interact Mode 와 같은 값).

## 파티 보이스 (Plasmo Voice 2.2.1 API)

근거리 음성은 **그대로** 두고, 파티원끼리만 거리·차원과 상관없이 들리는 채널을 하나 더 얹었습니다.

```
서버  →  활성화 'party_voice' 등록 (근거리 'proximity' 와 별개)
         파티원이 이 활성화로 말하면 → 같은 파티원(보이스 켠 사람)에게만 broadcast 소스로 재전송
클라  →  'party_voice' 활성화 타입을 상속(INHERIT) — 평소 말할 때 근거리와 동시에 파티로도 나간다
         끄면 그 활성화만 disabled — 근거리 음성은 손대지 않는다
```

| 확인한 바이트코드 (javap) | 쓰는 곳 |
|---|---|
| `ModVoiceServer.INSTANCE` → `PlasmoVoiceServer` | 서버 |
| `getActivationManager().createBuilder(addon, id, name, icon, translation, weight)` | 활성화 등록 |
| `ServerActivation.onPlayerActivation({ onActivation })` · `onPlayerActivationEnd` | 음성 받기/끝 |
| `ServerActivation$Result.HANDLED / IGNORED` | 처리 결과 |
| `getSourceLineManager().getLineByName('proximity')` → `createBroadcastSource(bool, CodecInfo, Consumer)` | 소리 보내기 |
| `ServerBroadcastSource.setPlayers(Collection)` · `setSender(VoicePlayer)` · `setCameraRelative(true)` | 들을 사람 = 파티원 |
| `new SourceAudioPacket(seq, (byte) source.getState(), data, source.getId(), distance)` | 패킷 |
| `source.sendAudioPacket(packet, PlayerActivationInfo)` · `sendAudioEnd(seq)` | 전송 |
| `VoicePlayer.isMicrophoneMuted()` | 마이크 음소거 표시 |
| `ModVoiceClient.INSTANCE.getActivationManager().getActivationByName(name)` | 클라 활성화 찾기 |
| `ClientActivation.setDisabled/isDisabled` · `getConfig().getActivations().getOrCreateActivation(name)` | 켜기/끄기·상속 설정 |
| `VoiceScreens.INSTANCE.openSettings(BaseVoiceClient)` | 음성 설정 열기 — `VoiceSettingsScreen` 은 모드 자체 `GuiScreen` 이라 `Minecraft.setScreen(new VoiceSettingsScreen(inst))` 로는 열리지 않는다(모드 C 단축키와 같은 입구) |
| `GroupsClient.getService().getState().getCurrent().getSummary()` | 그룹 참여 상태 |
| `VoiceSettingsNavigation.openTab(int)` + `getActiveTab()` 클래스명 | 그룹 화면(Groups 탭) 열기 |

* 소스 라인은 **새로 만들지 않고 `proximity` 를 그대로** 씁니다 — 클라이언트가 모르는 라인 id 면 소리를 만들지 못합니다.
* 파티 보이스는 **내 설정**입니다(파티 전체 설정 아님). 끈 사람은 보내지도 받지도 않습니다(`party_voice_off_v1` 에 저장).
* **P 키 = 파티 보이스 입력 모드 토글** (2026-12-19 형락님 단축키 정리) — GLFW 80 을 `InputEvent$Key` +
  tick 폴백으로 직접 보고, 화면(채팅·인벤토리 등)이 없을 때만 `상속 → 음성 감지 → 눌러서 말하기 → 상속` 순환,
  액션바로 `[파티 보이스] 입력 모드: ○○` 를 보여 줍니다. 고른 값은 `config.save(false)` 로 저장되고 1회 자동 상속 설정이 덮지 않습니다.
  P 에 있던 다른 키매핑(`socialInteractions` 등)은 `pack/options.txt` 와 `HotkeyLayout_Client_v1.js` 가 해제합니다.
  (그룹 보이스 UI는 `` ` `` · 그룹 입력 모드 토글은 G · 제트팩 엔진은 J · 제트팩 호버는 H — `docs/voice-group.md`)
* 클라의 활성화 설정 칸 이름이 버전마다 다릅니다 → 2.2.x 는 활성화 이름(String), 2.1.x 는 UUID. 둘 다 시도합니다.
* 저음질·끊김은 PV 쪽 문제라 여기서 손대지 않았습니다.

## 그룹 보이스 (pv-addon-groups)

* 애드온은 자기 화면을 Plasmo Voice 설정 창의 **`Groups` 탭**으로 꽂습니다 (`MixinVoiceSettingsNavigation`).
  푸터 `그룹 보이스` 칸을 누르면 **우리 그룹 보이스 UI(`VoiceGroup_Client_v1`)를 바로 엽니다** —
  `global.VoiceGroupShared.cli.requestOpen()` 로 `vg:act open` 을 보내고 `vg:state`(force)가 오면 그 화면으로 바뀝니다.
  `VoiceGroup` 스크립트가 없는 클라이언트에서만 예전처럼 설정 창을 열고 `openTab()` 으로 Groups 탭까지 이동합니다
  (탭을 못 찾으면 설정 창만 열고 안내 문구를 띄웁니다).
* 칸 오른쪽에 참여 중인 그룹 이름과 인원(`수다방 · 2/3`), 없으면 `참여 없음` 이 보입니다.
* 그룹 만들기·초대·나가기는 그 화면에서 합니다(애드온 API 가 suspend 함수라 KubeJS 에서 직접 부르지 않습니다).
* 이 애드온은 **키를 하나도 등록하지 않습니다** — jar 안에 `KeyMapping` 참조도, lang 의 `key.*` 항목도 없고,
  PV 가 활성화마다 만드는 단축키는 기본값이 '지정 안 됨'입니다(`ConfigHotkeys.register(name, [], "hidden", …)`).
  그래서 `pack/options.txt` 에 추가할 키가 없습니다(형락님 지시: 단축키 지정 안 함).

## 동작 규칙

* 화면은 서버가 보내는 `party:state` 패킷 하나로 그립니다. 화면을 연 사람에게만 **1초마다** 다시 보내
  HP·좌표·보이스 상태가 실시간으로 움직입니다 (닫으면 `party:close`).
* 모든 동작은 `party:act` 패킷 → 서버가 FTB API 호출 → 결과 문구를 `party:state.msg` 로 돌려줍니다.
  실패 문구는 FTB 예외 메시지를 사람이 읽을 수 있게 바꿔 보여 줍니다(파티가 가득 참·이미 파티 등).
* **가입 신청**은 서버의 큐(`party_join_requests_v1` · `teamId|uuid|name|at`)에 쌓습니다. 비공개 파티는 신청 →
  파티장·부파티장이 수락/거절, 공개 파티나 이미 초대받은 파티는 신청 즉시 가입됩니다. 파티가 사라지거나
  신청자가 이미 파티원이 되면 1초 sweep 이 큐를 정리합니다. 신청자가 오프라인이면 수락할 수 없습니다(FTB `join` 제약).
* `party:state.partyList` 줄: `short|name|ownerName|count|online|color|freeJoin|status` (`status` = `member`/`invited`/`requested`/`none`),
  `party:state.requests` 줄: `uuid|name|lv`.
* 초대는 **접속 중인 플레이어**만 가능합니다(FTB 제약). 오프라인 파티원은 캐시된 이름·스킨으로 표시.
* 파티장은 위임 없이 나갈 수 없고(FTB 규칙), 해산은 파티장만.
* 다른 스크립트(생활·상점·랭킹)는 건드리지 않습니다. 생활 수첩의 파티 탭 연결만 바꿨습니다.

## 🔔 알림음 — 디스코드풍 6종 (2027-01-01 · 19번 · main only · 릴리즈 없음)

형락님: 개선 10종 중 **19번 「파티 초대/수락 음성(디스코드풍) 알림음 통일」**.
파티·그룹 보이스의 초대·수락·거절·탈퇴·강퇴·보이스 입장/퇴장 알림을 **같은 6종 음원**(외부 CC0 · 합성음 0)으로 맞추고
`RaksAudio` 의 **「알림 / 시스템」(`notify`)** 볼륨 배율을 따르게 했다. `startup`·`PATCH_NOTES.txt`·새 명령어 없음.

| 이벤트 | 알림음 키 | 소리 id | Kenney 원본 (CC0) | 느낌 |
|---|---|---|---|---|
| 파티/그룹 초대 도착 · 가입 신청 도착 | `invite` | `kubejs:party.invite` | `question_003` | 상승 3음 차임(1981→2627→3725Hz · 0.33s) |
| 초대 수락 · 가입 성공 · 일반 성공(`ok`) | `accept` | `kubejs:party.accept` | `confirmation_001` | 상승 4음 확인음(387→1184Hz · 0.29s) |
| 초대/신청 거절 · 오류(`err`) | `decline` | `kubejs:party.decline` | `question_002` | 하강 3음(775→516Hz · 0.33s) |
| 파티 탈퇴 · 강퇴 · 해산 | `leave` | `kubejs:party.leave` | `question_004` | 낮은 하강 3음(495→258Hz · 0.33s) |
| 보이스 입장(파티 보이스 켜기 · 그룹 가입) | `voice_join` | `kubejs:party.voice_join` | `maximize_001` | 상승 스윕(0.26s · 끝 45ms 페이드아웃) |
| 보이스 퇴장(파티 보이스 끄기 · 그룹 나가기/추방/해산) | `voice_leave` | `kubejs:party.voice_leave` | `minimize_001` | 하강 스윕(0.26s) |

- **음원 출처/라이선스** — Kenney 「Interface Sounds」 1.0 (www.kenney.nl · CC0 1.0 · https://opengameart.org/content/interface-sounds).
  원본 OGG 에 게인(6종 A-weighted RMS −15 dBFS 로 균등)·`maximize_001` 끝 페이드아웃만 하고 mono 44.1kHz Vorbis(q5)로 다시 인코딩.
  파일 `assets/kubejs/sounds/party/*.ogg`(6) · `CREDITS.txt` · `assets/kubejs/sounds.json` 에 `party.*` 6종 등록.
  생성기(저장소 밖) `party_sound_work/gen/build_party_sfx.py` — 파형 합성 코드 없음.
- **재생 (클라)** — `Party_Client_v2.js` / `VoiceGroup_Client_v1.js` 의 `PARTY_SFX` 표 · `notifySfx(key)` 가
  `global.RaksAudio.cli.playByName(id, pitch, 'notify', 0.5)` 로 재생(`전체 × 알림` 배율 · 0%·음소거면 무음). `RaksAudio.cli` 가 없으면 직접 재생 폴백.
  바닐라 `NOTE_BLOCK_PLING`/`NOTE_BLOCK_BASS`(상태 ok/err 소리)는 이 파일들에서 모두 걷어냈다.
- **어디서 우나 (서버)**
  - 상태(`party:state`)의 `sfx` 칸 — 본인 동작의 결과: `ok`→`accept`, `err`→`decline` 이 기본이고 이벤트별 지정(`decline`/`leave`/`voice_join`/`voice_leave`).
    `sfx='none'` 이면 무음(다른 경로로 같은 소리를 낼 때 이중 재생 방지).
  - 패킷 `party:sfx { key }` — 남의 동작으로 생기는 알림: 초대 도착(`inviteNotice` · 초대 하나당 1회, sweep 중복 0) · 가입 신청(`notifyJoinRequest` → 온라인 파티원) · 강퇴된 사람(`leave` + 채팅 한 줄) · 파티 보이스 토글을 다른 온라인 파티원에게(`voice_join`/`voice_leave`).
- **중복 방지** — 같은 키는 `cd`(invite/accept/decline/leave 1200ms · voice_join/voice_leave 700ms) 안에 한 번만.
  서버도 같은 이벤트를 상태와 패킷으로 겹쳐 보내지 않는다(받는 사람 한 명당 한 경로).
- **적용** — `startup` 무변경: 서버 `/reload` + 클라 `F3+T`(새 소리 파일·sounds.json) 또는 재접속.
- **QA** — `party_sound_qa/run_qa.py` (187/187) · `audit_qa/run_all.py` 9/9 ALL PASS.

## 미리보기 · QA

```
python3 party_qa/preview_party.py            # downloads/Party_v1_미리보기.png
python3 party_qa/preview_party.py invite     # 초대 탭
python3 party_qa/preview_party.py settings   # 설정 탭
python3 party_qa/preview_party.py noparty    # 미가입/초대 화면
python3 party_qa/run_qa.py                   # 정적 + 서버(140) + 클라(239) + audit 9/9
```

미리보기는 게임과 같은 그리기 순서(fill → blit → 얼굴 → 글자)로 `Party_Client_v2.js` 가 실제로 남긴
draw op 을 PIL 로 재현한 것입니다. 텍스처는 `party_art/build_tex.py` 로 다시 만들 수 있습니다.

보이스 연동 미리보기: `downloads/Party_v1_보이스연동_미리보기.png` · `downloads/Party_v1_보이스연동_미가입_미리보기.png`
