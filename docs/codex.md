# 📖 인벤토리 도감 탭 — 도감 v2 (생활 도감 / RRPG 도감 차원 분리 · 3열 수집 도감 · 2026-12-24)

NeoForge 1.21.1 / KubeJS 2101.7.2. 인벤토리 8탭 사이드 독(`도감` 탭)의 **도감 화면 v2**다.
형락님 요청: **"도감도 생활 도감 따로 RRPG 도감따로 뜨게하고"** · **"도감도 사진처럼 저렇게"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Codex_Shared_v1.js` | **v2로 교체 (게임 재시작 필요)** — `global.CodexCore`: 두 도감(`SIDES`)·분류 14종(`CATS`)·생활 품목 표(상점 카탈로그 v26 매입가)·RRPG 몬스터 표(`MONSTERS`)·몬스터 재료 표(`MATERIALS`)·런타임 목록 빌더(`entriesOf`)·서버용 키 색인(`itemKeyMap`·`fishBaseMap`·`monsterKeySet`·`huntKeyForZone`) |
| `kubejs/client_scripts/Codex_Client_v1.js` | **v2로 교체** — 3열 수집 도감 화면(좌: 분류+내 도감 · 중: 미리보기+최근 등록 · 우: 검색+그리드+보상). 차원을 읽어 지금 차원의 도감만 그린다 |
| `kubejs/server_scripts/Codex_Server_v1.js` | **신규** — 수집 기록 서버. persistentData `raks_codex_v1` 에 처음 얻은 시각을 저장하고 `codex:sync` 로 내려 준다 |
| `kubejs/client_scripts/Menu_Client_v1.js` | **무변경** — 기존 `openScreen('codex')` 훅(`CodexCore.cli.open()`)을 그대로 쓴다 |
| `docs/codex.md` | 이 문서 |

건드리지 않은 것: `능력치`·`메뉴`·`서버 안내`·`직업 초기화권` 화면, 새 단축키, 새 명령어, `PATCH_NOTES.txt`, `AppVersion`, `pack/options.txt`, `pack/mods`, 릴리즈 태그, 기존 저장 기록(`fishing_records_v1` 등).
무기 **스킬 연동 표시 없음**(형락님 확정: 무기 스킬 연동 기능 없음) — v1 상세 패널에 있던 `스킬 연동` 블록은 통째로 뺐다.

## 차원별 분리 — 생활 도감 vs RRPG 도감

화면은 열릴 때마다 **지금 서 있는 차원**을 읽어 도감을 통째로 바꾼다(`dimName()` → `CodexCore.dimSideOf`).

| 차원 | 도감 | 분류 |
|---|---|---|
| 생활 월드 = `kubejs:rrpg` · `kubejs:rrpg_boss` 가 **아닌 모든 차원** (오버월드 · 네더 · 엔더 등) | **생활 도감** | 광물 · 작물 · 축산 · 어물 · 요리 · 약초 · 음식 · 잡화 (8종 · 291개) |
| RRPG 월드 = `kubejs:rrpg` · `kubejs:rrpg_boss` | **RRPG 도감** | 장비 · 몬스터 · 몬스터 재료 · 던전 · 사냥터 · 보스 (6종 · 139개) |

* 헤더 배지·전체 달성률(`전체 N% · 획득/전체`)·`내 도감`(다음 칭호·진행 바·보상 단계)·`최근 등록` 모두 **그 차원의 도감 기준**으로만 계산한다.
* 다른 쪽 분류 탭은 아예 그려지지 않는다(생활 월드에서 장비·몬스터가, RRPG 월드에서 광물·작물이 뜨지 않음).
* `kubejs:rrpg_boss`(보스 전용 차원)도 `RRPG 도감`으로 뜬다.

## 화면 구성 — 베이지&올리브 3열 (참고 사진 그대로)

창 틀·8탭 독·크기(608×316)는 `Menu_Client_v1.js` 와 같은 텍스처(`life_parchment` frame·widgets·icons). 화면이 작으면 통째로 k 배율.
본문 `(60,44) 534×260` — 베이지/회색 바탕 · 잉크 · 세이지 올리브 강조.

### 좌열 (x 66 · 폭 120)
1. **분류 목록** — 링 아이콘 + 분류 이름 + 달성률 `%` (선택 분류는 올리브 강조). 생활 8줄 / RRPG 6줄(RRPG 는 남는 자리에 차원 안내 한 줄).
2. **내 도감** (아래 고정) — `다음 칭호` 칭호 이름 + `획득/전체` · 진행 바 · `달성률 N%` · `보상 n/3` · `생활 월드 전용 도감`/`RRPG 월드 전용 도감`.
   * 다음 칭호(전체 달성률 기준): 생활 `25% 생활 도감 입문자 · 50% 생활의 달인 · 100% 생활 도감 완성`, RRPG `25% RRPG 도감 입문자 · 50% RRPG 수집가 · 100% RRPG 도감 완성`.

### 중열 (x 192 · 폭 160)
1. **미리보기 상자** — 획득한 항목은 실제 아이템 아이콘(3.2배) 또는 분류 글리프. **미수집은 어두운 실루엣 + `???`**.
2. **상세** — 이름 · `분류 · No.001` · 한 줄 설명(직업·등급 / 등급·서식지 / 구역·레벨 등) · `매입가 N원`(매입가 0 이면 `획득처 · …`) · `처음 얻은 날 · 2026.12.24 | 이전 기록 | 아직 없음`.
3. **최근 등록** — 최근에 획득한 항목 16개 아이콘(2줄 × 8칸 · 획득 시각 내림차순).

### 우열 (x 358 · 폭 230)
1. `{분류} 도감` + `획득/전체`.
2. **검색칸**(EditBox · `이름 · 얻는 곳 검색`) — 이름·아이디·얻는 곳·분류에서 대소문자 무시 부분 일치, 띄어쓰기로 여러 낱말(AND).
3. **`못 얻은 것만`** 토글 + `표시 N종` + 페이지 `◀ n/N ▶` (마우스 휠도 페이지 이동).
4. **슬롯 그리드** — 8열 × 4행 = 페이지당 32칸. 획득은 아이콘, 미수집은 작은 실루엣. 선택 칸은 올리브 테두리.
5. **보상** — 25% / 50% / 100% 마일스톤 바(달성 칸은 올리브+금색 점, 미달성은 빈 원) + `n/3`.
   * 분류별 보상 이름은 `Codex_Shared_v1.js#CATS[].ms` (예: 광물 `견습 광부 · 광석 감정가 · 광맥의 주인`).

