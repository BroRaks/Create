# 서버 틱 부하 전수 점검 · 경량 최적화 (2027-01-01)

`pack/kubejs/server_scripts/` 120개 파일 전체에서 **틱 이벤트**(`ServerEvents.tick` · `LevelEvents.tick` · `PlayerEvents.tick`)와
**초고빈도 이벤트**(`EntityEvents.spawned` · `checkSpawn` · `beforeHurt` · `afterHurt` · `death` · `NativeEvents.onEvent`)를 전수 스캔하고,
보스전·다인전에서 실제로 커지는 병목만 골라 **동작이 100% 같은(무변경 동등성) 경량 최적화 6곳**(5개 파일)을 적용했다.

- 새 명령어·새 아이템·새 태그·새 패킷 없음
- `startup_scripts/` 무변경 → **`/reload` 로 반영 가능(서버 전체 재시작 불필요)**
- 릴리즈 태그·`PATCH_NOTES.txt` 무변경

---

## 1. 전수 스캔 결과

| 등록 | 횟수 | 파일 수 |
|---|---:|---:|
| `ServerEvents.tick` | 54 | 53 |
| `LevelEvents.tick` (보스 차원 전용) | 1 | 1 (`RpgBossPartyScale_Server_v1.js`) |
| `PlayerEvents.tick` | 13 | 13 |
| `EntityEvents.spawned` | 29 | 28 |
| `EntityEvents.checkSpawn` | 4 | 4 |
| `EntityEvents.beforeHurt` | 10 | 10 |
| `EntityEvents.afterHurt` | 5 | 5 |
| `EntityEvents.death` | 13 | 12 |
| `NativeEvents.onEvent` (NeoForge 훅) | 68 | 41 |
| `level.getAllEntities()` 호출 | 33 | 22 |
| `persistentData` 참조 | 582 | 62 |
| `JSON.parse/stringify` | 34 | 9 |
| 정규식 (`new RegExp` · `.match(/…/)` 등) | 92 | 34 |

핸들러 본문 169개를 기계적으로 추출해 본문 길이·`try/catch` 수 · 문자열 변환 · 배열/객체 할당 · `persistentData` · `getAllEntities` · `sendData` · 틱 주기(`% N === 0`)를 계측했다.

**결론(요약)**
- **틱 핸들러 안에서 매 틱 `JSON.parse` · 정규식을 도는 곳은 0곳.** (`JSON.parse` 는 전부 저장/로드 시점 — 낚시 대회 로드처럼 활성 상태에서만 매 틱 1회 파싱)
- 병목은 **"매 틱 × 전 플레이어"** 와 **"주기마다 전 차원 `getAllEntities()` 스캔"** 두 패턴에서 나온다.
  싱글 플레이 때는 작게 보이지만 **다인전(파티 4~8인)** 이면 정확히 인원수·개체 수에 비례해 커진다.
- 공통 헬퍼(`playersOf`, `collectInto`, `hasTag`, `entityDimId`)가 KubeJS `Iterable` 래퍼를 안전하게 읽으려고 **호출마다 iterator + 새 배열**을 만든다. 이 자체는 `get(i)` O(n²) 함정을 피하려는 의도된 비용이라 건드리지 않고, **호출 횟수**를 줄이는 쪽으로만 손봤다.

### 한눈에 본 고빈도 핸들러 (본문 100줄 이상)

