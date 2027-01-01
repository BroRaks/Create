# 🏪 RRPG 모험 상점 — 통합 `RpgShop` · 시안 RS-A «모노 다크 글래스» (2027-01-01 · main only)

2027-01-01 형락님이 모험 상점 시안 **`RS-A` (모노 다크 글래스)** 를 확정(`[RS-A 반영(추천)]`)하면서,
**모험가 마을 상인 NPC 3명(무기상인 · 갑옷상인 · 잡화상인)** 을 제거하고 **통합 모험 상점** 하나로 합쳤다.
생활 월드 상점(`Shop_Server_v12.js` · `Shop_Client_v21.js` · `Shop_Shared_v2.js`)과는 완전히 분리되어 있고,
**'원' 지갑(`global.RaksWallet`)만 그대로 공유**한다.

## 파일 세트

| 경로 | 내용 |
|------|------|
| `pack/kubejs/startup_scripts/RpgShop_Shared_v1.js` | `global.RpgShop` v2 — 단일 상점 키 `adventure` · 카탈로그 85종(무기 5 + 방어구 68 + 잡화 12) · 직업 탭 5개(`TABS`) · 서브/부위 필터 · `jobRows`/`generalSections`/`tabCounts`/`detail` · 채널 `rpgshop:open`·`sync`·`buy`·**`req`** · `isAdventureDim`(=`kubejs:rrpg` 또는 `kubejs:rrpg_boss`) |
| `pack/kubejs/server_scripts/RpgShop_Server_v1.js` | `RpgShop.srv` — `openShop` · 구매 검증(세션 · 모험/보스 차원 · 품목 · 수량 1~10 · 잔액) · 지갑 차감 · 인벤 지급 · 우편 초과분 · 실패 시 회수/환불 · **NPC 12칸 거리 제한 제거** |
| `pack/kubejs/client_scripts/RpgShop_Client_v1.js` | `RpgShop.cli` — RS-A UI(논리 1600×900 · 화면에 맞춰 k · 가운데 정렬) · 텍스처 `assets/kubejs/textures/gui/shop_rsa/`(31장 + `CREDITS.txt`) · `rawBlit` 블렌드 복원 |
| `pack/kubejs/startup_scripts/TownNpc_Shared_v1.js` | `global.TownNpcCore` v2 — `ROLES = []`(상인 3명 정의 제거) · **작업대 3개만 유지**(강화 모루 · 각인 마법부여대 · 감정 숫돌) |
| `pack/kubejs/server_scripts/TownNpc_Server_v1.js` | `TownNpcCore.srv` v2 — NPC 자동 소환·우클릭 상호작용 제거 · 기존 `raks_mobs:town_npc` 자동 discard(`purgeNpcs`) · 작업대 3개 보존(`ensureWorkstations`) |
| `pack/kubejs/startup_scripts/Menu_Shared_v1.js` | `tabsForDim(dim)` — 모험/보스 월드 8탭(`… 생활 · 모험상점 · 파티 …`) · 생활 월드 7탭 그대로 · `ADVENTURE_SHOP_TAB`(`adventureshop` · 라벨 `모험상점` · 글리프 `coinbag`) |
| `pack/kubejs/client_scripts/Menu_Client_v1.js` · `Life_Client_v19.js` · 화면 8개 | `adventureshop` 탭 라우팅 → `RpgShop.cli.requestOpen()` (`rpgshop:req` 전송) |
| `pack/kubejs/assets/kubejs/textures/gui/shop_rsa/*.png` | RS-A 신규 텍스처 31장(9-slice 26 · backdrop · glow · icons 아틀라스 20칸 · `CREDITS.txt` Phosphor MIT 표기) |

`raks_mobs-1.0.0.jar` 의 엔티티 레지스트리(`raks_mobs:town_npc`)는 **세이브 호환을 위해 건드리지 않았다**.
릴리즈 태그 · `PATCH_NOTES.txt` 무변경(main only).

## 상인 NPC 3명 제거 (`TownNpc_*`)