## 수집 기록 (`Codex_Server_v1.js`)

* 저장: 플레이어 `persistentData` 키 **`raks_codex_v1`** — `{ "<entryKey>": <처음 얻은 시각 ms> }` JSON 문자열.
  * entryKey: 아이템 `i:<itemId>` · 몬스터 `m:z<구역>:<엔티티Id>` · 던전 `d:boss_spore` / `d:poi:<poiId>` · 사냥터 `h:<poiId>` · 보스 `b:<엔티티Id>`.
* 기록 시점
  1. **1초(20틱)마다** 인벤토리(41칸: 핫바·가방·방어구·보조손)를 훑어 도감 품목이 있으면 기록. 로그인 직후에도 1회 스캔.
  2. **낚시 기록 합치기** — 기존 `fishing_records_v1`(Fishing_Server_v1.js)을 **읽기만 해서** 잡은 물고기를 어물 도감에 합친다(처음 잡은 날이 없으므로 `-1` → 화면 `이전 기록`). 기존 낚시 기록은 덮어쓰지 않는다.
  3. **몬스터 처치**(`EntityEvents.death`, RRPG 차원) — 처치 위치의 구역(`RRPGWorld.starterZoneOf`)과 엔티티 id 로 몬스터 항목 기록. 보스(`raks_mobs:spore_lord` 또는 `rrpg_boss_spore` 태그)는 보스 + 보스 던전 기록.
  4. **RRPG 차원 위치**(1초마다) — `kubejs:rrpg` 의 1~4구역이면 그 구역 사냥터, `kubejs:rrpg_boss` 이면 보스 던전(균사체 심장부) 기록.
