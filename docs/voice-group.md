# 🎙️ 그룹 보이스 — `` ` `` 키 (VoiceGroup v1 · **17번 모노 다크 글래스 리뉴얼**)

NeoForge 1.21.1 / KubeJS 2101.7.2 / Plasmo Voice 2.2.1 + **pv-addon-groups 2.0.0-beta.2** 기준.
(2026-12-19 형락님 요청 — "G키에다 그룹보이스설정 UI 따로 만들고 초대하면 채팅에 따로 떠서 수락눌러서 받을수도있고
G키 눌러들어와서 그룹 수락할수도있고 따로 그룹목록나와서 가입신청 보낼수있게 해줘")

`` ` `` 키로 여는 **그룹 보이스 전용 창**입니다. 파티(`Party_*`)와는 **독립된 별도 시스템**이고,
뒤에서는 Plasmo Voice 그룹 애드온(`pv-addon-groups`)의 서버 API(`GroupsApi`)를 그대로 씁니다 —
그래서 여기서 만든 그룹·가입·초대는 **실제 Plasmo Voice 그룹 보이스**로 이어집니다(거리·차원 무관, 그룹원 전용).
화면은 **2027-01-01 17번 모노 다크 글래스 리뉴얼**로, `RS-A`·`PF-C`·`AT-B v2`·`mail_glass`·`ranking_glass` 와 같은
**반투명 옵시디언 유리** 디자인 언어를 씁니다(2026-12-19 ~ 12-31 의 다크 베이지 & 올리브 양피지 톤은 17번에서 걷어냄).

> 2026-12-19 형락님 단축키 일괄 정리: 그룹 보이스 UI는 `` ` `` · 그룹 보이스 입력 모드 토글은 **G** ·
> 파티 보이스 입력 모드 토글은 **P** · 제트팩 엔진은 **J** · 제트팩 호버 모드는 **H** 입니다.

## ✨ 17번 — 모노 다크 글래스 리뉴얼 (2027-01-01 · `main only`)

`VoiceGroup_Client_v1.js` 만 다시 그렸습니다. **기능 · 패킷 · `VoiceGroup_Shared_v1.js` · `VoiceGroup_Server_v1.js` 100% 무변경.**

- **논리 1600×900 캔버스** (ESC-A · PF-C · SKL-C · RS-A · `mail_glass` 와 같은 격자 · 화면에 맞춰 `k` 배율 · 가운데 정렬)
  - 창 `(70,62) 1460×804` — 반투명 옵시디언 유리 `win9` · 왼쪽 다크 독 `56×56` (`MenuCore.tabsForDim` · 메뉴 탭 아래 고정)
  - 상단 브랜드 필 `RAKS CREATE | 그룹 보이스` · 원형 닫기 ✕ `(1552,34)`
  - 헤더: 파도 아이콘 + `그룹 보이스` + 현재 탭 부제(`· 초대하기` 등) + **그룹 배지** (공개 = 에메랄드 · 비공개 = 골드 · 그룹 없음 = 유리)
    + 오른쪽 상태 칩(`온라인 N / M명 · 음성 K명` / `미가입 · 서버 그룹 N곳` / `애드온 없음`)
  - 상단 탭: 그룹 있음 4탭 (`초대하기`·`그룹 관리`·`그룹 목록`·`보이스` · 받은 초대·가입 신청 개수 배지) · 그룹 없음 2탭 (`그룹 목록`·`보이스`)
- **그룹 있음** — 왼쪽 그룹원 패널(헤더 `온라인 N / M명`) + **카드 4줄**
  (둥근 유리 초상화 64 · `Lv.N` 칩 · 이름 16 · `그룹장` 에메랄드 / `멤버` 유리 / `음소거` 골드 배지 · 온라인 점 · 그룹장 왕관 / 마이크 아이콘 ·
  체력 바(에메랄드→골드→레드) · `보이스 연결됨 …` 상태 · 좌표/거리 · 그룹장만 [위임][추방])
  + 남는 자리 `그룹원 초대하기` 카드(누르면 초대 탭) · 오른쪽 탭 패널 + 아래 고정 줄
  (`그룹 보이스` 토글 · `보이스 설정` 줄 · [그룹 해산/그룹 나가기] [초대하기])
- **그룹 없음** — 왼쪽 `새 그룹 만들기`(그룹 이름 · 3~32자 · 비공개 토글 · [그룹 만들기]) + `받은 초대` 패널(수락/거절)
  · 오른쪽 탭 패널(그룹 목록 / 보이스) + 아래 고정 줄([새로고침] [음성 설정])
- **탭 패널** — 초대하기(접속자 검색·새로고침·[초대] / 보낸 초대 [취소] / 받은 초대 [수락][거절]) ·
  그룹 관리(가입 신청 [수락][거절] / 그룹 설정 이름·[적용]·비공개 토글) ·
  그룹 목록(자물쇠 아이콘 · `온라인 N/M` · 공개 범위·그룹장 · [초대 수락/바로 가입/가입 신청/신청됨/내 그룹/그룹 있음]) ·
  보이스(그룹 보이스 토글 · 내 보이스 · 입력 모드 3종 · [음성 설정 열기][PV 그룹 탭])
- **확인 창**(추방·위임·나가기·해산)은 `Z=400` 최상단 레이어 + `disableDepthTest` → finally 복원 · 결과는 창 아래 알약 토스트(4초)
  · 평소 아래줄은 키 안내(`ESC 닫기 · TAB 탭 전환 · Enter 적용 · 휠 스크롤`)
- **텍스처** `kubejs/assets/kubejs/textures/gui/voicegroup_glass/` **38장** + `CREDITS.txt`
  - 9-slice 25종(`win9` `panel` `glassSoft` `fillTint` `ringSel` `cardNormal/cardHov/cardLead` `dockOn/dockOff`
    `tabOn/tabOff/tabHov` `chipOn/chipOff/chipTint` `btnPri/btnGhost/btnRed/btnOff` `field` `slot` `rowNormal/rowHov`
    `pillDark/pillOk/pillWarn/pillErr` `brand` `closeC` `scroll` · 한 변 = 4×corner px) + 토글 4종(26×13 논리 고정 = 52×26 px)
    + `backdrop` 800×450 + `glow` 128×128 + `icons` 3968×128 (Phosphor **MIT** 31칸: 파도·마이크·스피커·기어·봉투·목록·슬라이더·
    왕관·사람·위임·추방·검색·더하기·새로고침·캐럿·✕·자물쇠/열림·정보 + 독 글리프)
  - 전 파일 **8-bit RGBA · 순수 검정 0픽셀 · rgb<4 0픽셀** · 논리 px ×2 밀도
  - 클라의 옛 `party_parchment` · `life_parchment` · `voicegroup_parchment` 참조는 0 (옛 폴더 삭제는 19번에서 일괄)
  - 모든 blit 은 `rawBlit` 하나로 — `RenderSystem.enableBlend` / `defaultBlendFunc` / `setShaderColor(1,1,1,1)` → 틴트 → `g.blit` → `finally` 복원.
    텍스처가 없거나 blit 이 실패하면 그 조각만 fill 폴백(텍스처 유/무 양쪽 예외 0)
- **보존** — ``` 키 열기 · ESC 닫기 · TAB 탭 전환 · Enter 적용 · 휠 스크롤 · 좌클릭 클릭 영역 ·
  그룹 만들기/가입/신청 · 초대/취소/수락/거절 · 그룹 설정 · 위임/추방/나가기/해산 확인 창 · 그룹 보이스 토글 ·
  입력 모드 3종 · 음성 설정/Groups 탭 열기 · 사이드 독 이동 · 알림음 6종 · PV `groups` 활성화 · ``` 겹침 키매핑 정리
- **QA** — `voicegroup_glass_qa/qa.py` (정적 · 텍스처 38장 · 클라 동작 tex-on 189 + tex-off 188 · 8해상도×75상태 렌더 600회 겹침 0 · 대비 ≥4.5 · rgb<4 0)
  · `voicegroup_glass_qa/preview.py` → `downloads/voicegroup_glass_preview.png` · `audit_qa/run_all.py` 9/9 ALL PASS

## 조작 한눈에

```
`                  그룹 보이스 창 열기 / 닫기(ESC · ✕ · ` 다시 눌러도 열림 — 열려 있을 때 ` 는 무시)
G                  그룹 보이스 입력 모드 토글 (상속 → 음성 감지 → 눌러서 말하기 → 상속 · 액션바 표시)
탭                 오른쪽 탭 순환 (초대하기 → 그룹 관리 → 그룹 목록 → 보이스)
Enter              그룹 만들기 / 그룹 설정 적용
왼쪽 9탭 독        캐릭터·상점·거래소·우편함·생활·지도·파티·출석·랭킹 — 누르면 그 화면으로 이동
```

그룹에 속했을 때: 왼쪽 **그룹원 카드**(프로필·Lv·HP·보이스 상태·좌표/거리, 그룹장은 [위임]·[추방])
+ 오른쪽 4탭 **초대하기 / 그룹 관리 / 그룹 목록 / 보이스**.
그룹이 없을 때: 왼쪽 **새 그룹 만들기**(이름 · 공개/비공개) + **받은 초대**, 오른쪽 2탭 **그룹 목록 / 보이스**.

## 채팅 알림 (클릭 단추)

- **초대** — 초대받은 사람에게
  `[그룹] 형락님이 「수다방」 그룹 보이스에 초대했습니다. [수락] [거절] [그룹 열기]`
  `[수락]` → `/그룹 수락 <초대id>` · `[거절]` → `/그룹 거절 <초대id>` · `[그룹 열기]` → `/그룹` (`` ` `` 키 창과 같은 화면).
  같은 초대는 한 번만 알리고, 스윕이 1초마다 받은 초대 목록을 맞춰 사라진 초대는 기억에서 지웁니다.
