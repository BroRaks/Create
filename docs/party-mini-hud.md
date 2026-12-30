# 파티원 미니 HP/MP 바 HUD (2026-12-30 · main only · 릴리즈 없음)

형락님: 추가 10종 중 **2번 (파티원 미니 HP/MP 바)**.
기존 파티(FTB Teams 파티 팀 · `Party_Server_v2.js` / `Party_Client_v2.js`)는 **수정 없이 그대로** 두고,
새 채널 `party:hud` 하나로 파티원 미니 상태 줄을 보내 왼쪽 중간에 그린다.

## 파일

| 파일 | 역할 |
|---|---|
| `pack/kubejs/server_scripts/PartyMiniHud_Server_v1.js` | 0.5초마다 온라인 파티원에게 `party:hud` 전송 (값이 바뀐 사람만 · 2초 심박) |
| `pack/kubejs/client_scripts/PartyMiniHud_Client_v1.js` | `party:hud` 수신 · 카드 렌더 · `HudEdit` 위젯 `party_mini_hud` |
| `docs/party-mini-hud.md` | 이 문서 |

- `startup_scripts` 무변경 → **게임 완전 재시작 불필요** (서버 `/reload`, 클라이언트는 F3+T 또는 재접속으로 반영).
- `Party_Server_v2.js` · `Party_Shared_v2.js` · `Party_Client_v2.js` · `PATCH_NOTES.txt` · `Chat_*` · `RRPG_*` · `RpgSkill*` · `RpgArmor*` 무변경.

## 흐름

- 서버는 파티 팀(FTB Teams `isPartyTeam`)에 속한 접속자마다 **자신을 뺀 접속 중 파티원**을 모아 보낸다.
  - 정렬은 파티 화면과 같은 순서(파티장 → 부파티장 → 멤버, 같으면 이름순).
  - 최대 4명(`MAX_ROWS`)까지 보내고 나머지는 `extra` 개수만 보낸다(파티 최대 4명이면 최대 3줄).
  - 오프라인 파티원은 바가 없으므로 목록에서 빼고, 다른 접속 파티원이 없으면 `has=0` 을 한 번 보내 HUD 를 지운다.
- 줄 형식: `uuid|name|직업라벨|직업색(6hex)|RPG레벨|hp|maxHp|mp|maxMp|x|z|차원|flags`
  - `flags`: `1` 접속 · `2` 숨김(관전·투명 → x/z/dim 비움) · `4` 사망
  - 이름은 프로필 닉네임(`profile_nick`) 우선, 없으면 유저명. `§` 제거 · `%`/`|`/`~` 이스케이프(파티 `esc/unesc` 와 같은 규칙).
  - 직업 배지: 전직을 골랐으면 전직 라벨(수호기사·원소술사…), 아니면 기본 직업 라벨(전사·법사…). 직업 없으면 배지 없음.
- MP(마나)는 파티 상태에 없던 값이라 여기서만 읽는다 — `RpgJob_Server_v1.js` onTick 식 그대로:
  - 최대 = `RpgJob.manaMax(RPG level)` + 법사 지팡이(`kubejs:mage_staff`) +20 + `RpgLevel.statEffectsOfPlayer(p).manaMax`
  - 현재 = `persistentData.raks_job_mana` (최대치로 클램프)
  - `kubejs:rrpg` · `kubejs:rrpg_boss` 이고 직업이 있을 때만. 생활 월드 등에서는 0/0 → 클라이언트가 MP 바를 접는다.

## 표시

- 파티에 가입돼 있고 다른 접속 파티원이 1명 이상일 때만. 솔로 · 파티 없음 → 숨김.
- 화면 열림(`mc.screen != null`) · F1(`hideGui`) · 타이틀(`mc.player` 없음) → 자동 숨김. 스냅샷이 6초 넘게 오지 않아도 숨김.
- 카드(모노 다크 글래스): 폭 146 · 높이 28(MP 바 있음) / 23(없음) · 간격 4 · 반투명 다크 박스 `0xB40B0E15` + 1px 테두리 + 왼쪽 2px 직업색 띠
  - 왼쪽 위: 직업 배지(직업색 25% 면 · 위아래 선 · 흰 글자) + 닉네임(넘치면 `…` 로 자름)
  - 오른쪽 위: 상태 — `사망`(빨강) · `숨김`(회색) · `다른 차원`(강철회색) · `120m`(앰버, 48m 초과 · 1000m 이상은 `1.2km`)
  - 아래: HP 바(초록 `#3FD07A`, 30% 이하면 빨강 `#F05D5E` · 1px 광택선) · MP 바(파랑 `#4D9FFF`)
  - 사망 카드: 붉은 테두리 · 이름 흐림 · HP 0 · `사망`
  - 표시 인원이 4명을 넘으면 마지막에 `+N명`

## HUD 편집

- `HudEdit.register('party_mini_hud', { label: '파티원 HP/MP 바', bounds })` — F12(또는 ESC 메뉴 HUD 편집)에서 드래그 · 휠 배율 · 가운데 클릭 숨김 · 우클릭 초기화.
- 기본 자리: **왼쪽 중간**(세로 가운데) · x=8 · 폭 146 · 높이는 지금 카드 수(없으면 데모 3장 = 92).
  - 좌상단 구역 배지(`zone_corner_badge`, y 8~24) 아래(`TOP_MIN = 26`), 좌하단 채팅 닫힘 오버레이(바닥 40px) 위로 클램프.
- 실데이터가 없어도 편집 중에는 데모 카드 3장(수호기사 라온 `120m` · 원소술사 유하 HP 낮음 · 저격수 도윤 `사망`)을 보여 준다.
- 기본값(dx=0, dy=0, scale=1)이면 pose 변환 없음 — 저장 파일은 `raks_hud_layout.json` 그대로.

## 블렌드 가드

그리기 전 `enableBlend` + `defaultBlendFunc` + `setShaderColor(1,1,1,1)`, 끝나면 이전 셰이더 색 복원 + 바닐라 GUI 표준(블렌드 켜짐)으로 되돌린다 (`RRPG_ZoneBadge_Client_v1.js` 와 같은 방식).

## 검증 (2026-12-30)

- `audit_qa/run_all.py` **9/9 ALL PASS** (로드 스모크 client 143 · server 167 파일, console.error 0).
- `party_mini_hud_qa/run_qa.py` QuickJS **122 PASS · 0 FAIL** — 서버(솔로 숨김 · 2~6인 · HP/MP 변화 · 사망/숨김/다른 차원/마나 식/하트비트/탈퇴) · 클라(카드 좌표 · HP 색 경계 30% · MP 폭 · 상태 문구 · 내 차원 미상 오표시 없음 · 화면 열림/F1/만료 · 편집 데모 · 드래그/배율/숨김/초기화/저장/복원 · 블렌드 가드 위반 0).
- 미리보기: `/workspace/downloads/party_mini_hp_mp_preview.png` (실제 스크립트의 GuiGraphics 호출을 그대로 다시 칠한 4장면).
