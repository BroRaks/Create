# 📖 인벤토리 도감 탭 (Codex v1 · 2026-12-21)

NeoForge 1.21.1 / KubeJS 2101.7.2. 인벤토리 7탭 사이드 독(`도감` 탭)의 **도감 화면**이다.
형락님 요청: **"인벤토리 도감탭도 이제 제작해보자 kubejsrpg꺼 참조해서 만들어"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Codex_Shared_v1.js` | **신규 (게임 재시작 필요)** — `global.CodexCore`: 분류 3종 · 직업 필터 7종 · 등급 4단계(일반·고급·희귀·전설) · 공용 검 이름 폴백 · 직업 이름 폴백 · `NO_CRAFT`(제작 차단 무기 71종) · 구역별 몬스터 표(`ZONE_MONSTERS`) · 구역 안내 문구 · `cli` 다리 그릇 |
| `kubejs/client_scripts/Codex_Client_v1.js` | **신규** — 도감 화면 (608×316 · 창 틀·7탭 독·머리띠는 `Menu_Client_v1.js` 와 같은 텍스처·좌표) |
| `kubejs/client_scripts/Menu_Client_v1.js` | **최소 연결 1곳** — `openScreen('codex')` 맨 앞에서 `CodexCore.cli.open()` 이 있으면 넘긴다. 없으면 기존 `도감은 준비 중입니다` 화면 그대로 |
| `docs/codex.md` | 이 문서 |

건드리지 않은 것: `능력치`·`메뉴`·`서버 안내`·`조작 안내`·직업 초기화권 화면, 새 단축키, `PATCH_NOTES.txt`, `AppVersion`, `pack/options.txt`, `pack/mods`, 릴리즈 태그.
철 대검(`kubejs:iron_greatsword`) 없음.

## 여는 법

* 왼쪽 7탭 독의 **`도감`** 탭 (다른 화면에서도 같은 탭 → `MenuCore.cli.openTab('codex')` → `CodexCore.cli.open()`)
* 도감 화면의 왼쪽 독으로 다른 탭(캐릭터·능력치·생활·상점·파티·메뉴)으로 그대로 이동한다.
* 새 단축키 없음. ESC = 닫기 (검색칸에 포커스가 있으면 ESC 한 번은 포커스만 뺀다).

## 화면 구성

설계 좌표 **608×316** = [왼쪽 7탭 독 48] + [창 560×316]. 화면이 작으면 통째로 k 배율 (`Menu_Client` 와 같은 `layout`).
본문 `(60,46) 534×246` — 밝은 베이지/회색 `#A99B84` 바탕 · 잉크 `#453D33` · 세이지 올리브 `#506B3E` 강조.
본문 위쪽 **분류 탭 3종**: `무기 도감` · `직업 · 스킬` · `구역 · 몬스터`.

### ① 무기 도감

* **데이터**: `global.RpgWeapon` (`SHARED_SWORDS` 6종 + `JOB_WEAPONS` 5직업 목록)과 `global.RpgCustomWeapons`(있으면)에서
  화면을 열 때·필터/검색을 바꿀 때마다 **새로 읽는다**. 그래서 다른 스크립트가 `RpgWeapon_Shared_v1.js` 나
  `RpgCustomWeapons_Shared_v1.js` 에 무기를 추가하면(직업별 20종 확장 등) 도감에도 자동으로 들어온다.
  * `RpgCustomWeapons` 는 `WEAPONS`/`ITEMS`/`ALL`/`LIST`/`DEFS`/`WEAPON_LIST`/`CUSTOM_WEAPONS`/`CUSTOM` 배열·맵,
    또는 `{ 'kubejs:아이디': { job, name, grade, attackDamage, attackSpeed } }` 맵을 모두 읽는다.
  * 같은 아이디는 한 번만. 직업은 정의의 `job` → `RpgWeapon.jobOfItem(id)` → 공용 순서로 정한다.
* **왼쪽 분류(필터 7종)** — 전체 · 공용 · 전사 · 도적 · 궁수 · 법사 · 도사 + 각 개수.
  필터를 바꾸면 1페이지로 돌아가고 그 필터의 첫 무기가 선택된다.
* **가운데 목록** — 2열 × 6행 = **페이지당 12칸**, ◀ `n/N` ▶ 버튼 + 마우스 휠.
  칸에는 아이템 실제 아이콘(`renderItem`) · 이름(한국어 클라이언트 이름) · 등급(점+글자) · 직업 · 왼쪽 직업 색 띠.
* **검색칸** — 오른쪽 위 `EditBox` (최대 24자). 이름과 아이디에서 대소문자 무시 부분 일치, 띄어쓰기로 여러 낱말(AND).
  `EditBox.setResponder` 대신 `render()` 에서 `getValue()` 를 읽어 반영한다(안정적). 직업·구역 탭에서는 숨김.