- **가입 신청** — 온라인 그룹원 전원에게 (그룹원 누구나 처리 가능)
  `[그룹] 노바님이 「수다방」 그룹에 가입을 신청했습니다. [수락] [거절] [그룹 열기]`
  `[수락]` → `/그룹 신청수락 <닉네임>` · `[거절]` → `/그룹 신청거절 <닉네임>`.
- 초대·신청은 `` ` `` 키 창 안에서도 그대로 수락/거절합니다 (초대하기 탭 `받은 초대` · 그룹 관리 탭 `가입 신청`).

> pv-addon-groups 자체도 초대 때 자기 방식(영문/번역 키 + `/groups join`)의 채팅 알림을 한 줄 보냅니다.
> 애드온 알림은 끌 수 없어서 초대 때 두 줄이 보일 수 있고, 우리 한국어 알림이 주 단추입니다.

## 명령어 `/그룹`

```
/그룹                      창 열기 (= /그룹 열기)
/그룹 수락 <초대id>         받은 초대 수락   (채팅 [수락] 단추와 같은 명령) — = /그룹 가입 <그룹id>
/그룹 거절 <초대id>         받은 초대 거절
/그룹 초대 <닉네임>         그룹원 초대 (그룹원 누구나)
/그룹 초대취소 <닉네임>     보낸 초대 취소
/그룹 가입 <그룹id>         공개 그룹 바로 가입 (초대받은 그룹이면 수락으로 처리)
/그룹 신청수락 <닉네임>     가입 신청 수락 (그룹원 누구나)
/그룹 신청거절 <닉네임>     가입 신청 거절
/그룹 추방 <닉네임>         그룹원 내보내기 (그룹장)
/그룹 위임 <닉네임>         그룹장 위임 (그룹장)
/그룹 나가기                그룹 나가기 (그룹원)
/그룹 해산                  그룹 해산 (그룹장)
/그룹 정보                  채팅 요약
```

애드온의 `/groups` 와는 이름이 달라 겹치지 않습니다. (창이 열려 있을 때 `` ` `` 는 마인크래프트 키매핑이 아니라
GLFW 키 직접 판정이라 키매핑 화면에서 바꿔도 그대로 동작합니다.)

