# 🏷️ /이름변경 — 손에 든 아이템 이름 변경 (ItemRename v2 · 모노 다크 글래스)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준.
(2026-12-19 형락님 요청 — "예전 모루 못쓰면서 템이름 바꾸는거 못하는데 따로 바꿀 /이름변경 치면 UI 떠서 거기에 글자적으면 바뀌는거 하자")

바닐라 모루(`AnvilMenu`)가 서버에서 막혀 있어 아이템 이름을 바꿀 수 없게 된 자리를 대신하는
**전용 이름 변경창**입니다. `/이름변경` 을 치면 **모노 다크 글래스**(RS-A · PF-C · AT-B v2 디자인 언어 —
반투명 옵시디언 유리 + 1px 하이라이트 보더, `rename_glass` 텍스처)의 작은 모달이 뜨고,
입력칸에 글자를 적으면 바뀔 이름이 바로 미리 보이고 Enter 또는 [변경하기] 로 적용합니다.

**2027-01-02 (v2)** — 남은 양피지 화면 모노 다크 글래스 통일: 옛 `party_parchment` 의존을 걷어내고
전용 `assets/kubejs/textures/gui/rename_glass/` 17장(Phosphor 아이콘 8종 · 9-slice 유리 8종 · 배지 2종 ·
닫기 2종 · 글로우)으로 전면 리뉴얼. 기능·패킷·입력·미리보기·적용/초기화/취소는 100% 그대로.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/ItemRename_Shared_v1.js` | 채널(`ir:open`·`ir:act`·`ir:result`) · 동작 이름 · 이름 정리(`cleanName`, 32자) · `esc/unesc` |
| `kubejs/server_scripts/ItemRename_Server_v1.js` | `/이름변경 [새이름]` 명령 · 세션·토큰 검증 · `DataComponents.CUSTOM_NAME` 설정/제거 · 인벤토리 동기화 |
| `kubejs/client_scripts/ItemRename_Client_v1.js` | v2 — 이름 변경 모달 (320×220) · `EditBox` · 미리보기 · 단추 · **모노 다크 글래스** (`rename_glass` 텍스처 · `rawBlit` 블렌드 가드) |
| `kubejs/assets/kubejs/textures/gui/rename_glass/*.png` | 17장 + `CREDITS.txt` — 옵시디언 유리 9-slice(win9·card·field·slot·btn 3종·btnOff·btnOn/Hov·btnGold/Hov·closeC/Hov·pillGold/pillOff) · `icons.png`(512×64 · Phosphor 8종) · `glow.png` — 8-bit RGBA · 완전 검정 0 · rgb<4 0 |

> `startup_scripts` 가 바뀌므로 이 배포를 받은 뒤 게임을 **재시작**해야 합니다.
> KubeJS 는 접속만으로 `startup_scripts`·`client_scripts` 를 내려 주지 않습니다 — 런처 패치로 각자 받습니다.

## 모노 다크 글래스 (v2 · 2027-01-02)

* 설계 좌표는 그대로 **320×220** (GUI 논리 픽셀 1:1). 640×360 이상이면 1:1, 작은 화면은 통째로 `k = min((sw-12)/320, (sh-8)/220)` 로 축소(최소 0.45).
* **팔레트** — 옵시디언 유리(12,13,17 · 90%) + 1px 흰 하이라이트 보더(22%) + 안쪽 헤어라인 · 글자 `#F2F5FA` / `#AEB8C6` / `#7C8796` ·
  **에메랄드 `#34D399`**(변경하기 버튼·입력칸 포커스 링·바뀔 이름 미리보기) · **골드 `#F0C878`**(커스텀 이름 배지·현재 이름·초기화 버튼) ·
  **레드 `#FF7A70`**(오류 안내·글자 수 초과). 배경은 화면 전체 어둠 베일(`0xC0060810`).
* **구성** — 머리말: 연필 유리 타일 + `아이템 이름 변경`(1.5배) · 설명 · [커스텀 이름(골드)/기본 이름(중립)] 알약 · 닫기(✕ 유리 단추) ·
  아이템 카드: 유리 슬롯(아이콘 2배 · 은은한 에메랄드 글로우) + 기본 이름 · 현재 이름 · 바뀔 이름 3줄 ·
  입력칸: 유리 홈 + 포커스 에메랄드 더블 링 + `새 이름` + `n / 32`(최대면 레드) ·
  안내줄: info/warn Phosphor 아이콘 + 문구 · 단추: [초기화(골드 소프트)] [취소(고스트)] [변경하기(에메랄드 · 활성 시 글로우 · 호버 밝아짐)] ·
  꼬리말: `Enter 적용 · ESC 닫기`.
* **블렌드 가드** — 모든 `blit` 은 `rawBlit` 하나만 지납니다: `RenderSystem.enableBlend()` + `defaultBlendFunc()` +
  `setShaderColor(1,1,1,1)` → (틴트가 있으면 `setShaderColor(틴트)`) → `g.blit` 11인자 → `finally` 로 이전 셰이더 색 복원.
  아이콘·글로우는 흰 텍스처를 셰이더 색으로 틴트합니다.
* **폴백** — 텍스처가 없거나 `RenderSystem` 이 없어도 fill 그리기로 그대로 동작합니다(검정 뭉개짐 방지).
  `TEXDEF`(17항목 · size · corner) · `ICON_IDX`(8칸) 는 `rename_glass_art/build_textures.py` 의 `ICONS` 와 짝입니다.
* **기능 불변** — 패킷(`ir:open`·`ir:act`·`ir:result`)·서버 검증·EditBox 최대 32자·포커스·Enter 적용·초기화/취소/ESC/✕·
  busy 4초 타임아웃·다른 화면 전환 시 close·클릭 영역 kind(`close`·`cancel`·`reset`·`apply`) 모두 v1 과 같습니다.

## 조작

```
/이름변경                이름 변경창 열기 (손에 든 아이템 기준)
/이름변경 전설의 철 검    창 없이 바로 적용 (공백 포함 · greedyString)
```

창 안:

```
입력칸에 입력     한글·영문 모두 가능 · 최대 32자 · 바뀔 이름 실시간 미리보기
Enter             변경하기와 같음 (바로 적용)
ESC · ✕ · [취소]  닫기 (세션 정리)
[초기화]          DataComponents.CUSTOM_NAME 을 제거해 원래 이름으로 되돌리기
[변경하기]        입력한 이름 적용
```

- 기본 이름(커스텀 없음) 아이템은 입력칸이 비어 있고, 커스텀 이름이 있는 아이템은 **현재 커스텀 이름이 미리 채워진다**.
- 손에 아무것도 들지 않았으면 채팅으로 `[이름변경] 손에 아이템을 들고 사용해 주세요.` 만 안내합니다.

## 이름 규칙 (`ItemRenameShared.cleanName`)

1. `§` 서식 코드(`§a`·`§l` …)와 홀로 남은 `§` 제거
2. `&` 색상 코드(`&a`·`&l`·`&#RRGGBB`) 제거
3. 제어문자(`\n`·`\r`·`\t`·NUL·DEL …) → 공백 (툴팁 줄 위조 방지)
4. 연속 공백 하나로 · 앞뒤 공백 정리
5. 최대 **32자** (서로게이트 쌍을 자르지 않는 코드 포인트 기준)
6. 정리 후 빈 문자열이면 적용하지 않는다 (`이름을 입력해 주세요.`)

바뀐 이름이 기본 이름과 같으면 `CUSTOM_NAME` 을 벗겨 원래 이름으로 되돌립니다(바닐라 모루와 같은 결과).

## 1.21.1 컴포넌트 호환성 (실물 jar `javap` 검증)

`neoforge 21.1.268` / Mojang 1.21.1 클래스 바이트코드로 확인한 시그니처:

- `DataComponents.CUSTOM_NAME` : `DataComponentType<Component>`
- `ItemStack.set(DataComponentType<T>, T) → T` (이전 값) · `ItemStack.remove(DataComponentType<T>) → T`
- `ItemStack.has(DataComponentType<?>) → boolean` · `ItemStack.get(DataComponentType<T>) → T`
- `ItemStack.getHoverName() → Component` — `CUSTOM_NAME` 이 있으면 그것, 없으면 `ITEM_NAME` → 기본 이름
- `Component.literal(String) → MutableComponent`

서버는 `DataComponents.CUSTOM_NAME` 에 `Component.literal(이름)` 을 넣고(또는 `remove`),
바뀐 스택을 `getHoverName()` 으로 되읽어 확인합니다. 바닐라 모루와 같은 자리·같은 방식입니다.

### 강화(`+5`)·등급·각인 툴팁과의 호환

- 강화 수치(`fsys_enh`) · 등급(`fsys_grade`) · 각인 6칸(`fsys_seal1~6`) · 잠금(`fsys_lock`) 은
  `minecraft:custom_data` 에 따로 저장됩니다. 이름 변경은 `CUSTOM_NAME` 만 건드리므로 **그대로 보존**됩니다.
- `Tooltip_Client_v1.js` 는 `st.getHoverName().getString()` 을 읽고 강화 단계는 `custom_data` 에서 읽어
  `"+5 " + 이름` 으로 그립니다 → 이름을 바꾼 장비는 툴팁 카드 제목이 `+5 전설의 철 검` 처럼 나옵니다.
- 툴팁 캐시 키(`stackKey`)에 컴포넌트 문자열이 들어가 있어 이름을 바꾸면 캐시도 새로 잡힙니다.
- `Mail_Shared_v1` · `TradeAuction_Shared_v1` 은 `custom_name` 컴포넌트를 `displayPlan` 으로 보존·복원하므로
  이름을 바꾼 아이템을 우편·거래로 보내도 이름이 유지됩니다.

> 참고 ①: `Shop_Server_v12` 의 `hasValuableComponents` 는 `custom_name` 이 붙은 스택을 일반가 매입에서 제외합니다
> (인챈트·각인 같은 값어치 있는 데이터가 일반가로 팔려 사라지는 것을 막는 기존 규칙). 이름을 바꾼 일반 아이템은
> 일반 상품으로는 팔리지 않습니다.
> 참고 ②: `ItemCleanup_Server_v1` 은 `CUSTOM_NAME` 이 붙은 바닥 아이템을 귀중품으로 보고 청소하지 않습니다.

## 검증 (서버)

창을 열 때 서버가 플레이어별 세션을 하나 만들고, 적용 요청이 오면 다시 확인합니다.

- 세션 유효 시간 **5분** (`SESSION_MS`), 일회용 토큰(적용 성공 시 삭제)
- 그사이 **손에 든 아이템이 바뀌지 않았는지**: 슬롯 번호(`inventory.selected`) · id · 개수 ·
  `CUSTOM_NAME` 을 뺀 나머지 컴포넌트 문자열이 열 때와 같은지 비교
- 실패하면 `ir:result ok=0` 으로 창 안 빨간 줄에 안내하고, 아이템은 건드리지 않습니다.
  예) `손에 든 아이템이 바뀌었습니다. 다시 /이름변경 을 입력해 주세요.`
- 성공하면 `inventory.setChanged()` + `containerMenu` · `inventoryMenu` `broadcastChanges()` 로 동기화하고,
  채팅에 `[이름변경] 아이템 이름을 「전설의 철 검」으로 바꿨습니다.` 를 보냅니다.
- `PlayerEvents.loggedOut` 에서 세션을 정리합니다.

## 패킷

| 채널 | 방향 | 내용 |
|---|---|---|
| `ir:open` | 서버 → 클라 | `token` · `itemId` · `count` · `baseName` · `currentName` · `hasCustom` · `maxLen` |
| `ir:act` | 클라 → 서버 | `act`(`apply`·`reset`·`close`) · `token` · `name`(apply) |
| `ir:result` | 서버 → 클라 | `ok`(`1`/`0`) · `msg` · `act` |

문자열 칸은 `esc()` 로 `%`·`|`·`~` 를 감싸고 `§` 서식 코드를 지웁니다.
클라이언트는 받은 기본 이름을 자기 언어로 보정합니다(서버 `getHoverName()` 은 영어일 수 있어
손에 든 스택의 `CUSTOM_NAME` 을 뺀 복사본에서 한국어 이름을 읽음).

## QA

- `itemrename_glass_qa/qa.py` — 모노 다크 글래스 v2 전수 QA (`KJ_PACK=<repo>/pack/kubejs`)
  - 텍스처 17장 규격(8-bit RGBA · 완전 검정 0 · rgb<4 0 · 크기/코너 == TEXDEF · ICONS == ICON_IDX)
  - 정적: esprima · Rhino 규칙 · 8자리 색 `| 0` · `g.blit` 은 `rawBlit` 안 1곳뿐 · 블렌드 가드 토큰 · 옛 `party_parchment` 잔존 0 ·
    `PATCH_NOTES.txt`·서버·startup·다른 UI 파일 무변경
  - QuickJS 클라: 기능 100% 보존(입력·미리보기·Enter·초기화·취소·ESC·✕·실패 문구·이름 정리·빈 이름·busy 타임아웃·작은 화면·32자) +
    8해상도 × 8상태 = 64렌더 클릭/글자 겹침 0 · 창/화면 밖 0 · rawBlit 11인자 · 셰이더 색 복원 + 텍스처/RenderSystem 없음 폴백
  - 실제 op 렌더 프리뷰 → `/workspace/downloads/rename_glass_preview.png` (rgb<4 0)
- 팩 전체 `audit_qa/run_all.py` → 9/9 ALL PASS
- (v1 시절) `itemrename_qa/run_qa.py` · `preview_itemrename.py` — 양피지 시절 검사·미리보기(이력)