- `무기상인(weapon)` · `갑옷상인(armor)` · `잡화상인(general)` 의 **자동 스폰(summon)** 과 **우클릭 상점 열기(`ItemEvents.entityInteracted`)** 를 제거했다.
- 기존 월드에 이미 소환돼 있는 `raks_mobs:town_npc` 는 서버 틱(100틱 주기)·`/RRPG마을NPC 정리` 때 **안전하게 `discard()`** 한다.
- **허수아비 옆 작업대 3개**(강화 모루 `-996,65,516` · 각인 마법부여대 `-996,65,518` · 감정 숫돌 `-996,65,520`)와 **허수아비·다른 몹은 100% 그대로** — `purgeNpcs` 는 `raks_mobs:town_npc` 엔티티만 골라 지운다.
- `/RRPG마을NPC 목록|재생성|정리` 는 남아 있고, `재생성` 은 작업대 3개 점검·복구만 한다(소환 없음). 작업대 우클릭 → 강화/각인/감정 창(`BlockEvents.rightClicked`)은 그대로.

## 통합 모험 상점 — 품목 85종

### 상단 직업별 메인 탭 5개 (건수 표시)

| 탭 | 건수 | 구성 |
|---|---:|---|
| `warrior` 전사 | 21 | 무기 1 + 방어구 20 (Lv.1 공용 4 + 전사 Lv.5/10/15/20 각 4) |
| `rogue` 도적 | 22 | 무기 2(도적 단검 Lv.5 · 초승달 쌍단검 Lv.10) + 방어구 20 |
| `archer` 궁수 | 21 | 무기 1 + 방어구 20 |
| `mage` 법사 | 21 | 무기 1 + 방어구 20 |
| `general` 잡화 | 12 | 포션 8 + 초기화권 4 |

- **`Lv.1 공용 4종(초보 모험가)`** 은 모든 직업 탭의 **방어구 맨 위(Lv.1 줄)** 에 노출된다. 방어구 줄은 `Lv.1 공용 → Lv.5 → Lv.10 → Lv.15 → Lv.20` 순.
- **서브 필터** — 직업 탭: `전체 / 무기 / 방어구` + 부위 `전체 / 투구 / 갑옷 / 바지 / 신발` · 잡화 탭: `전체 / 포션 / 초기화권` + 수량 `×1 / ×5 / ×10`.
- 직업 탭을 바꾸면 보고 있던 서브 필터(전체/무기/방어구)를 유지한다. 잡화 ↔ 직업 탭 전환은 서브를 초기화한다.
- 잡화 섹션: `포션`(8종 · 체력 · 마나 · 비약) / `초기화권`(4종 · 사용 시 직업 · 스탯 · 스킬 · 전직 초기화).

### 무기 5종 — 필요 레벨 = 카드 badge (`Lv.5` / `Lv.10`)

| 아이템 | 직업 | 필요 레벨 | 공격력 | 가격 |
|---|---|---:|---:|---:|
| `kubejs:warrior_sword` 전사 검 | 전사 | Lv.5 | 3.4 (0.9회/초) | 10,000 |
| `kubejs:rogue_dagger` 도적 단검 | 도적 | Lv.5 | 1.6 | 10,000 |
| `kubejs:archer_bow` 궁수 활 | 궁수 | Lv.5 | — | 10,000 |
| `kubejs:mage_staff` 법사 지팡이 | 법사 | Lv.5 | — | 10,000 |
| `kubejs:crescent_twin_daggers` 초승달 쌍단검 | 도적 | Lv.10 | 4.4 (2.3회/초) | 150,000 |

- 2026-12-25 지시로 뺀 바닐라 4종(철퇴 · 석궁 · 마크 기본 활 · 삼지창)은 계속 카탈로그에 없다.
- **수정 ① (2027-01-01)** — 무기 카드 `badge` 가 가격 티어(`Lv.1`)로 찍히던 것을 **실제 필요 레벨**(`weaponReqLevelOf` → 직업 기본 무기 `Lv.5`, 초승달 쌍단검 `Lv.10`)로 고쳤다. 가격(직업 기본 무기 10,000원 유지)은 그대로.