## 파일 세트 (v1 · 2026-12-19)

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/VoiceGroup_Shared_v1.js` | 채널(`vg:state`·`vg:act`) · 동작 이름(`ACT`) · 탭 · 입력 모드 3종 · `PV.ACTIVATION='groups'` · 글자 정리(`esc`/`cleanText`) · 상태 줄 인코딩/디코딩 · `global.VoiceGroupShared` |
| `kubejs/server_scripts/VoiceGroup_Server_v1.js` | pv-addon-groups `GroupsApi` 연동 · 그룹 생성/초대/수락/거절/가입/신청/추방/위임/나가기/해산/설정 · 채팅 클릭 단추 알림 · 스윕(초대 알림·이름 캐시·신청 정리) · `/그룹` 명령 · 열린 화면에 1초마다 상태 푸시 |
| `kubejs/client_scripts/VoiceGroup_Client_v1.js` | **17번 모노 다크 글래스** `` ` `` 키 창(1600×900 · 다크 독 · 헤더 · 그룹원 카드 4줄 · 4탭/2탭 · 확인 창 · 입력칸 · 토스트) · Plasmo Voice `groups` 활성화 입력 모드/켜고 끄기 · 음성 설정 화면 열기(`cli.openVoiceSettings`) · `` ` `` 겹침 키매핑 정리 |
| `kubejs/client_scripts/VoiceSettingsKey_Client_v1.js` | **신규 (2026-12-21)** — 음성 설정에 묶여 있던 `C` 키매핑(`key.plasmovoice.settings`)을 실행 중 한 번 `unknown` 으로 풀어 `options.txt` 에 저장 |
| `kubejs/client_scripts/HotkeyLayout_Client_v1.js` | 기존 유저 1회 단축키 정리 — G·P·J·H·`` ` `` 에 묶인 키매핑 해제 · 제트팩 엔진 J · 호버 H · `config/.raks-hotkeys-v1.txt` 기록으로 1회만 |
| `kubejs/assets/kubejs/textures/gui/voicegroup_glass/*.png` (38장) + `CREDITS.txt` | **17번 신규** — 모노 다크 글래스 9-slice 25 · 토글 4 · `backdrop` `glow` `icons`(Phosphor MIT 31칸). 8-bit RGBA · rgb<4 0 · 논리×2 밀도 |
| `voicegroup_parchment/icons.png` · `party_parchment/*` · `life_parchment/*` | **17번부터 클라가 참조하지 않음** (옛 폴더 삭제는 19번에서 일괄) |