* 동기화: 서버 → 클라 **`codex:sync`** `{ rec: JSON, ts }` (로그인 · 요청 · 변경 시) / 클라 → 서버 **`codex:req`** (도감 화면을 열 때).
* 클라이언트는 화면을 열 때 `codex:req` 를 보내고, 받은 기록으로 획득/달성률/보상/최근 등록을 그린다.

## 카테고리별 데이터 출처 (지어낸 값 없음)

| 분류 | 개수 | 출처 |
|---|---|---|
| 광물 | 28 | `Shop_Server_v12.js` CATALOG_TABLE `mineral` (실제 매입가) |
| 작물 | 24 | CATALOG_TABLE `food` 중 작물·씨앗·과일 |
| 축산 | 7 | 달걀·우유·꿀 + 가죽·토끼가죽·깃털·거북 등딱지 |
| 어물 | 24 | `Fishing_Shared_v1.js` `FISH` 20종(이름·등급·서식지·기본가) + 바닐라 대구·연어·열대어·복어 |
| 요리 | 117 | CATALOG_TABLE `food` 중 조리식 |
| 약초 | 23 | 바닐라 꽃·버섯·네더 사마귀·균사 + 상점 매입가 |
| 음식 | 55 | CATALOG_TABLE `food` 중 음료·간식·가공식품 |
| 잡화 | 13 | CATALOG_TABLE `etc` 중 몬스터·기타 드롭 |
| 장비 | 103 | `RpgWeapon`(공용 검 6 + 직업 무기) · `RpgCustomWeapons` 50 · `RpgAccessory` 14 · `RpgJob.JOBS[].gear` 방어구 (전부 중복 제거) |
| 몬스터 | 23 | `RRPG_MobSpawner_Server_v1.js` ZONES(2~4구역) + `RRPG_MeadowMushroomSpawn_Server_v1.js`(1구역 포자쟁이 2종) — 이름·레벨·성향 그대로 |
| 몬스터 재료 | 6 | `RpgBossSpore` 보상(균사체 포자 코어·강화석·마력 결정·성공률 보석·파괴 방지석) + 하락 방지권 |
| 던전 | 2 | `RpgBossSpore.DUNGEON`(균사체 심장부 · `kubejs:rrpg_boss`) + `RRPGWorld.POIS` type `boss`(늪지 보스 입구) |
| 사냥터 | 4 | `RRPGWorld.POIS` type `hunt` (초원·숲·어두운 숲·늪지) |
| 보스 | 1 | `RpgBossSpore.BOSS` (raks_mobs:spore_lord · Lv.20 · 체력 16,000) |

* 장비·사냥터·던전·보스는 화면을 열 때 **런타임 글로벌**을 읽어 만든다 — 다른 스크립트가 무기를 추가하면 도감에도 자동 반영.
* 보상 25/50/100% 칭호는 도감 화면의 달성 단계 표시(칭호 데이터를 새로 만들거나 지급하지는 않는다).

## 유지보수 메모

* `Shop_Server_v12.js` CATALOG_TABLE 가격·품목을 바꾸면 `Codex_Shared_v1.js` 의 `LIFE_*` 표도 맞춘다 — `codex_qa/run_qa_split.py` 가 매입가를 대조한다.
* `RRPG_MobSpawner_Server_v1.js` 몬스터 표를 바꾸면 `Codex_Shared_v1.js#MONSTERS` 도 맞춘다.
* `Codex_Shared_v1.js` 는 startup 스크립트라 게임을 **재시작**해야 바뀐다. `Codex_Client_v1.js` 는 `F3+T` 리로드로 반영된다. `Codex_Server_v1.js` 는 `/reload` 로 반영된다.
* 수집 기록 키 `raks_codex_v1` 을 지우면 그 플레이어의 도감 기록이 초기화된다(낚시 기록은 별도 키라 남아 다시 합쳐진다).

## QA

```
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 codex_qa/run_qa_split.py    # 183/183 PASS
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 audit_qa/run_all.py         # 9/9 PASS
KJ_PACK=work/Create_codexsplit/pack/kubejs python3 codex_qa/preview_split.py   # 미리보기
```