| 파일 | 등록 | 비고 |
|---|---|---|
| `Life_Server_v6.js` | `ServerEvents.tick`(3387) | 매 틱 `processPendingActions()`, 20틱마다 위치공유(`shareTick`) + 탐험 거리(`exploreTick`, 플레이어당 객체 2개 할당) |
| `RRPG_Server_v1.js` | `ServerEvents.tick`(5032) | 분할 섬 생성이 없으면 첫 줄에서 종료. 플레이어 틱(`rrpgOnPlayerTick` 5278)이 1초마다 전 차원 정리를 부른다 |
| `RpgLevel_Server_v1.js` | `ServerEvents.tick`(1343) | 20틱마다 `syncMobs`(rrpg + rrpg_boss 전 개체 스캔), 100틱마다 `sweepMobs` |
| `Forge_Server_v9.js` | `PlayerEvents.tick`(3663) | 플레이어당 10틱마다 `refreshPlayer` → `gearBonus` 가 장비 6칸 `stateOf()` |
| `RpgBossSpore_Server_v1.js` | `ServerEvents.tick`(3105) | 매 틱 슬롯 2개(normal·hard)를 번갈아 바인딩, 슬롯마다 `playersOf()` 배열 새로 만듦 |
| `RRPG_MobSpawner_Server_v1.js` | `ServerEvents.tick`(1060) | 0.5초 aggro 스캔 · 2.5초 양 차원 정리 · 5초 sweep · 2초 스폰 |
| `RpgDamageNum_Server_v1.js` | `ServerEvents.tick`(707) | 매 틱 × 전 플레이어 × 직업 스킬 전체 쿨타임 키 조회 |
| `RpgCombatHud_Server_v1.js` | `ServerEvents.tick`(299) | **매 틱 × 전 플레이어** HUD 서명·패킷 계산 (아래 TOP 1) |
| `Fishing_Server_v1.js` | `ServerEvents.tick`(2249) | 매 틱 `safetyTick`·`hookWatchTick`(전 플레이어 인벤 확인)·`contestTick` |
| `TownNpc_Server_v1.js` | `ServerEvents.tick`(540) | 5초마다, RRPG 차원에 플레이어가 있거나 첫 부팅일 때만 |
| `ItemCleanup_Server_v1.js` | `ServerEvents.tick`(792) | 카운트다운만. 정리는 15분마다 |

---

## 2. 병목 TOP 5

### TOP 1 — `RpgCombatHud_Server_v1.js` : 매 틱 × 전 플레이어 HUD 재계산 (다인전 비용 = 인원수 × 20/초) — **적용**
- `ServerEvents.tick` 이 **주기 분기 없이 매 틱** 전 플레이어를 돌며 `pushPlayer()`.
- `pushPlayer` → `packetOf()` 와 `sigOf()` 가 **같은 계산을 두 번씩** 했다:
  - `skillListOf()` 2회 = `S.allForJob()`(32~64개 배열 새로 생성) + `S.commonSkills()`(전체 스킬 표 128+ 순회) 각 2회
  - 보유 스킬마다 `S.atLevel(sk, lv)` **사본 객체 복사** 2회 · `persistentData.getLong('raks_skill_cd_'+id)` 2회 · `investedLevelOf` 2회
  - 패킷 객체(`s0..s4`, `sNrem/cd/lv` 키 20개+)를 **매 틱 만들어 놓고** 서명이 같으면 버림
- 8인 · 보유 스킬 10개 기준 1초에 `atLevel` 사본 1,600개, `allForJob` 160회, `persistentData` 조회 약 9,100회.

### TOP 2 — `RpgDamageNum_Server_v1.js` : 매 틱 × 전 플레이어 × 직업 스킬 전체 쿨타임 스캔 — **부분 적용(캐시·할당 제거)**
- 매 틱 직업이 있는 모든 플레이어(생활 월드 포함)에 대해 `S.allForJob(job)` 배열을 새로 만들고,
  스킬 수만큼 `'raks_skill_cd_' + id` 문자열 결합 + `persistentData.getLong` 을 했다.
- `noteMana()` 는 매 틱 `MANA_LAST[uid] = { v, tick }` 새 객체 할당.
- `onPreHigh()` 는 **모든 피해 이벤트마다** `Object.keys(PRE_HI).length > 200` 로 키 배열을 통째로 만들었다.
- 남은 비용: 스킬 수만큼의 `getLong` 읽기 자체는 동작 동일성을 위해 그대로(아래 §5 추천 ⑵).

### TOP 3 — `RRPG_Server_v1.js` `rrpgSweepPlaza()` : RRPG 차원 플레이어 수만큼 1초마다 전 차원 `getAllEntities()` — **판정 순서 최적화 적용**
- `rrpgOnPlayerTick` 이 플레이어 나이 `% 20 === 0` 마다 호출 → **플레이어 4명이면 1초에 4번** 같은 섬 전체를 스캔.
- 기존 순서: 개체마다 `rrpgIsPlayerEntity` → `rrpgEntityId`(`String(ent.type)`) → `rrpgIsHostile` → `rrpgIsDummyTagged(태그 iterator)` 를 **전부 계산한 뒤에야** 좌표로 안전구역 판정.
  섬 전역의 몹·동물·아이템·투사체 수백 개가 매 스캔마다 타입 문자열을 만들었다.