`VoiceGroup_Shared_v1.js` 는 startup 파일이라 바꾸면 **게임 재시작**이 필요합니다.
서버에는 `_Shared`·`_Server`, 접속자 전원에게는 `_Shared`·`_Client`·`voicegroup_parchment/icons.png` 와
`pv-addon-groups` jar 가 있어야 합니다. 파티·다른 화면 스크립트는 건드리지 않았습니다.

`global.VoiceGroupShared.cli` — 클라가 채워 두는 연결(`requestOpen()`, `isOpen()`, `state`, `debug`)만 있고,
client/server 스크립트는 `global` 에 새 키를 만들지 않습니다(startup 이 `cli: {}` 그릇만 만듦).

## Plasmo Voice 연동 (javap 로 확인한 실제 API)

`pack/mods/pv-addon-groups-2.0.0-beta.2+1.21.1-neoforge.jar` 의 바이트코드를 `javap` 로 열어 확인한 것만 씁니다.
애드온이 클라이언트로 그룹 상태·음성 라우팅을 스스로 밀어 주므로, 서버 스크립트는 **API 호출만** 하면 됩니다.

- `su.plo.voice.groups.api.GroupsApiProvider.INSTANCE.getInstance()`(없으면 `require()` → `GroupsApi`)
  `getGroups()` · `getGroup(UUID)` · `getPlayerGroup(UUID)` · `getPlayerInvites(UUID)` · `declineInvite(GroupInvite)` ·
  `createGroup()` → `GroupCreateBuilder.owner(VoicePlayer).name(String).password(String).permissions(Set).persistent(boolean).create()`
  (permissions 는 null 불가 → `new HashSet()` · persistent=true 로 상시 유지 · 이름 3~32자)
  `join(VoicePlayer, Group, String password)` · `leave(UUID)` · `deleteGroup(Group)`
  결과는 Kotlin sealed class → `getClass().getSimpleName()` 으로 `Success` / `AlreadyInGroup` / `Banned` /
  `NoPermission` / `PasswordRequired` / `WrongPassword` / `NotInGroup` / `NameLengthInvalid` / `Self` / `AlreadyOwner` 등을 구분.