* `codex_qa/run_qa_split.py` — 정적(분류 14종·생활 8/RRPG 6·`스킬 연동` 금지·새 단축키 없음) · 카탈로그(레지스트리 id·상점 매입가 일치·FishingCore 22종·실제 몬스터/장소/보스) · 생활 월드(오버월드·네더·엔더 → 생활 도감만) · RRPG 월드(`kubejs:rrpg`·`kubejs:rrpg_boss` → RRPG 도감만) · 수집 기록(owned·달성률·보상·최근 등록·`이전 기록`) · 조작(분류·선택·`못 얻은 것만`·검색·페이지·ESC 두 번·작은 화면·닫기·독 탭) · 서버(로그인 동기화·인벤토리 스캔·낚시 기록 합치기/원본 보존·몬스터/보스 처치·보스 던전/사냥터 위치·`codex:req`·persistentData).
* `codex_qa/preview_split.py` — 코드 재현 미리보기(인게임 스크린샷 아님) `downloads/도감_생활_RRPG_분리_미리보기.png` (생활 도감 vs RRPG 도감 나란히).
* 미검증: 실제 NeoForge 클라이언트에서의 인게임 확인(EditBox 한글 입력, 실제 아이템 아이콘 렌더, 서버 `codex:sync` 패킷 실수신, 차원 이동 중 화면 전환).

---

## 2026-12-30 — 「몬스터 도감」 탭 (처치 수 · 드롭 · 권장 레벨 · 약점)

형락님 선택: 추가 10종 중 **`1`번 몬스터 도감** + **"전부 메인에 일단넣고 보고"** (2026-12-30).
기존 도감 v2(생활 도감 8종 / RRPG 도감 6종)는 그대로 두고, RRPG 도감 왼쪽 분류 목록의 **7번째 분류 `몬스터 도감`**
(`id: 'bestiary'`)을 추가했다. 새 루트 명령어·새 단축키·새 채널·릴리즈 태그 변경 없음.

| 파일 | 변경 |
|---|---|
| `startup_scripts/Codex_Shared_v1.js` | `CATS` 에 `{ id:'bestiary', side:'rrpg', label:'몬스터 도감' }` · `BESTIARY` 16종(실제 스폰 몹 4 + 보스 12) · `bestiaryEntries()` · `bestiaryKeyMap()` (엔티티 id → `md:<id>` O(1)) |
| `client_scripts/Codex_Client_v1.js` | 몬스터 도감 탭 그리기(`drawCenterBestiary`·`drawRightBestiary`·`drawBestiaryDetail`) · 처치 수 맵 `KILLS` · `codex:sync` 의 `kills` 수신 · `미발견만` 필터 · 검색에 드롭·약점·별칭 포함 |
| `server_scripts/Codex_Server_v1.js` | `EntityEvents.death` 에서 `maps().bestiary[id]` 해시 조회 → 처치 수 +1 · 첫 처치 시각은 기존 `raks_codex_v1` 에 `md:<id>` 로 (형식 그대로) · 처치 수는 새 키 `raks_monsterdex_v1` (`{ "md:<id>": 처치 수 }`) · `codex:sync` 가 `{ rec, kills, ts }` |

### 수록 16종 (실제 존재하는 몹 id 만 · 가짜 몹 0)

* **필드 몹 4** — `RRPG_MeadowMushroomSpawn_Server_v1.js`(1구역 초원) · `RRPG_MobSpawner_Server_v1.js ZONES[2]`(2구역 숲)의 실제 스폰 그대로.
  체력·공격·방어는 `RpgLevel_Shared_v1.js` 의 `mobHpTarget`/`mobAtkTarget`/`mobArmorAdd` 를 구역 Lv 최소~최대에 넣어 계산한 범위값.

