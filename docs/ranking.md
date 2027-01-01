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
| `kubejs/client_scripts/Ranking_Client_v1.js` | 랭킹판 화면 — 11번 모노 다크 글래스 (논리 1600×900 · 단상 카드 3 · 목록 6줄 · 오른쪽 내 순위 패널 · 탭 5 · 새로고침 · 휠) |
| `kubejs/assets/kubejs/textures/gui/ranking_glass/*.png` + `CREDITS.txt` | 신규 31장 — 9-slice 유리 26종 · 아이콘 아틀라스(Phosphor MIT) · 글로우 · 배경 오버레이 (8-bit RGBA · rgb<4 0픽셀) |

> 2027-01-01 11번 UI 통일 리뉴얼 — 예전 `ranking_parchment/`(14장)·`ranking_v1/`(36장)·`life_parchment/` 부품은
> 더 이상 랭킹 클라이언트가 읽지 않는다(파일은 아직 남아 있다 — 정리는 정리 작업이 맡는다).
> `ranking_v1/icon_coin.png` 은 `MoneyHud_Client_v1` 이 HUD 동전 아이콘으로 계속 쓴다.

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

## 화면 — 11번 모노 다크 글래스 (2027-01-01)

RS-A(모험 상점) · PF-C(프로필) · AT-B v2(출석) 와 같은 디자인 언어. **논리 1600×900 캔버스**를
화면 크기에 맞춰 k 배율 · 가운데 정렬한다(작은 화면도 통째로 축소).

* 반투명 옵시디언 유리 `rgb(14,18,25)` · 1px 흰색 하이라이트 보더 · 상단 광택 / 하단 반사 ·
  민트(EMERALD)=선택/활성, 골드(GOLD)=1위/포인트, 실버/브론즈=2·3위.
* 껍데기: 위쪽 왼쪽 브랜드 필 `● RAKS CREATE | 서버 랭킹` · 오른쪽 위 원형 닫기(✕) ·
  왼쪽 독 56×56 (`MenuCore.tabsForDim` 차원별 7~8탭, 랭킹은 `메뉴` 활성 · 다른 탭은 `MapCore.cli.tapTab`) ·
  하단 `ESC 닫기 · R 새로고침 · 1-5 분야 전환 · 휠 목록 스크롤 · 분야별 내 순위 클릭`(서버 `msg` 가 있으면 그 문구를 민트로).
* 창 (70,62) 1460×804. 헤더: 왕관 아이콘 + **서버 랭킹** + `SERVER RANKING · 실시간 서버 순위` + **[새로고침 R]** 단추(누르면 900ms 회전 점, 서버와 같은 5초 쿨다운).
* **분야 탭 5개** — 자산·강화·생활·전투·시간(활성 민트 알약 · 숫자 1~5 키 힌트, 숫자 키로도 전환). 분야 머리: 아이콘 + 분야 이름 + 설명 · 오른쪽 `참가 N명 · 몇 분 전`.
* **1~3위 단상 카드** — 2위 왼쪽(실버) · 1위 가운데(골드, 가장 큼) · 3위 오른쪽(브론즈). 1위 카드 위 `분야 1위` 왕관 배지 · 2·3위 `2위`·`3위` 배지.
  마크 **사각 얼굴만** (1위 64 · 2위 54 · 3위 48, 1px 사각 테 + 그림자) · 이름 · 값(1위 28em 금 · 2위 22em 실버 · 3위 20em 브론즈) · (강화는) 등급+아이템.
  * 내가 1~3위면 그 카드의 얼굴 테와 이름이 민트로 강조된다.
  * 세부 문구가 없는 분야(자산·생활·전투·시간)는 값이 빈칸 가운데에 오도록 조금 내려 그린다.
  * 생활 탭은 채광·농사처럼 분야를 나누지 않고 **`종합 214 Lv`** 처럼 종합 레벨만 표시한다.