### 방어구 68종 — `Lv.1 공용 4` + 직업별 `Lv.5/10/15/20` 각 4부위 × 4직업

- `RpgJob.JOBS` 의 직업 장비 4부위 × 4직업 × 4티어(Lv.5/10/15/20) + **Lv.1 공용 4종**(`kubejs:lv1_common_*`).
- 다른 직업 갑옷도 살 수 있고, 적용은 RRPG에서 직업이 맞을 때만(`RpgGearStats.pieceDefense` 그대로).
- **수정 ② (2027-01-01)** — 방어구 `flavor` 가 투구·바지·신발에도 `"전용 갑옷"` 으로 찍히던 것을 **실제 부위 문구**로 고쳤다(예: `Lv.20 전사 전용 투구 — …` · `Lv.10 전사 전용 신발 — …` · `Lv.1 전 직업 공용 바지 …`). 상세 패널 설명도 이 구조화 문구를 그대로 보여 준다.

### 가격표 (원 — `RpgShop_Shared_v1.js` 값 그대로 · 이번 작업에서 불변)

- **무기**: 필요 레벨 기준 (직업 기본 무기 10,000 · 희귀 Lv.10 150,000 등 기존 표 유지)
- **Lv.5/10/15/20 방어구**: 부위별 18,000 ~ 320,000 (Lv.20 예: 방어력 2 → 120,000 · 3 → 180,000 · 4 → 240,000 · 5 → 320,000)
  - 세트 합계 예: Lv.20 전사 800,000원(2027-01-01 새 표 방어 45 · 구 방어 13 기준 가격 유지) · Lv.20 전사 갑옷 단품 320,000원(방어 +15) · 세트 보너스 `최대 체력 +10` · 4세트 `받는 피해 -10% · 근접 피해 +10%`
- **Lv.1 공용 4종**: 각 6,000원(부위별 방어 `[1,2,1,1]` · 공용 세트 합계 5 · 2027-01-01)
- **잡화**: 하급 체력/마나 120 · 중급 320 · 상급 800 · 전투의 비약/수호의 비약 650 · 직업 초기화권 120,000 · 스탯/스킬 초기화권 50,000 · 전직 초기화권 80,000 (구매 전용 · 판매 없음)

## UI — RS-A «모노 다크 글래스» (확정 목업 `downloads/rpg_shop_RSA_mono.png` · `rpg_shop_RSA_general.png`)

- **논리 1600×900 창** (`k = min(sw/1600, sh/900)` · 가운데 정렬) — 옵시디언 반투명 유리 + 1px 하이라이트 보더 + 에메랄드 포인트.
- **왼쪽 다크 독 8탭**(모험/보스 월드: 캐릭터 · 능력치 · 스킬 · 생활 · **모험상점**(활성) · 파티 · 도감 · 메뉴) · 상단 `RAKS CREATE | 모험 상점` 브랜드 필 · 우상단 `✕`.
- **헤더**: 상점 아이콘 + `모험 상점` + 요약 `모험가 마을 상인 3인 통합 · 무기 5 · 방어구 68 · 잡화 12 (총 85종)` + 오른쪽 **지갑 잔액 판**(`N원`).
- **상단 직업별 메인 탭** 5개: `전사 21 · 도적 22 · 궁수 21 · 법사 21 · 잡화 12` — 활성 탭은 에메랄드 알약(어두운 글자).
- **서브 필터 줄**: 직업 탭 `전체 / 무기 / 방어구` + 구분선 + 부위 칩(아이콘) `전체 / 투구 / 갑옷 / 바지 / 신발` · 잡화 탭 `전체 / 포션 / 초기화권` · 오른쪽에 현재 필터 요약.
- **왼쪽 상품 그리드**:
  - 직업 탭 — 왼쪽 등급 메달리온(`무기` · `Lv.1`~`Lv.20`, 선택된 줄은 에메랄드) + 등급 띠 카드 4열(선택=에메랄드 테두리·글로우·체크, 호버=골드 테두리). 카드: 아이콘 홈 · 오른쪽 위 부위 태그/무기 `Lv.N` · 이름(등급 색) · `방어력 +N` / `공격력 V` · 가격. `전체` 필터는 6줄이라 카드를 91px 로 압축한다.
  - 잡화 탭 — `포션` / `초기화권` 섹션 머리글 + 카드 4열(홈 52 · 이름 · 효과/설명 한 줄 · `개당 N원`).