| No. | 이름 | id | 구역 · Lv | 체력 | 공격 | 방어 |
|---|---|---|---|---|---|---|
| 001 | 갈색 포자쟁이 | `raks_mobs:brown_sporeling` | 1구역 초원 · Lv.1~4 | 15 ~ 21 | 3.0 ~ 4.1 | 0 ~ 0.15 |
| 002 | 붉은 포자쟁이 | `raks_mobs:red_sporeling` | 1구역 초원 · Lv.2~4 | 19.7 ~ 24.6 | 3.8 ~ 4.7 | 0.05 ~ 0.15 |
| 003 | 숲 곰 | `naturalist:bear` | 2구역 숲 · Lv.5~9 | 37.5 ~ 58.6 | 6.6 ~ 10.2 | 0.2 ~ 0.4 |
| 004 | 숲 멧돼지 | `naturalist:boar` | 2구역 숲 · Lv.5~9 | 32 ~ 50 | 6.0 ~ 9.3 | 0.2 ~ 0.4 |

* **보스 12** — `RpgBossSpore_Shared` · `RpgBossVoid_Shared` · `RpgBossKnight_Server` · `RpgBossCataclysm_Server` · `RpgDragonBoss_Server` 의
  난이도별 실제 HP/ATK/방어 · 보상 표(보통 기준) · 원작 `tip`/문서 약점 메모 그대로.
  `균사체 포자 군주`(명령어 `/rrpg보스 입장 균사체기사`, 별칭 `균사체기사`) · `공허의 꽃`(식물) · `강철 기사` ·
  Cataclysm 8종(`말레딕투스`·`이그니스`·`스킬라`·`엔더가디언`·`하빈저`·`네더라이트몬스트로시티`·`고대유물`·`레비아탄`) · `삼두 흑요석 드래곤`.
* **넣지 않은 것**: 3구역(어두운 숲)·4구역(늪지)과 2·3섬(5~12구역)은 현재 자동 스폰이 없다(2026-12-29 초원·숲만 남김 · 2·3섬 스포너 미연결).
  `raks_mobs:skeleton_warrior`·`forest_guardian`·옛 바닐라 늪지/숲 몹들도 스폰되지 않으므로 넣지 않는다.
* 모험 월드는 바닐라 아이템 드롭이 차단되어(`RRPG_NoVanillaLoot`) 필드 몹 드롭은 `드롭 없음 · RRPG 경험치만 지급`, 삼두 흑요석 드래곤은 OP 테스트 보스라 `보상 없음`.

### 발견 · 처치 수

* **발견 = 처치 수 ≥ 1** (1마리 처치 시 해금). 기존 유저는 저장된 `raks_monsterdex_v1` 이 없으니 0부터 시작한다.
* 저장: ① `raks_codex_v1` — `md:<엔티티Id>` → **첫 처치 시각 ms** (기존 `{ key: ms }` 형식·기존 키 100% 보존)
  ② `raks_monsterdex_v1` — `md:<엔티티Id>` → **처치 수** (`{ "md:<id>": 처치 수 }`).
* 서버 처치 처리: `EntityEvents.death` → 플레이어 공격자 + `kubejs:rrpg`/`kubejs:rrpg_boss` 확인 후 `maps().bestiary[id]` **O(1) 해시 조회**.
  표에 없으면 즉시 종료(목록 순회·문자열 누적 없음). 기존 `b:`/`d:`/`m:z` 기록은 그대로.
* 동기화: `codex:sync` payload `{ rec: JSON, kills: JSON, ts }` — 클라는 `rec`(기존) + `kills`(신규, 없으면 무시).
* 카운트 대상은 **처치자(플레이어) 본인**. 생활 월드 처치·환경사, 표에 없는 몹은 세지 않는다. 파티원 공유 카운트는 없다.

### 화면

* **좌열**: 기존 6분류 아래 7번째 `몬스터 도감` (달성률 = 발견/16). 아래 `내 도감` 은 그대로.
* **중열**: 미리보기 상자(발견: 보스=왕관 글리프 / 필드=기사 글리프, 미발견: 실루엣 + `???`) · 이름 또는 `???` ·
  `보스/필드 몹 · No.00N · 별칭` · `구역 · Lv` · `처치 N회` · `첫 처치 · YYYY.MM.DD` (미발견: `아직 미발견` · `첫 처치로 해금`) · `최근 등록`.