- `Group`: `getId/getName/setName/getOwner/getPlayers/getPlayerCount/getOnlinePlayerCount/getInvites/
  invite(inviter, target)/cancelInvite(UUID)/kick(UUID)/transferOwnership(UUID)/isDeleted`
- `su.plo.voice.server.ModVoiceServer.INSTANCE.getPlayerManager().getPlayerById(UUID)` → `VoicePlayer`
  (`hasVoiceChat()` = 음성 채팅 연결 · `isMicrophoneMuted()` = 마이크 음소거 표시에 사용).
- 클라이언트: 활성화 이름 `'groups'`(`GroupsAddon.ACTIVATION_NAME`).
  `ModVoiceClient.INSTANCE.getActivationManager().getActivationByName('groups')` →
  `isDisabled()/setDisabled(boolean)` 로 **내 그룹 보이스만** 끄고 켜며(그룹 소리는 계속 들림),
  `getConfig().getActivations().getOrCreateActivation('groups')` → `ClientActivation$Type`
  `INHERIT`(상속) / `VOICE`(음성 감지) / `PUSH_TO_TALK`(눌러서 말하기) 를 `set(...)` + `config.save(false)`.
  음성 설정 화면은 `VoiceScreens.INSTANCE.openSettings(inst)` 로 엽니다 — 2.x 의 `VoiceSettingsScreen` 은 바닐라 `Screen` 이 아니라 모드 자체 `GuiScreen` 이라 `Minecraft.setScreen(new VoiceSettingsScreen(inst))` 로는 열리지 않고(인자 타입 불일치 예외), 모드는 `ScreenWrapper.openScreen(...)` 으로 감싸 띄웁니다. `openSettings` 는 음성 서버에 연결돼 있지 않으면 모드의 `VoiceNotAvailableScreen` 을 대신 띄웁니다. 애드온의 그룹 화면은 그 화면(`mc.screen.getScreen()`)의 `GroupsTabWidget` 탭으로 엽니다.
- **처음 한 번** 유저가 아직 아무것도 안 골랐을 때(서버 `actInit=0`, 모드가 `PUSH_TO_TALK` 기본값)만
  `INHERIT`(평소 음성 설정을 따라 그룹으로도 말함)로 맞추고 `act_init` 을 보내 기록합니다.
  한 번 맞춘 뒤에는 유저가 고른 값을 덮어쓰지 않습니다.
- 그룹 보이스를 끄거나 그룹이 없으면 `groups` 활성화를 `disabled` 로 둡니다(내 목소리만 안 나감).

## 규칙