- **우측 상세 패널** (등급 광택 전시대 = `glassSoft` + 등급 `fillTint` 7% + 등급 `ringRar` 42% + `glow`):
  - 장비/무기: `Lv.N` 칩 + `등급 ★` 칩 · 이름(등급 색) · 태그(`전사 전용 · 갑옷 · Lv.20 이상`) · `방어력 +N`(또는 `공격력`/`원거리 공격력`) · `직업 세트 합계` · `4부위 세트 보너스` · **`[장착 중 비교]` 블록**(`EquipCompare` 재사용 — `equipCompareBlock`: 장착 중 장비 아이콘·이름·주 스탯, `▲ +N`/`▼ -N` 색, 오른쪽 `구매 시 방어력 8 → 15`) · 설명(최대 3줄) · `가격`/`구매 후 잔액` · `− N원` · **`[구매하기 · N원]`** 버튼.
  - 잡화: 태그 · 이름 · 효과(에메랄드 큰 글씨) · 쿨타임 · 설명 · `수량 ×1 / ×5 / ×10` · `합계`(금액 + `320원 × 5`) · `구매 후 잔액` · `− 합계` · **`[구매하기 / N개 구매 · 합계]`**.
  - 잔액이 모자라면 구매 후 잔액이 **빨강**으로 바뀌고 버튼이 **빨간 `[잔액 부족 (필요: N원)]` 잠금**(누르면 패킷 없이 하단 상태 줄에 안내).
- **하단**: `ESC` 키캡 + 조작 안내. 서버 `rpgshop:sync` 결과가 오면 하단 줄이 그 메시지로 바뀐다(성공=에메랄드 · 실패=빨강).
- **닫기**: `ESC` · `E` · `✕`. 창 바깥 클릭으로는 닫지 않는다.
- **비주얼 안전**: 모든 `blit` 은 `rawBlit` 하나만 거친다 — `RenderSystem.enableBlend()` + `defaultBlendFunc()` + `setShaderColor(1,1,1,1)` → 틴트 → `g.blit(...)` → `finally` 에서 이전 셰이더 색 복원. `rgb<4`(검정 뭉개짐) 0픽셀 · 텍스트 겹침 0.
- **열기**: 사이드 독 「모험상점」 탭 → `RpgShop.cli.requestOpen()` 이 모험/보스 차원에서만 `rpgshop:req {}` 를 보내고, 서버 `rpgshop:open { shop:'adventure', balance, msg }` 를 받으면 화면을 연다. 첫 탭은 플레이어 직업(`RpgLevel.cli.state().job`), 기본 서브는 `방어구`.
- 도크의 다른 탭은 `MapCore.cli.tapTab` → `MenuCore.cli.openTab` 으로 기존 화면 전환에 맡긴다.

## 서버 검증 (`RpgShop_Server_v1.js`)