* **우열**: `몬스터 도감` · `발견 N/16 · 총 처치 K` · 검색(이름·구역·드롭·약점·별칭) · `미발견만` · `표시 N종` · 페이지 ·
  **8×3 = 24칸**(몬스터 도감은 페이지당 24) 그리드 · 아래 **상세 상자**(104px): `쉬움/보통/어려움 · 드롭 보통 기준` 머리줄 ·
  `체력` / `공격` / `방어` / `드롭`(최대 3줄, 넘치면 `…`) / `약점`(최대 3줄, 넘치면 `…`).
  미발견 항목은 상세 상자에 `??? · 미발견 몬스터 · 1마리 처치하면 도감에 등록됩니다 · 등장 · 구역 · Lv` 만 보여 준다.

### QA

```
KJ_PACK=codex_monster_work/repo/pack/kubejs python3 codex_monster_qa/run_qa.py     # 320/320 ALL PASS
KJ_PACK=codex_monster_work/repo/pack/kubejs python3 codex_monster_qa/preview.py    # downloads/codex_monster_tab_preview.png
KJ_PACK=codex_monster_work/repo/pack/kubejs python3 audit_qa/run_all.py            # 9/9 ALL PASS
```

* `codex_monster_qa/run_qa.py` — 정적(분류 15종 · 실제 id 만 · 새 명령어/채널 0 · `maps().bestiary[id]` O(1)) · 데이터 대조(필드 4종 = RpgLevel 계산값, 보스 12종 = 각 보스 스크립트의 HP/ATK/방어/tip/보상 tier 계산값) ·
  클라 UI(미발견 실루엣·`???`·해금·처치 수·요약·필터·검색·클릭·페이지·ESC·작은 화면·기존 도감 회귀) · 서버(카운트 누적·첫 처치 시각·비-RRPG/비플레이어 무시·보스 6종·저장 키 분리·재접속 영속화·`codex:sync` `kills`).
* 재시작 필요: `Codex_Shared_v1.js` 는 **startup 스크립트 → 게임(서버·클라) 재시작**해야 분류가 뜬다. `Codex_Client_v1.js`는 `F3+T`, `Codex_Server_v1.js`는 `/reload`.
* 미검증: 실제 NeoForge 서버에서 보스 처치 시 `event.source` 로 플레이어가 잡히는지(원작 모드 피해원), `codex:sync` `kills` 필드 실수신, 인게임 화면 확인.

---

## 2027-01-02 — 모노 다크 글래스 리뉴얼 (Codex v3) + 2번 도감 달성률 마일스톤 보상

형락님 승인: 남은 양피지 화면 **`Codex_Client_v1.js` 모노 다크 글래스 통일** + 추가 기능 **`2번` 도감 달성률 마일스톤 보상(25% / 50% / 75% / 100%)**. main only · 릴리즈 태그·`PATCH_NOTES.txt` 무변경.

| 파일 | 변경 |
|---|---|
| `client_scripts/Codex_Client_v1.js` | 전면 리뉴얼 — 논리 1600×900 모노 다크 글래스 · 마일스톤 띠/핀 · 기존 기능 100% 보존 |
| `startup_scripts/Codex_Shared_v1.js` | `MILESTONES` 4단계 · `MS_KEY = 'raks_codex_ms_v1'` 추가·export |
| `server_scripts/Codex_Server_v1.js` | `checkMilestones` — 달성률 25/50/75/100% 원·칭호 자동 지급 (도감별 1회 · `raks_codex_ms_v1` 기록) |
| `startup_scripts/Profile_Shared_v1.js` | `TitleApi: {}` 컨테이너 추가 (server 스크립트가 새 global 키를 만들 수 없어 startup 객체 사용) |
| `server_scripts/Profile_Server_v18.js` | `ProfileShared.TitleApi` 에 `ensureDef` · `hasDef` · `grant` 채움 (기존 동작 무변경) |
| `assets/kubejs/textures/gui/codex_glass/` | PNG 30장 + `CREDITS.txt` (Phosphor MIT 아이콘 34칸 아틀라스 · 9-slice 25 · nodeOn/Off · barTrack/Fill) |
| `docs/codex.md` | 이 섹션 |

