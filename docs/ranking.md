# 🏆 서버 랭킹판 — /랭킹 (Ranking v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 서버에 모인 기록으로 5개 분야의 순위를 만들어
한 화면에 보여줍니다. **다른 스크립트(Shop · Life · Profile · Forge)는 한 줄도 고치지 않고 읽기만** 합니다.

```
/랭킹            화면 열기 (즉시 재집계 후 전송)
/랭킹 새로고침    다시 집계해서 새로 보냄
/랭킹 기록        지금 서버에 저장된 인원·분야별 1위를 채팅으로 요약 (OP 아니어도 됨)
/랭킹 초기화      저장된 기록 전부 삭제 (OP 2 이상)
```

## 파일 세트 (v1)

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Ranking_Shared_v1.js` | 카테고리 정의 · 값 표기 · 등수 계산 · 저장 문자열 형식 · 패킷 이름 |
| `kubejs/server_scripts/Ranking_Server_v1.js` | 접속자 집계, 60초 주기 갱신, `server.persistentData` 캐시, `/랭킹` 명령어 |
| `kubejs/client_scripts/Ranking_Client_v1.js` | 랭킹판 화면 (단상·목록·내 순위·탭·새로고침·휠) |
| `kubejs/assets/kubejs/textures/gui/ranking_parchment/*.png` · `life_parchment/(widgets·icons)` | 창·단상 3종·왕관 3종·리본·아이콘 + 왼쪽 9탭 부품(둥근 메달 테 `medal_*.png` 는 2026-12-19 부터 쓰지 않음) |

`Ranking_Shared_v1.js` 는 startup 파일이라 바꾸면 **게임 재시작**이 필요합니다.
서버에만 있으면 되는 것은 `_Server`, 접속자 전원에게 있어야 하는 것은 `_Shared`·`_Client`·텍스처입니다.

## 분야 5가지

| 탭 | 값 | 어디서 읽나 |
|---|---|---|
| 자산 왕 | Create: Numismatics 계좌 잔액(`원`) | `Numismatics.BANK.getAccount(uuid).getBalance()` |
| 최고 강화 | 보유·착용 장비의 `fsys_enh` 최고치 · 아이템 · 등급 | 인벤토리 41칸의 `minecraft:custom_data` |
| 생활 마스터 | 생활 숙련 **종합 레벨** (분야 구분 없이 모든 숙련 총합 · `종합 214 Lv`) | `persistentData.life_skills` (`Life_Shared_v4` 형식) |
| 전투 · 사냥 | 몬스터 처치 수 | `persistentData.stat_mob_kills` 와 바닐라 `mob_kills` 통계 중 큰 값 |
| 플레이 타임 | 누적 접속 틱 | 바닐라 `play_time` · `play_one_minute`, `stat_play_mins` 중 큰 값 |

* 값이 0 인 사람은 표에서 빠집니다(참가 인원에도 세지 않음).
* **동점은 같은 등수**입니다 — 1, 1, 3 … (`RankingShared.ranked`).
* 동점일 때 순서는 이름 → uuid 로 고정해, 새로고침해도 줄이 흔들리지 않습니다.

## 오프라인 기록 (캐시)

랭킹은 **접속 중인 사람만** 읽을 수 있습니다. 그래서 60초마다(1200틱) 접속자 전원을 훑어
`world persistentData` 의 `ranking_cache_v1` 한 줄 문자열에 남깁니다.

```
uuid|name|nick|title|titleColor|balance|forgeAll|forgeItem|forgeGrade|
lifeTotal|lifeBestId|lifeBestLv|mobKills|playTicks|updated|skinTex|skinSig
```

* `skinTex`·`skinSig` 는 접속 중 `GameProfile` 의 `textures` 프로퍼티 값/서명입니다(없으면 빈칸).
  예전 15칸 캐시도 그대로 읽습니다.

* 접속·접속 종료 때도 그 사람 한 명만 갱신합니다.
* **역대 최고 강화**는 지금 든 장비보다 캐시에 남은 값이 크면 그대로 둡니다 — 장비를 잃어도 기록이 남습니다.
* 120일 넘게 기록이 없는 사람은 `/랭킹` 집계에서 빠지고, 캐시는 최근 400명까지만 남깁니다.
* `ranking_cache_v1` 을 지워도 다음 갱신부터 다시 쌓입니다.

## 화면

* 위에서부터 **제목판 — 탭 5개 — 분야 머리 — 1~3위 단상 — 4~10위 목록 — 내 순위**.
* 단상: 1위 가운데(금, 높이 48) · 2위 왼쪽(은, 44) · 3위 오른쪽(동, 40) — 둥근 메달 테 없이 **마크 사각 얼굴만 36×36**(1px 사각 테두리 + 옅은 그림자).
  **1·2·3위 모두** 단상 앞면에 값과 (강화는) 아이템/등급이 새겨집니다(세부 문구가 없는 분야는 값이 가운데).
  생활 탭은 채광·농사처럼 분야를 나누지 않고 **`종합 214 Lv`** 처럼 종합 레벨만 표시합니다.
* **1위에게는 금관(`crown_king`)** — 분야가 바뀌면 그 분야 1위가 왕관을 가져갑니다. 2·3위는 은관·동관.
* 1위 단상에는 `분야 1위` 리본이 걸립니다.
* 4~10위 목록은 **줄 높이 20 · 4줄**씩 보입니다(마크 사각 얼굴 16×16 · 1px 사각 테). 10위 밖이면 목록 끝에 `· · ·` 구분선과 **내 근처 한 줄**이 붙습니다. 목록이 4줄을 넘으면 **마우스 휠 스크롤**이 생기고 오른쪽에 얇은 스크롤 막대가 나옵니다.
* 하단 고정줄: 내 사각 얼굴(16×16) · **내 순위** · (강화 부가 정보) · 내 값. 분야 머리 오른쪽에 `참가 N명 · 몇 분 전`이 표시됩니다.
* 단상 1~3위·4~10위 목록·내 순위 아바타에는 **실제 마인크래프트 캐릭터 얼굴**이 들어갑니다 (`PlayerFaceRenderer.draw`, 모자 레이어 포함).
  - 접속 중이면 `getConnection().getPlayerInfo(uuid).getSkin()` 의 스킨을 바로 씁니다.
  - 오프라인이어도 서버가 `ranking:open` 패킷의 `skins`(한 줄 `uuid|name|value|signature`)로 내려준
    `textures` 프로퍼티로 `GameProfile` 을 만들어 `SkinManager.getOrLoad()` 로 비동기 로드합니다(바닐라 스킨 디스크 캐시 이용).
  - 접속 중에 받은 텍스처는 클라이언트 `config/ranking_skins_v1.txt` 에도 남겨, 서버 캐시에 없어도 다시 불러옵니다.
  - 스킨을 못 불러왔거나 로딩 중이면 얼굴 자리에 사각 판과 **첫 글자**로 폴백합니다(기본 스티브 스킨은 쓰지 않음).
* 새로고침 단추(오른쪽 위)는 서버에 재집계를 요청하고 900ms 동안 회전 점이 돕니다. `R` 키도 같습니다.
* 화면이 작으면(창 392×264 가 안 들어가면) 통째로 축소합니다(하한 0.5배). 480×270·854×480 은 1배.

## Rhino · KubeJS 주의점 (이 파일에서 지킨 것)

* `var` 만 사용, `for` 안 `const`/`let` 없음, 같은 스코프 재선언 없음.
* 8자리 색은 전부 `| 0`, `Item.of` 는 1인자, 문자열은 `String(...)` 로 감쌈.
* `g.fill` 은 끝점 좌표라 `fillRect(g,x,y,w,h,c)` 로만 그립니다.
* `drawString` 6인자는 시그니처를 명시하고 5인자 폴백을 둡니다(`drawStr`).
* 텍스처는 **11인자 blit** 만 사용하고 `TEX_SIZE` 를 PNG 픽셀 크기와 똑같이 맞춥니다.
* 탭 단추 콜백은 `tabClicker(id)` 로 값을 붙잡습니다 — `var self = i` 는 함수 스코프라 **마지막 탭**이 열립니다(실제로 겪은 버그).
* 블록 안에서 선언한 `var` 를 밖에서 쓰지 않습니다(클릭 영역·그리기 상태는 모듈 스코프 변수에).

## 랭킹판에 새 분야를 더하려면

1. `Ranking_Shared_v1.js` 의 `CATEGORIES` 에 `{id, label, short, icon, unit, desc, higher}` 를 추가.
2. 서버 `valueOf()` · `extraOf()` 에 그 id 값을 넣고, `collect()` 에서 캐시 레코드 필드를 채운다.
3. 클라이언트 `CAT_ICON` 에 탭 아이콘 키를 넣고, 필요하면 `extraText()` 에 표시 규칙을 추가.

## 검사

```
python3 ranking_qa/run_qa.py          # 구문·재선언·블록 스코프·텍스처 해상도·집계/정렬/동점/캐시·얼굴 스킨 경로·UI 3해상도
python3 ranking_qa/preview_rank.py life 854 480   # 실제 클라 코드로 미리보기 PNG
python3 ranking_qa/preview_rank.py wealth 480 270 "" Ranking_v1_얼굴스킨_미리보기.png   # 얼굴 스킨 미리보기
```

`run_qa.py` 는 서버 스크립트를 quickjs 목 위에서 실제로 돌려 `/랭킹` 패킷을 뜯어보고,
클라이언트 화면을 480×270 · 854×480 · 320×200 에서 그려 fill 좌표·blit 인자·예외를 확인합니다.