- 한 사람은 **그룹 하나** — 다른 그룹에 속한 사람은 초대 불가, 다른 그룹 초대 수락·가입 불가(먼저 나가기).
- **공개 그룹**(기본) = 누구나 `바로 가입`. **비공개 그룹** = `가입 신청` → 그룹원 누구나 수락/거절.
  그룹장의 `그룹 관리 > 그룹 설정` 에서 이름(3~32자)과 공개/비공개를 바꿉니다. (그룹장만)
- **그룹장**은 바로 나갈 수 없습니다 — 다른 그룹원에게 위임하거나 해산. `추방`·`위임`·`해산`·`설정` 은 그룹장만.
- 초대·가입 신청 알림은 온라인 그룹원에게만 가고, 화면은 연 사람에게만 1초마다 상태를 밀어 줍니다
  (알림 때문에 남의 화면이 갑자기 열리지 않음).
- 창은 **사용자가 직접 열 때만** 열립니다 — `` ` `` 키 · 메뉴/파티 화면의 [그룹 보이스] · `/그룹` 명령.
  접속 · 월드 입장 · 차원 이동 · 스크립트 리로드 뒤의 상태 동기화(`vg:state`)와 `act_init` 응답,
  그리고 **G 키**(입력 모드 토글)로는 창이 열리지 않습니다. `vg:state` 는 `pendingOpen`(내 열기 요청)이나
  `force=1`(서버의 열기 응답)일 때만 화면을 열고, 그 밖에는 상태 값만 갱신합니다.
- 초대하기 탭의 `[초대]` 는 누르는 즉시 **「○○님에게 초대를 보내는 중…」** 토스트와 `초대 중…` 단추로 바뀌고,
  서버 응답이 오면 성공/거절 이유 토스트로 바뀝니다. 3초 넘게 응답이 없거나 패킷을 보내지 못하면
  멈춘 것처럼 보이지 않게 오류 토스트를 띄우고 다시 누를 수 있게 돌아옵니다. 이미 보낸 초대를 다시 눌러도
  조용히 버리지 않고 「이미 초대를 보냈습니다」 로 알려 줍니다.
- 화면 유지용 PING · 열기/닫기 · 입력모드 1회 기록은 동작 쿨다운에 들어가지 않습니다(예전에는 1초마다 오는 PING
  직후 150ms 안에 누른 초대가 안내 없이 사라질 수 있었습니다). 초대·수락·거절은 연타해도 버리지 않고,
  생성·나가기·해산·추방·위임·설정·가입 신청만 연타를 막으며 막힌 경우에도 이유 토스트를 보냅니다.
  알 수 없는 요청이나 화면 상태를 만들지 못한 경우에도 이유를 토스트로 보여 줍니다.

## 저장 (`server.persistentData` — KubeJS 서버 데이터)

| 키 | 내용 |
|---|---|
| `vg_group_meta_v1` | 그룹별 공개/비공개 — `그룹id(하이픈 제거)|1` 줄들 (그룹은 애드온이 저장) |
| `vg_join_requests_v1` | 가입 신청 큐 — `그룹id|uuid|닉네임|시각` 줄들 |
| `vg_voice_off_v1` | 내 그룹 보이스 끔 — uuid 줄들 |
| `vg_act_init_v1` | `groups` 입력 모드 1회 자동 설정 완료 표시 — uuid 줄들 |
| `vg_names_v1` | 오프라인 그룹원 표시용 이름·Lv·스킨 캐시 — `uuid|이름|lv|스킨값|스킨서명` (최근 400) |

## 단축키 · 겹침 정리

- `` ` `` (GLFW 96 = GRAVE_ACCENT) = 창 열기 · `G` (GLFW 71) = 그룹 보이스 입력 모드 토글(창은 열지 않음).
  둘 다 `InputEvent$Key`(누름만) + `ClientEvents.tick` 의 `InputConstants.isKeyDown` 폴백으로 봅니다.
  화면(채팅·인벤토리 등)이 열려 있거나 `F3` 조합일 때는 무시합니다. (`Chunk_Client_v1` 의 T 키와 같은 방법)