**적용**: `Codex_Shared_v1.js` · `Profile_Shared_v1.js` 는 startup 스크립트라 **게임(서버·클라) 완전 재시작** 후 반영. 클라만 `F3+T` 로는 새 마일스톤 정의·칭호 다리가 붙지 않는다.

### UI — 모노 다크 글래스 (RS-A · PF-C · AT-B v2 · ranking_glass · voicegroup_glass 디자인 언어)

* 논리 캔버스 **1600×900** · 화면에 맞춰 k 배율 · 가운데 · 창 `(70,62) 1460×804` 옵시디언 유리(`win9`) · 왼쪽 다크 독 56×56(차원별 탭 · 메뉴 아래 고정 · 활성 `도감` 만 민트 강조) · 브랜드 필 `RAKS CREATE | 도감` · 원형 닫기 ✕(1552,34).
* **헤더**: 책 아이콘 + `도감`(28em) + 도감 배지(생활 = 민트 `pillOk` / RRPG = 골드 `pillWarn`) + 월드 태그 · 오른쪽 `전체 N% · 획득 / 전체종` 칩.
* **마일스톤 띠** `(168,160) 1338×92`: 왼쪽 `전체 달성률` 큰 % · 획득/전체 · `마일스톤 달성 시 자동 지급` · 오른쪽 진행 레일 위에 **25% · 50% · 75% · 100% 마일스톤 핀**(달성 = 민트 체크 핀 `nodeOn` + 글로우 + 민트 글자 / 미달성 = 유리 핀 `nodeOff` + 점) · 금액(`50,000원` · `150,000원` · `350,000원` · `1,000,000원`) · 칭호(`[도감 탐구자]` · `[완전 도감 마스터]`).
* **3열 본문 (264..838)**
  * 좌열 `(168,264) 300×366` 분류 8/7줄(링 · 이름 · % · 선택 `cardLead` 민트 / 호버 `cardHov` 골드) + RRPG 차원 안내.
  * `내 도감` `(168,646) 300×192`: `보상 n/4` 칩 · `다음 보상 {pct}% 마일스톤` · 보상 문구 · 진행 바 · `달성률 N%` · `획득/전체` · 전용 도감 안내.
  * 중열 `미리보기` `(482,264) 404×360`: `glassSoft` 표시 상자 + 글로우 + 아이콘/글리프(미수집 실루엣 + `???`) · 이름 · `분류 · No.001` · 설명 · 매입가/획득처 · 처음 얻은 날. 몬스터 도감은 처치 수 · 첫 처치.
  * `최근 등록` `(482,636) 404×202`: 8×2 = 16칸(38px).
  * 우열 `(900,264) 606×574`: `{분류} 도감`(20em) + 민트 강조선 + `획득 / 전체종` · 검색칸 `field`(EditBox · 돋보기 · 포커스 민트 링) · `못 얻은 것만`/`미발견만` 칩 + `표시 N종` + 페이지 `◀ n/N ▶` · **8×4 그리드**(58px 칸 · 간격 8 · 선택 `slotSel` 민트 / 호버 `slotHov` 골드) · `분류 보상` 25/50/100 노드(`nodeOn`/`nodeOff`, 기존 `CATS[].ms` 이름 유지).
  * 몬스터 도감: **8×3 그리드 + 상세 상자 `(900,646) 606×192`** — 왼쪽 체력/공격/방어 · 오른쪽 드롭/약점 · 상단 `statNote/dropNote`.
* 모든 blit 은 **`rawBlit` 하나**(`RenderSystem.enableBlend` · `defaultBlendFunc` · `setShaderColor(1,1,1,1)` → 틴트 → `g.blit` 11인자 → `finally` 복원). 텍스처가 없거나 실패하면 그 조각만 코드 폴백(`fillRect`) · 텍스처 없음 모드에서도 오류 0.
* 텍스처 `codex_glass` 30장: 8-bit RGBA · **rgb<4 0픽셀** · 순수 검정 0 · 논리 px×2 밀도 · 9-slice 모서리 = 변/4 · `icons.png` 4352×128(Phosphor 34칸 MIT).