* **4위 이하 목록 6줄** (줄 높이 45 · 간격 4) — 순위 · 사각 얼굴 28 · 이름 · (강화 등급+아이템) · 값.
  10위 밖이면 목록 끝에 `· · ·` 구분선과 **`(나) 닉네임` 내 근처 한 줄**이 붙고 민트 테로 강조된다.
  목록이 6줄을 넘으면 **마우스 휠 스크롤**(목록 위에서만 동작)과 오른쪽 안쪽 얇은 민트 스크롤 막대가 생긴다.
  목록 머리 오른쪽에 `마우스 휠로 스크롤` 안내.
* **오른쪽 패널** (1102,252 404×586):
  * 내 순위 — 큰 순위(`1위`… / 없으면 `순위 없음`) · 사각 얼굴 60 · 내 이름 · 지표 4줄:
    `내 기록`(순위가 없어도 값이 있으면 표시) · `참가 인원` · `마지막 갱신` · (강화는) `강화 아이템`(등급 색).
  * 분야별 내 순위 5줄 — 각 분야 아이콘 · 이름 · 내 값 · 내 순위. **클릭하면 그 분야 탭으로 전환**. 현재 분야 줄은 민트 강조.
* 아바타에는 **실제 마인크래프트 캐릭터 얼굴**이 들어간다 (`PlayerFaceRenderer.draw`, 모자 레이어 포함 · 7인자).
  - 접속 중이면 `getConnection().getPlayerInfo(uuid).getSkin()` 의 스킨을 바로 쓴다.
  - 오프라인이어도 서버가 `ranking:open` 패킷의 `skins`(신원번호|textures 값)로 내려준 값으로 `GameProfile` 을 만들어
    `SkinManager.getOrLoad()` 로 비동기 로드한다(바닐라 스킨 디스크 캐시 이용 · 예전 `uuid|name|value|signature` 줄도 읽는다).
  - 접속 중에 받은 텍스처는 클라이언트 `config/ranking_skins_v1.txt` 에도 남긴다.
  - 스킨을 못 불러왔거나 로딩 중이면 얼굴 자리에 어두운 판과 **첫 글자**로 폴백한다(기본 스티브 스킨은 쓰지 않음).
* 화면이 작으면(논리 화면이 1600×900 보다 작으면) 통째로 축소한다 — 1280×720 GUI scale 1~4 · 1920×1080 GUI scale 1~4 전수 검사.
* 키: `ESC` 닫기 · `R` 새로고침 · `1`~`5` 분야 전환 · 마우스 휠 = 목록 스크롤. 클릭: 분야 탭 · 분야별 내 순위 줄 · 새로고침 · 닫기 · 왼쪽 독 탭.
* 모든 텍스처 blit 은 `rawBlit` 하나를 거친다 — `RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1)` → 틴트 → `g.blit` → finally 복원.
  텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.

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
KJ_PACK=/workspace/ranking_glass_work/repo/pack/kubejs python3 ranking_glass_qa/qa.py        # 11번 글래스 전수 QA (정적 · 텍스처 · 10상태×8해상도 · 폴백 · 조작 · 스킨 · 서버 연동)
KJ_PACK=/workspace/ranking_glass_work/repo/pack/kubejs python3 ranking_glass_qa/preview.py   # 실제 클라 op 로 프리뷰 PNG (downloads/ranking_glass_*.png)
KJ_PACK=/workspace/ranking_glass_work/repo/pack/kubejs python3 audit_qa/run_all.py           # 전수 점검 9/9
python3 ranking_glass_art/build_textures.py                                                  # 텍스처 31장 재생성
```

`ranking_glass_qa/qa.py` 는 서버 스크립트를 quickjs 목 위에서 실제로 돌려 `/랭킹` 패킷을 뜯어보고(동점 1,1,3 · 오프라인 캐시),
클라이언트를 10가지 상태 × 8개 논리해상도(1280×720·1920×1080 GUI scale 1~4)에서 실제로 그려
fill 좌표 · blit 인자 · 텍스트 겹침 · 카드/탭/줄/패널 넘침 · 셰이더 색 복원 · 얼굴 스킨 경로를 확인한다.