- **G 입력 모드 토글** — 누를 때마다 `상속(INHERIT) → 음성 감지(VOICE) → 눌러서 말하기(PUSH_TO_TALK) → 상속` 으로
  순환하고 `[그룹 보이스] 입력 모드: ○○` 를 액션바로 바로 보여 줍니다(화면 없이). 고른 값은 `config.save(false)` 로 저장되고,
  서버에 `act_init` 을 보내 1회 자동 상속 설정이 덮어쓰지 않습니다. 음성 서버에 연결 전이면 안내만 보여 줍니다.
- **겹침 정리** — `pack/options.txt` 에서 예전에 `G` 를 쓰던 제트팩 엔진 키를 `J` 로, 호버를 `H` 로 옮기고
  `P`(socialInteractions) · `J`(buildprint) 를 비웠습니다. 기존 유저 PC 의 `options.txt` 는 패처가 보존하므로
  `HotkeyLayout_Client_v1.js` 가 접속할 때 한 번만 `G · P · J · H · `` ` `` 에 묶인 키매핑을 `key.keyboard.unknown` 으로 비우고
  제트팩 두 키를 `J` · `H` 로 맞춘 뒤 `KeyMapping.resetMapping()` · `options.save()` 하고 `config/.raks-hotkeys-v1.txt` 를 남깁니다
  (그 뒤 유저가 게임 설정에서 바꾼 키는 다시 덮지 않음). `VoiceGroup_Client_v1` 의 `applyGKeyFix` 도 `G · `` ` `` 겹침을 한 번 더 정리합니다.
  Plasmo Voice 기본 단축키(M·C·마우스)에는 `G` · `` ` `` 가 없습니다.
  (2026-12-21 형락님 — 음성 설정을 열던 `C` 키(`key.plasmovoice.settings`)는 빼고, 음성 설정 화면은 **메뉴 › 마이크 설정** 카드가 엽니다. `VoiceSettingsKey_Client_v1.js` 가 그 키매핑을 `unknown` 으로 풀고, `Menu_Client_v1.js` 가 `VoiceGroupShared.cli.openVoiceSettings()` 로 엽니다. 2026-12-23 — 카드를 눌러도 아무 반응이 없던 것은 `mc.setScreen(new VoiceSettingsScreen(inst))` 가 타입 불일치로 예외를 내고 try/catch 에 삼켜졌기 때문입니다 → `VoiceScreens.INSTANCE.openSettings(inst)` 로 고치고, 모드 미설치·예외 때는 메뉴 화면 아래 줄에 안내 문구를 띄웁니다.)
- 서버 응답이 없어도 `` ` `` 를 누른 뒤 3초가 지나면 빈 화면으로라도 열립니다.

## 🔔 알림음 — 파티와 같은 디스코드풍 6종 (2027-01-01 · 19번)