1. **세션** — `rpgshop:req`(또는 `openShop`)로 연 세션(`SESSION[uuid]`)이 있을 때만 구매 요청을 받는다.
2. **차원** — `kubejs:rrpg` **또는** `kubejs:rrpg_boss` (`isAdventureDim`). 생활 월드는 열기·구매 모두 거부(`모험 차원에서만 이용할 수 있습니다.`).
3. **거리** — **제한 없음**. 예전 NPC 12칸 제한(`RANGE`)과 좌표 확인을 제거해 모험/보스 월드 어디서든 열고 살 수 있다.
4. **품목** — 통합 카탈로그 `adventure` 에 있는 아이템만 (없으면 `이 상점에서 판매하지 않는 상품입니다.`).
5. **수량** — 정수 1~10(잡화) · 무기·방어구는 1. `0` · 음수 · 소수 · 11 이상 거부.
6. **잔액** — `RaksWallet.getBalance` 확인 후 `RaksWallet.deduct` + 전후 잔액 델타 검증(어긋나면 되돌림).
7. **지급** — 실제로 늘어난 개수를 세어 확인. 최대 스택(무기·방어구 1 · 포션·초기화권 16) 단위.
8. **오버플로우** — 인벤토리에 못 들어간 수량은 `Mail.srv.sendOverflow` 로 우편함 발송(발신자 `RRPG 상점`).
   우편함 저장이 실패하면 방금 넣은 만큼 회수(`removeItems`) + 전액 환불(`RaksWallet.deposit`).
9. **중복·연타** — 같은 틱 중복 요청 무시 · 구매 200ms · 열기 300ms 속도 제한.

결과는 `rpgshop:sync { balance, msg, ok }` 로 돌아가고, 클라이언트는 잔액·하단 문구를 갱신한다.

## QA (2027-01-01)

- `python3 rpgshop_rsa_qa/qa.py` — **666 checks ALL PASS**
  - 텍스처 31장 + `CREDITS.txt` 규격(크기 == TEXDEF · RGBA · 검정 0 · `rgb<4` 0 · corner = 한 변/4)
  - 정적: Shared/Server/Client/TownNpc/Menu · 화면 8개 탭 라우팅 패치 · Rhino 규칙(var 만 · 화살표/템플릿 없음) · 새 명령어/새 global 키 없음
  - `Menu_Shared`: 모험·보스 월드 8탭 / 생활 월드 7탭 / `isTabHiddenInDim`
  - 서버 QuickJS 187 assert: 카탈로그 85종 · 탭 건수(21·22·21·21·12) · Lv.1 공용 4종 최상단 · 수정 ①②(무기 badge Lv.5/Lv.10 · 68종 부위 flavor) · 상인 3명 스폰 0 · 기존 town_npc 3명 discard · 허수아비/다른 몹 보존 · 작업대 3개 유지/복구(setblock 만) · 작업대 우클릭 유지 · 먼 거리 열기/구매 · 보스 월드 · 생활 월드 차단 · 세션/품목/수량/잔액 부족 · 우편 초과 발송 · 우편 실패 회수+환불 · 중복 틱 무시
  - 클라 QuickJS 236 assert: `requestOpen` 채널(모험/보스만) · 5탭 건수 · `Lv.1 공용 4종` 노출 · 전체/무기/방어구/부위/포션/초기화권 필터 · 상세·세트 합계·보너스 · `EquipCompare` `[장착 중 비교]`(상승/하락/없음/무기/방어구) · 가격·구매 후 잔액·잔액 부족 빨강+잠금(패킷 0) · 수량 1/5/10 합계·버튼 · `sync` 반영 · ESC/E/✕ 닫기 · 도크 라우팅 · **8해상도×8상태 = 64렌더** 겹침 0 · 화면 밖 0 · fill/blit 오류 0 · 셰이더 색 복원
- `python3 rpgshop_rsa_qa/preview.py` → `/workspace/downloads/rpg_shop_RSA_applied_preview.png`
  (1920px 폭: 전사 탭[방어구 · Lv.20 성전 판금 갑옷 선택 · 호버 Lv.15 · 장착 중 Lv.10 비교] + 잡화 탭[중급 체력 물약 ×5] · `rgb<4` 0)
- `KJ_PACK=/workspace/repo/pack/kubejs python3 audit_qa/run_all.py` — **9/9 ALL PASS**
- **적용 안내**: `startup_scripts` 3개(`RpgShop_Shared_v1` · `TownNpc_Shared_v1` · `Menu_Shared_v1`) + server 2개 + client 12개가 바뀌었으므로 **서버·클라이언트 재시작이 필요**하다. 리소스팩 텍스처(`shop_rsa/`)도 클라이언트에 함께 배포된다.