- 중복 스캔 자체(플레이어 수만큼) 는 동작을 바꾸지 않고 줄일 수 없어 남겨 두고 §5 추천 ⑴로 기록.

### TOP 4 — 보스 차원 태그 판정 `getTags()` · iterator 반복 — **적용 (2개 파일)**
- `RpgBossPartyScale_Server_v1.js` `isBossEntity()` : `LevelEvents.tick(kubejs:rrpg_boss)` 20틱마다 **보스 차원 전 개체**에 대해
  제외 태그 3개 + 보스 태그 4개 = 최대 **7번** `getTags()` + iterator 새로 생성.
- `RpgBossDpsMeter_Server_v1.js` `isBossEntity()` : 보스가 피해를 받을 때마다(afterHurt) 제외 4 + 보스 6 = **최대 10번** `getTags()` + iterator.
  쫄·투사체·경험치 구슬이 많은 보스전에서 타격 수 × 10회.
- 두 함수 모두 판정 결과(제외 태그가 있으면 false, 보스 태그가 있으면 true, 앞 64개까지만 검사)는 그대로 두고 **태그 목록을 한 번만 순회**하도록 바꿈.

### TOP 5 — 주기적 전 차원 스캔 묶음 (이번에는 손대지 않음 — §5)
| 위치 | 주기 | 하는 일 |
|---|---|---|
| `RRPG_MobSpawner_Server_v1.js` `aggroNaturalistZoneMobs` | 0.5초 | rrpg 차원 전 개체 `String(ent.type)`, 곰·멧돼지 속성 보정 |
| 같은 파일 `purgeBothDims` / `sweep` | 2.5초 / 5초 | rrpg + rrpg_boss 전 개체가 허용 개체인지 태그 재판정 |
| `RpgLevel_Server_v1.js` `syncMobs` | 1초 | rrpg + rrpg_boss 전 몹 `persistentData` 3~4회 + `setCustomNameVisible(false)` 무조건 호출 + 플레이어별 정렬·문자열 |
| LifeBlock 8개(`Aquamirae` … `QliphothAwakening`) | 2.5초 | **8개 파일이 각각** 생활 월드 3종 전 개체 스캔 + `String(ent.type)` 파싱 |
| `Forge_Server_v9.js` `refreshPlayer` | 0.5초/플레이어 | 장비 6칸 `stateOf()` (NBT 태그 9종 조회 + 슬롯 문자열 파싱) |
| `RpgBossSpore_Server_v1.js` `tickIdle` | 매 틱 × 슬롯 2 | 슬롯마다 `playersOf()` 배열 새로 만듦(대기 중에도 40배열/초) |
| `Fishing_Server_v1.js` `hookWatchTick` | 매 틱 | 전 플레이어 `uuidOf` + 낚싯대 카테고리 확인 |
| `RpgLevel_Server_v1.js` `syncMobs` | 1초 | (위 표 참고) |

---

## 3. 적용한 최적화 (5개 파일 · 6곳 · 동작 무변경)

### S1. `RpgCombatHud_Server_v1.js` — 매 틱 HUD 동기화의 중복 계산 제거
- `pushPlayer()` 가 직업·레벨·차원·마나최대·보유 스킬 목록을 **한 번만** 읽어 `sigOf()` · `packetOf()` 에 넘긴다.
  (예전: `packetOf` 와 `sigOf` 가 각각 `skillListOf` · 쿨타임 조회 · 투자 레벨 조회를 두 번 했다)
- `RAW_LIST_CACHE` : 직업별 원본 스킬 목록(직업 트리 + 전 직업 공통)은 정적 표라 한 번만 만든다.
- `EFF_CACHE` : `S.atLevel(sk, lv)` 사본은 **스킬·레벨만으로 결정되는 순수 계산**이라 `'스킬id@레벨'` 로 캐시(최대 128스킬 × 5레벨).
- 서명이 이전과 같으면 **패킷 객체를 아예 만들지 않는다**(예전엔 만들고 버렸다).
- 서명 문자열·패킷 필드·전송 시점(힘/변경 시에만)은 예전과 100% 동일.