- 그룹 보이스도 파티와 **같은 6종 음원**(`assets/kubejs/sounds/party/*.ogg` · Kenney Interface Sounds CC0 · 합성음 0)을 쓴다 — `docs/party.md` 의 「🔔 알림음」 표 참고.
- 재생: `VoiceGroup_Client_v1.js` 의 `PARTY_SFX` · `notifySfx(key)` → `global.RaksAudio.cli.playByName(id, pitch, 'notify', 0.5)` (**「알림 / 시스템」** 볼륨 배율). 바닐라 `NOTE_BLOCK_PLING`/`NOTE_BLOCK_BASS` 제거.
- 패킷 `vg:sfx { key }` (서버 → 클라 · `VoiceGroup_Server_v1.js` 의 `sendSfx`/`sendGroupSfx`) · 상태 `vg:state.sfx` 칸.
  - **초대 도착 · 가입 신청 도착** → 받는 사람에게 `invite` (초대 하나당 1회 — sweep 중복 0)
  - **그룹 입장** (`joinGroupFor` · 초대 수락 · 공개 그룹 바로 가입 · 신청 수락) → 본인 상태 `voice_join` + 같은 그룹의 다른 온라인 그룹원에게 `vg:sfx voice_join`
  - **초대 거절** → 본인 상태 `decline` · **신청 거절** → 신청자 `vg:sfx decline` + (화면 열려 있으면) 상태 `sfx='none'` · 처리한 사람 상태 `decline`
  - **나가기 · 추방 · 해산** → 본인 상태 `voice_leave` + 남은 그룹원에게 `vg:sfx voice_leave` · 추방된 사람에게는 채팅 한 줄(`[그룹] 「X」 그룹 보이스에서 내보내졌습니다.`) + `vg:sfx voice_leave`
  - 그 밖의 성공은 상태 `ok`→`accept`, 오류는 `err`→`decline`
- 한 사람에게 같은 소리가 두 번 가지 않도록 수락·추방을 처리한 본인은 브로드캐스트에서 빼고(상태 sfx 로만), 상대가 화면을 열고 있으면 `pushIfOpen(..., 'none')` 으로 상태 소리를 끈다. 클라도 같은 키를 쿨다운(1200ms · voice_* 700ms)으로 한 번만 울린다.
- QA: `party_sound_qa/run_qa.py` — 서버 47검사 · 클라 95검사 포함 187/187.
- 참고: 그룹 보이스 채널 상수를 `VoiceGroup_Shared_v1.js`(startup) 밖에 리터럴 `'vg:sfx'` 로 둔 탓에 옛 `voicegroup_qa` 의 「채널은 S.PACKET_* 로만」 정적 검사 1건이 새로 걸린다(재시작 없는 반영을 위해 startup 무변경 선택 · 채널 일치는 `audit_qa` 가 검사).

## QA

```bash
python3 voicegroup_glass_qa/qa.py            # 17번 모노 다크 글래스 — 정적·텍스처 38장·클라 동작(tex-on/off)·8해상도 렌더 겹침 0 · audit_qa 9/9
python3 voicegroup_glass_qa/preview.py       # downloads/voicegroup_glass_preview.png 다시 그리기
python3 voicegroup_qa/run_qa.py              # 정적 · 텍스처 · 서버(148+25) · 클라(202+201) · 자동 열림 방지 35 · 초대 회귀 22+16 · audit_qa 9/9
python3 hotkey_qa/run_qa.py                  # options.txt · 단축키 소스 · HotkeyLayout 1회 정리 동작
python3 voicegroup_qa/run_qa.py --previews   # downloads/VoiceGroup_v1_*.png 다시 그리기
python3 voicegroup_qa/preview_voicegroup.py all
python3 voicegroup_art/build_tex.py          # voicegroup_parchment/icons.png 다시 만들기
```

- `voicegroup_qa/test_server.js` — pv-addon-groups API 목 위에서 148개 검사
- `voicegroup_qa/test_server_noaddon.js` — 애드온/PV 클래스가 없어도 조용히 로드 + `애드온 없음` 상태 25개 검사
- `voicegroup_qa/test_client.js` — `` ` `` 키 창 · G 입력 모드 토글 · 키매핑 정리 · 탭별 렌더 · 클릭 전송 · 확인 창 · PV 활성화/입력 모드 ·
  텍스처 있음/없음(폴백) 두 경우
- `voicegroup_qa/test_autoopen_client.js` — 접속 첫 tick(`act_init` 응답) · 상태 푸시 · G 키 · 닫은 뒤 푸시 · 재접속 시 남은 열기 요청에서
  창이 자동으로 열리지 않는지(35개 검사), 그리고 `` ` `` 키 · 메뉴/파티 버튼 · `/그룹` 명령으로만 열리는지