* **오른쪽 상세**
  * 큰 아이콘(2.25배) · 이름(1.2배) · 직업 칩(`전사 전용`/`공용`) + 등급 · 아이템 아이디
  * 기본 성능 2×2: **공격력 · 공격 속도 · 직업 · 등급** — 공격력/공속은 실제 아이템 툴팁 줄(`getTooltipLines`)에서
    `공격력`/`공격 피해`/`Attack Damage`, `공격 속도`/`Attack Speed` 숫자를 읽는다. 읽을 수 없으면 `—`.
    커스텀 무기 정의에 `attackDamage`/`attackSpeed`(또는 `atk`/`spd`)가 있으면 그 값을 먼저 쓴다.
  * 직업 보너스 한 줄 — 대표 직업 무기면 `RRPG 직업 보너스 +N (레벨 보정 별도)` (`RpgJob.JOBS[].weaponBonus`).
  * **스킬 연동** — 그 직업의 패시브(`RpgJob.JOBS[].passive`)와 액티브 스킬 2종(`RpgSkill.forJob`)의 이름·해금 레벨·쿨타임·마나·요약(`effectShort`).
    공용 무기는 `직업 스킬 연동 없음`.
  * **획득 안내** — 바닐라 기본 검 = 기본 제작 / 직업 Lv.1 장비 = 직업 선택 시 1회 지급 / 커스텀 무기 = 드롭·보상 전용 /
    모드 무기 = `NO_CRAFT` 면 `제작 차단 · 드롭·보상 획득`, 아니면 `모드 획득 (드롭·전리품·제작)`.
    둘째 줄에 사용 범위(`전 차원 · 전 직업 공용` 또는 `RRPG에서 {직업} 전용 · 생활 월드는 자유`).
* **등급** — 커스텀 정의 `grade`/`rarity` → 없으면 `ItemStack.getRarity()`(common/uncommon/rare/epic)를
  **일반 · 고급 · 희귀 · 전설** 로 표시한다 (`RpgCustomWeapons.RARITY_LABEL` 과 같은 라벨 · 색은 `Forge_Shared_v5.js` 등급 색 계열의 밝은 종이용 글자색).
* **확장 무기 반영**: `32a8b57` 의 커스텀 RPG 무기 49종(도적·궁수·법사·도사 각 20종 — `RpgCustomWeapons_Shared_v1.js`)은
  `RpgWeapon.JOB_WEAPONS` 에도 들어 있어 도감에 자동으로 172종(공용 6 · 전사 86 · 도적 20 · 궁수 20 · 법사 20 · 도사 20)이 뜨고,
  이름·등급·공격력/공속(`atk`/`spd`)은 `RpgCustomWeapons.WEAPONS` 정의에서 읽는다.

### ② 직업 · 스킬 도감

* **데이터**: `global.RpgJob.JOBS` · `global.RpgSkill` (`forJob`/`SKILLS`) · 현재 직업은 `global.RpgLevel.cli.state()`.
* 왼쪽 직업 목록 5종(현재 직업이면 `현재` 표시).
* 오른쪽: 직업 이름·역할·`현재 직업` 칩(또는 `직업 초기화권으로 변경`) · 주요 스탯 · 대표 무기 · 마나 ·
  패시브 상자 · Lv.1 장비 세트 · 액티브 스킬 카드 2장.
* 스킬 카드: 이름 · `Lv.1`/`Lv.5` 칩 · 발동 조건(`triggerShort`) · 설명(`effectLong`, 세 줄을 넘으면 `effectShort` 로 대체) ·
  `쿨타임 N초 · 마나 N` · `계수 %` · 지속·반경·넉백·감소 등(`RpgSkill` 수치 그대로).
* 바닥: `모든 스킬은 RRPG 전용 · 직업 변경 시 스탯 포인트 무료 초기화`.

### ③ 구역 · 몬스터 도감

* **구역·장소**: `global.RRPGWorld.ZONES` · `POIS` 를 런타임에 읽는다(안전지대 + 1~4구역, 사냥터·포탈·마을·보스 입구와 설명·좌표·레벨).
  RRPGWorld 가 없을 때만 `Codex_Client` 안의 같은 값 폴백.
* **몬스터**: `Codex_Shared.ZONE_MONSTERS` — **실제 스폰 스크립트 값만** 적는다.
  현재 RRPG 차원은 자연 스폰이 차단(`InControl spawn.json` 규칙 3·4 + `RpgModSpawnBlock_Server_v1.js`)되고
  `RRPG_MeadowMushroomSpawn_Server_v1.js` 가 초원(1구역) 안전지대 밖에만 **포자쟁이 2종**을 소환한다.

| 몬스터 | 엔티티·변형 | 성향 | 레벨 | 체력·공격·방어·속도·추적 | 소환 |
|---|---|---|---|---|---|
| 갈색 포자쟁이 | `minecraft:zombified_piglin` CustomName `갈색 포자쟁이` (EMF 자체 버섯 몹) | 중립(먼저 공격 안 함 · 햇빛/불 면역) | Lv.1~4 | 24 · 3 · 0 · 0.2 · 24칸 | 5초마다 1마리 · 초원 전체 24 · 주변 6 · 간격 16칸 · 26~44칸 링 |
| 붉은 포자쟁이 | `minecraft:husk` CustomName `붉은 포자쟁이` (EMF 자체 버섯 몹) | 선공(HOSTILE · 햇빛에 타지 않음) | Lv.2~4 | 18 · 2 · 0 · 0.2 · 32칸 | 30초마다 1마리 · 초원 전체 3 · 주변 1 · 붉은끼리 32칸 · 갈색과 12칸 · 20~30칸 링 |