### S2. `RpgDamageNum_Server_v1.js` — 매 틱 쿨타임 스캔 캐시 + 마나 기록 재사용 + 매 타격 배열 할당 제거
- `JOB_CD_CACHE` / `jobCdListOf` / `cooldownEndOfKey` : 직업별 `{ 스킬 id, persistentData 키 }` 목록을 한 번만 만들어 매 틱·매 스킬 문자열 결합 제거. 조회 키·횟수·순서 동일.
- `noteMana()` : 매 틱 새 `{ v, tick }` 객체 대신 기존 기록의 `v` · `tick` 만 갱신(직전 값은 지역 변수에 보관해 비교 순서 동일).
- `onPreHigh()` : `Object.keys(PRE_HI).length > 200` → 카운터 `PRE_HI_N` (신규 키 +1, `onPreLow` 삭제 −1, 정리 루프 삭제 −1). 200 초과 시 500ms 지난 항목 정리 규칙 동일.

### S3. `RpgBossPartyScale_Server_v1.js` — `isBossEntity()` 태그 1회 순회
- 제외 태그(3) · 보스 태그(4) 를 따로 `hasTag()` 하던 것을 `getTags()` 한 번 + iterator 한 번 순회로.
  앞 64개 제한, 제외 우선, 예외 시 false — 전부 동일.

### S4. `RpgBossDpsMeter_Server_v1.js` — `isBossEntity()` 태그 1회 순회 (S3과 같은 방식)
- 보스 타격(afterHurt)마다 최대 10회 → 1회.

### S5. `RRPG_Server_v1.js` `rrpgSweepPlaza()` — 좌표 선판정
- 안전구역(원 + 섬 형태 체크) 밖 개체는 `rrpgIsPlayerEntity` · `rrpgEntityId`(`String(ent.type)`) · `rrpgIsHostile` · `rrpgIsDummyTagged` 를 **호출하기 전에** 거른다.
- 조건 결합 순서만 바꾼 것이라 버려지는 개체 집합은 완전히 같다.

---

## 4. QA (전부 PASS)

### 정적·로드 점검 — `audit_qa/run_all.py` : **9/9 ALL PASS**
(Rhino 파스 · 재선언 · 블록 스코프 var · 규칙 린트 · 이벤트 이름 · 아이템/블록/태그 id · 채널 · 로드 스모크 client/server)
작업 트리 `pack/kubejs` 기준: `KJ_PACK=…/pack/kubejs python3 audit_qa/run_all.py`

### 전/후 동등성 + 벤치 — `tick_audit_work/qa/run_all.py` : **4/4 ALL PASS**
실제 스크립트 원문(OLD = `origin/main`, NEW = 작업 트리)을 QuickJS 목 위에서 구동해
`Date.now` · `Math.random` 을 고정한 같은 시나리오로 **전송 패킷·버림 개체·판정 결과**를 바이트 비교하고,
목 호출 횟수·실행 시간을 측정했다.

| 곳 | 동등성 결과 | 전 → 후 (계측) | 실행시간 (QuickJS, 상대값) |
|---|---|---|---|
| S1 `RpgCombatHud` | 패킷 12건 완전 일치 | 2000틱×8인: `atLevel` 320,000→40 · `allForJob` 32,000→4 · `commonSkills` 32,000→4 · `persistentData` 1,828,010→952,402 | 3.38s → 0.51s (**약 6.6배**) |
| S2 `RpgDamageNum` | `raks:dmg_num` 패킷 86건 완전 일치 | 1500틱×8인: `allForJob` 12,000→4 · `persistentData` 408,000(동일) · 틱당 객체 할당 감소 | 0.249s → 0.174s (약 1.4배) |
| S3 `RpgBossPartyScale` | 400틱 보스 판정·`checkBoss` 진입 개체 동일(`100~103`) | 400틱: `getTags`/iterator 1,740→400 (**4.35배↓**) · 200스캔 벤치 17,400→4,000 | 0.035s → 0.019s |
| S4 `RpgBossDpsMeter` | 보스 딜 패킷 6건 완전 일치 | 120타격: `getTags`/iterator 720→120 (**6배↓**) · 3000타격 벤치 18,000→3,000 | 0.042s → 0.015s |
| S5 `rrpgSweepPlaza` | 버린 개체 35개 완전 일치(282개 중) | 1스캔 `ent.type` 읽기 560→98 · 300스캔 147,670→9,070 (**16배↓**) | 0.227s → 0.040s (**5.7배**) |