### 2번 기능 — 도감 달성률 마일스톤 보상

* 기준: **생활 도감 · RRPG 도감 각각의 전체 달성률**(그 도감 분류 전부 합산 — 화면 헤더의 `전체 N%` 와 같다). `own * 100 >= pct * total` 로 판정(클라 `msAchieved` 와 서버가 같은 식).
* 단계·보상 (`Codex_Shared_v1.js#MILESTONES`, 서버에도 같은 기본표):

| 달성률 | 원 보상 | /프로필 칭호 |
|---|---|---|
| 25% | 50,000원 | — |
| 50% | 150,000원 | `[도감 탐구자]` (색 `emerald` + `mint` 2색) |
| 75% | 350,000원 | — |
| 100% | 1,000,000원 | `[완전 도감 마스터]` (색 `gold` + `champagne` 2색) |

* 도감 하나를 100% 까지 채우면 합계 **1,550,000원** + 칭호 2종. 생활·RRPG 각각 별도 트랙(둘 다 100%면 원 합계 3,100,000원 · 칭호는 같은 이름이라 중복 보유 없음).
* 지급 시점 (`Codex_Server_v1.js#checkMilestones`): ① 틱에서 새 항목 해금·처치 수 증가 ② 몬스터/보스 처치(`EntityEvents.death`) ③ 로그인 ④ 도감 열기(`codex:req`) — 이미 달성한 유저도 도감을 열거나 접속하면 1회 보정 지급.
* 중복 0회: 지급 완료한 단계를 플레이어 `persistentData` 새 키 **`raks_codex_ms_v1`** = `{ "life:25": <시각 ms>, "rrpg:100": … }` 에 기록하고, 이후 같은 `도감:pct` 는 다시 지급하지 않는다. 원은 `RaksWallet.deposit` 입금, 칭호는 `/프로필` 칭호 정의에 잠금(지급)으로 추가 후 `profile_unlocked` 1회 해금(이미 보유면 `이미 보유` 안내만).
* 안내: `[도감] ★ 생활 도감 50% 마일스톤 달성! 150,000원 + 칭호 [도감 탐구자] 지급` (금색 채팅) + 클라 화면의 달성 핀·글로우가 바로 민트로 바뀐다.
* 지갑 입금이 실패(0원)하면 기록하지 않고 다음 체크에 재시도. 기존 키 `raks_codex_v1` · `raks_monsterdex_v1` · `codex:sync` 페이로드는 100% 그대로.
* 칭호 다리: `Profile_Shared.TitleApi`(startup의 빈 객체)에 `Profile_Server_v18` 이 `ensureDef`/`hasDef`/`grant` 를 채워 캐시까지 정확히 반영한다. 다른 스크립트는 `global.ProfileShared.TitleApi` 로만 쓴다.

### QA

```
KJ_PACK=/workspace/codex_glass_work/repo/pack/kubejs python3 codex_glass_qa/qa.py      # 267/267 ALL PASS
KJ_PACK=/workspace/codex_glass_work/repo/pack/kubejs python3 codex_glass_qa/preview.py # downloads/codex_glass_preview.png
KJ_PACK=/workspace/codex_glass_work/repo/pack/kubejs python3 audit_qa/run_all.py       # 9/9 ALL PASS
```

* 정적(클라·서버·공유·docs·충돌 파일 무변경·PATCH_NOTES 무변경) · 텍스처 30장(RGBA · 크기 · rgb<4 0 · 검정 0 · CREDITS) · 클라 기능 73 · 텍스처 없음 폴백 4 · 서버 마일스톤 52(25/50/75/100 지급 · 중복 0 · 로그인 보정 · 지갑 실패 재시도 · 칭호 1회) · 렌더 op 8해상도×15상태(겹침 0 · 화면 밖 0 · 대비 ≥4.5 · TEXDEF 전 키 사용).
* 미검증: 실제 NeoForge 클라이언트/서버에서의 인게임 확인(EditBox 한글 입력, 실제 아이템 아이콘 렌더, `RaksWallet` 실입금, `/프로필` 새 칭호 표시).