* 2~4구역은 아직 전용 배치 몬스터가 없다 → 화면에 `전용 배치 몬스터 없음` + 자연 스폰 차단 안내를 그대로 보여 준다.
  (없는 몬스터·보스·수치를 지어내지 않는다. 나중에 스폰 스크립트가 생기면 `ZONE_MONSTERS` 에 추가한다.)
* 바닥: `RRPG 몹은 구역 레벨(Lv.1~20)로 강해지고, 잡으면 RPG 경험치 획득` (`RpgLevel_Shared_v1.js`).

## 유지보수 메모

* `RpgWeapon_Shared_v1.js` 무기 목록을 바꾸면 도감은 자동 반영(수정 불필요). 단 `NO_CRAFT` 를 쓰는 모드 무기는
  `NoGearCraft_Client_v1.js` 의 `BLOCKED` 가 바뀔 때 `Codex_Shared_v1.js#NO_CRAFT` 도 함께 맞춘다 — `codex_qa` 가 대조해 알려 준다.
* `RRPG_MeadowMushroomSpawn_Server_v1.js` 수치를 바꾸면 `Codex_Shared_v1.js#ZONE_MONSTERS` 도 함께 맞춘다 — `codex_qa` 가 상수·소환 NBT 와 대조한다.
* `Codex_Shared_v1.js` 는 startup 스크립트라 게임을 **재시작**해야 바뀐다. `Codex_Client_v1.js` 는 `F3+T` 리로드로 반영된다.

## QA

```
KJ_PACK=work/Create_codex/pack/kubejs python3 codex_qa/run_qa.py     # 415/415 PASS
KJ_PACK=work/Create_codex/pack/kubejs python3 audit_qa/run_all.py    # 9/9 PASS (Rhino 파스 110파일 0오류 · 로드 스모크 client 69 PASS)
KJ_PACK=work/Create_codex/pack/kubejs python3 codex_qa/preview.py    # 미리보기 (downloads/도감탭_*.png)
```

* `codex_qa/run_qa.py` — 정적(분류·필터·등급·톤·훅 1곳·새 단축키 없음·금지 항목·Rhino 규칙) ·
  데이터(`NO_CRAFT` ↔ `NoGearCraft` ∩ 무기 · 몬스터 수치 ↔ 스폰 스크립트 상수·소환 NBT · `ZONE_LEVELS`) ·
  무기 탭(필터 7종 전환·검색 영문/한글/없음/지우기·페이지 버튼/휠/끝·셀 선택·상세) ·
  동적 로딩(`RpgWeapon.JOB_WEAPONS` 나중 추가 · `RpgCustomWeapons` 배열/맵 · 중복 0 · 제거 시 복귀) ·
  확장 커스텀 무기 상세(`kubejs:kagura_dagger` = 제사의 춤검 · 전설 · 9.4/2.8 · 직업별 20종 이상) ·
  직업 탭 5직업 전부(글자 잘림 없음) · 구역 탭(안전지대·4구역·POI 동적·포자쟁이 2종·몬스터 없는 구역) ·
  화면 동작(검색칸 좌표·포커스·타이핑·백스페이스·ESC 두 번·독 탭 이동·닫기·480×270 축소·클릭 영역 캔버스 안·Menu_Client 폴백).
* `codex_qa/preview.py` — `menu7_qa/preview.py` 렌더 엔진 + 모드/커스텀 아이콘(`pack/kubejs/assets` · `/workspace/tmp/weaponlock/mods_all`).
  코드 재현 이미지(인게임 스크린샷 아님). 미리보기 목의 등급·툴팁 수치는 `codex_qa/names.js` (실제 게임은 `getRarity()`/`getTooltipLines()` + `RpgCustomWeapons` 정의).
  * `downloads/도감탭_무기_미리보기.png` (도적 필터 · 확장 커스텀 무기 「제사의 춤검」 선택)
  * `downloads/도감탭_직업스킬_미리보기.png` (전사)
  * `downloads/도감탭_구역몬스터_미리보기.png` (1구역 초원)
  * `downloads/도감탭_무기_전사_미리보기.png` · `downloads/도감탭_무기_전체_미리보기.png` · `downloads/도감탭_무기_검색_미리보기.png` (보너스)
* 미검증: 실제 NeoForge 클라이언트에서의 인게임 확인(EditBox 한글 입력·툴팁 읽기·아이콘 렌더). `menu7_qa/run_qa.py` 의
  5건 실패(`Menu_Client 8자리 색 |0` · 카드 12개 · 능력치 글자 3건)는 이 작업 전 `main` 기준선부터 있던 것으로, 도감 훅과 무관하다.