※ QuickJS 목 실행 시간은 절대 ms 가 아니라 **전/후 상대 비교용**이다. 실제 서버(Rhino + JVM)에서도 비용의 원천(할당 수·JNI 호출 수)이 같은 비율로 줄어든다.

---

## 5. 손대지 않은 것 · 추천 후속 (정직하게 기록)

### 병렬 작업이 잡고 있어 **스캔만 하고 건드리지 않은 파일**
- `SkillTab_Server_v1.js` (스킬 탭 UI 시안 작업)
- `RpgBossKnight_Server_v1.js` · `mods-src/raks_mobs/**` (강철 기사 작업)
- `RRPG_WorldMap_*` / `RRPG_ZoneBadge_*` / `RRPG_NavPing_*` 계열 지도·마커 작업
- `docs/skill-tab.md` · `docs/profile.md` 등 문서

### 추천 (동작 변경이거나 여러 파일을 함께 고쳐야 해서 이번 범위에서 제외)
1. **`rrpgSweepPlaza` 중복 스캔** — 플레이어 수만큼(1초에 N회) 도는 전 차원 스캔을 서버 전역 1초 1회로 합치면 다인전 비용이 1/N 이 된다. 관찰 동작은 "안전구역의 적대 몹이 1초 안에 사라진다"로 같지만, 정확히 어느 틱에 사라지는지가 달라질 수 있어 동작 변경으로 분류.
2. **`RpgDamageNum` 쿨타임 스캔** — 직업 스킬 전체(32~64개) × `persistentData.getLong` 을 매 틱 읽는다. 스킬 시전 시점에 `RpgSkill_Server` 가 표시를 남기게 하거나 2틱 주기로 낮추면 읽기 자체가 사라진다(스킬 피해 분류 지연 ≤50ms).
3. **LifeBlock 8개 파일의 2.5초 전 개체 스캔** — 8개 모듈이 각자 생활 월드 3종을 스캔한다(2.5초에 24회 `getAllEntities`). 하나의 공용 스캐너로 합치거나, 개체 타입 검사를 `ent.type` 문자열 변환 전에 `instanceof Mob` 으로 거르는 것만으로도 크게 준다.
4. **`RpgLevel.syncMobs`** — 매초 전 몹의 `persistentData` 를 3~4회 읽고 `setCustomNameVisible(false)` 를 무조건 호출한다. `isCustomNameVisible()` 이 이미 false 면 세터를 건너뛰고, `raks_boss_*` 키는 보스일 때만 읽으면 된다. 5초 주기로 낮추는 것은 동작 변경(이름표 갱신 지연).
5. **`Forge.refreshPlayer`** — 0.5초마다 플레이어당 장비 6칸 `stateOf()`(태그 9종 조회·슬롯 문자열 파싱). 손에 든 아이템 스택이 바뀌지 않았으면 이전 `gearBonus` 결과를 재사용할 수 있다(스택 동일성 판정 필요).
6. **`RpgBossSpore.tickIdle`** — 대기 중에도 슬롯 2개가 매 틱 `playersOf()` 배열을 새로 만든다. 모듈 스크래치 배열을 재사용하거나 `TICK % 2` 로 나눌 수 있다(퇴장 포탈 밟기 감지가 최대 50ms 늦어짐).
7. **`Fishing.hookWatchTick`** — 매 틱 전 플레이어 `uuidOf` + 낚싯대 카테고리. 2틱 주기로 낮추면 낚시 상태 갱신이 50ms 늦어진다(체감 없을 가능성 높음).

---

## 6. 재시작 필요 여부
- `startup_scripts/` 변경 없음 · 새 `global` 키 없음 → **`/reload` 로 반영 가능**.
- 적용 파일:
  - `pack/kubejs/server_scripts/RpgCombatHud_Server_v1.js`
  - `pack/kubejs/server_scripts/RpgDamageNum_Server_v1.js`
  - `pack/kubejs/server_scripts/RpgBossPartyScale_Server_v1.js`
  - `pack/kubejs/server_scripts/RpgBossDpsMeter_Server_v1.js`
  - `pack/kubejs/server_scripts/RRPG_Server_v1.js`
- QA 스크립트(작업 산출물, 저장소 밖): `tick_audit_work/qa/run_all.py`
